'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const ts=require(process.env.VAULT_TYPESCRIPT||'typescript');
const root=path.resolve(__dirname,'..'),cache=new Map();
function load(rel){const file=path.join(root,rel);if(cache.has(file))return cache.get(file).exports;const mod=new Module(file,module);cache.set(file,mod);
 mod.require=name=>{if(name.startsWith('.'))return load(path.relative(root,path.resolve(path.dirname(file),name))+'.ts');throw Error(name);};
 const result=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.deepEqual(result.diagnostics,[]);mod._compile(result.outputText,file);return mod.exports;
}
const {openReviewSelectionR3:open}=load('lib/dose-premium/review-selection-r3.ts');
const {buildReviewTemporalProposalsR3:build}=load('lib/dose-premium/review-temporal-r3.ts');
const scope={user_id:'qa-owner',person_id:'qa-person'},today='2026-11-20';
const clock=new Date(today+'T14:15:20').toISOString();
const a={...scope,key:'a',day:today,hour:'08:00',eligible:true},b={...scope,key:'b',day:today,hour:'09:00',eligible:true};
const live=[a,b],selection=open(scope,'all',live);
const run=(choices,patch={})=>build({scope,live,selection,choices,today,confirmedAt:clock,...patch});
let count=0;const test=(name,fn)=>{fn();console.log('PASS '+(++count)+' '+name)};
test('all selection alone is not a factual confirmation',()=>assert.throws(()=>run({}),/horário real/));
test('mixed explicit scheduled and now preserve both times and snapshot identities',()=>{
 const r=run({a:{kind:'scheduled'},b:{kind:'now'}});assert.deepEqual(r.map(x=>x.key),['a','b']);assert.equal(r[0].actualAt,new Date(today+'T08:00:00').toISOString());assert.equal(r[1].actualAt,clock);
});
test('custom date and hour must both be supplied',()=>{for(const choice of [{kind:'custom',day:'',hour:'08:00'},{kind:'custom',day:today,hour:''}])assert.throws(()=>run({a:choice,b:{kind:'scheduled'}}));});
test('explicit custom time never overwrites original slot',()=>{const choice={kind:'custom',day:'2026-11-19',hour:'22:35'};const r=run({a:choice,b:{kind:'scheduled'}});assert.equal(r[0].actualAt,new Date('2026-11-19T22:35:00').toISOString());assert.equal(r[0].resolution.takenAtLocal,'2026-11-19T22:35');assert.equal(a.day,today);});
test('future time cannot be prepared',()=>assert.throws(()=>run({a:{kind:'custom',day:today,hour:'23:00'},b:{kind:'scheduled'}}),/futuro/));
test('historical now is not an inferred occurrence',()=>{const old={...a,day:'2026-11-19'};assert.throws(()=>run({a:{kind:'now'},b:{kind:'scheduled'}},{live:[old,b]}),/anterio/);});
test('changed scope and stale snapshot fail closed',()=>{for(const patch of [{scope:{...scope,person_id:'other'}},{live:[{...a,key:'new'},b]},{live:[{...a,eligible:false},b]}])assert.throws(()=>run({a:{kind:'scheduled'},b:{kind:'scheduled'}},patch));});
test('day boundary requires explicit review again',()=>assert.throws(()=>run({a:{kind:'scheduled'},b:{kind:'scheduled'}},{today:'2026-11-21'}),/dia mudou/));
test('inherited values cannot manufacture a choice',()=>{const choices=Object.create({a:{kind:'scheduled'}});choices.b={kind:'scheduled'};assert.throws(()=>run(choices),/horário real/);});
test('multiple civil days preserve explicit facts, identity and clock',()=>{
 const prior={...a,day:'2026-11-19'},older={...b,key:'c',day:'2026-11-18'};
 const candidates=[prior,b,older],selected=open(scope,'all',candidates);
 assert.throws(()=>build({scope,live:candidates,selection:selected,choices:{a:{kind:'scheduled'},b:{kind:'now'}},today,confirmedAt:clock}),/horário real/);
 const result=build({scope,live:candidates,selection:selected,choices:{a:{kind:'scheduled'},b:{kind:'now'},c:{kind:'custom',day:'2026-11-18',hour:'09:25'}},today,confirmedAt:clock});
 assert.deepEqual(result.map(r=>r.actualAt),[new Date('2026-11-19T08:00:00').toISOString(),clock,new Date('2026-11-18T09:25:00').toISOString()]);
 assert.throws(()=>build({scope,live:[prior,b,{...older,eligible:false}],selection:selected,choices:{a:{kind:'scheduled'},b:{kind:'now'},c:{kind:'scheduled'}},today,confirmedAt:clock}));
});
console.log('GUARDIAN XVII DP01-R3 temporal proposal: '+count+' cases; no writer.');
