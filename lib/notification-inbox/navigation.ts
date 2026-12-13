import {db} from "@/lib/db";
import {requireLocalFirstUserId} from "@/lib/supabase/local-auth";
import {HEALTH_REMINDER_TARGETS} from "@/lib/health-reminders/domain";
import type {InboxCommunication} from "./domain";
type Owned={user_id?:string;person_id?:string|null;deleted_at?:string|null};
export async function resolveInboxDestination(row:InboxCommunication,userId:string,personId:string):Promise<string|null>{
 if(row.user_id!==userId||row.person_id!==personId||await requireLocalFirstUserId()!==userId)return null;
 if((await db.persons.get(personId))?.user_id!==userId)return null;
 const owned=(r:Owned|undefined)=>!!r&&r.user_id===userId&&r.person_id===personId&&!r.deleted_at;
 const d=row.destination,id=encodeURIComponent(d.id);
 switch(d.kind){
  case "brain":return d.parentId==="care_plan"?"/inteligencia#insight-decisoes":"/inteligencia/alertas?insight="+id;
  case "exam_session":{
   const [session,order]=await Promise.all([db.exam_sessions.get(d.id),db.exam_orders.get(d.parentId??"")]);
   return session&&order&&owned(session)&&owned(order)&&session.order_id===order.id?"/saude/exames/pedidos?id="+encodeURIComponent(order.id)+"&sessao="+id:null;
  }
  case "cirurgia":return owned(await db.cirurgias.get(d.id))?"/saude/cirurgias/detalhes?id="+id:null;
  case "renovacao":return owned(await db.renovacoes.get(d.id))?"/saude/renovacao/detalhes?id="+id:null;
  case "checkin":return /^\d+$/.test(d.parentId??"")&&owned(await db.consultas.get(d.id))?"/saude/lembretes?checkin="+id+"&dia="+encodeURIComponent(d.parentId!):null;
  case "consulta":return owned(await db.consultas.get(d.id))?"/saude/consultas/detalhes?id="+id:null;
  case "exame":return owned(await db.exames.get(d.id))?"/saude/exames/detalhes?id="+id:null;
  case "retirada":return owned(await db.retiradas.get(d.id))?"/saude/retiradas/detalhes?id="+id:null;
  case "medicamento":return owned(await db.medicamentos.get(d.id))?"/saude/medicamentos/detalhes?id="+id:null;
  case "documento":{
   const doc=await db.documents.get(d.id);
   return doc&&owned(doc)?(doc.category_id==="saude"?"/saude/documentos/detalhes?id=":"/documentos/detalhes?id=")+id:null;
  }
  case "lembrete":{
   const rule=await db.health_reminders.get(d.id);
   if(!rule||!owned(rule))return null;
   return HEALTH_REMINDER_TARGETS.find(t=>t.type===rule.target_type&&t.route===rule.target_route)?.route??"/saude/lembretes";
  }
  case "rotina":{
   if(d.id==="hoje")return "/hoje";
   if(d.id!=="retiradas")return null;
   const day=d.parentId;
   if(!day)return "/saude/retiradas"; // historical row without date evidence
   if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day+"T12:00:00Z").toISOString().slice(0,10)!==day)return null;
   const matches=await db.retiradas.where("[user_id+person_id]").equals([userId,personId]).filter(r=>owned(r)&&r.data===day).limit(1).toArray();
   return matches.length?"/saude/retiradas?data="+encodeURIComponent(day):null;
  }
 }
}
