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
const {buildCanonicalClinicalTimeline: timeline} = load('lib/health-intelligence/clinical-timeline-v4.ts');
const {buildLongitudinalSignalsV4: longitudinal} = load('lib/health-intelligence/longitudinal-v4.ts');
const {buildConsultationPrepV4: report} = load('lib/health-intelligence/experience-v4.ts');
const userId='qa-owner', personId='qa-person', day='2026-11-20', actual='2026-11-20T12:00:00Z';
const dose=(id,kind,extra={})=>({id,user_id:userId,person_id:personId,medicamento_id:'qa-med',data:day,horario:'08:00',dose_kind:kind,...extra});
const context=(doseLogs=[],registrosSaude=[])=>({userId,personId,hoje:'2026-11-22',doseLogs,registrosSaude,consultas:[],exames:[],retiradas:[],renovacoes:[],tratamentos:[],medicamentos:[]});
const test=(name,fn)=>{fn();console.log('PASS '+name);};
test('real occurrence, decision, planned slot and row metadata do not alias',()=>{
  const logs=[dose('taken','scheduled',{tomado_em:actual,created_at:'2026-11-19T08:00:00Z',synced:true}),dose('ignored','scheduled',{ignorado_em:actual}),dose('pending','scheduled'),dose('unknown',undefined,{tomado_em:actual}),dose('conflict','extra',{tomado_em:actual,ignorado_em:actual})];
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
  const ctx=context([...pending,dose('ok','scheduled',{tomado_em:actual}),dose('no','planned',{ignorado_em:actual}),dose('next','scheduled'),dose('extra-confirmed','extra',{tomado_em:actual})]);
  const result=report(ctx,[],{timeline:timeline(ctx),longitudinalSignals:[],insightAudits:[]},30);
  assert.equal(result.adherence.scheduled,2);
  assert.equal(result.adherence.taken,1);
  assert.equal(result.adherence.ignored,1);
  assert.equal(result.adherence.percentage,50);
  assert.equal(result.sosExtra.count,1);
});
console.log('GUARDIAN XVII P0 consumers: 6 directed runtime cases.');
