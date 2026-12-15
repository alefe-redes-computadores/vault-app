import {db} from '@/lib/db';
import {supabase} from '@/lib/supabase/client';
import {readMacro02EnrollmentR5} from './macro02-enrollment-r5';
import {readMacro02AuthorityQueue} from './macro02-authority-queue';
import {runPullReadWithDeadline} from './pull-request-deadline';
import {createMacro02AuthChangeFilter} from '@/lib/dose-premium/cutover-auth-lifecycle';
import {parseMacro02DeviceR5} from '@/lib/dose-premium/cutover-device-authority-r5';
import {partitionIsolatedRegistrationR5} from '@/lib/dose-premium/cutover-isolated-dose-r5';
import {countMacro02ActivePending} from '@/lib/dose-premium/cutover-active-queue-r5';
import {cutoverCanonical} from '@/lib/dose-premium/cutover-recovery';
import {exactMacro02ValueIdentity,MACRO02_R3_REMOTE_COLUMNS} from '@/lib/dose-premium/cutover-storage-codec';
import {residualMetadataQueueKey} from '@/lib/dose-premium/cutover-metadata-batch';
import {planLegacyMedicationRecoveryR5,LEGACY_RECOVERY_ARCHIVE,LegacyPostimageDifferenceR5,type LegacyRelationField} from '@/lib/dose-premium/legacy-medication-recovery-r5';
import type {SyncQueueItem} from '@/lib/types';
import {queuedDocumentReferenceRX04} from '@/lib/dose-premium/rx04-current-pointer';
import {LEGACY_DATE_FIELDS,type LegacyDateChoiceR5,type LegacyDateEvidenceR5,type LegacyDocumentEvidenceR5} from '@/lib/dose-premium/legacy-medication-recovery-r5';

const markerTable='macro02_device_enrollment';
const fail=(category='scope'):never=>{throw Error('M02_LEGACY_UPDATE_REVIEW_REQUIRED:'+category);};
/** Finite category-only presentation, never raw server errors or clinical values. */
export function legacyReviewFailureR5(error:unknown){
 const key=error instanceof Error?error.message:'';
 const labels:Record<string,string>={'M02_LEGACY_UPDATE_REVIEW_REQUIRED:scope':'O vínculo do registro não foi comprovado.','M02_LEGACY_UPDATE_REVIEW_REQUIRED:local-state':'O estado local de confirmação não corresponde ao envio.','M02_LEGACY_UPDATE_REVIEW_REQUIRED:postimage':'O cadastro local mudou depois do envio preservado.','M02_LEGACY_UPDATE_REVIEW_REQUIRED:postimage-revision':'Não foi possível comprovar a ordem das versões do cadastro.','M02_LEGACY_UPDATE_REVIEW_REQUIRED:postimage-local-only':'Há uma diferença em informações mantidas neste aparelho.','M02_LEGACY_UPDATE_REVIEW_REQUIRED:postimage-factual':'A versão anterior e a atual têm diferenças além dos vínculos cadastrais.','M02_LEGACY_UPDATE_REVIEW_REQUIRED:representation':'As cópias usam formatos diferentes.','M02_RESIDUAL_UNMAPPED_COLUMN':'O cadastro contém campos ainda não conciliados.','M02_LEGACY_UPDATE_REVIEW_REQUIRED:revision':'A revisão das cópias não permite concluir esta alteração.','M02_LEGACY_UPDATE_REVIEW_REQUIRED:clinical-difference':'Há diferenças além dos vínculos cadastrais.','M02_LEGACY_UPDATE_REVIEW_REQUIRED:reference':'Um vínculo não pôde ser conferido.','M02_LEGACY_UPDATE_REVIEW_REQUIRED:remote':'A leitura da cópia na nuvem não foi confirmada.','M02_LEGACY_UPDATE_SESSION':'A sessão mudou durante a conferência.'};
 if(key==='M02_LEGACY_UPDATE_REVIEW_REQUIRED:document-current-conflict'||key==='M02_LEGACY_UPDATE_REVIEW_REQUIRED:document-evidence')return 'O vínculo documental atual ainda exige conferência. Nenhum envio foi descartado.';
 const summary=labels[key]??'A recuperação não pôde ser comprovada nesta sessão.';
 return error instanceof LegacyPostimageDifferenceR5&&error.fields.length?summary+' Campos: '+error.fields.map(f=>f.field+' ('+f.kind+')').join(', ')+'.':summary;
}
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const hash=async(value:unknown)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(exactMacro02ValueIdentity(value)))),b=>b.toString(16).padStart(2,'0')).join('');
type ReviewLine={label:string;cloud:string;local:string;previous?:string};
export type LegacyMedicationReviewR5=Readonly<{uid:string;operationId:string;fingerprint:string;title:string;person:string;lines:readonly ReviewLine[];dateConflict?:boolean;dependencyNotice?:string}>;

async function capture(uid:string){
 const marker=parseMacro02DeviceR5(await db.table(markerTable).get(uid),uid);
 if(!marker)return fail();
 const all=await readMacro02AuthorityQueue();
 const conflict=partitionIsolatedRegistrationR5(all,uid,marker.epoch);
 if(!conflict)return fail();
 const rows=all.filter(q=>q.payload.user_id===uid);
 const item=rows.find(q=>q.table==='medicamentos'&&q.payload.id===conflict.medicationId);
 if(!item?.id||typeof item.payload.id!=='string'||typeof item.payload.person_id!=='string')return fail();
 // Bind the preview and staging CAS to every coexisting atomic intent.
 const siblings=rows.filter(q=>q!==item).map(q=>exactMacro02ValueIdentity(q)).sort();
 const row=await db.medicamentos.get(item.payload.id),person=await db.persons.get(item.payload.person_id);
 if(!row||!person||person.user_id!==uid)return fail();
 const oldDocument=item.payload.document_id;
 const documentCheck=typeof oldDocument==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(oldDocument)&&row.document_id==null?{
  documentId:oldDocument,localDocumentAbsent:!await db.documents.get(oldDocument),
  localPrescriptionReferenceAbsent:!(await db.renovacoes.where('document_id').equals(oldDocument).count())&&!(row.data_receita&&(await db.renovacoes.where('medicamento_id').equals(row.id!).filter(rx=>rx.user_id===uid&&rx.person_id===person.id&&rx.data===row.data_receita&&rx.document_id!=null).count())),
  pendingReferenceAbsent:!(await db.syncQueue.toArray()).some(q=>q.id!==item.id&&(q.chave==='documents:'+oldDocument||queuedDocumentReferenceRX04(q.payload,oldDocument))),
 }:undefined;
 const scoped=(r:{user_id?:string;person_id?:string})=>r.user_id===uid&&r.person_id===person.id;
 const sorted=(rows:unknown[])=> (rows as Record<string,unknown>[]).slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
 const localDependencies=documentCheck?{
  localPrescriptions:sorted(await db.renovacoes.where('medicamento_id').equals(row.id!).filter(scoped).toArray()),
  localWithdrawals:sorted(await db.retiradas.where('medicamento_id').equals(row.id!).filter(scoped).toArray()),
 }:undefined;
 return {item,siblings,local:{...row},person:{id:person.id,user_id:person.user_id,name:person.name},marker,documentCheck,localDependencies};
}
const localTables=()=>[db.syncQueue,db.medicamentos,db.persons,db.documents,db.renovacoes,db.retiradas,db.table(markerTable)];
async function withContext<T>(uid:string,operationId:string,run:(context:Awaited<ReturnType<typeof capture>>,remote:Record<string,unknown>,plan:ReturnType<typeof planLegacyMedicationRecoveryR5>,token:string,guard:()=>void,check:()=>Promise<void>)=>Promise<T>,dateChoice?:LegacyDateChoiceR5):Promise<T>{
 let invalid=false;const changed=createMacro02AuthChangeFilter();
 const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{if(changed(event,session))invalid=true;});
 const guard=()=>{if(invalid)throw Error('M02_LEGACY_UPDATE_SESSION');};
 try{
  const s=await supabase.auth.getSession(),token=s.data.session?.access_token;
  if(s.error||s.data.session?.user.id!==uid||!token)return fail();
  const e=await readMacro02EnrollmentR5(uid);guard();
  const local=await db.transaction('r',localTables(),()=>capture(uid));guard();
  if(e.state!=='premium'||!e.epoch||local.marker.epoch!==e.epoch||local.marker.generation!==e.generation)return fail();
  const check=async()=>{
   const after=await readMacro02EnrollmentR5(uid),current=await supabase.auth.getSession();guard();
   if(cutoverCanonical(e)!==cutoverCanonical(after)||current.error||current.data.session?.user.id!==uid||current.data.session?.access_token!==token)return fail();
  };
  const {data,error}=await runPullReadWithDeadline(signal=>supabase.from('medicamentos').select(MACRO02_R3_REMOTE_COLUMNS.medicamentos).eq('id',local.item.payload.id).eq('user_id',uid).eq('person_id',local.item.payload.person_id).setHeader('Authorization','Bearer '+token).abortSignal(signal).maybeSingle());
  guard();if(error||!record(data))return fail('remote');
  let documentEvidence:LegacyDocumentEvidenceR5|undefined;
  const dc=local.documentCheck;
  if(dc&&dc.localDocumentAbsent&&dc.localPrescriptionReferenceAbsent&&dc.pendingReferenceAbsent&&data.document_id===null){
   const pid=String(local.item.payload.person_id),doc=dc.documentId;
   const [document,prescription,currentPrescription]=await Promise.all([
    runPullReadWithDeadline(signal=>supabase.from('documents').select('id,user_id,person_id').eq('id',doc).eq('user_id',uid).eq('person_id',pid).setHeader('Authorization','Bearer '+token).abortSignal(signal).maybeSingle()),
    runPullReadWithDeadline(signal=>supabase.from('renovacoes').select('id,user_id,person_id,document_id').eq('document_id',doc).eq('user_id',uid).eq('person_id',pid).limit(1).setHeader('Authorization','Bearer '+token).abortSignal(signal).maybeSingle()),
    data.data_receita?runPullReadWithDeadline(signal=>supabase.from('renovacoes').select('id,user_id,person_id,document_id').eq('medicamento_id',local.item.payload.id).eq('data',data.data_receita).eq('user_id',uid).eq('person_id',pid).not('document_id','is',null).limit(1).setHeader('Authorization','Bearer '+token).abortSignal(signal).maybeSingle()):Promise.resolve({data:null,error:null}),
   ]);guard();
   if(document.error||prescription.error||currentPrescription.error)return fail('document-evidence');
   if(document.data===null&&prescription.data===null&&currentPrescription.data===null)documentEvidence={documentId:doc,accountId:uid,personId:pid,medicationId:String(local.item.payload.id),localDocumentAbsent:true,localPrescriptionReferenceAbsent:true,pendingReferenceAbsent:true,remoteDocumentNotVisible:true,remotePrescriptionReferenceAbsent:true};
  }
  let dateEvidence:LegacyDateEvidenceR5|undefined;
  if(documentEvidence&&local.localDependencies&&LEGACY_DATE_FIELDS.every(k=>local.item.payload[k]===local.local[k]&&local.local[k]!==data[k])){
   const pid=String(local.item.payload.person_id),mid=String(local.item.payload.id);
   const readDependencies=(table:'renovacoes'|'retiradas')=>runPullReadWithDeadline(signal=>supabase.from(table).select(MACRO02_R3_REMOTE_COLUMNS[table]).eq('user_id',uid).eq('person_id',pid).eq('medicamento_id',mid).limit(501).setHeader('Authorization','Bearer '+token).abortSignal(signal));
   const [rx,withdrawals]=await Promise.all([readDependencies('renovacoes'),readDependencies('retiradas')]);guard();
   if(rx.error||withdrawals.error||!Array.isArray(rx.data)||!Array.isArray(withdrawals.data)||rx.data.length>500||withdrawals.data.length>500)return fail('document-evidence');
   const sorted=(rows:unknown[])=> (rows as Record<string,unknown>[]).slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
   dateEvidence={accountId:uid,personId:pid,medicationId:mid,...local.localDependencies,remotePrescriptions:sorted(rx.data),remoteWithdrawals:sorted(withdrawals.data)};
  }
  const plan=planLegacyMedicationRecoveryR5({uid,epoch:e.epoch,operationId,item:local.item,local:local.local,remote:data,documentEvidence,dateEvidence,dateChoice});
  await check();return await run(local,data,plan,token,guard,check);
 }finally{invalid=true;subscription.unsubscribe();}
}

const relationMap:Record<LegacyRelationField,{table:string;label:string}>={tratamento_ids:{table:'tratamentos',label:'Tratamentos vinculados'},medico_id:{table:'medicos',label:'Profissional vinculado'},farmacia_id:{table:'farmacias',label:'Farmácia vinculada'},hospital_id:{table:'hospitais',label:'Hospital vinculado'},local_id:{table:'locais',label:'Local vinculado'}};
async function relationLabel(field:LegacyRelationField,value:unknown,uid:string,pid:string,token:string,guard:()=>void,historical=false):Promise<string>{
 const ids=Array.isArray(value)?value:value==null?[]:[value];
 const names:string[]=[];const {table}=relationMap[field];
 for(const id of ids){
  if(typeof id!=='string')return fail();
  guard();const local=await db.table(table).get(id);
  if(local?.user_id===uid&&(table!=='tratamentos'||local.person_id===pid)&&typeof local.nome==='string'&&local.nome.trim()){names.push(local.nome);continue;}
  // An earlier local deletion can hide the former display name. Fetch only
  // that account-scoped reference for the private on-device review.
  const {data,error}=await runPullReadWithDeadline(signal=>{
   let query=supabase.from(table).select(table==='tratamentos'?'id,user_id,person_id,nome':'id,user_id,nome').eq('id',id).eq('user_id',uid);
   if(table==='tratamentos')query=query.eq('person_id',pid);
   return query.setHeader('Authorization','Bearer '+token).abortSignal(signal).maybeSingle();
  });
  guard();if(error)return fail('reference');
  // An archived relation may have been removed meanwhile. This is display
  // only, not proof of a currently valid reference or a writer grant.
  if(data==null&&historical){names.push('Vínculo anterior não localizado');continue;}
  if(!record(data)||data.id!==id||data.user_id!==uid||table==='tratamentos'&&data.person_id!==pid||typeof data.nome!=='string'||!data.nome.trim())return fail('reference');
  names.push(data.nome);
 }
 return names.length?names.join(' · '):'Sem vínculo';
}

/** Read-only private preview. No row IDs, payload, tokens or hashes are
 * exposed in diagnostics. Names are shown exclusively in the local UI. */
export async function readLegacyMedicationReviewR5(uid:string):Promise<LegacyMedicationReviewR5>{
 const operationId=crypto.randomUUID();
 return withContext(uid,operationId,async(local,remote,plan,token,guard,check)=>{
  const c=plan.intent.changes[0],lines:ReviewLine[]=[];
  for(const field of plan.reviewFields){
   const pid=String(local.item.payload.person_id);
   lines.push({label:relationMap[field].label,cloud:await relationLabel(field,c.before![field],uid,pid,token,guard),local:await relationLabel(field,c.after![field],uid,pid,token,guard),...(plan.historicalFields.includes(field)?{previous:await relationLabel(field,plan.queued[field],uid,pid,token,guard,true)}:{})});
  }
  if(plan.documentEvidence)lines.push({label:'Documento vinculado anteriormente',previous:'Referência preservada no envio anterior',cloud:'Sem vínculo atual; documento não localizado nesta conta e perfil',local:'Sem vínculo atual'});
  let dependencyNotice:string|undefined;
  if(plan.dateConflict&&plan.dateEvidence){
   const date=(v:unknown)=>typeof v==='string'?v.split('-').reverse().join('/'):'Sem data';
   for(const field of LEGACY_DATE_FIELDS)lines.push({label:field==='data_receita'?'Data da receita':'Próxima renovação',previous:date(local.item.payload[field]),cloud:date(remote[field]),local:date(local.local[field])});
   const e=plan.dateEvidence,count=(rows:readonly Record<string,unknown>[],v:unknown)=>rows.filter(r=>v!=null&&r.data===v).length;
   dependencyNotice='Registros com a data de emissão: '+count(e.localPrescriptions,local.local.data_receita)+' neste aparelho; '+count(e.remotePrescriptions,remote.data_receita)+' na nuvem. A coincidência de datas não comprova a receita correta. Confira os documentos antes de escolher.';
  }
  await check();const fingerprint=await hash({local,remote,operationId,documentEvidence:plan.documentEvidence,dateEvidence:plan.dateEvidence});guard();
  return {uid,operationId,fingerprint,title:String(local.local.nome??'Cadastro preservado'),person:String(local.person.name??'Perfil vinculado'),lines,dateConflict:plan.dateConflict,dependencyNotice};
 });
}

/** Called only after the owner reviews the live comparison. Archive and
 * replace the single ordinary intent atomically. Never change the clinical
 * row, stock, marker, enrollment or retry another historical operation. */
export async function stageReviewedLegacyMedicationR5(uid:string,review:LegacyMedicationReviewR5,dateChoice?:LegacyDateChoiceR5):Promise<void>{
 if(review.uid!==uid)return fail();
 await withContext(uid,review.operationId,async(local,remote,plan,_token,guard,check)=>{
  if(plan.dateConflict!==!!review.dateConflict||plan.dateConflict&&!dateChoice||!plan.dateConflict&&dateChoice!==undefined)return fail('date-choice');
  if(await hash({local,remote,operationId:review.operationId,documentEvidence:plan.documentEvidence,dateEvidence:plan.dateEvidence})!==review.fingerprint)return fail();
  await stageCaptured(uid,local,remote,plan,guard,check);
 },dateChoice);
}

/** Identical transaction for explicit review and equivalent-copy reconciliation. */
async function stageCaptured(uid:string,local:Awaited<ReturnType<typeof capture>>,remote:Record<string,unknown>,plan:ReturnType<typeof planLegacyMedicationRecoveryR5>,guard:()=>void,check:()=>Promise<void>){
  if(plan.dateConflict&&!plan.dateChoice)return fail('date-choice');
  await check();guard();
  await db.transaction('rw',[...localTables(),db.table(LEGACY_RECOVERY_ARCHIVE)],async()=>{
   guard();if(exactMacro02ValueIdentity(await capture(uid))!==exactMacro02ValueIdentity(local))return fail();
   const originalId=local.item.id!,archive=db.table(LEGACY_RECOVERY_ARCHIVE);
   if(await archive.get(originalId))return fail();
   const saved={id:originalId,account_id:uid,person_id:local.item.payload.person_id,operation_id:plan.intent.operation_id,state:'staged',original:local.item,local_postimage:local.local,observed_remote:remote,...(plan.documentEvidence?{document_evidence:plan.documentEvidence}:{}),...(plan.dateConflict?{date_choice:plan.dateChoice,date_evidence:plan.dateEvidence}:{}),replacement:plan.intent,original_identity:exactMacro02ValueIdentity(local.item),created_at:new Date().toISOString()};
   await archive.add(saved);
   if(exactMacro02ValueIdentity(await archive.get(originalId))!==exactMacro02ValueIdentity(saved))return fail();
   const row=plan.intent.changes[0].after!,now=new Date().toISOString();
   const next:SyncQueueItem={id:crypto.randomUUID(),chave:residualMetadataQueueKey(plan.intent),table:'medicamentos',operation:'update',payload:{id:row.id,user_id:uid,person_id:row.person_id,macro02_metadata:plan.intent,legacy_recovery_id:originalId},created_at:now,updated_at:now,retry_count:0,failed:false};
   await db.syncQueue.delete(originalId);await db.syncQueue.add(next);
   const after=await readMacro02AuthorityQueue();
   const retained=after.filter(q=>q.payload.user_id===uid&&q.id!==next.id).map(q=>exactMacro02ValueIdentity(q)).sort();
   if(exactMacro02ValueIdentity(retained)!==exactMacro02ValueIdentity(local.siblings))return fail();
   const p=countMacro02ActivePending(after,uid,plan.intent.epoch);
   if(p.legacy||p.unclassified||p.premium!==local.siblings.length+1||exactMacro02ValueIdentity(await db.syncQueue.get(next.id!))!==exactMacro02ValueIdentity(next))return fail();
   guard();
  });
}

/** Manual synchronization can reconcile equivalent copies without asking
 * the owner to approve a nonexistent factual difference. Never auto-stage
 * even a relational change. The replacement still needs its own real ACK. */
export async function stageEquivalentLegacyMedicationR5(uid:string,onRefusal?:(message:string)=>void):Promise<'staged'|'review'|'not-applicable'|'preserved'>{
 try{
  const marker=parseMacro02DeviceR5(await db.table(markerTable).get(uid),uid);
  if(!marker||!partitionIsolatedRegistrationR5(await readMacro02AuthorityQueue(),uid,marker.epoch))return 'not-applicable';
  return await withContext(uid,crypto.randomUUID(),async(local,remote,plan,_token,guard,check)=>{
   if(plan.requiresReview)return 'review' as const;
   await stageCaptured(uid,local,remote,plan,guard,check);
   return 'staged' as const;
  });
 }catch(error){onRefusal?.(legacyReviewFailureR5(error));return 'preserved';}
}
