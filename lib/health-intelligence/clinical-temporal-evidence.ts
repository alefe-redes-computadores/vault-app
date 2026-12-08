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
