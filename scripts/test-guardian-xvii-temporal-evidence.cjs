'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.VAULT_TYPESCRIPT || 'typescript');
const root = path.resolve(__dirname, '..');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const compiled = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true });
  assert.deepEqual(compiled.diagnostics, []);
  const mod = { exports: {} }; cache.set(file, mod);
  new Function('module', 'exports', 'require', compiled.outputText)(mod, mod.exports, name => {
    assert.equal(name, '../dose-slot-authority');
    return load('lib/dose-slot-authority.ts');
  });
  return mod.exports;
}
const { projectDoseTemporalEvidence: project, isDocumentedAdministration: documented } = load('lib/health-intelligence/clinical-temporal-evidence.ts');
const row = { data:'2026-11-20', horario:'08:00', dose_kind:'scheduled', created_at:'2026-11-19T18:00:00Z', updated_at:'2026-11-21T18:00:00Z', synced:true };
const actual = '2026-11-20T09:05:00-03:00';
const test = (name, fn) => { fn(); console.log('PASS ' + name); };
test('planned slot does not imply real event', () => { const p=project(row); assert.equal(p.scheduledHour,'08:00'); assert.equal(p.actualAt,null); assert.equal(p.realization.state,'pending'); });
test('actual time preserves offset and independent slot date', () => { const p=project({...row,tomado_em:actual}); assert.equal(p.actualAt,actual); assert.equal(p.scheduledDay,row.data); assert.equal(p.scheduledHour,row.horario); });
test('ignored decision is not a clinical occurrence', () => { const p=project({...row,ignorado_em:actual}); assert.equal(p.decisionAt,actual); assert.equal(p.actualAt,null); });
test('conflicting evidence yields neither real nor decision time', () => { const p=project({...row,tomado_em:actual,ignorado_em:actual}); assert.equal(p.realization.state,'conflict'); assert.equal(p.actualAt,null); assert.equal(p.decisionAt,null); });
test('invalid date and ambiguous timezone remain unknown', () => { for(const value of ['2026-02-30T08:00:00Z','2026-11-20T09:05:00','2026-11-20T09:05:00-00:00']) assert.equal(project({...row,tomado_em:value}).actualAt,null); });
test('unknown origin and SOS do not become scheduled doses', () => { for(const kind of [null,undefined,'sos','extra']) {const p=project({...row,dose_kind:kind,tomado_em:actual});assert.equal(p.scheduledDay,null);assert.equal(p.scheduledHour,null);assert.equal(p.actualAt,actual);} });
test('invalid slot cannot turn into an invented midnight or noon', () => { const p=project({...row,data:'2026-02-30',horario:'25:10'}); assert.equal(p.scheduledDay,null);assert.equal(p.scheduledHour,null); });
test('SQL serialization of zero seconds retains civil hour', () => assert.equal(project({...row,horario:'08:00:00'}).slotHour,'08:00'));
test('creation, revision and boolean sync never fabricate registration or ACK time', () => {const p=project({...row,tomado_em:actual});assert.equal(p.rowCreatedAt,row.created_at);assert.equal(p.rowUpdatedAt,row.updated_at);assert.equal(p.registeredAt,null);assert.equal(p.synchronizedAt,null);assert.equal(p.syncState,'synced');});
test('sync flag distinguishes pending and unknown without timestamps', () => {assert.equal(project({...row,synced:false}).syncState,'pending');assert.equal(project({...row,synced:undefined}).syncState,'unknown');});
test('only explicit factual administrations can enter analysis', () => {const e={type:'dose',facts:{tomada:true,instanteReal:actual}};assert.equal(documented(e),true);for(const patch of [{tomada:false},{instanteReal:null},{instanteReal:'2026-11-20T08:00:00'},{ignorada:true},{conflito:true}])assert.equal(documented({...e,facts:{...e.facts,...patch}}),false);assert.equal(documented({...e,type:'appointment'}),false);});
console.log('GUARDIAN XVII P0: 11 directed temporal evidence contracts passed (read-side only).');
