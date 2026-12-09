import { db } from '@/lib/db';
import { medicationPending } from '@/lib/dose-premium/atomic-envelope';

export async function readMedicationQueueRows(scope: {user_id: string; person_id: string; medicationId: string}) {
 const key = [scope.user_id, scope.person_id, scope.medicationId];
 // Match medicationPending's exact selection, including malformed envelopes
 // whose table disagrees with the intended operation.
 const [medications, related] = await Promise.all([
  db.syncQueue.where('[payload.user_id+payload.person_id+payload.id]').equals(key)
   .and(row => row.table === 'medicamentos').toArray(),
  db.syncQueue.where('[payload.user_id+payload.person_id+payload.medicamento_id]').equals(key)
   .and(row => row.table !== 'medicamentos').toArray(),
 ]);
 return [...medications, ...related];
}

export async function readMedicationChain(scope: {user_id: string; person_id: string; medicationId: string}) {
 return medicationPending(await readMedicationQueueRows(scope), scope);
}
