'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('lib/medication-intelligence/knowledge-resolver-m153p4.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const path=require('node:path'),cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',js)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports;}
const resolve=load('lib/medication-intelligence/knowledge-resolver-m153p4.ts').resolveMedicationKnowledgeM153P4;

const {canRefreshSavedCatalogReference:refresh}=load('lib/medication-catalog/selected-reference.ts');
const source={id:'s1',authority:'anvisa',label:'Fonte QA',version:'1',url:'https://www.gov.br/anvisa/pt-br',verifiedAt:'2026-11-20',active:true};
const source2={...source,id:'s2',label:'Fonte QA 2'};
const id='00000000-0000-4000-8000-000000000001';
const reference={id,canonicalName:'Fixture',activeIngredients:['A','B'],identitySources:[source],registeredManufacturer:'Fabricante QA',ingredientEvidence:[{name:'A',substanceId:'a',sources:[source],linkSources:[source2]},{name:'B',substanceId:'b',sources:[source],linkSources:[source2]}],presentations:[{label:'10 mg comprimido',value:10,unit:'mg',pharmaceuticalForm:'comprimido',productId:id,sources:[source2]}],regulatoryIdentity:{referenceType:'product',productId:id,registrationNumber:'123456789'},sources:[source],regulatoryRules:[{subjectId:'a',subjectName:'A',regulatoryClass:'A3',vaultPrescriptionType:'amarela',prescriptionModel:'Modelo QA',sources:[source]}]};
const run=(ref=reference,over={})=>resolve({nome:'Fixture',dosagem:'10 mg',formato:'comprimido',tipo_receita:'comum',catalog_snapshot:{match_kind:'exact',reference:ref},...over},'2026-11-26');
let n=0;function check(label,fn){fn();console.log('ATTRIBUTE_R1_PASS',++n,label)}
const facts=(r,k)=>r.facts.filter(f=>f.kind===k);
check('composition is per materialized link',()=>{const a=facts(run(),'active_ingredient');assert.deepEqual(a.map(x=>x.value),['A','B']);assert(a.every(x=>x.authority==='official_inferred'));assert(a.every(x=>x.sources.length===2))});
check('one missing link source cannot borrow another',()=>{const r=run({...reference,ingredientEvidence:[reference.ingredientEvidence[0],{...reference.ingredientEvidence[1],linkSources:[]}]});assert.deepEqual(facts(r,'active_ingredient').map(x=>x.authority),['official_inferred','unknown'])});
for(const count of [0,1,3,6])check('composition remains absent with '+count+' presentations',()=>{const r=run({...reference,activeIngredients:[],ingredientEvidence:[],presentations:Array.from({length:count},(_,i)=>({...reference.presentations[0],label:(i+1)+' mg comprimido'}))});assert.equal(facts(r,'active_ingredient').length,0);assert(r.unavailable.some(x=>x.includes('Composição')))});
check('class remains documentary with no package',()=>{const r=run({...reference,presentations:[]});assert.equal(facts(r,'regulatory_class').length,1);assert.equal(facts(r,'regulatory_class')[0].scope,'substance');assert.equal(facts(r,'regulatory_class')[0].applicability,'not_established');assert.equal(r.conflicts.length,0)});
check('conditional class visible without applicability',()=>{const r=run({...reference,regulatoryRules:[{...reference.regulatoryRules[0],hasMalformedExceptions:true}]});assert.equal(facts(r,'regulatory_class')[0].applicability,'conditional');assert.equal(r.conflicts.length,0)});
check('expired rule visible without conflict',()=>{const r=run({...reference,regulatoryRules:[{...reference.regulatoryRules[0],effectiveUntil:'2025-01-01'}]});assert.equal(facts(r,'regulatory_class')[0].applicability,'not_established');assert.equal(r.conflicts.length,0)});
check('historical source visible without current conflict',()=>{const r=run({...reference,regulatoryRules:[{...reference.regulatoryRules[0],sources:[{...source,active:false}]}]});assert.equal(facts(r,'regulatory_class')[0].actuality,'historical');assert.equal(r.conflicts.length,0)});
check('personal declaration never replaced',()=>{const r=run({...reference,presentations:[]});assert.equal(facts(r,'prescription_type')[0].authority,'declared')});
check('manufacturer specific to concrete ID',()=>{const r=run();assert.equal(facts(r,'manufacturer')[0].value,'Fabricante QA')});
check('missing manufacturer explicitly unavailable',()=>{const r=run({...reference,registeredManufacturer:undefined});assert.equal(facts(r,'manufacturer').length,0)});
check('different product presentation not attributed',()=>{const r=run({...reference,presentations:[{...reference.presentations[0],productId:'other'}]});assert.equal(facts(r,'presentation').length,0)});
check('presentation source not borrowed from identity',()=>{const r=run({...reference,presentations:[{...reference.presentations[0],sources:[]}]});assert.equal(facts(r,'presentation')[0].authority,'unknown')});
check('incompatible name does not transfer composition',()=>assert.equal(facts(run(reference,{nome:'Outro produto completamente distinto'}),'active_ingredient').length,0));
check('unavailable domains explicitly named',()=>{const r=run();assert(r.unavailable.includes('Classe terapêutica'));assert(r.unavailable.includes('Bula e conservação'))});
check('additive hydration same typed ID',()=>assert(refresh({...reference,ingredientEvidence:undefined,identitySources:undefined},reference)));
check('cannot replace concrete registry',()=>assert(!refresh(reference,{...reference,regulatoryIdentity:{...reference.regulatoryIdentity,registrationNumber:'987654321'}})));
check('cannot replace typed identity',()=>assert(!refresh(reference,{...reference,regulatoryIdentity:{referenceType:'substance'}})));
check('cannot discard ingredient',()=>assert(!refresh(reference,{...reference,activeIngredients:['A']})));
check('cannot discard presentation',()=>assert(!refresh(reference,{...reference,presentations:[]})));
check('cannot discard regulatory rule',()=>assert(!refresh(reference,{...reference,regulatoryRules:[]})));
check('cannot erase manufacturer',()=>assert(!refresh(reference,{...reference,registeredManufacturer:undefined})));
check('cannot discard materialized ingredient ID',()=>assert(!refresh(reference,{...reference,ingredientEvidence:[reference.ingredientEvidence[0]]})));
console.log('ATTRIBUTE_R1_TOTAL='+n);
