'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const source=fs.readFileSync('lib/forms/civil-date-time.ts','utf8');
function load(text){
 const result=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(result.diagnostics.length,0);
 const m={exports:{}};new Function('module','exports',result.outputText)(m,m.exports);return m.exports;
}
function invariants({isCivilDate,isCivilMinute,completeCivilDateTime,splitCivilDraft}){
 assert.equal(isCivilDate('2024-02-29'),true);assert.equal(isCivilDate('2025-02-29'),false);
 assert.equal(isCivilDate('1900-02-29'),false);assert.equal(isCivilDate('2000-02-29'),true);
 for(const day of ['','2026-04-31','2026-13-01','2026-00-01','0000-01-01','2026-1-01'])assert.equal(isCivilDate(day),false,day);
 for(const time of ['','15:','15:3','153','930','24:00','23:60','00:0','00:00:00'])assert.equal(isCivilMinute(time),false,time);
 assert.equal(completeCivilDateTime('2026-12-16',''),'','date-only never implies midnight');
 assert.equal(completeCivilDateTime('2026-12-16','00:00'),'2026-12-16T00:00');
 assert.equal(completeCivilDateTime('2026-12-16','15:30','2026-12-16T15:30','2026-12-16T16:00'),'2026-12-16T15:30');
 assert.equal(completeCivilDateTime('2026-12-16','16:00','2026-12-16T15:30','2026-12-16T16:00'),'2026-12-16T16:00');
 assert.equal(completeCivilDateTime('2026-12-16','15:29','2026-12-16T15:30','2026-12-16T16:00'),'');
 assert.equal(completeCivilDateTime('2026-12-16','16:01','2026-12-16T15:30','2026-12-16T16:00'),'');
 assert.equal(completeCivilDateTime('2026-12-16','15:30','2026-12-16T16:00','2026-12-16T15:00'),'');
 assert.equal(completeCivilDateTime('2026-12-16','15:30','invalid'),'');
 assert.deepEqual(splitCivilDraft('2026-12-16T15:'),{date:'2026-12-16',time:'15:'});
 assert.equal(completeCivilDateTime('2026-12-16','23:59',undefined,'2026-12-16'),'2026-12-16T23:59');
}
invariants(load(source));
const before='if (!isCivilDate(date) || !isCivilMinute(time)) return "";';
assert.equal(source.split(before).length,2,'mutation anchor');
const mutant=source.replace(before,'if (!time) time = "00:00"; '+before);
let rejected=false;try{invariants(load(mutant));}catch(e){assert.match(e.message,/date-only never implies midnight/);rejected=true;}
assert.equal(rejected,true,'negative control must fail');
console.log('XXIV DC19: civil date/time bounds, explicit midnight and rejected default-midnight mutation PASS');
