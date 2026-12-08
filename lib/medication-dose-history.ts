import {classifyDoseRealization} from './dose-slot-authority';
import {projectDoseTemporalEvidence} from './health-intelligence/clinical-temporal-evidence';
// lib/medication-dose-history.ts
import {historicalPharmaceuticalIdentity,type PharmaceuticalSnapshot} from './dose-premium/pharmaceutical-snapshot';
import { summarizeHistoricalQuantities, type DoseUnitFields } from "./dose-premium/historical-unit";

import type {
  DoseLog,
  Medicamento,
} from "@/lib/types";

export type DoseHistoryEventKind =
  | "scheduled_taken"
  | "scheduled_ignored"
  | "avulsa"
  | "planned"
  | "unknown_origin"
  | "conflict";

export type DoseHistoryEvent = Partial<DoseUnitFields> & {
  pharmaceuticalSnapshot?: PharmaceuticalSnapshot | null;
  id?: string;
  /** Canonical slot key for routine matching; empty means unavailable. */
  horario: string;
  scheduledHour: string | null;
  rowCreatedAt: string | null;
  rowUpdatedAt: string | null;
  registeredAt: string | null;
  synchronizedAt: string | null;
  syncState: 'synced' | 'pending' | 'unknown';
  tomadoEm?: string;
  ignoradoEm?: string;
  quantidade?: number;
  kind: DoseHistoryEventKind;
  origin?: "scheduled" | "sos" | "extra" | "planned";
  motivo?: string;
};

type DoseHistorySlotState = "taken" | "ignored" | "scheduled" | "awaiting" | "unconfirmed";

export type DoseHistoryDay = {
  date: string;
  dayNumber: number;
  inMonth: boolean;
  future: boolean;
  beforeKnownRoutine: boolean;
  expectedSlots: string[];
  slotStates: Record<string, DoseHistorySlotState>;
  events: DoseHistoryEvent[];
  takenScheduled: number;
  ignoredScheduled: number;
  unconfirmed: number;
  avulsas: number;
};

export type DoseHistoryMonth = {
  monthKey: string;
  monthLabel: string;
  days: DoseHistoryDay[];
  summary: {
    expected: number;
    taken: number;
    ignored: number;
    unconfirmed: number;
    avulsas: number;
    knownQuantity: number;
    logsWithoutQuantity: number;
    quantityGroups: ReturnType<typeof summarizeHistoricalQuantities>["groups"];
    logsWithoutComparableQuantity:number;
    recordCoveragePercent: number | null;
  };
};

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function localIso(date: Date): string {
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-");
}

function parseMonthKey(monthKey: string): Date {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);

  if (!match) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1, 12);
  }

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;

  if (!Number.isInteger(year) || month < 0 || month > 11) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1, 12);
  }

  return new Date(year, month, 1, 12);
}

export function currentMonthKey(now: Date = new Date()): string {
  return [now.getFullYear(), pad(now.getMonth() + 1)].join("-");
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const date = parseMonthKey(monthKey);
  date.setMonth(date.getMonth() + delta);
  return currentMonthKey(date);
}

export function normalizedMedicationSchedules(
  medication: Medicamento
): string[] {
  if (medication.tipo_uso === "sos") return [];

  return Array.from(
    new Set(
      (medication.estoque_horarios || [])
        .map((value) => String(value || "").trim())
        .filter((value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value))
    )
  ).sort();
}

function knownRoutineStart(medication: Medicamento): string | null {
  const candidates = [
    String(medication.created_at || "").slice(0, 10),
    medication.estoque_data_referencia,
    medication.data_receita,
  ];

  return (
    candidates.find((value) =>
      Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value))
    ) || null
  );
}

function eventFromLog(log: DoseLog, duplicateRoutine:boolean): DoseHistoryEvent {
  const routine=log.dose_kind==='scheduled'||log.dose_kind==='planned';
  const independent=log.dose_kind==='sos'||log.dose_kind==='extra';
  const temporal=projectDoseTemporalEvidence(log);
  const state=temporal.realization.state;
  const conflict=state==='conflict'||state==='unknown'||duplicateRoutine;
  const kind:DoseHistoryEventKind=conflict?'conflict':routine?(state==='taken'?'scheduled_taken':state==='ignored'?'scheduled_ignored':'planned'):independent&&state==='taken'?'avulsa':'unknown_origin';
  return {pharmaceuticalSnapshot:historicalPharmaceuticalIdentity(log),id:log.id,horario:temporal.slotHour??"",
    scheduledHour:temporal.scheduledHour,rowCreatedAt:temporal.rowCreatedAt,rowUpdatedAt:temporal.rowUpdatedAt,
    registeredAt:temporal.registeredAt,synchronizedAt:temporal.synchronizedAt,syncState:temporal.syncState,
    tomadoEm:conflict?undefined:temporal.actualAt??undefined,ignoradoEm:conflict?undefined:temporal.decisionAt??undefined,quantidade:log.quantidade,
    unidade_dose:log.unidade_dose,unidade_dose_rotulo:log.unidade_dose_rotulo,fonte_unidade:log.fonte_unidade,
    origin:log.dose_kind,motivo:log.motivo,kind};
}

export function buildMedicationDoseHistoryMonth({
  medication,
  logs,
  monthKey,
  today,
  currentTime,
}: {
  medication: Medicamento;
  logs: DoseLog[];
  monthKey: string;
  today: string;
  currentTime?: string;
}): DoseHistoryMonth {
  const monthDate = parseMonthKey(monthKey);
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const first = new Date(year, month, 1, 12);
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - first.getDay());

  const schedules = normalizedMedicationSchedules(medication);
  const startDate = knownRoutineStart(medication);
  const endDate = medication.status === "descontinuado"
    ? medication.data_descontinuacao || null
    : today;

  const logsByDate = new Map<string, DoseLog[]>();

  for (const log of logs) {
    if (!medication.id || !medication.user_id || !medication.person_id || !log.data ||
      log.medicamento_id !== medication.id || log.user_id!==medication.user_id || log.person_id!==medication.person_id) continue;
    const current = logsByDate.get(log.data) || [];
    current.push(log);
    logsByDate.set(log.data, current);
  }

  const days: DoseHistoryDay[] = [];

  for (let index = 0; index < 42; index += 1) {
    const cursor = new Date(gridStart);
    cursor.setDate(gridStart.getDate() + index);
    const date = localIso(cursor);
    const inMonth = cursor.getMonth() === month;
    const future = date > today;
    const beforeKnownRoutine = Boolean(startDate && date < startDate);
    const afterRoutine = !endDate || date > endDate;
    const canExpect =
      Boolean(startDate) &&
      schedules.length > 0 &&
      !future &&
      !beforeKnownRoutine &&
      !afterRoutine;

    const dayLogs = (logsByDate.get(date) || []).sort((a, b) =>
      (projectDoseTemporalEvidence(a).slotHour??"").localeCompare(projectDoseTemporalEvidence(b).slotHour??"")
    );
    const routineCounts=new Map<string,number>();
    for(const log of dayLogs){
      const slot=projectDoseTemporalEvidence(log).scheduledHour;
      if(slot)routineCounts.set(slot,(routineCounts.get(slot)??0)+1);
    }
    const events=dayLogs.map(log=>{
      const slot=projectDoseTemporalEvidence(log).scheduledHour;
      return eventFromLog(log,Boolean(slot&&(routineCounts.get(slot)??0)>1));
    });
    const expectedSlots = canExpect ? schedules : [];
    const slotStates: DoseHistoryDay["slotStates"] = {};
    for (const slot of expectedSlots) {
      const event = events.find(item => item.horario === slot &&
        (item.kind === "scheduled_taken" || item.kind === "scheduled_ignored"));
      if (event?.kind === "scheduled_taken") slotStates[slot] = "taken";
      else if (event?.kind === "scheduled_ignored") slotStates[slot] = "ignored";
      else if (date === today && currentTime && slot >= currentTime) {
        slotStates[slot] = slot === currentTime ? "awaiting" : "scheduled";
      } else slotStates[slot] = "unconfirmed";
    }
    const states = Object.values(slotStates);

    days.push({
      date,
      dayNumber: cursor.getDate(),
      inMonth,
      future,
      beforeKnownRoutine,
      expectedSlots,
      slotStates,
      events,
      takenScheduled: states.filter(state => state === "taken").length,
      ignoredScheduled: states.filter(state => state === "ignored").length,
      unconfirmed: states.filter(state => state === "unconfirmed").length,
      avulsas: events.filter((event) => event.kind === "avulsa").length,
    });
  }

  const monthDays = days.filter((day) => day.inMonth);
  const monthEvents = monthDays.flatMap((day) => day.events);
  const takenEvents = monthEvents.filter((event) =>
    event.kind!=="conflict"&&classifyDoseRealization({tomado_em:event.tomadoEm,ignorado_em:event.ignoradoEm}).state==='taken'
  );
  const expected = monthDays.reduce((total, day) => total + day.takenScheduled + day.ignoredScheduled + day.unconfirmed, 0);
  const taken = monthDays.reduce((total, day) => total + day.takenScheduled, 0);
  const ignored = monthDays.reduce((total, day) => total + day.ignoredScheduled, 0);
  const unconfirmed = monthDays.reduce((total, day) => total + day.unconfirmed, 0);
  const avulsas = monthDays.reduce((total, day) => total + day.avulsas, 0);
  const quantities = takenEvents
    .map((event) => event.quantidade)
    .filter((value): value is number =>
      typeof value === "number" && Number.isFinite(value) && value > 0
    );

  const quantitySummary=summarizeHistoricalQuantities(takenEvents);
  return {
    monthKey,
    monthLabel: new Intl.DateTimeFormat("pt-BR", {
      month: "long",
      year: "numeric",
    }).format(monthDate),
    days,
    summary: {
      expected,
      taken,
      ignored,
      unconfirmed,
      avulsas,
      knownQuantity: quantitySummary.comparable?.quantity??0,
      quantityGroups:quantitySummary.groups,logsWithoutComparableQuantity:quantitySummary.unknown,
      logsWithoutQuantity: takenEvents.length - quantities.length,
      recordCoveragePercent: expected > 0
        ? Math.min(100, Math.round(((taken + ignored) / expected) * 100))
        : null,
    },
  };
}

/** Review is a projection of confirmed records, not of planned slots or raw timestamp presence. */
export function buildMedicationReviewDays(logs:readonly DoseLog[],scope:{userId:string;personId:string;today:string;asOf:Date;days?:number}):Array<{date:string;total:number;sos:number}>{
  if(!scope.userId||!scope.personId||!Number.isFinite(scope.asOf.getTime()))return [];
  const start=new Date(scope.today+"T12:00:00");if(!Number.isFinite(start.getTime())||localIso(start)!==scope.today)return [];
  start.setDate(start.getDate()-Math.max(0,(scope.days??28)-1));const since=localIso(start);
  const owned=logs.filter(row=>row.user_id===scope.userId&&row.person_id===scope.personId&&row.data>=since&&row.data<=scope.today);
  const routineCounts=new Map<string,number>(),routineKey=(row:DoseLog)=>JSON.stringify([row.medicamento_id,row.data,row.horario]);
  const routine=(row:DoseLog)=>row.dose_kind==="scheduled"||row.dose_kind==="planned";
  for(const row of owned)if(routine(row))routineCounts.set(routineKey(row),(routineCounts.get(routineKey(row))??0)+1);
  const result=new Map<string,{date:string;total:number;sos:number}>();
  for(const row of owned){
    const day=new Date(row.data+"T12:00:00");if(!Number.isFinite(day.getTime())||localIso(day)!==row.data)continue;
    const fact=classifyDoseRealization(row);if(fact.state!=="taken"||!fact.confirmedAt||Date.parse(fact.confirmedAt)>scope.asOf.getTime()||routine(row)&&(routineCounts.get(routineKey(row))??0)>1)continue;
    const entry=result.get(row.data)??{date:row.data,total:0,sos:0};entry.total++;if(row.dose_kind==="sos"||row.dose_kind==="extra")entry.sos++;result.set(row.data,entry);
  }
  return [...result.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
