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

/** Read-only projection of exactly the same medicationQueueMatches domain
 * for a set of visible medications. Do not use this for account-wide
 * metadata protection, generation or final clinical queue validation.
 */
export async function readMedicationQueueRowsMany(scope:{user_id:string;person_id:string},medicationIds:readonly string[]){
 const ids=[...new Set(medicationIds)];
 if(!scope.user_id||!scope.person_id||ids.some(id=>!id))throw Error('Contexto de medicamentos inválido.');
 if(!ids.length)return [];
 const keys=ids.map(id=>[scope.user_id,scope.person_id,id]);
 const [medications,related]=await Promise.all([
  db.syncQueue.where('[payload.user_id+payload.person_id+payload.id]').anyOf(keys).and(row=>row.table==='medicamentos').toArray(),
  db.syncQueue.where('[payload.user_id+payload.person_id+payload.medicamento_id]').anyOf(keys).and(row=>row.table!=='medicamentos').toArray(),
 ]);
 return [...medications,...related];
}
