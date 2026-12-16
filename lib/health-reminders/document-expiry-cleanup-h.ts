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
/** The existing durable outbox can recover a cleanup interrupted before its
 * device-only marker was persisted. Require the exact document preimage and
 * deletion payload, not a guessed absence or an unrelated queue row. */
export function documentCleanupScopesFromQueueH(userId:string,rows:readonly {
 table:string;operation:string;payload?:unknown;document_before?:unknown;
}[]):DocumentReminderScopeH[]{
 const result=new Map<string,DocumentReminderScopeH>();
 for(const row of rows){
  if(row.table!=="documents"||row.operation!=="delete"||!row.payload||!row.document_before||typeof row.payload!=="object"||typeof row.document_before!=="object")continue;
  const p=row.payload as Record<string,unknown>,before=row.document_before as Record<string,unknown>;
  if(!valid(userId)||p.user_id!==userId||!valid(p.person_id)||!valid(p.id)||
     before.id!==p.id||before.user_id!==userId||before.person_id!==p.person_id)continue;
  const scope={userId,personId:p.person_id,documentId:p.id};result.set(keyFor(scope),scope);
 }
 return [...result.values()];
}
/** Recheck live persisted identity before a retry. A restored row must never
 * be treated as deleted. Unknown/foreign identity is not a cancellation grant.
 */
export async function retryDocumentCleanupsH(userId:string,ports:{
 current:()=>boolean;
 read:(id:string)=>Promise<{user_id?:string;person_id?:string}|undefined>;
 ownsPerson:(personId:string)=>Promise<boolean>;
 cancel:(scope:DocumentReminderScopeH)=>Promise<void>;
},store:Store|null=storage(),queued:readonly DocumentReminderScopeH[]=[]):Promise<void>{
 let incomplete=false;
 const intents=new Map<string,DocumentReminderScopeH>();
 for(const scope of [...readDocumentCleanupsH(userId,store),...queued.filter(scope=>scope.userId===userId)])intents.set(keyFor(scope),scope);
 for(const scope of intents.values()){
  if(!ports.current())return;
  try{
   const owned=await ports.ownsPerson(scope.personId);
   const row=await ports.read(scope.documentId);
   if(!ports.current())return;
   if(!owned||row&&(row.user_id!==scope.userId||row.person_id!==scope.personId)){incomplete=true;continue;}
   if(!row){
    // Preserve exact outbox proof for a later retry even if the remote ACK
    // removes the original queue row before the native transport recovers.
    rememberDocumentCleanupH(scope,store);
    await ports.cancel(scope);
   }
   // A known restored document no longer has a deletion cleanup intent.
   if(ports.current())forgetDocumentCleanupH(scope,store);
  }catch{incomplete=true;}
 }
 if(incomplete)throw Error("VAULT_DOCUMENT_REMINDER_CLEANUP_INCOMPLETE");
}
