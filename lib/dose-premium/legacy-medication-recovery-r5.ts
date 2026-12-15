import {projectResidualMetadataRow} from './cutover-metadata-batch';
import {parseMacro02MetadataIntent} from './cutover-metadata-intent';
import {cutoverCanonical} from './cutover-recovery';
import {exactMacro02ValueIdentity} from './cutover-storage-codec';
import {sameClinicalInstant} from './compatibility';
import {validInstant} from './center-view';
import {projectLegacyRepresentation} from './cutover-legacy-representation';
// Structural input keeps the pure planner usable in the isolated Macro02 compiler.
type SyncQueueItem={id?:string;table:string;operation:string;chave:string;payload:Record<string,unknown>};

type Row=Record<string,unknown>;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
export const LEGACY_RELATION_FIELDS=['tratamento_ids','medico_id','farmacia_id','hospital_id','local_id'] as const;
export type LegacyRelationField=typeof LEGACY_RELATION_FIELDS[number];
export const LEGACY_RECOVERY_ARCHIVE='macro02_legacy_recovery_archive';
const fail=(category='scope'):never=>{throw Error('M02_LEGACY_UPDATE_REVIEW_REQUIRED:'+category);};

const same=(a:unknown,b:unknown)=>exactMacro02ValueIdentity(a)===exactMacro02ValueIdentity(b);
const relation=(k:string):k is LegacyRelationField=>(LEGACY_RELATION_FIELDS as readonly string[]).includes(k);
/** Compare real typed instants, preserving sub-millisecond ordering. */
function revisionOrder(a:unknown,b:unknown):number|null{
 if(!validInstant(a)||!validInstant(b))return null;
 const delta=Date.parse(a)-Date.parse(b);if(delta)return Math.sign(delta);
 if(sameClinicalInstant(a,b))return 0;
 const fraction=(v:string)=>(/\.(\d{1,6})(?:Z|[+-]\d{2}:\d{2})$/.exec(v)?.[1]??'').padEnd(6,'0');
 return Math.sign(Number(fraction(a))-Number(fraction(b)));
}
const redundantCid=(r:Row)=>r.cid_id==null||uuid(r.cid_id)&&Array.isArray(r.cid_ids)&&r.cid_ids.includes(r.cid_id);
function assertLocalOnly(current:Row,queued:Row){
 if(!same(current.cid_id,queued.cid_id)&&!(redundantCid(current)&&redundantCid(queued)&&same(current.cid_ids,queued.cid_ids)))return fail('postimage-local-only');
 if(!same(current.laboratorio_etiqueta,queued.laboratorio_etiqueta)&&!(current.laboratorio_etiqueta==null&&queued.laboratorio_etiqueta==null))return fail('postimage-local-only');
}
function assertRelations(row:Row,fields:readonly LegacyRelationField[]){
 for(const k of fields){const v=row[k];if(k==='tratamento_ids'?(!Array.isArray(v)||v.some(id=>!uuid(id))||new Set(v).size!==v.length):(v!==null&&!uuid(v)))return fail('reference');}
}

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
 // The old outbox may retain a previous full postimage. Prove scope,
 // chronology and non-factual equivalence before considering a NEW intent.
 // Known wire representation equivalences are comparison-only; the original
 // queued payload and the actual local postimage remain byte-typed evidence.
 assertLocalOnly(local,p);
 if(!sameClinicalInstant(queued.created_at,after.created_at))return fail('postimage-revision');
 const order=revisionOrder(after.updated_at,queued.updated_at);
 if(order===null||order<0)return fail('postimage-revision');
 const qCompare=projectLegacyRepresentation('medicamentos',queued,'local'),lCompare=projectLegacyRepresentation('medicamentos',after,'local');
 const differences=Object.keys(after).filter(k=>k!=='created_at'&&k!=='updated_at'&&!same(qCompare[k],lCompare[k]));
 if(differences.some(k=>!relation(k)))return fail('postimage-factual');
 const historicalFields=differences.filter(relation);
 if(historicalFields.length&&order!==1)return fail('postimage-revision');
 // A later relation edit is not automatically assumed to be owner intent.
 // Review all three versions even when local and remote already agree.
 assertRelations(qCompare,historicalFields);assertRelations(after,historicalFields);
 if(Object.keys(remote).sort().join(',')!==Object.keys(after).sort().join(','))return fail('representation');
 const remoteOrder=revisionOrder(after.updated_at,remote.updated_at);
 if(!sameClinicalInstant(remote.created_at,after.created_at)||remoteOrder===null||remoteOrder<0)return fail('revision');
 // Identical typed creation instant, represented as the local wire string
 // so the existing R4 identity policy and R5 typed PostgreSQL CAS both pass.
 const before:Row={...remote,created_at:after.created_at};
 const fields=Object.keys(after).filter(k=>k!=='updated_at'&&cutoverCanonical(before[k])!==cutoverCanonical(after[k]));
 if(fields.some(k=>!relation(k)))return fail('clinical-difference');
 const relationFields=fields.filter(relation);
 const reviewFields=LEGACY_RELATION_FIELDS.filter(k=>relationFields.includes(k)||historicalFields.includes(k));
 assertRelations(before,reviewFields);assertRelations(after,reviewFields);assertRelations(qCompare,reviewFields);
 const intent=parseMacro02MetadataIntent({format:'macro02-metadata-r3',account_id:uid,epoch,operation_id:operationId,changes:[{table:'medicamentos',kind:'medication-metadata',before,after}]});
 const postimage=historicalFields.length?'later-relations':order>0?'later-equivalent':!same(after,queued)||!same(local.cid_id,p.cid_id)||!same(local.laboratorio_etiqueta,p.laboratorio_etiqueta)?'representation':'exact';
 return {intent,fields:relationFields,reviewFields,historicalFields,queued:qCompare,postimage,requiresReview:reviewFields.length>0};
}
