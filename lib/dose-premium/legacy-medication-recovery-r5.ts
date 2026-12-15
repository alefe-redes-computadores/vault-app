import {projectResidualMetadataRow} from './cutover-metadata-batch';
import {parseMacro02MetadataIntent} from './cutover-metadata-intent';
import {cutoverCanonical} from './cutover-recovery';
import {exactMacro02ValueIdentity,MACRO02_R3_REMOTE_COLUMNS} from './cutover-storage-codec';
import {sameClinicalInstant} from './compatibility';
import {validInstant,validDay} from './center-view';
import {projectLegacyRepresentation} from './cutover-legacy-representation';
// Structural input keeps the pure planner usable in the isolated Macro02 compiler.
type SyncQueueItem={id?:string;table:string;operation:string;chave:string;payload:Record<string,unknown>};

type Row=Record<string,unknown>;
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
export const LEGACY_RELATION_FIELDS=['tratamento_ids','medico_id','farmacia_id','hospital_id','local_id'] as const;
export type LegacyRelationField=typeof LEGACY_RELATION_FIELDS[number];
export const LEGACY_RECOVERY_ARCHIVE='macro02_legacy_recovery_archive';
/** Scoped observations, not proof of deletion or historical execution. */
export type LegacyDocumentEvidenceR5=Readonly<{documentId:string;accountId:string;personId:string;medicationId:string;localDocumentAbsent:true;localPrescriptionReferenceAbsent:true;pendingReferenceAbsent:true;remoteDocumentNotVisible:true;remotePrescriptionReferenceAbsent:true}>;
export type LegacyDateChoiceR5='local'|'cloud';
export const LEGACY_DATE_FIELDS=['data_receita','proxima_renovacao'] as const;
export type LegacyDateEvidenceR5=Readonly<{accountId:string;personId:string;medicationId:string;localPrescriptions:readonly Row[];remotePrescriptions:readonly Row[];localWithdrawals:readonly Row[];remoteWithdrawals:readonly Row[]}>;
const dateValue=(v:unknown)=>typeof v==='string'&&validDay(v);
const dateEvidenceValid=(e:LegacyDateEvidenceR5|undefined,uid:string,pid:unknown,mid:unknown)=>!!e&&e.accountId===uid&&e.personId===pid&&e.medicationId===mid&&[e.localPrescriptions,e.remotePrescriptions,e.localWithdrawals,e.remoteWithdrawals].every(rows=>Array.isArray(rows)&&rows.length<=500&&new Set(rows.map(r=>r.id)).size===rows.length&&rows.every(r=>uuid(r.id)&&r.user_id===uid&&r.person_id===pid&&r.medicamento_id===mid));
const fail=(category='scope'):never=>{throw Error('M02_LEGACY_UPDATE_REVIEW_REQUIRED:'+category);};

const same=(a:unknown,b:unknown)=>exactMacro02ValueIdentity(a)===exactMacro02ValueIdentity(b);
const relation=(k:string):k is LegacyRelationField=>(LEGACY_RELATION_FIELDS as readonly string[]).includes(k);
const diagnosticFields=new Set([...MACRO02_R3_REMOTE_COLUMNS.medicamentos.split(','),'cid_id','laboratorio_etiqueta'].filter(k=>!['id','user_id','person_id'].includes(k)));
type DifferenceClass='ausente'|'nulo/vazio'|'tipo diferente'|'conteúdo diferente';
type FieldDifference=Readonly<{field:string;kind:DifferenceClass}>;
/** Schema-owned names and finite categories only. No values or record IDs. */
export class LegacyPostimageDifferenceR5 extends Error{
 readonly fields:readonly FieldDifference[];
 constructor(category:'postimage-factual'|'clinical-difference'|'postimage-local-only',keys:readonly string[],a:Row,b:Row){
  super('M02_LEGACY_UPDATE_REVIEW_REQUIRED:'+category);
  this.fields=Object.freeze(keys.filter(k=>diagnosticFields.has(k)).map((field):FieldDifference=>{
   const x=a[field],y=b[field];
   return Object.freeze({field,kind:!Object.hasOwn(a,field)||!Object.hasOwn(b,field)||x===undefined||y===undefined?'ausente':x===null||y===null||x===''||y===''?'nulo/vazio':typeof x!==typeof y||Array.isArray(x)!==Array.isArray(y)?'tipo diferente':'conteúdo diferente'});
  }));
 }
}
/** Historical comparison only: these display fields have identical wire
 * representations in the old syncMedicamento serializer. Never modify the
 * original evidence, local row or typed remote CAS. */
function compareHistoricalDisplay(row:Row):Row{
 const out=projectLegacyRepresentation('medicamentos',row,'local');
 for(const k of ['farmacia','cor_principal','cor_secundaria','formato'])if(out[k]==='')out[k]=null;
 if(out.medico===null)out.medico='';
 if(out.cores===null)out.cores=[];
 return out;
}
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
 const differences:string[]=[];
 if(!same(current.cid_id,queued.cid_id)&&!(redundantCid(current)&&redundantCid(queued)&&same(current.cid_ids,queued.cid_ids)))differences.push('cid_id');
 if(!same(current.laboratorio_etiqueta,queued.laboratorio_etiqueta)&&!(current.laboratorio_etiqueta==null&&queued.laboratorio_etiqueta==null))differences.push('laboratorio_etiqueta');
 if(differences.length)throw new LegacyPostimageDifferenceR5('postimage-local-only',differences,queued,current);
}
function assertRelations(row:Row,fields:readonly LegacyRelationField[]){
 for(const k of fields){const v=row[k];if(k==='tratamento_ids'?(!Array.isArray(v)||v.some(id=>!uuid(id))||new Set(v).size!==v.length):(v!==null&&!uuid(v)))return fail('reference');}
}

/** This is a NEW, explicitly reviewed metadata intent, not a receipt for,
 * replay of, or historical preimage of the ordinary queue item. Only
 * relational differences from the observed source class may be proposed.
 * Never change stock, care facts, treatment status or medication data. */
export function planLegacyMedicationRecoveryR5(input:{uid:string;epoch:string;operationId:string;item:SyncQueueItem;local:Row;remote:Row;documentEvidence?:LegacyDocumentEvidenceR5;dateEvidence?:LegacyDateEvidenceR5;dateChoice?:LegacyDateChoiceR5}){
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
 const qCompare=compareHistoricalDisplay(queued),lCompare=compareHistoricalDisplay(after);
 const differences=Object.keys(after).filter(k=>k!=='created_at'&&k!=='updated_at'&&!same(qCompare[k],lCompare[k]));
 const evidence=input.documentEvidence;
 // Not a general allowlist: only an already detached, independently observed pointer.
 const detachedDocument=!!evidence&&differences.length===1&&differences[0]==='document_id'&&uuid(queued.document_id)&&after.document_id===null&&remote.document_id===null&&evidence.documentId===queued.document_id&&evidence.accountId===uid&&evidence.personId===p.person_id&&evidence.medicationId===p.id&&evidence.localDocumentAbsent===true&&evidence.localPrescriptionReferenceAbsent===true&&evidence.pendingReferenceAbsent===true&&evidence.remoteDocumentNotVisible===true&&evidence.remotePrescriptionReferenceAbsent===true;
 if(!detachedDocument&&differences.some(k=>!relation(k)))throw new LegacyPostimageDifferenceR5('postimage-factual',differences.filter(k=>!relation(k)),p,local);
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
 // B2426: historical/local date pair agrees; cloud revision is older.
 // Revision order and matching-date counts do not establish clinical truth.
 const dateConflict=detachedDocument&&remoteOrder===1&&fields.length===2&&LEGACY_DATE_FIELDS.every(k=>fields.includes(k)&&same(queued[k],after[k])&&dateValue(after[k])&&dateValue(before[k]))&&dateEvidenceValid(input.dateEvidence,uid,p.person_id,p.id);
 if(input.dateChoice!==undefined&&(!dateConflict||!['local','cloud'].includes(input.dateChoice)))return fail('date-choice');
 if(!dateConflict&&fields.some(k=>!relation(k)))throw new LegacyPostimageDifferenceR5('clinical-difference',fields.filter(k=>!relation(k)),remote,local);
 if(detachedDocument&&!dateConflict&&(fields.length!==0||!sameClinicalInstant(before.updated_at,after.updated_at)))return fail('document-current-conflict');
 const chosenAfter=dateConflict&&input.dateChoice==='cloud'?{...after,data_receita:before.data_receita,proxima_renovacao:before.proxima_renovacao}:after;
 const relationFields=fields.filter(relation);
 const reviewFields=LEGACY_RELATION_FIELDS.filter(k=>relationFields.includes(k)||historicalFields.includes(k));
 assertRelations(before,reviewFields);assertRelations(after,reviewFields);assertRelations(qCompare,reviewFields);
 const intent=parseMacro02MetadataIntent({format:'macro02-metadata-r3',account_id:uid,epoch,operation_id:operationId,changes:[{table:'medicamentos',kind:'medication-metadata',before,after:chosenAfter}]});
 const postimage=dateConflict?'detached-document-date-conflict':detachedDocument?'detached-document':historicalFields.length?'later-relations':order>0?'later-equivalent':!same(after,queued)||!same(local.cid_id,p.cid_id)||!same(local.laboratorio_etiqueta,p.laboratorio_etiqueta)?'representation':'exact';
 return {intent,fields:relationFields,reviewFields,historicalFields,queued:qCompare,postimage,documentEvidence:detachedDocument?evidence:undefined,dateConflict,dateEvidence:dateConflict?input.dateEvidence:undefined,dateChoice:dateConflict?input.dateChoice:undefined,requiresReview:detachedDocument||reviewFields.length>0};
}
