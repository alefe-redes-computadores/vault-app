/**
 * Guardian review-only diagnostic for installed 2247, never part of APK.
 * Bundle as one IIFE; paste only into existing Owner console after review.
 * No clinical writes, no tokens/IDs/values in output, no external destination.
 * All fetches: GET to the fixed official project; no session refresh.
 */
import {CUTOVER_TABLES,cutoverCanonical,type CutoverLocal,type CutoverRows,type CutoverTable} from '@/lib/dose-premium/cutover-recovery';
import {captureMacro02LocalCutover} from '@/lib/dose-premium/cutover-local-snapshot';
import {MACRO02_R3_REMOTE_COLUMNS,exactMacro02LocalIdentity,exportMacro02ExactRecoveryImage,readMacro02ExactRecoveryImage,normalizeMacro02LocalForComparison,normalizeMacro02RemoteForComparison} from './cutover-storage-codec';
import {previewMacro02UnfencedComparison} from '@/lib/dose-premium/cutover-projection-lab';
import {auditLegacyCutoverEvidence} from './cutover-legacy-diagnostic';
import {sameMacro02JsonbWire} from './cutover-storage-codec';
import {sameClinicalInstant,verifyDoseSnapshotAck,type DoseSnapshot} from '@/lib/dose-premium/compatibility';
import {validInstant} from '@/lib/dose-premium/center-view';
import {catalogReferenceUsableSTB,catalogExactPresentationSTB} from '@/lib/health/medication-reference-fit-stb';
import {normalizeMedicationText} from '@/lib/medication-intelligence/normalize';
import type {Medicamento} from '@/lib/types';
import type {MedicationReference} from '@/lib/medication-intelligence/types';
import {Macro02PreflightError} from './cutover-preflight-diagnostic';
import {macro02RecoveryDiagnostic} from '@/lib/dose-premium/recovery-export-diagnostic';
import { EVIDENCE_OWNER_EMAIL } from './owner-scope';
const VAULT_PUBLIC_KEY=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY??'';
const VAULT_URL=process.env.NEXT_PUBLIC_SUPABASE_URL??'';
const PROJECT='gqxqbfkcgfhsqtwjlhvz', API='https://'+PROJECT+'.supabase.co';
const SESSION_KEY='sb-'+PROJECT+'-auth-token', PRIVATE='vault-macro02-private-preparation-v1';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Row=Record<string,unknown>;
const stop=(code:string):never=>{throw new Error(code)};
const knownFailures=new Set(['ENVIRONMENT','SESSION','SESSION_CHANGED','DB_UNAVAILABLE','DB_CHANGED','SCHEMA','LOCAL_READ','REMOTE_READ','REMOTE_CHANGED','LOCAL_CHANGED','ACCOUNT_SCOPE','INVALID_PUBLIC_KEY','INCOMPLETE']);
const safeError=(e:unknown)=>e instanceof Error&&knownFailures.has(e.message)?e.message:'INCOMPLETE';
const isRow=(x:unknown):x is Row=>!!x&&typeof x==='object'&&!Array.isArray(x);
function session(){
 const raw=localStorage.getItem(SESSION_KEY);if(!raw)return stop('SESSION');
 const s=JSON.parse(raw);
 if(!s||!UUID.test(s.user?.id??'')||typeof s.access_token!=='string'||!s.access_token||typeof s.expires_at!=='number'||s.expires_at<=Date.now()/1000+30)return stop('SESSION');
 return {uid:s.user.id as string,token:s.access_token as string};
}
function request<T>(r:IDBRequest<T>){return new Promise<T>((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('LOCAL_READ'))})}
async function openExisting(name:string,expectedVersion:number|readonly number[]):Promise<IDBDatabase|null>{
 if(!indexedDB.databases)return stop('DB_UNAVAILABLE');
 const info=(await indexedDB.databases()).find(x=>x.name===name);
 if(!info)return null;if(typeof info.version!=='number'||!(typeof expectedVersion==='number'?[expectedVersion]:expectedVersion).includes(info.version))return stop('SCHEMA');
 return new Promise((resolve,reject)=>{
  const r=indexedDB.open(name,info.version!);
  r.onupgradeneeded=()=>{r.transaction?.abort();reject(new Error('DB_CHANGED'))};
  r.onerror=()=>reject(new Error('DB_UNAVAILABLE'));r.onblocked=()=>reject(new Error('DB_CHANGED'));
  r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();resolve(db)};
 });
}
async function capture(db:IDBDatabase,uid:string,guard:()=>void){
 const tables=[...CUTOVER_TABLES,'syncQueue'] as const;
 if(tables.some(t=>!db.objectStoreNames.contains(t)))return stop('SCHEMA');
 let tx:IDBTransaction;
 return captureMacro02LocalCutover({
  transaction:async run=>{
   tx=db.transaction([...tables],'readonly');
   const complete=new Promise<void>((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=tx.onerror=()=>reject(new Error('LOCAL_READ'))});
   try{const value=await run();await complete;return value}catch(e){await complete.catch(()=>{});throw e}
  },
  readTable:t=>request(tx.objectStore(t).getAll()),assertSession:guard,
  validateLocal:exactMacro02LocalIdentity,requireAllQueueDependenciesClear:true
 },uid);
}
async function privateStatus(uid:string,live:CutoverLocal,guard:()=>void){
 let db:IDBDatabase|null=null;
 try{
  db=await openExisting(PRIVATE,[10,20]);guard();if(!db)return {state:'STORE_ABSENT'};
  if(!db.objectStoreNames.contains('copies'))return {state:'STORE_SCHEMA_UNRECOGNIZED'};
  const v=await request(db.transaction('copies','readonly').objectStore('copies').get(uid));guard();
  if(!v)return {state:'COPY_ABSENT'};
  if(v.format!=='macro02-auto-private-v1'||v.account_id!==uid||!UUID.test(v.operation_id)||!(/^[0-9a-f]{64}$/).test(v.sha256)||typeof v.completed!=='boolean'||v.epoch!==null&&!UUID.test(v.epoch)||v.completed&&v.epoch===null||v.key?.extractable!==false)return {state:'COPY_SCOPE_INVALID'};
  const bytes=new TextDecoder('utf-8',{fatal:true}).decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv,additionalData:new TextEncoder().encode(JSON.stringify([v.account_id,v.operation_id,v.sha256,v.format]))},v.key,v.cipher));
  guard();const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(bytes))),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==v.sha256)return {state:'COPY_HASH_INVALID'};
  const decoded=readMacro02ExactRecoveryImage(JSON.parse(bytes),uid);
  if(exportMacro02ExactRecoveryImage(decoded)!==bytes)return {state:'COPY_FORMAT_INVALID'};
  return {state:'COPY_VERIFIED',bound:v.epoch!==null,completed:v.completed,equalsCurrent:exportMacro02ExactRecoveryImage(live)===bytes};
 }catch{return {state:'COPY_UNCONFIRMED'}}finally{db?.close()}
}
const countShapes=(rows:readonly Row[],field:string)=>{
 const counts:Record<string,number>={};
 for(const r of rows){
  const v=r[field];const k=!Object.hasOwn(r,field)?'ABSENT':v===undefined?'UNDEFINED':v===null?'NULL':v===true?'TRUE':v===false?'FALSE':typeof v==='string'?v===''?'EMPTY_TEXT':field==='horario'&&/^\d{2}:\d{2}$/.test(v)?'MINUTE':field==='horario'&&/^\d{2}:\d{2}:00(?:\.0{1,6})?$/.test(v)?'ZERO_SECONDS':field==='lembrete_receita_modo'&&v==='automatico'?'DEFAULT':'TEXT':typeof v==='number'?v===0?'ZERO':'NUMBER':Array.isArray(v)?v.length?'ARRAY':'EMPTY_ARRAY':isRow(v)?Object.keys(v).length?'OBJECT':'EMPTY_OBJECT':'OTHER';
  counts[k]=(counts[k]??0)+1;
 }
 return counts;
};
const monitored={doseLogs:['synced'],medicamentos:['catalog_snapshot','data_receita','estoque_horarios','proxima_renovacao','historico_dosagens','lembrete_receita_modo','tratamento_ids','cid_id','laboratorio_etiqueta'],renovacoes:['exige_nova_receita','a3_location_changes','document_id'],retiradas:['a3_location_changes','horario'],medicos:['a1_identity_revision'],farmacias:['is_sus'],tratamentos:['observacoes']} as const;
function reportShapes(rows:CutoverRows){return Object.fromEntries(Object.entries(monitored).map(([t,fields])=>[t,Object.fromEntries(fields.map(k=>[k,countShapes(rows[t as CutoverTable],k)]))]))}
function unmapped(rows:readonly Row[]){
 const known=new Set([...MACRO02_R3_REMOTE_COLUMNS.medicamentos.split(','),'synced']);
 // Four historical names are proven in the real Medicamento interface history;
 // Dexie migrations copied estabelecimento_id to local_id and tratamento_id
 // to tratamento_ids without deleting the historical keys.
 // Never emit arbitrary runtime property names (they could be private data).
 const historical=['cid_id','laboratorio_etiqueta','estabelecimento_id','tratamento_id'];
 const byField=Object.fromEntries(historical.map(k=>[k,rows.filter(r=>Object.hasOwn(r,k)).length]));
 return {byField,rowsWithOther:rows.filter(r=>Object.keys(r).some(k=>!known.has(k)&&!historical.includes(k))).length,rowsWithHistorical:rows.filter(r=>historical.some(k=>Object.hasOwn(r,k))).length,rowsWithAny:rows.filter(r=>Object.keys(r).some(k=>!known.has(k))).length};
}
function links(rows:CutoverRows){
 const docs=new Map(rows.documents.map(r=>[r.id,r])),meds=new Set(rows.medicamentos.map(r=>r.id));
 return {documentReferences:rows.renovacoes.filter(r=>r.document_id!=null&&r.document_id!=='').length,missingInOwnCapture:rows.renovacoes.filter(r=>r.document_id!=null&&r.document_id!==''&&!docs.has(r.document_id)).length,personMismatch:rows.renovacoes.filter(r=>docs.has(r.document_id)&&docs.get(r.document_id)?.person_id!==r.person_id).length,detachedMedication:rows.renovacoes.filter(r=>r.medicamento_id!=null&&!meds.has(r.medicamento_id)).length};
}
// These classifications report evidence, never approve a writer or repair.
const bump=(out:Record<string,number>,k:string)=>{out[k]=(out[k]??0)+1};
function versionRelation(a:unknown,b:unknown):string{
 if(a==null||b==null)return 'ABSENT';
 if(!validInstant(a)||!validInstant(b))return 'INVALID';
 if(sameClinicalInstant(a,b))return 'SAME_INSTANT';
 const delta=Date.parse(a)-Date.parse(b);
 if(delta!==0)return delta>0?'LOCAL_NEWER':'REMOTE_NEWER';
 const micros=(x:string)=>(/\.(\d{1,6})(?:Z|[+-]\d{2}:\d{2})$/.exec(x)?.[1]??'').padEnd(6,'0');
 return micros(a)>micros(b)?'LOCAL_NEWER':'REMOTE_NEWER';
}
function materialEvidence(local:CutoverLocal,remote:CutoverRows){
 const historicalRelations:Record<string,number>={};
 const catalog:Record<string,number>={},catalogVersions:Record<string,number>={},document:Record<string,number>={},documentVersions:Record<string,number>={},dose:Record<string,number>={},doseVersions:Record<string,number>={};
 const maps=Object.fromEntries(['medicamentos','renovacoes','doseLogs','documents'].map(t=>[t,new Map(remote[t as CutoverTable].map(r=>[r.id,r]))]));
 const localDocs=new Map(local.rows.documents.map(r=>[r.id,r]));
 for(const r of local.rows.medicamentos){
  const peer=maps.medicamentos.get(r.id),v=r.catalog_snapshot;
  for(const [oldKey,newKey] of [['estabelecimento_id','local_id'],['tratamento_id','tratamento_ids'],['cid_id','cid_ids']] as const){
   if(!Object.hasOwn(r,oldKey))continue;const value=r[oldKey],modern=r[newKey];
   if(value==null){bump(historicalRelations,oldKey+'_ABSENT');continue;}
   const redundant=typeof value==='string'&&UUID.test(value)&&(Array.isArray(modern)?modern.includes(value):modern===value);
   if(!redundant){bump(historicalRelations,oldKey+'_NOT_REDUNDANT');continue;}
   const target=oldKey==='estabelecimento_id'?local.rows.locais:oldKey==='tratamento_id'?local.rows.tratamentos:local.rows.cids;
   const row=target.find(x=>x.id===value);
   const personOk=oldKey==='estabelecimento_id'||row?.person_id===r.person_id;
   const joinOk=oldKey!=='tratamento_id'||local.rows.medicamento_tratamentos.some(x=>x.medicamento_id===r.id&&x.tratamento_id===value);
   bump(historicalRelations,oldKey+(row&&personOk&&joinOk?'_REDUNDANT_SCOPED_TARGET':'_TARGET_OR_JOIN_UNCONFIRMED'));
  }
  if(!peer){bump(catalog,'REMOTE_ROW_ABSENT');continue}
  if(v==null&&peer.catalog_snapshot==null){bump(catalog,'BOTH_ABSENT');continue}
  if(v==null){bump(catalog,'LOCAL_ABSENT_REMOTE_PRESENT');bump(catalogVersions,versionRelation(r.updated_at,peer.updated_at));continue}
  if(peer.catalog_snapshot==null)bump(catalog,'LOCAL_PRESENT_REMOTE_ABSENT');
  else if(sameMacro02JsonbWire(v,peer.catalog_snapshot))bump(catalog,'WIRE_EQUAL');
  else bump(catalog,'BOTH_PRESENT_DIFFERENT');
  if(!sameMacro02JsonbWire(v,peer.catalog_snapshot))bump(catalogVersions,versionRelation(r.updated_at,peer.updated_at));
  const valid=isRow(v)&&v.schema===1&&typeof v.lookup_key==='string'&&v.lookup_key.length>0&&validInstant(v.resolved_at)&&typeof v.quality==='number'&&Number.isFinite(v.quality)&&(v.catalog_signature===null||typeof v.catalog_signature==='string')&&(v.match_kind==='exact'||v.match_kind==='pharmaceutical_equivalence')&&isRow(v.reference);
  bump(catalog,valid?'LOCAL_ENVELOPE_VALID':'LOCAL_ENVELOPE_INVALID');
  if(valid&&isRow(v)){
   const m=r as unknown as Medicamento,ref=v.reference as MedicationReference;
   bump(catalog,v.lookup_key===normalizeMedicationText(m.nome)?'LOOKUP_MATCH':'LOOKUP_DIFFERENT');
   try{bump(catalog,catalogReferenceUsableSTB(m,ref)?'REFERENCE_USABLE_CURRENT_CONTRACT':'REFERENCE_REVIEW_CURRENT_CONTRACT');if(catalogExactPresentationSTB(m,ref))bump(catalog,'EXACT_PRESENTATION_CURRENT_CONTRACT')}catch{bump(catalog,'REFERENCE_REVIEW_CURRENT_CONTRACT')}
  }
 }
 for(const r of local.rows.renovacoes){
  const peer=maps.renovacoes.get(r.id),l=r.document_id??null;
  if(!peer){bump(document,'REMOTE_RENEWAL_ABSENT');continue}
  const d=peer.document_id??null;if(l===null&&d===null)continue;
  if(l===d){
   bump(document,'SAME_REFERENCE');
   if(l!==null&&!localDocs.has(l)&&maps.documents.has(l))bump(document,'SAME_REFERENCE_REMOTE_TARGET_LOCAL_MISSING');
  }else{
   bump(document,'DIFFERENT_REFERENCE');bump(documentVersions,versionRelation(r.updated_at,peer.updated_at));
   if(l===null)bump(document,'LOCAL_REFERENCE_ABSENT');else if(!localDocs.has(l)&&!maps.documents.has(l))bump(document,'LOCAL_REFERENCE_TARGET_ABSENT_BOTH');
   if(d!==null&&maps.documents.has(d)&&!localDocs.has(d))bump(document,'REMOTE_REFERENCE_TARGET_MISSING_LOCAL');
  }
  if(d!==null&&maps.documents.has(d)&&maps.documents.get(d)?.person_id!==peer.person_id)bump(document,'REMOTE_TARGET_PERSON_MISMATCH');
 }
 for(const r of local.rows.doseLogs.filter(x=>x.synced===false)){
  const peer=maps.doseLogs.get(r.id);
  bump(dose,local.queue.some(q=>q.table==='doseLogs'&&(q.payload as Row)?.id===r.id)?'ORIGINAL_QUEUE_PRESENT':'NO_ORIGINAL_QUEUE');
  if(!peer){bump(dose,'REMOTE_ROW_ABSENT');continue}
  bump(dose,verifyDoseSnapshotAck(r as unknown as DoseSnapshot,peer as unknown as DoseSnapshot)?'REMOTE_FACTS_EQUAL_NOT_ACK':'REMOTE_FACTS_DIFFERENT_OR_INVALID');
  bump(doseVersions,versionRelation(r.updated_at,peer.updated_at));
  bump(dose,peer.estoque_movimento==null?'REMOTE_STOCK_EVIDENCE_ABSENT':'REMOTE_STOCK_EVIDENCE_PRESENT');
 }
 return {catalog,catalogVersions,document,documentVersions,dose,doseVersions,historicalRelations};
}
async function main(expectedUserId:string,signal:AbortSignal){
 // Capacitor Android packaged origin only, not PWA or external web.
 if(location.origin!=='https://localhost'||(globalThis as any).Capacitor?.getPlatform?.()!=='android'||document.visibilityState!=='visible')return stop('ENVIRONMENT');
 if(VAULT_URL.replace(/\/$/,'')!==API||typeof VAULT_PUBLIC_KEY!=='string'||!VAULT_PUBLIC_KEY)return stop('INVALID_PUBLIC_KEY');
 // Current APKs can use a publishable key or the historic anon JWT. Never accept a service role JWT.
 if(!VAULT_PUBLIC_KEY.startsWith('sb_publishable_')){try{const parts=VAULT_PUBLIC_KEY.split('.');if(parts.length!==3) return stop('INVALID_PUBLIC_KEY');const claims=JSON.parse(atob(parts[1].replace(/-/g,'+').replace(/_/g,'/')));if(claims.role!=='anon'||claims.ref!==PROJECT)return stop('INVALID_PUBLIC_KEY');}catch{return stop('INVALID_PUBLIC_KEY');}}
 if(signal.aborted)return stop('SESSION_CHANGED');
 const start=session();if(start.uid!==expectedUserId)return stop('ACCOUNT_SCOPE');let invalid=false,db:IDBDatabase|null=null;
 const invalidate=()=>{invalid=true};window.addEventListener('pagehide',invalidate);document.addEventListener('visibilitychange',invalidate);
 const guard=()=>{const now=session();if(signal.aborted||invalid||document.visibilityState!=='visible'||now.uid!==start.uid||now.token!==start.token)return stop('SESSION_CHANGED')};
 const get=async(path:string,headers:Record<string,string>={})=>{
  guard();const response=await fetch(API+path,{method:'GET',signal,credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',headers:{apikey:VAULT_PUBLIC_KEY,Authorization:'Bearer '+start.token,...headers}});guard();
  if(!response.ok)return stop('REMOTE_READ');return response;
 };
 const verifyAccount=async()=>{const r=await get('/auth/v1/user'),u=await r.json();guard();if(u.id!==start.uid||typeof u.email!=='string'||u.email.trim().toLowerCase()!==EVIDENCE_OWNER_EMAIL)return stop('ACCOUNT_SCOPE')};
 const readRemote=async(t:CutoverTable)=>{
  const table=t==='doseLogs'?'dose_logs':t,rows:Row[]=[];let total:number|null=null;
  const q=new URLSearchParams({select:'*',order:'id.asc'});if(t!=='medicamento_tratamentos')q.set('user_id','eq.'+start.uid);
  for(;;){
   const r=await get('/rest/v1/'+table+'?'+q.toString(),{Prefer:'count=exact','Range-Unit':'items',Range:rows.length+'-'+(rows.length+199)});
   const count=/\/(\d+)$/.exec(r.headers.get('content-range')??'');const n=count?Number(count[1]):NaN;
   const part=await r.json();guard();
   if(!Number.isSafeInteger(n)||n<0||n>100000||total!==null&&total!==n||!Array.isArray(part)||part.some(x=>!isRow(x)||t!=='medicamento_tratamentos'&&x.user_id!==start.uid))return stop('REMOTE_READ');
   total=n;rows.push(...part);if(rows.length===total)return rows;if(!part.length||rows.length>total)return stop('REMOTE_READ');
  }
 };
 const remote=async()=>{await verifyAccount();const pairs=[];for(const t of CUTOVER_TABLES)pairs.push([t,await readRemote(t)]);await verifyAccount();return Object.fromEntries(pairs) as unknown as CutoverRows};
 try{
  await verifyAccount();db=await openExisting('vault-db',600);if(!db)return stop('DB_UNAVAILABLE');
  const first=await capture(db,start.uid,guard),remoteFirst=await remote(),remoteSecond=await remote();
  if(cutoverCanonical(remoteFirst)!==cutoverCanonical(remoteSecond))return stop('REMOTE_CHANGED');
  const backup=await privateStatus(start.uid,first,guard),last=await capture(db,start.uid,guard);
  if(exactMacro02LocalIdentity(first)!==exactMacro02LocalIdentity(last))return stop('LOCAL_CHANGED');
  await verifyAccount();guard();
  let comparison:Record<string,unknown>;
  try{
   const local=normalizeMacro02LocalForComparison(first),r=normalizeMacro02RemoteForComparison({rows:remoteFirst}).rows as unknown as CutoverRows;
   const fields=Object.fromEntries(CUTOVER_TABLES.map(t=>[t,[...MACRO02_R3_REMOTE_COLUMNS[t].split(','),'synced','isDefault','visual_icon_expanded',...(t==='medicamentos'?['cid_id','laboratorio_etiqueta']:[])]]));
   const compare=previewMacro02UnfencedComparison(r,local,fields);
   const diagnostic=new Macro02PreflightError([...compare.differences,...compare.dependencies.local.map(x=>({...x,side:'LOCAL' as const})),...compare.dependencies.remote.map(x=>({...x,side:'REMOTE' as const})),...auditLegacyCutoverEvidence(first,remoteFirst,local,r)]).report;
   comparison={status:compare.blockers.length?'BLOCKED':'PARITY_ONLY',divergent:compare.counts.divergent,missingDependencies:compare.counts.missingDependencies,blockers:compare.blockers,diagnostic};
  }catch(e){comparison={status:'BLOCKED',projectionUnavailable:true,diagnostic:macro02RecoveryDiagnostic(e)};}
  const dose=first.rows.doseLogs.filter(x=>x.synced===false);
  return {format:'VAULT-M02-2247-EVIDENCE-R1',coverage:'stable_owner_scoped_local_and_authenticated_remote_read',activationAuthorized:false,backup,localShapes:reportShapes(first.rows),remoteShapes:reportShapes(remoteFirst),unmapped:unmapped(first.rows.medicamentos),localLinks:links(first.rows),remoteLinks:links(remoteFirst),material:materialEvidence(first,remoteFirst),queue:{clinical:first.queue.length,unowned:first.omitted_unowned_count,external:first.external_dependency_queue_count,unsyncedDose:dose.length,unsyncedDoseWithQueue:dose.filter(x=>first.queue.some(q=>q.table==='doseLogs'&&(q.payload as Row)?.id===x.id)).length},comparison};
 }finally{db?.close();window.removeEventListener('pagehide',invalidate);document.removeEventListener('visibilitychange',invalidate)}
}
// No arbitrary errors, IDs, credentials, URLs, values or hashes are printed.
// No automatic clipboard, file export, network submission or persistent state.
/** Returns only the original collector's sanitized output. No console or automatic execution. */
export async function collectMacro02Evidence(expectedUserId:string,signal:AbortSignal):Promise<string>{
 try{return 'VAULT_M02_EVIDENCE '+JSON.stringify(await main(expectedUserId,signal));}
 catch(e){return 'VAULT_M02_EVIDENCE '+JSON.stringify({format:'VAULT-M02-2247-EVIDENCE-R1',coverage:'INCOMPLETE',reason:safeError(e),activationAuthorized:false});}
}
