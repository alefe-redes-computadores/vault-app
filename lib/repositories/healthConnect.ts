import { db } from "@/lib/db";
import { getLocalFirstAuthUser } from "@/lib/supabase/local-auth";
import { enfileirarOperacao, solicitarProcessamentoSync } from "@/lib/sync/enfileirarOperacao";
import { normalizeRegistroSaudeFields } from "@/lib/health-records";
import { CONNECT_METRICS, type ConnectConnection, type ConnectRecord } from "@/lib/health-connect/types";
import { normalizeConnectRecord } from "@/lib/health-connect/normalize";
import type { RegistroSaude } from "@/lib/types";
import {healthConnectBridge} from "@/lib/health-connect/bridge";
import {confirmConnectDevice,verifyConnectDevice} from "@/lib/health-connect/device-scope";
import {connectOverlapIds,canSeparateConnectOverlap} from "@/lib/health-connect/import-overlap";
import {SHA256} from "crypto-js";
import { activeHealthReview, healthFactDigest, healthReviewCaseKey, healthSourceRef, readHealthReview, type HealthReviewCase, type HealthReviewCapability, type HealthReviewResult, type HealthReviewRpc, validateHealthReviewRequest } from "@/lib/health-connect/review-authority";
import { healthReviewIntentId, readHealthFactHeads, runHealthReviewIntent, type HealthReviewBinding, type HealthReviewIntent } from "@/lib/health-connect/review-session";
import { createHealthConnectReviewIntentPort } from "@/lib/repositories/healthConnectReview";
import { canonicalPairJson } from "@/lib/vital/nutrition-f2/overlap-pairs";
import {assertLegacyCanonicalWriteAllowed,stageCanonicalHealthWrite} from './healthCanonicalWrite';
import type {CanonicalDistinctReview} from '../health-connect/canonical-write';

/** Explicit isolated-lab injection only. No productive capability, transport or writer is enabled here. */
export type ConnectReviewLab = {rpc:HealthReviewRpc;cap:HealthReviewCapability;baseline:string;canonical?:import('../health-connect/canonical-write').CanonicalWriteCapability};
type ConnectReviewEvidence={case:HealthReviewCase;result:HealthReviewResult};
type ExplicitOverlap={key:string;record:ConnectRecord;decision:"keep"|"distinct";candidateId?:string;readAt:string};
const sameReview=(a:unknown,b:unknown)=>canonicalPairJson(a)===canonicalPairJson(b);

// Keep only the fields consumed by normalization, overlap and source proofs.
function minimizeConnectReviewRecord(row: ConnectRecord): ConnectRecord {
 const {id,origin,type,time,value,second,start,end,dailyAverage,dailyTotal,lastModified}=row;
 return {
  id,origin,type,time,value,
  ...(typeof second==='number'?{second}:{}),
  ...(typeof start==='string'?{start}:{}),
  ...(typeof end==='string'?{end}:{}),
  ...(typeof dailyAverage==='boolean'?{dailyAverage}:{}),
  ...(typeof dailyTotal==='boolean'?{dailyTotal}:{}),
  ...(typeof lastModified==='string'?{lastModified}:{}),
 };
}
const sameProviderEvidence=(stored:ConnectRecord,current:ConnectRecord)=>
 sameReview(minimizeConnectReviewRecord(stored),minimizeConnectReviewRecord(current));

/** Scrub prior provider extensions without deleting decisions, receipts or tombstones. */
export async function minimizeStoredConnectReviews(personId:string):Promise<void>{
 const userId=await owner();
 await db.transaction("rw",[db.persons,db.health_connect_imports],async()=>{
  if((await db.persons.get(personId))?.user_id!==userId)throw Error("Pessoa fora da conta ativa.");
  await db.health_connect_imports.where("person_id").equals(personId).filter(row=>row.user_id===userId&&!!row.review).modify(row=>{
   if(!row.review)return;
   const record=minimizeConnectReviewRecord(row.review.record);
   if(!sameReview(row.review.record,record))row.review={...row.review,record};
  });
 });
}

async function activeReviewBinding(connection:ConnectConnection,record:ConnectRecord):Promise<HealthReviewBinding|null>{
 if(await owner()!==connection.user_id)return null;
 await verifyConnectDevice(healthConnectBridge,connection.user_id,connection.person_id);
 const status=await healthConnectBridge.status();
 const fresh=await db.health_connect_connections.get(connection.id);
 const person=await db.persons.get(connection.person_id);
 if(status.availability!=="available"||status.scopeBindingVersion!==1||!status.granted.includes(record.type)||!fresh||fresh.revision!==connection.revision||fresh.user_id!==connection.user_id||fresh.person_id!==connection.person_id||person?.user_id!==connection.user_id||await owner()!==connection.user_id)return null;
 return {scope:{user_id:connection.user_id,person_id:connection.person_id},revision:connection.revision};
}

/** Obtain a current authoritative read, never treat a cached ACK as permission to keep a fact. */
async function connectReviewEvidence(lab:ConnectReviewLab,connection:ConnectConnection,record:ConnectRecord,row:RegistroSaude,explicit:boolean):Promise<ConnectReviewEvidence|null>{
 const scope={user_id:connection.user_id,person_id:connection.person_id};
 const active=()=>activeReviewBinding(connection,record);
 const activeScope=async()=>(await active())?.scope??null;
 const facts=await readHealthFactHeads(lab.rpc,lab.cap,lab.baseline,activeScope,scope,[row]);
 const c:HealthReviewCase={scope,facts,source:healthSourceRef(scope,record)};
 let result=await readHealthReview(lab.rpc,lab.cap,lab.baseline,activeScope,c);
 if(explicit){
  const choice={kind:"keep_fact" as const,id:row.id!};
  const previous=await db.health_connect_imports.get("hc-review-v1:"+healthReviewCaseKey(c));
  const old=previous?.authority_intent;
  if(previous&&(previous.user_id!==scope.user_id||previous.person_id!==scope.person_id||!old))throw Error("Identidade local de revisão inválida.");
  if(old&&old.bindingRevision!==connection.revision)throw Error("Intenção de vínculo anterior exige reconciliação.");
  let intent:HealthReviewIntent;
  if(old&&!old.ack){
   if(!sameReview(old.request.case,c)||!sameReview(old.request.choice,choice))throw Error("Intenção anterior não reconciliada.");
   intent=old;
  }else if(result&&sameReview(result.receipt.choice,choice)){
   return {case:c,result};
  }else{
   const expected=result?.receipt.operation??old?.ack?.receipt.operation??null;
   intent={request:{version:1,operation:crypto.randomUUID(),expected,case:c,choice},bindingRevision:connection.revision,ack:null};
  }
  if(healthReviewIntentId(intent.request)!=="hc-review-v1:"+healthReviewCaseKey(c))throw Error("Caso de revisão mudou.");
  result=await runHealthReviewIntent(createHealthConnectReviewIntentPort(db),lab.rpc,lab.cap,lab.baseline,active,intent);
  if(!result||result.receipt.operation!==intent.request.operation||!sameReview(result.receipt.choice,choice))throw Error("Decisão HC não confirmada; mantenha a revisão.");
 }
 const choice=activeHealthReview(scope,c,result,true);
 return result&&choice?.kind==="keep_fact"&&choice.id===row.id?{case:c,result}:null;
}

function currentKeepEvidence(evidence:ConnectReviewEvidence|undefined,connection:ConnectConnection,record:ConnectRecord,row:RegistroSaude|undefined){
 if(!evidence||!row?.id)return false;
 const scope={user_id:connection.user_id,person_id:connection.person_id};
 const ref=evidence.case.facts[0];
 if(evidence.case.facts.length!==1||ref.id!==row.id||ref.digest!==healthFactDigest(scope,row)||!sameReview(evidence.case.source,healthSourceRef(scope,record)))return false;
 const choice=activeHealthReview(scope,evidence.case,evidence.result,true);
 return choice?.kind==="keep_fact"&&choice.id===row.id;
}
function reviewProofs(ids:readonly string[],rows:readonly RegistroSaude[]){
 return [...new Set(ids)].sort().map(id=>{
  const found=rows.filter(r=>r.id===id);
  if(found.length!==1)throw Error("Registro de revisão indisponível.");
  const row=found[0];
  const fields=["id","user_id","person_id","source","source_record_id","tipo","data","horario","inicio_em","fim_em","duracao_minutos","valor_numerico","valor_medicao","unidade_medida","nome","device_id"] as const;
  return {id,digest:SHA256(JSON.stringify(fields.map(k=>Reflect.get(row,k)??null))).toString()};
 });
}
async function owner() {
  const { data, error } = await getLocalFirstAuthUser();
  if (error || !data.user) throw new Error("Entre na sua conta para conectar os dados.");
  return data.user.id;
}
export async function saveConnectConnection(input: Pick<ConnectConnection,"person_id"|"types"|"device_ids"|"auto_sync">, confirmed:boolean) {
  const uid = await owner();
  const types = [...new Set(input.types)];
  if (!types.length || types.some(t => !CONNECT_METRICS.includes(t))) throw new Error("Selecione os dados que deseja importar.");
  const row: ConnectConnection = { ...input, types, device_ids: Object.fromEntries(types.filter(type => input.device_ids[type]).map(type => [type,input.device_ids[type]])), id: uid, user_id: uid, revision: crypto.randomUUID(), last_synced: null, last_error: null };
  // Check the intended person before any persistent Android binding. No implicit migration.
  if((await db.persons.get(input.person_id))?.user_id!==uid)throw Error("Pessoa não pertence à conta atual.");
  for(const [type,id] of Object.entries(row.device_ids)){if(!id)continue;const d=await db.health_devices.get(id);if(!d||d.user_id!==uid||d.person_id!==input.person_id||!d.active||!d.capabilities.includes(type as import('@/lib/health-profile/types').HealthMetric))throw Error('Confira o aparelho relacionado à medida.');}
  await confirmConnectDevice(healthConnectBridge,uid,input.person_id,confirmed);
  if(await owner()!==uid)throw Error("A conta mudou durante a autorização.");
  await db.transaction("rw", [db.persons,db.health_devices,db.health_connect_connections],async () => {
    const person = await db.persons.get(input.person_id);
    if (person?.user_id !== uid) throw new Error("Pessoa não pertence à conta atual.");
    for (const [type,id] of Object.entries(row.device_ids)) {
      if (!id) continue;
      const d = await db.health_devices.get(id);
      if (!d || d.user_id !== uid || d.person_id !== input.person_id || !d.active || !d.capabilities.includes(type as any)) throw new Error("Confira o aparelho relacionado à medida.");
    }
    await db.health_connect_connections.put(row);
  });
  return row;
}
/** Separate nutrition consent; rebind/revoke invalidates every outstanding review generation. */
export async function setConnectNutritionConsent(personId:string,expectedRevision:string,enabled:boolean) {
  const uid=await owner();
  if(typeof enabled!=="boolean"||!expectedRevision)throw Error("Consentimento inválido.");
  if(enabled){await verifyConnectDevice(healthConnectBridge,uid,personId);if(await owner()!==uid)throw Error('A conta mudou durante a autorização.');}
  return db.transaction("rw",[db.persons,db.health_connect_connections],async()=>{
    const person=await db.persons.get(personId),current=await db.health_connect_connections.get(uid);
    if(!person||person.user_id!==uid||!current||current.id!==uid||current.user_id!==uid||current.person_id!==personId||current.revision!==expectedRevision)throw Error("Vínculo mudou. Reabra a conexão.");
    const row:ConnectConnection={...current,nutrition_read:enabled,revision:crypto.randomUUID()};
    await db.health_connect_connections.put(row);return row;
  });
}
export async function disconnectHealthConnect() {
  const uid = await owner();
  await db.health_connect_connections.delete(uid);
}
/** The ledger prevents deleted imports from returning on a later scan. No health data is written to Android. */
export async function importConnectRecords(connection: ConnectConnection, raw: ConnectRecord[], explicit?:ExplicitOverlap,lab?:ConnectReviewLab) {
  if (await owner() !== connection.user_id) throw new Error("A conta mudou durante a leitura.");
  await verifyConnectDevice(healthConnectBridge,connection.user_id,connection.person_id);
  if (raw.length > 6000) throw new Error("Muitos dados recebidos. Reduza o período de importação.");
  if(explicit&&(raw.length!==1||!Number.isFinite(Date.parse(explicit.readAt))))throw Error("Revisão inválida.");
  if(lab&&explicit?.decision==="distinct"&&(!lab.canonical||lab.canonical.baseline!==lab.baseline))throw Error("Separação HC exige proteção CAS canônica ainda não certificada.");
  const seen = new Map<string,string>();
  let invalid = 0;
  const normalized = raw.flatMap(input => {
    try {
      if(input.lastModified!==undefined&&typeof input.lastModified!=="string")throw Error("Versão externa inválida.");
      const r = minimizeConnectReviewRecord(input);
      if (!connection.types.includes(r.type)) throw new Error("Tipo não autorizado.");
      if(r.lastModified!==undefined&&(!Number.isFinite(Date.parse(r.lastModified))||!r.lastModified.includes("T")))throw Error("Versão externa inválida.");
      const record = normalizeConnectRecord(r,explicit?Date.parse(explicit.readAt):Date.now());
      const identity=JSON.stringify(r);const previous=seen.get(record.source_record_id);
      if(previous!==undefined){if(previous!==identity)throw Error('Versões externas divergentes na mesma leitura.');return [];}
      seen.set(record.source_record_id,identity); return [{...record,raw:r}];
    } catch(e) { if(e instanceof Error&&e.message==='Versões externas divergentes na mesma leitura.')throw e;invalid++; return []; }
  });
  // Stable UUIDs also survive a fresh local cache before the remote pull finishes.
  const ids = new Map(await Promise.all(normalized.map(async n => {
    const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([connection.user_id,connection.person_id,n.source_record_id])));
    const hex = Array.from(new Uint8Array(bytes)).map(v=>v.toString(16).padStart(2,"0")).join("").slice(0,32).split("");
    hex[12]="8";hex[16]=((parseInt(hex[16],16)&3)|8).toString(16);
    const h=hex.join("");return [n.source_record_id,`${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`] as const;
  })));
  if(explicit&&normalized.length!==1)throw Error("Não foi possível validar a evidência original.");
  const livePermission=await healthConnectBridge.status();
  if(livePermission.availability!=='available'||livePermission.scopeBindingVersion!==1||normalized.some(n=>!livePermission.granted.includes(n.raw.type)))throw Error('Permissão ou vínculo indisponível durante a confirmação. Nenhum dado foi alterado.');
  await verifyConnectDevice(healthConnectBridge,connection.user_id,connection.person_id);
  if (await owner() !== connection.user_id) throw new Error("A conta mudou durante a preparação dos dados.");
  // Read outside Dexie transactions. Recheck the exact scoped preimage inside the transaction.
  // Only keep/no-write is adopted in this lane. Changed canonical facts must not fall back to generic upsert.
  const authorityReads=new Map<string,ConnectReviewEvidence>();
  const distinctRequests=new Map<string,CanonicalDistinctReview>();
  if(lab){
    const rows=(await db.registros_saude.where("person_id").equals(connection.person_id).toArray()).filter(r=>r.user_id===connection.user_id);
    for(const {raw:record,...n} of normalized){
      const key=JSON.stringify([connection.user_id,connection.person_id,n.source_record_id]);
      const ledger=await db.health_connect_imports.get(key);
      if(ledger?.canonical_pending){if(explicit)throw Error("Há separação HC aguardando confirmação.");continue;}
      const exact=rows.filter(r=>r.source==="health_connect"&&r.source_record_id===n.source_record_id);
      if(exact.length>1)throw Error("Identidade externa duplicada no histórico.");
      const existing=exact[0];
      let candidates:string[]=[];
      if(existing&&!ledger?.source_revision&&Object.entries(n).some(([k,v])=>k!=="observacoes"&&(Reflect.get(existing,k)??null)!==(v??null)))candidates=existing.id?[existing.id]:[];
      else if(!existing){
        candidates=connectOverlapIds(connection,n,record,rows);
        const alias=ledger?.record_id??ledger?.legacy_record_id;
        if(alias&&!candidates.includes(alias)&&rows.some(r=>r.id===alias))candidates.push(alias);
      }
      if(explicit){
        if(!ledger?.review||!["pending","source_conflict"].includes(ledger.review.state)||ledger.user_id!==connection.user_id||ledger.person_id!==connection.person_id||explicit.key!==key||ledger.review.read_at!==explicit.readAt||!sameProviderEvidence(ledger.review.record,record)||!sameReview(explicit.record,record)||!sameReview(ledger.review.candidate_proofs,reviewProofs(candidates,rows))||(explicit.decision==="keep"&&(candidates.length!==1||candidates[0]!==explicit.candidateId)))throw Error("Revisão HC mudou ou exige resolução individual.");
      }
      if(explicit?.decision==="distinct"){
        if(existing||ledger?.review?.state!=="pending"||!canSeparateConnectOverlap(record)||!candidates.length)throw Error("Separação HC não disponível para esta origem.");
        const scope={user_id:connection.user_id,person_id:connection.person_id};
        const active=async()=>(await activeReviewBinding(connection,record))?.scope??null;
        const selected=rows.filter(row=>row.id&&candidates.includes(row.id));
        if(selected.length!==candidates.length)throw Error("Fatos de revisão mudaram.");
        const facts=await readHealthFactHeads(lab.rpc,lab.cap,lab.baseline,active,scope,selected);
        const reviewCase:HealthReviewCase={scope,facts,source:healthSourceRef(scope,record)};
        const current=await readHealthReview(lab.rpc,lab.cap,lab.baseline,active,reviewCase);
        const previous=await db.health_connect_imports.get("hc-review-v1:"+healthReviewCaseKey(reviewCase));
        const old=previous?.authority_intent;
        if(previous&&(!old||previous.user_id!==scope.user_id||previous.person_id!==scope.person_id||old.bindingRevision!==connection.revision||!old.ack))throw Error("Intenção anterior exige reconciliação.");
        const request=validateHealthReviewRequest({version:1,operation:crypto.randomUUID(),expected:current?.receipt.operation??old?.ack?.receipt.operation??null,case:reviewCase,choice:{kind:"distinct"}});
        distinctRequests.set(key,{sourceKey:key,readAt:explicit.readAt,request});
        continue;
      }
      if(candidates.length!==1)continue;
      const row=rows.find(r=>r.id===candidates[0]);
      if(!row)continue;
      const proof=await connectReviewEvidence(lab,connection,record,row,!!explicit).catch(error=>{if(explicit)throw error;return null;});
      if(proof)authorityReads.set(key,proof);
    }
    if(explicit&&!authorityReads.has(explicit.key)&&!distinctRequests.has(explicit.key))throw Error("Decisão HC não confirmada.");
    await verifyConnectDevice(healthConnectBridge,connection.user_id,connection.person_id);
    const status=await healthConnectBridge.status();
    if(status.availability!=="available"||status.scopeBindingVersion!==1||normalized.some(n=>!status.granted.includes(n.raw.type))||await owner()!==connection.user_id)throw Error("Permissão ou vínculo mudou durante a revisão.");
  }
  let added = 0, updated = 0, duplicate = 0, deleted = 0, ambiguous = 0, kept = 0, staged = 0;
  const stamp = new Date().toISOString();
  await db.transaction("rw", [db.persons,db.health_devices,db.registros_saude,db.syncQueue,db.health_connect_connections,db.health_connect_imports],async () => {
    const fresh = await db.health_connect_connections.get(connection.id);
    const person = await db.persons.get(connection.person_id);
    if (fresh?.revision !== connection.revision || fresh.user_id!==connection.user_id || fresh.person_id!==connection.person_id || person?.user_id !== connection.user_id) throw new Error("O vínculo mudou durante a leitura. Tente novamente.");
    const rows = (await db.registros_saude.where("person_id").equals(connection.person_id).toArray()).filter(r => r.user_id === connection.user_id);
    for (const {raw:providerRecord,...n} of normalized) {
      const key = JSON.stringify([connection.user_id,connection.person_id,n.source_record_id]);
      const ledger = await db.health_connect_imports.get(key);
      if(ledger&&(ledger.user_id!==connection.user_id||ledger.person_id!==connection.person_id))throw Error("Ledger HC fora do escopo.");
      if(ledger?.authority_required&&!lab)throw Error("Revisão HC exige autoridade durável; nenhuma decisão local substituta é permitida.");
      if(ledger?.canonical_pending){if(explicit)throw Error("Há separação HC aguardando confirmação.");ambiguous++;continue;}
      const exact=rows.filter(r=>r.source==="health_connect"&&r.source_record_id===n.source_record_id);
      if(exact.length>1)throw Error("Identidade externa duplicada no histórico. Revise antes de sincronizar.");
      const existing=exact[0];
      const legacyAlias=ledger?.record_id&&!existing?rows.find(r=>r.id===ledger.record_id&&r.source_record_id!==n.source_record_id):undefined;
      if(ledger?.record_id&&!existing&&!legacyAlias){deleted++;continue;}
      const differs=!!existing&&Object.entries(n).some(([k,v])=>k!=='observacoes'&&((Reflect.get(existing,k)??null)!==(v??null)));
      if(existing&&differs&&!ledger?.source_revision){
        // Observation time is not a provider revision. Preserve unversioned changes for review.
        if(!existing.id)throw Error('Registro externo sem identidade canônica.');
        const verified=!!lab&&currentKeepEvidence(authorityReads.get(key),connection,providerRecord,existing);
        if(explicit&&(!verified||ledger?.review?.state!=="source_conflict"||ledger.review.read_at!==explicit.readAt||!sameProviderEvidence(ledger.review.record,providerRecord)||!sameReview(ledger.review.candidate_proofs,reviewProofs([existing.id],rows))))throw Error("Revisão de origem mudou.");
        // Keep the canonical record and unversioned source evidence, without manufacturing a provider revision.
        await db.health_connect_imports.put({id:key,user_id:connection.user_id,person_id:connection.person_id,record_id:existing.id,...(lab?{authority_required:true as const}:{}),...(ledger?.legacy_record_id?{legacy_record_id:ledger.legacy_record_id}:{}),review:{state:verified?"kept_existing":"source_conflict",record:providerRecord,candidate_ids:[existing.id],candidate_proofs:reviewProofs([existing.id],rows),read_at:stamp,...(verified?{reviewed_at:stamp}:{})}});
        if(verified){kept++;continue;}
        ambiguous++;continue;
      }
      if(existing&&ledger?.source_revision){
        if(!providerRecord.lastModified||Date.parse(providerRecord.lastModified)<Date.parse(ledger.source_revision)){invalid++;continue;}
        if(Date.parse(providerRecord.lastModified)===Date.parse(ledger.source_revision)&&Object.entries(n).some(([k,v])=>k!=="observacoes"&&((existing as any)[k]??null)!==(v??null))){invalid++;continue;}
      }
      const matches=existing?[]:connectOverlapIds(connection,n,providerRecord,rows);
      const historicalCandidate=legacyAlias?.id??ledger?.legacy_record_id;
      if(historicalCandidate&&!matches.includes(historicalCandidate)&&rows.some(r=>r.id===historicalCandidate))matches.push(historicalCandidate);
      const proofs=reviewProofs(matches,rows);
      const sameProofs=!!ledger?.review?.candidate_proofs&&JSON.stringify(ledger.review.candidate_proofs)===JSON.stringify(proofs);
      if(!lab&&!explicit&&!existing&&ledger?.review?.state==='kept_existing'&&sameProofs&&ledger.review.candidate_ids.length===1&&matches.includes(ledger.review.candidate_ids[0])&&sameProviderEvidence(ledger.review.record,providerRecord)){kept++;continue;}
      if(lab&&!explicit&&!existing&&matches.length===1&&currentKeepEvidence(authorityReads.get(key),connection,providerRecord,rows.find(r=>r.id===matches[0]))){
        await db.health_connect_imports.put({id:key,user_id:connection.user_id,person_id:connection.person_id,authority_required:true,review:{state:"kept_existing",record:providerRecord,candidate_ids:matches,candidate_proofs:proofs,read_at:stamp,reviewed_at:stamp},...(ledger?.legacy_record_id?{legacy_record_id:ledger.legacy_record_id}:{})});
        kept++;continue;
      }
      const pending=ledger?.review?.state==='pending'||ledger?.review?.state==='kept_existing';
      let resolvedReview:import("@/lib/health-connect/types").ConnectImport["review"];
      if(explicit){
        if(explicit.decision!=="keep"&&explicit.decision!=="distinct")throw Error("Decisão de revisão inválida.");
        if(explicit.key!==key||!pending||!sameProofs||!sameProviderEvidence(explicit.record,ledger!.review!.record)||!sameProviderEvidence(providerRecord,explicit.record)||existing||ledger!.review!.state!=="pending"||ledger!.review!.read_at!==explicit.readAt)throw Error("A revisão mudou. Reabra os registros pendentes.");
        if(explicit.decision==="keep"){
          if(!explicit.candidateId||!matches.includes(explicit.candidateId))throw Error("O registro escolhido mudou. Revise novamente.");
          if(lab&&(matches.length!==1||!currentKeepEvidence(authorityReads.get(key),connection,providerRecord,rows.find(r=>r.id===explicit.candidateId))))throw Error("Recibo HC obsoleto; reabra a revisão.");
          await db.health_connect_imports.put({id:key,user_id:connection.user_id,person_id:connection.person_id,...(lab?{authority_required:true as const}:{}),review:{...ledger!.review!,record:providerRecord,state:"kept_existing",candidate_ids:[explicit.candidateId],reviewed_at:stamp},...(ledger?.legacy_record_id?{legacy_record_id:ledger.legacy_record_id}:{})});
          kept++;continue;
        }
        if(!canSeparateConnectOverlap(providerRecord))throw Error("Totais ou médias diárias não podem ser somados a outra medida do mesmo dia.");
        resolvedReview={state:"confirmed_distinct",record:providerRecord,candidate_ids:matches,candidate_proofs:proofs,read_at:explicit.readAt,reviewed_at:stamp};
      }else if(!existing&&(matches.length||pending)){
        // Retain evidence in the existing scoped local ledger. No record creation, suppression
        // as duplicate, or identity link on similarity alone. Re-reading cannot erase review.
        await db.health_connect_imports.put({id:key,user_id:connection.user_id,person_id:connection.person_id,...(lab?{authority_required:true as const}:{}),review:{state:"pending",record:providerRecord,candidate_ids:matches,candidate_proofs:proofs,read_at:stamp},...(legacyAlias?.id||ledger?.legacy_record_id?{legacy_record_id:legacyAlias?.id??ledger?.legacy_record_id}:{})});
        ambiguous++;continue;
      }
      let deviceId = connection.device_ids[n.tipo];
      if (deviceId) {
        const d = await db.health_devices.get(deviceId);
        if (!d || d.user_id !== connection.user_id || d.person_id !== connection.person_id || !d.active || !d.capabilities.includes(n.tipo)) deviceId = undefined;
      }
      const fields = { ...n, observacoes: existing?.observacoes ?? n.observacoes };
      const row: RegistroSaude = { ...existing, ...fields, ...normalizeRegistroSaudeFields(fields), id: existing?.id || ids.get(n.source_record_id)!, user_id:connection.user_id,person_id:connection.person_id,source:"health_connect",device_id:existing ? existing.device_id : deviceId || null,created_at:existing?.created_at || stamp,updated_at:stamp,synced:false };
      const changed = !existing || differs;
      if (changed) {
        if(lab){
          if(!lab.canonical||lab.canonical.baseline!==lab.baseline)throw Error("Escrita clínica HC exige CAS canônico ainda não certificado; nenhum upsert legado autorizado.");
          const distinct=explicit?.decision==="distinct"?distinctRequests.get(key):undefined;
          if(explicit?.decision==="distinct"&&!distinct)throw Error("Separação sem intenção de revisão.");
          await stageCanonicalHealthWrite(db,lab.canonical,{user_id:connection.user_id,person_id:connection.person_id},existing??null,row,existing?'update':'create',connection.revision,undefined,distinct);
          if(distinct){staged++;ambiguous++;continue;}
        }else{
          await assertLegacyCanonicalWriteAllowed(db,{user_id:connection.user_id,person_id:connection.person_id},row.id!);
          await db.registros_saude.put(row);
          await enfileirarOperacao("registros_saude",existing ? "update" : "add",row,{dispatchSync:false});
        }
        if (existing) { updated++; rows[rows.indexOf(existing)] = row; } else { added++; rows.push(row); }
      } else duplicate++;
      await db.health_connect_imports.put({id:key,user_id:connection.user_id,person_id:connection.person_id,record_id:row.id!,...(lab||ledger?.authority_required?{authority_required:true as const}:{}),source_observed_at:providerRecord.time,...(ledger?.legacy_record_id?{legacy_record_id:ledger.legacy_record_id}:{}),...(providerRecord.lastModified?{source_revision:providerRecord.lastModified}:{}),...(resolvedReview||ledger?.review?{review:resolvedReview??ledger!.review}: {})});
    }
    if(!explicit)await db.health_connect_connections.update(connection.id,{last_synced:stamp,last_error:invalid ? `${invalid} registro(s) fora do contrato foram ignorados.` : null});
  });
  if (added || updated || staged) solicitarProcessamentoSync();
  return { added,updated,duplicate,deleted,invalid,ambiguous,kept,staged };
}

/** Explicit foreground resolution, using the existing canonical writer and the exact local pending preimage. */
export async function resolveConnectOverlap(personId:string,revision:string,key:string,decision:"keep"|"distinct",candidateId?:string,lab?:ConnectReviewLab){
 const uid=await owner(),connection=await db.health_connect_connections.get(uid),entry=await db.health_connect_imports.get(key);
 if(!connection||connection.person_id!==personId||connection.revision!==revision||!entry||entry.user_id!==uid||entry.person_id!==personId||!entry.review||(entry.review.state!=="pending"&&!(lab&&decision==="keep"&&entry.review.state==="source_conflict")))throw Error("Vínculo ou revisão mudou.");
 const status=await healthConnectBridge.status();
 if(status.availability!=="available"||!status.granted.includes(entry.review.record.type))throw Error("Autorize novamente a leitura deste tipo.");
 const record=minimizeConnectReviewRecord(entry.review.record);
 return importConnectRecords(connection,[record],{key,record,decision,candidateId,readAt:entry.review.read_at},lab);
}
