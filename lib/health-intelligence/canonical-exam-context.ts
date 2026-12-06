import type {HealthInsight,HealthInsightContext} from "../health-insights";
import type {ExamWorkspaceM2} from "../clinical-exams-m2/domain";
import {displayCivilM2,projectExamPreparationM2} from "../clinical-exams-m2/domain";
import type {ConsultationExamOrderLinkM1} from "../clinical-exams-m1/types";

export type CanonicalExamContext={rows:ExamWorkspaceM2[];consultationLinks:ConsultationExamOrderLinkM1[]};
const WEEK=7*86400000;
const owned=(row:{user_id:string;person_id:string;deleted_at?:string|null},userId:string,personId:string)=>row.user_id===userId&&row.person_id===personId&&!row.deleted_at;
function unique<T extends {id:string}>(rows:readonly T[]):T[]{const map=new Map<string,T|null>();for(const row of rows)map.set(row.id,map.has(row.id)?null:row);return [...map.values()].filter((row):row is T=>row!==null);}
export function scopedCanonicalExamRows(context:HealthInsightContext):ExamWorkspaceM2[]{
 const userId=context.userId,personId=context.personId;if(!userId||!personId)return [];
 const rows=context.canonicalExams?.rows??[];
 const validOrders=new Set(unique(rows.filter(x=>owned(x.order,userId,personId)).map(x=>x.order)).map(x=>x.id));
 return rows.filter(row=>validOrders.has(row.order.id)&&owned(row.order,userId,personId)).map(row=>{
  const items=unique(row.items.filter(item=>owned(item,userId,personId)&&item.order_id===row.order.id));
  const ids=new Set(items.map(item=>item.id));
  const sessions=unique(row.sessions.map(x=>({...x,id:x.session.id})).filter(x=>owned(x.session,userId,personId)&&x.session.order_id===row.order.id))
    .map(({session,links})=>({session,links:unique(links.filter(x=>owned(x,userId,personId)&&x.order_id===row.order.id&&x.session_id===session.id&&ids.has(x.exam_order_item_id)))}));
  return {...row,items,sessions};
 });
}
export const canonicalExamRoute=(orderId:string,sessionId?:string)=>"/saude/exames/pedidos?id="+encodeURIComponent(orderId)+(sessionId?"&sessao="+encodeURIComponent(sessionId):"");
export function canonicalExamBoundaries(context:HealthInsightContext,now:number):number[]{
 const times:number[]=[];
 for(const row of scopedCanonicalExamRows(context))for(const {session,links} of row.sessions){
  if(session.status==="scheduled"&&links.some(x=>x.status==="scheduled")){
   const at=Date.parse(session.scheduled_at);
   const prep=projectExamPreparationM2(session,now);
   times.push(at-WEEK,at-86400000,at, ...(prep.startsAt!==null&&prep.state==="planned"?[prep.startsAt]:[]));
  }
  if(["scheduled","completed"].includes(session.status)&&links.some(x=>x.status==="collected"&&row.items.some(i=>i.id===x.exam_order_item_id&&["collected","result_pending"].includes(i.status)))){
   const at=Date.parse(session.expected_result_at??"");times.push(at-WEEK,at);
  }
 }
 return times.filter(at=>Number.isFinite(at)&&at>now);
}
/** A read-only projection into the existing Brain. Agenda notifications remain
 * owned by the M2 scheduler, not this producer. Never infer a clinical outcome. */
export function buildCanonicalExamInsights(context:HealthInsightContext,asOf:Date):HealthInsight[]{
 const now=asOf.getTime();if(!Number.isFinite(now))return [];
 const out:HealthInsight[]=[];
 for(const row of scopedCanonicalExamRows(context))for(const {session,links} of row.sessions){
  if(!["scheduled","completed"].includes(session.status))continue;
  const at=Date.parse(session.scheduled_at);if(!Number.isFinite(at))continue;
  const pending=row.items.filter(i=>i.status==="scheduled"&&links.some(l=>l.exam_order_item_id===i.id&&l.status==="scheduled"));
  const results=row.items.filter(i=>["collected","result_pending"].includes(i.status)&&links.some(l=>l.exam_order_item_id===i.id&&l.status==="collected"));
  const date=displayCivilM2(session.scheduled_at,session.timezone_name);
  const add=(kind:"session"|"result",items:typeof row.items,mensagem:string,due:boolean,evidencias:string[])=>{
   if(!items.length)return;
   const refs:NonNullable<HealthInsight["proveniencia"]>[number]={
    version:1,producer:"registered-agenda",kind:"observacao_calculada",label:"Sessão e itens de exames registrados",
    limitation:"Data prevista e status cadastrado não comprovam comparecimento, preparo, coleta ou resultado.",
    refs:[{kind:"exam_order",id:row.order.id},{kind:"exam_session",id:session.id},...items.map(i=>({kind:"exam_order_item" as const,id:i.id}))],
   };
   out.push({id:"canonical-exam-"+kind+"-"+session.id,kind:"observation",categoria:"agenda",
    titulo:kind==="session"?row.order.title+" · sessão de exames":"Resultados pendentes · "+row.order.title,
    mensagem,urgencia:due?"media":"baixa",confianca:"alta",amostra:items.length,
    entidadeTipo:"exam_session",entidadeId:session.id,link:canonicalExamRoute(row.order.id,session.id),
    evidencias,fontesInternas:["Pedido e sessão de exames"],proveniencia:[refs],
    acaoSegura:"Consulte os registros e atualize a situação conforme o que realmente aconteceu.",
    gravidadeSeguranca:"informativa",
    limitacaoSeguranca:"Observação operacional; não confirma preparo, realização ou resultado clínico."});
  };
  if(session.status==="scheduled"&&pending.length&&at<=now+WEEK){
   const prep=projectExamPreparationM2(session,now);
   const overdue=at<=now;
   const text=overdue?"O horário previsto passou; ainda existem itens agendados sem confirmação de realização.":"Sessão agendada para "+date+".";
   const details=["Sessão: "+date,pending.length+" "+(pending.length===1?"item agendado":"itens agendados")];
   if(prep.documented&&prep.startsAt!==null&&prep.state!=="cancelled"){
    details.push("Início previsto do preparo: "+displayCivilM2(new Date(prep.startsAt).toISOString(),session.timezone_name));
    details.push(prep.state==="reported"?"Preparo informado como realizado pela pessoa.":prep.startsAt<=now?"O início previsto do preparo passou; realização não confirmada.":"Realização do preparo não confirmada.");
   }
   add("session",pending,text,overdue||at-now<=86400000,details);
  }
  const expected=Date.parse(session.expected_result_at??"");
  if(results.length&&Number.isFinite(expected)&&expected<=now+WEEK){
   const due=expected<=now;
   add("result",results,due?"A previsão de disponibilização passou; ainda há resultados sem registro.":"Há resultados aguardados conforme a previsão cadastrada.",due,
     ["Previsão: "+displayCivilM2(session.expected_result_at!,session.timezone_name),results.length+" "+(results.length===1?"resultado pendente":"resultados pendentes")]);
  }
 }
 return out;
}
