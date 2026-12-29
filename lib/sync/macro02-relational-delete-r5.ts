import {db} from '@/lib/db';
import {prepareMacro02ClinicalWrite} from '@/lib/sync/macro02-authority';
import {runMacro02ResidualWrite} from './macro02-residual-write';
import {enfileirarOperacao} from '@/lib/sync/enfileirarOperacao';
import {RESIDUAL_TABLES} from '@/lib/dose-premium/cutover-metadata-batch';
import type {ClinicalWriteAuthority} from '@/lib/dose-premium/dormant-release-authority';

export const RELATIONAL_CLINICAL_STORES=[...RESIDUAL_TABLES,'persons'] as const;
type Field='local_id'|'medico_id'|'farmacia_id'|'hospital_id';
const preserved=()=>Error('Este cadastro possui vínculos clínicos que precisam ser preservados. Nenhum registro foi alterado.');
async function references(uid:string,field:Field,id:string){
 const [allM,allR,allW]=await Promise.all([
  db.medicamentos.where('user_id').equals(uid).toArray(),
  db.renovacoes.where('user_id').equals(uid).toArray(),
  db.retiradas.where('user_id').equals(uid).toArray(),
 ]);
 const medications=allM.filter(r=>r[field]===id);
 const prescriptions=allR.filter(r=>r[field]===id);
 const historical=allW.some(r=>r[field]===id)||field==='medico_id'&&allM.some(r=>r.medico_descontinuacao_id===id);
 return {medications,prescriptions,historical};
}
const hasReferences=(r:Awaited<ReturnType<typeof references>>)=>r.historical||r.medications.length>0||r.prescriptions.length>0;
export async function prepareRelationalClinicalDeleteR5(uid:string,field:Field,id:string){
 const rows=await references(uid,field,id);
 return hasReferences(rows)?prepareMacro02ClinicalWrite(uid):null;
}
/** Called inside the original relational transaction before the parent and
 * ordinary dependency changes. The existing writer retains all queue,
 * person, clinical-fact and server CAS protections. Unsupported historical
 * and multi-scope cases fail atomically rather than generating a deadlock. */
export async function stageRelationalClinicalDeleteR5(authority:ClinicalWriteAuthority|null,uid:string,field:Field,id:string,now:string){
 const refs=await references(uid,field,id);
 if(!hasReferences(refs))return;
 if(!authority)throw Error('Os vínculos mudaram. Confira antes de excluir.');
 const {medications,prescriptions,historical}=refs;
 for(const row of [...medications,...prescriptions]){
  if(!row.id||!row.person_id||row.user_id!==uid)throw preserved();
  const person=await db.persons.get(row.person_id);
  if(!person||person.user_id!==uid)throw preserved();
 }
 if(authority.writer==='premium'){
  const persons=new Set([...medications,...prescriptions].map(r=>r.person_id));
  // Existing metadata policy does not permit erasing historical acquisition
  // links, cross-person batches, or multiple primary prescription edits.
  if(historical||persons.size>1||prescriptions.length>1||prescriptions.length>0&&medications.length>0||
    prescriptions.some(r=>[r.data_aquisicao,r.tipo_aquisicao,r.quantidade,r.preco,r.lote,r.validade_produto].some(v=>v!=null)))throw preserved();
 }
 await runMacro02ResidualWrite(authority,uid,[db.medicamentos,db.renovacoes,db.persons,db.syncQueue],async()=>{
  for(const r of medications){
   const next={...r,[field]:undefined,updated_at:now,synced:false};
   await db.medicamentos.put(next);
   await enfileirarOperacao('medicamentos','update',next,{dispatchSync:false});
  }
  for(const r of prescriptions){
   const next={...r,[field]:undefined,updated_at:now,synced:false};
   await db.renovacoes.put(next);
   await enfileirarOperacao('renovacoes','update',next,{dispatchSync:false});
  }
 },prescriptions.length?'prescription-edit':'medication-metadata');
}
