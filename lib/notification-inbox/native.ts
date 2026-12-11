import type {LocalNotificationSchema} from "@capacitor/local-notifications";
import {inboxId,hasCommunicatedBrainSource,type InboxCommunication,type InboxCategory,type InboxDestination} from "./domain";
const TRACK="vaultInboxId";
type Extra=Record<string,unknown>;
const asId=(x:unknown)=>typeof x==="string"&&x.length>0&&x.length<=512?x:null;
const readExtra=(v:unknown):Extra=>v&&typeof v==="object"?v as Extra:{};
export const inboxNativeExtra=(extra:unknown)=>{
 const e=readExtra(extra);const id=asId(e[TRACK]),userId=asId(e.userId),personId=asId(e.personId);
 return id&&/^cn02-[0-9a-f]{64}$/.test(id)&&userId&&personId?{id,userId,personId}:null;
};
const warn=()=>{console.warn("[CN02] Histórico de comunicação não pôde ser atualizado.");if(typeof window!=="undefined")window.dispatchEvent(new Event("vault:inbox-storage-error"));};
export function nativeInboxDestination(e:Extra):{category:InboxCategory;destination:InboxDestination}|null{
 const type=e.type,kind=e.eventKind,event=asId(e.eventId);
 if(type==="health_insight"||e.vaultHealthInsight===true){const id=asId(e.insightId);return id?{category:"insights",destination:{kind:"brain",id}}:null;}
 if(type==="care_plan"||e.vaultCarePlan===true){const id=asId(e.carePlanItemId);return id?{category:"insights",destination:{kind:"brain",id,parentId:"care_plan"}}:null;}
 if(type==="health_reminder"){const id=asId(e.reminderId);return id?{category:"lembretes_saude",destination:{kind:"lembrete",id}}:null;}
 if(type==="document_expiry"){const id=asId(e.docId);return id?{category:"documentos",destination:{kind:"documento",id}}:null;}
 if(type==="medication_renewal"){const id=asId(e.medicamentoId);return id?{category:"renovacoes",destination:{kind:"medicamento",id}}:null;}
 if(typeof type==="string"&&["dose_reminder","dose_planned","dose_reminder_group","dose_overdue","dose_overdue_group","dose_stock_review"].includes(type)){
  const id=asId(e.medicamentoId);return {category:"doses",destination:id?{kind:"medicamento",id}:{kind:"rotina",id:"hoje"}};
 }
 if(type==="health_event"){
  if(kind==="exame_m2"&&event&&typeof e.targetRoute==="string"){
   try{const r=new URL(e.targetRoute,"https://vault.invalid");const order=r.searchParams.get("id");if(r.origin==="https://vault.invalid"&&r.pathname==="/saude/exames/pedidos"&&r.searchParams.get("sessao")===event&&asId(order))return {category:"exames",destination:{kind:"exam_session",id:event,parentId:order!}};}catch{/* invalid */}
  }
  if(kind==="cirurgia"&&event)return {category:"consultas",destination:{kind:"cirurgia",id:event}};
  if(kind==="compra"&&event)return {category:"renovacoes",destination:{kind:"renovacao",id:event}};
  if(kind==="checkin"&&event&&typeof e.targetRoute==="string"){
   try{const r=new URL(e.targetRoute,"https://vault.invalid");const source=r.searchParams.get("checkin"),day=r.searchParams.get("dia");if(r.origin==="https://vault.invalid"&&r.pathname==="/saude/lembretes"&&asId(source)&&day&&/^\d+$/.test(day))return {category:"lembretes_saude",destination:{kind:"checkin",id:source!,parentId:day}};}catch{/* invalid */}
  }
  if(kind==="consulta"&&event)return {category:"consultas",destination:{kind:"consulta",id:event}};
  if((kind==="exame"||kind==="retorno")&&event)return {category:"exames",destination:{kind:"exame",id:event}};
  if(kind==="retirada"&&event)return {category:"retiradas",destination:{kind:"retirada",id:event}};
  if(kind==="retirada"&&Array.isArray(e.eventIds)&&e.eventIds.length){const day=typeof e.eventDate==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(e.eventDate)&&Number.isFinite(Date.parse(e.eventDate))&&new Date(e.eventDate+"T12:00:00Z").toISOString().slice(0,10)===e.eventDate?e.eventDate:null;return {category:"retiradas",destination:{kind:"rotina",id:"retiradas",...(day?{parentId:day}:{})}};}
  if(kind==="receita"&&event)return {category:"renovacoes",destination:{kind:"documento",id:event}};
 }
 return null;
}
export async function brainInboxSourceKey(userId:string,personId:string,extra:Extra){
 const target=nativeInboxDestination(extra);
 if(target?.category!=="insights")return undefined;
 const revision=extra.vaultCarePlan===true?extra.careOccurrence:extra.brainRevision;
 if(typeof revision!=="string"&&typeof revision!=="number")return undefined;
 return inboxId(["brain-source",userId,personId,target.destination,revision]);
}
export async function produceInternalBrainCommunication(userId:string,personId:string,extra:Extra,copy:{title:string;body:string}){
 const target=nativeInboxDestination(extra),source_key=await brainInboxSourceKey(userId,personId,extra);
 if(!target||!source_key)return false;
 const {recordInboxCommunication,readNotificationInbox}=await import("@/lib/repositories/notificationInbox");
 if((await readNotificationInbox(userId)).some(r=>r.person_id===personId&&r.source_key===source_key&&hasCommunicatedBrainSource(r)))return false;
 const at=new Date().toISOString();
 await recordInboxCommunication({id:source_key,user_id:userId,person_id:personId,...target,source_key,...copy,created_at:at,produced_at:at});return true;
}
type InboxCopy={title:string;body:string;userId?:string;personId?:string;fingerprint?:string};
async function prepareNative(rows:LocalNotificationSchema[],internalCopy?:ReadonlyMap<number,InboxCopy>){
 const {db}=await import("@/lib/db");
 const {requireLocalFirstUserId}=await import("@/lib/supabase/local-auth");
 const userId=await requireLocalFirstUserId(),now=new Date().toISOString();
 const result:InboxCommunication[]=[],notifications:LocalNotificationSchema[]=[];
 for(const row of rows){
  const e=readExtra(row.extra),target=nativeInboxDestination(e);
  if(!target||e.userId!==undefined&&e.userId!==userId){notifications.push(row);continue;}
  let personId=asId(e.personId);
  if(!personId){
   if(target.destination.kind==="documento"){const d=await db.documents.get(target.destination.id);if(d?.user_id===userId)personId=d.person_id??null;}
   if(target.destination.kind==="medicamento"){const d=await db.medicamentos.get(target.destination.id);if(d?.user_id===userId)personId=d.person_id??null;}
  }
  const person=personId?await db.persons.get(personId):null;
  const at=row.schedule?.at;
  if(!personId||person?.user_id!==userId||!(at instanceof Date)||!Number.isFinite(at.getTime())||row.schedule?.repeats||!row.title||row.title.length>200||(row.body??"").length>1000){notifications.push(row);continue;}
  const scheduled_for=at.toISOString();
  const candidate=internalCopy?.get(row.id);
  // Health-event scheduling spans multiple people and native IDs are 32-bit.
  // Never attach another occurrence's private text even in a hash collision.
  const proposed=target.category==="insights"?candidate:candidate&&candidate.userId===userId&&candidate.personId===personId&&typeof candidate.fingerprint==="string"&&candidate.fingerprint.length>0&&candidate.fingerprint===e.vaultReconcileFingerprint?candidate:undefined;
  const copy=proposed&&proposed.title.length>0&&proposed.title.length<=200&&proposed.body.length<=1000?{title:proposed.title,body:proposed.body}:{title:row.title,body:row.body??""};
  const id=await inboxId([userId,personId,target.category,target.destination,row.id,scheduled_for,copy.title,copy.body,e.brainRevision??null,e.careOccurrence??null]);
  const source_key=await brainInboxSourceKey(userId,personId,e);
  result.push({id,user_id:userId,person_id:personId,...target,...(source_key?{source_key}:{}),...copy,created_at:now,scheduled_for});
  notifications.push({...row,extra:{...e,userId,personId,[TRACK]:id}});
 }
 return {result,notifications};
}
/** Decorate the existing native call, never schedule a second alarm.
 * History failure is surfaced but must not suppress a legitimate medical reminder. */
export async function scheduleWithInbox<T>(rows:LocalNotificationSchema[],schedule:(rows:LocalNotificationSchema[])=>Promise<T>,internalCopy?:ReadonlyMap<number,InboxCopy>):Promise<T>{
 let prepared:Awaited<ReturnType<typeof prepareNative>>|undefined;
 try{
  prepared=await prepareNative(rows,internalCopy);
  if(prepared.result.length){const {recordInboxBatch}=await import("@/lib/repositories/notificationInbox");await recordInboxBatch(prepared.result);}
 }catch{warn();prepared=undefined;}
 const result=await schedule(prepared?.notifications??rows);
 if(prepared?.result.length)try{
  const {recordInboxBatch}=await import("@/lib/repositories/notificationInbox"),at=new Date().toISOString();
  await recordInboxBatch(prepared.result.map(row=>({...row,accepted_at:at,...(row.category==="insights"?{produced_at:at}:{})})));
 }catch{warn();}
 return result;
}
/** Only known pending entries cancelled successfully by their existing owner. */
export async function cancelInboxFacts(pending:readonly {extra?:unknown}[]){
 try{const {recordInboxNativeFact}=await import("@/lib/repositories/notificationInbox");
  for(const n of pending){const fact=inboxNativeExtra(n.extra);if(fact)try{await recordInboxNativeFact(fact.userId,fact.personId,fact.id,"cancelled_at");}catch{warn();}}
 }catch{warn();}
}
/** Receipt is an actual native callback for an exact registered occurrence.
 * No retrospective guessing from pending disappearance or current Brain state. */
export async function observeInboxNative(extra:unknown,tapped=false){
 const fact=inboxNativeExtra(extra);if(!fact)return;
 try{
  const {recordInboxNativeFact,markInboxCommunication}=await import("@/lib/repositories/notificationInbox");
  const at=new Date().toISOString();
  await recordInboxNativeFact(fact.userId,fact.personId,fact.id,"delivered_at",at);
  if(tapped){const action=readExtra(extra).actionId==="dismiss"?"dismiss":"open";await markInboxCommunication(fact.userId,fact.personId,[fact.id],action,at);}
 }catch{warn();}
}
