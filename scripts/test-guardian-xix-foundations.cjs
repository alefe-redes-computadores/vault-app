'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
function load(name){const file=path.resolve(name);const mod={exports:{}};const source=fs.readFileSync(file,'utf8');const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',output)(mod,mod.exports,require);return mod.exports;}
const {documentaryCoverageXIX:cover}=load('lib/medication-intelligence/documentary-coverage-xix.ts');
const evolution=load('lib/updates/evolution-xix.ts');
let n=0;function check(label,fn){fn();console.log('XIX_PASS',++n,label)}
const source={id:'qa-source',authority:'anvisa',label:'Synthetic source',url:'https://www.gov.br/anvisa/pt-br',version:'QA-1',verifiedAt:'2026-12-01',active:true};
const id='qa-product',subject='qa-subject';
const reference={id,canonicalName:'Synthetic reference',regulatoryIdentity:{referenceType:'product',productId:id,registrationNumber:'QA'},identitySources:[source],ingredientEvidence:[{substanceId:subject,name:'Synthetic component',sources:[source],linkSources:[source]}],registeredManufacturer:'QA',presentations:[{productId:id,label:'QA presentation',sources:[source]}],regulatoryRules:[{subjectId:subject,sources:[source]}]};
function fact(kind,subjectId=id,value='QA',scope='product',s=source){return {kind,subjectId,value,scope,authority:'official_inferred',sources:[s]};}
const facts=[fact('identity'),fact('active_ingredient',subject,'Synthetic component'),fact('manufacturer'),fact('presentation'),fact('regulatory_class',subject,'QA','substance')];
const resolved={catalogMatched:true,facts};
const states=(r=resolved,ref=reference)=>Object.fromEntries(cover(r,ref).map(x=>[x.id,x.state]));
check('independent dimensions and unconfirmed personal facts',()=>{const s=states();for(const key of ['identity','ingredient','manufacturer','presentations','regulatory'])assert.equal(s[key],'documented');for(const key of ['personal-presentation','personal-prescription'])assert.equal(s[key],'unknown')});
check('unknown composition does not hide other evidence',()=>{const s=states(resolved,{...reference,ingredientEvidence:[]});assert.equal(s.ingredient,'unknown');assert.equal(s.identity,'documented');assert.equal(s.presentations,'documented')});
check('foreign product cannot certify evidence',()=>{assert(Object.values(states(resolved,{...reference,regulatoryIdentity:{...reference.regulatoryIdentity,productId:'different'}})).every(v=>v==='unknown'))});
check('foreign presentation not covered',()=>assert.equal(states(resolved,{...reference,presentations:[{...reference.presentations[0],productId:'foreign'}]}).presentations,'unknown'));
check('missing relationship source cannot borrow aggregate source',()=>assert.equal(states(resolved,{...reference,ingredientEvidence:[{...reference.ingredientEvidence[0],linkSources:[]}]}).ingredient,'unknown'));
check('unmatched identity keeps dimensions unknown',()=>assert(Object.values(states({...resolved,catalogMatched:false})).every(v=>v==='unknown')));
check('different source version not silently accepted',()=>assert.equal(states(resolved,{...reference,identitySources:[{...source,version:'other'}]}).identity,'unknown'));
check('unknown applicability never certifies personal document',()=>assert.equal(states().personal-prescription,'unknown'));
check('historic provenance separate from active',()=>{const old={...source,active:false};const rs={...resolved,facts:facts.map(f=>({...f,sources:[old]}))};const s=states(rs,{...reference,identitySources:[old]});assert.equal(s.identity,'historical');assert.equal(s.personal-presentation,'unknown')});
const row=evolution.evolutionHistoryXIX()[0];
const release={build:row.build,version:row.version,commit:row.commit,tag:'vault-android-b'+row.build};
const runtime={runtime:'android',version:row.version,build:row.build,confirmedRelease:release};
check('exact published and installed identity',()=>assert.equal(evolution.resolveInstalledEvolutionXIX(runtime),row));
check('newer available release is not installed',()=>assert.equal(evolution.resolveInstalledEvolutionXIX({...runtime,build:2409}),null));
check('same version with wrong commit rejected',()=>assert.equal(evolution.resolveInstalledEvolutionXIX({...runtime,confirmedRelease:{...release,commit:'0'.repeat(40)}}),null));
check('missing publication fails closed',()=>assert.equal(evolution.resolveInstalledEvolutionXIX({...runtime,confirmedRelease:null}),null));
check('web runtime never uses latest Android release as installed proof',()=>assert.equal(evolution.resolveInstalledEvolutionXIX({...runtime,runtime:'web',build:null}),null));
check('web exact embedded build identity only',()=>assert.equal(evolution.resolveInstalledEvolutionXIX({...runtime,runtime:'web',build:null,embeddedWebCommit:row.commit}),row));
check('real filters preserve source list',()=>{for(const category of evolution.EVOLUTION_CATEGORIES_XIX.slice(1)){const items=evolution.filterEvolutionXIX(row.benefits,category);assert(items.length>0&&items.every(x=>x.category===category))}assert.equal(evolution.filterEvolutionXIX(row.benefits,'Todas').length,row.benefits.length)});
check('no speculative B2411 entry',()=>assert(!evolution.evolutionHistoryXIX().some(r=>r.build===2411)));
check('no first launch or unknown prior announcement',()=>{for(const previousKey of [null,'unknown'])assert.equal(evolution.shouldOfferPostUpdateXIX({current:row,runtime:'android',previousKey,seenKeys:[],enabled:true,storageAvailable:true,safeSurface:true}),false)});
check('no repeated same delivery',()=>assert.equal(evolution.shouldOfferPostUpdateXIX({current:row,runtime:'android',previousKey:evolution.installedEvolutionKeyXIX(row,'android'),seenKeys:[],enabled:true,storageAvailable:true,safeSurface:true}),false));
console.log('XIX_FOUNDATIONS_TOTAL='+n);
