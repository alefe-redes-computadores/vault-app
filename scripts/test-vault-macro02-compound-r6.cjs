'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache=new Map();
function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports;}
const {makeMacro02CompoundR6,parseMacro02CompoundR6,projectCompoundRow,compoundFromQueueR6,compoundQueueAnchorR6,checkCompoundLocalDeltaR6,assertCompoundAckR6,compoundPostimagesR6}=load('lib/dose-premium/cutover-compound-r6.ts');
const {captureStockCount}=load('lib/dose-premium/stock-cycle.ts'),{observedStockContext}=load('lib/dose-premium/stock-context.ts'),{acquisitionWire,acquisitionMedicationPatch}=load('lib/dose-premium/acquisition-wire.ts'),{metadataPendingProtection}=load('lib/dose-premium/cutover-metadata-pending.ts');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,uid=id(1),pid=id(2),epoch=id(3),mid=id(4),rxid=id(5),wid=id(6),at='2026-11-26T12:00:00Z',later='2026-11-26T12:01:00Z';
const scope={user_id:uid,person_id:pid,medicationId:mid},common={user_id:uid,person_id:pid,created_at:at,updated_at:at,synced:true};
const med={...common,id:mid,nome:'Synthetic',dosagem:'1mg',estoque_quantidade:10,estoque_unidade_medida:'comprimido',macro02_stock_managed:true,estoque_ciclo_id:id(8),estoque_data_referencia:'2026-11-26'};
const next=(r,p={})=>({...r,updated_at:later,synced:false,...p});
function stock(a,b,mode,extra={}){return {version:2,mode,operationId:id(30),previous:null,after:null,stockBefore:observedStockContext(a,scope),stockAfter:observedStockContext(b,scope),stockRevisionBefore:a.updated_at,stockRevisionAfter:b.updated_at,stockReferenceAfter:b.estoque_data_referencia??null,beforeCount:captureStockCount(a),afterCount:captureStockCount(b),acquisition:null,countedCurrentStock:null,initialStockQuantity:null,sequence:1,predecessor:null,...extra};}
function build(kind){let n=100;const newId=()=>id(++n);let after,rx,withdrawal,link,s;
 if(kind==='adjustment'){after=next(med,{nome:'Synthetic edit',estoque_quantidade:8,estoque_ciclo_id:null});s=stock(med,after,kind);}
 if(kind==='acquisition'){rx=next({...common,id:rxid,medicamento_id:mid,data:'2026-11-26',tipo_aquisicao:'sus',quantidade:3,data_aquisicao:'2026-11-26',data_proxima_retirada:'2026-12-26',a3_location_changes:[],exige_nova_receita:false});after=next(med,{estoque_quantidade:13,data_retorno_sus:'2026-12-26'});s=stock(med,after,kind,{acquisition:acquisitionWire(rx),medicationPatch:acquisitionMedicationPatch(med,after)});withdrawal={before:null,after:next({...common,id:wid,medicamento_id:mid,renovacao_origem_id:rxid,data:'2026-12-26',status:'agendada',tipo:'sus',reagendamentos:[],a3_location_changes:[]})};}
 if(kind==='prescription'){rx=next({...common,id:rxid,medicamento_id:mid,data:'2026-11-26',a3_location_changes:[]});after=next(med,{data_receita:'2026-11-26'});link={...common,id:id(10),medicamento_id:mid,renovacao_anterior_id:id(9),renovacao_atual_id:rxid,tipo:'renovacao',origem:'relato_pessoal',observacoes:null,deleted_at:null,synced:false};}
 const c=makeMacro02CompoundR6({kind,uid,epoch,before:med,after,stock:s,rx:kind==='prescription'?rx:undefined,withdrawal,link,newId});return {c,after,rx,withdrawal,link};}
const clone=structuredClone;
function snapshot(){return {rows:{medicamentos:[clone(med)],renovacoes:[],retiradas:[],a1_prescription_links:[]},queue:[]};}
function states(kind){const f=build(kind),before=snapshot(),after=clone(before);after.rows.medicamentos=[f.after];if(f.rx)after.rows.renovacoes.push(f.rx);for(const [t,r] of [['retiradas',f.withdrawal?.after],['a1_prescription_links',f.link]])if(r){after.rows[t].push(r);after.queue.push({id:id(50+after.queue.length),table:t,chave:`${t}:${r.id}`,operation:'add',payload:{...r}});}return {...f,before,afterState:after};}
function ack(c){return {format:'macro02-compound-ack-r6',account_id:uid,epoch,operation_id:c.operation_id,request:c,committed:true,stock:c.stock?{version:2,operationId:c.stock.operationId,stock:c.stock.stockAfter,stockRevision:c.stock.stockRevisionAfter,stockReference:c.stock.stockReferenceAfter,stockSnapshot:c.stock.afterCount,acquisition:c.stock.acquisition,medicationPatch:c.stock.medicationPatch??{},withdrawal:c.stock.withdrawalAfter??null}:null,metadata:c.metadata.map(m=>({format:'macro02-metadata-ack-r5',account_id:uid,epoch,operation_id:m.operation_id,request:m,committed:true}))};}
let n=0;function test(name,fn){fn();n++;console.log('PASS '+name);}
for(const kind of ['adjustment','acquisition','prescription']){
 test(kind+' single scoped envelope roundtrip and full receipt',()=>{const {c}=build(kind);assert.deepEqual(compoundFromQueueR6(compoundQueueAnchorR6(c)),c);assert.deepEqual(assertCompoundAckR6(c,ack(c)),ack(c));});
 test(kind+' transaction delta verifies all companion writes',()=>{const f=states(kind);assert.equal(checkCompoundLocalDeltaR6(f.c,f.before,f.afterState).length,kind==='adjustment'?0:1);});
 test(kind+' rejects wrong account, epoch and partial receipt',()=>{const {c}=build(kind),r=ack(c);assert.throws(()=>assertCompoundAckR6(c,{...r,account_id:id(500)}));assert.throws(()=>assertCompoundAckR6(c,{...r,epoch:id(501)}));assert.throws(()=>assertCompoundAckR6(c,{...r,metadata:[]}));});
 test(kind+' unrelated local write fails',()=>{const f=states(kind);f.afterState.rows.medicamentos.push({...med,id:id(300)});assert.throws(()=>checkCompoundLocalDeltaR6(f.c,f.before,f.afterState),/UNEXPECTED_LOCAL_WRITE/);});
 test(kind+' protects prior outbox bytes',()=>{const f=states(kind),q={id:id(98),table:'settings',chave:'settings:1',operation:'update',payload:{id:'1',user_id:uid,x:1}};f.before.queue.push(q);f.afterState.queue.push({...q,payload:{...q.payload,x:2}});assert.throws(()=>checkCompoundLocalDeltaR6(f.c,f.before,f.afterState),/PRIOR_QUEUE_CHANGED/);});
 test(kind+' pending projection protects each affected row',()=>{const {c}=build(kind),p=metadataPendingProtection([compoundQueueAnchorR6(c)],uid);for(const x of compoundPostimagesR6(c))assert(p.has(x.table,x.id));});
}
test('reject cross-account child',()=>{const {c}=build('adjustment'),x=clone(c);x.metadata[0].account_id=id(99);assert.throws(()=>parseMacro02CompoundR6(x));});
test('reject collision parent-child',()=>{const {c}=build('adjustment');assert.throws(()=>parseMacro02CompoundR6({...c,operation_id:c.stock.operationId}));});
test('reject unauthorized count properties',()=>{const {c}=build('adjustment'),x=clone(c);x.stock.afterCount.nome='inject';assert.throws(()=>parseMacro02CompoundR6(x),/COUNT_SHAPE/);});
test('reject planned withdrawal not linked to receipt',()=>{const {c}=build('acquisition'),x=clone(c);x.metadata[0].changes[0].after.renovacao_origem_id=id(999);assert.throws(()=>parseMacro02CompoundR6(x),/PLAN_SCOPE/);});
test('reject modified plan date',()=>{const {c}=build('acquisition'),x=clone(c);x.metadata[0].changes[0].after.data='2026-12-31';assert.throws(()=>parseMacro02CompoundR6(x),/PLAN_DATE/);});
test('reject wrong prescription link',()=>{const {c}=build('prescription');assert.throws(()=>parseMacro02CompoundR6({...c,link:{...c.link,renovacao_atual_id:id(999)}}),/LINK_SCOPE/);});
test('reject missing generated companion outbox',()=>{const f=states('acquisition');f.afterState.queue=[];assert.throws(()=>checkCompoundLocalDeltaR6(f.c,f.before,f.afterState),/MISSING_NEW_QUEUE/);});
test('reject altered final stock receipt',()=>{const {c}=build('adjustment'),r=ack(c);r.stock.stock={...r.stock.stock,balance:99};assert.throws(()=>assertCompoundAckR6(c,r));});
test('acquisition JSONB projection accepts undefined optional catalog properties but preserves the local snapshot',()=>{
 const f=build('acquisition');
 const catalog_snapshot={schema:1,reference:{id:'catalog-product',commercialIdentity:{currentProduct:{manufacturer:undefined,presentations:[{name:'Synthetic',packageSize:undefined}]}}}};
 const localBefore={...med,catalog_snapshot};
 const localAfter={...f.after,catalog_snapshot};
 const c=makeMacro02CompoundR6({kind:'acquisition',uid,epoch,before:localBefore,after:localAfter,stock:f.c.stock,withdrawal:f.withdrawal,newId:(()=>{let n=601;return ()=>id(n++);})()});
 assert.equal(Object.hasOwn(localBefore.catalog_snapshot.reference.commercialIdentity.currentProduct,'manufacturer'),true);
 assert.deepEqual(c.medication_after.catalog_snapshot,JSON.parse(JSON.stringify(catalog_snapshot)));
 assert.deepEqual(assertCompoundAckR6(c,JSON.parse(JSON.stringify(ack(c)))),ack(c));
 const malformed={...localBefore,catalog_snapshot:{reference:[undefined]}};
 assert.throws(()=>projectCompoundRow('medicamentos',malformed),/JSONB_WRITE/);
 assert.throws(()=>projectCompoundRow('medicamentos',{...localBefore,catalog_snapshot:{value:Infinity}}),/JSONB_WRITE/);
});
console.log(`MACRO02_COMPOUND_R6_DIRECTED_PASS=${n}`);

test('HTTP 400 distinguishes failed CAS, rejected payload and unknown confirmation without raw text',()=>{
 const {compoundResponseDiagnostic}=load('lib/sync/compound-rejection.ts');
 const {buildSyncFailureUpdate,resetSyncFailure}=load('lib/sync/queue-health.ts');
 for(const [status,error,prefix] of [[400,{code:'P0001',message:'M02_R6_MED_PREIMAGE'},'CONFLICT'],[400,{code:'23503',message:'Private row'},'REJECTED'],[400,{code:'P0001',message:'Private row'},'REVIEW'],[503,{code:'P0001',message:'Private row'},'REMOTE_UNAVAILABLE']]){
  const code=compoundResponseDiagnostic(status,error);
  assert(code.startsWith('M02_COMPOUND_'+prefix));
  assert(!code.includes('Private'));
  const failure=buildSyncFailureUpdate(1,code);
  assert.equal(failure.failed,status===400);
  const q=compoundQueueAnchorR6(build('acquisition').c);
  const after={...q,...failure,...resetSyncFailure(q)};
  assert.deepEqual(after.payload,q.payload);
  assert.equal(after.chave,q.chave);
 }
});
test('dose audit accepts equivalent offsets but preserves microseconds and person identity',()=>{
 const {compareDoseAuditContent}=load('lib/sync/dose-audit-content.ts');
 const l={id:mid,user_id:uid,person_id:pid,tomado_em:'2026-11-26T12:00:00.123456Z'};
 assert(compareDoseAuditContent(l,{...l,tomado_em:'2026-11-26T09:00:00.123456-03:00'}));
 assert(!compareDoseAuditContent(l,{...l,tomado_em:'2026-11-26T09:00:00.123457-03:00'}));
 assert(!compareDoseAuditContent(l,{...l,person_id:id(999)}));
});
test('liquid acquisition requires explicit equivalence; receipt preserves per-acquisition evidence',()=>{
 const {calculateLiquidPackageSS7,readPackageEvidenceSS7,writePackageEvidenceSS7}=load('lib/health-supply/package-evidence-ss7.ts');
 for(const [bottles,ml,factor,unit,total] of [[1,20,25,'gotas',500],[1,20,26,'gotas',520],[2,20,25,'gotas',1000],[1,100,null,'mL',100]]){
  const result=calculateLiquidPackageSS7(bottles,ml,factor,unit);
  assert.equal(result.totalUnits,total);
  const evidence={...result,medicationId:mid,confirmedAt:at};
  assert.deepEqual(readPackageEvidenceSS7(writePackageEvidenceSS7('Synthetic receipt',evidence)),evidence);
 }
 assert.equal(calculateLiquidPackageSS7(1,20,null,'gotas'),null);
});

test('catalog volume is suggested only for a single verified product presentation',()=>{
 const {certifiedBottleVolumeSS7}=load('lib/health-supply/package-evidence-ss7.ts');
 const verified={productId:'product-a',packageDescription:'Frasco de 20 mL',sources:[{authority:'anvisa',verifiedAt:at}]};
 assert.equal(certifiedBottleVolumeSS7('product-a',[verified]),20);
 assert.equal(certifiedBottleVolumeSS7('product-b',[verified]),null);
 assert.equal(certifiedBottleVolumeSS7('product-a',[{...verified,packageDescription:'2,5 mg/mL'}]),null);
 assert.equal(certifiedBottleVolumeSS7('product-a',[verified,{...verified,packageDescription:'Frasco de 30 mL'}]),null);
 assert.equal(certifiedBottleVolumeSS7('product-a',[{...verified,sources:[]}]),null);
});
