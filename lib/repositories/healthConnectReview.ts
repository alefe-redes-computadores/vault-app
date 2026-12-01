/** Reuses VaultDB. No new schema, queue, write path for canonical clinical facts or background task. */
import type {db as vaultDb} from "../db";
import {canonicalPairJson} from "../vital/nutrition-f2/overlap-pairs";
import {healthReviewIntentId,checkReviewIntentFacts,type HealthReviewIntent,type HealthReviewIntentPort} from "../health-connect/review-session";
import {verifyHealthReviewReceipt} from "../health-connect/review-authority";
const eq=(a:unknown,b:unknown)=>canonicalPairJson(a)===canonicalPairJson(b);
export function createHealthConnectReviewIntentPort(db:typeof vaultDb):HealthReviewIntentPort{
 const tx=async<T>(i:HealthReviewIntent,task:(key:string)=>Promise<T>)=>db.transaction("rw",[db.persons,db.registros_saude,db.health_connect_connections,db.health_connect_imports],async()=>{
  const q=i.request,s=q.case.scope,b=await db.health_connect_connections.get(s.user_id),p=await db.persons.get(s.person_id);
  if(!b||b.user_id!==s.user_id||b.person_id!==s.person_id||p?.user_id!==s.user_id)throw Error("Vínculo da revisão mudou.");
  const rows=(await db.registros_saude.bulkGet(q.case.facts.map(x=>x.id))).filter((x):x is NonNullable<typeof x>=>!!x);
  checkReviewIntentFacts(i,{scope:s,revision:b.revision},rows);
  return task(healthReviewIntentId(q));
 });
 return {
  stage:i=>tx(i,async key=>{
   const s=i.request.case.scope,prev=await db.health_connect_imports.get(key);
   if(prev){
    if(prev.user_id!==s.user_id||prev.person_id!==s.person_id||!prev.authority_intent||prev.review||prev.record_id)throw Error("Identidade local da revisão inválida.");
    const old=prev.authority_intent;
    if(eq(old.request,i.request)&&old.bindingRevision===i.bindingRevision)return structuredClone(old);
    if(!old.ack||i.request.expected!==old.ack.receipt.operation||old.bindingRevision!==i.bindingRevision)throw Error("Há decisão anterior não reconciliada.");
   }
   await db.health_connect_imports.put({id:key,...s,authority_intent:structuredClone(i)});
   return structuredClone(i);
  }),
  confirm:(i,result)=>tx(i,async key=>{
   const a=verifyHealthReviewReceipt(i.request,result),s=i.request.case.scope,row=await db.health_connect_imports.get(key);
   if(!row||row.user_id!==s.user_id||row.person_id!==s.person_id||!row.authority_intent||!eq(row.authority_intent.request,i.request)||row.authority_intent.bindingRevision!==i.bindingRevision)throw Error("Intenção local mudou.");
   await db.health_connect_imports.put({...row,authority_intent:{...row.authority_intent,ack:structuredClone(a)}});
  })
 };
}
