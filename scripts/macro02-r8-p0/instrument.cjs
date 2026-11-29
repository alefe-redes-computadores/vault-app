'use strict';
// Byte-pinned source transformation only in the laboratory loader / standalone probe.
// The original implementation is never changed on disk or deployed.
const assert=require('node:assert/strict');
function one(s,a,b){assert.equal(s.split(a).length,2,'source anchor changed: '+a.slice(0,90));return s.replace(a,()=>b);}
function instrument(file,s){
 file=file.replace(/\\/g,'/');
 if(file.endsWith('/lib/dose-premium/cutover-legacy-reconcile.ts')){
  s="import {note,gate} from '@/scripts/macro02-r8-p0/trace-state';\nimport {CUTOVER_TABLES} from './cutover-recovery';\nimport {MACRO02_R3_REMOTE_COLUMNS} from './cutover-storage-codec';\nimport {LEGACY_LOCAL_MEDICATION_FIELDS} from './cutover-legacy-representation';\n"+s;
  s=one(s,"  for(const m of local.rows.medicamentos){","  for(const m of local.rows.medicamentos){");
  s=one(s,"   if(!peer||!original||!uuid(m.id)||!uuid(m.person_id)||m.synced!==true||peer.user_id!==uid||peer.person_id!==m.person_id||peer.catalog_snapshot!==null\n    ||!validInstant(m.updated_at)||!sameClinicalInstant(m.updated_at,peer.updated_at)||!validLegacyCatalogEnvelope(m,snapshot)||!sameMacro02JsonbWire(original.catalog_snapshot,snapshot))continue;",
   "   const material=snapshot!=null&&(!peer||peer.catalog_snapshot===null);if(material)note('CATALOG_MATERIAL');\n   if(gate('CATALOG_NO_PEER',!peer,material)||gate('CATALOG_NO_LOCAL_RAW',!original,material)||gate('CATALOG_ID',!uuid(m.id),material)||gate('CATALOG_PERSON',!uuid(m.person_id),material)||gate('CATALOG_LOCAL_MARKER',m.synced!==true,material)||gate('CATALOG_ACCOUNT',peer.user_id!==uid,material)||gate('CATALOG_PERSON_MISMATCH',peer.person_id!==m.person_id,material)||gate('CATALOG_REMOTE_PRESENT',peer.catalog_snapshot!==null,material)||gate('CATALOG_INVALID_INSTANT',!validInstant(m.updated_at),material)||gate('CATALOG_VERSION_MISMATCH',!sameClinicalInstant(m.updated_at,peer.updated_at),material)||gate('CATALOG_VALIDATOR_REJECTED',!validLegacyCatalogEnvelope(m,snapshot),material)||gate('CATALOG_WIRE_MISMATCH',!sameMacro02JsonbWire(original.catalog_snapshot,snapshot),material))continue;");
  s=one(s,"   items.push({kind:'catalog',expected:peer,snapshot});","   note('PROPOSED_CATALOG');items.push({kind:'catalog',expected:peer,snapshot});");
  s=one(s,"   if(!candidateIds.has(String(r.id))||!uuid(r.document_id)||known.has('document:'+r.id))continue;",
   "   const material=r.document_id!=null&&!local.rows.documents.some(d=>d.id===r.document_id);if(material)note('DOCUMENT_MATERIAL');\n   if(gate('DOCUMENT_NOT_CANDIDATE',!candidateIds.has(String(r.id)),material)||gate('DOCUMENT_INVALID_REFERENCE',!uuid(r.document_id),material)||gate('DOCUMENT_ALREADY_ARCHIVED',known.has('document:'+r.id),material))continue;");
  s=one(s,"   if(!peer||peer.document_id!==null||peer.user_id!==uid||peer.person_id!==r.person_id||peer.medicamento_id!==r.medicamento_id||!validInstant(r.updated_at)||!sameClinicalInstant(r.updated_at,peer.updated_at))continue;",
   "   if(gate('DOCUMENT_NO_PEER',!peer,material)||gate('DOCUMENT_REMOTE_REFERENCE_PRESENT',peer.document_id!==null,material)||gate('DOCUMENT_ACCOUNT',peer.user_id!==uid,material)||gate('DOCUMENT_PERSON',peer.person_id!==r.person_id,material)||gate('DOCUMENT_MEDICATION',peer.medicamento_id!==r.medicamento_id,material)||gate('DOCUMENT_INVALID_INSTANT',!validInstant(r.updated_at),material)||gate('DOCUMENT_VERSION_MISMATCH',!sameClinicalInstant(r.updated_at,peer.updated_at),material))continue;");
  s=one(s,"   if(local.rows.documents.some(d=>d.id===r.document_id)||remote.documents.some(d=>d.id===r.document_id))continue;",
   "   if(gate('DOCUMENT_LOCAL_TARGET_PRESENT',local.rows.documents.some(d=>d.id===r.document_id),material)||gate('DOCUMENT_REMOTE_TARGET_PRESENT',remote.documents.some(d=>d.id===r.document_id),material))continue;");
  s=one(s,"proposed.push(proof);items.push({kind:'document'","proposed.push(proof);note('PROPOSED_DOCUMENT');items.push({kind:'document'");
  s=one(s,"   if(r.synced!==false||!candidateIds.has(String(r.id))||known.has('dose:'+r.id))continue;",
   "   const material=r.synced===false;if(material)note('DOSE_MATERIAL');\n   if(r.synced!==false||gate('DOSE_NOT_CANDIDATE',!candidateIds.has(String(r.id)),material)||gate('DOSE_ALREADY_ARCHIVED',known.has('dose:'+r.id),material))continue;");
  s=one(s,"   if(!peer||peer.synced!==null||peer.estoque_movimento!==null||peer.user_id!==uid||peer.person_id!==r.person_id||peer.medicamento_id!==r.medicamento_id||!validInstant(r.updated_at)||!sameClinicalInstant(r.updated_at,peer.updated_at))continue;",
   "   if(gate('DOSE_NO_PEER',!peer,material)||gate('DOSE_REMOTE_MARKER_NON_NULL',peer.synced!==null,material)||gate('DOSE_REMOTE_STOCK_PRESENT',peer.estoque_movimento!==null,material)||gate('DOSE_ACCOUNT',peer.user_id!==uid,material)||gate('DOSE_PERSON',peer.person_id!==r.person_id,material)||gate('DOSE_MEDICATION',peer.medicamento_id!==r.medicamento_id,material)||gate('DOSE_INVALID_INSTANT',!validInstant(r.updated_at),material)||gate('DOSE_VERSION_MISMATCH',!sameClinicalInstant(r.updated_at,peer.updated_at),material))continue;");
  s=one(s,"proposed.push(proof);items.push({kind:'dose'","proposed.push(proof);note('PROPOSED_DOSE');items.push({kind:'dose'");
  s=one(s," const expectedRemote:CutoverRows="," if(local.queue.length||local.omitted_unowned_count||local.unscoped_rows_count||local.external_dependency_queue_count)note('QUEUE_OR_SCOPE_BLOCK');\n const expectedRemote:CutoverRows=");
  s=one(s," const preview=previewMacro02UnfencedComparison(normalizeMacro02RemoteForComparison({rows:expectedRemote}).rows,local,undefined,proposed);",
   " const fields=Object.fromEntries(CUTOVER_TABLES.map(t=>[t,[...MACRO02_R3_REMOTE_COLUMNS[t].split(','),'synced','isDefault','visual_icon_expanded',...(t==='medicamentos'?LEGACY_LOCAL_MEDICATION_FIELDS:[])]]));\n const preview=previewMacro02UnfencedComparison(normalizeMacro02RemoteForComparison({rows:expectedRemote}).rows,local,fields,proposed);");
  s=one(s," if(preview.blockers.length||expectedHistory<archiveCount||items.length>1000)return",
   " note('PROPOSED_TOTAL',items.length);note('PROPOSED_ARCHIVE',archiveCount);note('QUALIFIED_HISTORY',expectedHistory);\n if(preview.blockers.length)note('REJECT_HYPOTHETICAL_BLOCKERS');if(expectedHistory<archiveCount)note('REJECT_HISTORY_UNQUALIFIED');if(items.length>1000)note('REJECT_BATCH_SIZE');\n if(preview.blockers.length||expectedHistory<archiveCount||items.length>1000)return");
 }
 if(file.endsWith('/lib/dose-premium/cutover-historical-evidence.ts')){
  s="import {note,gate} from '@/scripts/macro02-r8-p0/trace-state';\n"+s;
  s=one(s,"if(!b||!own(b,p.user_id,p.person_id)||b.medicamento_id!==p.medication_id||!same(b,p.remote_preimage))continue;",
   "if(gate('HISTORY_REMOTE_MISSING',!b)||gate('HISTORY_REMOTE_SCOPE',!own(b,p.user_id,p.person_id))||gate('HISTORY_REMOTE_MEDICATION',b.medicamento_id!==p.medication_id)||gate('HISTORY_REMOTE_PREIMAGE',!same(b,p.remote_preimage)))continue;");
  s=one(s,"if(a&&(!own(a,p.user_id,p.person_id)||a.medicamento_id!==p.medication_id))continue;",
   "if(a&&(gate('HISTORY_LOCAL_SCOPE',!own(a,p.user_id,p.person_id))||gate('HISTORY_LOCAL_MEDICATION',a.medicamento_id!==p.medication_id)))continue;");
  s=one(s,"if(p.classification!=='legacy_document_reference_unavailable'||!uuid(p.reference_id)||b.document_id!==null||!independentRenewal(remote,b,p.reference_id))continue;",
   "if(gate('H_DOCUMENT_CLASSIFICATION',p.classification!=='legacy_document_reference_unavailable')||gate('H_DOCUMENT_REFERENCE',!uuid(p.reference_id))||gate('H_DOCUMENT_REMOTE_NOT_NULL',b.document_id!==null)||gate('H_DOCUMENT_REMOTE_NOT_INDEPENDENT',!independentRenewal(remote,b,p.reference_id)))continue;");
  s=one(s,"if(!a){continue;}","if(!a){note('H_DOCUMENT_LOCAL_MISSING');continue;}");
  s=one(s,"if(a.document_id!==p.reference_id||a.synced!==true||!independentRenewal(local.rows,a,p.reference_id)||!same(omit(a,'document_id'),omit(b,'document_id')))continue;",
   "if(gate('H_DOCUMENT_LOCAL_REFERENCE',a.document_id!==p.reference_id)||gate('H_DOCUMENT_LOCAL_MARKER',a.synced!==true)||gate('H_DOCUMENT_LOCAL_NOT_INDEPENDENT',!independentRenewal(local.rows,a,p.reference_id))||gate('H_DOCUMENT_OTHER_FACTS_DIFFER',!same(omit(a,'document_id'),omit(b,'document_id'))))continue;");
  s=one(s,"if(p.classification!=='legacy_fact_observed_no_ack_stock_unknown'||p.reference_id!==null||!historicalDose(remote,b))continue;",
   "if(gate('H_DOSE_CLASSIFICATION',p.classification!=='legacy_fact_observed_no_ack_stock_unknown')||gate('H_DOSE_REFERENCE',p.reference_id!==null)||gate('H_DOSE_REMOTE_NOT_HISTORICAL',!historicalDose(remote,b)))continue;");
  s=one(s,"if(!a||a.synced!==false||!historicalDose(local.rows,a)||!same(omit(a,'synced'),omit(b,'synced')))continue;",
   "if(gate('H_DOSE_LOCAL_MISSING',!a)||gate('H_DOSE_LOCAL_MARKER',a.synced!==false)||gate('H_DOSE_LOCAL_NOT_HISTORICAL',!historicalDose(local.rows,a))||gate('H_DOSE_OTHER_FACTS_DIFFER',!same(omit(a,'synced'),omit(b,'synced'))))continue;");
  s=one(s,"if(!verifyDoseSnapshotAck(a as unknown as DoseSnapshot,b as unknown as DoseSnapshot))continue;",
   "if(gate('H_DOSE_FACT_VALIDATOR',!verifyDoseSnapshotAck(a as unknown as DoseSnapshot,b as unknown as DoseSnapshot)))continue;");
  s=one(s,"if(rows.documents.some(x=>x.id===reference))return false;","if(rows.documents.some(x=>x.id===reference)){note('H_RENEWAL_DOCUMENT_TARGET_EXISTS');return false;}");
  s=one(s,"if(contains(r,reference)&&!(t==='renovacoes'&&r.document_id===reference&&own(r,uid,pid)))return false;",
   "if(contains(r,reference)&&!(t==='renovacoes'&&r.document_id===reference&&own(r,uid,pid))){note('H_RENEWAL_OTHER_DOCUMENT_REFERENCE');return false;}");
  s=one(s,"if(t==='a1_prescription_links'&&(r.renovacao_anterior_id===rid||r.renovacao_atual_id===rid)&&r.deleted_at==null)return false;",
   "if(t==='a1_prescription_links'&&(r.renovacao_anterior_id===rid||r.renovacao_atual_id===rid)&&r.deleted_at==null){note('H_RENEWAL_ACTIVE_PRESCRIPTION_LINK');return false;}");
  s=one(s,"if(t==='retiradas'&&(r.renovacao_origem_id===rid||r.renovacao_realizada_id===rid)&&!['realizada','cancelada'].includes(String(r.status)))return false;",
   "if(t==='retiradas'&&(r.renovacao_origem_id===rid||r.renovacao_realizada_id===rid)&&!['realizada','cancelada'].includes(String(r.status))){note('H_RENEWAL_ACTIVE_WITHDRAWAL');return false;}");
  s=one(s,"if(!med&&((['doseLogs','fornecimento_itens','retiradas','a1_prescription_links'] as string[]).includes(t)&&r.medicamento_id===mid))return false;",
   "if(!med&&((['doseLogs','fornecimento_itens','retiradas','a1_prescription_links'] as string[]).includes(t)&&r.medicamento_id===mid)){note('H_RENEWAL_DETACHED_OPERATION');return false;}");
  s=one(s,"if(!((validInstant(dose.tomado_em)&&dose.ignorado_em==null)||(validInstant(dose.ignorado_em)&&dose.tomado_em==null)))return false;",
   "if(!((validInstant(dose.tomado_em)&&dose.ignorado_em==null)||(validInstant(dose.ignorado_em)&&dose.tomado_em==null))){note('H_DOSE_TERMINAL_FACT_REQUIRED');return false;}");
  s=one(s,"if(rows.doseLogs.some(d=>d.id!==dose.id&&d.user_id===uid&&d.person_id===pid&&d.medicamento_id===dose.medicamento_id&&d.data===dose.data&&d.horario===dose.horario))return false;",
   "if(rows.doseLogs.some(d=>d.id!==dose.id&&d.user_id===uid&&d.person_id===pid&&d.medicamento_id===dose.medicamento_id&&d.data===dose.data&&d.horario===dose.horario)){note('H_DOSE_DUPLICATE_SLOT');return false;}");
  s=one(s,"return verifyDoseSnapshotAck(dose as unknown as DoseSnapshot,dose as unknown as DoseSnapshot);",
   "const valid=verifyDoseSnapshotAck(dose as unknown as DoseSnapshot,dose as unknown as DoseSnapshot);if(!valid)note('H_DOSE_SELF_VALIDATOR');return valid;");
 }
 if(file.endsWith('/lib/diagnostics/macro02-evidence/collect.ts')){
  s="import {auditR8Plan} from '@/scripts/macro02-r8-p0/probe';\nimport {legacyHistoryCandidateIds} from '@/lib/dose-premium/cutover-historical-evidence';\nimport {parseLegacyHistoryProofs} from '@/lib/dose-premium/cutover-legacy-reconcile';\n"+s;
  s=s.replaceAll("from './cutover-storage-codec'","from '@/lib/dose-premium/cutover-storage-codec'").replaceAll("from './cutover-legacy-diagnostic'","from '@/lib/dose-premium/cutover-legacy-diagnostic'").replaceAll("from './cutover-preflight-diagnostic'","from '@/lib/dose-premium/cutover-preflight-diagnostic'");
  s=one(s,"   const backup=await privateStatus(start.uid,first,guard),last=await capture(db,start.uid,guard);",
   "   const ids=legacyHistoryCandidateIds(normalizeMacro02LocalForComparison(first));if(ids.length>1000)return stop('INCOMPLETE');let history:ReturnType<typeof parseLegacyHistoryProofs>=[];\n   if(ids.length){guard();const response=await fetch(API+'/rest/v1/rpc/vault_macro02_read_legacy_evidence_r8',{method:'POST',signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{apikey:VAULT_PUBLIC_KEY,Authorization:'Bearer '+start.token,'Content-Type':'application/json'},body:JSON.stringify({p_ids:[...new Set(ids)].sort()})});guard();if(!response.ok)return stop('REMOTE_READ');history=parseLegacyHistoryProofs(await response.json(),start.uid,ids);guard();}\n   const backup=await privateStatus(start.uid,first,guard),last=await capture(db,start.uid,guard);");
  s=one(s,"return {format:'VAULT-M02-2247-EVIDENCE-R1',coverage:'stable_owner_scoped_local_and_authenticated_remote_read',activationAuthorized:false,backup,",
   "return {format:'VAULT-M02-R8-P0-TRACE-R1',coverage:'stable_owner_scoped_local_and_authenticated_remote_read',activationAuthorized:false,allowsWrite:false,backup,planAudit:auditR8Plan(first,remoteFirst,history),");
  s=s.replaceAll("format:'VAULT-M02-2247-EVIDENCE-R1'","format:'VAULT-M02-R8-P0-TRACE-R1'");
  s+="\nexport async function runP0Probe(consent:string){if(consent!=='SOMENTE_LEITURA_R8_P0'||document.getElementById('vault-eruda-script')||(globalThis as any).eruda)return 'VAULT_M02_P0 CONSENT_OR_TRUSTED_CONSOLE_REQUIRED';const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),120000);try{return await collectMacro02Evidence(session().uid,controller.signal);}catch{return 'VAULT_M02_P0 INCOMPLETE';}finally{clearTimeout(timeout);}}\n";
 }
 return s;
}
module.exports={instrument};
