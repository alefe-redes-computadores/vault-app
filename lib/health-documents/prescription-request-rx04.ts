import Dexie,{type Table} from 'dexie';
import {db} from '@/lib/db';
import {getLocalFirstAuthUser} from '@/lib/supabase/local-auth';
import {validatePrescriptionAttachment} from './prescription-attachment';

type Scope={user_id:string;person_id:string;record_id?:string};
export type PrescriptionRequestRX04={id:string;signature:string;file:File|null;uploadedUrl?:string;returnTo:string};
type Payload=Omit<PrescriptionRequestRX04,'file'>&{attachment:{bytes:Blob;name:string;lastModified:number}|null};
type RecordRX04=Scope&{id:string;kind:'prescription_rx04';schema_version:1;payload:Payload;updated_at:number;expires_at:number};
const key=(s:Scope)=>'prescription-rx04:'+JSON.stringify(s.record_id?[s.user_id,s.person_id,s.record_id]:[s.user_id,s.person_id]);
const uuid=(s:unknown)=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const fail=():never=>{throw Error('Não foi possível conferir a receita interrompida. Nenhum registro foi descartado.');};
export function prescriptionRequestFields(signature:string,recordId?:string):string[]{
 const fields:unknown=JSON.parse(signature);
 if(!Array.isArray(fields)||fields.some(v=>typeof v!=='string')||!fields[0])return fail();
 if(recordId){if(!uuid(recordId)||fields.length!==20||fields[8]!==recordId||fields[10]!=='edit'||!['comprado','sus'].includes(fields[12])||!['true','false'].includes(fields[14])||!['true','false'].includes(fields[19]))return fail();}
 else if(fields.length!==11||!['renovacao','substituicao'].includes(fields[10]))return fail();
 return fields as string[];
}
function validate(r:RecordRX04,s:Scope):Payload{
 if(r.id!==key(s)||r.user_id!==s.user_id||r.person_id!==s.person_id||r.record_id!==s.record_id||r.kind!=='prescription_rx04'||r.schema_version!==1)return fail();
 const p=r.payload;if(!p||!uuid(p.id)||typeof p.signature!=='string'||typeof p.returnTo!=='string'||p.uploadedUrl!==undefined&&typeof p.uploadedUrl!=='string')return fail();
 const fields=prescriptionRequestFields(p.signature,s.record_id);
 if(p.attachment){const a=p.attachment;if(!(a.bytes instanceof Blob)||typeof a.name!=='string'||!Number.isFinite(a.lastModified)||validatePrescriptionAttachment(new File([a.bytes],a.name,{type:a.bytes.type,lastModified:a.lastModified})))return fail();}
 if(Boolean(fields[7])!==Boolean(p.attachment)||p.uploadedUrl&&!p.attachment)return fail();
 return p;
}
async function transaction<T>(s:Scope,guard:()=>boolean,mode:'r'|'rw',fn:(table:Table<RecordRX04,string>)=>Promise<T>):Promise<T>{
 const {data:{user},error}=await getLocalFirstAuthUser();
 const check=()=>{if(error||!guard()||!s.user_id||!s.person_id||user?.id!==s.user_id||s.record_id!==undefined&&!uuid(s.record_id))fail();};
 check();const table=db.table<RecordRX04,string>('vital_drafts');
 return db.transaction(mode,[db.persons,table,...(s.record_id?[db.renovacoes]:[])],async()=>{check();if((await db.persons.get(s.person_id))?.user_id!==s.user_id)fail();const result=await fn(table);check();return result;});
}
// Exact byte comparison for a resumed immutable request. A name, length or
// timestamp is not identity. Bound the working memory to two 256 KiB chunks;
// Dexie.waitFor keeps the existing transaction open only during Blob reads.
async function sameAttachment(a:NonNullable<Payload['attachment']>,b:File):Promise<boolean>{
 if(a.name!==b.name||a.lastModified!==b.lastModified||a.bytes.type!==b.type||a.bytes.size!==b.size)return false;
 const chunk=256*1024;
 for(let offset=0;offset<b.size;offset+=chunk){
  const [x,y]=await Promise.all([a.bytes.slice(offset,offset+chunk).arrayBuffer(),b.slice(offset,offset+chunk).arrayBuffer()]);
  const left=new Uint8Array(x),right=new Uint8Array(y);if(left.length!==right.length)return false;
  for(let i=0;i<left.length;i++)if(left[i]!==right[i])return false;
 }
 return true;
}
// Caller must hold the same IndexedDB transaction including vital_drafts;
// this is a read-only guard, not a clinical writer or a draft discard.
export async function assertNoInterruptedPrescriptionEditRX04(s:Scope&{record_id:string}):Promise<void>{
 if(await db.table('vital_drafts').get(key(s)))throw Error('Retome a edição interrompida antes de excluir este registro.');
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
   if(p.attachment&&request.file&&!await Dexie.waitFor(sameAttachment(p.attachment,request.file)))return fail();
   if(request.uploadedUrl&&!p.uploadedUrl){prior.payload={...p,uploadedUrl:request.uploadedUrl};prior.updated_at=Date.now();await table.put(prior);}
   return p.uploadedUrl??request.uploadedUrl;
  }
  if(s.record_id){
   const record=await db.renovacoes.get(s.record_id);
   if(!record||record.user_id!==s.user_id||record.person_id!==s.person_id||record.medicamento_id!==prescriptionRequestFields(request.signature,s.record_id)[0])return fail();
  }
  const {file,id,signature,returnTo,uploadedUrl}=request;const p={id,signature,returnTo,uploadedUrl};
  const row:RecordRX04={...s,id:key(s),kind:'prescription_rx04',schema_version:1,payload:{...p,attachment:file?{bytes:file.slice(0,file.size,file.type),name:file.name,lastModified:file.lastModified}:null},updated_at:Date.now(),expires_at:Number.MAX_SAFE_INTEGER};
  validate(row,s);await table.add(row);return p.uploadedUrl;
 });
}
export async function completePrescriptionRequestRX04(s:Scope,guard:()=>boolean,id:string):Promise<void>{
 await transaction(s,guard,'rw',async table=>{const row=await table.get(key(s));if(!row)return;if(validate(row,s).id!==id)fail();await table.delete(key(s));});
}
