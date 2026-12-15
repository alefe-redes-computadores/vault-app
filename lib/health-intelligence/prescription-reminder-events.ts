import type {Document,Medicamento,Renovacao,Retirada} from "@/lib/types";
import type {A1PrescriptionLink} from "@/lib/clinical-a1/types";
import type {HealthEventNotificationInput} from "@/lib/health-reminders/event-scheduler";
import {buildPrescriptionLifecycle,potentiallyRelevantPrescription,prescriptionDay} from "./prescription-lifecycle";
import {getMedicationAlertPrefs} from "./medication-alert-policy";

/** Reuses the native event reconciliation set and its per-object policy; never writes clinical data. */
export function projectPrescriptionReminderEvents(input:{userId:string;today:string;medications:readonly Medicamento[];documents:readonly Document[];renewals:readonly Renovacao[];withdrawals:readonly Retirada[];links:readonly A1PrescriptionLink[]}):{events:HealthEventNotificationInput[];documentIds:string[];suppressedRenewalIds:string[]} {
 const {userId,today}=input;
 const ownedDocs=input.documents.filter(d=>d.user_id===userId&&d.person_id&&d.id);
 const counts=new Map<string,number>();
 for(const d of ownedDocs)counts.set(d.id!,(counts.get(d.id!)??0)+1);
 // Keep native ownership of every known prescription identity, but never
 // choose one of multiple contradictory snapshots as the reminder source.
 const documentIds=[...new Set(ownedDocs.filter(d=>d.type==="receita").map(d=>d.id!))];
 const docs=ownedDocs.filter(d=>d.type==="receita"&&counts.get(d.id!)===1);
 const events:HealthEventNotificationInput[]=[];
 const suppressed=new Set<string>();
 const linked=new Set<string>();
 const candidates=new Map<string,HealthEventNotificationInput[]>();
 if(!userId||!prescriptionDay(today))return {events,documentIds,suppressedRenewalIds:[]};
 const add=(doc:Document,expiry:string,med?:Medicamento)=>{
  const manual=med?.lembrete_receita_modo==="data_personalizada"?prescriptionDay(med.lembrete_receita_data):null;
  if(manual&&manual>expiry)return; // explicit plan after expiry is not a reminder of a valid document
  const event:HealthEventNotificationInput={id:doc.id!,userId,personId:doc.person_id,kind:"receita",title:doc.title||"Receita registrada",date:expiry,status:"agendada",targetRoute:"/saude/documentos/detalhes?id="+encodeURIComponent(doc.id!),
   defaultOffsets:manual?[]:[med?.lembrete_receita_modo==="15_dias"?21600:10080,1440,0],defaultCustomAt:manual?manual+"T09:00":null};
  const rows=candidates.get(doc.id!)??[];rows.push(event);candidates.set(doc.id!,rows);
 };
 for(const med of input.medications.filter(m=>m.id&&m.user_id===userId&&m.person_id)){
  const refs=new Set([med.document_id,...input.renewals.filter(r=>r.user_id===userId&&r.person_id===med.person_id&&r.medicamento_id===med.id).map(r=>r.document_id)].filter(Boolean));
  const related=docs.filter(d=>d.person_id===med.person_id&&(refs.has(d.id)||d.entidade_tipo==="medicamento"&&d.entidade_id===med.id||d.metadata?.medicamento_id===med.id));
  for(const doc of related)linked.add(doc.id!);
  const rows=buildPrescriptionLifecycle({medication:med,renewals:input.renewals,documents:related,withdrawals:input.withdrawals,links:input.links,today});
  const valid=rows.filter(r=>r.documentId&&r.expires&&r.expires>=today&&potentiallyRelevantPrescription(r));
  const manualDate=prescriptionDay(med.lembrete_receita_data);
  const legacyDate=med.lembrete_receita_modo==="data_personalizada"?manualDate:prescriptionDay(med.proxima_renovacao);
  // A distinct future planning date after documentary validity is not the same obligation.
  if(valid.some(r=>legacyDate?legacyDate<=r.expires!:med.lembrete_receita_modo!=="data_personalizada"))suppressed.add(med.id!);
  if(med.status==="descontinuado"||!getMedicationAlertPrefs(med).prescription)continue;
  for(const row of valid){
   if(row.planned.some(w=>w.data<=row.expires!))continue;
   const doc=related.find(d=>d.id===row.documentId);
   if(doc)add(doc,row.expires!,med);
  }
 }
 for(const doc of docs){
  if(linked.has(doc.id!)||doc.entidade_tipo==="medicamento"||doc.metadata?.medicamento_id)continue;
  const issued=prescriptionDay(doc.metadata?.prescription_date),expiry=prescriptionDay(doc.metadata?.expiry_date);
  if(!issued||!expiry||issued>today||expiry<today||expiry<issued||doc.metadata?.prescription_state==="Cancelada"||doc.metadata?.dispensing_state==="Utilizada informada"||doc.metadata?.reuse_state==="Não reutilizável")continue;
  add(doc,expiry);
 }
 for(const rows of candidates.values()){
  // A document shared by multiple records has one native identity. Ambiguous preferences never create two alarms.
  if(rows.every(r=>r.personId===rows[0].personId&&r.date===rows[0].date&&JSON.stringify(r.defaultOffsets)===JSON.stringify(rows[0].defaultOffsets)&&r.defaultCustomAt===rows[0].defaultCustomAt))events.push(rows[0]);
 }
 return {events:events.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id)),documentIds,suppressedRenewalIds:[...suppressed]};
}
