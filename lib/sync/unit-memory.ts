import { db } from "@/lib/db";
import { getLocalFirstAuthUser } from "@/lib/supabase/local-auth";
import { medicamentosRepository } from "@/lib/repositories/medicamentos";
import { medicationPending } from "@/lib/dose-premium/atomic-envelope";
import {
  administrationPresentation,
  clearPendingHabitualUnitSync,
  readPendingHabitualUnitSync,
  sameAdministrationPresentation,
} from "@/lib/dose-premium/home-review";

let activeFlush: Promise<void> | null = null;

/**
 * HF04: opportunistically persist a confirmed unit to the canonical medication
 * record once no coupled atomic dose/stock operation is pending for that med.
 * Never infers quantity and never forces migration on explicit removal.
 */
export async function flushPendingHabitualUnitSync(userId?: string, personId?: string): Promise<void> {
  if (typeof window === "undefined") return;
  if (activeFlush) return activeFlush;

  const task = (async () => {
    let resolvedUserId = userId;
    if (!resolvedUserId) {
      const { data } = await getLocalFirstAuthUser();
      resolvedUserId = data.user?.id;
    }
    if (!resolvedUserId) return;

    const entries = readPendingHabitualUnitSync(resolvedUserId, personId, window.localStorage);
    if (!entries.length) return;

    const queue = await db.syncQueue.toArray();
    for (const entry of entries) {
      try {
        const med = await db.medicamentos.get(entry.medicamento_id);
        if (!med || med.user_id !== entry.user_id || med.person_id !== entry.person_id) {
          clearPendingHabitualUnitSync(entry.medicamento_id, entry.user_id, entry.person_id, window.localStorage);
          continue;
        }
        const existingHabit = med.contexto_clinico_m1?.dose_habitual_r02;
        if (existingHabit !== undefined) {
          clearPendingHabitualUnitSync(entry.medicamento_id, entry.user_id, entry.person_id, window.localStorage);
          continue;
        }
        const livePresentation = administrationPresentation(med);
        if (!livePresentation[0] || !livePresentation[1] || !sameAdministrationPresentation(livePresentation, entry.presentation)) {
          clearPendingHabitualUnitSync(entry.medicamento_id, entry.user_id, entry.person_id, window.localStorage);
          continue;
        }
        if (medicationPending(queue, { user_id: med.user_id, person_id: med.person_id, medicationId: med.id! }).length > 0) {
          continue;
        }
        await medicamentosRepository.saveHabitualDoseUnit(
          med.id!,
          med.person_id,
          livePresentation,
          entry.unit,
          true
        );
        clearPendingHabitualUnitSync(entry.medicamento_id, entry.user_id, entry.person_id, window.localStorage);
      } catch {
        // Leave queued for a subsequent safe idle pass if an atomic operation or race appeared.
      }
    }
  })().finally(() => {
    activeFlush = null;
  });

  activeFlush = task;
  return task;
}
