'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),crypto=require('node:crypto');
const {instrument}=require('./instrument.cjs');
const root=path.resolve(__dirname,'../..'),out=process.env.P0_OUT||path.join(root,'p0-output');
fs.mkdirSync(out,{recursive:true});
function loader(transformed){const cache=new Map();return function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);let src=fs.readFileSync(file,'utf8');if(transformed)src=instrument(file,src);assert.equal(ts.createSourceFile(file,src,ts.ScriptTarget.Latest,true).parseDiagnostics.length,0);new Function('module','exports','require',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports;};}
const load=loader(false),observed=loader(true),H=load('lib/dose-premium/cutover-legacy-reconcile.ts'),V=load('lib/medication-catalog/legacy-recovery.ts'),R=load('lib/dose-premium/cutover-recovery.ts'),C=load('lib/dose-premium/cutover-storage-codec.ts'),P=observed('scripts/macro02-r8-p0/probe.ts'),I=observed('lib/dose-premium/cutover-legacy-reconcile.ts');
const {fixture,id,uid}=require('../test-vault-macro02-real-evidence.cjs');
function distribution(exact){const f=fixture();for(let i=0;i<14;i++){if(!exact.includes(i)){f.local.rows.medicamentos[i].catalog_snapshot.reference.presentations=[];if(i>=4)f.remote.medicamentos[i].catalog_snapshot.reference.presentations=[];}}return f;}
function summary(p){const {blockers,counts,dependencies,historical}=p.preview;return{admitted:p.admitted,items:p.items,expectedRemote:p.expectedRemote,blockers,counts,dependencies,historical};}
const receipts=[];let n=0;
function check(name,f,validate){
 const before=C.exportMacro02ExactRecoveryImage(f.local),remote=R.cutoverCanonical(f.remote);
 const a=H.planLegacyEvidenceReconciliation(f.local,f.remote,[],V.validLegacyCatalogEnvelope),b=I.planLegacyEvidenceReconciliation(f.local,f.remote,[],V.validLegacyCatalogEnvelope);
 assert.deepEqual(summary(a),summary(b),'instrumentation changes actual decision');
 const r=P.auditR8Plan(f.local,f.remote,[]);assert.equal(r.strict.admitted,a.admitted);assert.equal(r.strict.finalItems,a.items.length);
 assert.equal(C.exportMacro02ExactRecoveryImage(f.local),before);assert.equal(R.cutoverCanonical(f.remote),remote);
 assert.equal(r.allowsActivation,false);assert.equal(r.allowsAck,false);assert.equal(r.allowsReplay,false);assert.equal(r.allowsWrite,false);
 validate(r,a);receipts.push({name,strict:r.strict,alternative:r.preservationOnlyCounterfactual});console.log('P0_PASS '+name);n++;
}
const exactCount=f=>f.local.rows.medicamentos.filter(m=>V.validLegacyCatalogEnvelope(m,m.catalog_snapshot)).length;
let f=distribution([0,4,5,6]);assert.equal(exactCount(f),4);
check('observed distribution: 3 exact already remote, 1 exact missing',f,(r,a)=>{
 assert.equal(a.admitted,false);assert.equal(a.items.length,0);assert.equal(r.strict.trace.CATALOG_MATERIAL,4);assert.equal(r.strict.trace.CATALOG_VALIDATOR_REJECTED,3);assert.equal(r.strict.trace.PROPOSED_CATALOG,1);assert.equal(r.strict.trace.PROPOSED_DOCUMENT,2);assert.equal(r.strict.trace.PROPOSED_DOSE,1);assert.equal(r.strict.preview.counts.divergent,3);assert.deepEqual(r.strict.preview.blockers,['DIVERGENT_ROWS']);assert.equal(r.preservationOnlyCounterfactual.admitted,true);assert.equal(r.preservationOnlyCounterfactual.finalItems,7);
});
f=distribution([0,1,2,3]);assert.equal(exactCount(f),4);
check('identical aggregate total, different intersection: all four missing exact',f,(r,a)=>{assert.equal(a.admitted,true);assert.equal(a.items.length,7);assert.equal(r.strict.trace.PROPOSED_CATALOG,4);});
const negatives=[
 ['actual incompatible concentration',f=>{f.local.rows.medicamentos[1].catalog_snapshot.reference.presentations=[{label:'2 mg comprimido',pharmaceuticalForm:'comprimido'}];}],
 ['changed local clinical fact',f=>{f.local.rows.medicamentos[0].estoque_quantidade=11;}],
 ['remote same-row catalog conflict',f=>{f.remote.medicamentos[1].catalog_snapshot={...f.local.rows.medicamentos[1].catalog_snapshot,quality:9};delete f.remote.medicamentos[1].catalog_snapshot.reference.optional;}],
 ['active renewal dependency',f=>{f.local.rows.retiradas[0].renovacao_origem_id=f.remote.rows;f.local.rows.retiradas[0].renovacao_origem_id=f.remote.renovacoes[7].id;f.remote.retiradas[0].renovacao_origem_id=f.remote.renovacoes[7].id;}],
 ['duplicate dose slot',f=>{const d={...f.remote.doseLogs[0],id:id(989998)};f.remote.doseLogs.push(d);f.local.rows.doseLogs.push({...d,synced:true});}],
 ['pending external queue',f=>{f.local.external_dependency_queue_count=1;}],
 ['changed version',f=>{f.local.rows.medicamentos[0].updated_at='2026-11-26T12:00:00.124Z';}]
];
for(const [name,mutate] of negatives){const x=distribution([0,4,5,6]);mutate(x);check(name,x,(r)=>{assert.equal(r.preservationOnlyCounterfactual.admitted,false);assert.equal(r.preservationOnlyCounterfactual.finalItems,0);});}
async function main(){
 const {prepareMacro02Automatically:prepare}=load('lib/dose-premium/auto-preparation.ts');const sha=s=>crypto.createHash('sha256').update(s).digest('hex'),bytes='fixture-only',operation=id(989997);let calls=[],copy={account_id:uid,operation_id:operation,sha256:sha(bytes),epoch:null,completed:false,bytes};const host={guard(){},enrollment:async()=>({account_id:uid,state:'legacy',epoch:null}),synchronize:async()=>{calls.push('sync');return true;},capture:async()=>({bytes,sha256:sha(bytes)}),inspect(){},reconcile:async()=>{calls.push('reconcile');},preflight:async()=>{calls.push('preflight');},digest:async s=>sha(s),uuid:()=>operation,store:{read:async()=>copy,add:async v=>{copy=v;}},recover:async()=>{throw Error('not allowed');}};
 await prepare(host,uid);assert.deepEqual(calls,['preflight']);calls=[];copy=null;await prepare(host,uid);assert.deepEqual(calls,['sync','reconcile','preflight']);console.log('P0_PASS existing_vs_fresh_preparation_branch');n++;
 fs.writeFileSync(path.join(out,'targeted-receipt.json'),JSON.stringify({format:'R8_P0_LAB_ONLY',base:'fb76c415259d2f7f559e6ec0d8f01617fba829a0',passed:n,physicalData:false,productionWrites:0,publication:false,receipts},null,2));
 const esbuild=require(process.env.P0_ESBUILD||'esbuild');
 const bundle=await esbuild.build({stdin:{contents:"import {runP0Probe} from '@/lib/diagnostics/macro02-evidence/collect';globalThis.__VAULT_R8_P0_TRACE__=async consent=>{delete globalThis.__VAULT_R8_P0_TRACE__;return await runP0Probe(consent);};",resolveDir:root,loader:'ts'},bundle:true,write:false,platform:'browser',format:'iife',target:'chrome130',minify:true,define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_SUPABASE_URL':'"https://gqxqbfkcgfhsqtwjlhvz.supabase.co"','process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY':'"__VAULT_P0_PUBLIC_KEY__"'},plugins:[{name:'pin-observer-only',setup(b){b.onLoad({filter:/\/(cutover-legacy-reconcile|cutover-historical-evidence|collect)\.ts$/},args=>({contents:instrument(args.path,fs.readFileSync(args.path,'utf8')),loader:'ts'}));}}]});
 const script=bundle.outputFiles[0].text;assert(script.includes('__VAULT_P0_PUBLIC_KEY__'));assert(!script.includes('vault_macro02_reconcile_legacy_r8'),'writer must never be in probe');assert(script.includes('vault_macro02_read_legacy_evidence_r8'));assert(script.includes('SOMENTE_LEITURA_R8_P0'));fs.writeFileSync(path.join(out,'P0-PROBE-REVIEW-KEYLESS.js'),script);console.log('P0_TARGETED_LAB_PASS '+n+' ; keyless read-only probe built; no writer; not run on physical device');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
