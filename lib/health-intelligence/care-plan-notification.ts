import type { BrainCarePlan, BrainCarePlanItem } from "./care-plan";

export type CarePlanNotificationMemory = { version: 1; signature: string; notificationId: number; score: number; scheduledFor: number; /** Legacy rollback alias; not delivery evidence. */ deliveredAt: number };
export type CarePlanNotificationDecision = { deliver: boolean; reason: "eligible_first" | "changed" | "escalated" | "unchanged" | "ineligible"; item: BrainCarePlanItem | null; signature: string | null };
const KEY_PREFIX = "vault_brain_care_notification_v70:";
const stableId = (value: string) => { let hash=2166136261; for(let index=0;index<value.length;index+=1){hash^=value.charCodeAt(index);hash=Math.imul(hash,16777619);} return 1_900_000_000+((hash>>>0)%90_000_000); };
export const carePlanNotificationKey = (ownerKey: string) => `${KEY_PREFIX}${ownerKey}`;
// CE04: operational identity and factual deadline, not ranking or display labels.
export const carePlanNotificationSignature = (item: BrainCarePlanItem) => JSON.stringify([item.id,item.phenomenon,item.occurrenceKey||"",item.dueDate||""]);
// V70 memory stays readable without re-notifying every existing eligible item.
function matchesLegacySignature(item: BrainCarePlanItem, previous: CarePlanNotificationMemory): boolean {
  const prefix = [item.id,item.lane,item.evidenceKind,previous.score,item.dueDate||""].join(":") + ":";
  return previous.signature.startsWith(prefix);
}
export const carePlanNotificationId = (ownerKey: string, item: BrainCarePlanItem) => stableId(`${ownerKey}:${item.id}`);
export function parseCarePlanNotificationMemory(value: unknown): CarePlanNotificationMemory | null { if(!value||typeof value!=="object")return null;const row=value as Partial<CarePlanNotificationMemory>;const scheduledFor=Number.isFinite(row.scheduledFor)?row.scheduledFor:row.deliveredAt;if(row.version!==1||typeof row.signature!=="string"||!Number.isInteger(row.notificationId)||!Number.isFinite(row.score)||!Number.isFinite(scheduledFor))return null;return {version:1,signature:row.signature,notificationId:Number(row.notificationId),score:Number(row.score),scheduledFor:Number(scheduledFor),deliveredAt:Number(scheduledFor)}; }
export function readCarePlanNotificationMemory(ownerKey: string): CarePlanNotificationMemory | null { if(typeof window==="undefined")return null;try{return parseCarePlanNotificationMemory(JSON.parse(window.localStorage.getItem(carePlanNotificationKey(ownerKey))||"null"));}catch{return null;} }
export function decideCarePlanNotification(plan: BrainCarePlan, previous: CarePlanNotificationMemory | null): CarePlanNotificationDecision { const item=plan.decision;if(!item||item.lane!=="now"||item.evidenceKind!=="recorded"||item.confidence==="limited")return {deliver:false,reason:"ineligible",item:null,signature:null};const signature=carePlanNotificationSignature(item);if(!previous)return {deliver:true,reason:"eligible_first",item,signature};if(previous.signature!==signature&&!matchesLegacySignature(item,previous))return {deliver:true,reason:"changed",item,signature};return {deliver:false,reason:"unchanged",item,signature}; }
export function recordCarePlanNotification(plan: BrainCarePlan,item: BrainCarePlanItem,scheduledFor=Date.now()):CarePlanNotificationMemory|null {if(typeof window==="undefined")return null;const value:CarePlanNotificationMemory={version:1,signature:carePlanNotificationSignature(item),notificationId:carePlanNotificationId(plan.ownerKey,item),score:item.priorityScore,scheduledFor,deliveredAt:scheduledFor};try{window.localStorage.setItem(carePlanNotificationKey(plan.ownerKey),JSON.stringify(value));return value;}catch{return null;}}
export function clearCarePlanNotificationMemory(ownerKey:string):CarePlanNotificationMemory|null{const previous=readCarePlanNotificationMemory(ownerKey);if(typeof window!=="undefined"){try{window.localStorage.removeItem(carePlanNotificationKey(ownerKey));}catch{/* auxiliar */}}return previous;}
export function carePlanNotificationBody(item:BrainCarePlanItem):string{return [item.reason,item.dueDate?`Data: ${item.dueDate.split("-").reverse().join("/")}.`:"",item.supplyRoute?`Origem: ${item.supplyRoute}.`:""].filter(Boolean).join(" ").slice(0,240);}
