'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
function load(path,ports={}){
 const box={exports:{}};
 new Function('module','exports','require',ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(box,box.exports,id=>{assert(Object.hasOwn(ports,id),id);return ports[id]});
 return box.exports;
}
const pure=load('lib/health-supply/shared-supply-read-h.ts');
const uid='u',pid='p',row={id:'r',user_id:uid,person_id:pid};
const supply={processos:[row],ciclos:[],itens:[],documentos:[]};
const context={userId:uid,personId:pid,fornecimento:supply,prescriptionLinks:[],medicamentos:[row],retiradas:[],documentos:[],renovacoes:[]};
const snapshot={context,isLoading:false,error:null};
const plan=(source=snapshot,u=uid,p=pid)=>pure.sharedSupplyReadPlanH(source,u,p);
assert.equal(plan().mode,'ready');assert.strictEqual(plan().data.data,supply);assert.strictEqual(plan().data.meds,context.medicamentos);
assert.equal(plan({...snapshot,isLoading:true}).mode,'pending');assert.equal(plan(snapshot,'v',pid).mode,'pending');assert.equal(plan(snapshot,uid,'q').mode,'pending');
assert.equal(plan(null).mode,'fallback');assert.equal(plan({...snapshot,error:'synthetic'}).mode,'fallback');assert.equal(plan({...snapshot,context:{...context,prescriptionLinks:undefined}}).mode,'fallback');
assert.equal(pure.sharedSupplyReadPlanH(snapshot,undefined,pid).mode,'empty');
let source=snapshot,active=pid,owner=uid,reads=0,queries=[],retained;
const shared=load('hooks/useSharedSupplyReadPlan.ts',{'react':{useMemo:f=>f()},'@/contexts/HealthIntelligenceContext':{useOptionalHealthIntelligence:()=>source},'@/lib/health-supply/shared-supply-read-h':pure});
const common={'dexie-react-hooks':{useLiveQuery:f=>{queries.push(f);return retained}},'./useAuth':{useAuth:()=>({user:{id:owner}})},'./useActivePersonId':{useActivePersonId:()=>({activePersonId:active})},'./useSharedSupplyReadPlan':shared};
const overview=load('hooks/useSupplyOverview.ts',{...common,'@/lib/repositories/healthSupplyOverview':{getSupplyOverview:async(u,p)=>{reads+=9;return u===uid&&p===pid?plan().data:{data:{processos:[],ciclos:[],itens:[],documentos:[]},meds:[],withdrawals:[],files:[],renewals:[],prescriptionLinks:[]}}}}).useSupplyOverview;
const tables=Object.fromEntries(['fornecimentos','fornecimento_ciclos','fornecimento_itens','fornecimento_documentos'].map((key,i)=>[key,{where:()=>({equals:p=>({toArray:async()=>{reads++;return i===0?[row,{...row,user_id:'other'}].filter(r=>r.person_id===p):[]}})})}]));
const health=load('hooks/useHealthSupply.ts',{...common,'@/lib/db':{db:tables}}).useHealthSupply;
async function flush(){const current=queries;queries=[];return Promise.all(current.map(f=>f()))}
(async()=>{
 // Run the real hook query bodies through synthetic ports. Baseline one overview
 // (9 collections) plus one supply reader (4 collections) would read 13.
 assert.strictEqual(overview().meds,context.medicamentos);assert.strictEqual(health().data,supply);await flush();assert.equal(reads,0);
 // Cold navigation does not wait for the larger intelligence engine.
 source={...snapshot,isLoading:true};assert.equal(overview(),undefined);assert.equal(health().loading,true);
 const [coldOverview,coldSupply]=await flush();assert.equal(reads,13);
 retained=coldOverview;assert.deepEqual(overview(),coldOverview.data);await flush();
 retained=coldSupply;assert.equal(health().loading,false);assert.deepEqual(health().data.processos,[row]);await flush();
 // A retained result from the previous person is never usable.
 source=snapshot;active='q';retained=coldOverview;assert.equal(overview(),undefined);retained=coldSupply;assert.equal(health().loading,true);
 const [newOverview,newSupply]=await flush();assert.equal(newOverview.pid,'q');assert.deepEqual(newOverview.data.meds,[]);assert.deepEqual(newSupply.data.processos,[]);
 retained=newSupply;assert.equal(health().loading,false);await flush();
 active=pid;source=null;retained=undefined;reads=0;overview();health();const [a,b]=await flush();assert.equal(reads,13);assert.equal(a.uid,uid);assert.deepEqual(b.data.processos,[row]);
 retained=a;assert.deepEqual(overview(),a.data);await flush();retained=b;assert.equal(health().loading,false);assert.deepEqual(health().data.processos,[row]);await flush();
 active='q';assert.equal(health().loading,true);queries=[];source=snapshot;assert.equal(overview(),undefined);queries=[];active=pid;reads=0;assert.strictEqual(overview().meds,context.medicamentos);assert.strictEqual(health().data,supply);await flush();assert.equal(reads,0);
 console.log('H shared supply read PASS: 13 redundant collection reads -> 0 in ready shared scope; cold local path preserved; cross-scope retained data suppressed (synthetic query ports, not elapsed latency)');
})().catch(e=>{console.error(e);process.exitCode=1});
