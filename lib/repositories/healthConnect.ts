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
export async function importConnectRecords(connection: ConnectConnection, raw: ConnectRecord[], explicit?:{key:string;record:ConnectRecord;decision:"keep"|"distinct";candidateId?:string;readAt:string}) {
  if (await owner() !== connection.user_id) throw new Error("A conta mudou durante a leitura.");
  await verifyConnectDevice(healthConnectBridge,connection.user_id,connection.person_id);
  if (raw.length > 6000) throw new Error("Muitos dados recebidos. Reduza o período de importação.");
  if(explicit&&(raw.length!==1||!Number.isFinite(Date.parse(explicit.readAt))))throw Error("Revisão inválida.");
  const seen = new Map<string,string>();
  let invalid = 0;
  const normalized = raw.flatMap(r => {
    try {
      if (!connection.types.includes(r.type)) throw new Error("Tipo não autorizado.");
      if(r.lastModified!==undefined&&(!Number.isFinite(Date.parse(r.lastModified))||!r.lastModified.includes("T")))throw Error("Versão externa inválida.");
      const record = normalizeConnectRecord(r,explicit?Date.parse(explicit.readAt):Date.now());
      const identity=JSON.stringify(r);const previous=seen.get(record.source_record_id);
      if(previous!==undefined){if(previous!==identity)throw Error('Versões externas divergentes na mesma leitura.');return [];}
      seen.set(record.source_record_id,identity); return [{...record,raw:structuredClone(r)}];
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
  let added = 0, updated = 0, duplicate = 0, deleted = 0, ambiguous = 0, kept = 0;
  const stamp = new Date().toISOString();
  await db.transaction("rw", [db.persons,db.health_devices,db.registros_saude,db.syncQueue,db.health_connect_connections,db.health_connect_imports],async () => {
    const fresh = await db.health_connect_connections.get(connection.id);
    const person = await db.persons.get(connection.person_id);
    if (fresh?.revision !== connection.revision || fresh.user_id!==connection.user_id || fresh.person_id!==connection.person_id || person?.user_id !== connection.user_id) throw new Error("O vínculo mudou durante a leitura. Tente novamente.");
    const rows = (await db.registros_saude.where("person_id").equals(connection.person_id).toArray()).filter(r => r.user_id === connection.user_id);
    for (const {raw:providerRecord,...n} of normalized) {
      const key = JSON.stringify([connection.user_id,connection.person_id,n.source_record_id]);
      const ledger = await db.health_connect_imports.get(key);
      const exact=rows.filter(r=>r.source==="health_connect"&&r.source_record_id===n.source_record_id);
      if(exact.length>1)throw Error("Identidade externa duplicada no histórico. Revise antes de sincronizar.");
      const existing=exact[0];
      const legacyAlias=ledger?.record_id&&!existing?rows.find(r=>r.id===ledger.record_id&&r.source_record_id!==n.source_record_id):undefined;
      if(ledger?.record_id&&!existing&&!legacyAlias){deleted++;continue;}
      const differs=!!existing&&Object.entries(n).some(([k,v])=>k!=='observacoes'&&((Reflect.get(existing,k)??null)!==(v??null)));
      if(existing&&differs&&!ledger?.source_revision){
        // Observation time is not a provider revision. Preserve unversioned changes for review.
        if(!existing.id)throw Error('Registro externo sem identidade canônica.');
        await db.health_connect_imports.put({id:key,user_id:connection.user_id,person_id:connection.person_id,record_id:existing.id,...(ledger?.legacy_record_id?{legacy_record_id:ledger.legacy_record_id}:{}),review:{state:'source_conflict',record:providerRecord,candidate_ids:[existing.id],candidate_proofs:reviewProofs([existing.id],rows),read_at:stamp}});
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
      if(!explicit&&!existing&&ledger?.review?.state==='kept_existing'&&sameProofs&&ledger.review.candidate_ids.length===1&&matches.includes(ledger.review.candidate_ids[0])&&JSON.stringify(ledger.review.record)===JSON.stringify(providerRecord)){kept++;continue;}
      const pending=ledger?.review?.state==='pending'||ledger?.review?.state==='kept_existing';
      let resolvedReview:import("@/lib/health-connect/types").ConnectImport["review"];
      if(explicit){
        if(explicit.decision!=="keep"&&explicit.decision!=="distinct")throw Error("Decisão de revisão inválida.");
        if(explicit.key!==key||!pending||!sameProofs||JSON.stringify(explicit.record)!==JSON.stringify(ledger!.review!.record)||JSON.stringify(providerRecord)!==JSON.stringify(explicit.record)||existing||ledger!.review!.state!=="pending"||ledger!.review!.read_at!==explicit.readAt)throw Error("A revisão mudou. Reabra os registros pendentes.");
        if(explicit.decision==="keep"){
          if(!explicit.candidateId||!matches.includes(explicit.candidateId))throw Error("O registro escolhido mudou. Revise novamente.");
          await db.health_connect_imports.put({id:key,user_id:connection.user_id,person_id:connection.person_id,review:{...ledger!.review!,state:"kept_existing",candidate_ids:[explicit.candidateId],reviewed_at:stamp},...(ledger?.legacy_record_id?{legacy_record_id:ledger.legacy_record_id}:{})});
          kept++;continue;
        }
        if(!canSeparateConnectOverlap(providerRecord))throw Error("Totais ou médias diárias não podem ser somados a outra medida do mesmo dia.");
        resolvedReview={state:"confirmed_distinct",record:providerRecord,candidate_ids:matches,candidate_proofs:proofs,read_at:explicit.readAt,reviewed_at:stamp};
      }else if(!existing&&(matches.length||pending)){
        // Retain evidence in the existing scoped local ledger. No record creation, suppression
        // as duplicate, or identity link on similarity alone. Re-reading cannot erase review.
        await db.health_connect_imports.put({id:key,user_id:connection.user_id,person_id:connection.person_id,review:{state:"pending",record:providerRecord,candidate_ids:matches,candidate_proofs:proofs,read_at:stamp},...(legacyAlias?.id||ledger?.legacy_record_id?{legacy_record_id:legacyAlias?.id??ledger?.legacy_record_id}:{})});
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
        await db.registros_saude.put(row);
        await enfileirarOperacao("registros_saude",existing ? "update" : "add",row,{dispatchSync:false});
        if (existing) { updated++; rows[rows.indexOf(existing)] = row; } else { added++; rows.push(row); }
      } else duplicate++;
      await db.health_connect_imports.put({id:key,user_id:connection.user_id,person_id:connection.person_id,record_id:row.id!,source_observed_at:providerRecord.time,...(ledger?.legacy_record_id?{legacy_record_id:ledger.legacy_record_id}:{}),...(providerRecord.lastModified?{source_revision:providerRecord.lastModified}:{}),...(resolvedReview||ledger?.review?{review:resolvedReview??ledger!.review}: {})});
    }
    if(!explicit)await db.health_connect_connections.update(connection.id,{last_synced:stamp,last_error:invalid ? `${invalid} registro(s) fora do contrato foram ignorados.` : null});
  });
  if (added || updated) solicitarProcessamentoSync();
  return { added,updated,duplicate,deleted,invalid,ambiguous,kept };
}

/** Explicit foreground resolution, using the existing canonical writer and the exact local pending preimage. */
export async function resolveConnectOverlap(personId:string,revision:string,key:string,decision:"keep"|"distinct",candidateId?:string){
 const uid=await owner(),connection=await db.health_connect_connections.get(uid),entry=await db.health_connect_imports.get(key);
 if(!connection||connection.person_id!==personId||connection.revision!==revision||!entry||entry.user_id!==uid||entry.person_id!==personId||entry.review?.state!=="pending")throw Error("Vínculo ou revisão mudou.");
 const status=await healthConnectBridge.status();
 if(status.availability!=="available"||!status.granted.includes(entry.review.record.type))throw Error("Autorize novamente a leitura deste tipo.");
 return importConnectRecords(connection,[entry.review.record],{key,record:entry.review.record,decision,candidateId,readAt:entry.review.read_at});
}
