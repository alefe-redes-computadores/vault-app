'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('lib/medication-intelligence/knowledge-resolver-m153p4.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const path=require('node:path'),cache=new Map();
function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',js)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports;}
const resolve=load('lib/medication-intelligence/knowledge-resolver-m153p4.ts').resolveMedicationKnowledgeM153P4;


const {canRefreshSavedCatalogReference:preserve}=load('lib/medication-catalog/selected-reference.ts');
const {regulatoryReviewNoticeUX360:notice}=load('lib/medications/regulatory-copy-ux360.ts');
const source={id:'s',authority:'anvisa',label:'Fonte QA',url:'https://www.gov.br/anvisa/pt-br',version:'1',active:true,verifiedAt:'2026-11-20'};
const id='00000000-0000-4000-8000-000000000001';
const ref={id,canonicalName:'Fixture',aliases:['Marca QA'],pharmaceuticalForms:['comprimido'],regulatoryIdentity:{referenceType:'product',productId:id,registrationNumber:'123456789'},sources:[source],identitySources:[source],activeIngredients:['A','B'],ingredientEvidence:[{name:'A',substanceId:'a',sources:[source],linkSources:[source]},{name:'B',substanceId:'b',sources:[source],linkSources:[source]}],presentations:[{label:'10 mg comprimido',value:10,unit:'mg',productId:id,pharmaceuticalForm:'comprimido',sources:[source]}],registeredManufacturer:'QA',regulatoryRules:[{subjectId:'a',subjectName:'A',regulatoryClass:'A3',prescriptionModel:'QA',vaultPrescriptionType:'amarela',sources:[source]}]};
const entry=(reference,resolvedAt)=>({reference,resolvedAt,catalogSignature:'v1'});
const hook=fs.readFileSync('hooks/useMedicationRegulatoryProfiles.ts','utf8');
const ast=ts.createSourceFile('hook.ts',hook,ts.ScriptTarget.Latest,true);
const node=ast.statements.find(s=>ts.isFunctionDeclaration(s)&&s.name?.text==='knownReference');
assert(node);
const codeKnown=ts.transpileModule(node.getText(ast),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function pick(saved,local,verifiedSaved=false,verifiedLocal=true){
 const persisted=entry(saved,100), cached=entry(local,200);
 const fn=new Function('loadCache','catalogCacheKeyFor','legacyCatalogCacheKeyForSTB','catalogReferenceUsableSTB','snapshotReference','canRefreshSavedCatalogReference','resolveMedicationRegulatoryVisual','catalogPreserveIngredientEvidenceSTB',codeKnown+'\nreturn knownReference;')(
 ()=>({entries:{k:cached}}),()=> 'k',()=> 'old',()=>true,()=>persisted,preserve,(_m,r)=>({verified:r===saved?verifiedSaved:verifiedLocal,classEvidence:r===local?{}:undefined}),()=>false);
 return fn({catalog_snapshot:{selection:'user_confirmed'}}).reference;
}
let n=0;function check(label,fn){fn();console.log('ATTRIBUTE_R2_PASS',++n,label);}
const variants=[
 ['other registration',{...ref,regulatoryIdentity:{...ref.regulatoryIdentity,registrationNumber:'987654321'}}],
 ['loss of one component',{...ref,activeIngredients:['A']}],
 ['loss of ingredient link source',{...ref,ingredientEvidence:[ref.ingredientEvidence[0],{...ref.ingredientEvidence[1],linkSources:[]}]}],
 ['loss of substance source',{...ref,ingredientEvidence:[{...ref.ingredientEvidence[0],sources:[]},ref.ingredientEvidence[1]]}],
 ['loss of identity source',{...ref,identitySources:[]}],
 ['loss of presentation provenance',{...ref,presentations:[{...ref.presentations[0],sources:[]}]}],
 ['wrong presentation product',{...ref,presentations:[{...ref.presentations[0],productId:'other'}]}],
 ['loss of rule source',{...ref,regulatoryRules:[{...ref.regulatoryRules[0],sources:[]}]}],
 ['wrong rule subject',{...ref,regulatoryRules:[{...ref.regulatoryRules[0],subjectId:'b'}]}],
 ['loss of registered manufacturer',{...ref,registeredManufacturer:undefined}],
 ['loss of alias',{...ref,aliases:[]}],
 ['loss of documented form',{...ref,pharmaceuticalForms:[]}],
 ['source downgrade',{...ref,sources:[{...source,authority:'other'}]}],
 ['older version',{...ref,sources:[{...source,id:'other',version:'0',verifiedAt:'2026-01-01'}]}]
];
for(const [label,next] of variants)check('verified local must not override '+label,()=>{assert.equal(preserve(ref,next),false);assert.equal(pick(ref,next),ref)});
check('safe typed-ID additive refresh',()=>{const next={...ref,presentations:[...ref.presentations,{...ref.presentations[0],label:'20 mg comprimido',value:20}]};assert(preserve(ref,next));assert.equal(pick(ref,next),next)});
check('legacy presentation may receive missing structured fields',()=>assert(preserve({...ref,presentations:[{label:ref.presentations[0].label}]},ref)));
const profile={verified:false,label:'Receita amarela informada',referenceIdentity:'confirmed',reviewReasons:['presentation-review','presentation-review'],classEvidence:{label:'Notificação A',modelCode:'notificacao_a',declaredType:'amarela',sourceLabel:'QA',scope:'substance',railColor:'#eab308'}};
check('documented class with package missing does not create generic alert',()=>{const out=notice(profile,true,{declaredType:'amarela',hasDocumentEvidence:true},'confirmed');assert.deepEqual(out.actions,[]);assert.deepEqual(out.limitations,['Apresentação pessoal não confirmada.'])});
check('real identity discrepancy remains actionable',()=>assert.equal(notice({...profile,reviewReasons:['identity-divergence']},true,{},'possible_divergence').actions.length,1));
check('real strength discrepancy remains actionable',()=>assert.equal(notice({...profile,reviewReasons:['strength-review']},true,{},'confirmed').actions.length,1));
check('personal declaration divergence not hidden',()=>assert.equal(notice(profile,true,{declaredType:'azul'},'confirmed').actions.length,1));
check('conditional applicability displayed as limitation not confirmation',()=>{const x=notice({...profile,reviewReasons:['applicability-review','source-review']},true);assert.equal(x.actions.length,0);assert.equal(x.limitations.length,2)});
check('missing class explicitly unavailable without warning stack',()=>{const x=notice({verified:false,referenceIdentity:'unvalidated'},false);assert.equal(x.actions.length,0);assert.equal(x.limitations.length,1)});
check('official exact and matching personal declaration has no warnings',()=>{const x=notice({...profile,verified:true,label:'Notificação A',reviewReasons:[]},false,{declaredType:'amarela'},'confirmed');assert.deepEqual(x.actions,[]);assert.deepEqual(x.limitations,[])});
const page=fs.readFileSync('app/saude/medicamentos/page.tsx','utf8');
check('modal is single notice with progressive disclosure',()=>{const p=page.slice(page.indexOf('id="vault-regulatory-dialog-title"'));assert.equal((p.match(/regulatoryReviewNoticeUX360\(/g)||[]).length,1);assert(!p.includes('Referência regulatória em conferência: fonte, identidade ou apresentação requer revisão.'));assert(!p.includes('Regulação em conferência'));assert(p.includes('notice.actions.length>0')&&p.includes('notice.limitations.length>0&&<details'))});

const {catalogDocumentaryPresentationPartsSTB:parts}=load('lib/health/medication-reference-fit-stb.ts');
for(const [label,strength,form] of [
 ['10 MG COM CT BL 20','10 MG','comprimido'],
 ['2 MG + 3 MG SOL OTO CT FR 10 ML','2 MG + 3 MG','solução otológica'],
 ['2,5 MG/ML SOL OR CT FR 20 ML','2,5 MG/ML','solução oral'],
 ['SOL OTO CT FR 10 ML',null,'solução otológica'],
 ['10 ML SOL OTO',null,null],
 ['0 MG COM CT 10',null,null],
 ['10 MG / 5 CAP',null,null],
 ['10 MG + 2 SOL OTO',null,null],
 ['10 MG SOL OTO OFT CT FR',null,null],
 ['20 MG COM REV CT 10','20 MG','comprimido revestido'],
 ['10 MG CAPSULA desconhecida',null,null],
 ['CAIXA 30 MG COM CT',null,null]
])check('literal only '+label,()=>assert.deepEqual(parts(label),{strength,form}));
const prices={...source,url:'https://dados.anvisa.gov.br/dados/TA_PRECOS_MEDICAMENTOS.csv'};
const med={nome:'Fixture',dosagem:'10 mg',formato:'comprimido',tipo_receita:'amarela',catalog_snapshot:{match_kind:'exact',reference:{...ref,presentations:[{label:'10 MG + 2 MG COM CT 10',sources:[prices],productId:id}]}}};
check('documentary compound concentration exposed, never mapped to individual ingredient',()=>{const result=resolve(med);assert(result.facts.some(f=>f.kind==='concentration'&&f.value==='10 MG + 2 MG'&&f.limitation.includes('não associa concentrações')));assert(result.facts.some(f=>f.kind==='pharmaceutical_form'&&f.value==='comprimido'));assert.equal(result.conflicts.length,0);assert.equal(med.dosagem,'10 mg')});
check('missing or foreign provenance does not generate lexical facts',()=>{const result=resolve({...med,catalog_snapshot:{...med.catalog_snapshot,reference:{...ref,presentations:[{label:'10 MG COM CT 10',sources:[],productId:id}]}}});assert(!result.facts.some(f=>f.kind==='concentration'));});
check('foreign product label cannot enrich this reference',()=>{const result=resolve({...med,catalog_snapshot:{...med.catalog_snapshot,reference:{...ref,presentations:[{label:'10 MG COM CT 10',sources:[prices],productId:'other'}]}}});assert(!result.facts.some(f=>f.kind==='concentration'));});
const documentarySummary=load('lib/medication-intelligence/knowledge-resolver-m153p4.ts').medicationDocumentarySummaryM153P4;
check('Brain/document projection carries independent source-qualified facts, not a personal dose',()=>{const out=documentarySummary(med);assert(out.includes('2 MG')||out.includes('10 MG + 2 MG'));assert(out.includes('não confirma dose'));assert(out.includes('escopo: produto'));assert(out.includes('Fonte QA'));assert(!out.includes('Receita informada:'))});
check('Brain/document projection refuses incompatible identity',()=>assert.equal(documentarySummary({...med,nome:'Outro produto'}),''));
check('Brain and medical report share canonical read-only documentary projection',()=>{for(const file of ['components/saude/BrainV7UniversalConsole.tsx','app/saude/careflow/modo-medico/page.tsx'])assert(fs.readFileSync(file,'utf8').includes('medicationDocumentarySummaryM153P4(m)'))});
console.log('ATTRIBUTE_R2_TOTAL='+n);
