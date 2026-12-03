import { sameClinicalInstant } from "@/lib/dose-premium/compatibility";
import { cycleIdentity, explicitStockUnit } from "@/lib/dose-premium/stock-cycle";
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


/** Equal-revision hydration can backfill a missing local cycle from the
 * canonical remote medication. A local cycle is never replaced here. */
export function equalVersionStockCycleAdoption(
  local: Record<string, unknown>,
  remote: Record<string, unknown>,
): {estoque_ciclo_id:string;macro02_stock_managed:true}|null {
  const cycle=cycleIdentity(remote.estoque_ciclo_id);
  const localUnit=explicitStockUnit(local.estoque_unidade_medida);
  if(!cycle||local.estoque_ciclo_id!=null||remote.macro02_stock_managed!==true||
    typeof local.id!=="string"||!local.id||local.id!==remote.id||
    typeof local.user_id!=="string"||!local.user_id||local.user_id!==remote.user_id||
    typeof local.person_id!=="string"||!local.person_id||local.person_id!==remote.person_id||
    typeof local.updated_at!=="string"||typeof remote.updated_at!=="string"||
    !sameClinicalInstant(local.updated_at,remote.updated_at)||
    typeof remote.estoque_quantidade!=="number"||!Number.isFinite(remote.estoque_quantidade)||remote.estoque_quantidade<0||
    !localUnit||localUnit!==explicitStockUnit(remote.estoque_unidade_medida))return null;
  const unchanged=['estoque_quantidade','estoque_data_referencia','estoque_gotas_por_ml','estoque_ml_total','estoque_unidade_por_dose']
    .every(field=>(local[field]??null)===(remote[field]??null));
  return unchanged?{estoque_ciclo_id:cycle,macro02_stock_managed:true}:null;
}
