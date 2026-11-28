// lib/sync/medication-pull-links.ts
/** Preserve the local projection while the independent relation query runs.
 * The residual and compound metadata contracts declare cid_id and
 * laboratorio_etiqueta local-only. A newer remote row must not erase them.
 * A stale cid_id remains available for explicit review; it is not a
 * grant to synthesize or update the clinical cid_ids association. */
export function preserveMedicationTreatmentLinks(
  remote: Record<string, unknown>,
  local?: Record<string, unknown>,
): Record<string, unknown> {
  if (
    !local || typeof remote.user_id !== 'string' || !remote.user_id ||
    typeof remote.person_id !== 'string' || !remote.person_id ||
    remote.user_id !== local.user_id || remote.person_id !== local.person_id ||
    typeof remote.id!=='string' || remote.id!==local.id
  ) return { ...remote };

  const next={ ...remote };
  if(Array.isArray(local.tratamento_ids))next.tratamento_ids=[...local.tratamento_ids];
  for(const key of ['cid_id','laboratorio_etiqueta'] as const){
    if(Object.hasOwn(local,key))next[key]=local[key];
  }
  return next;
}
