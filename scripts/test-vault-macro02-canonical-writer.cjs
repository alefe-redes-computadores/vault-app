#!/usr/bin/env node
'use strict';
// Real repository methods and pure strict-compiled contracts. Transactional in-memory
// doubles deliberately do NOT certify IndexedDB, server RLS, or the Android runtime.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),Module=require('node:module');
const ts=require(process.env.VAULT_TYPESCRIPT||'typescript');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-m02-writer-'));let count=0;
const tsc=process.env.VAULT_TSC_JS||path.join(root,'node_modules/typescript/lib/tsc.js');
const args=['--strict','--esModuleInterop','--skipLibCheck','--target','ES2022','--module','commonjs','--moduleResolution','node','--outDir',dir,...fs.readdirSync(path.join(root,'lib/dose-premium')).filter(x=>x.endsWith('.ts')).map(x=>path.join(root,'lib/dose-premium',x))];
assert.equal(cp.spawnSync(fs.existsSync(tsc)?process.execPath:'tsc',fs.existsSync(tsc)?[tsc,...args]:args,{stdio:'inherit'}).status,0);
const unit=require(path.join(dir,'historical-unit.js')),ctx=require(path.join(dir,'stock-context.js'));
const cycle='11111111-1111-4111-8111-111111111111',otherCycle='22222222-2222-4222-8222-222222222222';
const med={id:'m',user_id:'u',person_id:'p',nome:'Synthetic',tipo_uso:'continuo',estoque_quantidade:12,estoque_ciclo_id:cycle,estoque_unidade_medida:'ml',estoque_gotas_por_ml:20,estoque_unidade_por_dose:5,updated_at:'2026-11-25T00:00:00Z',synced:true};
const currentDate='2026-11-25',takenAt='2026-11-25T11:00:00Z',declared=unit.declareDoseUnit('drop','declared');
let v51Receipt=null,v51Calls=[];
let state,depth=0,dispatch=0,failQueue=false,skipQueue=false,corruptStock=false,corruptDose=false,writer='premium',failAuthorityAt=0,authorityChecks=0,authorityPrepares=0,queueReads=0,medReads=0,onQueueRead=null,previewDepth=false;
const clone=x=>structuredClone(x);
function reset(m=med,logs=[]){v51Receipt=null;v51Calls=[];state={med:clone(m),logs:new Map(logs.map(r=>[r.id,clone(r)])),queue:new Map()};depth=0;dispatch=0;failQueue=false;skipQueue=false;corruptStock=false;corruptDose=false;writer='premium';failAuthorityAt=0;authorityChecks=0;authorityPrepares=0;queueReads=0;medReads=0;onQueueRead=null;previewDepth=false;}
const db={medicamentos:{get:async id=>{medReads++;return id===state.med.id?clone(state.med):undefined;},bulkGet:async ids=>{assert(depth);medReads++;return ids.map(id=>id===state.med.id?clone(state.med):undefined);},update:async(id,changes)=>{assert(depth);assert.equal(id,state.med.id);state.med={...state.med,...clone(changes)};if(corruptStock)state.med.estoque_quantidade+=.01;return 1;}},doseLogs:{get:async id=>clone(state.logs.get(id)),add:async row=>{assert(depth);assert(!state.logs.has(row.id));state.logs.set(row.id,clone(corruptDose?{...row,quantidade:99}:row));return row.id;},put:async row=>{assert(depth);state.logs.set(row.id,clone(corruptDose?{...row,quantidade:99}:row));return row.id;},delete:async id=>{assert(depth);state.logs.delete(id);},where:k=>({equals:v=>({filter:f=>({toArray:async()=>[...state.logs.values()].filter(r=>r[k]===v&&f(r)).map(clone)})})})},syncQueue:{toArray:async()=>{queueReads++;onQueueRead?.(queueReads);return [...state.queue.values()].map(clone);},where:k=>({equals:v=>({first:async()=>clone([...state.queue.values()].find(x=>x[k]===v)),and:f=>({toArray:async()=>[...state.queue.values()].filter(x=>{const field=k.includes('payload.medicamento_id')?'medicamento_id':'id';return Array.isArray(v)&&[x.payload.user_id,x.payload.person_id,x.payload[field]].every((value,i)=>value===v[i])&&f(x);}).map(clone)})})})},transaction:async(...a)=>{const backup=clone(state);depth++;try{return await a.at(-1)()}catch(e){state=backup;throw e;}finally{depth--;}}};
const atomic=require(path.join(dir,'atomic-envelope.js'));
const activeQueue=require(path.join(dir,'cutover-active-queue-r5.js'));
const queue=async(table,operation,payload,options)=>{assert(depth);assert.equal(options?.dispatchSync,false);if(failQueue)throw Error('queue failed');if(skipQueue)return;const chave=payload.macro02_atomic?atomic.atomicQueueKey(atomic.parseAtomicIntent(payload.macro02_atomic)):`${table}:${payload.id}`;state.queue.set(chave,{table,operation,chave,payload:clone(payload)});};
const filename=path.join(root,'lib/repositories/doseLogs.ts');const m=new Module(filename,module);m.paths=Module._nodeModulePaths(path.dirname(filename));
m.require=name=>{
 if(name.startsWith('@/lib/dose-premium/'))return require(path.join(dir,name.split('/').at(-1)+'.js'));
 if(name==='@/lib/sync/medication-chain'){const file=path.join(root,'lib/sync/medication-chain.ts'),child=new Module(file,m);child.require=m.require;child._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return child.exports;}
 if(name==='@/lib/sync/macro02-residual-write')return {runMacro02ResidualWrite:()=>{throw Error('unexpected residual writer in canonical dose contract');}};
 if(name==='@/lib/sync/macro02-authority')return {prepareMacro02ClinicalWrite:async uid=>{assert.equal(uid,'u');assert.equal(depth,0);authorityPrepares++;return {writer,epoch:writer==='premium'?cycle:undefined,assertCurrent:async()=>{assert.equal(depth>0,!previewDepth,'preview authority outside IDB; writer authority inside atomic transaction');if(++authorityChecks===failAuthorityAt)throw Error('authority invalidated');}};}};
 if(name==='@/lib/db')return {db,safeSetDoseLog:()=>{throw Error('unexpected legacy writer');},safeUpdateMedicamento:()=>{throw Error('unexpected ordinary stock writer');}};
 if(name==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:{id:'u'}},error:null})};
 if(name==='@/lib/supabase/client')return {supabase:{rpc:(name,args)=>({abortSignal:async signal=>{assert.equal(depth,0);assert(!signal.aborted);v51Calls.push({name,args});return {data:name==='vault_macro02_read_stock_count_v51'?v51Receipt:null,error:null};}})}};
 if(name==='@/lib/sync/enfileirarOperacao')return {enfileirarOperacao:queue,solicitarProcessamentoSync:()=>{assert.equal(depth,0);dispatch++;}};
 if(name==='@/lib/health-utils')return {getLocalTodayISO:()=>currentDate};
 if(name==='@/lib/medication-availability')return {hasKnownEmptyMedicationStock:r=>typeof r.estoque_quantidade==='number'&&Number.isFinite(r.estoque_quantidade)&&r.estoque_quantidade<=0};
 if(name==='@/lib/health-supply/temporary-course')return {TEMPORARY_COURSE_PREFIX:'course:',temporaryCourseSlots:()=>[],temporaryCourseNote:()=>''};
 return require(name);
};
m._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);const repo=m.exports.doseLogsRepository;
const base={personId:'p',medicamentoId:'m',data:currentDate,horario:'08:00',status:'taken',quantidade:5,tomadoEm:takenAt,unit:declared};
const confirm=patch=>repo.setStatus({...base,...patch});const ack=()=>{state.queue.clear();state.med.synced=true;for(const v of state.logs.values())v.synced=true;};
const old={id:'old',user_id:'u',person_id:'p',medicamento_id:'m',data:currentDate,horario:'08:00',quantidade:5,tomado_em:takenAt,dose_kind:'scheduled'};
const check=async(label,fn)=>{await fn();count++;console.log('PASS '+label);};
(async()=>{
 await check('dormant scheduled writer uses exactly the legacy row queue and no Premium fields',async()=>{reset({...med,estoque_ciclo_id:null,forma_farmaceutica:'gotas'});writer='legacy';const id=await confirm({unit:undefined,expected:null});const row=state.logs.get(id);assert.equal(row.unidade_dose,undefined);assert.equal(row.estoque_movimento,undefined);assert.equal(state.med.estoque_quantidade,11.75);assert.equal(state.queue.size,2);assert([...state.queue.values()].every(q=>q.payload.macro02_atomic===undefined));assert.equal(dispatch,1);});
 await check('dormant path does not silently discard explicit Premium unit',async()=>{reset({...med,estoque_ciclo_id:null});writer='legacy';const before=clone(state);await assert.rejects(confirm(),/unidade Premium/);assert.deepEqual(state,before);assert.equal(dispatch,0);});
 await check('dormant path never edits a protected medication cycle',async()=>{reset();writer='legacy';const before=clone(state);await assert.rejects(confirm({unit:undefined}),/Premium presente/);assert.deepEqual(state,before);});
 await check('authority invalidation before local commit rolls back facts and queue',async()=>{reset({...med,estoque_ciclo_id:null});writer='legacy';failAuthorityAt=2;const before=clone(state);await assert.rejects(confirm({unit:undefined}),/authority invalidated/);assert.deepEqual(state,before);assert.equal(dispatch,0);});
 await check('actual observed context cannot invent cycle or unit',()=>{const s={user_id:'u',person_id:'p',medicationId:'m'};assert.deepEqual(ctx.observedStockContext({...med,estoque_ciclo_id:null,estoque_unidade_medida:'frasco'},s),{...s,basis:'',unit:null,balance:12});assert.throws(()=>ctx.observedStockContext({...med,user_id:'x'},s));});
 await check('actual canonical scheduled writer creates debit evidence and one coupled queue',async()=>{reset();const id=await confirm({expected:null});const row=state.logs.get(id);assert.equal(row.unidade_dose,'drop');assert.equal(row.tomado_em,takenAt.replace('00Z','00.000Z'));assert.equal(row.estoque_movimento.receipt.amount,.25);assert.equal(row.estoque_movimento.receipt.basis,cycle);assert.equal(row.estoque_movimento.receipt.doseId,id);assert.equal(state.med.estoque_quantidade,11.75);assert.equal(state.med.estoque_ciclo_id,cycle);assert.equal(state.queue.size,1);assert.equal([...state.queue.values()][0].payload.macro02_atomic.delta,.25);assert.equal([...state.queue.values()][0].payload.macro02_epoch,cycle);const queued=[...state.queue.values()];assert.deepEqual(activeQueue.countMacro02ActivePending(queued,'u',cycle),{legacy:0,premium:1,unclassified:0});assert.deepEqual(activeQueue.countMacro02ActivePending(queued,'u',otherCycle),{legacy:0,premium:0,unclassified:1});const stale=clone(queued);delete stale[0].payload.macro02_epoch;assert.deepEqual(activeQueue.countMacro02ActivePending(stale,'u',cycle),{legacy:0,premium:0,unclassified:1});assert.equal(dispatch,1);});
 await check('actual planned course confirmation preserves identity and course note',async()=>{const planned={...old,tomado_em:undefined,dose_kind:'planned',motivo:'Tratamento temporário · 2026-11-25 · 5 dia(s)'};reset(med,[planned]);const id=await confirm({expected:planned});const saved=state.logs.get(id);assert.equal(id,planned.id);assert.equal(saved.dose_kind,'planned');assert.equal(saved.motivo,planned.motivo);assert.equal(saved.unidade_dose,'drop');assert(saved.tomado_em);assert.equal(state.logs.size,1);assert.equal([...state.queue.values()][0].payload.macro02_atomic.after.motivo,planned.motivo);});
 await check('actual canonical reversal uses original receipt not current conversion',async()=>{reset();const id=await confirm();ack();state.med.estoque_gotas_por_ml=40;await repo.removeById({personId:'p',id});assert.equal(state.med.estoque_quantidade,12);assert.equal(state.logs.size,0);assert.equal([...state.queue.values()][0].payload.macro02_atomic.delta,-.25);});
 await check('actual canonical reversal after new cycle is blocked',async()=>{reset();const id=await confirm();ack();state.med.estoque_ciclo_id=otherCycle;const before=clone(state);await assert.rejects(repo.removeById({personId:'p',id}),/estoque foi alterado/);assert.deepEqual(state,before);});
 await check('actual protected edit debits difference not total',async()=>{reset();const id=await confirm();ack();const original=clone(state.logs.get(id));await confirm({quantidade:10,expected:original});assert.equal(state.med.estoque_quantidade,11.5);assert.equal(state.logs.get(id).estoque_movimento.receipt.amount,.5);assert.equal([...state.queue.values()][0].payload.macro02_atomic.delta,.25);});
 await check('actual time-only correction preserves receipt',async()=>{reset();const id=await confirm();ack();const original=clone(state.logs.get(id));await confirm({tomadoEm:'2026-11-25T12:00:00Z',expected:original});assert.deepEqual(state.logs.get(id).estoque_movimento,original.estoque_movimento);assert.equal(state.med.estoque_quantidade,11.75);});
 await check('actual legacy reversal cannot recalculate from present conversion',async()=>{reset(med,[old]);const before=clone(state);await assert.rejects(repo.removeById({personId:'p',id:'old'}),/Movimentação antiga desconhecida/);assert.deepEqual(state,before);});
 await check('explicit legacy historical correction does not alter current stock',async()=>{reset(med,[old]);await repo.removeById({personId:'p',id:'old',adjustStock:false});assert.equal(state.med.estoque_quantidade,12);assert.equal(state.logs.size,0);assert.equal([...state.queue.values()][0].payload.macro02_atomic.delta,0);});
 await check('actual independent SOS and scheduled write maintain separate identities',async()=>{reset();const independent=await repo.registrarTomadaAvulsa({personId:'p',medicamentoId:'m',data:currentDate,horario:'08:00',quantidade:5,doseKind:'sos',motivo:'Synthetic',unit:declared,tomadoEm:takenAt});ack();const id=await confirm({expected:null});assert.notEqual(id,independent);assert.equal(state.logs.get(independent).dose_kind,'sos');assert.equal(state.logs.get(independent).motivo,'Synthetic');assert.equal(state.logs.size,2);assert.equal(state.med.estoque_quantidade,11.5);});
 await check('actual duplicate scheduled rows fail closed',async()=>{reset(med,[old,{...old,id:'dup'}]);const before=clone(state);await assert.rejects(confirm(),/duplicados/);assert.deepEqual(state,before);});
 await check('actual stale review rejects replacement',async()=>{reset(med,[old]);await assert.rejects(confirm({expected:null}),/Dose alterada/);assert.equal(state.logs.size,1);});
 await check('actual queue error rolls back both facts',async()=>{reset();failQueue=true;const before=clone(state);await assert.rejects(confirm(),/queue failed/);assert.deepEqual(state,before);assert.equal(dispatch,0);});
 await check('actual anti-echo silent skip rolls back both facts',async()=>{reset();skipQueue=true;const before=clone(state);await assert.rejects(confirm(),/Fila não confirmou/);assert.deepEqual(state,before);assert.equal(dispatch,0);});
 await check('actual mismatched persisted stock is rejected',async()=>{reset();corruptStock=true;const before=clone(state);await assert.rejects(confirm(),/Movimentação efetiva/);assert.deepEqual(state,before);});
 await check('actual mismatched persisted dose is rejected',async()=>{reset();corruptDose=true;const before=clone(state);await assert.rejects(confirm(),/Dose efetivamente/);assert.deepEqual(state,before);});
 await check('actual cross-owner or cross-person medication cannot change',async()=>{for(const patch of [{user_id:'x'},{person_id:'x'},{user_id:undefined}]){reset({...med,...patch});await assert.rejects(confirm());assert.equal(state.logs.size,0);assert.equal(state.med.estoque_quantidade,12);}});
 await check('actual missing explicit unit with cycle cannot debit silently',async()=>{reset();await assert.rejects(confirm({unit:undefined}),/unidade administrada/);assert.equal(state.logs.size,0);});
 await check('actual unproven stock requires explicit no-movement choice',async()=>{reset({...med,estoque_ciclo_id:undefined});const before=clone(state);await assert.rejects(confirm(),/Movimentação não comprovada/);assert.deepEqual(state,before);assert.equal(dispatch,0);const id=await confirm({adjustStock:false});assert.equal(state.logs.get(id).estoque_movimento.state,'not_applied');assert.equal(state.logs.get(id).estoque_movimento.reason,'historical_review');assert.equal(state.med.estoque_quantidade,12);});
 await check('transverse SOS and extra refuse missing basis, unknown balance and incompatible unit before any write',async()=>{for(const kind of ['sos','extra'])for(const patch of [{estoque_ciclo_id:null},{estoque_quantidade:null},{estoque_unidade_medida:'comprimidos'}]){reset({...med,...patch});const before=clone(state);const args={personId:'p',medicamentoId:'m',data:currentDate,horario:'08:00',quantidade:5,doseKind:kind,unit:declared,tomadoEm:takenAt};await assert.rejects(repo.registrarTomadaAvulsa(args),/Movimentação não comprovada/);assert.deepEqual(state,before);assert.equal(dispatch,0);const id=await repo.registrarTomadaAvulsa({...args,adjustStock:false});assert.equal(state.logs.get(id).estoque_movimento.state,'not_applied');assert.equal(state.med.estoque_quantidade,patch.estoque_quantidade===null?null:12);}});
 await check('transverse durable unit suggestion respects presentation, active owner and factual history',()=>{const h=require(path.join(dir,'home-review.js'));const owner={user_id:'u',person_id:'p'};const m={...med,formato:'comprimido',dosagem:'5 mg',estoque_unidade_medida:'comp.',estoque_unidade_por_dose:1};const habit={presentation:h.administrationPresentation(m),unit:unit.declareDoseUnit('tablet','declared')};const configured={...m,contexto_clinico_m1:{dose_habitual_r02:habit}};const draft=h.preferredAdministrationDraft(h.administrationReview(configured,owner,null,1));assert.equal(draft.code,'tablet');assert.equal(draft.quantity,'1');assert.equal(draft.unitReviewed,true);assert.equal(draft.noStock,false);for(const changed of [{...configured,dosagem:'10 mg'},{...configured,person_id:'other'},{...configured,contexto_clinico_m1:{dose_habitual_r02:null}},{...m}])assert.equal(h.preferredAdministrationDraft(h.administrationReview(changed,owner,null,1)).code,null);assert.equal(h.preferredAdministrationDraft(h.administrationReview(configured,owner,old,1)).code,null);const previous={...old,...declared};assert.equal(h.preferredAdministrationDraft(h.administrationReview(configured,owner,previous,1)).code,'drop');});
 await check('transverse canonical SOS/extra use equivalent stock aliases and never double-debit scheduled correction',async()=>{const m={...med,estoque_unidade_medida:'comp.',estoque_gotas_por_ml:null,estoque_unidade_por_dose:1};const tablet=unit.declareDoseUnit('tablet','declared');reset(m);const args={personId:'p',medicamentoId:'m',data:currentDate,horario:'08:00',quantidade:1,unit:tablet,tomadoEm:takenAt};for(const kind of ['sos','extra']){const id=await repo.registrarTomadaAvulsa({...args,doseKind:kind});assert.equal(state.logs.get(id).estoque_movimento.receipt.amount,1);ack();}const id=await confirm({quantidade:1,unit:tablet});const saved=clone(state.logs.get(id));ack();await confirm({quantidade:1,unit:tablet,expected:saved,tomadoEm:'2026-11-25T12:00:00Z'});assert.equal(state.med.estoque_quantidade,9);assert.deepEqual(state.logs.get(id).estoque_movimento,saved.estoque_movimento);assert.equal(state.logs.size,3);});
 // H01 physical report 07/12: yesterday vs now through the actual repository.
 // Synthetic V51 committed receipt, legacy operation ID distinct from the stock cycle.
 const countSnapshot=require(path.join(dir,'stock-cycle.js')).captureStockCount;
 const retroDay='2026-11-24',countAt=retroDay+'T12:00:30Z';
 function retroFixture(n,withProof,usage='continuo'){
   const basis='33333333-3333-4333-8333-'+String(n).padStart(12,'0');
   const op='44444444-4444-4444-8444-'+String(n).padStart(12,'0');
   const current={...med,tipo_uso:usage,estoque_ciclo_id:basis,estoque_data_referencia:retroDay,updated_at:currentDate+'T10:00:00Z'};
   reset(current);
   const scope={user_id:'u',person_id:'p',medicationId:'m'},after=ctx.observedStockContext(current,scope);
   const priorAt=retroDay+'T10:00:00Z',before={...after,basis:'',balance:10};
   const snapshot=(stock,at)=>countSnapshot({...current,estoque_quantidade:stock.balance,estoque_ciclo_id:stock.basis||null,updated_at:at});
   const intent=atomic.parseStockAtomicIntent({version:2,operationId:op,mode:'count',previous:null,after:null,stockBefore:before,stockAfter:after,stockRevisionBefore:priorAt,stockRevisionAfter:countAt,stockReferenceAfter:retroDay,predecessor:null,sequence:1,beforeCount:snapshot(before,priorAt),afterCount:snapshot(after,countAt),acquisition:null,countedCurrentStock:12,initialStockQuantity:null});
   if(withProof)v51Receipt={account_id:'u',person_id:'p',medication_id:'m',basis,fence_id:'m02-stock-count-v51:u:'+cycle,complete:true,rows:[{operation_id:op,status:'committed',request:intent,ack:{version:2,operationId:op,stock:after,stockRevision:countAt,stockReference:retroDay,stockSnapshot:intent.afterCount,acquisition:null}}]};
   return basis;
 }
 await check('Guardian H01 actual scheduled, SOS and extra yesterday: before count no debit, after count exactly one, absent proof keeps fact',async()=>{
   let n=1;
   for(const kind of ['scheduled','sos','extra'])for(const scenario of ['covered','later','unknown']){
     const basis=retroFixture(n++,scenario!=='unknown');
     const hour=scenario==='later'?'13:00':'11:00';
     const at=retroDay+'T'+hour+':00Z';
     const args={personId:'p',medicamentoId:'m',data:retroDay,horario:hour,quantidade:5,tomadoEm:at,unit:declared,automaticStock:true,adjustStock:true};
     const id=kind==='scheduled'?await confirm({...args,expected:null}):await repo.registrarTomadaAvulsa({...args,doseKind:kind});
     const saved=state.logs.get(id),envelope=[...state.queue.values()][0].payload.macro02_atomic;
     assert.equal(saved.data,retroDay);assert.equal(saved.dose_kind,kind);assert.equal(Date.parse(saved.tomado_em),Date.parse(at));
     assert.equal(state.logs.size,1);assert.equal(state.queue.size,1);assert.equal(dispatch,1);
     assert.equal(v51Calls[0].name,'vault_macro02_read_stock_count_v51');assert.deepEqual(v51Calls[0].args,{p_epoch:cycle,p_person:'p',p_medication:'m',p_basis:basis});
     assert.equal(state.med.estoque_quantidade,scenario==='later'?11.75:12);
     assert.equal(envelope.delta,scenario==='later'?.25:0);
     if(scenario==='later'){assert.equal(saved.estoque_movimento.state,'applied');assert.equal(saved.estoque_movimento.receipt.basis,basis);}
     else {assert.equal(saved.estoque_movimento.state,'not_applied');assert.equal(saved.estoque_movimento.reason,scenario==='covered'?'historical_review':'unavailable_basis');}
     if(kind==='scheduled'){
       const prior=clone(saved);await confirm({...args,expected:prior});assert.equal(state.logs.size,1);assert.equal(state.med.estoque_quantidade,scenario==='later'?11.75:12);
     }
   }
 });
 // ST01/ST02: three distinct historical events, never replay a persisted fact.
 await check('ST01 three historical independent records preserve receipts, balance and ordered outbox across usage types',async()=>{
   for(const [idx,usage] of ['continuo','temporario','sos','esporadico'].entries()){
     for(const [scenarioIndex,scenario] of ['covered','later','unknown'].entries()){
       const basis=retroFixture(600+idx*10+scenarioIndex,scenario!=='unknown',usage),kind=['sos','esporadico'].includes(usage)?'sos':'extra';
       const immutable=[];
       for(let i=0;i<3;i++){
         const hour=(scenario==='later'?'13':'11')+':'+String(i).padStart(2,'0'),at=retroDay+'T'+hour+':00Z';
         const id=await repo.registrarTomadaAvulsa({personId:'p',medicamentoId:'m',data:retroDay,horario:hour,quantidade:5,doseKind:kind,unit:declared,tomadoEm:at,automaticStock:true,adjustStock:true,motivo:'Synthetic event'});
         const saved=state.logs.get(id);assert.equal(saved.dose_kind,kind);assert.equal(saved.data,retroDay);assert.equal(Date.parse(saved.tomado_em),Date.parse(at));
         assert.equal(state.logs.size,i+1);assert.equal(state.queue.size,i+1);assert.equal(dispatch,i+1);
         assert.equal(state.med.estoque_quantidade,scenario==='later'?12-(i+1)*.25:12);
         const chain=atomic.medicationPending([...state.queue.values()],{user_id:'u',person_id:'p',medicationId:'m'});
         assert.equal(chain.length,i+1);assert.equal(chain[i].sequence,i+1);assert.equal(chain[i].delta,scenario==='later'?.25:0);
         if(i)assert.equal(chain[i].predecessor,chain[i-1].operationId);
         assert.equal(chain[i].after.id,id);
         if(scenario==='later'){assert.equal(saved.estoque_movimento.state,'applied');assert.equal(saved.estoque_movimento.receipt.basis,basis);assert.equal(saved.estoque_movimento.receipt.doseId,id);}
         else assert.deepEqual(saved.estoque_movimento,{state:'not_applied',reason:scenario==='covered'?'historical_review':'unavailable_basis'});
         for(const prior of immutable)assert.deepEqual(state.queue.get(prior.chave),prior);
         immutable.splice(0,immutable.length,...[...state.queue.values()].map(clone));
       }
     }
   }
 });
 await check('actual insufficient batch stock rolls back',async()=>{reset({...med,estoque_quantidade:.1});await assert.rejects(confirm({requireRegisteredStock:true}),/insuficiente/);assert.equal(state.logs.size,0);});
 const noStock={status:'ignored',motivo:'sem_estoque',unit:undefined,quantidade:undefined,expected:null,onlyIfPending:true,requireKnownEmptyStock:true,adjustStock:false};
 await check('explicit zero stock non-take preserves zero, no inferred amount or movement',async()=>{reset({...med,estoque_quantidade:0});const id=await confirm(noStock);const saved=state.logs.get(id);assert.equal(saved.motivo,'sem_estoque');assert(saved.ignorado_em);assert(!saved.tomado_em);assert.equal(saved.quantidade,undefined);assert.equal(state.med.estoque_quantidade,0);assert.equal([...state.queue.values()][0].payload.macro02_atomic.delta,0);});
 await check('non-take stock revalidation rejects unknown, replenished, and future stock before writes',async()=>{for(const balance of [undefined,null,1]){reset({...med,estoque_quantidade:balance});await assert.rejects(confirm(noStock),/saldo mudou/);assert.equal(state.logs.size,0);assert.equal(state.queue.size,0);}reset({...med,estoque_quantidade:0});await assert.rejects(confirm({...noStock,data:'2099-01-01'}),/não venceu/);assert.equal(state.logs.size,0);});
 await check('empty stock does not authorize automatic or contradictory non-take',async()=>{reset({...med,estoque_quantidade:0});await assert.rejects(confirm({...noStock,onlyIfPending:false}),/incompleta/);await assert.rejects(confirm({...noStock,motivo:'nao_realizada'}),/incompleta/);assert.equal(state.logs.size,0);});
 await check('legacy scheduled and independent calls cannot bypass evidence even without a cycle',async()=>{reset({...med,estoque_ciclo_id:undefined});const before=clone(state);await assert.rejects(confirm({unit:undefined}),/unidade administrada/);await assert.rejects(repo.registrarTomadaAvulsa({personId:'p',medicamentoId:'m',data:currentDate,horario:'08:00',quantidade:5,tomadoEm:takenAt}),/unidade administrada/);assert.deepEqual(state,before);});
 await check('configured dose is never copied into a new fact without stated amount',async()=>{reset({...med,estoque_ciclo_id:undefined});const id=await confirm({quantidade:undefined,adjustStock:false});assert.equal(state.logs.get(id).quantidade,undefined);assert.equal(state.med.estoque_quantidade,12);assert.equal(state.queue.size,1);});
 await check('scheduled suggestion is not an administered quantity',async()=>{const pending={...old,tomado_em:undefined,dose_kind:'planned'};reset(med,[pending]);const id=await confirm({quantidade:undefined,adjustStock:false});assert.equal(state.logs.get(id).quantidade,undefined);assert.equal(state.med.estoque_quantidade,12);});
 await check('first factual record freezes scoped cadastro and catalog evidence, subsequent correction cannot rehydrate',async()=>{reset({...med,dosagem:'5 mg',formato:'gota',cores:['#123456'],catalog_snapshot:{schema:1,lookup_key:'synthetic',resolved_at:takenAt,match_kind:'exact',reference:{id:'reference-original',activeIngredient:'Synthetic'}}});const id=await confirm();const saved=clone(state.logs.get(id));assert.equal(saved.farmaco_snapshot.nome,'Synthetic');assert.equal(saved.farmaco_snapshot.dosagem,'5 mg');assert.equal(saved.farmaco_snapshot.catalog_snapshot.reference.id,'reference-original');ack();state.med.nome='Renamed';state.med.dosagem='10 mg';await confirm({expected:saved,tomadoEm:'2026-11-25T12:00:00Z'});assert.deepEqual(state.logs.get(id).farmaco_snapshot,saved.farmaco_snapshot);const queued=[...state.queue.values()][0].payload.macro02_atomic;assert.deepEqual(queued.after.farmaco_snapshot,saved.farmaco_snapshot);});
 await check('legacy factual correction never backfills a newly captured cadastro',async()=>{reset(med,[old]);const id=await confirm({expected:old,adjustStock:false});assert.equal(state.logs.get(id).farmaco_snapshot,undefined);});
 await check('actual future taken instant fails closed',async()=>{reset();await assert.rejects(confirm({tomadoEm:'2099-01-01T00:00:00Z'}),/não futuro/);assert.equal(state.logs.size,0);});
 await check('actual pending coupled intentions remain immutable and ordered',async()=>{reset();await confirm();const first=clone([...state.queue.values()][0]);await confirm({quantidade:8});assert.equal(state.queue.size,2);assert.deepEqual(state.queue.get(first.chave),first);const chain=atomic.medicationPending([...state.queue.values()],{user_id:'u',person_id:'p',medicationId:'m'});assert.equal(chain[1].predecessor,chain[0].operationId);assert.equal(chain[1].sequence,2);assert.equal(chain[1].stockBefore.balance,11.75);assert.equal(state.med.estoque_quantidade,11.6);});
 const preview=async(selected,scope={user_id:'u',person_id:'p'},onStockIssue)=>{previewDepth=true;try{return await repo.assertCollectiveStock(scope,selected,'2026-11-25T23:00:00Z',onStockIssue);}finally{previewDepth=false;}};
 await check('PERF11 bounded collective prepares are exact, one-use, ordered, and revocable',async()=>{
  reset();const inputs=[{...base,expected:null,onlyIfPending:true,automaticStock:true,requireRegisteredStock:true},{...base,horario:'09:00',expected:null,onlyIfPending:true,automaticStock:true,requireRegisteredStock:true}];
  // The real runtime separately verifies concurrent same-account in-flight
  // sharing. Here exercise actual repository ticket validation + atomic write.
  const tickets=await repo.prepareCollectiveStatusWave({user_id:'u',person_id:'p'},inputs);
  assert.equal(authorityPrepares,2);assert.equal(state.logs.size,0);assert.equal(state.queue.size,0);
  const first=await repo.setStatus({...inputs[0],collectivePreparation:tickets[0]});assert(state.logs.has(first));assert.equal(authorityPrepares,2);assert.equal(state.queue.size,1);assert.equal(dispatch,0);
  await assert.rejects(repo.setStatus({...inputs[0],collectivePreparation:tickets[0]}),/revisão coletiva mudou/);
  const saved=clone(state);await assert.rejects(repo.setStatus({...inputs[1],quantidade:6,collectivePreparation:tickets[1]}),/revisão coletiva mudou/);assert.deepEqual(state,saved);
  repo.releaseCollectiveStatusWave(tickets);assert.equal(dispatch,1); // partial success wakes once even after rejection
  repo.releaseCollectiveStatusWave(tickets);assert.equal(dispatch,1);
  await assert.rejects(repo.prepareCollectiveStatusWave({user_id:'u',person_id:'p'},[inputs[1],inputs[1]]),/repetidos/);
  const next=await repo.prepareCollectiveStatusWave({user_id:'u',person_id:'p'},[inputs[1]]);
  repo.releaseCollectiveStatusWave(next);await assert.rejects(repo.setStatus({...inputs[1],collectivePreparation:next[0]}),/revisão coletiva mudou/);
  reset();const revoked=await repo.prepareCollectiveStatusWave({user_id:'u',person_id:'p'},[inputs[0]]);failAuthorityAt=1;const before=clone(state);
  await assert.rejects(repo.setStatus({...inputs[0],collectivePreparation:revoked[0]}),/authority invalidated/);assert.deepEqual(state,before);repo.releaseCollectiveStatusWave(revoked);assert.equal(dispatch,0);
  reset();const good=await repo.prepareCollectiveStatusWave({user_id:'u',person_id:'p'},inputs);
  try{await repo.setStatus({...inputs[0],collectivePreparation:good[0]});await repo.setStatus({...inputs[1],collectivePreparation:good[1]});assert.equal(state.queue.size,2);assert.equal(dispatch,0);}
  finally{repo.releaseCollectiveStatusWave(good);}
  assert.equal(dispatch,1);assert.equal(v51Calls.length,0);assert.equal(state.med.estoque_quantidade,11.5);
  // The live pending chain—not the ticket—is what proves the earlier bound.
  // Refuse foreign epoch, missing chain/tail, or preimage reversal, and never
  // convert an earlier bound into physical count coverage.
  const chronology=require(path.join(dir,'stock-chronology.js'));
  const rows=[...state.queue.values()],stock=ctx.observedStockContext(state.med,{user_id:'u',person_id:'p',medicationId:'m'}),revision=state.med.updated_at;
  assert.equal(chronology.doseChainRevisionBound(rows,stock,revision,cycle),med.updated_at);
  assert.equal(chronology.doseChainRevisionBound(rows,stock,revision,otherCycle),revision);
  assert.equal(chronology.doseChainRevisionBound(rows.slice(0,1),stock,revision,cycle),revision);
  assert.equal(chronology.doseChainRevisionBound([],stock,revision,cycle),revision);
  assert.equal(chronology.doseChainRevisionBound(rows,{...stock,balance:99},revision,cycle),revision);
  assert.equal(chronology.decideStockChronology(stock,med.updated_at,'2026-11-24T11:00:00Z',revision,null),'unresolved');
  reset();const expired=await repo.prepareCollectiveStatusWave({user_id:'u',person_id:'p'},inputs);
  await repo.setStatus({...inputs[0],collectivePreparation:expired[0]});assert.equal(state.queue.size,1);
  await new Promise(resolve=>setTimeout(resolve,150));assert.equal(dispatch,1);
  try{await repo.setStatus({...inputs[1],collectivePreparation:expired[1]});assert.equal(dispatch,2);}
  finally{repo.releaseCollectiveStatusWave(expired);}
  assert.equal(dispatch,2);assert.equal(state.queue.size,2);assert.equal(v51Calls.length,0);assert.equal(state.med.estoque_quantidade,11.5);
 });
 await check('PERF11 first-wave overlap waits for stock check and disposes tickets on refusal',async()=>{
  const scope={user_id:'u',person_id:'p'},input={...base,expected:null,onlyIfPending:true,automaticStock:true,requireRegisteredStock:true};
  const overlap=m.exports.prepareCheckedCollectiveStatusWave;
  const original=repo.prepareCollectiveStatusWave;
  let issued=[],signalPrepared,checkRelease;
  const prepared=new Promise(resolve=>{signalPrepared=resolve;});
  const stockCheck=new Promise(resolve=>{checkRelease=resolve;});
  repo.prepareCollectiveStatusWave=async(...args)=>{issued=await original(...args);signalPrepared();return issued;};
  try{
   reset();let returned=false;
   const pending=overlap(scope,[input],()=>stockCheck).then(value=>{returned=true;return value;});
   await prepared;assert.equal(returned,false);assert.equal(state.logs.size,0);assert.equal(state.queue.size,0);assert.equal(dispatch,0);
   checkRelease();const tickets=await pending;assert.equal(tickets[0],issued[0]);repo.releaseCollectiveStatusWave(tickets);
   reset();let rejectCheck,signalSecond;
   const rejected=new Promise((_,reject)=>{rejectCheck=reject;});
   const secondPrepared=new Promise(resolve=>{signalSecond=resolve;});
   repo.prepareCollectiveStatusWave=async(...args)=>{issued=await original(...args);signalSecond();return issued;};
   const denied=overlap(scope,[input],()=>rejected);const refused=assert.rejects(denied,/stock check refused/);
   await secondPrepared;rejectCheck(Error('stock check refused'));await refused;
   await assert.rejects(repo.setStatus({...input,collectivePreparation:issued[0]}),/revisão coletiva mudou/);
   assert.equal(state.logs.size,0);assert.equal(state.queue.size,0);assert.equal(dispatch,0);
   reset();repo.prepareCollectiveStatusWave=original;
   await assert.rejects(overlap(scope,[input,input],()=>Promise.resolve()),/repetidos/);
   assert.equal(state.queue.size,0);assert.equal(dispatch,0);
  }finally{repo.prepareCollectiveStatusWave=original;}
 });
 await check('transversal collective helper preserves explicit non-take identity, partial results and one wake',async()=>{
   reset({...med,estoque_quantidade:0});
   const nonTake={personId:'p',medicamentoId:'m',data:currentDate,horario:'08:00',status:'ignored',motivo:'sem_estoque',expected:null,onlyIfPending:true,requireKnownEmptyStock:true,adjustStock:false};
   const tickets=await repo.prepareCollectiveStatusWave({user_id:'u',person_id:'p'},[nonTake]);
   const before=clone(state);
   await assert.rejects(repo.setStatus({...nonTake,motivo:'nao_realizada',requireKnownEmptyStock:false,collectivePreparation:tickets[0]}),/revisão coletiva mudou/);
   assert.deepEqual(state,before);repo.releaseCollectiveStatusWave(tickets);assert.equal(dispatch,0);
   const results=[],failures=[];
   await m.exports.runCollectiveStatusWaves({user_id:'u',person_id:'p'},[
    {value:'first',input:nonTake},{value:'second',input:{...nonTake,horario:'09:00'}},{value:'third',input:{...nonTake,horario:'10:00'}}
   ],async(value,ticket,input)=>{
    if(value==='second')throw Error('synthetic live context changed');
    const id=await repo.setStatus({...input,collectivePreparation:ticket});results.push(value);
    assert.equal(state.logs.get(id).motivo,'sem_estoque');
   },(value,error)=>failures.push([value,String(error)]));
   assert.deepEqual(results,['first','third']);assert.equal(failures.length,1);assert.equal(failures[0][0],'second');
   assert.equal(state.logs.size,2);assert.equal(state.queue.size,2);assert.equal(state.med.estoque_quantidade,0);assert.equal(dispatch,1);
 });
 await check('Hoje extracted controller preserves ordered explicit selection, local readback and context invalidation',async()=>{
   const file=path.join(root,'lib/today/execute-dose-batch.ts'),child=new Module(file,m);
   child.require=name=>name==='@/lib/repositories/doseLogs'?m.exports:name==='@/lib/user-operation-feedback'?{operationFeedback:(e,label)=>label+': '+String(e)}:m.require(name);
   child._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
   const {executeTodayDoseBatch}=child.exports,{captureHomeDoseReview}=require(path.join(dir,'home-review.js'));
   const scope={user_id:'u',person_id:'p'};
   const entries=['08:00','09:00','10:00'].map(horario=>({key:horario,item:{medicamentoId:'m',medicamentoNome:'Synthetic',horario,tomada:false,ignorada:false},review:captureHomeDoseReview({...scope,medicamento_id:'m',data:currentDate,horario},[],5),excluded:null,knownEmpty:false}));
   const confirmed=new Map(entries.slice(0,2).map(e=>[e.key,{quantity:5,unit:declared,adjustStock:true}]));
   const common={entries,scope,day:currentDate,liveItems:()=>entries.map(e=>e.item),stillCurrent:()=>true};
   const taken={...common,kind:'taken',startedAt:'2026-11-25T23:00:00Z',actual:takenAt,confirmed,deselected:new Set(['10:00'])};
   reset();let rows=await executeTodayDoseBatch(taken);
   assert.deepEqual(rows.map(e=>e.state),['saved','saved','excluded']);assert.equal(state.logs.size,2);assert.equal(state.queue.size,2);assert.equal(state.med.estoque_quantidade,11.5);assert.equal(dispatch,1);
   reset();rows=await executeTodayDoseBatch({...taken,stillCurrent:()=>state.logs.size===0});
   assert.deepEqual(rows.map(e=>e.state),['saved','excluded','excluded']);assert.equal(state.logs.size,1);assert.equal(state.queue.size,1);assert.equal(state.med.estoque_quantidade,11.75);assert.equal(dispatch,1);
   reset({...med,estoque_quantidade:0});rows=await executeTodayDoseBatch({...common,kind:'ignored',selected:new Set(['09:00'])});
   assert.deepEqual(rows.map(e=>e.state),['excluded','saved','excluded']);assert.equal(state.logs.size,1);assert.equal(state.queue.size,1);assert.equal(state.med.estoque_quantidade,0);assert.equal([...state.logs.values()][0].motivo,'sem_estoque');assert.equal(dispatch,1);
 });
 const selection=(n,id='m')=>Array.from({length:n},()=>({medicationId:id,actualAt:takenAt,quantity:5,unit:declared}));
 await check('collective preview uses one coherent local image when no network proof is required',async()=>{
   for(const n of [1,10]){
    reset();for(let i=0;i<10000;i++)state.queue.set('unrelated:'+i,{table:'documents',payload:{id:'unrelated:'+i,user_id:'u',person_id:'p'}});
    const before=clone(state);await preview(selection(n));assert.equal(queueReads,1);assert.equal(medReads,1);assert.equal(v51Calls.length,0);assert.equal(authorityChecks,1);assert.deepEqual(state,before);assert.equal(dispatch,0);
   }
 });
 const historicalSelection=()=>selection(2).map(item=>({...item,actualAt:retroDay+'T13:00:00Z'}));
 await check('collective preview obtains historical proof outside transaction and revalidates two coherent local images',async()=>{
   retroFixture(501,true);const before=clone(state);await preview(historicalSelection());assert.equal(queueReads,2);assert.equal(medReads,2);assert.equal(v51Calls.length,1);assert.equal(authorityChecks,3);assert.deepEqual(state,before);assert.equal(dispatch,0);
 });
 await check('collective preview rejects cumulative insufficiency before any write',async()=>{
   reset({...med,estoque_quantidade:.3});const before=clone(state);const issues=[];
   await assert.rejects(preview(selection(2),undefined,id=>issues.push(id)),/saldo não cobre/);
   assert.deepEqual(issues,['m']);assert.deepEqual(state,before);assert.equal(dispatch,0);
 });
 await check('collective preview preserves owner, person and global malformed metadata protections',async()=>{
   reset();await assert.rejects(preview(selection(1),{user_id:'u',person_id:'other'}),/fora do contexto/);
   reset();state.queue.set('foreign-anchor',{table:'renovacoes',payload:{id:'other',user_id:'foreign',person_id:'foreign',macro02_metadata:{invalid:true}}});
   const before=clone(state);await assert.rejects(preview(selection(1)),/Intenção clínica anterior/);assert.deepEqual(state,before);assert.equal(dispatch,0);
 });
 await check('collective preview rejects a scoped legacy queue and ignores unrelated legacy rows',async()=>{
   reset();state.queue.set('foreign',{table:'doseLogs',payload:{id:'d',user_id:'other',person_id:'p',medicamento_id:'m'}});await preview(selection(1));
   reset();state.queue.set('legacy',{table:'doseLogs',payload:{id:'d',user_id:'u',person_id:'p',medicamento_id:'m'}});
   await assert.rejects(preview(selection(1)),/alteração antiga/);assert.equal(dispatch,0);
 });
 await check('collective preview detects changed stock or outbox before independent writers can start',async()=>{
   retroFixture(502,true);onQueueRead=n=>{if(n===2)state.med.estoque_quantidade=11;};await assert.rejects(preview(historicalSelection()),/estoque ou a fila mudou/);assert.equal(v51Calls.length,1);assert.equal(state.logs.size,0);assert.equal(dispatch,0);
   retroFixture(503,true);onQueueRead=n=>{if(n===2)state.queue.set('legacy',{table:'doseLogs',payload:{id:'d',user_id:'u',person_id:'p',medicamento_id:'m'}});};await assert.rejects(preview(historicalSelection()),/alteração antiga/);assert.equal(v51Calls.length,1);assert.equal(state.logs.size,0);assert.equal(dispatch,0);
 });
 await check('collective preview keeps authority invalidation fail closed',async()=>{
   reset();failAuthorityAt=1;await assert.rejects(preview(selection(1)),/authority invalidated/);assert.equal(state.logs.size,0);assert.equal(state.queue.size,0);assert.equal(dispatch,0);
   for(const point of [1,2,3]){
     retroFixture(550+point,true);failAuthorityAt=point;const before=clone(state);
     await assert.rejects(preview(historicalSelection()),/authority invalidated/);
     assert.deepEqual(state,before);assert.equal(dispatch,0);
   }
 });
 await check('coupled outbox transport remains blocked instead of splitting clinical facts',()=>{const s=fs.readFileSync(path.join(root,'hooks/useSyncQueue.ts'),'utf8');assert(s.includes('sendMacro02Atomic'));assert(s.includes('finalizeMacro02Atomic'));assert(s.includes('saldo acoplado a dose pendente'));});
 console.log(`MACRO02_CANONICAL_WRITER_DOUBLES_PASS=${count}`);
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
