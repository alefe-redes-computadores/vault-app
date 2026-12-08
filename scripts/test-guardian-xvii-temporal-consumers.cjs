'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require(process.env.VAULT_TYPESCRIPT || 'typescript');
const root = path.resolve(__dirname, '..'), modules = new Map();
function load(rel) {
  const file = path.join(root, rel);
  if (modules.has(file)) return modules.get(file).exports;
  const mod = new Module(file, module);
  modules.set(file, mod);
  mod.require = name => {
    if (name.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(file), name)) + '.ts');
    throw Error('Unexpected dependency: ' + name);
  };
  const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true });
  assert.deepEqual(compiled.diagnostics, []);
  mod._compile(compiled.outputText, file);
  return mod.exports;
}
const {buildCanonicalClinicalTimeline: timeline,timelineWindow} = load('lib/health-intelligence/clinical-timeline-v4.ts');
const {buildLongitudinalSignalsV4: longitudinal} = load('lib/health-intelligence/longitudinal-v4.ts');
const {buildConsultationPrepV4: report} = load('lib/health-intelligence/experience-v4.ts');
const userId='qa-owner', personId='qa-person', day='2026-11-20', actual='2026-11-20T12:00:00Z';
const dose=(id,kind,extra={})=>({id,user_id:userId,person_id:personId,medicamento_id:'qa-med',data:day,horario:'08:00',dose_kind:kind,...extra});
const context=(doseLogs=[],registrosSaude=[])=>({userId,personId,hoje:'2026-11-22',doseLogs,registrosSaude,consultas:[],exames:[],retiradas:[],renovacoes:[],tratamentos:[],medicamentos:[]});
const test=(name,fn)=>{fn();console.log('PASS '+name);};
test('real occurrence, decision, planned slot and row metadata do not alias',()=>{
  const logs=[dose('taken','scheduled',{tomado_em:actual,created_at:'2026-11-19T08:00:00Z',synced:true}),dose('ignored','scheduled',{horario:'09:00',ignorado_em:actual}),dose('pending','scheduled',{horario:'10:00'}),dose('unknown',undefined,{tomado_em:actual}),dose('conflict','extra',{tomado_em:actual,ignorado_em:actual})];
  const events=new Map(timeline(context(logs)).map(e=>[e.id,e.facts]));
  assert.equal(events.get('dose:taken').instanteReal,actual);
  assert.equal(events.get('dose:taken').horarioPrevisto,'08:00');
  assert.equal(events.get('dose:taken').registroCriadoEm,'2026-11-19T08:00:00Z');
  assert.equal(events.get('dose:taken').instanteRegistro,null);
  assert.equal(events.get('dose:taken').instanteSincronizacao,null);
  assert.equal(events.get('dose:ignored').instanteReal,null);
  assert.equal(events.get('dose:ignored').instanteDecisao,actual);
  assert.equal(events.get('dose:pending').baseOrdenacao,'programada');
  assert.equal(events.get('dose:pending').instanteReal,null);
  assert.equal(events.get('dose:unknown').horarioPrevisto,null);
  assert.equal(events.get('dose:conflict').instanteReal,null);
});
test('invalid or unknown hour uses civil day without fabricated noon',()=>{
  const e=timeline(context([dose('invalid','scheduled',{horario:'25:00'})]))[0];
  assert.equal(e.occurredAt,day);assert.equal(e.facts.horarioPrevisto,null);assert.equal(e.facts.baseOrdenacao,'dia');
});
test('foreign account/person cannot enter dose timeline',()=>{
  assert.equal(timeline(context([dose('foreign','scheduled',{user_id:'other'}),dose('foreign-person','scheduled',{person_id:'other'})])).length,0);
});
const pending=[dose('a','sos'),dose('b','sos',{data:'2026-11-21'}),dose('c','extra',{data:'2026-11-21'})];
const taken=[dose('a','sos',{tomado_em:actual}),dose('b','sos',{data:'2026-11-21',tomado_em:'2026-11-21T12:00:00Z'}),dose('c','extra',{data:'2026-11-21',tomado_em:'2026-11-21T13:00:00Z'})];
test('unconfirmed SOS and extra rows never qualify as use recurrence',()=>{
  const ctx=context(pending);assert.equal(longitudinal(ctx,timeline(ctx)).filter(s=>s.kind==='recurrence').length,0);
  const valid=context(taken);assert.equal(longitudinal(valid,timeline(valid)).filter(s=>s.kind==='recurrence').length,1);
});
test('date-only health records do not provide hourly association',()=>{
  const records=[{id:'r1',person_id:personId,user_id:userId,data:day,nome:'QA observation'},{id:'r2',person_id:personId,user_id:userId,data:'2026-11-21',nome:'QA observation'}];
  const ctx=context(taken,records);
  assert.equal(longitudinal(ctx,timeline(ctx)).filter(s=>s.kind==='temporal_relation').length,0);
});
test('consultation prep counts documented outcomes rather than planned rows',()=>{
  const ctx=context([...pending,dose('ok','scheduled',{tomado_em:actual}),dose('no','planned',{horario:'09:00',ignorado_em:actual}),dose('next','scheduled',{horario:'10:00'}),dose('extra-confirmed','extra',{tomado_em:actual})]);
  const result=report(ctx,[],{timeline:timeline(ctx),longitudinalSignals:[],insightAudits:[]},30);
  assert.equal(result.adherence.scheduled,2);
  assert.equal(result.adherence.taken,1);
  assert.equal(result.adherence.ignored,1);
  assert.equal(result.adherence.percentage,50);
  assert.equal(result.sosExtra.count,1);
});
console.log('GUARDIAN XVII P0 consumers: 6 directed runtime cases.');

const {buildMedicationDoseHistoryMonth: history} = load('lib/medication-dose-history.ts');
const {clinicalTimelineTimeLabel: timeLabel} = load('lib/health-intelligence/clinical-temporal-evidence.ts');
const med={id:'qa-med',user_id:userId,person_id:personId,tipo_uso:'continuo',estoque_horarios:['08:00'],created_at:'2026-11-01T00:00:00Z'};
const events=logs=>history({medication:med,logs,monthKey:'2026-11',today:'2026-11-22'}).days.find(d=>d.date===day).events;
test('history retains a real instant without inventing a missing slot',()=>{
 const e=events([dose('invalid','scheduled',{horario:'25:00',tomado_em:actual})])[0];
 assert.equal(e.horario,'');assert.equal(e.scheduledHour,null);assert.equal(e.tomadoEm,actual);
});
test('history with equivalent slot serialization does not count duplicates as confirmed',()=>{
 const rows=events([dose('a','scheduled',{tomado_em:actual}),dose('b','planned',{horario:'08:00:00',tomado_em:actual})]);
 assert.equal(rows.length,2);assert(rows.every(e=>e.kind==='conflict'&&!e.tomadoEm));
});
test('history never labels contradictory evidence a real occurrence',()=>{
 const e=events([dose('conflict','extra',{tomado_em:actual,ignorado_em:actual})])[0];
 assert.equal(e.kind,'conflict');assert.equal(e.tomadoEm,undefined);assert.equal(e.ignoradoEm,undefined);
});
test('timeline date-only events have no fabricated noon; explicit noon is retained',()=>{
 const records=[{id:'r1',person_id:personId,user_id:userId,data:day,nome:'QA observation'},{id:'r2',person_id:personId,user_id:userId,data:day,horario:'12:00',nome:'QA observation'}];
 const entries=timeline(context([],records));assert.equal(entries[0].occurredAt,day);assert.equal(timeLabel(entries[0]),'');assert.equal(timeLabel(entries[1]),'12:00');
});
test('dose timeline time label distinguishes factual, planned and unknown states',()=>{
 const entries=timeline(context([dose('real','scheduled',{tomado_em:actual}),dose('plan','scheduled',{medicamento_id:'qa-med-2'}),dose('unknown','extra'),dose('conflict','scheduled',{medicamento_id:'qa-med-3',tomado_em:actual,ignorado_em:actual})]));
 const get=id=>entries.find(e=>e.id==='dose:'+id);
 assert.equal(timeLabel(get('real')),new Intl.DateTimeFormat('pt-BR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(actual)));
 assert.equal(timeLabel(get('plan')),'08:00');assert.equal(timeLabel(get('unknown')),'');assert.equal(timeLabel(get('conflict')),'');
});
console.log('GUARDIAN XVII P0 history and timeline: 5 additional runtime cases.');

test('routine collision is a review state across timeline and report, not double fact',()=>{
 const logs=[dose('a','scheduled',{tomado_em:actual}),dose('b','planned',{horario:'08:00:00',tomado_em:actual})];
 const ctx=context(logs),entries=timeline(ctx);
 assert.equal(entries.length,2);assert(entries.every(e=>e.facts.conflito&&!e.facts.tomada&&!e.facts.instanteReal));
 assert.equal(report(ctx,[],{timeline:entries,longitudinalSignals:[],insightAudits:[]},30).adherence.scheduled,0);
});
test('timeline ordering uses real instant rather than ISO spelling and keeps date-only civil boundary',()=>{
 const entries=timeline(context([dose('later','extra',{tomado_em:day+'T09:00:00-03:00'}),dose('earlier','extra',{tomado_em:day+'T11:00:00Z'})]));
 assert.deepEqual(entries.map(e=>e.id),['dose:earlier','dose:later']);
 const records=[{id:'before',person_id:personId,user_id:userId,data:'2026-11-19',nome:'QA observation'},{id:'on',person_id:personId,user_id:userId,data:day,nome:'QA observation'}];
 assert.deepEqual(timelineWindow(timeline(context([],records)),day,1).map(e=>e.id),['health_record:on']);
});
test('foreign records cannot become longitudinal trends or timeline relations',()=>{
 const ctx=context([],Array.from({length:7},(_,i)=>({id:'x'+i,user_id:'other',person_id:personId,data:day,categoria:'sintoma',intensidade:i})));
 for(const field of ['consultas','exames','retiradas','renovacoes','tratamentos'])ctx[field]=[{id:field,user_id:'other',person_id:personId,data:day,data_inicio:day}];
 assert.equal(timeline(ctx).length,0);assert.equal(longitudinal(ctx,[]).length,0);
});
