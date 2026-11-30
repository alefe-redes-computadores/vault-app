import type {db as vaultDb} from '../db';
import type {RegistroSaude,SyncQueueItem} from '../types';
import {healthFactDigest,type ReviewScope} from '../health-connect/review-authority';
import {canonicalWire,requireCanonicalCapability,sameCanonical,validateCanonicalHead,validateCanonicalWrite,verifyCanonicalWriteAck,type CanonicalHead,type CanonicalQueueEnvelope,type CanonicalWriteCapability,type CanonicalWriteLab,type CanonicalWriteRequest} from '../health-connect/canonical-write';
const key=(s:ReviewScope,id:string)=>'hc-canonical-v1:'+JSON.stringify([s.user_id,s.person_id,id]);
const queueKey=(id:string)=>'registros_saude:'+id;
type VaultDb=typeof vaultDb;
async function assertScope(db:VaultDb,q:CanonicalWriteRequest,binding:string|null){
 const s=q.scope;
 if((await db.persons.get(s.person_id))?.user_id!==s.user_id)throw Error('Pessoa da intenção clínica mudou.');
 if(binding!==null){const c=await db.health_connect_connections.get(s.user_id);if(!c||c.user_id!==s.user_id||c.person_id!==s.person_id||c.revision!==binding)throw Error('Vínculo HC da intenção mudou.');}
}
async function currentHead(db:VaultDb,s:ReviewScope,id:string){
 const entry=await db.health_connect_imports.get(key(s,id));
 if(!entry)return null;
 if(entry.user_id!==s.user_id||entry.person_id!==s.person_id||!entry.canonical_head)throw Error('Identidade do fato clínico local inválida.');
 return validateCanonicalHead(entry.canonical_head,id);
}
/** Fail closed for already observed or queued canonical identities, even in a legacy caller. */
export async function assertLegacyCanonicalWriteAllowed(db:VaultDb,s:ReviewScope,id:string){
 if(await db.health_connect_imports.get(key(s,id))||(await db.syncQueue.where('chave').equals(queueKey(id)).first())?.payload.hc_canonical!==undefined)throw Error('Fato clínico exige CAS canônico; preserve a intenção.');
}
/** Call only inside the existing transaction of the owning repository. No remote read here.
 * A revision is never inferred from the newest server value after a user has edited. */
export async function stageCanonicalHealthWrite(db:VaultDb,cap:CanonicalWriteCapability,scope:ReviewScope,before:RegistroSaude|null,after:RegistroSaude|null,kind:CanonicalWriteRequest['kind'],bindingRevision:string|null,expectedOverride?:CanonicalHead|null){
 requireCanonicalCapability(cap,cap.baseline);
 const id=(before??after)?.id;if(!id)throw Error('Fato clínico sem identidade.');
 const expected=await currentHead(db,scope,id);
 if(expectedOverride!==undefined&&!sameCanonical(expectedOverride,expected))throw Error('Revisão clínica mudou desde a abertura.');
 const q=validateCanonicalWrite({version:1,operation:crypto.randomUUID(),scope,id,kind,expected,row:after?canonicalWire(after):null});
 await assertScope(db,q,bindingRevision);
 const local=await db.registros_saude.get(id);
 if(before?(!local||healthFactDigest(scope,local)!==healthFactDigest(scope,before)||expected?.digest!==healthFactDigest(scope,before)):!!local)throw Error('Preimagem local mudou.');
 if(await db.syncQueue.where('chave').equals(queueKey(id)).first())throw Error('Há intenção clínica anterior; preserve a fila.');
 const envelope:CanonicalQueueEnvelope={baseline:cap.baseline,bindingRevision,request:q};
 const stamp=new Date().toISOString();
 const operation=kind==='delete'?'delete':kind==='update'?'update':'add';
 if(after)await db.registros_saude.put({...after,synced:false});else await db.registros_saude.delete(id);
 await db.syncQueue.add({id:crypto.randomUUID(),chave:queueKey(id),table:'registros_saude',operation,payload:{id,...scope,hc_canonical:envelope},created_at:stamp,updated_at:stamp,retry_count:0,failed:false});
 return q;
}
/** Explicit edit-opening/snapshot adoption. Never silently rebase an outstanding intent. */
export async function observeCanonicalHealthHead(db:VaultDb,lab:CanonicalWriteLab,scope:ReviewScope,id:string){
 requireCanonicalCapability(lab.cap,lab.cap.baseline);
 if(!sameCanonical(await lab.active(scope,null),scope))throw Error('Escopo clínico mudou.');
 const res=await lab.rpc.rpc('vault_hc_canonical_snapshot',{p_person:scope.person_id,p_id:id});
 if(res.error||!sameCanonical(await lab.active(scope,null),scope))throw Error('Snapshot clínico não confirmado.');
 const snapshot=res.data as {head:CanonicalHead|null;row:RegistroSaude|null};
 if(!snapshot||!Object.hasOwn(snapshot,'head')||!Object.hasOwn(snapshot,'row'))throw Error('Snapshot inválido.');
 const h=snapshot.head===null?null:validateCanonicalHead(snapshot.head,id);
 if(h?.live?(!snapshot.row||healthFactDigest(scope,snapshot.row)!==h.digest):snapshot.row!==null)throw Error('Snapshot inconsistente.');
 return db.transaction('rw',[db.persons,db.registros_saude,db.health_connect_imports,db.syncQueue],async()=>{
  if((await db.persons.get(scope.person_id))?.user_id!==scope.user_id||await db.syncQueue.where('chave').equals(queueKey(id)).first())throw Error('Escopo ou intenção clínica mudou.');
  const old=await currentHead(db,scope,id),local=await db.registros_saude.get(id);
  if(old&&(!h||old.revision>h.revision||(old.revision===h.revision&&!sameCanonical(old,h))))throw Error('Snapshot clínico anterior ao observado.');
  if(h?.live?(!local||healthFactDigest(scope,local)!==h.digest):!!local)throw Error('Reconcilie o fato local antes da edição.');
  if(h)await db.health_connect_imports.put({id:key(scope,id),...scope,canonical_head:h,authority_required:true});
  return h;
 });
}
/** Existing queue processor calls this for a protected item. Any missing capability/ACK is failure,
 * never fallback to generic upsert and never remove the durable operation on conflict. */
export async function processCanonicalHealthQueue(db:VaultDb,item:SyncQueueItem,uid:string,lab?:CanonicalWriteLab){
 const e=item.payload.hc_canonical as CanonicalQueueEnvelope;
 if(!e||!lab)throw Error('CAS clínico ainda não certificado; preserve a fila.');
 requireCanonicalCapability(lab.cap,e.baseline);
 const q=validateCanonicalWrite(e.request),s=q.scope;
 if(uid!==s.user_id||item.table!=='registros_saude'||item.chave!==queueKey(q.id)||item.payload.id!==q.id||item.payload.user_id!==s.user_id||item.payload.person_id!==s.person_id||item.operation!==(q.kind==='delete'?'delete':q.kind==='update'?'update':'add')||!item.id)throw Error('Fila clínica fora do escopo.');
 const checkLocal=async()=>{
  await assertScope(db,q,e.bindingRevision);
  const pending=await db.syncQueue.get(item.id!);
  if(!pending||!sameCanonical(pending.payload,item.payload)||pending.operation!==item.operation||pending.chave!==item.chave)throw Error('Intenção clínica local mudou.');
  if(!sameCanonical(await currentHead(db,s,q.id),q.expected))throw Error('Preimagem canônica local mudou.');
  const row=await db.registros_saude.get(q.id);
  if(q.row?(!row||healthFactDigest(s,row)!==healthFactDigest(s,q.row as unknown as RegistroSaude)):!!row)throw Error('Fato local mudou durante envio.');
 };
 const stores=[db.persons,db.registros_saude,db.health_connect_imports,db.health_connect_connections,db.syncQueue];
 if(!sameCanonical(await lab.active(s,e.bindingRevision,q),s))throw Error('Escopo clínico ativo mudou.');
 await db.transaction('r',stores,checkLocal);
 const res=await lab.rpc.rpc('vault_hc_canonical_write',{p_request:q});
 if(res.error||!sameCanonical(await lab.active(s,e.bindingRevision,q),s))throw Error('CAS clínico não confirmado; preservar fila.');
 const ack=verifyCanonicalWriteAck(q,res.data);
 return db.transaction('rw',stores,async()=>{
  await checkLocal();
  await db.health_connect_imports.put({id:key(s,q.id),...s,canonical_head:ack.head,authority_required:true});
  if(q.row)await db.registros_saude.update(q.id,{synced:true});
  await db.syncQueue.delete(item.id!);
  return true;
 });
}
