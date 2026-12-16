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

const ds03=load(fs.readFileSync('lib/health-documents/similar-document-review.ts','utf8'));
const scope={userId:'synthetic-owner',personId:'synthetic-person'};
const draft={category_id:'saude',type:'receita',title:'Receita teste',metadata:{prescription_date:'2026-12-16'},entidade_tipo:'medicamento',entidade_id:'m1'};
const row={...draft,id:'d1',user_id:scope.userId,person_id:scope.personId,updated_at:'2026-12-16T00:00:00Z'};
function similarityInvariants(api){
 const rows=[row,{...row,id:'foreign-owner',user_id:'other'},{...row,id:'foreign-person',person_id:'other'},{...row,id:'foreign-vault',vault_id:'private'},{...row,id:'different-med',entidade_id:'m2'},{...row,id:'different-day',metadata:{prescription_date:'2026-12-17'}}];
 const hits=api.findSimilarDocuments(scope,draft,rows);
 assert.deepEqual(hits.map(x=>x.id),['d1'],'DS03 only same scope and evidence');
 const approval=api.documentSimilarityApproval(scope,draft,hits);
 api.assertDocumentSimilarityApproval(approval,scope,draft,rows);
 assert.throws(()=>api.assertDocumentSimilarityApproval(approval,scope,draft,[...rows,{...row,id:'concurrent'}]),/mudaram/);
 assert.throws(()=>api.assertDocumentSimilarityApproval(approval,scope,draft,[{...row,updated_at:'changed'}]),/mudaram/);
 assert.throws(()=>api.assertDocumentSimilarityApproval(approval,{...scope,userId:'other'},draft,rows),/mudaram/);
 assert.throws(()=>api.assertDocumentSimilarityApproval(approval,scope,{...draft,entidade_id:'different'},rows),/mudaram/);
 assert.equal(api.findSimilarDocuments(scope,{...draft,metadata:{}},rows).length,0,'no invented date or title-only match');
 const empty=api.documentSimilarityApproval(scope,draft,[]);
 assert.throws(()=>api.assertDocumentSimilarityApproval(empty,scope,draft,[row]),/mudaram/);
}
similarityInvariants(ds03);
const ds03src=fs.readFileSync('lib/health-documents/similar-document-review.ts','utf8');
const guard='row.user_id!==scope.userId||';
assert.equal(ds03src.split(guard).length,2);
assert.throws(()=>similarityInvariants(load(ds03src.replace(guard,''))),/DS03 only same scope/);
console.log('XXIV DS03: scoped suggestions, stale review, concurrent insertion, and owner isolation mutation PASS');

// DS03: all six principal creation paths must pass their reviewed intent to
// the existing repository; this source trace complements (not replaces)
// mounted decision, concurrency and actual RX04 receipt tests.
for(const path of ['app/documentos/novo/page.tsx','app/saude/documentos/novo/page.tsx','app/saude/renovacao/nova-receita/page.tsx','app/saude/renovacao/editar/page.tsx','app/saude/medicamentos/novo/page.tsx','app/saude/medicamentos/editar/page.tsx']){
 const src=fs.readFileSync(path,'utf8');
 assert.match(src,/useSimilarDocumentReview\(/,path+' review');
 assert.match(src,/similarity\.review\(/,path+' explicit review');
 assert.match(src,/similarityApproval:reviewed\??\.approval/,path+' reviewed writer delegation');
 assert.match(src,/SimilarDocumentReviewSheet candidates=\{similarity\.candidates\}/,path+' common sheet');
 assert.match(src,/DocumentReviewCancelled/,path+' cancellation');
}
console.log('XXIV DS03 six principal creation routes traced; actual transaction and full flow certification separate');
