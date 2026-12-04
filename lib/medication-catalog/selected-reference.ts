/** One catalog ranking/identity authority for background discovery and explicit editing. */
import type { Medicamento, MedicationCatalogSnapshot } from '@/lib/types';
import type { MedicationReference, MedicationReferenceSource, MedicationPresentation, MedicationCommercialProduct, MedicationRegulatoryReference } from '@/lib/medication-intelligence/types';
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
 // A score is not provenance. For known evidence retain the exact version or
 // a traceable, no-older revision of the same source, never another authority.
 const preservesSources=(old?:MedicationReferenceSource[],fresh?:MedicationReferenceSource[]) =>
  (old||[]).every(a=>(fresh||[]).some(b=>{
   if(a.authority!==b.authority||a.label!==b.label||a.url&&a.url!==b.url)return false;
   if(a.active===true&&b.active!==true)return false;
   if(a.verifiedAt&&(!b.verifiedAt||!Number.isFinite(Date.parse(b.verifiedAt))||Date.parse(b.verifiedAt)<Date.parse(a.verifiedAt)))return false;
   if(a.publishedAt&&(!b.publishedAt||!Number.isFinite(Date.parse(b.publishedAt))||Date.parse(b.publishedAt)<Date.parse(a.publishedAt)))return false;
   return a.id===b.id&&(!a.version||a.version===b.version) ||
    Boolean(a.url&&a.version&&b.version&&a.verifiedAt&&b.verifiedAt&&Date.parse(b.verifiedAt)>Date.parse(a.verifiedAt));
  }));
 const contains=(old?:readonly string[],fresh?:readonly string[]) => (old||[]).every(x=>(fresh||[]).includes(x));
 const preservesPresentation=(a:MedicationPresentation,b:MedicationPresentation) =>
  a.label===b.label&&(!a.productId||a.productId===b.productId)&&
  (a.value===undefined||a.value===b.value)&&(!a.unit||a.unit===b.unit)&&
  (!a.pharmaceuticalForm||a.pharmaceuticalForm===b.pharmaceuticalForm)&&
  (!a.packageDescription||a.packageDescription===b.packageDescription)&&preservesSources(a.sources,b.sources);
 const preservesPresentations=(old?:MedicationPresentation[],fresh?:MedicationPresentation[]) =>
  (old||[]).every(a=>(fresh||[]).some(b=>preservesPresentation(a,b)));
 if(!preservesSources(previous.sources,next.sources)||!preservesSources(previous.identitySources,next.identitySources))return false;
 if(!preservesPresentations(previous.presentations,next.presentations))return false;
 if(!contains(previous.aliases,next.aliases)||!contains(previous.pharmaceuticalForms,next.pharmaceuticalForms))return false;
 if(previous.registeredManufacturer&&previous.registeredManufacturer!==next.registeredManufacturer)return false;
 if(previous.ingredientEvidence?.some(a=>!next.ingredientEvidence?.some(b=>b.substanceId===a.substanceId&&b.name===a.name&&preservesSources(a.sources,b.sources)&&preservesSources(a.linkSources,b.linkSources))))return false;
 const preservesRule=(a:MedicationRegulatoryReference,b:MedicationRegulatoryReference)=>
  (!a.subjectId||a.subjectId===b.subjectId)&&(!a.subjectName||a.subjectName===b.subjectName)&&
  JSON.stringify([a.regulatoryClass??null,a.prescriptionModelCode??null,a.prescriptionModel??null,a.vaultPrescriptionType??null,a.effectiveFrom??null,a.effectiveUntil??null,Boolean(a.hasMalformedExceptions),a.exceptions??[]])===
  JSON.stringify([b.regulatoryClass??null,b.prescriptionModelCode??null,b.prescriptionModel??null,b.vaultPrescriptionType??null,b.effectiveFrom??null,b.effectiveUntil??null,Boolean(b.hasMalformedExceptions),b.exceptions??[]])&&preservesSources(a.sources,b.sources)&&
  (!a.verifiedAt||Boolean(b.verifiedAt&&Date.parse(b.verifiedAt)>=Date.parse(a.verifiedAt)));
 if((previous.regulatoryRules||[]).some(a=>!(next.regulatoryRules||[]).some(b=>preservesRule(a,b))))return false;
 const commercial=previous.commercialIdentity;
 if(commercial){
  const freshCommercial=next.commercialIdentity;
  if(!freshCommercial||freshCommercial.id!==commercial.id||freshCommercial.canonicalName!==commercial.canonicalName)return false;
  const all=[freshCommercial.currentProduct,...freshCommercial.historicalProducts].filter((p):p is MedicationCommercialProduct=>Boolean(p));
  const prior=[commercial.currentProduct,...commercial.historicalProducts].filter((p):p is MedicationCommercialProduct=>Boolean(p));
  if(prior.some(a=>!all.some(b=>a.id===b.id&&a.name===b.name&&(!a.registrationNumber||a.registrationNumber===b.registrationNumber)&&(!a.manufacturer||a.manufacturer===b.manufacturer)&&(!a.evidence||a.evidence===b.evidence)&&(a.confidence!=='high'||b.confidence==='high')&&preservesPresentations(a.presentations,b.presentations))))return false;
 }
 return true;
}
