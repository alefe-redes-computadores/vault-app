/** CN02: communication history, never clinical state or scheduling authority. */
export const INBOX_CATEGORIES=["doses","consultas","exames","retiradas","renovacoes","documentos","lembretes_saude","insights"] as const;
export type InboxCategory=typeof INBOX_CATEGORIES[number];
export type InboxDestination={kind:"brain"|"exam_session"|"consulta"|"cirurgia"|"exame"|"retirada"|"renovacao"|"checkin"|"medicamento"|"documento"|"lembrete"|"rotina";id:string;parentId?:string};
export type InboxCommunication={
 id:string;user_id:string;person_id:string;category:InboxCategory;
 title:string;body:string;destination:InboxDestination;source_key?:string;
 created_at:string;scheduled_for?:string;produced_at?:string;
 accepted_at?:string;delivered_at?:string;viewed_at?:string;read_at?:string;
 dismissed_at?:string;cancelled_at?:string;
};
const identifier=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=512&&!/[\u0000-\u001f\u007f]/.test(v)&&v.trim()===v;
const instant=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const kinds=new Set(["brain","exam_session","consulta","cirurgia","exame","retirada","renovacao","checkin","medicamento","documento","lembrete","rotina"]);
const mutable=["produced_at","accepted_at","delivered_at","viewed_at","read_at","dismissed_at","cancelled_at"] as const;
export function validInboxCommunication(value:unknown):value is InboxCommunication{
 if(!value||typeof value!=="object")return false;
 const x=value as InboxCommunication,d=x.destination;
 return typeof x.id==="string"&&/^cn02-[0-9a-f]{64}$/.test(x.id)&&(x.source_key===undefined||/^cn02-[0-9a-f]{64}$/.test(x.source_key))&&identifier(x.user_id)&&identifier(x.person_id)&&INBOX_CATEGORIES.includes(x.category)&&
  typeof x.title==="string"&&x.title.length>0&&x.title.length<=200&&typeof x.body==="string"&&x.body.length<=1000&&
  !!d&&kinds.has(d.kind)&&identifier(d.id)&&((d.kind!=="exam_session"&&d.kind!=="checkin")||identifier(d.parentId))&&
  instant(x.created_at)&&(x.scheduled_for===undefined||instant(x.scheduled_for))&&mutable.every(k=>x[k]===undefined||instant(x[k]))&&
  (!x.accepted_at||!!x.scheduled_for);
}
const earliest=(a?:string,b?:string)=>a&&b?(a<b?a:b):a||b;
const immutable=(x:InboxCommunication)=>JSON.stringify([x.id,x.user_id,x.person_id,x.category,x.title,x.body,x.destination.kind,x.destination.id,x.destination.parentId??null,x.source_key??null,x.scheduled_for??null]);
/** Union independent communications. A read or receipt can never erase another fact.
 * A conflicting immutable identity is an error, not silent last-writer-wins. */
export function mergeInboxCommunications(groups:readonly (readonly InboxCommunication[]|undefined)[],userId:string):InboxCommunication[]{
 const map=new Map<string,InboxCommunication>();
 for(const group of groups)for(const x of group??[]){
  if(!validInboxCommunication(x)||x.user_id!==userId)throw Error("Comunicação inválida ou fora da conta.");
  const prior=map.get(x.id);
  if(!prior){map.set(x.id,{...x});continue;}
  if(immutable(prior)!==immutable(x))throw Error("Identidade de comunicação conflitante.");
  const next={...prior,created_at:earliest(prior.created_at,x.created_at)!};
  for(const field of mutable){const at=earliest(prior[field],x[field]);if(at)next[field]=at;}
  map.set(x.id,next);
 }
 return [...map.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
export function inboxReceiptContains(expected:InboxCommunication[],receipt:unknown,userId:string):boolean{
 try{
  if(!Array.isArray(receipt))return false;
  const actual=mergeInboxCommunications([receipt],userId),merged=mergeInboxCommunications([actual,expected],userId);
  const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).filter(([,x])=>x!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,x])=>[k,stable(x)])):v;
  return JSON.stringify(stable(actual))===JSON.stringify(stable(merged));
 }catch{return false;}
}
export function communicationState(row:InboxCommunication,now=Date.now()){
 if(row.delivered_at)return "entrega_confirmada" as const;
 if(row.cancelled_at)return "cancelada" as const;
 if(row.accepted_at&&row.scheduled_for)return Date.parse(row.scheduled_for)>now?"agendada" as const:"entrega_desconhecida" as const;
 return row.produced_at?"produzida" as const:"criada" as const;
}
/** Upcoming alarms are not received messages. Unknown delivery is history, not unread. */
export function inboxRows(rows:readonly InboxCommunication[],userId:string,personId:string,now=Date.now()){
 if(!userId||!personId)return [];
 return rows.filter(r=>r.user_id===userId&&r.person_id===personId&&validInboxCommunication(r))
  .filter(r=>r.delivered_at||r.produced_at||r.cancelled_at||(r.accepted_at&&r.scheduled_for&&Date.parse(r.scheduled_for)<=now))
  .sort((a,b)=>inboxDisplayTime(b).localeCompare(inboxDisplayTime(a))||a.id.localeCompare(b.id));
}
export const inboxDisplayTime=(r:InboxCommunication)=>r.produced_at||r.delivered_at||r.cancelled_at||r.scheduled_for||r.created_at;
export const isInboxUnread=(r:InboxCommunication)=>!!(r.produced_at||r.delivered_at)&&!r.cancelled_at&&!r.read_at&&!r.dismissed_at;
/** CN03/CN05: presentation projection from the existing producers, not a new
 * clinical priority scale. Native scheduled communications are user-authorized
 * reminders; internal Brain rows with a source key are emitted only by the
 * existing eligible revision/care-plan reconciler. Legacy unsourced Brain text
 * remains visible as an insight; do not infer priority from wording. */
export type InboxPresentationKind="priority"|"information"|"insight"|"history";
export function inboxPresentationKind(row:InboxCommunication):InboxPresentationKind {
 if(row.cancelled_at||row.dismissed_at||!(row.produced_at||row.delivered_at))return "history";
 if(row.category==="insights"){
  return row.destination.kind==="brain"&&(row.source_key||row.scheduled_for)?"priority":"insight";
 }
 // Other CN02 producers register an exact native schedule. A bare internal
 // information receipt has no evidence of eligibility as a priority reminder.
 return row.scheduled_for?"priority":"information";
}
export const isInboxPriorityUnread=(row:InboxCommunication)=>isInboxUnread(row)&&inboxPresentationKind(row)==="priority";
export function inboxUnreadProjection(rows:readonly InboxCommunication[]){
 const unread:InboxCommunication[]=[],priorityUnread:InboxCommunication[]=[],otherUnread:InboxCommunication[]=[];
 for(const row of rows)if(isInboxUnread(row)){
  unread.push(row);
  (isInboxPriorityUnread(row)?priorityUnread:otherUnread).push(row);
 }
 return {unread,priorityUnread,otherUnread};
}
/** One logical communication per Brain material revision; retain each original
 * receipt in storage. Acknowledgement of the same purpose cannot resurrect
 * another transport variant. A genuinely new revision has a new source key. */
export function hasCommunicatedBrainSource(r:InboxCommunication):boolean{
 return Boolean(r.category==="insights"&&(r.read_at||r.dismissed_at||r.delivered_at||(!r.cancelled_at&&(r.produced_at||r.accepted_at))));
}
export function projectInboxRows(rows:readonly InboxCommunication[]):InboxCommunication[]{
 const groups=new Map<string,InboxCommunication[]>();
 for(const r of rows){
  const key=r.category==="insights"&&r.source_key?JSON.stringify([r.user_id,r.person_id,r.source_key]):r.id;
  const group=groups.get(key);
  if(group)group.push(r);else groups.set(key,[r]);
 }
 return [...groups.values()].map(group=>{
  const row=group.find(r=>!r.cancelled_at&&(r.produced_at||r.delivered_at))??group[0];
  return {...row,read_at:group.reduce<string|undefined>((at,r)=>earliest(at,r.read_at),undefined),dismissed_at:group.reduce<string|undefined>((at,r)=>earliest(at,r.dismissed_at),undefined)};
 }).sort((a,b)=>inboxDisplayTime(b).localeCompare(inboxDisplayTime(a))||a.id.localeCompare(b.id));
}
export function expandInboxSelection(rows:readonly InboxCommunication[],userId:string,personId:string,ids:readonly string[]){
 const selected=new Set(ids),same=rows.filter(r=>r.user_id===userId&&r.person_id===personId);
 const sources=new Set(same.filter(r=>selected.has(r.id)&&r.category==="insights"&&r.source_key).map(r=>r.source_key));
 return same.filter(r=>selected.has(r.id)||r.category==="insights"&&r.source_key&&sources.has(r.source_key)).map(r=>r.id);
}
export function markInboxRows(rows:InboxCommunication[],userId:string,personId:string,ids:readonly string[],action:"read"|"view"|"dismiss",at:string){
 if(!instant(at))throw Error("Instante inválido.");
 const selected=new Set(ids);
 return rows.map(r=>{
  if(r.user_id!==userId||r.person_id!==personId||!selected.has(r.id))return r;
  if(action==="view")return {...r,viewed_at:earliest(r.viewed_at,at)};
  if(action==="read")return {...r,read_at:earliest(r.read_at,at)};
  return {...r,dismissed_at:earliest(r.dismissed_at,at)};
 });
}
/** Full SHA-256, not a native 32-bit alarm id or display string. */
export async function inboxId(parts:readonly unknown[]):Promise<string>{
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(parts)));
 return "cn02-"+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
}

/** Read-only clock boundary: communication state and civil date labels only.
 * It does not schedule notifications, infer delivery or acknowledge records. */
export function nextInboxRefreshAt(rows:readonly InboxCommunication[],userId:string,personId:string,now:number):number{
 const date=new Date(now);
 let next=new Date(date.getFullYear(),date.getMonth(),date.getDate()+1).getTime();
 for(const row of rows){
  if(row.user_id!==userId||row.person_id!==personId||!validInboxCommunication(row)||row.delivered_at||row.cancelled_at||!row.accepted_at||!row.scheduled_for)continue;
  const scheduled=Date.parse(row.scheduled_for);
  if(scheduled>now&&scheduled<next)next=scheduled;
 }
 return next;
}
