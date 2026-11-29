import {CUTOVER_TABLES,cutoverCanonical,type CutoverLocal,type CutoverRows,type CutoverTable} from '@/lib/dose-premium/cutover-recovery';
import {MACRO02_R3_REMOTE_COLUMNS,exactMacro02ValueIdentity} from './cutover-storage-codec';
import {LEGACY_LOCAL_MEDICATION_FIELDS} from './cutover-legacy-representation';
import type {AuditItem} from './cutover-preflight-diagnostic';

type Row=Record<string,unknown>;
export const LEGACY_AUDIT_SHAPES=['ABSENT','UNDEFINED','NULL','EMPTY_TEXT','TEXT','BOOLEAN','NUMBER','EMPTY_ARRAY','ARRAY','EMPTY_OBJECT','OBJECT','OTHER'] as const;
type Shape=typeof LEGACY_AUDIT_SHAPES[number];
const shape=(row:Row,field:string):Shape=>{
 if(!Object.hasOwn(row,field))return 'ABSENT';
 const v=row[field];
 if(v===undefined)return 'UNDEFINED';if(v===null)return 'NULL';
 if(typeof v==='string')return v===''?'EMPTY_TEXT':'TEXT';
 if(typeof v==='boolean')return 'BOOLEAN';
 if(typeof v==='number')return 'NUMBER';
 if(Array.isArray(v))return v.length?'ARRAY':'EMPTY_ARRAY';
 if(typeof v==='object')return Object.keys(v).length?'OBJECT':'EMPTY_OBJECT';
 return 'OTHER';
};
const exactField=(a:Row,b:Row,k:string)=>Object.hasOwn(a,k)===Object.hasOwn(b,k)&&(!Object.hasOwn(a,k)||exactMacro02ValueIdentity(a[k])===exactMacro02ValueIdentity(b[k]));
const monitored:Partial<Record<CutoverTable,readonly string[]>>={
 doseLogs:['synced'],medicamentos:['catalog_snapshot','data_receita','estoque_horarios','proxima_renovacao','historico_dosagens','lembrete_receita_modo','tratamento_ids',...LEGACY_LOCAL_MEDICATION_FIELDS],
 renovacoes:['exige_nova_receita','a3_location_changes','document_id'],retiradas:['a3_location_changes','horario'],medicos:['a1_identity_revision'],farmacias:['is_sus'],tratamentos:['observacoes'],
};
const index=(rows:readonly Row[])=>new Map(rows.map(r=>[r.id,r]));
/** Aggregate, sanitized evidence; no IDs, nested paths, names, values or
 * clinical records leave the device. This never changes a blocker or ACK. */
export function auditLegacyCutoverEvidence(raw:CutoverLocal,remoteRaw:CutoverRows,local:CutoverLocal,remote:CutoverRows):AuditItem[]{
 const result:AuditItem[]=[];
 const note=(table:CutoverTable,field:string,category:string,detail?:string,side?:AuditItem['side'])=>{
  const old=result.find(i=>i.table===table&&i.field===field&&i.category===category&&i.detail===detail&&i.side===side);
  if(old)old.count++;else result.push({table,field,category,detail,side,count:1});
 };
 const localDocs=index(raw.rows.documents),remoteDocs=index(remoteRaw.documents);
 for(const table of CUTOVER_TABLES){
  if(table==='medicamento_tratamentos')continue;
  const remoteById=index(remoteRaw[table]),projectedLocal=index(local.rows[table]),projectedRemote=index(remote[table]);
  const known=new Set([...MACRO02_R3_REMOTE_COLUMNS[table].split(','),'synced','isDefault','visual_icon_expanded',...(table==='medicamentos'?LEGACY_LOCAL_MEDICATION_FIELDS:[])]);
  for(const row of raw.rows[table]){
   const peer=remoteById.get(row.id),a=projectedLocal.get(row.id),b=projectedRemote.get(row.id);
   if(table==='medicamentos'){
    const unknown=Object.keys(row).filter(k=>!known.has(k));
    if(unknown.length)note(table,'UNMAPPED','UNKNOWN_LOCAL_FIELD',undefined,'LOCAL');
    for(const k of LEGACY_LOCAL_MEDICATION_FIELDS)if(Object.hasOwn(row,k)&&a&&!Object.hasOwn(a,k))note(table,k,'LOCAL_METADATA_RETAINED',undefined,'LOCAL');
   }
   if(!peer||!a||!b)continue;
   for(const field of monitored[table]??[]){
    if(field==='synced'||field==='laboratorio_etiqueta'||field==='cid_id')continue;
    if(exactField(row,peer,field))continue;
    note(table,field,exactField(a,b,field)?'PROVEN_WIRE_EQUIVALENCE':'FIELD_SHAPE',shape(row,field)+'_TO_'+shape(peer,field));
   }
   if(table==='medicamentos'&&row.catalog_snapshot!=null&&peer.catalog_snapshot==null)note(table,'catalog_snapshot','CATALOG_REMOTE_ABSENT');
   if(table==='renovacoes'&&!exactField(row,peer,'document_id')){
    if(row.document_id!=null&&!localDocs.has(row.document_id))note(table,'document_id',remoteDocs.has(row.document_id)?'LOCAL_DOCUMENT_TARGET_REMOTE_PRESENT':'LOCAL_DOCUMENT_TARGET_NOT_IN_SNAPSHOT',undefined,'LOCAL');
    if(peer.document_id!=null&&remoteDocs.has(peer.document_id))note(table,'document_id','REMOTE_DOCUMENT_TARGET_PRESENT',undefined,'REMOTE');
   }
   if(table==='doseLogs'&&row.synced===false){
    const queue=raw.queue.some(q=>q.table==='doseLogs'&&(q.payload as Row|undefined)?.id===row.id);
    const factsEqual=cutoverCanonical({...a,synced:true})===cutoverCanonical({...b,synced:true});
    note(table,'synced',queue?'DOSE_PENDING_INTENT':factsEqual?'DOSE_REMOTE_FACT_PRESENT_NOT_ACK':'DOSE_FACT_CONFLICT',undefined,'LOCAL');
   }
  }
 }
 return result;
}
