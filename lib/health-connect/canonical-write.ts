/** Existing registros_saude queue extension. Lab-only capability; never a second queue or timer. */
import {SHA256} from 'crypto-js';
import {canonicalPairJson} from '../vital/nutrition-f2/overlap-pairs';
import {HEALTH_FACT_FIELDS,healthFactDigest,validateReviewScope,type HealthReviewRpc,type ReviewScope,type HealthFactRef,type HealthReviewRequest} from './review-authority';
import type {RegistroSaude} from '../types';
export const HC_CANONICAL_PROTOCOL='vault-hc-canonical-v1' as const;
export type CanonicalHead=HealthFactRef&{live:boolean};
export type CanonicalWriteCapability={protocol:typeof HC_CANONICAL_PROTOCOL;baseline:string;enabled:true};
export type CanonicalWriteRequest={version:1;operation:string;scope:ReviewScope;id:string;kind:'create'|'update'|'delete'|'restore';expected:CanonicalHead|null;row:Record<string,unknown>|null};
export type CanonicalDistinctReview={sourceKey:string;readAt:string;request:HealthReviewRequest};
export type CanonicalQueueEnvelope={baseline:string;bindingRevision:string|null;request:CanonicalWriteRequest;distinct?:CanonicalDistinctReview};
export type CanonicalWriteLab={rpc:HealthReviewRpc;cap:CanonicalWriteCapability;active:(scope:ReviewScope,bindingRevision:string|null,request?:CanonicalWriteRequest)=>Promise<ReviewScope|null>};
export type CanonicalWriteAck={status:'applied'|'retry';operation:string;requestDigest:string;active:boolean;head:CanonicalHead};
export function certifiedCanonicalHealthWriteRelease():CanonicalWriteCapability|null{return null;}
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const hex=/^[a-f0-9]{64}$/;
const exact=(v:object,k:readonly string[])=>Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
export const sameCanonical=(a:unknown,b:unknown)=>canonicalPairJson(a)===canonicalPairJson(b);
export const canonicalWriteDigest=(q:CanonicalWriteRequest)=>SHA256(canonicalPairJson(q)).toString();
export function requireCanonicalCapability(cap:CanonicalWriteCapability|null,baseline:string){
 if(!cap||cap.enabled!==true||cap.protocol!==HC_CANONICAL_PROTOCOL||cap.baseline!==baseline||!/^[a-f0-9]{40}$/.test(baseline))throw Error('CAS clínico ainda não certificado; preserve a fila.');
}
export function validateCanonicalHead(h:CanonicalHead,id:string){
 if(!h||!exact(h,['id','revision','digest','live'])||h.id!==id||!uuid.test(h.id)||!Number.isSafeInteger(h.revision)||h.revision<1||!hex.test(h.digest)||typeof h.live!=='boolean')throw Error('Revisão canônica inválida.');
 return structuredClone(h);
}
export function canonicalWire(row:RegistroSaude){return Object.fromEntries(HEALTH_FACT_FIELDS.map(k=>[k,row[k]??null]));}
export function validateCanonicalWrite(q:CanonicalWriteRequest):CanonicalWriteRequest{
 if(!q||!exact(q,['version','operation','scope','id','kind','expected','row'])||q.version!==1||!uuid.test(q.operation)||!uuid.test(q.id)||!['create','update','delete','restore'].includes(q.kind))throw Error('Intenção clínica inválida.');
 const scope=validateReviewScope(q.scope);
 if(q.expected!==null)validateCanonicalHead(q.expected,q.id);
 if(q.kind==='create'?q.expected!==null:!q.expected||q.expected.live!==(q.kind!=='restore'))throw Error('Preimagem clínica inválida.');
 if(q.kind==='delete'?q.row!==null:!q.row||!exact(q.row,HEALTH_FACT_FIELDS)||q.row.id!==q.id||q.row.user_id!==scope.user_id||q.row.person_id!==scope.person_id)throw Error('Payload clínico fora do escopo.');
 if(q.row){
  const digest=healthFactDigest(scope,q.row as unknown as RegistroSaude);
  if(q.kind==='restore'&&digest!==q.expected?.digest)throw Error('Restauração exige fato original.');
  if(q.kind==='update'&&digest===q.expected?.digest)throw Error('Sem mudança do fato.');
 }
 return structuredClone(q);
}
export function verifyCanonicalWriteAck(q:CanonicalWriteRequest,raw:unknown):CanonicalWriteAck{
 const a=raw as CanonicalWriteAck;
 if(!a||!exact(a,['status','operation','requestDigest','active','head'])||!['applied','retry'].includes(a.status)||a.operation!==q.operation||a.requestDigest!==canonicalWriteDigest(q)||a.active!==true)throw Error('ACK clínico ausente ou obsoleto; preservar intenção.');
 const h=validateCanonicalHead(a.head,q.id),digest=q.row?healthFactDigest(q.scope,q.row as unknown as RegistroSaude):q.expected?.digest;
 if(h.revision!==(q.expected?.revision??0)+1||h.live!==(q.kind!=='delete')||h.digest!==digest)throw Error('ACK clínico não corresponde ao fato.');
 return structuredClone(a);
}
