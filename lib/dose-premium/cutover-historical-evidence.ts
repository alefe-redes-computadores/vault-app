import {CUTOVER_TABLES,cutoverCanonical,type CutoverLocal,type CutoverRows} from './cutover-recovery';
import {validDay,validHour,validInstant} from './center-view';
import {verifyDoseSnapshotAck,type DoseSnapshot} from './compatibility';

type Row=Record<string,unknown>;
export type LegacyHistoryKind='document'|'dose';
export type LegacyHistoryProof=Readonly<{kind:LegacyHistoryKind;record_id:string;user_id:string;person_id:string;medication_id:string;reference_id:string|null;classification:'legacy_document_reference_unavailable'|'legacy_fact_observed_no_ack_stock_unknown';remote_preimage:Row;recorded_at?:string}>;
export type HistoricalFinding={table:'renovacoes'|'doseLogs';category:'HISTORICAL_DOCUMENT_UNAVAILABLE'|'HISTORICAL_DOSE_NO_ACK_STOCK_UNKNOWN';count:number};
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const record=(v:unknown):v is Row=>!!v&&typeof v==='object'&&!Array.isArray(v);
const same=(a:unknown,b:unknown)=>cutoverCanonical(a)===cutoverCanonical(b);
const omit=(row:Row,key:string):Row=>Object.fromEntries(Object.entries(row).filter(([k])=>k!==key));
const map=(rows:readonly Row[])=>new Map(rows.map(r=>[r.id,r]));
const own=(r:Row,uid:string,pid:unknown)=>r.user_id===uid&&r.person_id===pid&&uuid(r.id)&&uuid(pid);
const stable=(r:Row)=>validInstant(r.created_at)&&validInstant(r.updated_at);
const clearQueue=(l:CutoverLocal)=>!l.queue.length&&!l.omitted_unowned_count&&!l.unscoped_rows_count&&!l.external_dependency_queue_count;
const contains=(v:unknown,target:string):boolean=>v===target||(Array.isArray(v)?v.some(x=>contains(x,target)):record(v)&&Object.values(v).some(x=>contains(x,target)));
function independentRenewal(rows:CutoverRows,ren:Row,reference:string,note?:(code:string)=>void):boolean{
 const reject=(code:string)=>{note?.(code);return false;};
 const uid=String(ren.user_id),pid=ren.person_id,mid=ren.medicamento_id,rid=ren.id;
 if(!own(ren,uid,pid)||!uuid(mid)||(typeof ren.data!=='string'||!validDay(ren.data))||!validInstant(ren.updated_at)||ren.data_aquisicao!=null&&(typeof ren.data_aquisicao!=='string'||!validDay(ren.data_aquisicao))||!rows.persons.some(p=>p.id===pid&&p.user_id===uid))return false;
 if(rows.documents.some(x=>x.id===reference))return reject('HISTORY_DOCUMENT_TARGET_PRESENT');
 const med=rows.medicamentos.find(x=>x.id===mid);
 if(med&&!own(med,uid,pid))return false;
 // The missing reference can be shared by historical renewals, but no
 // other entity may require the unavailable document for an operation.
 for(const t of CUTOVER_TABLES)for(const r of rows[t]){
  if(t==='renovacoes'&&r.id===rid)continue;
  if(contains(r,reference)&&!(t==='renovacoes'&&r.document_id===reference&&own(r,uid,pid)))return reject('HISTORY_OTHER_DOCUMENT_REFERENCE');
  if(t==='a1_prescription_links'&&(r.renovacao_anterior_id===rid||r.renovacao_atual_id===rid)&&r.deleted_at==null)return reject('HISTORY_ACTIVE_PRESCRIPTION_LINK');
  if(t==='retiradas'&&(r.renovacao_origem_id===rid||r.renovacao_realizada_id===rid)&&!['realizada','cancelada'].includes(String(r.status)))return reject('HISTORY_ACTIVE_WITHDRAWAL');
  if(!med&&((['doseLogs','fornecimento_itens','retiradas','a1_prescription_links'] as string[]).includes(t)&&r.medicamento_id===mid))return reject('HISTORY_DETACHED_OPERATION');
 }
 return true;
}
function historicalDose(rows:CutoverRows,dose:Row,note?:(code:string)=>void):boolean{
 const reject=(code:string)=>{note?.(code);return false;};
 const uid=String(dose.user_id),pid=dose.person_id;
 if(!own(dose,uid,pid)||!uuid(dose.medicamento_id)||!stable(dose)||(typeof dose.data!=='string'||!validDay(dose.data))||(typeof dose.horario!=='string'||!validHour(dose.horario))||dose.estoque_movimento!=null)return reject('HISTORY_DOSE_SCOPE_OR_STOCK');
 if(!((validInstant(dose.tomado_em)&&dose.ignorado_em==null)||(validInstant(dose.ignorado_em)&&dose.tomado_em==null)))return reject('HISTORY_DOSE_TERMINAL_FACT');
 if(!rows.persons.some(p=>p.id===pid&&p.user_id===uid)||!rows.medicamentos.some(m=>m.id===dose.medicamento_id&&own(m,uid,pid)))return false;
 if(rows.doseLogs.some(d=>d.id!==dose.id&&d.user_id===uid&&d.person_id===pid&&d.medicamento_id===dose.medicamento_id&&d.data===dose.data&&d.horario===dose.horario))return reject('HISTORY_DOSE_DUPLICATE_SLOT');
 return verifyDoseSnapshotAck(dose as unknown as DoseSnapshot,dose as unknown as DoseSnapshot);
}
/** Candidate IDs are not proof, permissions or user-facing diagnostics. */
export function legacyHistoryCandidateIds(local:CutoverLocal):string[]{
 if(!clearQueue(local))return [];
 const docs=new Set(local.rows.documents.map(r=>r.id));
 return [...new Set([...local.rows.renovacoes.filter(r=>uuid(r.id)&&uuid(r.document_id)&&!docs.has(r.document_id)).map(r=>String(r.id)),...local.rows.doseLogs.filter(r=>uuid(r.id)&&r.synced===false).map(r=>String(r.id))])];
}
/** The caller must supply authenticated archive evidence (or an explicitly
 * hypothetical plan for testing admission). The archive is NOT a receipt.
 * The actual comparison still requires exact clinical facts, versions,
 * ownership, dependencies and zero queued/unowned/external intentions.
 * Nothing is written and the exact raw backup remains independent. */
export function projectLegacyHistoricalEvidence(local:CutoverLocal,remote:CutoverRows,proofs:readonly LegacyHistoryProof[],note?:(code:string)=>void){
 const findings:HistoricalFinding[]=[];
 const result={local,remote,findings};
 if(!proofs.length||!clearQueue(local))return result;
 const lm=map(local.rows.renovacoes),rm=map(remote.renovacoes),ld=map(local.rows.doseLogs),rd=map(remote.doseLogs);
 const renewalIds=new Set<string>(),doseIds=new Set<string>(),seen=new Set<string>();
 for(const p of proofs){
  if(!record(p)||!uuid(p.record_id)||!uuid(p.person_id)||!uuid(p.medication_id)||p.user_id!==local.account_id||!record(p.remote_preimage)||!['document','dose'].includes(p.kind))throw Error('M02_RECOVERY_HISTORY_SCOPE');
  const key=p.kind+':'+p.record_id;if(seen.has(key))throw Error('M02_RECOVERY_HISTORY_DUPLICATE');seen.add(key);
  const a=(p.kind==='document'?lm:ld).get(p.record_id),b=(p.kind==='document'?rm:rd).get(p.record_id);
  if(!b||!own(b,p.user_id,p.person_id)||b.medicamento_id!==p.medication_id||!same(b,p.remote_preimage)){note?.('HISTORY_REMOTE_PREIMAGE_MISMATCH');continue;}
  // The proof can survive a later legitimate edit, but it can never waive
  // the edited version. Missing local rows still go through add-only restore.
  if(a&&(!own(a,p.user_id,p.person_id)||a.medicamento_id!==p.medication_id))continue;
  if(p.kind==='document'){
   if(p.classification!=='legacy_document_reference_unavailable'||!uuid(p.reference_id)||b.document_id!==null||!independentRenewal(remote,b,p.reference_id,note)){note?.('HISTORY_DOCUMENT_REMOTE_REJECTED');continue;}
   if(!a){continue;}
   if(a.document_id!==p.reference_id||a.synced!==true||!independentRenewal(local.rows,a,p.reference_id,note)||!same(omit(a,'document_id'),omit(b,'document_id'))){note?.('HISTORY_DOCUMENT_LOCAL_REJECTED');continue;}
   renewalIds.add(p.record_id);
  }else{
   if(p.classification!=='legacy_fact_observed_no_ack_stock_unknown'||p.reference_id!==null||!historicalDose(remote,b,note)){note?.('HISTORY_DOSE_REMOTE_REJECTED');continue;}
   if(!a||a.synced!==false||!historicalDose(local.rows,a,note)||!same(omit(a,'synced'),omit(b,'synced'))){note?.('HISTORY_DOSE_LOCAL_REJECTED');continue;}
   if(!verifyDoseSnapshotAck(a as unknown as DoseSnapshot,b as unknown as DoseSnapshot)){note?.('HISTORY_DOSE_FACT_VALIDATOR');continue;}
   doseIds.add(p.record_id);
  }
 }
 // If several local renewals retain the same orphan reference, no partial
 // qualification is allowed. Every related row must have its own proof.
 for(const r of local.rows.renovacoes)if(renewalIds.has(String(r.id))&&local.rows.renovacoes.some(o=>o.document_id===r.document_id&&!renewalIds.has(String(o.id))))renewalIds.delete(String(r.id));
 const projected=(rows:CutoverRows):CutoverRows=>({...rows,
  renovacoes:rows.renovacoes.map(r=>renewalIds.has(String(r.id))?omit(r,'document_id'):r),
  doseLogs:rows.doseLogs.map(r=>doseIds.has(String(r.id))?omit(r,'synced'):r)});
 if(renewalIds.size)findings.push({table:'renovacoes',category:'HISTORICAL_DOCUMENT_UNAVAILABLE',count:renewalIds.size});
 if(doseIds.size)findings.push({table:'doseLogs',category:'HISTORICAL_DOSE_NO_ACK_STOCK_UNKNOWN',count:doseIds.size});
 return {local:{...local,rows:projected(local.rows)},remote:projected(remote),findings};
}
/** A private backup can retain the original unresolved marker/reference.
 * This structural candidate check has NO remote proof and cannot certify
 * readiness. The operational preflight and fenced comparison are mandatory. */
export function localHistoricalCandidateProjection(local:CutoverLocal):CutoverLocal{
 if(!clearQueue(local))return local;
 const ren=local.rows.renovacoes.map(r=>uuid(r.document_id)&&r.synced===true&&independentRenewal(local.rows,r,r.document_id)?omit(r,'document_id'):r);
 const doses=local.rows.doseLogs.map(r=>r.synced===false&&historicalDose(local.rows,r)?omit(r,'synced'):r);
 return {...local,rows:{...local.rows,renovacoes:ren,doseLogs:doses}};
}
