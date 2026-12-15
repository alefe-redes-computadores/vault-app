import type { A1PrescriptionLink } from "@/lib/clinical-a1/types";
import type { Document, Medicamento, Renovacao, Retirada } from "@/lib/types";
import { buildPrescriptionLifecycle, potentiallyRelevantPrescription, prescriptionDay, type PrescriptionLifecycle } from "@/lib/health-intelligence/prescription-lifecycle";
import { prioritizedSupplyDocuments } from "./presentation";

/** Document discovery only. Presence is not applicability, validity, dispensing,
 * or permission to reuse. The existing cycle/withdrawal link remains authoritative. */
export function projectSupplyPrescriptionEvidence(input:{
  medication: Medicamento | undefined;
  documents: readonly Document[];
  renewals?: readonly Renovacao[];
  withdrawals?: readonly Retirada[];
  links?: readonly A1PrescriptionLink[];
  withdrawal?: Retirada;
  today: string;
}) {
  const {medication: med, withdrawal, today}=input;
  const empty={sourceRx:null as PrescriptionLifecycle|null, candidates:[] as {document:Document; review:string}[]};
  if(!med?.id||!med.user_id||!med.person_id||!prescriptionDay(today))return empty;
  if(withdrawal&&(withdrawal.user_id!==med.user_id||withdrawal.person_id!==med.person_id||withdrawal.medicamento_id!==med.id))return empty;
  const renewals=input.renewals??[];
  const lifecycle=buildPrescriptionLifecycle({medication:med,documents:input.documents,renewals,withdrawals:input.withdrawals??(withdrawal?[withdrawal]:[]),links:input.links,today});
  const sourceRx=withdrawal?.renovacao_origem_id ? lifecycle.find(row=>row.prescriptionId===withdrawal.renovacao_origem_id)??null:null;
  const docCounts=new Map<string,number>();
  for(const doc of input.documents)if(doc.id&&doc.user_id===med.user_id&&doc.person_id===med.person_id)docCounts.set(doc.id,(docCounts.get(doc.id)??0)+1);
  const related=prioritizedSupplyDocuments([...input.documents],med.person_id,med.user_id,new Set([med.id]),[med],[...renewals]);
  const candidates=related.filter(doc=>doc.type==="receita"&&doc.id&&docCounts.get(doc.id)===1&&
    (doc.entidade_tipo!=="medicamento"||doc.entidade_id===med.id)&&
    (!doc.metadata?.medicamento_id||doc.metadata.medicamento_id===med.id)).map(document=>{
    const rows=lifecycle.filter(row=>row.documentId===document.id);
    const expiry=prescriptionDay(document.metadata?.expiry_date);
    const target=withdrawal&&prescriptionDay(withdrawal.data)?withdrawal.data:today;
    const review= document.metadata?.dosage&&document.metadata.dosage!==med.dosagem
      ? "Dosagem cadastrada diferente · conferir"
      : document.metadata?.prescription_state==="Cancelada"||document.metadata?.dispensing_state==="Utilizada informada"||document.metadata?.reuse_state==="Não reutilizável"||rows.some(row=>!potentiallyRelevantPrescription(row))
      ? "Restrição ou aquisição registrada · conferir histórico"
      : rows.some(row=>row.validity==="expired")||(expiry&&expiry<target)
      ? "Data informada anterior à referência · conferir"
      : "Documento cadastrado · aplicabilidade e validade a conferir";
    return {document,review};
  });
  return {sourceRx,candidates};
}
export type SupplyPrescriptionEvidence=ReturnType<typeof projectSupplyPrescriptionEvidence>;
