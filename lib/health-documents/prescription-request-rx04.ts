import type {Table} from 'dexie';
import {db} from '@/lib/db';
import {getLocalFirstAuthUser} from '@/lib/supabase/local-auth';
import {validatePrescriptionAttachment} from './prescription-attachment';

type Scope={user_id:string;person_id:string};
export type PrescriptionRequestRX04={id:string;signature:string;file:File|null;uploadedUrl?:string;returnTo:string};
type Payload=Omit<PrescriptionRequestRX04,'file'>&{attachment:{bytes:Blob;name:string;lastModified:number}|null};
type RecordRX04=Scope&{id:string;kind:'prescription_rx04';schema_version:1;payload:Payload;updated_at:number;expires_at:number};
const key=(s:Scope)=>'prescription-rx04:'+JSON.stringify([s.user_id,s.person_id]);
const uuid=(s:unknown)=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const fail=():never=>{throw Error('Não foi possível conferir a receita interrompida. Nenhum registro foi descartado.');};
export function prescriptionRequestFields(signature:string):string[]{
 const fields:unknown=JSON.parse(signature);
 if(!Array.isArray(fields)||fields.length!==11||fields.some(v=>typeof v!=='string')||!fields[0]||!['renovacao','substituicao'].includes(fields[10]))return fail();
 return fields as string[];
}
function validate(r:RecordRX04,s:Scope):Payload{
 if(r.id!==key(s)||r.user_id!==s.user_id||r.person_id!==s.person_id||r.kind!=='prescription_rx04'||r.schema_version!==1)return fail();
 const p=r.payload;if(!p||!uuid(p.id)||typeof p.signature!=='string'||typeof p.returnTo!=='string'||p.uploadedUrl!==undefined&&typeof p.uploadedUrl!=='string')return fail();
 const fields=prescriptionRequestFields(p.signature);
 if(p.attachment){const a=p.attachment;if(!(a.bytes instanceof Blob)||typeof a.name!=='string'||!Number.isFinite(a.lastModified)||validatePrescriptionAttachment(new File([a.bytes],a.name,{type:a.bytes.type,lastModified:a.lastModified})))return fail();}
 if(Boolean(fields[7])!==Boolean(p.attachment)||p.uploadedUrl&&!p.attachment)return fail();
 return p;
}
async function transaction<T>(s:Scope,guard:()=>boolean,mode:'r'|'rw',fn:(table:Table<RecordRX04,string>)=>Promise<T>):Promise<T>{
 const {data:{user}}=await getLocalFirstAuthUser();
 const check=()=>{if(!guard()||!s.user_id||!s.person_id||user?.id!==s.user_id)fail();};
 check();const table=db.table<RecordRX04,string>('vital_drafts');
 return db.transaction(mode,[db.persons,table],async()=>{check();if((await db.persons.get(s.person_id))?.user_id!==s.user_id)fail();const result=await fn(table);check();return result;});
}
// Existing local-only draft table. No clinical writer, remote sync, expiry or ACK.
// File bytes remain on this device and are never serialized into localStorage.
export async function loadPrescriptionRequestRX04(s:Scope,guard:()=>boolean):Promise<PrescriptionRequestRX04|null>{
 return transaction(s,guard,'r',async table=>{const row=await table.get(key(s));if(!row)return null;const {attachment,...p}=validate(row,s);return {...p,file:attachment?new File([attachment.bytes],attachment.name,{type:attachment.bytes.type,lastModified:attachment.lastModified}):null};});
}
export async function reservePrescriptionRequestRX04(s:Scope,guard:()=>boolean,request:PrescriptionRequestRX04):Promise<string|undefined>{
 return transaction(s,guard,'rw',async table=>{
  const prior=await table.get(key(s));
  if(prior){const p=validate(prior,s);if(p.id!==request.id||p.signature!==request.signature||p.returnTo!==request.returnTo||Boolean(p.attachment)!==Boolean(request.file)||request.uploadedUrl&&p.uploadedUrl&&request.uploadedUrl!==p.uploadedUrl)return fail();
   if(request.uploadedUrl&&!p.uploadedUrl){prior.payload={...p,uploadedUrl:request.uploadedUrl};prior.updated_at=Date.now();await table.put(prior);}
   return p.uploadedUrl??request.uploadedUrl;
  }
  const {file,id,signature,returnTo,uploadedUrl}=request;const p={id,signature,returnTo,uploadedUrl};
  const row:RecordRX04={...s,id:key(s),kind:'prescription_rx04',schema_version:1,payload:{...p,attachment:file?{bytes:file.slice(0,file.size,file.type),name:file.name,lastModified:file.lastModified}:null},updated_at:Date.now(),expires_at:Number.MAX_SAFE_INTEGER};
  validate(row,s);await table.add(row);return p.uploadedUrl;
 });
}
export async function completePrescriptionRequestRX04(s:Scope,guard:()=>boolean,id:string):Promise<void>{
 await transaction(s,guard,'rw',async table=>{const row=await table.get(key(s));if(!row)return;if(validate(row,s).id!==id)fail();await table.delete(key(s));});
}
