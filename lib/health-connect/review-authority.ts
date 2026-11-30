/** Review authority extension, not a measurement writer. No provider payload in transport.
 * A receipt records a person's explicit choice, not evidence that a provider is clinically correct.
 * Server revisions are independent of device clocks. Current head and exact fact revisions are mandatory.
 * The release stays inert until the cumulative privacy/activation decision. */
import {SHA256} from 'crypto-js';
import {canonicalPairJson} from '../vital/nutrition-f2/overlap-pairs';
import type {ConnectRecord} from './types';
import type {RegistroSaude} from '../types';
export const HC_REVIEW_PROTOCOL='vault-hc-review-v1' as const;
export type ReviewScope={user_id:string;person_id:string};
export type HealthFactRef={id:string;revision:number;digest:string};
export type HealthSourceRef={identity:string;digest:string;aggregate:boolean};
export type HealthReviewCase={scope:ReviewScope;facts:HealthFactRef[];source:HealthSourceRef|null};
export type HealthReviewChoice={kind:'distinct'}|{kind:'keep_fact';id:string};
export type HealthReviewRequest={version:1;operation:string;expected:string|null;case:HealthReviewCase;choice:HealthReviewChoice};
export type HealthReviewReceipt={version:1;operation:string;expected:string|null;caseKey:string;ordinal:number;case:HealthReviewCase;choice:HealthReviewChoice};
export type HealthReviewResult={receipt:HealthReviewReceipt;active:boolean;status:'applied'|'retry'|'read'};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hex=/^[a-f0-9]{64}$/;
const check=(v:unknown,msg:string):void=>{if(!v)throw Error(msg);};
const hash=(v:unknown)=>SHA256(canonicalPairJson(v)).toString();
const same=(a:unknown,b:unknown)=>canonicalPairJson(a)===canonicalPairJson(b);
const validId=(v:unknown):v is string=>typeof v==='string'&&uuid.test(v);
const exact=(v:object,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function validateReviewScope(s:ReviewScope):ReviewScope{
 check(!!s&&exact(s,['user_id','person_id'])&&validId(s.user_id)&&validId(s.person_id),'Escopo HC inválido.');
 return {user_id:s.user_id,person_id:s.person_id};
}
const instant=(v:unknown)=>{if(v===null||v===undefined)return null;check(typeof v==='string'&&Number.isFinite(Date.parse(v)),'Instante de fato inválido.');return new Date(v as string).toISOString();};
const clock=(v:unknown)=>{if(v===null||v===undefined)return null;check(typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v),'Hora de fato inválida.');return String(v).length===5?v+':00':v;};
export const HEALTH_FACT_FIELDS=['id','user_id','person_id','source','source_record_id','categoria','tipo','nome','data','horario','inicio_em','fim_em','duracao_minutos','valor_numerico','valor_medicao','unidade_medida','intensidade','contexto','observacoes','registro_chave','device_id','medicamento_id','tratamento_ids','cid_ids'] as const;
/** Same versioned preimage in JS and PostgreSQL. Wall-clock metadata is not part of the fact. */
export function healthFactDigest(scope:ReviewScope,row:RegistroSaude):string{
 const s=validateReviewScope(scope);check(row.user_id===s.user_id&&row.person_id===s.person_id&&validId(row.id),'Fato HC fora do escopo.');
 return hash(['hc-fact-v1',...HEALTH_FACT_FIELDS.map(k=>k==='inicio_em'||k==='fim_em'?instant(row[k]):k==='horario'?clock(row[k]):row[k]??null)]);
}
export function healthFactRef(scope:ReviewScope,row:RegistroSaude,revision:number):HealthFactRef{
 check(Number.isSafeInteger(revision)&&revision>0,'Revisão do servidor indisponível.');
 return {id:row.id!,revision,digest:healthFactDigest(scope,row)};
}
/** User attestation of the reviewed external observation, not a signed provider assertion.
 * Identity/digest only travel to server. Binding generation remains local and must be rechecked. */
export function healthSourceRef(scope:ReviewScope,raw:ConnectRecord):HealthSourceRef{
 const s=validateReviewScope(scope);check(raw.origin==='com.sec.android.app.shealth'&&typeof raw.id==='string'&&raw.id.length>0&&raw.id.length<=300&&typeof raw.type==='string'&&Number.isFinite(raw.value),'Observação externa inválida.');
 const identity=hash(['hc-source-id-v1',s,raw.origin,raw.type,raw.id]);
 return {identity,digest:hash(['hc-source-observation-v1',identity,instant(raw.time),raw.value,raw.second??null,instant(raw.start),instant(raw.end),raw.dailyAverage===true,raw.dailyTotal===true,instant(raw.lastModified)]),aggregate:raw.dailyAverage===true||raw.dailyTotal===true};
}
export function validateHealthReviewCase(raw:HealthReviewCase):HealthReviewCase{
 const s=validateReviewScope(raw.scope);
 check(exact(raw,['scope','facts','source'])&&Array.isArray(raw.facts)&&raw.facts.length>=1&&raw.facts.length<=40,'Pares HC inválidos.');
 const seen=new Set<string>();const facts=raw.facts.map(f=>{
  check(!!f&&exact(f,['id','revision','digest'])&&validId(f.id)&&Number.isSafeInteger(f.revision)&&f.revision>0&&typeof f.digest==='string'&&hex.test(f.digest)&&!seen.has(f.id),'Identidade/revisão HC inválida.');seen.add(f.id);return {...f};
 }).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const source=raw.source;if(source!==null)check(!!source&&exact(source,['identity','digest','aggregate'])&&hex.test(source.identity)&&hex.test(source.digest)&&typeof source.aggregate==='boolean','Prova externa HC inválida.');
 else check(facts.length===2,'Revisão de fatos exige um par exato.');
 return {scope:s,facts,source:source?{...source}:null};
}
export function healthReviewCaseKey(raw:HealthReviewCase){
 const c=validateHealthReviewCase(raw);return hash(['hc-review-case-v1',c.scope,c.facts.map(f=>f.id),c.source?.identity??null]);
}
export function validateHealthReviewRequest(raw:HealthReviewRequest):HealthReviewRequest{
 check(!!raw&&exact(raw,['version','operation','expected','case','choice'])&&raw.version===1&&validId(raw.operation)&&(raw.expected===null||validId(raw.expected))&&raw.expected!==raw.operation,'Operação HC inválida.');
 const c=validateHealthReviewCase(raw.case),choice=raw.choice;
 check(!!choice&&(choice.kind==='distinct'&&exact(choice,['kind'])||choice.kind==='keep_fact'&&exact(choice,['kind','id'])&&c.facts.some(f=>f.id===choice.id)),'Decisão HC inválida.');
 check(choice.kind!=='distinct'||!c.source?.aggregate,'Total/média diária não pode ser declarado aditivo.');
 check(choice.kind!=='keep_fact'||!c.source||c.facts.length===1,'Conflitos múltiplos exigem revisão individual.');
 return {version:1,operation:raw.operation,expected:raw.expected,case:c,choice:{...choice}};
}
export function verifyHealthReviewReceipt(request:HealthReviewRequest,result:HealthReviewResult):HealthReviewResult{
 const q=validateHealthReviewRequest(request),a=result?.receipt;
 check(!!a&&exact(a,['version','operation','expected','caseKey','ordinal','case','choice'])&&a.version===1&&a.operation===q.operation&&a.expected===q.expected&&a.caseKey===healthReviewCaseKey(q.case)&&Number.isSafeInteger(a.ordinal)&&a.ordinal>=1&&same(a.case,q.case)&&same(a.choice,q.choice)&&typeof result.active==='boolean'&&['applied','retry','read'].includes(result.status),'Recibo HC não confirma a decisão.');
 return structuredClone(result);
}
/** Caller must use complete scoped reads and current canonical proofs. Offline receipts are evidence,
 * not permission to suppress an unresolved fact. Old ACKs never authorize a changed pair. */
export function activeHealthReview(scope:ReviewScope,current:HealthReviewCase,result:HealthReviewResult|null,online:boolean):HealthReviewChoice|null{
 if(!online||!result?.active||result.status!=='read')return null;
 const c=validateHealthReviewCase(current);if(!same(validateReviewScope(scope),c.scope)||!same(c,result.receipt.case)||result.receipt.caseKey!==healthReviewCaseKey(c))return null;
 return verifyHealthReviewReceipt({version:1,operation:result.receipt.operation,expected:result.receipt.expected,case:c,choice:result.receipt.choice},result).receipt.choice;
}
export type HealthReviewRpc={rpc(name:string,args:Record<string,unknown>):PromiseLike<{data:unknown;error:unknown}>};
export type HealthReviewCapability={protocol:typeof HC_REVIEW_PROTOCOL;baseline:string;enabled:true};
export function certifiedHealthConnectReviewRelease():HealthReviewCapability|null{return null;}
/** Explicitly injected laboratory capability. No timer, no direct table DML, no alternative fact writer. */
export async function submitHealthReview(rpc:HealthReviewRpc,cap:HealthReviewCapability|null,baseline:string,active:()=>Promise<ReviewScope|null>,request:HealthReviewRequest){
 const q=validateHealthReviewRequest(structuredClone(request));
 check(cap?.enabled===true&&cap.protocol===HC_REVIEW_PROTOCOL&&/^[a-f0-9]{40}$/.test(baseline)&&cap.baseline===baseline,'Autoridade HC não certificada.');
 check(same(await active(),q.case.scope),'Conta/pessoa mudou.');
 const res=await rpc.rpc('vault_hc_review_apply',{p_request:q});
 check(same(await active(),q.case.scope),'Conta/pessoa mudou durante confirmação.');
 check(!res.error,'Revisão HC não confirmada; manter intenção.');
 return verifyHealthReviewReceipt(q,res.data as HealthReviewResult);
}
export async function readHealthReview(rpc:HealthReviewRpc,cap:HealthReviewCapability|null,baseline:string,active:()=>Promise<ReviewScope|null>,c:HealthReviewCase){
 const q=validateHealthReviewCase(c);check(cap?.enabled===true&&cap.protocol===HC_REVIEW_PROTOCOL&&/^[a-f0-9]{40}$/.test(baseline)&&cap.baseline===baseline,'Autoridade HC não certificada.');
 check(same(await active(),q.scope),'Conta/pessoa mudou.');
 const res=await rpc.rpc('vault_hc_review_read',{p_person:q.scope.person_id,p_case:healthReviewCaseKey(q)});
 check(same(await active(),q.scope),'Conta/pessoa mudou durante leitura.');check(!res.error,'Leitura HC não confirmada.');
 if(res.data===null)return null;const a=res.data as HealthReviewResult;
 if(a.status!=='read'||!a.active||!same(a.receipt.case,q))return null;
 return verifyHealthReviewReceipt({version:1,operation:a.receipt.operation,expected:a.receipt.expected,case:q,choice:a.receipt.choice},a);
}
