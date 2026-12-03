'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{test}=require('node:test'),ts=require('typescript');
const file='lib/health-intelligence/pharmalens-document-candidate-ci360.ts';
const source=fs.readFileSync(file,'utf8'),compiled=ts.transpileModule(source,{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(compiled.diagnostics.length,0);
const m={exports:{}};new Function('module','exports',compiled.outputText)(m,m.exports);
const {analyzePharmaLensDocumentTextCI360:analyze,updatePharmaLensCandidateFieldCI360:update}=m.exports;
const at='2026-12-03T12:00:00Z';
const read=text=>analyze('Medicamento: Synthetic product\n'+text,'local_ocr',at);
test('nine-digit unformatted, formatted and presentation registrations remain unconfirmed candidates',()=>{
 for(const [input,expected] of [['Registro MS: 123456789','123456789'],['Registro MS: 1.2345.6789','123456789'],['Registro MS: 1234567890001','1234567890001']]){
  const x=read(input);assert.equal(x.candidate.registration,expected);assert.equal(x.candidate.reviewedByPerson,false);assert.equal(x.evidence.registration,input);assert.ok(x.limitations.some(l=>l.includes('não comprova registro sanitário ativo')));
 }
});
test('short digit counts cannot pass by punctuation; editing resets human review',()=>{
 for(const input of ['Registro MS: 12345678','Registro MS: 1.234.5678'])assert.equal(read(input).candidate.registration,'');
 const x=read('Registro MS: 123456789').candidate;
 assert.equal(update({...x,reviewedByPerson:true},'registration','123456788').reviewedByPerson,false);
});
