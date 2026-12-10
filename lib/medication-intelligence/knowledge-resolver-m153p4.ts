import {catalogExactPresentationSTB,catalogDescriptiveAuthoritySTB,catalogDocumentaryPresentationPartsSTB} from '@/lib/health/medication-reference-fit-stb';
import {documentedSaleExemptionH03} from "@/lib/medication-catalog/sale-exemption-h03";
import type { MedicationCatalogSnapshot, Medicamento, TipoReceita } from "@/lib/types";
import type { MedicationReference, MedicationReferenceSource, MedicationRegulatoryReference } from "@/lib/medication-intelligence/types";

export type KnowledgeAuthority = "declared" | "official_exact" | "official_inferred" | "conflict" | "unknown";
export type KnowledgeFactKind = "prescription_type" | "presentation" | "pharmaceutical_form" | "active_ingredient" | "identity" | "concentration" | "manufacturer" | "regulatory_class";
type Scope="personal"|"product"|"substance"|"reference";
export interface MedicationKnowledgeFact {
 kind:KnowledgeFactKind;label:string;value:string;authority:KnowledgeAuthority;confidence:"high"|"medium"|"unavailable";
 source?:MedicationReferenceSource;sources?:MedicationReferenceSource[];catalogVersion?:string;verifiedAt?:string;
 limitation?:string;declaredValue?:string;officialValue?:string;
 scope?:Scope;subjectId?:string;
 actuality?:"historical"|"versioned"|"unverified";
 applicability?:"documented_scope"|"conditional"|"not_established"|"declared";
}
export interface MedicationKnowledgeResolution {
 facts:MedicationKnowledgeFact[];conflicts:MedicationKnowledgeFact[];catalogMatched:boolean;
 catalogMatchKind?:MedicationCatalogSnapshot["match_kind"];coverage:"verified"|"partial"|"declared_only"|"unavailable";
 /** Missing descriptive knowledge is not a clinical alert. */
 unavailable?:string[];
}
const prescriptionLabels:Record<TipoReceita,string>={comum:"Receita comum",branca:"Receita de controle especial",azul:"Notificação B · azul",amarela:"Notificação A · amarela"};
function asReference(snapshot?:MedicationCatalogSnapshot|null):MedicationReference|null{
 if(!snapshot?.reference||typeof snapshot.reference!=="object")return null;
 const candidate=snapshot.reference as Partial<MedicationReference>;
 return typeof candidate.canonicalName==="string"&&Array.isArray(candidate.sources)?candidate as MedicationReference:null;
}
// A product name match is not proof of complete composition or of regulatory applicability.
export const officialSource=(s:MedicationReferenceSource|undefined):boolean=>{if(!s||s.authority!=="anvisa"||typeof s.version!=="string"||!s.version.trim()||typeof s.url!=="string"||!s.url)return false;try{const u=new URL(s.url);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(u.hostname==="anvisa.gov.br"||u.hostname.endsWith(".anvisa.gov.br")||u.hostname==="www.gov.br"&&u.pathname.startsWith("/anvisa/"));}catch{return false}};
const dayValid=(s:string):boolean=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T12:00:00Z"))&&new Date(s+"T12:00:00Z").toISOString().slice(0,10)===s;
function activeRule(reference:MedicationReference,day:string){
 if(!dayValid(day)||!Array.isArray(reference.regulatoryRules))return null;
 const rules=reference.regulatoryRules;
 if(rules.some(r=>!r||r.effectiveFrom&&!dayValid(r.effectiveFrom)||r.effectiveUntil&&!dayValid(r.effectiveUntil)||r.effectiveFrom&&r.effectiveUntil&&r.effectiveFrom>r.effectiveUntil))return null;
 const candidates=rules.filter(r=>!(r.effectiveFrom&&r.effectiveFrom>day)&&!(r.effectiveUntil&&r.effectiveUntil<day));
 if(!candidates.length||candidates.some(r=>!r.vaultPrescriptionType||!Object.hasOwn(prescriptionLabels,r.vaultPrescriptionType)||r.hasMalformedExceptions||r.exceptions?.length||!Array.isArray(r.sources)||!r.sources.some(s=>officialSource(s)&&s.active!==false)))return null;
 const models=new Set(candidates.map(r=>JSON.stringify([r.vaultPrescriptionType,r.prescriptionModelCode??null,r.prescriptionModel??null])));
 return models.size===1?candidates[0]:null;
}
function provenance(sources:MedicationReferenceSource[]|undefined,snapshot?:MedicationCatalogSnapshot|null):Pick<MedicationKnowledgeFact,"source"|"sources"|"catalogVersion"|"verifiedAt"|"actuality">{
 const valid=(Array.isArray(sources)?sources:[]).filter(s=>s&&typeof s.label==="string");
 const source=valid.find(officialSource)??valid[0];
 return {source,sources:valid,catalogVersion:source?.version,verifiedAt:source?.verifiedAt,
  actuality:valid.some(s=>s.active===false)?"historical":valid.some(officialSource)?"versioned":"unverified"};
}
const formatLabels: Record<string,string> = {
 capsula: "Cápsula", comprimido: "Comprimido", partido: "Comprimido partido (formato visual)",
 oblongo: "Comprimido oblongo", oblongo_sulcado: "Comprimido oblongo sulcado",
 gota: "Gotas", injecao: "Injetável", adesivo: "Adesivo",
};
/** Formato é preferência visual declarada; não confirma apresentação comercial. */
function displayDeclaredFormat(format: string): string {
 return formatLabels[format] || format.replace(/_/g," " ).trim();
}
const strings=(rows:unknown):string[]=>Array.isArray(rows)?[...new Set(rows.filter((s):s is string=>typeof s==="string"&&!!s.trim()).map(s=>s.trim()))]:[];
const joinLimit=(a?:string,b?:string)=>[a,b].filter(Boolean).join(" ")||undefined;
function documentaryRuleLimitation(rule:MedicationRegulatoryReference,day:string):string {
 if(rule.hasMalformedExceptions)return "Há exceções não interpretadas. Aplicabilidade não estabelecida.";
 if(rule.exceptions?.length)return "Regra com exceções condicionais; não confirma a aplicabilidade ao cadastro.";
 if(!dayValid(day)||rule.effectiveFrom&&!dayValid(rule.effectiveFrom)||rule.effectiveUntil&&!dayValid(rule.effectiveUntil)||rule.effectiveFrom&&rule.effectiveUntil&&rule.effectiveFrom>rule.effectiveUntil)return "Vigência não estabelecida.";
 if(rule.effectiveFrom&&rule.effectiveFrom>day||rule.effectiveUntil&&rule.effectiveUntil<day)return "Regra fora do período consultado.";
 if(rule.sources?.some(s=>s.active===false))return "Versão histórica da fonte; não comprova vigência atual.";
 return "Classe documentada no escopo da regra; não comprova validade da receita pessoal.";
}
/** M153 P4: resolve fatos independentes. O declarado continua sendo autoridade operacional.
 * Não promove apresentação, vínculo incompleto, regra condicional ou receita individual. */
export function resolveMedicationKnowledgeM153P4(medication:Pick<Medicamento,"tipo_receita"|"dosagem"|"formato"|"catalog_snapshot">&Partial<Pick<Medicamento,"nome"|"forma_farmaceutica"|"contexto_clinico_m1"|"id"|"user_id"|"person_id">>,at=new Date().toISOString().slice(0,10)):MedicationKnowledgeResolution{
 const snapshot=medication.catalog_snapshot,reference=asReference(snapshot),facts:MedicationKnowledgeFact[]=[],conflicts:MedicationKnowledgeFact[]=[],unavailable:string[]=[];
 const declaration=()=>{
  if(medication.tipo_receita)facts.push({kind:"prescription_type",label:"Receita informada",value:prescriptionLabels[medication.tipo_receita],authority:"declared",confidence:"high",declaredValue:medication.tipo_receita,scope:"personal",applicability:"declared",limitation:"Informação declarada no cadastro; ainda sem referência oficial vinculada."});
  if(medication.formato)facts.push({kind:"pharmaceutical_form",label:"Formato informado",value:displayDeclaredFormat(medication.formato),authority:"declared",confidence:"high",scope:"personal",applicability:"declared"});
 };
 // Even a historical reference needs a compatible identity before it can describe the current record.
 const named=reference&&typeof medication.nome==="string"?catalogDescriptiveAuthoritySTB(medication as Medicamento,reference):null;
 if(!reference||!named||!["confirmed","compatible"].includes(named.state)||reference.regulatoryIdentity?.referenceType==="product"&&(!reference.regulatoryIdentity.productId||reference.regulatoryIdentity.productId!==reference.id)){
  declaration();
  return{facts,conflicts,catalogMatched:false,coverage:facts.length?"declared_only":"unavailable",unavailable:["Identidade e composição catalogadas","Apresentações e classificação regulatória","Bula e conservação"]};
 }
 const scope:Scope=reference.regulatoryIdentity?.referenceType??"reference";
 const productId=reference.regulatoryIdentity?.referenceType==="product"?reference.regulatoryIdentity.productId:undefined;
 const legacyIdentity=reference.identitySources===undefined;
 const add=(kind:KnowledgeFactKind,label:string,value:string,sources:MedicationReferenceSource[]|undefined,limitation?:string,opts:Partial<MedicationKnowledgeFact>={})=>{
  if(!value.trim())return;
  const meta=provenance(sources,snapshot),official=Boolean(meta.sources?.some(officialSource));
  facts.push({kind,label,value,authority:official?"official_inferred":"unknown",confidence:official?"medium":"unavailable",scope,subjectId:productId??reference.id,applicability:"documented_scope",...meta,limitation:joinLimit(limitation,meta.actuality==="historical"?"Fonte histórica; atualidade não confirmada.":undefined),...opts});
 };
 const presentationConfirmed=typeof medication.nome==="string"&&catalogExactPresentationSTB(medication as Medicamento,reference);
 const selectedRule=presentationConfirmed&&snapshot?.match_kind==="exact"&&reference.regulatoryIdentity?.referenceType==="product"?activeRule(reference,at):null;
 const officialPrescription=selectedRule?.vaultPrescriptionType;
 const regulatoryMeta=selectedRule?provenance(selectedRule.sources,snapshot):{};
 if(medication.tipo_receita&&officialPrescription&&medication.tipo_receita!==officialPrescription){
  const conflict:MedicationKnowledgeFact={kind:"prescription_type",label:"Receita — conferir",value:prescriptionLabels[medication.tipo_receita],authority:"conflict",confidence:"medium",scope:"personal",declaredValue:medication.tipo_receita,officialValue:officialPrescription,limitation:"O cadastro foi preservado. A referência oficial encontrada é diferente e não foi aplicada automaticamente.",...regulatoryMeta};
  facts.push(conflict);conflicts.push(conflict);
 }else if(medication.tipo_receita)facts.push({kind:"prescription_type",label:"Receita informada",value:prescriptionLabels[medication.tipo_receita],authority:"declared",confidence:"high",scope:"personal",declaredValue:medication.tipo_receita,applicability:"declared",limitation:"Tipo pessoal informado; não comprova validade documental."});
 else if(officialPrescription)facts.push({kind:"prescription_type",label:"Receita na referência",value:prescriptionLabels[officialPrescription],authority:"official_inferred",confidence:"medium",officialValue:officialPrescription,scope:"reference",...regulatoryMeta,limitation:"Regra documental; não substitui a conferência da apresentação e da prescrição."});
 const identityLabel=scope==="product"?"Identidade comercial da referência":scope==="substance"?"Identidade da substância":"Identidade da referência";
 add("identity",identityLabel,[reference.canonicalName,reference.regulatoryIdentity?.referenceType==="product"?reference.regulatoryIdentity.registrationNumber:undefined].filter(Boolean).join(" · "),reference.identitySources??reference.sources,legacyIdentity?"Proveniência agregada do snapshot histórico.":undefined);
 const ingredients=strings(reference.activeIngredients?.length?reference.activeIngredients:[reference.activeIngredient]);
 const evidence=Array.isArray(reference.ingredientEvidence)?reference.ingredientEvidence:[];
 if(ingredients.length){
  if(reference.ingredientEvidence===undefined){
   add("active_ingredient","Princípios ativos vinculados",ingredients.join(" + "),reference.sources,
    "Vínculos registrados; a completude da composição não foi certificada. Proveniência específica por vínculo ainda indisponível.");
  }else for(const name of ingredients){
   const item=evidence.find(e=>e?.name===name);
   const documented=Boolean(item?.sources?.some(officialSource)&&(scope==="substance"||item?.linkSources?.some(officialSource)));
   add("active_ingredient","Princípio ativo vinculado",name,documented&&item?[...item.sources,...item.linkSources]:[],
    joinLimit("Vínculo registrado; completude da composição não certificada.",documented?undefined:"Proveniência específica por vínculo indisponível."),{subjectId:item?.substanceId??productId??reference.id});
  }
 }else unavailable.push("Composição — sem substância vinculada no catálogo");
 if(medication.formato)facts.push({kind:"pharmaceutical_form",label:"Formato informado",value:displayDeclaredFormat(medication.formato),authority:"declared",confidence:"high",scope:"personal",applicability:"declared"});
 const presentations=(Array.isArray(reference.presentations)?reference.presentations:[]).filter(p=>p&&typeof p.label==="string"&&p.label.trim()&&(!productId||!p.productId||p.productId===productId));
 const pLimit=scope==="substance"?"Apresentações de produtos relacionados, não da embalagem pessoal.":!presentationConfirmed?"Apresentações da referência; embalagem pessoal não confirmada.":undefined;
 // Group by identical documentary sources. A source for one row never certifies the others.
 const groups=new Map<string,typeof presentations>();
 for(const row of presentations){
  const key=row.sources===undefined?"legacy":JSON.stringify((Array.isArray(row.sources)?row.sources:[]).filter(source=>source&&typeof source.id==="string").map(source=>[source.id,source.authority,source.version,source.url,source.active,source.verifiedAt,source.publishedAt]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
  const group=groups.get(key)||[];group.push(row);groups.set(key,group);
 }
 let strengthCount=0,formCount=0;
 for(const [key,rows] of groups){
  const sources=key==="legacy"?reference.sources:rows[0].sources;
  const limit=joinLimit(pLimit,key==="legacy"?"Proveniência agregada do snapshot histórico.":undefined);
  const strengths=strings(rows.map(p=>typeof p.value==="number"&&Number.isFinite(p.value)&&typeof p.unit==="string"&&p.unit.trim()?String(p.value)+" "+p.unit:undefined));
  const forms=strings(rows.map(p=>p.pharmaceuticalForm)),labels=strings(rows.map(p=>p.label));
  if(strengths.length){strengthCount+=strengths.length;add("concentration","Concentrações documentadas",strengths.join(" · "),sources,limit);}
  if(forms.length){formCount+=forms.length;add("pharmaceutical_form","Formas no catálogo",forms.join(" · "),sources,limit);}
  // Recover documentary data already in the original materialized label. This is
  // not a structured concentration, a new relation, or a personal package match.
  const lexicalSources=key==="legacy"?(sources||[]).filter(s=>s.url==="https://dados.anvisa.gov.br/dados/TA_PRECOS_MEDICAMENTOS.csv"):sources;
  if(lexicalSources?.some(officialSource)){
   const literalStrengths=strings(rows.filter(p=>p.value===undefined||!p.unit).map(p=>catalogDocumentaryPresentationPartsSTB(p.label).strength));
   const literalForms=strings(rows.filter(p=>!p.pharmaceuticalForm).map(p=>catalogDocumentaryPresentationPartsSTB(p.label).form));
   const documentaryLimit=joinLimit(limit,"Extraído da descrição original já vinculada; não associa concentrações a substâncias nem determina dose ou apresentação pessoal.");
   if(literalStrengths.length){strengthCount+=literalStrengths.length;add("concentration","Concentrações na descrição catalogada",literalStrengths.join(" · "),lexicalSources,documentaryLimit);}
   if(literalForms.length){formCount+=literalForms.length;add("pharmaceutical_form","Formas na descrição catalogada",literalForms.join(" · "),lexicalSources,documentaryLimit);}
  }
  if(labels.length)add("presentation","Apresentações vinculadas",labels.slice(0,4).join(" · "),sources,joinLimit(limit,labels.length>4?"Mais "+(labels.length-4)+" apresentações na fonte.":undefined));
 }
 if(!strengthCount)unavailable.push("Concentração da referência");
 if(!formCount)unavailable.push("Forma farmacêutica no catálogo");
 if(!presentations.length)unavailable.push("Apresentações — nenhuma vinculada");
 const concrete=reference.commercialIdentity?.currentProduct;
 const manufacturer=productId?(reference.registeredManufacturer??(concrete?.id===productId?concrete.manufacturer:undefined)):undefined;
 if(manufacturer)add("manufacturer","Fabricante no registro",manufacturer,reference.identitySources??reference.sources,"Não comprova detentor atual, fabricante da embalagem pessoal ou aquisição.");
 else unavailable.push("Fabricante/detentor no registro");
 const rules=(Array.isArray(reference.regulatoryRules)?reference.regulatoryRules:[]).filter(r=>r&&(r.regulatoryClass||r.prescriptionModel));
 for(const rule of rules){
  const condition=Boolean(rule.hasMalformedExceptions||rule.exceptions?.length);
  const subject=rule.subjectName;
  const documented=[rule.regulatoryClass,rule.prescriptionModel].filter(Boolean).join(" · ");
  add("regulatory_class",subject?"Classe documentada · "+subject:"Classe documentada na referência",documented,rule.sources,documentaryRuleLimitation(rule,at),{
   scope:rule.subjectId?"substance":scope==="substance"?"substance":"reference",subjectId:rule.subjectId??reference.id,applicability:condition?"conditional":selectedRule===rule?"documented_scope":"not_established"
  });
 }
 const exemption=dayValid(at)&&typeof medication.nome==="string"?documentedSaleExemptionH03(medication as Medicamento,reference,new Date(at+"T12:00:00Z")):null;
 if(exemption)add("regulatory_class","Classificação de venda documentada",exemption.label,[exemption.source],"Isenção referente à apresentação documentada; não altera a receita pessoal nem a orientação clínica.",{scope:"product",subjectId:reference.id,authority:"official_exact",confidence:"high"});
 if(!rules.length&&!exemption)unavailable.push("Classificação regulatória — sem regra vinculada");
 // These attributes are not present in the currently authorized reference schema.
 unavailable.push("Classe terapêutica","Bula e conservação");
 return{facts,conflicts,catalogMatched:true,catalogMatchKind:snapshot?.match_kind,coverage:"partial",unavailable};
}
export function knowledgeAuthorityLabel(authority:KnowledgeAuthority){return({declared:"Declarado",official_exact:"Fonte oficial · correspondência exata",official_inferred:"Conhecimento documental",conflict:"Divergência para conferência",unknown:"Proveniência não confirmada"}as const)[authority]}

/** Read-only documentary projection for the existing Brain and medical report.
 * Never replaces personal dosage, prescription, validity or clinical applicability. */
export function medicationDocumentarySummaryM153P4(medication:Medicamento):string {
 const resolution=resolveMedicationKnowledgeM153P4(medication,medication.data_receita||undefined);
 if(!resolution.catalogMatched)return "";
 const facts=resolution.facts.filter(f=>f.scope!=="personal"&&f.kind!=="prescription_type"&&(f.authority==="official_exact"||f.authority==="official_inferred")&&f.source&&f.value);
 if(!facts.length)return "";
 const descriptions=[...new Set(facts.map(f=>[f.label+": "+f.value,"escopo: "+(f.scope==="product"?"produto":f.scope==="substance"?"substância":"referência"),f.source?.label,f.catalogVersion,f.actuality==="historical"?"fonte histórica":null,f.limitation].filter(Boolean).join(" · ")))];
 return "Conhecimento documental da referência (não confirma dose, apresentação pessoal ou validade da receita): "+descriptions.join("; ");
}
