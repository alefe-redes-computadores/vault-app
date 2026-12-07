/** Guardian XIV H03 — reviewed, bounded LMIP evidence. Not a medication
 * recommendation and not a patient's prescription. This entry is deliberately
 * limited to the exact product and documented presentations repaired by H03.
 * No classification by brand name, partial strength, or isolated substance.
 */
import type {MedicationReference,MedicationReferenceSource} from "@/lib/medication-intelligence/types";
import type {Medicamento} from "@/lib/types";
import {catalogExactPresentationSTB,catalogLookupNameSTB,declaredStrengthSTB} from "@/lib/health/medication-reference-fit-stb";
import {normalizeMedicationText} from "@/lib/medication-intelligence/normalize";

const evidence = {
 registration:"143810272",name:"cimegripe",manufacturer:"cimed industria s a",
 strength:"400mg+4mg+4mg",
 ingredients:["cloridrato de fenilefrina","maleato de clorfenamina","paracetamol"],
 labels:["400 mg + 4 mg + 4 mg — cápsula dura — 10 cápsulas","400 mg + 4 mg + 4 mg — cápsula dura — 20 cápsulas"],
 sourceUrl:"https://consultas.anvisa.gov.br/api/consulta/medicamento/1/25351828440202027/rotulo/P/35309456?Authorization=Guest",
 sourceVersion:"35309456",
 regulation:"Anvisa · IN 285/2024, Anexo I (IN 404/2025)",
 regulationUrl:"https://anvisalegis.datalegis.net/action/ActionDatalegis.php?acao=abrirTextoAto&codTipo=&cod_menu=1696&cod_modulo=134&desItem=&desItemFim=&numeroAto=00000285&orgao=DC%2FANVISA%2FMS&pesquisa=true&seqAto=000&tipo=INM&valorAno=2024",
 verifiedAt:"2026-12-07",
} as const;
const key=(s:string|undefined)=>normalizeMedicationText(s||"").replace(/[^a-z0-9]+/g," ").trim();
const official=(s:MedicationReferenceSource)=>s.authority==="anvisa"&&s.active===true;
const linked=(s:MedicationReferenceSource)=>official(s)&&s.url===evidence.sourceUrl&&s.version===evidence.sourceVersion;
const sameSet=(a:readonly string[],b:readonly string[])=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));

export function documentedSaleExemptionH03(m:Medicamento,r:MedicationReference|null|undefined,at=new Date()){
 if(!r||r.regulatoryRules?.length||!Number.isFinite(at.getTime())||at.getTime()<Date.parse(evidence.verifiedAt+"T00:00:00Z"))return null;
 const id=r.regulatoryIdentity;
 if(id?.referenceType!=="product"||id.productId!==r.id||id.registrationNumber!==evidence.registration||
   key(r.canonicalName)!==evidence.name||key(catalogLookupNameSTB(m))!==evidence.name||
   key(r.registeredManufacturer)!==evidence.manufacturer||
   !r.identitySources?.some(official))return null;
 // Exact association, not a rule on paracetamol alone. Every ingredient
 // needs an independently sourced substance and the reviewed product link.
 const ingredients=r.activeIngredients?.map(key)??[],links=r.ingredientEvidence??[];
 if(!sameSet(ingredients,evidence.ingredients)||!sameSet(links.map(x=>key(x.name)),evidence.ingredients)||
   !links.every(x=>x.sources?.some(official)&&x.linkSources?.some(linked)))return null;
 const presentations=r.presentations??[];
 if(!sameSet(presentations.map(p=>p.label),evidence.labels)||
   !presentations.every(p=>p.productId===r.id&&key(p.pharmaceuticalForm)==="capsula dura"&&p.sources?.some(linked)))return null;
 // A partial declared concentration is never promoted; other strengths,
 // forms, products and historical references remain on the existing path.
 if(declaredStrengthSTB(m.dosagem||"")!==evidence.strength||!catalogExactPresentationSTB(m,r))return null;
 const source:MedicationReferenceSource={id:"anvisa-lmip-in285-2024-in404-2025",label:evidence.regulation,authority:"anvisa",url:"https://www.gov.br/anvisa/pt-br/setorregulado/regularizacao/medicamentos/medicamentos-isentos-de-prescricao/lista-de-medicamentos-isentos-de-prescricao-lmip",version:"IN 285/2024 · IN 404/2025",verifiedAt:evidence.verifiedAt,active:true};
 return {label:"Isento de prescrição",sourceLabel:evidence.regulation,sourceUrl:evidence.regulationUrl,source,verifiedAt:evidence.verifiedAt,registration:evidence.registration} as const;
}
