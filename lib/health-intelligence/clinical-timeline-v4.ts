import {projectDoseTemporalEvidence,clinicalCivilDayMs,countDocumentedRoutineSlots,documentedRoutineSlotKey} from './clinical-temporal-evidence';
import {historicalPharmaceuticalIdentity} from '../dose-premium/pharmaceutical-snapshot';
import {readDoseUnit} from "../dose-premium/historical-unit";
import type { HealthInsightContext } from "@/lib/health-insights";

export type ClinicalTimelineEventType =
  | "dose"
  | "health_record"
  | "appointment"
  | "exam"
  | "pickup"
  | "renewal"
  | "treatment";

export type ClinicalTimelineEvent = {
  id: string;
  personId: string;
  type: ClinicalTimelineEventType;
  occurredAt: string;
  date: string;
  entityType: string;
  entityId?: string;
  relatedEntityIds: string[];
  label: string;
  facts: Record<string, string | number | boolean | null>;
  source: string;
};

function dateOnly(value?: string | null): string | null {
  const raw = String(value ?? "").trim();
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  if (!match) return null;
  const day=match[1], probe=new Date(day+"T00:00:00Z");
  return !day.startsWith("0000")&&Number.isFinite(probe.valueOf())&&probe.toISOString().slice(0,10)===day ? day : null;
}

function isoAt(date?: string | null, time?: string | null): string | null {
  const day = dateOnly(date);
  if (!day) return null;
  const safeTime = /^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(String(time ?? "")) ? String(time).slice(0, 5) : null;
  return safeTime ? `${day}T${safeTime}:00` : day;
}

function eventId(type: string, id: unknown, fallback: string): string {
  return `${type}:${String(id ?? fallback)}`;
}

function safeFacts(input: Record<string, unknown>): Record<string, string | number | boolean | null> {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) =>
      value === null || ["string", "number", "boolean"].includes(typeof value)
    )
  ) as Record<string, string | number | boolean | null>;
}

function related(...ids: Array<unknown>): string[] {
  return Array.from(new Set(ids.flatMap((value) =>
    Array.isArray(value) ? value : [value]
  ).map((value) => String(value ?? "").trim()).filter(Boolean)));
}

export function buildCanonicalClinicalTimeline(
  context: HealthInsightContext
): ClinicalTimelineEvent[] {
  const personId = context.personId;
  const events: ClinicalTimelineEvent[] = [];

  const owned=(row:{person_id?:string|null;user_id?:string|null})=>row.person_id===personId&&(!context.userId||row.user_id===context.userId);
  const doses=context.doseLogs.filter(owned);
  const routineCounts=countDocumentedRoutineSlots(doses);
  for (const dose of doses) {
    const temporal=projectDoseTemporalEvidence(dose);
    const evidence=temporal.realization;
    const duplicate=(routineCounts.get(documentedRoutineSlotKey(dose)??"")??0)>1;
    const contradictory=evidence.state==='conflict'||duplicate;
    const actual=contradictory?null:temporal.actualAt;
    const decision=contradictory?null:temporal.decisionAt;
    // occurredAt is the timeline ordering key, not necessarily a clinical occurrence.
    const sortAt=actual || decision;
    const plannedAt=temporal.scheduledDay && temporal.scheduledHour
      ? `${temporal.scheduledDay}T${temporal.scheduledHour}:00` : null;
    const occurredAt = sortAt || plannedAt || temporal.slotDay;
    const instant=sortAt?new Date(sortAt):null;
    const date = instant&&Number.isFinite(instant.valueOf())?`${instant.getFullYear()}-${String(instant.getMonth()+1).padStart(2,'0')}-${String(instant.getDate()).padStart(2,'0')}`:temporal.slotDay;
    const unit=readDoseUnit(dose),pharma=historicalPharmaceuticalIdentity(dose);
    if (!occurredAt || !date) continue;
    events.push({
      id: eventId("dose", dose.id, `${dose.medicamento_id}:${occurredAt}`),
      personId,
      type: "dose",
      occurredAt,
      date,
      entityType: "medicamento",
      entityId: dose.medicamento_id,
      relatedEntityIds: related(dose.medicamento_id),
      label: contradictory?"Registro de dose conflitante":evidence.state==='unknown'?"Registro com temporalidade não confirmada":dose.dose_kind === "sos" ? "Dose SOS" : dose.dose_kind === "extra" ? "Dose extra" : dose.dose_kind==="planned"?"Dose planejada":dose.dose_kind==="scheduled"?"Dose programada":"Dose com origem não informada",
      facts: safeFacts({
        doseKind: dose.dose_kind ?? null,
        medicamentoNoRegistro:pharma?.nome??null,concentracaoNoRegistro:pharma?.dosagem??null,identidadeRegistradaEm:pharma?.captured_at??null,
        quantidade: dose.quantidade ?? null,
        unidade:unit.state==='known'?unit.fields.unidade_dose:null,
        unidadeRotulo:unit.state==='known'?unit.fields.unidade_dose_rotulo:null,
        fonteUnidade:unit.state==='known'?unit.fields.fonte_unidade:null,
        dataPrevista:temporal.scheduledDay,horarioPrevisto:temporal.scheduledHour,
        dataSlot:temporal.slotDay,horarioSlot:temporal.slotHour,
        instanteReal:actual,instanteDecisao:decision,
        instanteRegistro:temporal.registeredAt,instanteSincronizacao:temporal.synchronizedAt,
        registroCriadoEm:temporal.rowCreatedAt,registroAtualizadoEm:temporal.rowUpdatedAt,
        estadoSincronizacao:temporal.syncState,
        baseOrdenacao:actual?'real':decision?'decisao':plannedAt?'programada':'dia',
        tomada: !contradictory&&evidence.state==='taken',
        ignorada: !contradictory&&evidence.state==='ignored',
        temporalidade: actual?'confirmada':decision?'decisao_registrada':!contradictory&&evidence.state==='pending'&&plannedAt?'prevista':'desconhecida',
        conflito:contradictory,
      }),
      source: "doseLogs",
    });
  }

  for (const record of context.registrosSaude) {
    if (record.person_id!==personId || (context.userId && record.user_id!==context.userId)) continue;
    const occurredAt = isoAt(record.data, record.horario);
    const date = dateOnly(record.data);
    if (!occurredAt || !date) continue;
    const raw = record as typeof record & { tratamento_ids?: string[]; tratamentos_ids?: string[]; cid_ids?: string[]; cids_ids?: string[] };
    events.push({
      id: eventId("health_record", record.id, `${record.registro_chave ?? record.tipo}:${occurredAt}`),
      personId,
      type: "health_record",
      occurredAt,
      date,
      entityType: "registro",
      entityId: record.id,
      relatedEntityIds: related(raw.tratamento_ids, raw.tratamentos_ids, raw.cid_ids, raw.cids_ids),
      label: record.nome || record.tipo || "Registro de saúde",
      facts: safeFacts({
        categoria: record.categoria ?? null,
        tipo: record.tipo ?? null,
        intensidade: record.intensidade ?? null,
        // A date-only record remains visible but cannot supply an hourly association.
        horarioInformado: /^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(String(record.horario??'')) ? String(record.horario).slice(0,5) : null,
      }),
      source: "registros_saude",
    });
  }

  for (const item of context.consultas) {
    if(!owned(item))continue;
    const date = dateOnly(item.data);
    const occurredAt = isoAt(item.data, item.horario);
    if (!date || !occurredAt) continue;
    events.push({
      id: eventId("appointment", item.id, occurredAt),
      personId,
      type: "appointment",
      occurredAt,
      date,
      entityType: "consulta",
      entityId: item.id,
      relatedEntityIds: related((item as typeof item & { tratamento_id?: string; cid_id?: string }).tratamento_id, (item as typeof item & { cid_id?: string }).cid_id),
      label: "Consulta",
      facts: safeFacts({ status: (item as typeof item & { status?: string }).status ?? null }),
      source: "consultas",
    });
  }

  for (const item of context.exames) {
    if(!owned(item))continue;
    const raw = item as typeof item & { data?: string; data_exame?: string; horario?: string; status?: string; tratamento_id?: string; cid_id?: string; nome?: string };
    const sourceDate = raw.data_exame || raw.data;
    const date = dateOnly(sourceDate);
    const occurredAt = isoAt(sourceDate, raw.horario);
    if (!date || !occurredAt) continue;
    events.push({
      id: eventId("exam", item.id, occurredAt),
      personId,
      type: "exam",
      occurredAt,
      date,
      entityType: "exame",
      entityId: item.id,
      relatedEntityIds: related(raw.tratamento_id, raw.cid_id),
      label: raw.nome || "Exame",
      facts: safeFacts({ status: raw.status ?? null }),
      source: "exames",
    });
  }

  for (const item of context.retiradas) {
    if(!owned(item))continue;
    const raw = item as typeof item & { data_retirada?: string; data_agendada?: string; data?: string; horario?: string; status?: string; medicamento_id?: string; renovacao_id?: string };
    const sourceDate = raw.data_retirada || raw.data_agendada || raw.data;
    const date = dateOnly(sourceDate);
    const occurredAt = isoAt(sourceDate, raw.horario);
    if (!date || !occurredAt) continue;
    events.push({
      id: eventId("pickup", item.id, occurredAt),
      personId,
      type: "pickup",
      occurredAt,
      date,
      entityType: "retirada",
      entityId: item.id,
      relatedEntityIds: related(raw.medicamento_id, raw.renovacao_id),
      label: "Retirada",
      facts: safeFacts({ status: raw.status ?? null }),
      source: "retiradas",
    });
  }

  for (const item of context.renovacoes) {
    if(!owned(item))continue;
    const raw = item as typeof item & { data?: string; data_renovacao?: string; data_receita?: string; medicamento_id?: string; status?: string };
    const sourceDate = raw.data_renovacao || raw.data_receita || raw.data;
    const date = dateOnly(sourceDate);
    const occurredAt = isoAt(sourceDate);
    if (!date || !occurredAt) continue;
    events.push({
      id: eventId("renewal", item.id, occurredAt),
      personId,
      type: "renewal",
      occurredAt,
      date,
      entityType: "renovacao",
      entityId: item.id,
      relatedEntityIds: related(raw.medicamento_id),
      label: "Renovação",
      facts: safeFacts({ status: raw.status ?? null }),
      source: "renovacoes",
    });
  }

  for (const item of context.tratamentos) {
    if(!owned(item))continue;
    const raw = item as typeof item & { data_inicio?: string; inicio?: string; status?: string; nome?: string };
    const sourceDate = raw.data_inicio || raw.inicio;
    const date = dateOnly(sourceDate);
    const occurredAt = isoAt(sourceDate);
    if (!date || !occurredAt) continue;
    events.push({
      id: eventId("treatment", item.id, occurredAt),
      personId,
      type: "treatment",
      occurredAt,
      date,
      entityType: "tratamento",
      entityId: item.id,
      relatedEntityIds: [],
      label: raw.nome || "Tratamento",
      facts: safeFacts({ status: raw.status ?? null }),
      source: "tratamentos",
    });
  }

  return events
    .filter((event) => event.personId === personId)
    .sort(compareClinicalTimelineEvents);
}

export function timelineWindow(
  timeline: ClinicalTimelineEvent[],
  endDate: string,
  days: number
): ClinicalTimelineEvent[] {
  const end=clinicalCivilDayMs(endDate);
  if(!Number.isFinite(end)||!Number.isFinite(days))return [];
  const start=end-(Math.max(1,Math.floor(days))-1)*86_400_000;
  return timeline.filter(event=>{
    const ordinal=clinicalCivilDayMs(event.date);
    return Number.isFinite(ordinal)&&ordinal>=start&&ordinal<=end;
  });
}

/** Chronological order by local civil day and actual instant when known.
 * Date-only entries have no invented hour; ID is a deterministic tie-breaker. */
export function compareClinicalTimelineEvents(a:ClinicalTimelineEvent,b:ClinicalTimelineEvent):number{
  const day=a.date.localeCompare(b.date);if(day)return day;
  const ta=a.occurredAt.length>10?Date.parse(a.occurredAt):NaN;
  const tb=b.occurredAt.length>10?Date.parse(b.occurredAt):NaN;
  if(Number.isFinite(ta)&&Number.isFinite(tb))return ta-tb||a.id.localeCompare(b.id);
  if(Number.isFinite(ta))return 1;
  if(Number.isFinite(tb))return -1;
  return a.id.localeCompare(b.id);
}
