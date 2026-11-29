// Observation only. Actual product consumers are called with the local candidate;
// never export values, keys, rules, identities, candidate rows or medical advice.
import {catalogExactPresentationSTB,catalogReferenceUsableSTB,catalogPresentationFitSTB,catalogAuthorityForMedicationSTB} from '@/lib/health/medication-reference-fit-stb';
import {resolveMedicationRegulatoryVisual} from '@/lib/medication-regulatory-visual';
import {hasConfirmedControlledRegime} from '@/lib/medication-intelligence/controlled-filter';
import {exactOfficialProductId} from '@/lib/medication-catalog/use-evidence-macro1';
import {resolveMedicationKnowledgeM153P4} from '@/lib/medication-intelligence/knowledge-resolver-m153p4';
import {regulatoryCopyUX360} from '@/lib/medications/regulatory-copy-ux360';
import {auditCatalogSourcesP4C} from '@/lib/medication-catalog/source-governance-p4c';
import {findDocumentedTherapyOverlapsP6} from '@/lib/health-intelligence/pharmalens-therapy-overlap-p6';
import {normalizeMacro02LocalForComparison} from '@/lib/dose-premium/cutover-storage-codec';
import {validateMacro02ScopedRows} from '@/lib/dose-premium/cutover-fence-read';
import {validLegacyCatalogEnvelope} from '@/lib/medication-catalog/legacy-recovery';
import type {CutoverLocal} from '@/lib/dose-premium/cutover-recovery';
import type {Medicamento} from '@/lib/types';
import type {MedicationReference} from '@/lib/medication-intelligence/types';
export function auditAuthorityR8(raw:CutoverLocal,remoteRaw:unknown){
 const counts:Record<string,number>={};const note=(k:string,n=1)=>{counts[k]=(counts[k]??0)+n;};
 try{
  const local=normalizeMacro02LocalForComparison(raw),remote=validateMacro02ScopedRows(remoteRaw,raw.account_id);
  const peers=new Map(remote.medicamentos.map(m=>[m.id,m]));const missing=new Set<string>(),nonexact=new Set<string>();
  const day=new Date().toISOString().slice(0,10);
  for(const row of local.rows.medicamentos){
   const peer=peers.get(row.id);
   if(row.catalog_snapshot==null||peer?.catalog_snapshot!==null)continue;
   note('MISSING_CATALOG');const m=row as unknown as Medicamento,s=m.catalog_snapshot;missing.add(String(row.id));
   try{
    if(!s?.reference||typeof s.reference!=='object'){note('MALFORMED_REFERENCE');continue;}
    const r=s.reference as MedicationReference,strict=validLegacyCatalogEnvelope(row,s),exact=catalogExactPresentationSTB(m,r),usable=catalogReferenceUsableSTB(m,r),fit=catalogPresentationFitSTB(m,r);
    note(strict?'STRICT_ENVELOPE_PASS':'STRICT_ENVELOPE_REJECT');note(exact?'EXACT_PRESENTATION':'NONEXACT_PRESENTATION');note(usable?'USABLE_REFERENCE':'UNUSABLE_REFERENCE');note(fit==='match'?'FIT_MATCH':fit==='unknown'?'FIT_UNKNOWN':'FIT_CONFLICT');
    if(exact)continue;nonexact.add(String(row.id));
    const identity=catalogAuthorityForMedicationSTB(m,r),visual=resolveMedicationRegulatoryVisual(m,r);
    const review=fit!=='match'||identity.state==='possible_divergence'||identity.state==='unvalidated'||r.regulatoryIdentity?.referenceType==='substance';
    const guarded={...visual,referenceIdentity:identity.state,reviewReasons:review?['presentation-review']:[]};
    if(visual.verified)note('NONEXACT_RAW_REGULATORY_VERIFIED');
    if(hasConfirmedControlledRegime(guarded))note('NONEXACT_CONTROLLED_FILTER_TRUE');
    if(regulatoryCopyUX360(guarded,review,undefined,identity.state).official)note('NONEXACT_UX360_OFFICIAL');
    if(exactOfficialProductId(s))note('NONEXACT_PRODUCT_ID_REFERENCE');
    // The actual use-guidance component combines both gates.
    if(exact&&exactOfficialProductId(s))note('NONEXACT_OFFICIAL_GUIDANCE');
    const knowledge=resolveMedicationKnowledgeM153P4(m,day);
    if(knowledge.facts.some(f=>f.authority==='official_exact'))note('NONEXACT_KNOWLEDGE_EXACT');
    if(knowledge.conflicts.length)note('NONEXACT_KNOWLEDGE_CONFLICT');
    if(auditCatalogSourcesP4C(s,day).identity==='exact_product')note('NONEXACT_SOURCE_TRAIL_PRODUCT');
   }catch{note('CANDIDATE_AUTHORITY_AUDIT_INCOMPLETE');}
  }
  const meds=local.rows.medicamentos as unknown as Medicamento[];
  const people=new Set(meds.map(m=>m.person_id));
  for(const person of people){
   const possible=findDocumentedTherapyOverlapsP6(meds,raw.account_id,person);
   note('OVERLAP_TRIAGE_INVOLVING_NONEXACT_MISSING',possible.filter(x=>nonexact.has(x.firstId)||nonexact.has(x.secondId)).length);
  }
  return {complete:!counts.CANDIDATE_AUTHORITY_AUDIT_INCOMPLETE,counts,allowsAuthorityPromotion:false,allowsWrite:false};
 }catch{return {complete:false,counts:{},allowsAuthorityPromotion:false,allowsWrite:false};}
}
