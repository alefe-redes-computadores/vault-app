import type {CutoverTable} from '@/lib/dose-premium/cutover-recovery';

type Row=Record<string,unknown>;
// Field-specific wire equivalences, not a clinical migration. Sources:
// hooks/useSyncQueue.ts: syncMedico, syncFarmacia, syncTratamento,
// syncMedicamento, syncRenovacao, syncRetirada; the corresponding schema
// defaults and consumers. Never write this projection to Dexie or PG.
// Do not normalize a nonempty value, reorder arrays, or infer catalog facts.
export const LEGACY_LOCAL_MEDICATION_FIELDS=['cid_id','laboratorio_etiqueta'] as const;
export function projectLegacyRepresentation(table:CutoverTable,row:Row,origin:'local'|'remote'):Row{
 const out={...row};
 const absent=(key:string)=>out[key]===undefined||out[key]===null;
 const emptyText=(key:string)=>{if(out[key]==='')out[key]=null;};
 const defaultLocal=(key:string,value:unknown)=>{if(origin==='local'&&absent(key))out[key]=value;};
 const emptyList=(key:string)=>{if(absent(key))out[key]=[];};
 if(table==='medicamentos'){
  // The Legacy serializer emits null for an empty date, [] for absent
  // schedule/history, and automatico for an unselected reminder mode.
  emptyText('data_receita');emptyText('proxima_renovacao');
  emptyList('estoque_horarios');emptyList('historico_dosagens');
  if(origin==='local'&&(absent('lembrete_receita_modo')||out.lembrete_receita_modo===''))out.lembrete_receita_modo='automatico';
  // The independent relation query is the authority. Empty local
  // projection equals an empty join set, NOT a nonempty join set.
  if(origin==='local')emptyList('tratamento_ids');
  // Existing residual/compound metadata contracts explicitly designate
  // these two keys local-only. The typed backup retains them verbatim.
  // cid_id may be omitted from comparison ONLY if redundant with cid_ids
  // (or absent); a nonrepresented clinical association stays a blocker.
  if(origin==='local'){
   if(absent('cid_id')||(typeof out.cid_id==='string'&&out.cid_id.length>0&&Array.isArray(out.cid_ids)&&out.cid_ids.includes(out.cid_id)))delete out.cid_id;
   if(absent('laboratorio_etiqueta')||typeof out.laboratorio_etiqueta==='string')delete out.laboratorio_etiqueta;
  }
 }
 if(table==='renovacoes'||table==='retiradas'){
  defaultLocal('a3_location_changes',[]);
  // Both ordinary serializers emit false for absent flag; consumers
  // interpret it as "not recorded as required", never a prescription.
  // Preserve true and invalid values; exact backup retains null vs false.
  if(absent('exige_nova_receita'))out.exige_nova_receita=false;
 }
 if(table==='retiradas'){
  // PostgreSQL time without time zone may append zero seconds/fraction.
  // Only a valid exact minute is equivalent. No truncation of actual time.
  if(typeof out.horario==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d:00(?:\.0{1,6})?$/.test(out.horario))out.horario=out.horario.slice(0,5);
 }
 if(table==='medicos')defaultLocal('a1_identity_revision',0);
 if(table==='farmacias')defaultLocal('is_sus',false);
 if(table==='tratamentos')emptyText('observacoes');
 return out;
}
