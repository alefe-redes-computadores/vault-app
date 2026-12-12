const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const source = file => fs.readFileSync(file,'utf8');
function load(file) {
  const transpiled = ts.transpileModule(source(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  const scopedRequire=(name)=>name==='@/lib/dose-slot-authority'?load('lib/dose-slot-authority.ts'):require(name);
  new Function('module','exports','require',transpiled)(module,module.exports,scopedRequire);
  return module.exports;
}
const {compareRecordedDoseWindows} = load('lib/health-intelligence/recorded-dose-trend.ts');
const {groupScheduleSlots,eligibleGroupDoseKeys} = load('lib/dose-schedule-groups.ts');
const day=(offset)=>new Date(Date.UTC(2026,9,22)-offset*86400000).toISOString().slice(0,10);
const sample=[];
for(let i=0;i<14;i++)sample.push({user_id:'owner',person_id:'p1',medicamento_id:'m1',data:day(i),horario:'08:00',tomado_em:i<12?`${day(i)}T08:00:00-03:00`:undefined,ignorado_em:i>=12?`${day(i)}T08:00:00-03:00`:undefined});
for(let i=14;i<28;i++)sample.push({user_id:'owner',person_id:'p1',medicamento_id:'m1',data:day(i),horario:'08:00',tomado_em:i<19?`${day(i)}T08:00:00-03:00`:undefined,ignorado_em:i>=19?`${day(i)}T08:00:00-03:00`:undefined});
const result=compareRecordedDoseWindows(sample,'owner','p1','2026-10-22');
assert.ok(result,'Two documented 14-day periods should produce a trend');
assert.equal(result.current.takenPercent,86);
assert.equal(result.previous.takenPercent,36);
assert.equal(result.deltaPoints,50);
assert.equal(result.confidence,'alta');
assert.equal(compareRecordedDoseWindows(sample,'owner','p2','2026-10-22'),null,'Other person must not enter trend');
assert.equal(compareRecordedDoseWindows(sample,'other','p1','2026-10-22'),null,'Other user must not enter trend');
assert.equal(compareRecordedDoseWindows(sample.slice(0,4),'owner','p1','2026-10-22'),null,'Sparse samples must not produce alerts');
assert.equal(compareRecordedDoseWindows(sample,'owner','p1','2026-02-30'),null,'Invalid date not accepted');
const foreign={...sample[1], user_id:'other',tomado_em:undefined,ignorado_em:'2026-10-21T08:00:00-03:00'};
assert.deepEqual(compareRecordedDoseWindows([...sample,foreign],'owner','p1','2026-10-22'),result);
const sos=sample.map(x=>({...x,dose_kind:'sos'}));
assert.equal(compareRecordedDoseWindows(sos,'owner','p1','2026-10-22'),null,'SOS is not scheduled adherence');
const dup={...sample[1],tomado_em:undefined,ignorado_em:'2026-10-21T08:00:00-03:00'};
const conflicting=compareRecordedDoseWindows([...sample,dup],'owner','p1','2026-10-22');
assert.ok(conflicting && conflicting.current.decided===13,'Conflicting duplicate excluded without counting twice');
const future={...sample[0],data:'2026-10-23',horario:'07:00',tomado_em:'2026-10-23T07:00:00-03:00'};
assert.deepEqual(compareRecordedDoseWindows([...sample,future],'owner','p1','2026-10-22'),result);
const items=[
 {medicamentoId:'a',horario:'10:00',tomada:false,ignorada:false},
 {medicamentoId:'b',horario:'10:00',tomada:false,ignorada:false},
 {medicamentoId:'c',horario:'10:00',tomada:true,ignorada:false},
 {medicamentoId:'d',horario:'10:00',tomada:false,ignorada:false,isAvulsa:true},
 {medicamentoId:'e',horario:'10:00',tomada:false,ignorada:false,isExpectedUnconfirmed:true},
 {medicamentoId:'f',horario:'10:00',tomada:false,ignorada:false,doseKind:'planned'},
 {medicamentoId:'a',horario:'10:00',tomada:false,ignorada:false},
];
const v223Groups=groupScheduleSlots(items);
assert.equal(v223Groups.length,2,'Only the genuinely ad-hoc dose remains separate; planned and historical-unconfirmed share the visual time group');
const v223Time=v223Groups.find(group=>group.key==='time:10:00');
assert.ok(v223Time&&v223Time.slots.length===6&&v223Time.planned.length===1&&v223Time.unconfirmed.length===1,'Visual group preserves all 10h entries without falsely resolving planned or historical-unknown events');
assert.equal(v223Time.pending.length,3);
assert.equal(v223Time.resolved,1);
const fourCompleted=['a','b','c','d'].map(medicamentoId=>({medicamentoId,horario:'10:00',tomada:true,ignorada:false}));
const actualPlanned={medicamentoId:'p',horario:'10:00',tomada:false,ignorada:false,isAvulsa:true,doseKind:'planned'};
const fourPlusOne=groupScheduleSlots([...fourCompleted,actualPlanned]);
assert.equal(fourPlusOne.length,1,'Actual planned DoseLog with isAvulsa=true still shares the hour visually');
assert.equal(fourPlusOne[0].resolved,4);
assert.equal(fourPlusOne[0].pending.length,0);
assert.equal(fourPlusOne[0].planned.length,1);
assert.deepEqual(eligibleGroupDoseKeys([...fourCompleted,actualPlanned]),[],'Neither completed nor planned doses enter a batch');
const night=groupScheduleSlots([{medicamentoId:'n1',horario:'22:00',tomada:false,ignorada:false},{medicamentoId:'n2',horario:'22:00',tomada:false,ignorada:false},{...actualPlanned,horario:'22:00'}]);
assert.equal(night.length,1);
assert.equal(night[0].pending.length,2);
assert.equal(night[0].planned.length,1);
assert.deepEqual(eligibleGroupDoseKeys(night[0].pending),['n1-22:00','n2-22:00']);
assert.deepEqual(eligibleGroupDoseKeys(items),['a-10:00','b-10:00'],'Only distinct actionable slots may enter a batch');
assert.deepEqual(eligibleGroupDoseKeys([{medicamentoId:'a',horario:'tomorrow',tomada:false,ignorada:false}]),[]);
const today=source('app/hoje/page.tsx');
const grouped=source('components/saude/DoseScheduleGroups.tsx');
const longitudinal=source('lib/health-intelligence/longitudinal-insights.ts');
const scene=source('components/saude/HealthAvatar3D.tsx');
const gate=source('scripts/test-v63-release-gate.mjs');
for(const [path,text] of [['app/hoje/page.tsx',today],['components/saude/DoseScheduleGroups.tsx',grouped],['components/saude/HealthAvatar3D.tsx',scene],['lib/health-intelligence/longitudinal-insights.ts',longitudinal]]){
 const ast=ts.createSourceFile(path,text,ts.ScriptTarget.Latest,true,path.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 assert.equal(ast.parseDiagnostics.length,0,`${path}: TS syntax errors`);
}
assert.match(today,/const handleRevisarHorario\s*=\s*\(items:DoseItemExt\[\]\)\s*=>openBatchReview\(items\)/);
assert.match(today,/onTakeGroup=\{isHoje \? handleRevisarHorario : undefined\}/);
assert.match(today,/setBatchFrozen\(\{context:doseIdentityContext,entries\}\)/);
assert.match(today,/batchOwnerRef\.current!==ownerAtStart\|\|committedTimeline\.current\?\.scopeKey!==contextAtStart/);
const batch=source('lib/today/execute-dose-batch.ts');
assert.match(today,/stillCurrent:\(\)=>batchOwnerRef\.current===ownerAtStart&&committedTimeline\.current\?\.scopeKey===contextAtStart/);
assert.equal(batch.split("if(!stillCurrent()){report(entry,'excluded','Contexto alterado durante o lote.');").length,3);
assert.match(batch,/await runCollectiveStatusWaves\(scope,work,/);
assert.match(batch,/await doseLogsRepository\.setStatus\(\{\.\.\.input,collectivePreparation:ticket\}\)/);
assert.match(batch,/await doseLogsRepository\.getById\(id,review.scope.person_id\)/);
assert.match(today,/if\(batchOwnerRef\.current!==ownerAtStart\|\|committedTimeline\.current\?\.scopeKey!==contextAtStart\)\{setIsBatchTimeModalOpen\(false\);return;\}/);
// Partial review permits only individually confirmed entries; an unconfirmed entry cannot be written.
assert.match(today,/batchConfirmableEntries=batchReadyEntries\.filter\(e=>\{try\{const dose=reviewUnitFor\(e\);return !homeStockReviewIssue\(e\.review,dose\);\}catch\{return false;\}\}\)/);
assert.match(today,/batchReviewReady=batchConfirmableEntries\.length>0/);
assert.match(today,/for\(const entry of batchConfirmableEntries\)confirmed\.set\(entry\.key,reviewUnitFor\(entry\)\)/);
assert.match(batch,/if\(options.kind==='taken'&&\(excluded\|\|!options.confirmed\.has\(key\)\)\)\{report\(entry,'excluded',[^;]+;continue;\}/);
assert.match(batch,/expected:review.expected,onlyIfPending:true/);
assert.match(batch,/const dose=options.confirmed\.get\(key\)!;[\s\S]{0,500}requireRegisteredStock:true/);
// V223 R2: the group card passes deduplicated dose ITEMS; the Hoje handler
// converts those items into distinct KEYS before opening the temporal review.
assert.match(grouped,/eligibleGroupDoseItems\(pending\)/, 'The grouped card must filter scheduled pending slots');
assert.match(grouped,/onTakeGroup\(actionable\)/, 'The grouped card must submit filtered items, not unresolved entries');
assert.match(today,/const key=JSON\.stringify\(\[item\.medicamentoId,dataSelecionada,item\.horario\]\);if\(seen\.has\(key\)\)return \[\];seen\.add\(key\)/, 'The Hoje handler converts eligible items into unique medication/time keys');
assert.match(longitudinal,/compareRecordedDoseWindows/);
assert.match(longitudinal,/Ausência de registro não comprova uma dose esquecida/);
assert.match(scene,/V223: sinais circulares discretos no painel Brain/);
assert.match(scene,/cancelAnimationFrame\(frame\);frame=0/);
assert.match(scene,/renderer\.forceContextLoss\(\)/);
assert.doesNotMatch(scene,/requestAnimationFrame\(animate\)/);
assert.match(gate,/test-v223-today-longitudinal-avatar\.cjs/);
console.log('VAULT V223 OK: grouping, batch eligibility, owner-scoped dose evidence, time windows, Avatar and release gate');
