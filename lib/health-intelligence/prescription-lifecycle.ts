import type { A1PrescriptionLink } from "@/lib/clinical-a1/types";
import type { Document, Medicamento, Renovacao, Retirada } from "@/lib/types";
import { isPrescriptionOnly, isFutureAcquisition, renewalEventDate, isExplicitPrescriptionDocument } from "@/lib/health-supply/renewal-event";

export function prescriptionDay(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : null;
}
const dayDiff = (a: string, b: string) => Math.round((Date.parse(a+"T12:00:00Z")-Date.parse(b+"T12:00:00Z"))/86400000);
export type PrescriptionLifecycle = {
  id: string; documentId: string | null; prescriptionId: string | null;
  issued: string | null; expires: string | null; daysUntilExpiry: number|null;
  validity: "current" | "near_expiry" | "expired" | "unknown";
  validityOrigin: "document_record" | "unknown";
  dispensing: "recorded" | "unknown";
  version: "not_superseded" | "superseded" | "cancelled";
  declaredDispensing: "partial" | "used" | "unknown";
  reuse: "not_reusable" | "unknown";
  planned: readonly Retirada[];
  commitment: Retirada | null;
  acquisitionIds: readonly string[];
  href: string; planHref: string | null; receiptHref: string | null;
};
/** Document date is declared evidence, not proof of legal validity or reusable balance.
 * No class, quantity, current prescription, or actual dispensing is inferred by chronology. */
export function buildPrescriptionLifecycle(input: {
  medication: Medicamento; renewals: readonly Renovacao[];
  documents?: readonly Document[]; withdrawals?: readonly Retirada[]; links?: readonly A1PrescriptionLink[]; today: string;
}): PrescriptionLifecycle[] {
  const {medication: med, today} = input;
  if (!med.id || !med.user_id || !med.person_id || !prescriptionDay(today)) return [];
  const owned = (r: {user_id:string; person_id?:string}) => r.user_id === med.user_id && r.person_id === med.person_id;
  const rows = input.renewals.filter(r => r.id && owned(r) && r.medicamento_id === med.id &&
    (!r.medicamento_dosagem || r.medicamento_dosagem === med.dosagem));
  const prescriptions = rows.filter(r => isPrescriptionOnly(r) && prescriptionDay(r.data) && r.data <= today);
  const linkedIds = new Set([med.document_id, ...prescriptions.map(r=>r.document_id)].filter(Boolean));
  const documents = (input.documents ?? []).filter(d => d.id && owned(d) && d.type === "receita" &&
    (linkedIds.has(d.id) || (d.entidade_tipo === "medicamento" && d.entidade_id === med.id) || isExplicitPrescriptionDocument(d,med)) &&
    (d.entidade_tipo !== "medicamento" || d.entidade_id === med.id) &&
    (!d.metadata?.medicamento_id || d.metadata.medicamento_id === med.id) &&
    (!d.metadata?.dosage || d.metadata.dosage === med.dosagem));
  const byDocument = new Map(documents.map(d => [d.id!, d]));
  const rxIds=new Set(prescriptions.map(r=>r.id));
  const superseded=new Set((input.links??[]).filter(l=>owned(l)&&!l.deleted_at&&l.medicamento_id===med.id&&rxIds.has(l.renovacao_anterior_id)&&rxIds.has(l.renovacao_atual_id)&&l.renovacao_anterior_id!==l.renovacao_atual_id&&(l.tipo==="substituicao"||l.tipo==="renovacao")).map(l=>l.renovacao_anterior_id));
  const withdrawals = (input.withdrawals ?? []).filter(r=>r.id && owned(r) && r.medicamento_id===med.id &&
    (!r.medicamento_dosagem || r.medicamento_dosagem===med.dosagem));
  const build = (rx: Renovacao | null, doc: Document | null): PrescriptionLifecycle => {
    const issued = prescriptionDay(doc?.metadata?.prescription_date) ?? prescriptionDay(rx?.data);
    const explicit = prescriptionDay(doc?.metadata?.expiry_date);
    const conflict = Boolean(rx && doc?.metadata?.prescription_date && prescriptionDay(doc.metadata.prescription_date) !== prescriptionDay(rx.data));
    const expires = explicit && issued && issued <= today && explicit >= issued && !conflict ? explicit : null;
    const days = expires ? dayDiff(expires,today) : null;
    const related = withdrawals.filter(r => rx?.id && r.renovacao_origem_id === rx.id);
    const acquired = rows.filter(r => !isPrescriptionOnly(r) && !isFutureAcquisition(r,today) &&
      Boolean(prescriptionDay(renewalEventDate(r).slice(0,10))) &&
      (related.some(w=>w.status==="realizada" && w.renovacao_realizada_id===r.id) ||
       (isExplicitPrescriptionDocument(doc,med) && r.document_id===doc.id && r.medicamento_dosagem===med.dosagem &&
        Boolean(issued && prescriptionDay(r.data_aquisicao) && r.data_aquisicao!>=issued && r.data_aquisicao!<=today) &&
        Boolean(r.tipo_aquisicao && typeof r.quantidade==="number" && Number.isFinite(r.quantidade) && r.quantidade>0) &&
        prescriptions.filter(p=>p.document_id===doc.id).length<=1 &&
        !withdrawals.some(w=>w.renovacao_realizada_id===r.id && w.renovacao_origem_id && w.renovacao_origem_id!==rx?.id))));
    const id = JSON.stringify([med.user_id,med.person_id,med.id,rx?.id ?? null,doc?.id ?? null]);
    const href = doc?.id ? "/saude/documentos/detalhes?id="+encodeURIComponent(doc.id) :
      "/saude/renovacao/detalhes?id="+encodeURIComponent(rx?.id ?? "");
    const version: PrescriptionLifecycle["version"] = doc?.metadata?.prescription_state==="Cancelada" ? "cancelled" : rx?.id && superseded.has(rx.id) ? "superseded" : "not_superseded";
    const declaredDispensing: PrescriptionLifecycle["declaredDispensing"] = doc?.metadata?.dispensing_state==="Parcial informada"?"partial":doc?.metadata?.dispensing_state==="Utilizada informada"?"used":"unknown";
    const reuse: PrescriptionLifecycle["reuse"] = doc?.metadata?.reuse_state==="Não reutilizável"?"not_reusable":"unknown";
    const planHref = rx?.id && !related.length && version==="not_superseded" && declaredDispensing!=="used" && reuse!=="not_reusable" ? "/saude/retiradas/nova?"+new URLSearchParams({medicamento_id:med.id!,tipo:med.tipo_aquisicao==="sus"?"sus":"farmacia",prescription_id:rx.id,return_to:"/saude/medicamentos/detalhes?id="+encodeURIComponent(med.id!)}).toString() : null;
    const receiptHref = !rx && isExplicitPrescriptionDocument(doc,med) && issued && issued<=today && version==="not_superseded" && !acquired.length ? "/saude/renovacao/nova?"+new URLSearchParams({medicamento_id:med.id!,receipt_document_id:doc.id!,origin:med.tipo_aquisicao==="sus"?"sus":"comprado",return_to:"/saude/medicamentos/detalhes?id="+encodeURIComponent(med.id!)}).toString() : null;
    return {id,documentId:doc?.id ?? null,prescriptionId:rx?.id ?? null,issued,expires,daysUntilExpiry:days,
      validity:days===null?"unknown":days<0?"expired":days<=7?"near_expiry":"current",
      validityOrigin:expires?"document_record":"unknown",
      dispensing:acquired.length?"recorded":"unknown",version,declaredDispensing,reuse,planned:related.filter(w=>w.status==="agendada"&&!w.renovacao_realizada_id&&!w.realizada_em),commitment:related.length===1?related[0]:null,
      acquisitionIds:acquired.map(r=>r.id!),href,planHref,receiptHref};
  };
  const used = new Set<string>();
  const result = prescriptions.map(rx=>{
    const doc=rx.document_id ? byDocument.get(rx.document_id) ?? null:null;
    if(doc?.id)used.add(doc.id);
    return build(rx,doc);
  });
  for(const doc of documents) if(!used.has(doc.id!))result.push(build(null,doc));
  return result.sort((a,b)=>(b.issued??"").localeCompare(a.issued??"")||a.id.localeCompare(b.id));
}

export function potentiallyRelevantPrescription(row: PrescriptionLifecycle): boolean {
  return row.version==="not_superseded" && (row.dispensing==="unknown" || row.declaredDispensing==="partial") && row.declaredDispensing!=="used" && row.reuse!=="not_reusable";
}
