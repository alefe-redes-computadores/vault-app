'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript'),Module=require('node:module');
function load(path,deps={}){const result=ts.transpileModule(fs.readFileSync(path,'utf8'),{reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});assert.equal((result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,path);const m=new Module(path,module);m.require=id=>{if(id in deps)return deps[id];throw Error('Unexpected dependency '+id)};m._compile(result.outputText,path);return m.exports}
const course=load('lib/health-supply/temporary-course.ts'),decisions=load('lib/clinical/course-decision-view-d4.ts');
const {medicationLifecycle360:life,medicationReference360:ref,catalogPresentationGroups360:groups,displayStrength360:strength,medicationHistoryMatch360:historyMatch}=load('lib/medications/medication-experience-360.ts',{'@/lib/health-supply/temporary-course':course,'@/lib/clinical/course-decision-view-d4':decisions});
const policy=load('lib/health-intelligence/medication-alert-policy.ts'),evidence=load('lib/medication-catalog/use-evidence-macro1.ts');
let n=0;function check(label,fn){fn();n++;console.log('PASS',label)}
const today='2026-11-29',note=course.temporaryCourseNote({start:'2026-11-25',days:3,times:['08:00']});
const med=Object.freeze({id:'med',person_id:'person-a',user_id:'account-a',status:'ativo',tipo_uso:'temporario',observacoes:note,estoque_quantidade:0});
check('expired period distinct from confirmed conclusion',()=>{const x=life(med,today);assert.equal(x.state,'period_elapsed');assert(x.historical&&x.ordinaryDoseBlocked);assert(x.detail.includes('não confirma conclusão'))});
check('last day remains active',()=>assert.equal(life(med,'2026-11-27').state,'period_active'));
check('future period blocks ordinary use',()=>{const x=life(med,'2026-11-24');assert.equal(x.state,'period_future');assert(x.ordinaryDoseBlocked&&!x.historical)});
check('malformed legacy notes do not invent closure',()=>assert.equal(life({...med,observacoes:'dez dias'},today).state,'period_review'));
check('invalid date does not close course',()=>assert.equal(life(med,'2026-11-99').state,'period_review'));
check('confirmed reported outcome only exact course key',()=>{const d={tipo:'conclusao_relatada',course_key:'med|'+note,data_evento:'2026-11-26'};assert.equal(life({...med,contexto_clinico_m1:{decisoes_d4:[d]}},today).state,'course_reported');assert.equal(life({...med,id:'other',contexto_clinico_m1:{decisoes_d4:[d]}},today).state,'period_elapsed')});
check('discontinued SOS retained as history',()=>assert.equal(life({...med,tipo_uso:'sos',status:'descontinuado'},today).state,'discontinued'));
check('SOS not inferred closed from zero',()=>assert.equal(life({...med,tipo_uso:'sos'},today).state,'sos'));
check('continuous not inferred closed from stale note',()=>assert.equal(life({...med,tipo_uso:'continuo'},today).state,'continuous'));
check('interval end uses canonical last scheduled day',()=>{const obs=course.temporaryCourseNote({start:'2026-11-28',days:1,intervalHours:6,firstDoseAt:'2026-11-28T18:00'});assert.equal(life({...med,observacoes:obs},today).state,'period_active');assert.equal(life({...med,observacoes:obs},'2026-11-30').state,'period_elapsed')});
check('no mutation of frozen input',()=>assert.equal(med.observacoes,note));
check('SOS zero defaults quiet, monitoring explicit',()=>{const m={...med,tipo_uso:'sos'};assert.equal(policy.decideMedicationAlerts({medication:m,today}).showStock,false);assert.equal(policy.decideMedicationAlerts({medication:m,today,prefs:{stock:true,prescription:false}}).showStock,true)});
check('negative balance never silenced',()=>assert.equal(policy.decideMedicationAlerts({medication:{...med,tipo_uso:'sos',estoque_quantidade:-1},today,prefs:{stock:false,prescription:false}}).showStock,true));
check('withdrawal scoped to person and account',()=>{const row={id:'r',status:'agendada',medicamento_id:'med',person_id:'person-a',user_id:'account-a',data:'2026-11-28'};assert(policy.decideMedicationAlerts({medication:med,today,withdrawals:[row]}).withdrawalOverdue);assert.equal(policy.decideMedicationAlerts({medication:{...med,person_id:'person-b'},today,withdrawals:[row]}).withdrawal,null)});
check('all presentations retained, structured grouping only',()=>{const rows=Array.from({length:9},(_,i)=>Object.freeze({label:'Original '+i,value:50,unit:'mg',pharmaceuticalForm:'Comprimido',packageDescription:'Caixa '+i}));const r=Object.freeze({canonicalName:'QA',sources:[],presentations:Object.freeze(rows)});const g=groups(ref({catalog_snapshot:{reference:r}}));assert.equal(g.length,1);assert.deepEqual(g[0].rows,rows);assert.equal(groups(null).length,0)});
check('unknown form and strength not invented',()=>{const g=groups({presentations:[{label:'Descrição sem atributos'}]})[0];assert.equal(g.strength,null);assert.equal(g.form,null)});
check('strength presentation only',()=>{assert.equal(strength('100MG'),'100 mg');assert.equal(strength('0.4 mg/ml'),'0,4 mg/mL');assert.equal(strength('250 mg + 125 mg'),'250 mg + 125 mg');assert.equal(strength('1 comprimido'),'1 comprimido')});
const id='12345678-1234-1234-1234-123456789abc';
const f={id:'1',product_id:id,presentation_id:null,fact_kind:'refrigeration',statement:'QA reference only',qualification:null,source_url:'https://www.gov.br/anvisa/qa',source_section:'QA',source_document_sha256:'a'.repeat(64),source_version:'1',reviewed_at:'2026-11-01',effective_from:null,effective_until:null,review_status:'verified'};
check('independent verified topic survives unrelated conflicting topic',()=>{const rows=[f,{...f,id:'2',fact_kind:'food_relation',statement:'QA A'},{...f,id:'3',fact_kind:'food_relation',statement:'QA B'}];const select=kind=>evidence.selectVerifiedUseFactsM1({productId:id,rows:rows.filter(r=>r.fact_kind===kind),today});assert.equal(select('refrigeration').state,'verified');assert.equal(select('food_relation').state,'conflict');assert.equal(evidence.selectVerifiedUseFactsM1({productId:null,rows,today}).state,'needs_exact_identity')});

const supply=load('lib/health-supply/presentation.ts');
const supplySource=ts.createSourceFile('supply.tsx',fs.readFileSync('app/saude/fornecimento/page.tsx','utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function actualSupplyHandler(name,bindings){
  let node;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(supplySource)===name)node=n;ts.forEachChild(n,visit)}visit(supplySource);
  assert(node?.initializer,name);
  const js=ts.transpileModule('const handler='+node.initializer.getText(supplySource)+';',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  return new Function(...Object.keys(bindings),js+';return handler;')(...Object.values(bindings));
}
function supplyFixture(overrides={}){
  const calls=[],a={id:'a',user_id:'u'},b={id:'b',user_id:'u'};
  const bindings={process:b,processes:[a,b],cycle:{id:'c'},cycleWithdrawal:undefined,medId:'m',personId:'p',data:{itens:[{ciclo_id:'c',processo_id:'b',person_id:'p',user_id:'u',medicamento_id:'m'}]},
    withdrawal:{id:'r'},retiradas:[{id:'r',person_id:'p',user_id:'u',medicamento_id:'m',data:'2026-11-29'}],
    resolveProcessSelection:supply.resolveProcessSelection,compatibleCycleWithdrawals:supply.compatibleCycleWithdrawals,
    window:{location:{origin:'https://vault.test',search:'?id=a&ciclo_id=c'}},document:{getElementById:id=>({scrollIntoView:()=>calls.push(['scroll',id])})},
    requestAnimationFrame:fn=>{calls.push(['frame']);fn()},router:{push:href=>calls.push(['push',href])},
    ...Object.fromEntries(['Selected','CycleId','WithdrawalId','Seed','Editing','Creating'].map(key=>['set'+key,v=>calls.push([key,v])])),
    ...overrides};
  bindings.openSupplyWithdrawal=actualSupplyHandler('openSupplyWithdrawal',bindings);
  return {calls,bindings,navigate:actualSupplyHandler('navigateSupplyAction',bindings),open:bindings.openSupplyWithdrawal,review:actualSupplyHandler('reviewSupplyWithdrawal',bindings),selectCycle:actualSupplyHandler('selectSupplyCycle',bindings),visibleWithdrawal:actualSupplyHandler('cycleWithdrawal',bindings)};
}
check('M13 same URL reselects scoped explicit target rather than scrolling wrong process',()=>{const f=supplyFixture();f.navigate('/saude/fornecimento?id=a&ciclo_id=c#processo-atual');assert.deepEqual(f.calls,[['Selected','a'],['CycleId','c'],['WithdrawalId',''],['Seed',null],['Editing',false],['Creating',false],['frame'],['scroll','processo-atual']])});
check('M13 missing or foreign process fails closed without scrolling another process',()=>{const f=supplyFixture({processes:[]});f.navigate('/saude/fornecimento?id=a&ciclo_id=c#processo-atual');assert.deepEqual(f.calls,[['Selected','a'],['CycleId',''],['WithdrawalId',''],['Seed',null],['Editing',false],['Creating',false]])});
check('M13 same process preserves local state for same URL anchor',()=>{const f=supplyFixture({process:{id:'a'}});f.navigate('/saude/fornecimento?id=a&ciclo_id=c#processo-atual');assert.deepEqual(f.calls,[['scroll','processo-atual']])});
check('M13 different or empty query navigates rather than scrolling stale selection',()=>{const f=supplyFixture();for(const href of ['/saude/fornecimento?id=b#processo-atual','/saude/fornecimento#processo-atual'])f.navigate(href);assert.deepEqual(f.calls,[['push','/saude/fornecimento?id=b#processo-atual'],['push','/saude/fornecimento#processo-atual']])});
check('M13 withdrawal detail returns to exact process, medication and cycle',()=>{const f=supplyFixture();f.open('r & 1');const u=new URL(f.calls[0][1],'https://vault.test');assert.equal(u.pathname,'/saude/retiradas/detalhes');assert.equal(u.searchParams.get('id'),'r & 1');const b=new URL(u.searchParams.get('return_to'),'https://vault.test');assert.equal(b.searchParams.get('id'),'b');assert.equal(b.searchParams.get('medicamento_id'),'m');assert.equal(b.searchParams.get('ciclo_id'),'c');assert.equal(b.hash,'#processo-atual')});
check('M13 no process or withdrawal identity does not navigate',()=>{const f=supplyFixture({process:undefined});f.open('r');f.review('r',false);assert.deepEqual(f.calls,[]);const g=supplyFixture();g.open('');g.review('',false);assert.deepEqual(g.calls,[])});
check('M13 compatible withdrawal opens exact cycle without persisting a link',()=>{const f=supplyFixture();f.review('r',false);assert.deepEqual(f.calls,[['Seed',null],['WithdrawalId','r'],['CycleId','c'],['frame'],['scroll','ciclo-atual']])});
check('M13 ambiguity, incompatible cycle or foreign person never select withdrawal for linking',()=>{for(const [overrides,ambiguous] of [[{},true],[{data:{itens:[]}},false],[{personId:'other'},false],[{cycle:undefined},false]]){const f=supplyFixture(overrides);f.review('r',ambiguous);assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],'push');const u=new URL(f.calls[0][1],'https://vault.test');assert.equal(new URL(u.searchParams.get('return_to'),'https://vault.test').searchParams.get('id'),'b')}});

check('M13 switching cycles clears review identity, same cycle preserves it',()=>{const f=supplyFixture();f.selectCycle('c');assert.deepEqual(f.calls,[]);f.selectCycle('next');assert.deepEqual(f.calls,[['Seed',null],['WithdrawalId',''],['CycleId','next']])});
check('M13 consumers receive only a compatible current-cycle withdrawal',()=>{
  const f=supplyFixture();assert.equal(f.visibleWithdrawal.id,'r');
  const row=f.bindings.retiradas[0];
  for(const overrides of [{retiradas:[{...row,fornecimento_ciclo_id:'old'}]},{retiradas:[{...row,fornecimento_id:'other'}]},{retiradas:[{...row,user_id:'foreign'}]},{retiradas:[{...row,person_id:'foreign'}]},{data:{itens:[]}},{process:{id:'b',user_id:'u',origem:'comprado'}},{cycle:undefined}])assert.equal(supplyFixture(overrides).visibleWithdrawal,undefined);
});
check('M13 explicit same-process URL restores its requested cycle rather than a locally switched cycle',()=>{const f=supplyFixture({process:{id:'a'},cycle:{id:'next'}});f.navigate('/saude/fornecimento?id=a&ciclo_id=c#processo-atual');assert.deepEqual(f.calls,[['Selected','a'],['CycleId','c'],['WithdrawalId',''],['Seed',null],['Editing',false],['Creating',false],['frame'],['scroll','processo-atual']])});
check('V09 history combines elapsed and explicit outcomes without reclassifying them',()=>{
  const elapsed=life(med,today),active=life(med,'2026-11-27'),discontinued=life({...med,status:'descontinuado'},today);
  const reported=life({...med,contexto_clinico_m1:{decisoes_d4:[{tipo:'conclusao_relatada',course_key:'med|'+note,data_evento:'2026-11-26'}]}},today);
  const interrupted=life({...med,contexto_clinico_m1:{decisoes_d4:[{tipo:"interrupcao_relatada",course_key:"med|"+note,data_evento:"2026-11-26"}]}},today);
  for(const x of [elapsed,discontinued,reported,interrupted]){assert.equal(historyMatch('historico',x,false),true);assert.equal(historyMatch('todos',x,false),false)}
  assert.equal(historyMatch('historico',active,false),false);assert.equal(historyMatch('todos',active,false),null);
  assert.equal(historyMatch('periodos_finalizados',elapsed,false),true);assert.equal(historyMatch('encerrados',elapsed,false),false);
  for(const x of [discontinued,reported,interrupted]){assert.equal(historyMatch('periodos_finalizados',x,false),false);assert.equal(historyMatch('encerrados',x,false),true)}
  assert.equal(historyMatch('historico',active,true),true);assert.equal(historyMatch('todos',active,true),false);
  assert.notEqual(elapsed.label,reported.label);assert.notEqual(discontinued.label,reported.label);assert.notEqual(interrupted.label,reported.label);
});
check('V09 active empty state never erases historic records',()=>{
  const {medicationListPresentation,isHistoricalMedicationFilter360}=load('lib/health-intelligence/medication-list-presentation.ts');
  assert.match(medicationListPresentation('todos','',0,true).emptyDescription,/Histórico/);
  assert.match(medicationListPresentation('todos','',0,false).emptyDescription,/Nenhum medicamento cadastrado/);
  assert.equal(medicationListPresentation('historico','',3).title,'Histórico');
  for(const filter of ['historico','encerrados','periodos_finalizados'])assert.equal(isHistoricalMedicationFilter360(filter),true);
  for(const filter of ['todos','atencao','sos','temporarios','continuos','controlados'])assert.equal(isHistoricalMedicationFilter360(filter),false);
});
console.log('MED360 DIRECTED',n,'PASS');
