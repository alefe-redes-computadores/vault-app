// Exact pure dependency boundary for legacy withdrawal-policy fixtures.
// Real TypeScript modules, no identity stubs or arbitrary runtime imports.
'use strict';
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),allowed=new Set(['lib/medication-access-action.ts','lib/careflow-m2/withdrawal-coherence.ts','lib/health-intelligence/medication-alert-policy.ts']);
const cache=new Map();
function loadWithdrawalPolicy(file){
 const absolute=path.resolve(root,file),relative=path.relative(root,absolute).split(path.sep).join('/');
 if(!allowed.has(relative))throw Error('Unexpected withdrawal policy dependency: '+relative);
 if(cache.has(absolute))return cache.get(absolute).exports;
 const m={exports:{}};cache.set(absolute,m);
 try{
  const source=fs.readFileSync(absolute,'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  if(code.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error))throw Error('Invalid withdrawal policy source: '+relative);
  new Function('exports','module','require',code.outputText)(m.exports,m,id=>{
   if(id.startsWith('@/'))return loadWithdrawalPolicy(id.slice(2)+'.ts');
   if(id.startsWith('.'))return loadWithdrawalPolicy(path.resolve(path.dirname(absolute),id)+'.ts');
   throw Error('Unexpected withdrawal policy import: '+id);
  });return m.exports;
 }catch(error){cache.delete(absolute);throw error;}
}
module.exports={loadWithdrawalPolicy};
