'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const m={exports:{}};
new Function('module','exports','require',ts.transpileModule(read('lib/health-reminders/reconciliation-status.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,()=>{throw Error('unexpected import')});
(async()=>{
 const {settleHealthReminderAttempt,HEALTH_REMINDER_ATTEMPT_EVENT,HEALTH_REMINDER_SUCCESS_EVENT}=m.exports;
 assert.notEqual(HEALTH_REMINDER_ATTEMPT_EVENT,HEALTH_REMINDER_SUCCESS_EVENT);
 let finish,done=false;const running=settleHealthReminderAttempt([()=>Promise.reject(Error('synthetic')),()=>new Promise(r=>finish=r),()=>Promise.resolve(0)]).then(v=>{done=true;return v});
 await Promise.resolve();await Promise.resolve();assert.equal(done,false);finish(1);assert.equal(await running,'incomplete');
 assert.equal(await settleHealthReminderAttempt([()=>Promise.resolve(0),()=>Promise.resolve(1),()=>Promise.resolve({mode:'denied'})]),'settled');
 assert.equal(await settleHealthReminderAttempt([()=>{throw Error('sync fixture')}]),'incomplete');
 const reconciler=read('components/HealthReminderReconciler.tsx'),panel=read('components/notifications/EventPoliciesP2.tsx');
 assert.match(reconciler,/if\(disposed\)return/);assert.match(reconciler,/if\(status==="settled"\)window.dispatchEvent/);assert.match(panel,/ticket===request/);assert.match(panel,/A atualização dos avisos não foi concluída/);
 const consulta=read('app/saude/consultas/detalhes/page.tsx'),repo=read('lib/repositories/consultas.ts');
 assert.match(consulta,/operationFeedback\(error,"Não foi possível atualizar a consulta"\)/);assert.match(consulta,/operationFeedback\(error,"Não foi possível excluir a consulta"\)/);assert.match(consulta,/isLoading=\{isDeleting\}/);
 assert.match(repo,/live.user_id!==ownerId\|\|live.person_id!==safePersonId\|\|live.updated_at!==current.updated_at/);
 assert.match(read('hooks/useSupplyOverview.ts'),/result\?\.uid===user\?\.id&&result\?\.pid===activePersonId/);
 // Actual repository + Dexie transaction: foreign owner and stale revision
 // cannot delete, queue failure restores both row and relationship.
 require('fake-indexeddb/auto');const Dexie=require('dexie').default;
 const db=new Dexie('h-terminal-consultation');db.version(1).stores({consultas:'id,person_id',fornecimento_ciclos:'id,person_id',syncQueue:'++id',medicamentos:'id'});
 let owner='u',duringAuth=null,fail=false;
 const ports={'@/lib/db':{db},'@/lib/supabase/client':{supabase:{}},'@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>{if(duringAuth)await duringAuth();return {data:{user:owner?{id:owner}:null}}}},'@/lib/sync/enfileirarOperacao':{enfileirarOperacao:async(table,operation,payload)=>{if(fail&&table==='consultas')throw Error('synthetic queue failure');await db.syncQueue.add({table,operation,payload});}}};
 const repoBox={exports:{}};new Function('module','exports','require',ts.transpileModule(repo,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(repoBox,repoBox.exports,id=>{assert(Object.hasOwn(ports,id),id);return ports[id]});
 const actual=repoBox.exports.consultasRepository;
 const row={id:'c',user_id:'u',person_id:'p',updated_at:'2026-01-01T00:00:00Z'};
 const cycle={id:'cycle',user_id:'u',person_id:'p',consulta_id:'c',updated_at:row.updated_at};
 try{
  await db.consultas.put(row);await db.fornecimento_ciclos.put(cycle);
  owner='other';await assert.rejects(actual.delete('c','p'),/Conta da consulta/);
  assert.deepEqual(await db.consultas.get('c'),row);assert.equal(await db.syncQueue.count(),0);
  owner='u';duringAuth=()=>db.consultas.update('c',{updated_at:'new'});await assert.rejects(actual.delete('c','p'),/Consulta alterada/);duringAuth=null;
  assert.equal((await db.fornecimento_ciclos.get('cycle')).consulta_id,'c');
  await db.consultas.put(row);fail=true;await assert.rejects(actual.delete('c','p'),/synthetic queue failure/);fail=false;
  assert.deepEqual(await db.consultas.get('c'),row);assert.deepEqual(await db.fornecimento_ciclos.get('cycle'),cycle);assert.equal(await db.syncQueue.count(),0);
  await actual.delete('c','p');assert.equal(await db.consultas.get('c'),undefined);assert.equal((await db.fornecimento_ciclos.get('cycle')).consulta_id,null);assert.equal(await db.syncQueue.count(),2);
 }finally{await db.delete();}
 console.log('H terminal scoped feedback, reminder settlement and actual consultation rollback PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
