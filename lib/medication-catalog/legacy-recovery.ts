import type {Medicamento,MedicationCatalogSnapshot} from '@/lib/types';
import type {MedicationReference} from '@/lib/medication-intelligence/types';
import {catalogExactPresentationSTB,catalogReferenceUsableSTB,catalogPresentationFitSTB} from '@/lib/health/medication-reference-fit-stb';
import {normalizeMedicationText} from '@/lib/medication-intelligence/normalize';
import {validInstant} from '@/lib/dose-premium/center-view';
import {sameClinicalInstant} from '@/lib/dose-premium/compatibility';
import {cutoverCanonical} from '@/lib/dose-premium/cutover-recovery';
import {normalizeMacro02MedicationRowForComparison} from '@/lib/dose-premium/cutover-storage-codec';
type Row=Record<string,unknown>;
const record=(x:unknown):x is Row=>!!x&&typeof x==='object'&&!Array.isArray(x);
/** Same presentation contract as the certified physical evidence collector. */
export function validLegacyCatalogEnvelope(m:Row,s:unknown):s is Row{
 if(!record(s)||s.schema!==1||typeof s.lookup_key!=='string'||!s.lookup_key||typeof m.nome!=='string'||s.lookup_key!==normalizeMedicationText(m.nome)
   ||!validInstant(s.resolved_at)||typeof s.quality!=='number'||!Number.isFinite(s.quality)||(s.catalog_signature!==null&&typeof s.catalog_signature!=='string')
   ||!['exact','pharmaceutical_equivalence'].includes(String(s.match_kind))||!record(s.reference))return false;
 try{return catalogExactPresentationSTB(m as unknown as Medicamento,s.reference as unknown as MedicationReference);}catch{return false;}
}
/** Preservation is not a regulatory or clinical confirmation. Keep the exact
 * original envelope, including provenance and match_kind; never upgrade it. */
export function legacyCatalogPreservationReason(m:Row,s:unknown):string|null{
 if(!record(s)||s.schema!==1||typeof s.lookup_key!=='string'||!s.lookup_key||typeof m.nome!=='string'||s.lookup_key!==normalizeMedicationText(m.nome))return 'CATALOG_LOOKUP_OR_SCHEMA';
 if(!validInstant(s.resolved_at)||typeof s.quality!=='number'||!Number.isFinite(s.quality)||(s.catalog_signature!==null&&typeof s.catalog_signature!=='string')||!['exact','pharmaceutical_equivalence'].includes(String(s.match_kind))||!record(s.reference))return 'CATALOG_ENVELOPE_INVALID';
 try{
  const med=m as unknown as Medicamento,ref=s.reference as unknown as MedicationReference;
  if(!Array.isArray(ref.sources)||!ref.sources.some(x=>x&&['anvisa','ministerio_saude'].includes(x.authority)))return 'CATALOG_SOURCE_UNVERIFIED';
  if(catalogPresentationFitSTB(med,ref)==='conflict')return 'CATALOG_PRESENTATION_CONFLICT';
  if(!catalogReferenceUsableSTB(med,ref))return 'CATALOG_IDENTITY_UNUSABLE';
  return null;
 }catch{return 'CATALOG_ENVELOPE_INVALID';}
}
export function validPreservedLegacyCatalogEnvelope(m:Row,s:unknown):s is Row{return legacyCatalogPreservationReason(m,s)===null;}
/** A same-version remote envelope may fill an empty local cache, never
 * overwrite an existing envelope, change a clinical field, or confirm a queue.
 * Caller is the existing transactional pull with its fresh pending protection. */
export function equalVersionCatalogAdoption(local:Row,remote:Row):MedicationCatalogSnapshot|null{
 if(local.synced!==true||local.catalog_snapshot!=null||remote.catalog_snapshot==null||typeof local.id!=='string'||local.id!==remote.id
   ||typeof local.user_id!=='string'||local.user_id!==remote.user_id||typeof local.person_id!=='string'||local.person_id!==remote.person_id
   ||!validInstant(local.updated_at)||!sameClinicalInstant(local.updated_at,remote.updated_at)||!validPreservedLegacyCatalogEnvelope(local,remote.catalog_snapshot))return null;
 try{
  const a=normalizeMacro02MedicationRowForComparison(local,'local'),b=normalizeMacro02MedicationRowForComparison(remote,'remote');
  const localIds=a.tratamento_ids,remoteIds=b.tratamento_ids;
  if(remoteIds!=null&&(!Array.isArray(remoteIds)||!Array.isArray(localIds)||cutoverCanonical([...localIds].sort())!==cutoverCanonical([...remoteIds].sort())))return null;
  const omit=(r:Row)=>Object.fromEntries(Object.entries(r).filter(([k])=>!['synced','catalog_snapshot','tratamento_ids'].includes(k)));
  if(cutoverCanonical(omit(a))!==cutoverCanonical(omit(b)))return null;
  return remote.catalog_snapshot as unknown as MedicationCatalogSnapshot;
 }catch{return null;}
}
