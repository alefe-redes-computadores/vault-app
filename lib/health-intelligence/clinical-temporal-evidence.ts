import { classifyDoseRealization, doseConfirmationInstant } from '../dose-slot-authority';

/** Read-side evidence only. A slot, a clinical occurrence and persistence metadata are different facts. */
export type DoseTemporalInput = {
  data: string; horario: string; dose_kind?: string | null;
  tomado_em?: unknown; ignorado_em?: unknown; created_at?: unknown; updated_at?: unknown; synced?: boolean;
};

export function projectDoseTemporalEvidence(row: DoseTemporalInput) {
  const realization = classifyDoseRealization(row);
  const civilDay = doseConfirmationInstant(`${row.data}T00:00Z`) ? row.data : null;
  const civilHour = /^(?:[01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(row.horario) ? row.horario.slice(0, 5) : null;
  const scheduled = row.dose_kind === 'scheduled' || row.dose_kind === 'planned';
  return {
    realization,
    slotDay: civilDay,
    slotHour: civilHour,
    scheduledDay: scheduled ? civilDay : null,
    scheduledHour: scheduled ? civilHour : null,
    actualAt: realization.state === 'taken' ? realization.confirmedAt : null,
    decisionAt: realization.state === 'ignored' ? realization.confirmedAt : null,
    // A pre-existing planned row may have been created before the fact was reported.
    rowCreatedAt: doseConfirmationInstant(row.created_at),
    rowUpdatedAt: doseConfirmationInstant(row.updated_at),
    registeredAt: null,
    synchronizedAt: null,
    syncState: row.synced === true ? 'synced' : row.synced === false ? 'pending' : 'unknown',
  } as const;
}

/** Only the factual projection can qualify an administration for a read-side analysis. */
export function isDocumentedAdministration(event: { type: string; facts: Record<string, unknown> }): boolean {
  return event.type === 'dose' && event.facts.tomada === true && event.facts.ignorada !== true &&
    event.facts.conflito !== true && doseConfirmationInstant(event.facts.instanteReal) !== null;
}

/** Display only: a civil slot never masquerades as the actual occurrence. */
export function clinicalTimelineTimeLabel(event: { type: string; occurredAt: string; facts: Record<string, unknown> }): string {
  if(event.type==='dose'){
    if(event.facts.conflito===true)return '';
    const value=event.facts.tomada===true?event.facts.instanteReal:event.facts.ignorada===true?event.facts.instanteDecisao:null;
    const instant=doseConfirmationInstant(value);
    if(instant)return new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(instant));
    return event.facts.temporalidade==='prevista' && typeof event.facts.horarioPrevisto==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(event.facts.horarioPrevisto) ? event.facts.horarioPrevisto : '';
  }
  const civil=/^\d{4}-\d{2}-\d{2}T((?:[01]\d|2[0-3]):[0-5]\d):00$/.exec(event.occurredAt);
  return civil?.[1]??'';
}

/** A civil day is a calendar ordinal, not a UTC clinical occurrence. */
export function clinicalCivilDayMs(value:string):number {
  const day=doseConfirmationInstant(value+"T00:00Z");
  return day?Date.parse(day):NaN;
}
/** Same read-side routine collision rule across history and Brain. Unknown
 * origin and independent administrations do not become scheduled slots. */
export function documentedRoutineSlotKey(row:DoseTemporalInput & {user_id?:string;person_id?:string;medicamento_id?:string}):string|null {
  const t=projectDoseTemporalEvidence(row);
  return row.user_id&&row.person_id&&row.medicamento_id&&t.scheduledDay&&t.scheduledHour
    ?JSON.stringify([row.user_id,row.person_id,row.medicamento_id,t.scheduledDay,t.scheduledHour]):null;
}
export function countDocumentedRoutineSlots(rows:readonly (DoseTemporalInput & {user_id?:string;person_id?:string;medicamento_id?:string})[]):Map<string,number>{
  const counts=new Map<string,number>();
  for(const row of rows){const key=documentedRoutineSlotKey(row);if(key)counts.set(key,(counts.get(key)??0)+1);}
  return counts;
}
