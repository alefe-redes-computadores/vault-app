import {intentFromQueue,type PendingItem} from './atomic-envelope';
import {isMacro02AuthorityTable} from './authority-session';
import {countMacro02ActivePending} from './cutover-active-queue-r5';
import {exactMacro02ValueIdentity} from './cutover-storage-codec';
import {metadataIntentFromQueue} from './cutover-metadata-transport-r5';
import {compoundFromQueueR6} from './cutover-compound-r6';

export type IndependentDoseScopeR5={personId:string;medicationId:string;kind?:'clinical'|'create'};
type QueueRow=PendingItem&{id?:unknown};
export type IsolatedRegistrationR5=Readonly<IndependentDoseScopeR5&{identity:string}>;
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const owned=(q:PendingItem,uid:string)=>isMacro02AuthorityTable(q.table)&&q.payload?.user_id===uid;
const identity=(q:QueueRow)=>exactMacro02ValueIdentity({id:q.id,table:q.table,chave:q.chave,operation:q.operation,payload:q.payload});

/** The old registration is never authorized, deleted or replayed. A narrow
 * partition is available only for known ordinary registration updates and
 * current-epoch atomic dose intents on independent medication chains.
 * Unknown ownership, malformed scope and unsupported envelopes stay held. */
export function partitionIsolatedRegistrationR5(rows:readonly QueueRow[],uid:string,epoch:string):IsolatedRegistrationR5|null{
 if(!uuid(uid)||!uuid(epoch))return null;
 try{
  if(rows.some(q=>isMacro02AuthorityTable(q.table)&&(!q.payload||!uuid(q.payload.user_id))))return null;
  const own=rows.filter(q=>owned(q,uid));
  if(new Set(own.map(q=>q.id)).size!==own.length||own.some(q=>!uuid(q.id)))return null;
  const candidates=own.filter(q=>countMacro02ActivePending([q],uid,epoch).premium!==1);
  if(candidates.length!==1)return null;
  const old=candidates[0],p=old.payload;
  if(old.table!=='medicamentos'||old.operation!=='update'||!uuid(p.id)||!uuid(p.person_id)||old.chave!=='medicamentos:'+p.id||
    Object.keys(p).some(k=>k.startsWith('macro02_')&&k!=='macro02_stock_managed'))return null;
  const conflict={personId:p.person_id,medicationId:p.id,identity:identity(old)};
  for(const q of own)if(q!==old&&!independentClinicalScopeR5(q,uid,epoch,conflict))return null;
  return Object.freeze(conflict);
 }catch{return null;}
}
export function independentAtomicDoseR5(q:PendingItem,uid:string,epoch:string,conflict:IndependentDoseScopeR5):IndependentDoseScopeR5|null{
 try{
  if(q.table!=='doseLogs'||q.payload.user_id!==uid||q.payload.macro02_epoch!==epoch||q.payload.macro02_compound!==undefined||q.payload.macro02_metadata!==undefined||countMacro02ActivePending([q],uid,epoch).premium!==1)return null;
  const i=intentFromQueue(q);if(!i||i.version!==1||!uuid(i.stockBefore.medicationId)||!uuid(i.stockBefore.person_id)||i.stockBefore.medicationId===conflict.medicationId)return null;
  return {personId:i.stockBefore.person_id,medicationId:i.stockBefore.medicationId};
 }catch{return null;}
}
/** Scope comes from the validated canonical envelope, never its queue anchor.
 * Unknown or multi-medication dependencies remain held. */
export function independentClinicalScopeR5(q:PendingItem,uid:string,epoch:string,conflict:IndependentDoseScopeR5):IndependentDoseScopeR5|null{
 try{
  if(q.payload?.user_id!==uid||countMacro02ActivePending([q],uid,epoch).premium!==1)return null;
  const scopes:IndependentDoseScopeR5[]=[];
  const add=(personId:unknown,medicationId:unknown)=>{if(!uuid(personId)||!uuid(medicationId)||medicationId===conflict.medicationId)throw Error('scope');scopes.push({personId,medicationId});};
  const row=(table:string,r:Record<string,unknown>|null)=>{if(!r)return;if(r.user_id!==uid||r.substituido_por_id===conflict.medicationId)throw Error('scope');add(r.person_id,table==='medicamentos'?r.id:r.medicamento_id);};
  const metadata=(i:NonNullable<ReturnType<typeof metadataIntentFromQueue>>)=>{for(const c of i.changes){row(c.table,c.before);row(c.table,c.after);if(c.receipt)row('renovacoes',c.receipt);}};
  if(q.payload.macro02_compound!==undefined){
   const c=compoundFromQueueR6(q);if(!c)return null;
   row('medicamentos',c.medication_before);row('medicamentos',c.medication_after);
   for(const m of c.metadata)metadata(m);
   if(c.stock)add(c.stock.stockBefore.person_id,c.stock.stockBefore.medicationId);
   if(c.link)row('a1_prescription_links',c.link);
  }else if(q.payload.macro02_metadata!==undefined){const m=metadataIntentFromQueue(q);if(!m)return null;metadata(m);}
  else {const i=intentFromQueue(q);if(!i)return null;add(i.stockBefore.person_id,i.stockBefore.medicationId);}
  const first=scopes[0];return first&&scopes.every(x=>x.personId===first.personId&&x.medicationId===first.medicationId)?first:null;
 }catch{return null;}
}
export function validIndependentDoseScopeR5(scope:IndependentDoseScopeR5,conflict:IndependentDoseScopeR5){
 return uuid(scope.personId)&&uuid(scope.medicationId)&&scope.medicationId!==conflict.medicationId;
}
/** Append-only scope CAS in the actual writer transaction. All original
 * protected items, including retry evidence, must survive unchanged. */
export function assertIsolatedDoseDeltaR5(before:readonly QueueRow[],after:readonly QueueRow[],uid:string,epoch:string,conflict:IsolatedRegistrationR5,scope:IndependentDoseScopeR5){
 const next=partitionIsolatedRegistrationR5(after,uid,epoch);
 if(!next||next.identity!==conflict.identity||!validIndependentDoseScopeR5(scope,conflict))throw Error('M02_R5_ISOLATED_QUEUE_CHANGED');
 const a=before.filter(q=>owned(q,uid)),b=after.filter(q=>owned(q,uid)),prior=new Map(a.map(q=>[q.id,exactMacro02ValueIdentity(q)])),live=new Map(b.map(q=>[q.id,exactMacro02ValueIdentity(q)]));
 for(const [id,expected] of prior)if(live.get(id)!==expected)throw Error('M02_R5_ISOLATED_QUEUE_CHANGED');
 for(const q of b)if(!prior.has(q.id)){
  const target=scope.kind?independentClinicalScopeR5(q,uid,epoch,conflict):independentAtomicDoseR5(q,uid,epoch,conflict);
  if(!target||target.medicationId!==scope.medicationId||target.personId!==scope.personId)throw Error('M02_R5_ISOLATED_SCOPE');
 }
}

/** After an authenticated but incomplete read, only canonical scopes with a
 * closed local dependency boundary may continue. Other ordinary/unknown rows
 * are never authorized by this policy. A dose chain still uses its existing
 * predecessor gate; other envelope kinds require an exclusive medication
 * chain until their cross-kind ordering is independently proven. */
export function incompletePullCandidateR5(q:PendingItem,uid:string):boolean{
 return !!q.payload&&q.payload.user_id===uid&&isMacro02AuthorityTable(q.table)&&
  (q.payload.macro02_atomic!==undefined||q.payload.macro02_metadata!==undefined||q.payload.macro02_compound!==undefined);
}
export function incompletePullClinicalScopeR5(item:QueueRow,rows:readonly QueueRow[],uid:string,epoch:string,conflict:IsolatedRegistrationR5):IndependentDoseScopeR5|null{
 try{
  if(!uuid(item.id)||!incompletePullCandidateR5(item,uid))return null;
  const target=independentClinicalScopeR5(item,uid,epoch,conflict);if(!target)return null;
  const dose=independentAtomicDoseR5(item,uid,epoch,conflict);
  const refs=new Set<string>([target.personId,target.medicationId]);
  const ref=(v:unknown)=>{if(v==null||v==='')return;if(!uuid(v))throw Error('dependency');refs.add(v);};
  const row=(r:Record<string,unknown>|null|undefined)=>{
   if(!r)return;
   for(const field of ['id','person_id','medicamento_id','medico_id','farmacia_id','hospital_id','local_id','document_id','medico_descontinuacao_id','substituido_por_id','renovacao_origem_id','renovacao_realizada_id','renovacao_anterior_id','renovacao_atual_id','fornecimento_id','fornecimento_ciclo_id'])ref(r[field]);
   for(const field of ['tratamento_ids','cid_ids']){const values=r[field];if(values==null)continue;if(!Array.isArray(values))throw Error('dependency');for(const v of values)ref(v);}
  };
  const metadata=(m:NonNullable<ReturnType<typeof metadataIntentFromQueue>>)=>{for(const x of m.changes){row(x.before);row(x.after);row(x.receipt);}};
  const stock=(s:NonNullable<ReturnType<typeof compoundFromQueueR6>>['stock'])=>{if(!s)return;row(s.acquisition);row(s.withdrawalBefore);row(s.withdrawalAfter);ref(s.withdrawalId);row(s.medicationPatch);};
  if(item.payload.macro02_compound!==undefined){const x=compoundFromQueueR6(item);if(!x)return null;row(x.medication_before);row(x.medication_after);for(const m of x.metadata)metadata(m);stock(x.stock);row(x.link);}
  else if(item.payload.macro02_metadata!==undefined){const m=metadataIntentFromQueue(item);if(!m)return null;metadata(m);}
  else {const x=intentFromQueue(item);if(!x)return null;if(x.version===2)stock(x);}
  for(const other of rows){
   if(other.id===item.id)continue;
   const scope=independentClinicalScopeR5(other,uid,epoch,conflict);
   if(scope?.medicationId===target.medicationId){
    if(dose&&scope.personId===target.personId&&independentAtomicDoseR5(other,uid,epoch,conflict))continue;
    return null;
   }
   if(scope&&refs.has(scope.medicationId))return null;
   // Include deferred/failed ordinary parents and canonical queue anchors.
   // Do not assume unknown ownership makes a matching dependency harmless.
   const parentId=other.payload?.id,keyId=other.chave?.split(':')[1];
   if((typeof parentId==='string'&&refs.has(parentId))||(typeof keyId==='string'&&refs.has(keyId)))return null;
  }
  return target;
 }catch{return null;}
}
