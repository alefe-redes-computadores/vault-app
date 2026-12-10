import type { HealthInsightContext } from "@/lib/health-insights";
import { resolveMedicationKnowledgeM153P4 } from "@/lib/medication-intelligence/knowledge-resolver-m153p4";
import { documentaryCoverageXIX } from "@/lib/medication-intelligence/documentary-coverage-xix";
import { medicationReference360 } from "@/lib/medications/medication-experience-360";
import { catalogAuthorityForMedicationSTB } from "@/lib/health/medication-reference-fit-stb";
import { withReturnTarget } from "@/lib/navigation/return-context";

export type BrainDocumentaryCardXIX = Readonly<{id:string;name:string;kind:"review"|"documentary";title:string;description:string;action:string;href:string}>;
/** Read-only lens of the same scoped context and resolver. Not an alert producer, diagnosis, interaction detector or clinical writer. */
export function buildBrainDocumentaryCardsXIX(context:HealthInsightContext|null|undefined):BrainDocumentaryCardXIX[]{
  if(!context?.userId||!context.personId)return [];
  const scoped=context.medicamentos.filter(m=>m.id&&m.user_id===context.userId&&m.person_id===context.personId&&m.status!=="descontinuado");
  const multiplicity=new Map<string,number>();
  for(const m of scoped)if(m.id)multiplicity.set(m.id,(multiplicity.get(m.id)||0)+1);
  const cards:BrainDocumentaryCardXIX[]=[];
  for(const med of scoped){
    if(!med.id||multiplicity.get(med.id)!==1)continue;
    const reference=medicationReference360(med);
    if(!reference)continue;
    const fit=catalogAuthorityForMedicationSTB(med,reference);
    const result=resolveMedicationKnowledgeM153P4(med,med.data_receita||undefined);
    const dimensions=documentaryCoverageXIX(result,result.catalogMatched?reference:null);
    const count=dimensions.filter(d=>d.state==="documented").length;
    const href=withReturnTarget("/saude/medicamentos/detalhes?id="+encodeURIComponent(med.id)+"#medicamento-contexto-avancado","/inteligencia#insight-evidencias");
    if(fit.state==="possible_divergence"){
      cards.push({id:med.id,name:med.nome,kind:"review",title:"Possível divergência cadastral",description:"A referência selecionada requer conferência. Nenhuma alteração automática foi realizada.",action:"Consultar referência",href});
    }else if(count>0){
      const composition=dimensions.some(d=>d.id==="ingredient"&&d.state==="documented");
      cards.push({id:med.id,name:med.nome,kind:"documentary",title:"Informação documental disponível",description:count+" "+(count===1?"dimensão com evidência":"dimensões com evidência")+" na referência. Não confirma aplicabilidade clínica.",action:composition?"Consultar composição":"Consultar referência",href});
    }
  }
  return cards.sort((a,b)=>Number(b.kind==="review")-Number(a.kind==="review")||a.name.localeCompare(b.name,"pt-BR")||a.id.localeCompare(b.id));
}
