import type { Renovacao, Retirada } from "@/lib/types";

/** Events without acquisition evidence represent a prescription on file. */
export function isPrescriptionOnly(event: Renovacao): boolean {
  return !event.tipo_aquisicao?.trim() && !event.data_aquisicao?.trim() &&
    event.quantidade == null && event.preco == null;
}

export function renewalEventDate(event: Renovacao): string {
  return event.data_aquisicao?.trim() || event.data?.trim() || event.created_at?.trim() || "";
}

export function renewalEventKind(event: Renovacao): "receita" | "aquisicao" {
  return isPrescriptionOnly(event) ? "receita" : "aquisicao";
}

/** V221: uma data de aquisicao futura e planejamento, nao compra realizada. */
export function isFutureAcquisition(event: Renovacao, todayISO: string): boolean {
  if (isPrescriptionOnly(event)) return false;
  const raw = renewalEventDate(event);
  // Datas legadas sem formato ISO continuam visiveis, mas nao sao reinterpretadas.
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|T|\s)/.exec(raw);
  if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(todayISO)) return false;
  // A legacy event created before its acquisition date has no confirmation.
  // Arrival of that date is not evidence of execution. Keep it in planning
  // until an independently confirmed receipt is registered.
  // A civil event date is local; an ISO timestamp may be on another UTC day.
  const stamp=event.created_at;
  const instant=stamp&&/T/.test(stamp)?new Date(stamp):null;
  const created=instant&&Number.isFinite(instant.getTime())
    ? [instant.getFullYear(),String(instant.getMonth()+1).padStart(2,"0"),String(instant.getDate()).padStart(2,"0")].join("-")
    : stamp?.slice(0,10);
  const explicitlyFutureAtCreation = Boolean(created && /^\d{4}-\d{2}-\d{2}$/.test(created) && match[1] > created);
  return match[1] > todayISO || explicitlyFutureAtCreation;
}

/** Total REALIZADO; nao considera receita, compra futura, SUS nem valor invalido. */
export function realizedAcquisitionExpense(event: Renovacao, todayISO: string): number {
  if (isPrescriptionOnly(event) || isFutureAcquisition(event, todayISO)) return 0;
  if (event.tipo_aquisicao === "sus" || event.tipo_aquisicao === "gratuito") return 0;
  const total = event.preco;
  return typeof total === "number" && Number.isFinite(total) && total > 0 ? total : 0;
}

/** A legacy plan stays a planning record. An explicit, scoped commitment can
 * take over its operational lifecycle; neither relation nor elapsed time is a receipt. */
export function linkedAcquisitionCommitment(event:Renovacao,withdrawals:readonly Retirada[]=[]):Retirada|null{
  if(!event.id||!event.user_id||!event.person_id)return null;
  const rows=withdrawals.filter(w=>w.id&&w.renovacao_origem_id===event.id&&w.user_id===event.user_id&&w.person_id===event.person_id&&w.medicamento_id===event.medicamento_id);
  return rows.length===1?rows[0]:null;
}
export function isOpenLegacyAcquisitionPlan(event:Renovacao,today:string,withdrawals:readonly Retirada[]=[]):boolean{
  return isFutureAcquisition(event,today)&&!linkedAcquisitionCommitment(event,withdrawals);
}
