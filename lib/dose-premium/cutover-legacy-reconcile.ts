import {validInstant} from './center-view';
import {sameClinicalInstant} from './compatibility';
import {cutoverCanonical,type CutoverLocal,type CutoverRows} from './cutover-recovery';
import {validateMacro02ScopedRows} from './cutover-fence-read';
import {legacyHistoryCandidateIds,type LegacyHistoryProof} from './cutover-historical-evidence';
import {normalizeMacro02LocalForComparison,normalizeMacro02RemoteForComparison,normalizeMacro02HistoricalRemoteRow,sameMacro02JsonbWire} from './cutover-storage-codec';
import {previewMacro02UnfencedComparison} from './cutover-projection-lab';

type Row=Record<string,unknown>;
export type LegacyReconcileItem=Readonly<{kind:'catalog';expected:Row;snapshot:Row}|{kind:'document';expected:Row;reference_id:string}|{kind:'dose';expected:Row}>;
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const record=(x:unknown):x is Row=>!!x&&typeof x==='object'&&!Array.isArray(x);
const fail=(reason:string):never=>{throw Error('M02_RECOVERY_HISTORY_'+reason);};
const byId=(rows:readonly Row[])=>new Map(rows.map(r=>[r.id,r]));
const proofKey=(p:Pick<LegacyHistoryProof,'kind'|'record_id'>)=>p.kind+':'+p.record_id;
function makeProof(kind:'document'|'dose',r:Row,reference:string|null,recorded_at?:string):LegacyHistoryProof{
 if(!uuid(r.id)||!uuid(r.user_id)||!uuid(r.person_id)||!uuid(r.medicamento_id))return fail('SCOPE');
 if(kind==='document'?(r.document_id!==null||!uuid(reference)):(r.synced!==null||r.estoque_movimento!==null||reference!==null))return fail('FACT');
 return {kind,record_id:r.id,user_id:r.user_id,person_id:r.person_id,medication_id:r.medicamento_id,reference_id:reference,
  classification:kind==='document'?'legacy_document_reference_unavailable':'legacy_fact_observed_no_ack_stock_unknown',
  remote_preimage:normalizeMacro02HistoricalRemoteRow(kind==='document'?'renovacoes':'doseLogs',r),...(recorded_at?{recorded_at}:{})};
}
/** Read-back from the authenticated append-only RPC. The archive must retain
 * exactly the original remote row and its classification, not a writer ACK. */
export function parseLegacyHistoryProofs(raw:unknown,uid:string,requested:readonly string[]):LegacyHistoryProof[]{
 if(!uuid(uid)||!Array.isArray(raw)||raw.length>1000||requested.length>1000||requested.some(x=>!uuid(x)))return fail('READ');
 const seen=new Set<string>(),allowed=new Set(requested);
 return raw.map(p=>{
  if(!record(p)||Object.keys(p).sort().join(',')!=='classification,kind,medication_id,person_id,record_id,recorded_at,reference_id,remote_preimage,user_id'
   ||p.user_id!==uid||!uuid(p.record_id)||!allowed.has(p.record_id)||!uuid(p.person_id)||!uuid(p.medication_id)||!validInstant(p.recorded_at)
   ||!record(p.remote_preimage)||(p.kind!=='document'&&p.kind!=='dose'))return fail('READ');
  const v=makeProof(p.kind,p.remote_preimage,p.reference_id as string|null,p.recorded_at);
  if(v.record_id!==p.record_id||v.user_id!==p.user_id||v.person_id!==p.person_id||v.medication_id!==p.medication_id||v.classification!==p.classification||seen.has(proofKey(v)))return fail('READ');
  seen.add(proofKey(v));return v;
 });
}
/** Plans an atomic narrow batch. A proposed archive is used ONLY in this
 * hypothetical postimage; it is not a readiness proof. The real preflight
 * must read back the saved archive and full remote postimage before READY. */
export function planLegacyEvidenceReconciliation(rawLocal:CutoverLocal,remoteRaw:unknown,saved:readonly LegacyHistoryProof[],validLegacyCatalogEnvelope:(m:Row,s:unknown)=>s is Row, catalogReason?:(m:Row,s:unknown)=>string|null){
 const uid=rawLocal.account_id,remote=validateMacro02ScopedRows(remoteRaw,uid);
 const local=normalizeMacro02LocalForComparison(rawLocal);
 const rejectionCounts:Record<string,number>={};const note=(code:string)=>{rejectionCounts[code]=(rejectionCounts[code]??0)+1;};
 const items:LegacyReconcileItem[]=[],proposed:LegacyHistoryProof[]=[...saved],known=new Set(saved.map(proofKey));
 const remoteMeds=byId(remote.medicamentos),remoteRen=byId(remote.renovacoes),remoteDose=byId(remote.doseLogs),rawMeds=byId(rawLocal.rows.medicamentos);
 const medPatches=new Map<unknown,Row>(),candidateIds=new Set(legacyHistoryCandidateIds(local));
 if(!local.queue.length&&!local.omitted_unowned_count&&!local.unscoped_rows_count&&!local.external_dependency_queue_count){
  for(const m of local.rows.medicamentos){
   const peer=remoteMeds.get(m.id),original=rawMeds.get(m.id),snapshot=m.catalog_snapshot;
   if(snapshot==null||peer&&peer.catalog_snapshot!==null)continue;
   if(!peer||!original||!uuid(m.id)||!uuid(m.person_id)||m.synced!==true||peer.user_id!==uid||peer.person_id!==m.person_id){note('CATALOG_SCOPE_OR_MARKER');continue;}
   if(!validInstant(m.updated_at)||!sameClinicalInstant(m.updated_at,peer.updated_at)){note('CATALOG_VERSION_MISMATCH');continue;}
   if(!validLegacyCatalogEnvelope(m,snapshot)){note(catalogReason?.(m,snapshot)||'CATALOG_VALIDATOR_REJECTED');continue;}
   if(!sameMacro02JsonbWire(original.catalog_snapshot,snapshot)){note('CATALOG_WIRE_MISMATCH');continue;}
   items.push({kind:'catalog',expected:peer,snapshot});medPatches.set(m.id,{...peer,catalog_snapshot:snapshot});
  }
  for(const r of local.rows.renovacoes){
   if(!candidateIds.has(String(r.id))||!uuid(r.document_id)||known.has('document:'+r.id))continue;
   const peer=remoteRen.get(r.id);
   if(!peer||peer.document_id!==null||peer.user_id!==uid||peer.person_id!==r.person_id||peer.medicamento_id!==r.medicamento_id||!validInstant(r.updated_at)||!sameClinicalInstant(r.updated_at,peer.updated_at)){note('DOCUMENT_SCOPE_REFERENCE_OR_VERSION');continue;}
   if(local.rows.documents.some(d=>d.id===r.document_id)||remote.documents.some(d=>d.id===r.document_id)){note('DOCUMENT_TARGET_PRESENT');continue;}
   const proof=makeProof('document',peer,r.document_id);proposed.push(proof);items.push({kind:'document',expected:peer,reference_id:r.document_id});
  }
  for(const r of local.rows.doseLogs){
   if(r.synced!==false||!candidateIds.has(String(r.id))||known.has('dose:'+r.id))continue;
   const peer=remoteDose.get(r.id);
   if(!peer||peer.synced!==null||peer.estoque_movimento!==null||peer.user_id!==uid||peer.person_id!==r.person_id||peer.medicamento_id!==r.medicamento_id||!validInstant(r.updated_at)||!sameClinicalInstant(r.updated_at,peer.updated_at)){note('DOSE_SCOPE_MARKER_STOCK_OR_VERSION');continue;}
   const proof=makeProof('dose',peer,null);proposed.push(proof);items.push({kind:'dose',expected:peer});
  }
 }else note('QUEUE_OR_SCOPE_BLOCK');
 const expectedRemote:CutoverRows={...remote,medicamentos:remote.medicamentos.map(r=>medPatches.get(r.id)??r)};
 const preview=previewMacro02UnfencedComparison(normalizeMacro02RemoteForComparison({rows:expectedRemote}).rows,local,undefined,proposed,note);
 const expectedHistory=preview.historical.reduce((n,x)=>n+x.count,0);
 // Do not execute even an individually safe write if the complete hypothetical
 // postimage has an unresolved material conflict or unqualified archive.
 const archiveCount=proposed.length-saved.length;
 const diagnostics={rejectionCounts,proposed:{catalog:items.filter(i=>i.kind==='catalog').length,document:items.filter(i=>i.kind==='document').length,dose:items.filter(i=>i.kind==='dose').length},qualifiedHistory:expectedHistory,archiveCount};
 if(preview.blockers.length||expectedHistory<archiveCount||items.length>1000){if(preview.blockers.length)note('HYPOTHETICAL_POSTIMAGE_BLOCKED');if(expectedHistory<archiveCount)note('HISTORY_NOT_QUALIFIED');if(items.length>1000)note('BATCH_LIMIT');return {items:[] as readonly LegacyReconcileItem[],expectedRemote:remote,preview,diagnostics,admitted:false as const};}
 return {items:items as readonly LegacyReconcileItem[],expectedRemote,preview,diagnostics,admitted:true as const};
}
export function sameLegacyRemotePostimage(a:unknown,b:unknown):boolean{return cutoverCanonical(a)===cutoverCanonical(b);}
