import {projectResidualMetadataRow} from './cutover-metadata-batch';
import {parseMacro02MetadataIntent} from './cutover-metadata-intent';
import {cutoverCanonical} from './cutover-recovery';
import {exactMacro02ValueIdentity} from './cutover-storage-codec';
import {sameClinicalInstant} from './compatibility';
// Structural input keeps the pure planner usable in the isolated Macro02 compiler.
type SyncQueueItem={id?:string;table:string;operation:string;chave:string;payload:Record<string,unknown>};

type Row=Record<string,unknown>;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
export const LEGACY_RELATION_FIELDS=['tratamento_ids','medico_id','farmacia_id','hospital_id','local_id'] as const;
export type LegacyRelationField=typeof LEGACY_RELATION_FIELDS[number];
export const LEGACY_RECOVERY_ARCHIVE='macro02_legacy_recovery_archive';
const fail=(category='scope'):never=>{throw Error('M02_LEGACY_UPDATE_REVIEW_REQUIRED:'+category);};

/** This is a NEW, explicitly reviewed metadata intent, not a receipt for,
 * replay of, or historical preimage of the ordinary queue item. Only
 * relational differences from the observed source class may be proposed.
 * Never change stock, care facts, treatment status or medication data. */
export function planLegacyMedicationRecoveryR5(input:{uid:string;epoch:string;operationId:string;item:SyncQueueItem;local:Row;remote:Row}){
 const {uid,epoch,operationId,item,local,remote}=input,p=item.payload;
 if(!uuid(uid)||!uuid(epoch)||!uuid(operationId)||!uuid(item.id)||item.table!=='medicamentos'||item.operation!=='update'||!uuid(p.id)||!uuid(p.person_id)||p.user_id!==uid||item.chave!=='medicamentos:'+p.id||Object.keys(p).some(k=>k.startsWith('macro02_')&&k!=='macro02_stock_managed'))return fail();
 if([local,remote].some(row=>row.id!==p.id||row.user_id!==uid||row.person_id!==p.person_id))return fail('scope');
 if(local.synced!==false)return fail('local-state');
 const after=projectResidualMetadataRow('medicamentos',local),queued=projectResidualMetadataRow('medicamentos',p);
 if(exactMacro02ValueIdentity(after)!==exactMacro02ValueIdentity(queued)||['cid_id','laboratorio_etiqueta'].some(k=>exactMacro02ValueIdentity(local[k])!==exactMacro02ValueIdentity(p[k])))return fail('postimage');
 if(Object.keys(remote).sort().join(',')!==Object.keys(after).sort().join(','))return fail('representation');
 if(!sameClinicalInstant(remote.created_at,after.created_at)||!Number.isFinite(Date.parse(String(remote.updated_at)))||!Number.isFinite(Date.parse(String(after.updated_at)))||Date.parse(String(remote.updated_at))>Date.parse(String(after.updated_at))||Date.parse(String(remote.updated_at))===Date.parse(String(after.updated_at))&&!sameClinicalInstant(remote.updated_at,after.updated_at))return fail('revision');
 // Identical typed creation instant, represented as the local wire string
 // so the existing R4 identity policy and R5 typed PostgreSQL CAS both pass.
 const before:Row={...remote,created_at:after.created_at};
 const fields=Object.keys(after).filter(k=>k!=='updated_at'&&cutoverCanonical(before[k])!==cutoverCanonical(after[k]));
 if(fields.some(k=>!(LEGACY_RELATION_FIELDS as readonly string[]).includes(k)))return fail('clinical-difference');
 for(const k of fields as LegacyRelationField[]){
  for(const value of [before[k],after[k]])if(k==='tratamento_ids'?(!Array.isArray(value)||value.some(id=>!uuid(id))||new Set(value).size!==value.length):(value!==null&&!uuid(value)))return fail('reference');
 }
 const intent=parseMacro02MetadataIntent({format:'macro02-metadata-r3',account_id:uid,epoch,operation_id:operationId,changes:[{table:'medicamentos',kind:'medication-metadata',before,after}]});
 return {intent,fields:fields as LegacyRelationField[]};
}
