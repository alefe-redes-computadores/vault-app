#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');const ts=require(process.env.VAULT_TYPESCRIPT||'typescript');
const root=path.resolve(__dirname,'..'),modules=new Map();
function load(rel){const file=path.join(root,rel);if(modules.has(file))return modules.get(file).exports;const m=new Module(file,module);modules.set(file,m);m.require=n=>{if(n.startsWith('.'))return load(path.relative(root,path.resolve(path.dirname(file),n))+'.ts');throw Error(n);};m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);return m.exports;}
const hist=load('lib/medication-dose-history.ts'),unit=load('lib/dose-premium/historical-unit.ts'),timeline=load('lib/health-intelligence/clinical-timeline-v4.ts'),sos=load('lib/health-intelligence/sos-patterns.ts');
const med={id:'m',user_id:'u',person_id:'p',tipo_uso:'continuo',estoque_horarios:['08:00'],created_at:'2026-11-01T12:00:00Z'};const day='2026-11-25',t='2026-11-25T12:00:00Z';
const dose=(id,kind,extra={})=>({id,user_id:'u',person_id:'p',medicamento_id:'m',data:day,horario:'08:00',dose_kind:kind,quantidade:2,tomado_em:t,...unit.declareDoseUnit('drop','declared'),...extra});
const model=logs=>hist.buildMedicationDoseHistoryMonth({medication:med,logs,monthKey:'2026-11',today:day});const find=logs=>model(logs).days.find(d=>d.date===day);let count=0;const test=(label,fn)=>{fn();count++;console.log('PASS '+label);};
test('future and current-minute slots stay visible without reducing historical coverage',()=>{
  const medication={...med,created_at:day,estoque_horarios:['08:00','10:00']};
  const evaluate=currentTime=>hist.buildMedicationDoseHistoryMonth({medication,logs:[dose('s','scheduled')],monthKey:'2026-11',today:day,currentTime});
  for(const [time,state,expected,coverage] of [['09:35','scheduled',1,100],['10:00','awaiting',1,100],['10:01','unconfirmed',2,50]]){
    const result=evaluate(time), record=result.days.find(d=>d.date===day);
    assert.equal(record.slotStates['10:00'],state);
    assert.equal(result.summary.expected,expected);
    assert.equal(result.summary.recordCoveragePercent,coverage);
  }
});
test('SOS at routine slot never resolves scheduled coverage',()=>{const d=find([dose('s','sos')]);assert.equal(d.takenScheduled,0);assert.equal(d.unconfirmed,1);assert.equal(d.avulsas,1);});
test('actual planned record is counted as taken, pending planned is not',()=>{assert.equal(find([dose('p','planned')]).takenScheduled,1);assert.equal(find([dose('p','planned',{tomado_em:undefined})]).takenScheduled,0);});
test('unknown origin remains visible, never invented as SOS or scheduled',()=>{const d=find([dose('old',undefined)]);assert.equal(d.events[0].kind,'unknown_origin');assert.equal(d.unconfirmed,1);assert.equal(d.avulsas,0);});
test('conflicting and duplicated routine evidence does not confirm coverage',()=>{for(const rows of [[dose('s','scheduled',{ignorado_em:t})],[dose('s','scheduled'),dose('p','planned')]]){const d=find(rows);assert.equal(d.takenScheduled,0);assert.equal(d.ignoredScheduled,0);assert(d.events.every(x=>x.kind==='conflict'));}});
test('cross-account or patient rows cannot appear in historical model',()=>{const d=find([dose('x','scheduled',{user_id:'other'}),dose('y','sos',{person_id:'other'})]);assert.equal(d.events.length,0);});
test('historical summary never aggregates drops and tablets or unknown units',()=>{const m=model([dose('s','sos'),dose('e','extra',{...unit.declareDoseUnit('tablet','declared')}),dose('x',undefined,{...unit.unknownDoseUnit()})]);assert.equal(m.summary.quantityGroups.length,2);assert.equal(m.summary.logsWithoutComparableQuantity,1);assert.equal(m.summary.knownQuantity,0);});
const context=logs=>({personId:'p',doseLogs:logs,consultas:[],exames:[],registrosSaude:[],renovacoes:[],retiradas:[],tratamentos:[]});
test('Brain timeline keeps expected hour, real instant and unit apart',()=>{const row=dose('s','scheduled');const e=timeline.buildCanonicalClinicalTimeline(context([row]))[0];assert.equal(e.facts.horarioPrevisto,'08:00');assert.equal(e.facts.instanteReal,t);assert.equal(e.facts.unidade,'drop');assert.equal(e.facts.tomada,true);});
test('Brain timeline does not call plan a taken event or invent origin',()=>{const e=timeline.buildCanonicalClinicalTimeline(context([dose('old',undefined,{tomado_em:undefined,...unit.unknownDoseUnit()})]))[0];assert.equal(e.facts.tomada,false);assert.equal(e.facts.instanteReal,null);assert.equal(e.facts.doseKind,null);assert.equal(e.facts.unidade,null);});
test('SOS quantity threshold remains only for known homogeneous unit, not mixed or unknown',()=>{const s={...med,tipo_uso:'sos'};const known=dose('s','sos',{quantidade:25});assert.equal(sos.analyzeSosPattern({medication:s,logs:[known],today:day}).level,'strong');assert.equal(sos.analyzeSosPattern({medication:s,logs:[{...known,...unit.unknownDoseUnit()}],today:day}),null);assert.equal(sos.analyzeSosPattern({medication:s,logs:[known,dose('t','sos',{quantidade:25,tomado_em:'2026-11-25T18:00:00Z',...unit.declareDoseUnit('tablet','declared')})],today:day}),null);});
const pharma=load('lib/dose-premium/pharmaceutical-snapshot.ts');
const original={...med,nome:'Cadastro original',dosagem:'5 mg',formato:'gota',cores:['#123456']};
const f=dose('historic','scheduled',{farmaco_snapshot:pharma.capturePharmaceuticalSnapshot(original,{user_id:'u',person_id:'p',medicamento_id:'m'},t)});
test('historical consumer and Brain retain original cadastro after rename',()=>{const x=hist.buildMedicationDoseHistoryMonth({medication:{...original,nome:'Atual',dosagem:'10 mg'},logs:[f],monthKey:'2026-11',today:day}).days.find(d=>d.date===day).events[0];assert.equal(x.pharmaceuticalSnapshot.nome,'Cadastro original');assert.equal(x.pharmaceuticalSnapshot.dosagem,'5 mg');const y=timeline.buildCanonicalClinicalTimeline(context([f]))[0];assert(JSON.stringify(y).includes('Cadastro original'));});
test('legacy facts without pharmaceutical evidence remain undocumented',()=>assert.equal(find([dose('old','scheduled')]).events[0].pharmaceuticalSnapshot,null));
test('28-day review counts only scoped, non-conflicting, already confirmed evidence',()=>{const rows=[dose('one','sos'),dose('two','extra',{tomado_em:'2026-11-25T13:00:00Z'}),dose('future','extra',{tomado_em:'2026-11-25T23:00:00Z'}),dose('invalid','extra',{tomado_em:'invalid'}),dose('conflict','extra',{ignorado_em:t}),dose('foreign','sos',{person_id:'other'}),dose('duplicate-a','scheduled'),dose('duplicate-b','planned')];assert.deepEqual(hist.buildMedicationReviewDays(rows,{userId:'u',personId:'p',today:day,asOf:new Date('2026-11-25T14:00:00Z')}),[{date:day,total:2,sos:2}]);});
console.log(`MACRO02_HISTORICAL_CONSUMERS_PASS=${count}`);
