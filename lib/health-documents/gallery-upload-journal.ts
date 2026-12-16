import Dexie from "dexie";
import {db} from "@/lib/db";
import {getLocalFirstAuthUser} from "@/lib/supabase/local-auth";
import {legacyFileNameA11,legacyUploadScopeA11,resolveLegacyStorageObjectA11} from "@/lib/a11/storage-compat";

type Folder="pessoal"|"saude";
type Scope={userId:string;personId:string};
export type GalleryUploadRef={key:string;id:string};
type JournalRow={id:string;kind:"gallery_upload_h";schema_version:1;user_id:string;person_id:string;folder:Folder;fingerprint:string;attempt_id:string;primary_path:string;draft_revision:1;updated_at:number;expires_at:number};
const fail=()=>Error("Não foi possível retomar este envio. Confira o mesmo arquivo e a pessoa selecionada.");
const key=(scope:Scope,folder:Folder,fingerprint:string)=>"gallery-upload:v1:"+JSON.stringify([scope.userId,scope.personId,folder,fingerprint]);
const table=()=>db.table<JournalRow,string>("vital_drafts");
const hex=(bytes:ArrayBuffer)=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
async function fingerprint(file:File){
 if(!crypto.subtle||!file.size)throw fail();
 const bytes=hex(await crypto.subtle.digest("SHA-256",await file.arrayBuffer()));
 return hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([bytes,file.size,file.name,file.type]))));
}
function inspect(row:JournalRow|undefined,scope:Scope,folder:Folder,ref:GalleryUploadRef):JournalRow{
 if(!row||row.id!==ref.key||row.attempt_id!==ref.id||row.kind!=="gallery_upload_h"||row.schema_version!==1||row.draft_revision!==1||
   row.user_id!==scope.userId||row.person_id!==scope.personId||row.folder!==folder||!(/^[a-f0-9]{64}$/).test(row.fingerprint)||
   row.id!==key(scope,folder,row.fingerprint)||!legacyUploadScopeA11(scope.userId,folder)||
   !(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i).test(ref.id))throw fail();
 return row;
}
/** Persist only opaque content identity and object path, never bytes, title,
 * original filename, URL, review permission or remote receipt. The same
 * exact prepared file can resume after a process restart or ambiguous transfer.
 * Pending intents do not silently expire; safe local clearing remains guarded.
 */
export async function prepareGalleryUpload(scope:Scope,folder:Folder,file:File,guard:()=>void):Promise<GalleryUploadRef>{
 guard();
 if(!scope.personId||!legacyUploadScopeA11(scope.userId,folder)||!["pessoal","saude"].includes(folder))throw fail();
 const digest=await fingerprint(file);
 guard();
 const {data,error}=await getLocalFirstAuthUser();
 if(error||data.user?.id!==scope.userId)throw fail();
 guard();
 const id=key(scope,folder,digest),t=table();
 return db.transaction("rw",[db.persons,t],async()=>{
  guard();
  if((await db.persons.get(scope.personId))?.user_id!==scope.userId)throw fail();
  const old=await t.get(id);
  guard();
  const attempt=old?.attempt_id??crypto.randomUUID();
  const path=scope.userId+"/"+folder+"/"+legacyFileNameA11(file.name,file.type,attempt);
  const ref={key:id,id:attempt};
  if(old){
   if(inspect(old,scope,folder,ref).primary_path!==path)throw fail();
  }else{
   await t.add({id,kind:"gallery_upload_h",schema_version:1,user_id:scope.userId,person_id:scope.personId,folder,fingerprint:digest,
    attempt_id:attempt,primary_path:path,draft_revision:1,updated_at:Date.now(),expires_at:Number.MAX_SAFE_INTEGER});
  }
  guard();
  return ref;
 });
}
/** Call only inside the existing document/attachment + outbox transaction.
 * A stale or foreign journal rolls back that transaction. A local success
 * consumes the intent; it never asserts an ACK or deletes remote storage.
 */
export async function consumeGalleryUpload(ref:GalleryUploadRef,scope:Scope,folder:Folder,recordId:string,url:unknown):Promise<void>{
 const tx=Dexie.currentTransaction;
 if(!tx||tx.db!==db||tx.mode!=="readwrite")throw fail();
 const t=table(),row=inspect(await t.get(ref.key),scope,folder,ref);
 const locator=resolveLegacyStorageObjectA11(url,process.env.NEXT_PUBLIC_SUPABASE_URL??"",scope.userId);
 if(recordId!==ref.id||!locator||locator.bucket!=="vault-attachments"||locator.path!==row.primary_path||
   !row.primary_path.startsWith(scope.userId+"/"+folder+"/"+ref.id+"."))throw fail();
 const tableName=folder==="pessoal"?"documents":"anexos_clinicos";
 const owned=(value:unknown):value is Record<string,unknown>=>{
  if(!value||typeof value!=="object")return false;
  const v=value as Record<string,unknown>;
  return v.id===recordId&&v.user_id===scope.userId&&v.person_id===scope.personId;
 };
 const matches=(value:unknown)=>{
  if(!owned(value))return false;
  if(folder==="saude")return value.url===url;
  const attachments=value.attachments;
  return value.category_id==="pessoal"&&value.type==="outro"&&Array.isArray(attachments)&&attachments.length===1&&
   attachments[0]?.id===recordId&&attachments[0]?.url===url;
 };
 const saved=await db.table(tableName).get(recordId);
 const intents=await db.syncQueue.where("chave").equals(tableName+":"+recordId).toArray();
 const intent=intents[0];
 if(!matches(saved)||saved?.synced!==false||intents.length!==1||intent.table!==tableName||intent.operation!=="add"||
   !matches(intent.payload))throw fail();
 await t.delete(ref.key);
}


/** Only a scoped summary of unfinished intents. No raw IDs, paths, names,
 * bytes or speculative document/remote status leave this local read.
 */
export async function countPendingGalleryUploads(scope:Scope,folder:Folder):Promise<number>{
 if(!scope.personId||!legacyUploadScopeA11(scope.userId,folder)||!["pessoal","saude"].includes(folder))throw fail();
 const {data,error}=await getLocalFirstAuthUser();
 if(error||data.user?.id!==scope.userId)throw fail();
 const t=table();
 return db.transaction("r",[db.persons,t],async()=>{
  if((await db.persons.get(scope.personId))?.user_id!==scope.userId)throw fail();
  const rows=await t.where("[user_id+person_id]").equals([scope.userId,scope.personId]).filter(row=>row.kind==="gallery_upload_h"&&row.folder===folder).toArray();
  for(const row of rows)inspect(row,scope,folder,{key:row.id,id:row.attempt_id});
  return rows.length;
 });
}
