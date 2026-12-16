/** Local device cleanup intent, not a document tombstone or clinical fact.
 * Only opaque IDs are stored. Reuse the current device storage and existing
 * reconciliation queue; never infer deletion from an unrelated missing row.
 */
export type DocumentReminderScopeH={userId:string;personId:string;documentId:string};
const prefix="vault:document-reminder-cleanup-h:";
type Store=Pick<Storage,"length"|"key"|"getItem"|"setItem"|"removeItem">;
function storage():Store|null{
 try{return typeof window==="undefined"?null:window.localStorage;}catch{return null;}
}
const valid=(x:unknown):x is string=>typeof x==="string"&&x.length>0&&x.length<=512&&x.trim()===x;
const keyFor=(scope:DocumentReminderScopeH)=>prefix+[scope.userId,scope.personId,scope.documentId].map(encodeURIComponent).join(":");
export function rememberDocumentCleanupH(scope:DocumentReminderScopeH,store:Store|null=storage()):boolean{
 if(!store||![scope.userId,scope.personId,scope.documentId].every(valid))return false;
 try{store.setItem(keyFor(scope),"1");return store.getItem(keyFor(scope))==="1";}catch{return false;}
}
export function forgetDocumentCleanupH(scope:DocumentReminderScopeH,store:Store|null=storage()):void{
 if(!store)return;
 store.removeItem(keyFor(scope));
}
export function readDocumentCleanupsH(userId:string,store:Store|null=storage()):DocumentReminderScopeH[]{
 if(!valid(userId)||!store)return [];
 const start=prefix+encodeURIComponent(userId)+":",out:DocumentReminderScopeH[]=[];
 for(let i=0;i<store.length;i++){
  const key=store.key(i);
  if(!key?.startsWith(start)||store.getItem(key)!=="1")continue;
  const parts=key.slice(start.length).split(":");
  if(parts.length!==2)continue;
  try{const [personId,documentId]=parts.map(decodeURIComponent);if(valid(personId)&&valid(documentId))out.push({userId,personId,documentId});}catch{/* malformed local entry is not authority */}
 }
 return out;
}
export function ownsDocumentExpiryH(extra:Record<string,unknown>|undefined,documentId:string,scope?:Pick<DocumentReminderScopeH,"userId"|"personId">):boolean{
 return Boolean(extra?.type==="document_expiry"&&extra.docId===documentId&&(!scope||
  ((extra.userId===undefined||extra.userId===scope.userId)&&(extra.personId===undefined||extra.personId===scope.personId))));
}
/** Recheck live persisted identity before a retry. A restored row must never
 * be treated as deleted. Unknown/foreign identity is not a cancellation grant.
 */
export async function retryDocumentCleanupsH(userId:string,ports:{
 current:()=>boolean;
 read:(id:string)=>Promise<{user_id?:string;person_id?:string}|undefined>;
 ownsPerson:(personId:string)=>Promise<boolean>;
 cancel:(scope:DocumentReminderScopeH)=>Promise<void>;
},store:Store|null=storage()):Promise<void>{
 let incomplete=false;
 for(const scope of readDocumentCleanupsH(userId,store)){
  if(!ports.current())return;
  try{
   const owned=await ports.ownsPerson(scope.personId);
   const row=await ports.read(scope.documentId);
   if(!ports.current())return;
   if(!owned||row&&(row.user_id!==scope.userId||row.person_id!==scope.personId)){incomplete=true;continue;}
   if(!row)await ports.cancel(scope);
   // A known restored document no longer has a deletion cleanup intent.
   if(ports.current())forgetDocumentCleanupH(scope,store);
  }catch{incomplete=true;}
 }
 if(incomplete)throw Error("VAULT_DOCUMENT_REMINDER_CLEANUP_INCOMPLETE");
}
