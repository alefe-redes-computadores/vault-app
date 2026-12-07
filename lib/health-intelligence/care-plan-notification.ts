import type { BrainCarePlan, BrainCarePlanItem } from "./care-plan";

type CarePlanScheduledEntry = {
  version: 1; signature: string; semanticSignature?: string; notificationId: number;
  score: number; scheduledFor: number; /** V70 rollback alias, not delivery evidence. */ deliveredAt: number;
};
export type CarePlanNotificationMemory = CarePlanScheduledEntry & { activeOccurrences?: CarePlanScheduledEntry[] };
export type CarePlanNotificationDecision = { deliver: boolean; reason: "eligible_first" | "changed" | "escalated" | "unchanged" | "ineligible"; item: BrainCarePlanItem | null; signature: string | null };
const KEY_PREFIX = "vault_brain_care_notification_v70:";
const MAX_ACTIVE_OCCURRENCES = 64;
const stableId = (value: string) => { let hash=2166136261; for(let index=0;index<value.length;index+=1){hash^=value.charCodeAt(index);hash=Math.imul(hash,16777619);} return 1_900_000_000+((hash>>>0)%90_000_000); };
export const carePlanNotificationKey = (ownerKey: string) => `${KEY_PREFIX}${ownerKey}`;
// CE04: operational identity and factual deadline, not ranking or display labels.
export const carePlanNotificationSignature = (item: BrainCarePlanItem) => JSON.stringify([item.id,item.phenomenon,item.occurrenceKey||"",item.dueDate||""]);
const legacySignature = (item: BrainCarePlanItem) => [item.id,item.lane,item.evidenceKind,item.priorityScore,item.dueDate||"",item.supplyRoute||""].join(":");
export const carePlanNotificationId = (ownerKey: string, item: BrainCarePlanItem) => stableId(`${ownerKey}:${item.id}`);
export function isEligibleCarePlanNotification(item: BrainCarePlanItem | null | undefined): item is BrainCarePlanItem {
  if(!item||item.lane!=="now"||item.evidenceKind!=="recorded"||item.confidence==="limited")return false;
  return Boolean(item.id && item.href);
}
function parseEntry(value: unknown): CarePlanScheduledEntry | null {
  if(!value||typeof value!=="object")return null;
  const row=value as Partial<CarePlanScheduledEntry>;
  const scheduledFor=Number.isFinite(row.scheduledFor)?row.scheduledFor:row.deliveredAt;
  if(row.version!==1||typeof row.signature!=="string"||!Number.isInteger(row.notificationId)||!Number.isFinite(row.score)||!Number.isFinite(scheduledFor))return null;
  // CE checkpoint 02 wrote the JSON semantic signature directly; B2391 used a legacy string.
  const semanticSignature=typeof row.semanticSignature==="string"?row.semanticSignature:row.signature.startsWith("[")?row.signature:undefined;
  return {version:1,signature:row.signature,semanticSignature,notificationId:Number(row.notificationId),score:Number(row.score),scheduledFor:Number(scheduledFor),deliveredAt:Number(scheduledFor)};
}
function entries(memory: CarePlanNotificationMemory | null): CarePlanScheduledEntry[] {
  if(!memory)return [];
  const root=parseEntry(memory);
  const all=[...(root?[root]:[]),...(memory.activeOccurrences??[])];
  const unique=new Map<string,CarePlanScheduledEntry>();
  for(const entry of all) {
    const key=entry.semanticSignature??entry.signature;
    if(!unique.has(key))unique.set(key,entry);
  }
  return [...unique.values()].sort((a,b)=>b.scheduledFor-a.scheduledFor).slice(0,MAX_ACTIVE_OCCURRENCES);
}
export function parseCarePlanNotificationMemory(value: unknown): CarePlanNotificationMemory | null {
  const root=parseEntry(value);if(!root)return null;
  const rows=(value as Partial<CarePlanNotificationMemory>).activeOccurrences;
  const activeOccurrences=Array.isArray(rows)?rows.slice(0,MAX_ACTIVE_OCCURRENCES).map(parseEntry).filter((v):v is CarePlanScheduledEntry=>v!==null):[];
  return {...root,activeOccurrences};
}
export function readCarePlanNotificationMemory(ownerKey: string): CarePlanNotificationMemory | null {
  if(typeof window==="undefined")return null;
  try{return parseCarePlanNotificationMemory(JSON.parse(window.localStorage.getItem(carePlanNotificationKey(ownerKey))||"null"));}catch{return null;}
}
function writeMemory(ownerKey:string, root:CarePlanScheduledEntry, active:CarePlanScheduledEntry[]):CarePlanNotificationMemory {
  const value:CarePlanNotificationMemory={...root,activeOccurrences:active.slice(0,MAX_ACTIVE_OCCURRENCES)};
  if(typeof window!=="undefined")try{window.localStorage.setItem(carePlanNotificationKey(ownerKey),JSON.stringify(value));}catch{/* auxiliar */}
  return value;
}
function matchesLegacySignature(item: BrainCarePlanItem, previous: CarePlanScheduledEntry): boolean {
  const prefix = [item.id,item.lane,item.evidenceKind,previous.score,item.dueDate||""].join(":") + ":";
  return previous.signature.startsWith(prefix);
}
function matchesOccurrence(item:BrainCarePlanItem,previous:CarePlanScheduledEntry):boolean {
  const signature=carePlanNotificationSignature(item);
  return previous.semanticSignature!==undefined?previous.semanticSignature===signature:
    previous.signature===signature||matchesLegacySignature(item,previous);
}
export function decideCarePlanNotification(plan: BrainCarePlan, previous: CarePlanNotificationMemory | null): CarePlanNotificationDecision {
  const item=plan.decision;
  if(!isEligibleCarePlanNotification(item))return {deliver:false,reason:"ineligible",item:null,signature:null};
  const signature=carePlanNotificationSignature(item);
  if(entries(previous).some(entry=>matchesOccurrence(item,entry)))return {deliver:false,reason:"unchanged",item,signature};
  return {deliver:true,reason:previous?"changed":"eligible_first",item,signature};
}
/** Reuse the V70 key, with bounded entries only for still-present items. Ranking never erases another active item. */
export function pruneCarePlanNotificationMemory(plan:BrainCarePlan):CarePlanNotificationMemory|null {
  const previous=readCarePlanNotificationMemory(plan.ownerKey);
  if(!previous)return null;
  const ids=new Set((plan.items??(plan.decision?[plan.decision]:[])).map(item=>carePlanNotificationId(plan.ownerKey,item)));
  const active=entries(previous).filter(entry=>ids.has(entry.notificationId));
  if(!active.length){clearCarePlanNotificationMemory(plan.ownerKey);return null;}
  return writeMemory(plan.ownerKey,active[0],active);
}
export function recordCarePlanNotification(plan: BrainCarePlan,item:BrainCarePlanItem,scheduledFor=Date.now()):CarePlanNotificationMemory|null {
  if(typeof window==="undefined")return null;
  const previous=readCarePlanNotificationMemory(plan.ownerKey);
  // Keep the original scalar signature readable by B2391 for selective rollback; the added
  // semantic field and active entries are read only by CE. Old code still has its old policy.
  const value:CarePlanScheduledEntry={version:1,signature:legacySignature(item),semanticSignature:carePlanNotificationSignature(item),notificationId:carePlanNotificationId(plan.ownerKey,item),score:item.priorityScore,scheduledFor,deliveredAt:scheduledFor};
  return writeMemory(plan.ownerKey,value,[value,...entries(previous).filter(entry=>!matchesOccurrence(item,entry))]);
}
export function clearCarePlanNotificationMemory(ownerKey:string):CarePlanNotificationMemory|null{
  const previous=readCarePlanNotificationMemory(ownerKey);if(typeof window!=="undefined"){try{window.localStorage.removeItem(carePlanNotificationKey(ownerKey));}catch{/* auxiliar */}}return previous;
}
export function carePlanNotificationBody(item:BrainCarePlanItem):string{return [item.reason,item.dueDate?`Data: ${item.dueDate.split("-").reverse().join("/")}.`:"",item.supplyRoute?`Origem: ${item.supplyRoute}.`:""].filter(Boolean).join(" ").slice(0,240);}

/** Native payload keeps an opaque occurrence fingerprint, not the factual deadline itself. */
export const carePlanNotificationFingerprint = (item:BrainCarePlanItem):number=>stableId(carePlanNotificationSignature(item));
export function isCurrentCarePlanAlarm(item:BrainCarePlanItem,memory:CarePlanNotificationMemory|null,extra:Record<string,unknown>):boolean{
  if(extra.carePlanItemId!==item.id)return false;
  if(typeof extra.careOccurrence==="number")return extra.careOccurrence===carePlanNotificationFingerprint(item);
  if(typeof extra.careSignature==="string")return extra.careSignature===carePlanNotificationSignature(item);
  const related=entries(memory).filter(entry=>entry.notificationId===carePlanNotificationId(String(extra.userId)+":"+String(extra.personId),item));
  // A V70 alarm without the new fingerprint is retained if no contrary evidence exists.
  return related.length===0||related.some(entry=>matchesOccurrence(item,entry));
}
