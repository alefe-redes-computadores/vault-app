import type { MedicationReference, MedicationReferenceSource } from "@/lib/medication-intelligence/types";
import { officialSource, type MedicationKnowledgeResolution, type MedicationKnowledgeFact } from "@/lib/medication-intelligence/knowledge-resolver-m153p4";

/** Presentation-only audit of the existing resolver's evidence.
 * No new classification, applicability rule, catalogue query or clinical fact. */
type State = "documented" | "historical" | "unknown" | "not_assessed";
type Dimension = Readonly<{id:string;label:string;state:State;detail:string}>;
const sources = (value:unknown):MedicationReferenceSource[] => Array.isArray(value)
  ? value.filter((row):row is MedicationReferenceSource=>!!row&&typeof row==="object"&&typeof row.id==="string") : [];
export function documentarySourceIdentityXIX(s:MedicationReferenceSource) {
  return JSON.stringify([s.id,s.authority,s.version,s.url,s.active,s.verifiedAt,s.publishedAt]);
}
/** Only the existing canonical official-source policy permits navigation. */
export function documentarySourceLinkXIX(s:MedicationReferenceSource):string|null {
  return officialSource(s)&&typeof s.url==='string'?s.url:null;
}
function hasVersion(s:MedicationReferenceSource):boolean {
  return typeof s.version==="string"&&!!s.version.trim()&&typeof s.verifiedAt==="string"&&Number.isFinite(Date.parse(s.verifiedAt));
}
function evidenceState(facts:readonly MedicationKnowledgeFact[], rows:readonly MedicationReferenceSource[]):State {
  // The existing resolver establishes official provenance. Match that source
  // to the exact evidence row; never promote an aggregate legacy source.
  const accepted=new Set(facts.filter(f=>f.authority==="official_exact"||f.authority==="official_inferred")
    .flatMap(f=>sources(f.sources??(f.source?[f.source]:[]))).filter(officialSource).map(documentarySourceIdentityXIX));
  const matching=rows.filter(s=>accepted.has(documentarySourceIdentityXIX(s))&&hasVersion(s));
  return matching.some(s=>s.active===true)?"documented":matching.some(s=>s.active===false)?"historical":"unknown";
}
function both(a:State,b:State):State {
  if(a==="unknown"||b==="unknown")return "unknown";
  return a==="historical"||b==="historical"?"historical":"documented";
}
function any(states:readonly State[]):State {
  return states.includes("documented")?"documented":states.includes("historical")?"historical":"unknown";
}
export function documentaryCoverageXIX(resolution:MedicationKnowledgeResolution,reference:MedicationReference|null):Dimension[] {
  const facts=resolution.catalogMatched?resolution.facts:[];
  const identity=reference?.regulatoryIdentity;
  const product=identity?.referenceType==="product"&&!!identity.productId&&identity.productId===reference?.id;
  const substance=identity?.referenceType==="substance"&&!!reference?.id;
  const linked=product||substance;
  const refId=reference?.id;
  const own=(kind:MedicationKnowledgeFact["kind"])=>facts.filter(f=>f.kind===kind&&f.scope!=="personal"&&f.subjectId===refId);
  const identityState=linked?evidenceState(own("identity"),sources(reference?.identitySources)):"unknown";
  const ingredientStates=(Array.isArray(reference?.ingredientEvidence)?reference.ingredientEvidence:[]).flatMap(link=>{
    if(!linked||!link||!link.substanceId||!link.name)return [];
    const proof=facts.filter(f=>f.kind==="active_ingredient"&&f.subjectId===link.substanceId&&f.value===link.name);
    const material=evidenceState(proof,sources(link.sources));
    const relationship=product?evidenceState(proof,sources(link.linkSources)):material;
    return [both(material,relationship)];
  });
  const presentationStates=(Array.isArray(reference?.presentations)?reference.presentations:[]).flatMap(row=>{
    if(!product||!row||row.productId!==refId||!row.label)return [];
    return [evidenceState(own("presentation"),sources(row.sources))];
  });
  const regulatoryStates=(Array.isArray(reference?.regulatoryRules)?reference.regulatoryRules:[]).flatMap(rule=>{
    if(!linked||!rule)return [];
    // Only mark a rule's documentary provenance; this does not establish
    // applicability, present validity or an individual prescription.
    const description=[rule.regulatoryClass,rule.prescriptionModel].filter(Boolean).join(" · ");
    if(!description)return [];
    const proof=facts.filter(f=>f.kind==="regulatory_class"&&f.subjectId===(rule.subjectId??refId)&&f.value===description);
    if(rule.subjectId&&!(substance&&rule.subjectId===refId)&&!(Array.isArray(reference?.ingredientEvidence)&&reference.ingredientEvidence.some(link=>link?.substanceId===rule.subjectId)))return [];
    return [evidenceState(proof,sources(rule.sources))];
  });
  const strengthState=product?any((Array.isArray(reference?.presentations)?reference.presentations:[]).filter(row=>row?.productId===refId).map(row=>evidenceState(own("concentration"),sources(row.sources)))):"unknown";
  const make=(id:string,label:string,state:State,detail:string):Dimension=>({id,label,state,detail});
  return [
    make("identity","Identidade da referência",identityState,"Identidade documental do catálogo, não da embalagem pessoal."),
    make("registration","Registro regulatório da referência",product&&identity.registrationNumber?identityState:"unknown","Ausência de registro nesta referência não invalida outras dimensões documentadas."),
    make("ingredient","Princípios ativos / composição",any(ingredientStates),"Ao menos um vínculo com proveniência própria; não certifica completude."),
    make("manufacturer","Fabricante no registro",product&&reference?.registeredManufacturer?both(identityState,evidenceState(own("manufacturer"),sources(reference.identitySources))):"unknown","Fabricante da referência, não confirmação da embalagem pessoal."),
    make("presentations","Apresentações oficiais",any(presentationStates),"Ao menos uma linha pertencente ao mesmo identificador e com fonte própria."),
    make("strength","Concentrações na referência",strengthState,"Informação comercial documentada; não representa quantidade individual prescrita."),
    make("regulatory","Referências regulatórias",any(regulatoryStates),"Existência de regra documentada; vigência e aplicabilidade individual são distintas."),
    make("personal-presentation","Apresentação específica cadastrada","not_assessed","A correspondência textual não estabelece a identidade exata da apresentação."),
    make("personal-prescription","Receita pessoal vinculada","not_assessed","A existência e validade do documento exigem conferência própria; esta projeção não as avalia."),
  ];
}
