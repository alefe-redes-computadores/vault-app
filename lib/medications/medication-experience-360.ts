/** Medication Experience 360 — read-only projection of existing authorities.
 * No course creation, medication closure, prescription update or stock count. */
import type { Medicamento } from "@/lib/types";
import type { MedicationReference, MedicationPresentation } from "@/lib/medication-intelligence/types";
import { parseTemporaryCourseNote, temporaryCourseEnd } from "@/lib/health-supply/temporary-course";
import { latestCourseDecisionD4 } from "@/lib/clinical/course-decision-view-d4";

export type MedicationLifecycle360 = {
  state: "continuous" | "sos" | "period_active" | "period_future" | "period_elapsed" | "period_review" | "course_reported" | "discontinued" | "unspecified";
  label: string;
  detail: string;
  historical: boolean;
  ordinaryDoseBlocked: boolean;
};
export function medicationLifecycle360(m: Medicamento, today: string): MedicationLifecycle360 {
  if (m.status === "descontinuado") return {state:"discontinued",label:"Cadastro descontinuado",detail:"Histórico preservado. Qualquer retomada exige revisão do tratamento.",historical:true,ordinaryDoseBlocked:true};
  if (m.tipo_uso === "temporario") {
    const note = String(m.observacoes || "");
    const course = parseTemporaryCourseNote(note);
    const validToday=/^\d{4}-\d{2}-\d{2}$/.test(today)&&Number.isFinite(Date.parse(today+"T12:00:00Z"))&&new Date(today+"T12:00:00Z").toISOString().slice(0,10)===today;
    if (course && validToday) {
      const decision = m.id ? latestCourseDecisionD4(m.contexto_clinico_m1, m.id+"|"+note) : null;
      if (decision && /^\d{4}-\d{2}-\d{2}$/.test(decision.data_evento) && decision.data_evento <= today) return {state:"course_reported",label:decision.tipo==="conclusao_relatada"?"Conclusão informada":"Interrupção informada",detail:"Desfecho relatado no histórico deste período; não altera os registros de dose.",historical:true,ordinaryDoseBlocked:true};
      try {
        const end = temporaryCourseEnd({...course,times:course.intervalHours?[]:[course.firstPlannedAt?.slice(11)||"00:00"]});
        if (today > end) return {state:"period_elapsed",label:"Período finalizado",detail:"Prazo informado até "+end.split("-").reverse().join("/")+". Isso não confirma conclusão clínica.",historical:true,ordinaryDoseBlocked:true};
        if (today < course.start) return {state:"period_future",label:"Período futuro",detail:"Início informado em "+course.start.split("-").reverse().join("/")+".",historical:false,ordinaryDoseBlocked:true};
        return {state:"period_active",label:"Por período",detail:"Período informado até "+end.split("-").reverse().join("/")+".",historical:false,ordinaryDoseBlocked:false};
      } catch { /* never infer completion from an incomplete legacy note */ }
    }
    return {state:"period_review",label:"Período a conferir",detail:"Datas do período não confirmadas. Consulte os registros planejados.",historical:false,ordinaryDoseBlocked:false};
  }
  if (m.tipo_uso==="sos"||m.tipo_uso==="esporadico") return {state:"sos",label:"SOS",detail:"Uso conforme necessidade.",historical:false,ordinaryDoseBlocked:false};
  return {state:m.tipo_uso==="continuo"?"continuous":"unspecified",label:m.tipo_uso==="continuo"?"Contínuo":"Regime não informado",detail:"Cadastro atual.",historical:false,ordinaryDoseBlocked:false};
}
/** Presentation partition, not a new clinical authority. Null lets active facets run. */
export function medicationHistoryMatch360(filter:string,lifecycle:MedicationLifecycle360,isSuspended:boolean):boolean|null {
  const historical=lifecycle.historical||isSuspended;
  if(filter==="historico")return historical;
  if(filter==="periodos_finalizados")return lifecycle.state==="period_elapsed";
  if(filter==="encerrados")return historical&&lifecycle.state!=="period_elapsed";
  return historical?false:null;
}
/** The reference is not proof that the registered medication is this product. */
export function medicationReference360(m: Pick<Medicamento,"catalog_snapshot">): MedicationReference|null {
  const r=m.catalog_snapshot?.reference;
  if (!r || typeof r!=="object") return null;
  const x=r as Partial<MedicationReference>;
  return typeof x.canonicalName==="string"&&Array.isArray(x.sources)?x as MedicationReference:null;
}
export type CatalogPresentationGroup360 = {key:string;strength:string|null;form:string|null;rows:MedicationPresentation[]};
/** Group only by structured facts; do not parse a package into clinical units. */
export function catalogPresentationGroups360(reference: MedicationReference|null): CatalogPresentationGroup360[] {
  const groups=new Map<string,CatalogPresentationGroup360>();
  const identity=reference?.regulatoryIdentity;
  if(identity?.referenceType==="product"&&(!identity.productId||identity.productId!==reference?.id))return [];
  for(const row of Array.isArray(reference?.presentations)?reference.presentations:[]) {
    if(!row || typeof row.label!=="string" || !row.label.trim())continue;
    // A product-specific row from another product must never enter the visible list.
    if(identity?.referenceType==="product"&&row.productId&&row.productId!==identity.productId)continue;
    const strength=typeof row.value==="number"&&Number.isFinite(row.value)&&typeof row.unit==="string"&&row.unit.trim()?String(row.value).replace(".",",")+" "+row.unit:null;
    const form=typeof row.pharmaceuticalForm==="string"&&row.pharmaceuticalForm.trim()?row.pharmaceuticalForm:null;
    const key=JSON.stringify([strength,form]);
    let group=groups.get(key);if(!group){group={key,strength,form,rows:[]};groups.set(key,group)}
    group.rows.push(row);
  }
  return [...groups.values()];
}
/** Only a whole simple declared strength is formatted; no conversion or parsing of associations. */
export function displayStrength360(raw:string):string {
  const m=/^\s*(\d+(?:[.,]\d+)?)\s*(mg|mcg|g|ml|ui)(?:\s*\/\s*(ml|g))?\s*$/i.exec(raw);
  if(!m)return raw;
  const units:Record<string,string>={mg:"mg",mcg:"mcg",g:"g",ml:"mL",ui:"UI"};
  return m[1].replace(".",",")+" "+units[m[2].toLowerCase()]+(m[3]?"/"+units[m[3].toLowerCase()]:"");
}
