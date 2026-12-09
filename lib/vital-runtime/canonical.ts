/** Host integration for the existing VaultDB and existing SyncQueue. Requires registered stores before mounting. */
import { db } from '@/lib/db';
import { getLocalFirstAuthUser } from '@/lib/supabase/local-auth';
import { supabase } from '@/lib/supabase/client';
import { enfileirarOperacao,solicitarProcessamentoSync } from '@/lib/sync/enfileirarOperacao';
import type { SyncQueueItem } from '@/lib/types';
import { createVitalStorage,type CanonicalDb } from '@/lib/vital/storage-dexie';
import { createVitalDraftStorage } from '@/lib/vital/drafts';
import { createVitalAckPort } from '@/lib/vital/ack-dexie';
import { createVitalPullStore } from '@/lib/vital/pull-dexie';
import { createSupabaseVitalTransport,PLAN_TARGET_REVIEW,type SupabaseVitalClient } from '@/lib/vital/supabase-transport';
import { pushVital,pullVitalRows,vitalPayload,vitalWireRow,vitalTable } from '@/lib/vital/cloud-transport';
import { VitalRepository } from '@/lib/vital/repository';
import { type Scope,type TableName } from '@/lib/vital/model';
import {certifiedVitalF2Release} from '@/lib/vital/nutrition-f2/release-capability';
import {parseMealPairArchive} from '@/lib/vital/nutrition-f2/overlap-pairs';
import {EXACT_PAIR_REVIEW,EXACT_PAIR_ARCHIVE} from '@/lib/vital/nutrition-f2/remote-meal';
import {processQueuedMealF2,alreadyFinalizedVitalEntry} from '@/lib/vital/nutrition-f2/queue-meal-batch';
import {processQueuedRecipeF2,recipeQueueRoot} from '@/lib/vital/nutrition-f2/queue-recipe-batch';
import {createNutritionConnectRuntime} from './health-connect-nutrition';
import { requireScope,requireId }  from '@/lib/vital/validation';
import {vitalDependencies,vitalEarlierVersion} from '@/lib/vital/dependencies';
import {finalizeVitalQueue} from '@/lib/vital/queue-finalize';
// Structural ports bind the existing instances. No new IndexedDB/Supabase client.
const canonicalDb=db as unknown as CanonicalDb;
const localUser=async()=>{const {data,error}=await getLocalFirstAuthUser();return error?null:data.user?.id??null;};
// Scope check uses local session to avoid two auth network roundtrips per page.
// Each real remote request still requires a valid token and server RLS; queue invokes after server auth.
const release=certifiedVitalF2Release();
const exactPairReviewEnabled=release?.exactPairReview===EXACT_PAIR_REVIEW?true as const:undefined;
const exactPairArchiveEnabled=exactPairReviewEnabled&&release?.exactPairArchive===EXACT_PAIR_ARCHIVE?true as const:undefined;
if(release?.nutritionImport&&!exactPairReviewEnabled)throw Error('Importação nutricional exige protocolo de revisão de pares certificado.');
if(release?.catalogAuthority&&release.catalogAuthority.mode!=='approved')throw Error('Catálogo de laboratório não pode integrar runtime produtivo.');
const transport=createSupabaseVitalTransport(supabase as unknown as SupabaseVitalClient,localUser,release?{mode:'f2',...release,approvedBaseline:release.baseline}:{mode:'f1'});
const acks=createVitalAckPort(canonicalDb,localUser);
const merge=createVitalPullStore(canonicalDb,localUser);
function canonicalJson(value:unknown):string{return JSON.stringify(value,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);}
/** Anti-echo suppression in existing enfileirarOperacao may return without enqueueing.
 * Verify canonical queue row inside the very same Dexie transaction; failure rolls back the save. */
export function createCanonicalVitalRuntime(activeScope:()=>Scope|null){
 const storage=createVitalStorage({db:canonicalDb,authenticatedUser:localUser,activeScope,...(release?.recipes?{recipesEnabled:true as const}:{}),...(release?.nutritionImport?{nutritionImportEnabled:true as const}:{}),async enqueue(table,operation,row,options){
  await enfileirarOperacao(table as SyncQueueItem['table'],operation,row,options);
  const entry=await db.syncQueue.where('chave').equals(`${table}:${row.id}`).first();
  if(!entry||entry.operation==='delete'||entry.table!==table)throw Error('Fila não confirmou a gravação local. Tente novamente.');
  const scope=requireScope({user_id:String(row.user_id),person_id:String(row.person_id)});
  if(canonicalJson(vitalPayload(table,vitalWireRow(table,entry.payload,scope),scope))!==canonicalJson(vitalPayload(table,vitalWireRow(table,row,scope),scope)))throw Error('Fila não preservou a revisão salva.');
 },dispatch:solicitarProcessamentoSync});
 const repo=new VitalRepository(storage,undefined,undefined,release?.catalogAuthority);
 return {repo,exactPairReviewEnabled,exactPairArchiveEnabled,nutritionF2Enabled:release?.enabled,recipesEnabled:release?.recipes,nutritionImportEnabled:release?.nutritionImport,createNutritionConnect:(scope:Scope)=>createNutritionConnectRuntime(scope,repo,activeScope),restoreBackup:(scope:Scope,raw:unknown)=>repo.restoreBackup(scope,raw,transport),drafts:createVitalDraftStorage({db:canonicalDb,authenticatedUser:localUser,activeScope})};
}
const allVitalSyncPriority:readonly TableName[]=['vital_exercises','vital_foods','vital_nutrition_modalities','vital_training_plans','vital_nutrition_plans','vital_training_plan_versions','vital_nutrition_plan_versions','vital_workout_sessions',...(release?.recipes?['vital_recipes','vital_recipe_versions'] as const:[]),'vital_meals','vital_training_checkins','vital_nutrition_checkins','vital_exercise_favorites','vital_audit'];
// Host queue type remains F1 until the cumulative schema handoff; only certified stores participate.
export const VITAL_SYNC_PRIORITY=allVitalSyncPriority as readonly SyncQueueItem['table'][];
/** Canonical processor calls this for one queue item, before removing the queue item. */
export async function syncCanonicalVital(item:SyncQueueItem,uid:string){
 const table:string=item.table;
 if(!vitalTable(table)||item.operation==='delete')throw Error('Operação Vital inválida.');
 const s=requireScope({user_id:uid,person_id:String(item.payload.person_id??'')});if(item.payload.user_id!==uid||await localUser()!==uid)throw Error('Conta Vital divergente.');
 const p=await db.persons.get(s.person_id);if(!p||p.user_id!==uid)throw Error('Pessoa fora da conta.');
 const prior=item.payload.previous as Record<string,unknown>|undefined;
 const target=item.table==='vital_audit'&&item.payload.target_table==='vital_meals'?await canonicalDb.table('vital_meals').get(requireId(item.payload.target_id)):null;
 if(item.table==='vital_nutrition_plan_versions'&&item.payload.targets_f2!=null&&!(release?.planTargets===true&&release.planTargetProtocol===PLAN_TARGET_REVIEW))throw Error('Metas F2 aguardam escritor remoto certificado. Operação preservada.');
 let pairedArchive=false;
 if(item.table==='vital_meals'||item.table==='vital_audit'&&item.payload.target_table==='vital_meals'){
  const pairTarget=requireId(item.table==='vital_meals'?item.payload.id:item.payload.target_id);
  const audits=await canonicalDb.table('vital_audit').where('[user_id+person_id]').equals([s.user_id,s.person_id]).toArray();
  pairedArchive=audits.some(a=>a.user_id===s.user_id&&a.person_id===s.person_id&&a.target_table==='vital_meals'&&a.target_id===pairTarget&&!!parseMealPairArchive(a.reason));
  if(pairedArchive&&!exactPairArchiveEnabled)throw Error('Arquivamento por par aguarda autoridade transacional remota. Fila preservada.');
 }
 const f2Meal=item.table==='vital_meals'&&(item.payload.nutrition_f2!=null||pairedArchive);
 const f2Audit=item.table==='vital_audit'&&(prior?.nutrition_f2!=null||target?.nutrition_f2!=null||pairedArchive);
 if(f2Meal||f2Audit){
  if(!release)throw Error('Transporte transacional F2 ainda não certificado. Operação preservada na fila.');
  if(await alreadyFinalizedVitalEntry(canonicalDb,s,item))return;
  if(f2Audit)throw Error('Auditoria F2 aguarda a confirmação conjunta da refeição.');
  const result=await processQueuedMealF2({db:canonicalDb,authenticatedUser:localUser,activeScope:()=>s,readHead:async(scope,id)=>{const row=await transport.get('vital_meals',scope,id);return row===null?null:vitalWireRow('vital_meals',row,scope);},rpc:supabase,capability:release,approvedBaseline:release.baseline},s,item);
  if(result==='already_acknowledged_pending_cleanup')throw Error('ACK residual exige reconciliação explícita.');
  return;
 }
 const recipeId=recipeQueueRoot(item);
 if(recipeId){
  if(!release?.recipes||release.recipeProtocol!=='vault-vital-f2-recipe-v1')throw Error('Escritor remoto de receitas não certificado. Operação preservada.');
  if(await alreadyFinalizedVitalEntry(canonicalDb,s,item))return;
  const result=await processQueuedRecipeF2({db:canonicalDb,authenticatedUser:localUser,activeScope:()=>s,readHead:(scope,id)=>transport.get('vital_recipes',scope,id),rpc:supabase,capability:{protocol:release.recipeProtocol,baseline:release.baseline,enabled:release.enabled,integratedMealReview:release.integratedMealReview,catalogAuthority:release.catalogAuthority},approvedBaseline:release.baseline},s,item);
  if(result!=='confirmed')throw Error('Receita alterada durante envio; fila preservada.');
  return;
 }
 return pushVital({remote:transport,acks},table,s,item.payload);
}
/** Full canonical pull after persons; no independent timer, no new sync engine. */
export async function pullCanonicalVital(uid:string,assertCurrent:()=>void=()=>{}){
 assertCurrent();
 if(await localUser()!==uid)throw Error('Conta Vital divergente.');
 const people=await db.persons.where('user_id').equals(uid).toArray();
 let conflicts=0,imported=0,preserved=0,failed=0;
 for(const person of people){if(person.user_id!==uid||!person.id)continue;const s=requireScope({user_id:uid,person_id:person.id});for(const table of allVitalSyncPriority){
  assertCurrent();
  try{const rows=await pullVitalRows(transport,table,s);assertCurrent();for(const row of rows){const result=await merge(table,s,row,assertCurrent);if(result==='conflict')conflicts++;else if(result==='preserve_local')preserved++;else if(result==='accept')imported++;}}catch{failed++;}
  assertCurrent();
 }}
 if(conflicts||failed)throw Error(`Vital: ${conflicts} conflitos preservados; ${failed} leituras incompletas.`);
 return {imported,preserved,conflicts};
}
/** Canonical realtime routes only Vital rows here, never generic put. */
export async function mergeCanonicalVitalRealtime(table:string,uid:string,raw:unknown,eventType:string){
 if(!vitalTable(table)||eventType==='DELETE'||!raw||typeof raw!=='object')throw Error('Evento Vital inválido.');
 const r=raw as Record<string,unknown>;if(r.user_id!==uid)throw Error('Evento fora da conta.');
 return merge(table,requireScope({user_id:uid,person_id:String(r.person_id??'')}),raw);
}

/** Called by the existing queue, using its deferred-error type at the call site. */
export async function pendingCanonicalVitalDependency(item:SyncQueueItem):Promise<string|null>{
 const table:string=item.table;
 if(!vitalTable(table))return null;
 const recipeAggregate=release?.recipes&&release.recipeProtocol==='vault-vital-f2-recipe-v1'?recipeQueueRoot(item):null;
 for(const dep of vitalDependencies(table,item.payload)){
  if(recipeAggregate&&dep.table==='vital_recipes'&&dep.id===recipeAggregate)continue; // group writer consumes head + version/audit atomically locally

  if(await db.syncQueue.where('chave').equals(`${dep.table}:${dep.id}`).first())return `${dep.table}:${dep.id}`;
 }
 if(table.endsWith('_plan_versions')||table==='vital_recipe_versions'&&!recipeAggregate){
  const entries=await db.syncQueue.where('table').equals(item.table).toArray();
  const prev=vitalEarlierVersion(table,item.payload,entries);
  if(prev)return `${prev.table}:${String(prev.payload.id)}`;
 }
 return null;
}
export async function finalizeCanonicalVital(item:SyncQueueItem):Promise<boolean>{
 const uid=await localUser();if(!uid)throw Error('Conta não autenticada.');
 if(release&&(item.table==='vital_meals'||item.table==='vital_audit'||release.recipes&&recipeQueueRoot(item))&&await alreadyFinalizedVitalEntry(canonicalDb,requireScope({user_id:uid,person_id:String(item.payload.person_id??'')}),item))return true;
 return finalizeVitalQueue(canonicalDb,item,uid);
}
