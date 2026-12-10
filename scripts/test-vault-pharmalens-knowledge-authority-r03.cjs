'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('lib/medication-intelligence/knowledge-resolver-m153p4.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const path=require('node:path'),cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',js)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports;}
const resolve=load('lib/medication-intelligence/knowledge-resolver-m153p4.ts').resolveMedicationKnowledgeM153P4;
const source={id:'source',authority:'anvisa',label:'Anvisa',version:'v1',url:'https://www.gov.br/anvisa/pt-br',verifiedAt:'2026-11-20'};
const rule={vaultPrescriptionType:'azul',prescriptionModel:'B',sources:[source]};
const reference={id:'00000000-0000-4000-8000-000000000001',canonicalName:'Fixture',activeIngredients:['A'],presentations:[{label:'10 mg comprimido',pharmaceuticalForm:'comprimido'}],regulatoryIdentity:{referenceType:'product',productId:'00000000-0000-4000-8000-000000000001'},sources:[source],regulatoryRules:[rule]};
const snap={match_kind:'exact',reference};const run=(ref=reference,declared='comum',kind='exact')=>resolve({nome:'Fixture',dosagem:'10 mg',formato:'comprimido',tipo_receita:declared,catalog_snapshot:{...snap,match_kind:kind,reference:ref}},'2026-11-26');
let n=0;function check(label,fn){fn();console.log('PHARMA_AUTHORITY_PASS',++n,label)}
check('exact product does not certify ingredient completeness or presentation',()=>{const r=run();assert.equal(r.coverage,'partial');assert.equal(r.facts.find(f=>f.kind==='active_ingredient').authority,'official_inferred');assert(!r.facts.some(f=>f.authority==='official_exact'));});
check('declared prescription remains unchanged',()=>{const r=run();assert.equal(r.conflicts[0].declaredValue,'comum');assert.equal(r.conflicts[0].officialValue,'azul');});
check('conflicting simultaneous models never first-match',()=>{const r=run({...reference,regulatoryRules:[rule,{...rule,vaultPrescriptionType:'amarela',prescriptionModel:'A'}]});assert.equal(r.conflicts.length,0);assert.equal(r.facts.find(f=>f.kind==='prescription_type').authority,'declared');});
check('conditional and malformed exceptions block divergence',()=>{for(const override of [{exceptions:[{}]},{hasMalformedExceptions:true}])assert.equal(run({...reference,regulatoryRules:[{...rule,...override}]}).conflicts.length,0)});
check('malformed validity and expired rules cannot drive divergence',()=>{for(const override of [{effectiveFrom:'2026-02-30'},{effectiveUntil:'2020-01-01'},{effectiveFrom:'2030-01-01'}])assert.equal(run({...reference,regulatoryRules:[{...rule,...override}]}).conflicts.length,0)});
check('nonexact product match cannot drive divergence',()=>assert.equal(run(reference,'comum','fuzzy').conflicts.length,0));
check('substance identity cannot drive product rule',()=>assert.equal(run({...reference,regulatoryIdentity:{referenceType:'substance'}}).conflicts.length,0));
check('nonofficial source not promoted',()=>{const fake={...source,url:'https://example.com/anvisa'};const r=run({...reference,sources:[fake],regulatoryRules:[{...rule,sources:[fake]}]});assert.equal(r.conflicts.length,0);assert.equal(r.facts.find(f=>f.kind==='active_ingredient').authority,'unknown');});
check('preserved nonexact presentation cannot drive regulatory divergence',()=>assert.equal(run({...reference,presentations:[]}).conflicts.length,0));
check('inconsistent product identity preserves declaration but cannot confer documentary authority',()=>{const r=run({...reference,id:'different-product'});assert.equal(r.coverage,'declared_only');assert.equal(r.catalogMatched,false);assert.equal(r.conflicts.length,0);assert.equal(r.facts.find(f=>f.kind==='prescription_type').authority,'declared');assert(!r.facts.some(f=>f.authority==='official_exact'||f.authority==='official_inferred'));});
console.log('PHARMA_AUTHORITY_TOTAL='+n);
