'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const src=fs.readFileSync(path.resolve(__dirname,'../lib/medications/contextual-stock-action-r06.ts'),'utf8');
const mod={exports:{}};new Function('module','exports',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(mod,mod.exports);
const {medicationStockActionR06:action}=mod.exports;
const base={id:'m',ownerId:'u',personId:'p',stockRevision:'r1',stockLabel:'Saldo registrado',stockDetail:'Contexto do saldo',stockReview:null};
const occurrence={medicationId:'m',ownerId:'u',personId:'p',revision:'r1',kind:'low'};
let n=0;const test=(name,fn)=>{fn();console.log('PASS '+(++n)+' '+name);};
test('labels alone do not create an alert',()=>assert.equal(action({...base,stockLabel:'Estoque baixo'}),null));
test('canonical occurrence opens contextual stock tab',()=>assert.deepEqual(action({...base,stockOccurrence:occurrence}),{title:'Estoque baixo',detail:'Saldo registrado · Contexto do saldo',unitReview:null,unitTitle:null,target:'estoque'}));
test('scope and revision must match exactly',()=>{for(const patch of [{ownerId:'other'},{personId:'other'},{medicationId:'other'},{revision:'r0'},{kind:'unknown'}])assert.equal(action({...base,stockOccurrence:{...occurrence,...patch}}),null);assert.equal(action({...base,stockRevision:null,stockOccurrence:occurrence}),null);});
test('existing unit review remains accessible without new occurrence',()=>assert.equal(action({...base,stockReview:'Unidade não comparável'}).title,'Unidade do estoque a conferir'));
test('simultaneous low stock and unit review produce one contextual action',()=>{const a=action({...base,stockOccurrence:occurrence,stockReview:'Unidade a conferir'});assert.equal(a.unitReview,'Unidade a conferir');assert.equal(a.target,'estoque');});
test('negative and zero are separate factual states',()=>{assert.equal(action({...base,stockOccurrence:{...occurrence,kind:'negative'}}).title,'Saldo divergente');assert.equal(action({...base,stockOccurrence:{...occurrence,kind:'empty'}}).title,'Saldo registrado zerado');});
test('no owner, no action; identical detail is not repeated',()=>{assert.equal(action({...base,ownerId:undefined,stockOccurrence:occurrence,stockReview:'x'}),null);assert.equal(action({...base,stockOccurrence:occurrence,stockDetail:base.stockLabel}).detail,base.stockLabel);});
console.log('GUARDIAN XVII R06: '+n+' directed presentation cases.');

const reviewSrc=fs.readFileSync(path.resolve(__dirname,'../lib/health-intelligence/medication-presentation-review.ts'),'utf8');
const reviewMod={exports:{}};new Function('module','exports',ts.transpileModule(reviewSrc,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(reviewMod,reviewMod.exports);
const {medicationStockUnitIssue:unit,medicationStockUnitReview:legacy}=reviewMod.exports;
for(const quantity of [0,1,35])test('unit evidence stays distinct from registered balance '+quantity,()=>{
 const med={estoque_quantidade:quantity,formato:'comprimido',estoque_unidade_medida:'capsula'};
 const issue=unit(med);assert.equal(issue.kind,'mismatch');assert.equal(issue.detail,legacy(med));assert.match(issue.detail,/não comprova erro na dose/);
 const a=action({...base,stockReview:issue.detail,stockUnitIssue:issue,stockOccurrence:quantity===0?{...occurrence,kind:'empty'}:quantity===1?occurrence:null});
 assert.equal(a.unitTitle,'Unidade do estoque diferente');assert.equal(a.title,quantity===0?'Saldo registrado zerado':quantity===1?'Estoque baixo':'Unidade do estoque diferente');assert.equal(a.target,'estoque');
});
test('missing unit is not labeled as mismatch',()=>{const issue=unit({estoque_quantidade:0,formato:'comprimido'});assert.equal(issue.kind,'missing');assert.equal(action({...base,stockReview:issue.detail,stockUnitIssue:issue}).title,'Unidade do estoque não informada');});
test('mismatched detail cannot falsely assert typed issue',()=>assert.equal(action({...base,stockReview:'outro',stockUnitIssue:{kind:'mismatch',detail:'diferente'}}).title,'Unidade do estoque a conferir'));
