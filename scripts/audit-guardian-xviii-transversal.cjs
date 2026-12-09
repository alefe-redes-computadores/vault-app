#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),ts=require('typescript'),cp=require('node:child_process'),assert=require('node:assert/strict');
const files=cp.execFileSync('git',['ls-files','-z','app','components','hooks','lib','contexts']).toString().split('\0').filter(p=>/\.tsx?$/.test(p));
const canonical=new Set(['ConfirmationModal','BottomSheet','Button','VaultSearchField','FilterSheet','ListSearch','ListFilters','CardListSkeleton','DetailSkeleton','LoadingSkeleton','useToast','useScopedConfirmation']);
const dialogs=[],native=[],ambiguous=[],counts={}; let jsxCount=0;
for(const file of files){
 const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 const line=n=>source.getLineAndCharacterOfPosition(n.getStart(source)).line+1;
 function visit(n){
  if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
   jsxCount++;const name=n.tagName.getText(source);
   if(canonical.has(name))counts[name]=(counts[name]||0)+1;
   if(name==='ConfirmationModal'){
    const attrs={};for(const p of n.attributes.properties){if(!ts.isJsxAttribute(p))continue;const k=p.name.getText(source);if(['title','type','confirmLabel'].includes(k))attrs[k]=p.initializer&&ts.isStringLiteral(p.initializer)?p.initializer.text:'<dynamic>';}
    dialogs.push({file,line:line(n),...attrs});
   }
  }
  if(ts.isCallExpression(n)){
   const e=n.expression;
   if(ts.isIdentifier(e)&&canonical.has(e.text))counts[e.text]=(counts[e.text]||0)+1;
   if(ts.isIdentifier(e)&&['alert','confirm','prompt'].includes(e.text))ambiguous.push({file,line:line(n),name:e.text});
   if(ts.isPropertyAccessExpression(e)&&['window','globalThis','self'].includes(e.expression.getText(source))&&['alert','confirm','prompt'].includes(e.name.text))native.push({file,line:line(n),name:e.getText(source)});
   if(ts.isElementAccessExpression(e)&&['window','globalThis','self'].includes(e.expression.getText(source))&&ts.isStringLiteral(e.argumentExpression)&&['alert','confirm','prompt'].includes(e.argumentExpression.text))native.push({file,line:line(n),name:e.getText(source)});
  }
  ts.forEachChild(n,visit);
 }
 visit(source);
}
const summary={files:files.length,jsxCount,counts,explicitNativeDialogs:native,bareCallsRequiringReview:ambiguous,confirmationInventory:dialogs};
fs.writeFileSync(process.argv[2],JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({files:files.length,jsxCount,counts,confirmationCount:dialogs.length,explicitNativeDialogs:native,bareCallsRequiringReview:ambiguous}));
assert.equal(native.length,0,'Explicit browser native dialog requires residual review');
