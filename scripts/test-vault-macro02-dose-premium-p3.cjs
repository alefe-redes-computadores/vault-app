#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-dose-p3-'));let pass=0,fail=0;
const test=(name,fn)=>{try{fn();pass++;console.log('PASS '+name)}catch(e){fail++;console.error('FAIL '+name+' '+e.stack)}};
try{
const tsc=process.env.VAULT_TSC_JS||path.join(root,'node_modules/typescript/lib/tsc.js');const args=['--strict','--esModuleInterop','--skipLibCheck','--target','ES2022','--module','commonjs','--moduleResolution','node','--outDir',dir,'--rootDir',path.join(root,'lib'),...fs.readdirSync(path.join(root,'lib/dose-premium')).filter(x=>x.endsWith('.ts')).map(x=>path.join(root,'lib/dose-premium',x))];const cmd=fs.existsSync(tsc)?[process.execPath,[tsc,...args]]:['tsc',args];assert.equal(cp.spawnSync(cmd[0],cmd[1],{stdio:'inherit'}).status,0);
const load=x=>require(path.join(dir,'dose-premium',x+'.js'));
const S=load('slot-write-guard'),W=load('writer-contract'),T=load('wire-fields'),U=load('historical-unit');
const scope={user_id:'u1',person_id:'p1',medicamento_id:'m1',data:'2026-11-25',horario:'08:00'};const id={...scope,id:'d1'},slot=(o={})=>({...id,...o});
const resolve=rows=>S.resolveWritableSlot(rows,scope);
test('slot inexistente não cria evidência',()=>assert.equal(resolve([]),undefined));
test('SOS e extra coexistem sem virar a dose programada',()=>assert.equal(resolve([slot({id:'s',dose_kind:'sos'}),slot({id:'e',dose_kind:'extra'}),slot({dose_kind:'scheduled'})]).id,'d1'));
test('apenas avulsas não são selecionadas',()=>assert.equal(resolve([slot({dose_kind:'sos'}),slot({dose_kind:'extra'})]),undefined));
test('legado sem origem segue slot programado',()=>assert.equal(resolve([slot()]).id,'d1'));
test('planejada conserva identidade',()=>assert.equal(resolve([slot({dose_kind:'planned'})]).id,'d1'));
test('segundos legados normalizados sem selecionar outro minuto',()=>assert.equal(resolve([slot({horario:'08:00:00'}),slot({id:'x',horario:'08:01'})]).id,'d1'));
test('duplicados com segundos falham fechado',()=>assert.throws(()=>resolve([slot(),slot({id:'x',horario:'08:00:00'})])));
test('duplicados programados não escolhem first()',()=>assert.throws(()=>resolve([slot(),slot({id:'x',dose_kind:'planned'})])));
test('titular divergente no mesmo slot bloqueia',()=>assert.throws(()=>resolve([slot({user_id:'u2'})])));
test('outra pessoa e dia não são usados',()=>assert.equal(resolve([slot({person_id:'p2'}),slot({data:'2026-11-24'}),slot({medicamento_id:'m2'})]),undefined));
test('sem id ou estados contraditórios bloqueiam',()=>{assert.throws(()=>resolve([slot({id:undefined})]));assert.throws(()=>resolve([slot({tomado_em:'x',ignorado_em:'y'})]));});
test('data e horário inválidos não são aceitos',()=>{for(const o of [{data:'2026-02-30'},{horario:'24:00'},{user_id:''}])assert.throws(()=>S.resolveWritableSlot([], {...scope,...o}));});
const asOf='2026-11-25T15:00:00Z',at='2026-11-25T11:00:00Z',stock={user_id:'u1',person_id:'p1',medicationId:'m1',basis:'cycle1',unit:'ml',balance:10};const drop=U.declareDoseUnit('drop','declared'),conversion={kind:'drops_per_ml',factor:20,source:'declared',medicationId:'m1',basis:'cycle1'};
const Chronology=load('stock-chronology');
test('chronology: a later revision does not prove a physical count',()=>{
 const s={...stock,basis:'10000000-0000-4000-8000-000000000001'};
 assert.equal(Chronology.decideStockChronology(s,'2026-11-25T12:00:00Z',at,asOf,null),'unresolved');
 assert.equal(Chronology.decideStockChronology(s,'2026-11-25T10:00:00Z',at,asOf,null),'debit');
 const proof={user_id:s.user_id,person_id:s.person_id,medicationId:s.medicationId,basis:s.basis,at:'2026-11-25T12:00:30Z',physical:true};
 assert.equal(Chronology.decideStockChronology(s,'2026-11-25T13:00:00Z',at,asOf,proof),'covered');
 assert.equal(Chronology.decideStockChronology(s,'2026-11-25T13:00:00Z','2026-11-25T12:00:00Z',asOf,proof),'unresolved');
 assert.equal(Chronology.decideStockChronology(s,'2026-11-25T13:00:00Z','2026-11-25T12:10:00Z',asOf,proof),'debit');
 for(const p of [{...proof,physical:false},{...proof,person_id:'p2'},{...proof,basis:'different'}])assert.equal(Chronology.decideStockChronology(s,'2026-11-25T13:00:00Z',at,asOf,p),'unresolved');
 assert.equal(Chronology.countOperationIdentity('',s.basis,()=>{throw Error('unexpected random')}),s.basis);
 assert.equal(Chronology.countOperationIdentity(s.basis,s.basis,()=>'new'),'new');
});
test('current confirmation preserves seconds after a stock revision within the same minute',()=>{
 const {civilDoseInstant,quickAdministrationInstant}=load('review-intent');
 const instant=new Date(2026,10,25,15,0,48);
 const revision=new Date(2026,10,25,15,0,30).toISOString();
 const validStock={...stock,basis:'10000000-0000-4000-8000-000000000001'};
 const localDay='2026-11-25',now=instant.toISOString();
 const truncated=civilDoseInstant(localDay,'15:00',now);
 assert.equal(Chronology.decideStockChronology(validStock,revision,truncated,now,null),'unresolved');
 assert.equal(quickAdministrationInstant(localDay,'15:00',false,instant),truncated);
 assert.equal(quickAdministrationInstant(localDay,'14:00',true,instant),civilDoseInstant(localDay,'14:00',now));
 assert.equal(Chronology.decideStockChronology(validStock,revision,quickAdministrationInstant(localDay,'15:00',true,instant),now,null),'debit');
});
test('automatic stock uses validated pending/remote count and exact clinical writer',()=>{
 const A=load('atomic-envelope'),Cycle=load('stock-cycle');
 const basis='10000000-0000-4000-8000-000000000001',epoch='20000000-0000-4000-8000-000000000001';
 const before={...stock,basis:'',balance:10},after={...stock,basis,balance:7};
 const countAt='2026-11-25T12:00:30Z',beforeAt='2026-11-25T10:00:00Z';
 const snap=(ctx,updated_at)=>Cycle.captureStockCount({estoque_quantidade:ctx.balance,estoque_unidade_medida:'ml',estoque_data_referencia:'2026-11-25',estoque_ciclo_id:ctx.basis||null,updated_at});
 const intent=A.parseStockAtomicIntent({version:2,operationId:basis,mode:'count',previous:null,after:null,stockBefore:before,stockAfter:after,stockRevisionBefore:beforeAt,stockRevisionAfter:countAt,stockReferenceAfter:'2026-11-25',predecessor:null,sequence:1,beforeCount:snap(before,beforeAt),afterCount:snap(after,countAt),acquisition:null,countedCurrentStock:7,initialStockQuantity:null});
 const ack={version:2,operationId:basis,stock:after,stockRevision:countAt,stockReference:'2026-11-25',stockSnapshot:intent.afterCount,acquisition:null};
 const raw={account_id:after.user_id,fence_id:'m02-active-receipts-r7:'+after.user_id+':'+epoch,complete:true,rows:[{operation_id:basis,status:'committed',request:intent,ack}]};
 const proof=Chronology.countChronologyFromReceipt(raw,after,epoch);
 assert(proof&&proof.physical&&proof.at===countAt);
 const row={table:'medicamentos',operation:'update',chave:A.atomicQueueKey(intent),payload:{id:after.medicationId,user_id:after.user_id,person_id:after.person_id,macro02_atomic:intent,macro02_epoch:epoch}};
 assert.deepEqual(Chronology.countChronologyFromPending([row],after,epoch),proof);
 assert.equal(Chronology.countChronologyFromPending([{...row,payload:{...row.payload,macro02_epoch:'other'}}],after,epoch),null);
 const stale={...row,payload:{...row.payload,macro02_epoch:'other'}};
 // A foreign row with the same operation ID must not lend its epoch to
 // the otherwise valid local chain.
 for(const foreign of [
  {...row,payload:{...row.payload,user_id:'foreign'}},
  {...row,payload:{...row.payload,person_id:'foreign'}},
  {...row,payload:{...row.payload,id:'foreign'}},
 ])assert.equal(Chronology.countChronologyFromPending([stale,foreign],after,epoch),null);
 assert.equal(Chronology.countChronologyFromReceipt({...raw,rows:[{...raw.rows[0],ack:{...ack,stock:{...after,balance:8}}}]},after,epoch),null);
 const unit=U.declareDoseUnit('ml','declared'),base={stock:after,revision:'2026-11-25T13:00:00Z',asOf,proof,quantity:1,unit};
 const write=(actualAt,policy)=>W.prepareClinicalWrite({identity:id,status:'taken',actualAt,quantity:1,unit,asOf,expected:null,...policy},null,after);
 const covered=Chronology.automaticAdministrationStock({...base,actualAt:at,strict:true});
 let p=write(at,covered);assert.equal(p.delta,0);assert.equal(p.stockEvidence.reason,'historical_review');W.confirmObservedWrite(p,{dose:p.next,stock:after});
 const later='2026-11-25T12:10:00Z',debit=Chronology.automaticAdministrationStock({...base,actualAt:later});
 p=write(later,debit);assert.equal(p.delta,1);assert.equal(p.stockAfter,6);W.confirmObservedWrite(p,{dose:p.next,stock:{...after,balance:6}});
 const retry=W.prepareClinicalWrite({identity:id,status:'taken',actualAt:later,quantity:1,unit,asOf,expected:p.next,adjustStock:true},p.next,{...after,balance:6});assert.equal(retry.delta,0);
 const uncertain=Chronology.automaticAdministrationStock({...base,proof:null,actualAt:at});assert.equal(write(at,uncertain).stockEvidence.reason,'unavailable_basis');
 assert.throws(()=>Chronology.automaticAdministrationStock({...base,proof:null,actualAt:at,strict:true}));
 const empty=Chronology.automaticAdministrationStock({...base,stock:{...after,balance:0},actualAt:later});assert.equal(empty.automaticNoMovement,'unknown_balance');assert.equal(empty.adjustStock,false);
});
test('V51 legacy count operation differs from cycle: exact scoped ACK still proves chronology',()=>{
 const A=load('atomic-envelope'),C=load('stock-cycle');
 const basis='10000000-0000-4000-8000-000000000001',op='10000000-0000-4000-8000-000000000002',epoch='20000000-0000-4000-8000-000000000001';
 const before={...stock,basis:'',balance:0},after={...stock,basis,balance:10};
 const counted='2026-11-25T12:00:30.123456Z',prior='2026-11-25T10:00:00Z';
 const snap=(ctx,updated_at)=>C.captureStockCount({estoque_quantidade:ctx.balance,estoque_unidade_medida:'ml',estoque_data_referencia:'2026-11-25',estoque_ciclo_id:ctx.basis||null,updated_at});
 const intent=A.parseStockAtomicIntent({version:2,operationId:op,mode:'count',previous:null,after:null,stockBefore:before,stockAfter:after,stockRevisionBefore:prior,stockRevisionAfter:counted,stockReferenceAfter:'2026-11-25',predecessor:null,sequence:1,beforeCount:snap(before,prior),afterCount:snap(after,counted),acquisition:null,countedCurrentStock:10,initialStockQuantity:null});
 const ack={version:2,operationId:op,stock:after,stockRevision:counted,stockReference:'2026-11-25',stockSnapshot:intent.afterCount,acquisition:null};
 const raw={account_id:after.user_id,person_id:after.person_id,medication_id:after.medicationId,basis,fence_id:'m02-stock-count-v51:'+after.user_id+':'+epoch,complete:true,rows:[{operation_id:op,status:'committed',request:intent,ack}]};
 const proof=Chronology.countChronologyFromCycleReceipt(raw,after,epoch);assert(proof&&proof.at===counted);
 assert.equal(Chronology.countChronologyFromReceipt({...raw,fence_id:'m02-active-receipts-r7:'+after.user_id+':'+epoch},after,epoch),null);
 for(const v of [{...raw,person_id:'foreign'},{...raw,basis:op},{...raw,complete:false},{...raw,rows:[raw.rows[0],raw.rows[0]]},{...raw,rows:[{...raw.rows[0],ack:{...ack,stock:{...after,balance:9}}}]}])assert.equal(Chronology.countChronologyFromCycleReceipt(v,after,epoch),null);
 assert.equal(Chronology.decideStockChronology(after,'2026-11-25T13:00:00Z','2026-11-25T12:00:30.123455Z',asOf,proof),'unresolved');
 assert.equal(Chronology.decideStockChronology(after,'2026-11-25T13:00:00Z','2026-11-25T12:00:30.123457Z',asOf,proof),'debit');
 assert.equal(Chronology.compareStockInstants('2026-11-25T12:00:30.123456Z','2026-11-25T09:00:30.123456-03:00'),0);
 const review=load('stock-reconciliation'),med={id:after.medicationId,user_id:after.user_id,person_id:after.person_id,estoque_ciclo_id:basis,estoque_quantidade:10,estoque_unidade_medida:'ml',updated_at:'2026-11-25T13:00:00Z'};
 const row={id:'d1',user_id:after.user_id,person_id:after.person_id,medicamento_id:after.medicationId,tomado_em:'2026-11-25T12:10:00Z',quantidade:1,...U.declareDoseUnit('ml','declared'),estoque_movimento:{state:'not_applied',reason:'unavailable_basis'}};
 const classify=(record,p=proof)=>review.classifyStockReview({scope:{user_id:after.user_id,person_id:after.person_id},record,medication:med,asOf,proof:p});
 const firstReview=classify(row),secondReview=classify({...row,id:'d2',synced:true});
 const grouped=review.groupPendingReviews([firstReview,secondReview,
  {...firstReview,medicationId:'other'}, {...firstReview,status:'invalid',reason:'invalid_evidence'},
  {...firstReview,reason:'unknown_balance',detail:'Other reason'},
  classify({...row,tomado_em:'2026-11-25T11:00:00Z'}),classify({...row,estoque_movimento:null},null)]);
 assert.equal(grouped.length,4);assert.deepEqual(grouped[0].records,[firstReview,secondReview]);
 assert.equal(grouped.flatMap(g=>g.records).length,5);
 assert.equal(classify(row).status,'pending');assert.equal(classify(row).comparableQuantity,1);
 assert.equal(classify({...row,tomado_em:'2026-11-25T11:00:00Z'}).status,'covered');
 assert.equal(classify({...row,estoque_movimento:null},null).status,'unverified_history');
 assert.equal(classify({...row,person_id:'foreign'}),null);
 for(const reason of ['unknown_quantity','unknown_unit','unknown_balance','incompatible_unit','unavailable_basis'])assert.equal(classify({...row,estoque_movimento:{state:'not_applied',reason}},null).status,'pending');
 for(const reason of ['historical_review','explicit_no_adjustment'])assert.equal(classify({...row,estoque_movimento:{state:'not_applied',reason}},null).status,'historical');
});
const req={identity:id,status:'taken',actualAt:at,quantity:5,unit:drop,asOf,expected:null,adjustStock:true};
const prepare=(o={},current=null,s=stock,c=conversion)=>W.prepareClinicalWrite({...req,...o},current,s,c);
const p=prepare();const observed={dose:p.next,stock:{...stock,balance:9.75}};const taken=p.next;
test('preparação preserva horário previsto e instante real distintos',()=>{assert.equal(taken.horario,'08:00');assert.equal(taken.tomado_em,at);assert.equal(p.delta,.25);assert.equal(p.stockAfter,9.75)});
test('read-back exato confirma intenção dentro da transação',()=>W.confirmObservedWrite(p,observed));
test('administração antecipada, pontual e atrasada conserva ocorrência e debita uma vez',()=>{
 const slotAt=new Date(id.data+'T'+id.horario+':00Z').getTime();
 for(const offset of [-3600000,0,3600000]){
  const actualAt=new Date(slotAt+offset).toISOString(),first=prepare({actualAt});
  assert.equal(first.next.id,id.id);assert.equal(first.next.data,id.data);assert.equal(first.next.horario,id.horario);
  assert.equal(first.next.tomado_em,actualAt);assert.equal(first.delta,.25);
  W.confirmObservedWrite(first,{dose:first.next,stock:{...stock,balance:first.stockAfter}});
  const second=prepare({actualAt,expected:first.next},first.next,{...stock,balance:first.stockAfter});
  assert.equal(second.delta,0);assert.deepEqual(second.stockEvidence,first.stockEvidence);
  assert.throws(()=>prepare({actualAt,expected:null},first.next,{...stock,balance:first.stockAfter}));
 }
});

test('saldo inalterado não confirma débito planejado',()=>assert.throws(()=>W.confirmObservedWrite(p,{...observed,stock})));
test('saldo arredondado, outro ciclo ou unidade não confirma',()=>{for(const o of [{balance:9.8},{basis:'cycle2'},{unit:'drop'},{person_id:'p2'},{medicationId:'m2'}])assert.throws(()=>W.confirmObservedWrite(p,{...observed,stock:{...observed.stock,...o}}));});
test('recibo omitido no read-back não confirma',()=>assert.throws(()=>W.confirmObservedWrite(p,{...observed,dose:{...taken,estoque_movimento:null}})));
test('dose ausente ou id errado não confirma',()=>{for(const dose of [null,{...taken,id:'x'},{...taken,quantidade:9}])assert.throws(()=>W.confirmObservedWrite(p,{...observed,dose}));});
test('escopo mudou antes do write',()=>assert.throws(()=>prepare({},null,{...stock,person_id:'p2'})));
test('snapshot inesperado bloqueia',()=>assert.throws(()=>prepare({},taken)));
test('snapshot desatualizado bloqueia',()=>assert.throws(()=>prepare({expected:{...taken,quantidade:6}},taken)));
test('instante futuro e inválido bloqueiam',()=>{for(const actualAt of [undefined,'2027-01-01T00:00:00Z','2026-02-30T11:00:00Z'])assert.throws(()=>prepare({actualAt}));});
test('ignorada exige motivo e não aceita hora de tomada',()=>{assert.throws(()=>prepare({status:'ignored',actualAt:undefined}));assert.throws(()=>prepare({status:'ignored',ignoredReason:'motivo'}));});
test('ignorada não inventa tomada',()=>{const r=prepare({status:'ignored',actualAt:undefined,ignoredReason:'Não realizada'});assert.equal(r.next.tomado_em,null);assert.equal(r.next.ignorado_em,asOf);assert.equal(r.delta,0)});
test('quantidade nula sem fallback para configuração atual',()=>{const r=prepare({quantity:null,unit:undefined});assert.equal(r.next.quantidade,null);assert.equal(r.delta,0)});
test('origem SOS explícita preservada',()=>assert.equal(prepare({origin:'sos'}).next.dose_kind,'sos'));
test('origem anterior não pode mudar silenciosamente',()=>assert.throws(()=>prepare({expected:taken,origin:'extra'},taken,observed.stock)));
test('correção de horário mantém recibo e saldo',()=>{const r=prepare({expected:taken,actualAt:'2026-11-25T11:02:00Z'},taken,observed.stock);assert.equal(r.delta,0);assert.deepEqual(r.stockEvidence,taken.estoque_movimento)});
test('alteração de quantidade exige delta comprovado',()=>{const r=prepare({expected:taken,quantity:10},taken,observed.stock);assert.equal(r.delta,.25);assert.equal(r.stockAfter,9.5)});
test('desfazer usa recibo original, não conversão alterada',()=>{const r=prepare({expected:taken,status:'clear',actualAt:undefined},taken,observed.stock,{...conversion,factor:40});assert.equal(r.delta,-.25);assert.equal(r.next,null);W.confirmObservedWrite(r,{dose:null,stock});});
test('desfazer sem prova do ciclo bloqueia',()=>assert.throws(()=>prepare({expected:taken,status:'clear',actualAt:undefined},taken,{...observed.stock,basis:'cycle2'})));
test('desfazer sem registro não passa',()=>assert.throws(()=>prepare({status:'clear',actualAt:undefined})));
test('histórico sem ajuste não gera restituição posterior',()=>{const r=prepare({adjustStock:false,historicalReview:true});assert.equal(r.delta,0);const undo=prepare({expected:r.next,status:'clear',actualAt:undefined},r.next);assert.equal(undo.delta,0);});
test('legado sem unidade nem recibo não recalcula estoque',()=>{const old={...id,quantidade:5,tomado_em:at,dose_kind:'scheduled'};assert.throws(()=>prepare({expected:old,status:'clear',actualAt:undefined},old));const r=prepare({expected:old,status:'clear',actualAt:undefined,adjustStock:false},old);assert.equal(r.delta,0);});
test('campos explícitos wire preservam unidade e recibo',()=>assert.deepEqual(T.dosePremiumWireFields(taken),{...drop,farmaco_snapshot:null,estoque_movimento:taken.estoque_movimento}));
test('legado serializa nulos, nunca default unit',()=>assert.deepEqual(T.dosePremiumWireFields({...id}),{unidade_dose:null,unidade_dose_rotulo:null,fonte_unidade:null,estoque_movimento:null,farmaco_snapshot:null}));
test('wire inválido não passa por ID válido',()=>{assert.throws(()=>T.dosePremiumWireFields({...taken,fonte_unidade:null}));assert.throws(()=>T.dosePremiumWireFields({...taken,person_id:'p2'}));});
test('ACK integral de uma linha',()=>T.assertDosePremiumAck(taken,[taken]));
test('ACK ID-only, vazio, duplo e divergente bloqueiam',()=>{for(const rows of [null,[],[{id:'d1'}],[taken,taken],[{...taken,estoque_movimento:null}]])assert.throws(()=>T.assertDosePremiumAck(taken,rows));});
test('remote novo válido pode entrar',()=>assert.equal(T.checkIncomingDoseEvidence(undefined,taken),'accept'));
test('remote igual pode entrar',()=>assert.equal(T.checkIncomingDoseEvidence(taken,{...taken}),'accept'));
test('remote não pode apagar evidência',()=>{assert.equal(T.checkIncomingDoseEvidence(taken,{...taken,estoque_movimento:null}),'review');assert.equal(T.checkIncomingDoseEvidence(taken,{...taken,unidade_dose:null,fonte_unidade:null}),'review');});
test('remote com fatos protegidos divergentes requer revisão',()=>assert.equal(T.checkIncomingDoseEvidence(taken,{...taken,quantidade:10}),'review'));
test('remote de outra pessoa bloqueia',()=>assert.equal(T.checkIncomingDoseEvidence(taken,{...taken,person_id:'p2'}),'review'));
test('remote inválido não é importado',()=>assert.equal(T.checkIncomingDoseEvidence(undefined,{...taken,unidade_dose:'x'}),'review'));
const P=load('pharmaceutical-snapshot'),C=load('compatibility');
const snapshot=P.capturePharmaceuticalSnapshot({id:'m1',user_id:'u1',person_id:'p1',nome:'Registro original',dosagem:'5 mg',cores:['#123456'],catalog_snapshot:{schema:1,lookup_key:'test',resolved_at:at,match_kind:'exact',reference:{id:'original'}}},id,asOf);
const withPharma={...taken,farmaco_snapshot:snapshot};
test('ACK exige snapshot farmacêutico íntegro, inclusive escopo e catálogo',()=>{assert(C.verifyDoseSnapshotAck(withPharma,withPharma));for(const f of [null,{...snapshot,nome:'Nome atual'},{...snapshot,person_id:'p2'},{...snapshot,catalog_snapshot:{...snapshot.catalog_snapshot,reference:{id:'other'}}}])assert(!C.verifyDoseSnapshotAck(withPharma,{...withPharma,farmaco_snapshot:f}));});
test('JSONB key order does not alter verified pharmaceutical evidence',()=>{assert(C.verifyDoseSnapshotAck(withPharma,{...withPharma,farmaco_snapshot:Object.fromEntries(Object.entries(snapshot).reverse())}));});
test('legacy update cannot overwrite pharmaceutical evidence or facts',()=>{assert.throws(()=>C.mergeLegacyDoseUpdate(withPharma,{farmaco_snapshot:null}));assert.throws(()=>C.mergeLegacyDoseUpdate(withPharma,{quantidade:99}));});
test('foreign snapshot is not imported or rendered as historical identity',()=>{const bad={...withPharma,farmaco_snapshot:{...snapshot,user_id:'other'}};assert.equal(T.checkIncomingDoseEvidence(undefined,bad),'review');assert.equal(P.historicalPharmaceuticalIdentity(bad),null);});

const H=load('home-review');
const inventory={id:scope.medicamento_id,user_id:scope.user_id,person_id:scope.person_id,estoque_ciclo_id:'ac443bd5-afd8-4fa2-9179-69832d33d0e4',estoque_unidade_medida:'mL',estoque_quantidade:10,estoque_gotas_por_ml:20};
const review={...H.captureHomeDoseReview(scope,[{...id,quantidade:5,...drop}],5),stockRow:inventory,presentation:['solution','5 mg/mL','drops','catalog-v1']};
test('prévia só usa conversão declarada para a mesma base de estoque',()=>{
  const confirmation=H.prepareHomeDoseConfirmation(review,{...H.initialHomeDoseDraft(review),quantity:'5'},false,true);
  assert.equal(H.homeStockReviewIssue(review,confirmation),null);
  for(const stockRow of [{...inventory,estoque_ciclo_id:null},{...inventory,estoque_gotas_por_ml:null},{...inventory,estoque_quantidade:0},{...inventory,person_id:'other'}]){
    assert.ok(H.homeStockReviewIssue({...review,stockRow},confirmation));
  }
  assert.equal(H.homeStockReviewIssue({...review,stockRow:undefined},{...confirmation,adjustStock:false}),null);
});
test('padrão explícito pertence à identidade do medicamento e preserva a unidade histórica',()=>{
  const cache=new Map();
  const storage={getItem:key=>cache.get(key)??null,setItem:(key,value)=>cache.set(key,value),removeItem:key=>cache.delete(key)};
  const tablet=U.declareDoseUnit('tablet','declared');
  assert.throws(()=>H.writeHomeDoseDefault({...review,presentation:undefined},tablet,storage));
  H.writeHomeDoseDefault(review,tablet,storage);
  assert.equal(H.readHomeDoseDefault({...review,presentation:['solution','10 mg/mL','drops','catalog-v1']},storage),null);
  assert.equal(H.readHomeDoseDefault({...review,presentation:['solution','5 mg/mL','drops','catalog-v2']},storage),null);
  assert.deepEqual(H.readHomeDoseDefault(review,storage),tablet);
  const foreign={...review,scope:{...scope,person_id:'other'}};
  assert.equal(H.readHomeDoseDefault(foreign,storage),null);
  assert.throws(()=>H.writeHomeDoseDefault(foreign,tablet,storage));
  const draft={...H.initialHomeDoseDraft(review),code:'tablet',quantity:'5'};
  assert.deepEqual(H.prepareHomeDoseConfirmation(review,draft,false,false).unit,drop);
  H.writeHomeDoseDefault(review,null,storage);
  assert.equal(H.readHomeDoseDefault(review,storage),null);
});

}finally{fs.rmSync(dir,{recursive:true,force:true});}
console.log(`MACRO02_P3 PASS=${pass} FAIL=${fail}`);process.exitCode=fail?1:0;
