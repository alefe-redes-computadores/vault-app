import {auditAuthorityR8} from './authority-audit';
// Read-only diagnostic: the alternative is a counterfactual, NOT a new writer or permission.
import {planLegacyEvidenceReconciliation} from '@/lib/dose-premium/cutover-legacy-reconcile';
import {validLegacyCatalogEnvelope} from '@/lib/medication-catalog/legacy-recovery';
import {catalogReferenceUsableSTB,catalogPresentationFitSTB} from '@/lib/health/medication-reference-fit-stb';
import {normalizeMedicationText} from '@/lib/medication-intelligence/normalize';
import {validInstant} from '@/lib/dose-premium/center-view';
import type {CutoverLocal} from '@/lib/dose-premium/cutover-recovery';
import type {LegacyHistoryProof} from '@/lib/dose-premium/cutover-historical-evidence';
import type {Medicamento} from '@/lib/types';
import type {MedicationReference} from '@/lib/medication-intelligence/types';
import {beginTrace,endTrace} from './trace-state';
type Row=Record<string,unknown>;
const record=(x:unknown):x is Row=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function preservationOnlyHypothesis(m:Row,s:unknown):s is Row{
 if(!record(s)||s.schema!==1||typeof s.lookup_key!=='string'||!s.lookup_key||typeof m.nome!=='string'||s.lookup_key!==normalizeMedicationText(m.nome)
 ||!validInstant(s.resolved_at)||typeof s.quality!=='number'||!Number.isFinite(s.quality)||(s.catalog_signature!==null&&typeof s.catalog_signature!=='string')
 ||!['exact','pharmaceutical_equivalence'].includes(String(s.match_kind))||!record(s.reference))return false;
 try{const med=m as unknown as Medicamento,ref=s.reference as unknown as MedicationReference;return catalogReferenceUsableSTB(med,ref)&&catalogPresentationFitSTB(med,ref)!=='conflict';}catch{return false;}
}
export function auditR8Plan(raw:CutoverLocal,remote:unknown,saved:readonly LegacyHistoryProof[]){
 const run=(validate:typeof validLegacyCatalogEnvelope)=>{
  beginTrace();
  try{
   const p=planLegacyEvidenceReconciliation(raw,remote,saved,validate);
   const {blockers,counts,dependencies,differences,historical}=p.preview;
   return {complete:true,admitted:p.admitted,finalItems:p.items.length,trace:endTrace(),preview:{blockers,counts,dependencies,differences,historical}};
  }catch{ return {complete:false,admitted:false,finalItems:0,trace:endTrace(),reason:'PLAN_EXCEPTION'}; }
 };
 return {strict:run(validLegacyCatalogEnvelope),preservationOnlyCounterfactual:run(preservationOnlyHypothesis),authorityAudit:auditAuthorityR8(raw,remote),allowsActivation:false,allowsAck:false,allowsReplay:false,allowsWrite:false};
}
