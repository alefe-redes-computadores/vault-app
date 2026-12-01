/** Explicit foreground review intent in existing local import ledger.
 * This is not a second writer or a sync scheduler. Cached ACKs never suppress facts.
 * The caller must obtain the current native/person binding before using the port. */
import type { RegistroSaude } from "../types";
import { canonicalPairJson } from "../vital/nutrition-f2/overlap-pairs";
import { healthFactDigest, healthReviewCaseKey, validateHealthReviewRequest, verifyHealthReviewReceipt, submitHealthReview, readHealthReview, HC_REVIEW_PROTOCOL, type HealthReviewRequest,type HealthReviewResult,type HealthReviewCapability,type HealthReviewRpc,type ReviewScope,type HealthFactRef } from "./review-authority";
export type HealthReviewIntent={request:HealthReviewRequest;bindingRevision:string;ack:HealthReviewResult|null};
export type HealthReviewBinding={scope:ReviewScope;revision:string};
export type HealthReviewIntentPort={
 // Implementations atomically validate binding and canonical facts with the ledger write.
 stage(intent:HealthReviewIntent):Promise<HealthReviewIntent>;
 confirm(intent:HealthReviewIntent,result:HealthReviewResult):Promise<void>;
};
const equal=(a:unknown,b:unknown)=>canonicalPairJson(a)===canonicalPairJson(b);
const check=(v:unknown,m:string)=>{if(!v)throw Error(m);};
export function healthReviewIntentId(request:HealthReviewRequest){return "hc-review-v1:"+healthReviewCaseKey(request.case);}
export function checkReviewIntentFacts(intent:HealthReviewIntent,binding:HealthReviewBinding|null,rows:readonly RegistroSaude[]){
 const q=validateHealthReviewRequest(intent.request);
 check(binding&&binding.revision===intent.bindingRevision&&equal(binding.scope,q.case.scope),"Vínculo da revisão mudou.");
 for(const f of q.case.facts){
  const found=rows.filter(x=>x.id===f.id);
  check(found.length===1&&healthFactDigest(q.case.scope,found[0])===f.digest,"Registro da revisão mudou.");
 }
 return q;
}
export async function readHealthFactHeads(rpc:HealthReviewRpc,cap:HealthReviewCapability|null,baseline:string,active:()=>Promise<ReviewScope|null>,scope:ReviewScope,rows:readonly RegistroSaude[]):Promise<HealthFactRef[]>{
 check(cap?.enabled&&cap.protocol===HC_REVIEW_PROTOCOL&&cap.baseline===baseline&&/^[a-f0-9]{40}$/.test(baseline),"Autoridade HC não certificada.");
 check(equal(await active(),scope),"Conta/pessoa mudou.");
 const expected=new Map(rows.map(r=>[r.id!,healthFactDigest(scope,r)]));
 check(expected.size===rows.length&&rows.length>0&&rows.length<=40,"Fatos inválidos.");
 const res=await rpc.rpc("vault_hc_review_heads",{p_person:scope.person_id,p_ids:[...expected.keys()].sort()});
 check(equal(await active(),scope)&&!res.error&&Array.isArray(res.data),"Leitura de fatos não confirmada.");
 const heads=res.data as HealthFactRef[];
 check(heads.length===expected.size&&new Set(heads.map(x=>x.id)).size===expected.size&&heads.every(x=>x&&Object.keys(x).length===3&&Object.hasOwn(x,"id")&&Object.hasOwn(x,"revision")&&Object.hasOwn(x,"digest")&&Number.isSafeInteger(x.revision)&&x.revision>0&&expected.get(x.id)===x.digest),"Revisão remota diverge do fato local.");
 return heads.slice().sort((a,b)=>a.id.localeCompare(b.id));
}
/** Same operation survives uncertain transport. Never regenerate a request automatically. */
export async function runHealthReviewIntent(port:HealthReviewIntentPort,rpc:HealthReviewRpc,cap:HealthReviewCapability|null,baseline:string,active:()=>Promise<HealthReviewBinding|null>,raw:HealthReviewIntent){
 const intent=structuredClone(raw),q=validateHealthReviewRequest(intent.request);
 check(cap?.enabled&&cap.protocol===HC_REVIEW_PROTOCOL&&cap.baseline===baseline&&/^[a-f0-9]{40}$/.test(baseline),"Autoridade HC não certificada.");
 const bound=async()=>{const b=await active();return b&&b.revision===intent.bindingRevision&&equal(b.scope,q.case.scope)?b.scope:null;};
 check(await bound(),"Vínculo da revisão mudou.");
 const staged=await port.stage({...intent,request:q,ack:null});
 check(equal(staged.request,q)&&staged.bindingRevision===intent.bindingRevision,"Intenção divergente.");
 const result=await submitHealthReview(rpc,cap,baseline,bound,staged.request);
 verifyHealthReviewReceipt(q,result);
 await port.confirm(staged,result);
 // Only a fresh authoritative read may influence projection. Historical ACK is not authority.
 return readHealthReview(rpc,cap,baseline,bound,q.case);
}
