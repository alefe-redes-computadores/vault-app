/** Producer inside the existing HealthInsight engine; no independent ledger, persistence or schedule. */
import type {HealthInsight,HealthInsightContext} from "../health-insights";
import {proposeVitalNutritionEvidence} from "../vital/nutrition-f2/intelligence-evidence";
import {NUTRIENT_LABELS} from "../vital/nutrition-f2/consumer-projection";
import {UNITS} from "../vital/nutrition-f2/nutrition";
import {civil,requireScope} from "../vital/validation";
import type {VitalNutritionEvidence,VitalNutritionAttribute} from "./brain-provenance";
export function buildVitalNutritionInsights(context:HealthInsightContext):HealthInsight[]{
 if(!context.userId||!context.personId||!context.hoje||!context.vitalMeals?.length)return [];
 let scope;try{scope=requireScope({user_id:context.userId,person_id:context.personId});civil(context.hoje);}catch{return [];}
 const to=context.hoje,from=new Date(Date.parse(to+"T00:00:00Z")-6*86400000).toISOString().slice(0,10);
 const packet=proposeVitalNutritionEvidence(scope,from,to,context.vitalMeals);
 if(packet.summary.daysWithMeals===0)return [];
 if(packet.facts.length>2000)throw Error("Cobertura Vital excede limite seguro de referências. Não consolidar parcialmente.");
 const refs=packet.facts.map(x=>({kind:"vital_meal" as const,id:x.id,revision:x.revision,digest:x.digest})),window={from,to};
 const limitation="Somente itens registrados e não ambíguos; não representa ingestão total, deficiência, causalidade ou orientação clínica.";
 const evidence=(attribute:VitalNutritionAttribute,kind:VitalNutritionEvidence["kind"],label:string):VitalNutritionEvidence=>({version:2,producer:"vital-nutrition-observations",kind,attribute,label,limitation,refs,window});
 const provenance:VitalNutritionEvidence[]=[evidence("coverage","observacao_calculada",packet.summary.daysWithMeals+" de "+packet.summary.periodDays+" dias com refeições registradas")];
 const lines=[provenance[0].label,packet.summary.items+" itens registrados"];
 if(packet.summary.pendingReviewCount)lines.push(packet.summary.pendingReviewCount+" refeição(ões) com sobreposição para revisão; valores excluídos do subtotal.");
 for(const key of Object.keys(packet.summary.coverage) as Array<keyof typeof packet.summary.coverage>){
  const c=packet.summary.coverage[key],known=c.amount===null?"subtotal conhecido indisponível":c.amount+" "+UNITS[key]+" conhecidos",estimate=c.estimatedSubtotal===null?"": " + "+c.estimatedSubtotal+" "+UNITS[key]+" estimados (separados)";
  const label=NUTRIENT_LABELS[key]+": "+known+estimate+"; "+c.known+"/"+(c.total-c.notApplicable)+" itens aplicáveis conhecidos"+(c.complete?"":"; cobertura parcial");
  provenance.push(evidence(key,c.amount===null&&c.estimatedSubtotal===null?"evidencia_insuficiente":"observacao_calculada",label));lines.push(label);
 }
 return [{id:"vital-nutrition-recorded-coverage",kind:"observation",categoria:"historico",titulo:"Cobertura do diário alimentar",mensagem:"Observação dos itens alimentares registrados na janela de sete dias.",urgencia:"nenhuma",confianca:"baixa",amostra:packet.summary.items,periodoDias:packet.summary.periodDays,coberturaDias:{observados:packet.summary.daysWithMeals,total:packet.summary.periodDays},evidencias:lines,fontesInternas:["Vital · diário alimentar"],proveniencia:provenance,link:"/saude/vital/nutricao",gravidadeSeguranca:"informativa",limitacaoSeguranca:limitation}];
}
