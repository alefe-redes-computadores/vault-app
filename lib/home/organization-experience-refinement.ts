import type {BrainV5Alert} from "@/lib/health-intelligence/brain-v5";
import type {Medicamento} from "@/lib/types";
import type {HealthInsight} from "@/lib/health-insights";
/** Presentation-only bridge. Keep the persisted evidence and canonical IDs intact. */
export function homeLedgerInsight(alert:BrainV5Alert,title=alert.snapshot.titulo):HealthInsight {
 const s=alert.snapshot;
 return {id:alert.insight_id,kind:s.kind as HealthInsight["kind"],categoria:s.categoria as HealthInsight["categoria"],titulo:title,mensagem:s.mensagem,urgencia:s.urgencia as HealthInsight["urgencia"],confianca:s.confianca as HealthInsight["confianca"],amostra:s.amostra,periodoDias:s.periodo_dias,link:s.link,evidencias:s.evidencias,fontesInternas:s.fontes_internas,fontesExternas:s.fontes_externas,comparacao:s.comparacao,coberturaDias:s.cobertura_dias,acaoSegura:s.acao_segura,limitacaoSeguranca:s.limitacao_seguranca,gravidadeSeguranca:s.gravidade_seguranca as HealthInsight["gravidadeSeguranca"],entidadeTipo:s.entidade_tipo,entidadeId:s.entidade_id,entidadeIds:s.entidade_ids,relacoesContextuais:s.relacoes_contextuais,proveniencia:s.proveniencia};
}
export function homeBrainMedicationIds(s:Pick<BrainV5Alert["snapshot"],"entidade_tipo"|"entidade_id"|"entidade_ids"|"relacoes_contextuais">){
 return [...new Set([...(s.entidade_tipo==="medicamento"?[s.entidade_id,...(s.entidade_ids||[])]:[]),...(s.relacoes_contextuais||[]).filter(r=>r.tipo==="medicamento").map(r=>r.id)].filter((id):id is string=>typeof id==="string"&&!!id))];
}
export function homeBrainCategory(a:BrainV5Alert){
 if(a.family==="interaction")return "Interações e segurança";
 if(a.snapshot.categoria==="renovacao")return "Renovação";
 return a.snapshot.categoria.replace(/_/g," ");
}
/** Same canonical operational stock event, not merely the same medication or href.
 * The richer continuation card retains the severity and the legitimate actions. */
export function continuityOwnsStockEvent(item:{medicamentoId:string;careStage:string;stockDays:number|null;dosesRemaining:number|null;level:string},alert:{id:string;kind:string;level:string},knownEmpty=false){
 return !!item.medicamentoId&&alert.kind==="estoque"&&alert.id===`estoque-medicamento-${item.medicamentoId}`&&["stock_review","acquisition_needed","acquisition_planned","prescription_needed"].includes(item.careStage)&&(knownEmpty||(item.dosesRemaining!==null&&item.dosesRemaining<=0)||(item.stockDays!==null&&item.stockDays<=0))&&(!["urgente","vencido"].includes(alert.level)||item.level==="urgent");
}

/** Resolve one explicit identity only; no homonyms or ambiguous rows. */
export function scopedBrainMedication(medications:readonly Medicamento[],id:string|undefined,userId:string|undefined,personId:string|null|undefined){
 if(!id||!userId||!personId)return undefined;
 const matches=medications.filter(m=>m.id===id&&m.user_id===userId&&m.person_id===personId);
 return matches.length===1?matches[0]:undefined;
}
