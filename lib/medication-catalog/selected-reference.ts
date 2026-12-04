/** One catalog ranking/identity authority for background discovery and explicit editing. */
import type { Medicamento, MedicationCatalogSnapshot } from '@/lib/types';
import type { MedicationReference } from '@/lib/medication-intelligence/types';
import type { MedicationCatalogSearchResult } from './types';
import { normalizeMedicationText } from '@/lib/medication-intelligence/normalize';
import { catalogLookupNameSTB,catalogReferenceUsableSTB,catalogPresentationFitSTB,catalogPreserveIngredientEvidenceSTB } from '@/lib/health/medication-reference-fit-stb';
import { resolveMedicationRegulatoryVisual } from '@/lib/medication-regulatory-visual';
export function referenceQuality(
  medication: Medicamento,
  reference: MedicationReference,
  matchedText: string,
  searchScore: number
): { quality: number; matchKind: MedicationCatalogSnapshot["match_kind"] } {
  const key = normalizeMedicationText(catalogLookupNameSTB(medication));
  const exact = normalizeMedicationText(reference.canonicalName) === key;
  const matchedName = normalizeMedicationText(matchedText) === key;
  const regulatory = resolveMedicationRegulatoryVisual(medication, reference);
  const officialSource = reference.sources.some(
    (source) => source.authority === "anvisa" || source.authority === "ministerio_saude"
  );
  const product = reference.regulatoryIdentity?.referenceType === "product";
  const ingredients = reference.activeIngredients?.length || (reference.activeIngredient ? 1 : 0);

  return {
    quality:
      (exact ? 1000 : 600) +
      (regulatory.verified ? 400 : 0) +
      (officialSource ? 100 : 0) +
      (product ? 40 : 0) +
      (ingredients ? 20 : 0) +
      (catalogPresentationFitSTB(medication,reference) === "match" ? 30 : 0) +
      (matchedName ? 5 : 0) + Math.round(searchScore * 10),
    matchKind: exact ? "exact" : "pharmaceutical_equivalence",
  };
}

/** Explicit selection is not permission to promote an incompatible product or erase evidence. */
export function selectedMedicationCatalogSnapshot(medication:Medicamento,selection:MedicationCatalogSearchResult,selectedId:string,now=new Date().toISOString()):MedicationCatalogSnapshot {
 const reference=selection.reference;
 if(!selectedId||reference.id!==selectedId||!catalogReferenceUsableSTB(medication,reference))throw Error('A referência selecionada não corresponde ao cadastro. Confira nome, concentração e apresentação.');
 const previous=medication.catalog_snapshot?.reference as MedicationReference|undefined;
 if(previous&&catalogReferenceUsableSTB(medication,previous)){
  if(catalogPreserveIngredientEvidenceSTB(previous,reference))throw Error('A referência selecionada perdeu a identificação dos princípios ativos. Preserve a informação já registrada.');
  if(resolveMedicationRegulatoryVisual(medication,previous).verified&&!resolveMedicationRegulatoryVisual(medication,reference).verified)throw Error('A referência selecionada não preserva a identificação regulatória confirmada. Confira antes de alterar.');
 }
 const ranked=referenceQuality(medication,reference,selection.matchedText,Number.isFinite(selection.score)?selection.score:0);
 return {schema:1,lookup_key:normalizeMedicationText(medication.nome),catalog_signature:null,resolved_at:now,quality:ranked.quality,match_kind:ranked.matchKind,selection:"user_confirmed",reference};
}

/** Same concrete identity only; additions must not erase or replace a previously recorded fact.
 * Source metadata may be enriched without using ranking as proof of a new identity. */
export function canRefreshSavedCatalogReference(previous:MedicationReference,next:MedicationReference):boolean{
 const a=previous.regulatoryIdentity,b=next.regulatoryIdentity;
 if(!a||!b||a.referenceType!==b.referenceType||previous.id!==next.id)return false;
 if(a.referenceType==='product'&&(b.referenceType!=='product'||a.productId!==b.productId||a.productId!==previous.id||b.productId!==next.id||Boolean(a.registrationNumber&&a.registrationNumber!==b.registrationNumber)||!b.registrationNumber))return false;
 if(normalizeMedicationText(previous.canonicalName)!==normalizeMedicationText(next.canonicalName))return false;
 const ingredients=(r:MedicationReference)=>new Set([...(r.activeIngredients||[]),r.activeIngredient||''].map(normalizeMedicationText).filter(Boolean));
 const fresh=ingredients(next);if([...ingredients(previous)].some(x=>!fresh.has(x)))return false;
 const key=(x:NonNullable<MedicationReference['presentations']>[number])=>JSON.stringify([x.label,x.value??null,x.unit??null,x.pharmaceuticalForm??null,x.packageDescription??null]);
 const rows=new Set((next.presentations||[]).map(key));
 if((previous.presentations||[]).some(x=>!rows.has(key(x))))return false;
 if(previous.registeredManufacturer&&previous.registeredManufacturer!==next.registeredManufacturer)return false;
 if(previous.ingredientEvidence?.some(old=>!next.ingredientEvidence?.some(fresh=>fresh.substanceId===old.substanceId&&fresh.name===old.name)))return false;
 // Do not silently overwrite conflicting regulatory facts or lose conditions.
 const ruleKey=(r:NonNullable<MedicationReference['regulatoryRules']>[number])=>JSON.stringify([r.regulatoryClass??null,r.prescriptionModelCode??null,r.prescriptionModel??null,r.vaultPrescriptionType??null,r.effectiveFrom??null,r.effectiveUntil??null,Boolean(r.hasMalformedExceptions),r.exceptions??[]]);
 const freshRules=new Set((next.regulatoryRules||[]).map(ruleKey));
 if((previous.regulatoryRules||[]).some(r=>!freshRules.has(ruleKey(r))))return false;
 return true;
}
