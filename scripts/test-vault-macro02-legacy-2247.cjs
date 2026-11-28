'use strict';
// All rows below are invented, deliberately model physical CATEGORY counts,
// never a copy of actual IndexedDB or clinical data. Baseline source is the
// exact build 2247 commit; no gate is inferred from a green count.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),baseline='cb37d9926d982914c48f96a674e34bfe978c17b5';
function loader(ref){const cache=new Map();return function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const src=ref?cp.execFileSync('git',['show',ref+':'+path.relative(root,file)],{cwd:root,encoding:'utf8'}):fs.readFileSync(file,'utf8');assert.equal(ts.createSourceFile(file,src,ts.ScriptTarget.Latest,true).parseDiagnostics.length,0);new Function('module','exports','require',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports;};}
const load=loader(),old=loader(baseline);
const codec=load('lib/dose-premium/cutover-storage-codec.ts'),prior=old('lib/dose-premium/cutover-storage-codec.ts');
const {CUTOVER_TABLES,assertMacro02LocalPreparation:ready}=load('lib/dose-premium/cutover-recovery.ts');
const {previewMacro02UnfencedComparison:preview}=load('lib/dose-premium/cutover-projection-lab.ts');
const oldPreview=old('lib/dose-premium/cutover-projection-lab.ts').previewMacro02UnfencedComparison;
const {auditLegacyCutoverEvidence}=load('lib/dose-premium/cutover-legacy-diagnostic.ts');
const {Macro02PreflightError}=load('lib/dose-premium/cutover-preflight-diagnostic.ts');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,uid=id(1),pid=id(2),time='2026-11-26T12:00:00Z';
const empty=()=>Object.fromEntries(CUTOVER_TABLES.map(t=>[t,[]]));
const full=(t,r)=>({...Object.fromEntries(codec.MACRO02_R3_REMOTE_COLUMNS[t].split(',').map(k=>[k,null])),...r});
const base=(n,extra={})=>({id:id(n),user_id:uid,...extra});
const row=(t,n,extra={})=>full(t,base(n,extra));
const med=(n,extra={})=>row('medicamentos',n,{person_id:pid,nome:'Synthetic medication',dosagem:'1 mg',lembrete_receita_modo:'automatico',macro02_stock_managed:false,estoque_quantidade:9,estoque_horarios:[],historico_dosagens:[],tratamento_ids:[],...extra});
const snapshot=n=>({schema:1,lookup_key:'synthetic-'+n,catalog_signature:'synthetic',resolved_at:time,quality:1,match_kind:'exact',reference:{canonicalName:'Synthetic',activeIngredients:[]}});
function fixture(){
 const remote=empty();
 remote.persons=[row('persons',2,{name:'Synthetic',is_default:false})];
 remote.documents=[0,1].map(i=>row('documents',500+i,{person_id:pid,title:'Synthetic document',is_favorite:false}));
 remote.medicamentos=Array.from({length:14},(_,i)=>med(100+i));
 remote.renovacoes=Array.from({length:42},(_,i)=>row('renovacoes',200+i,{person_id:pid,medicamento_id:i<7?id(900+i):id(100+i%14),data:'2026-11-26',a3_location_changes:[],exige_nova_receita:i<15?false:null,document_id:i<2?id(500+i):null}));
 remote.retiradas=Array.from({length:8},(_,i)=>row('retiradas',300+i,{person_id:pid,medicamento_id:id(100+i),data:'2026-11-26',horario:i<4?'08:00:00':'08:00',tipo:'sus',status:'pendente',exige_nova_receita:false,created_at:time,updated_at:time,reagendamentos:[],a3_location_changes:[]}));
 remote.medicos=Array.from({length:7},(_,i)=>row('medicos',400+i,{nome:'Synthetic physician',a1_identity_revision:0}));
 remote.farmacias=Array.from({length:6},(_,i)=>row('farmacias',420+i,{nome:'Synthetic pharmacy',is_sus:false}));
 remote.tratamentos=Array.from({length:3},(_,i)=>row('tratamentos',440+i,{person_id:pid,nome:'Synthetic treatment',status:'ativo',visual_icon_revision:0}));
 remote.doseLogs=[row('doseLogs',600,{person_id:pid,medicamento_id:id(100),data:'2026-11-26',horario:'08:00',quantidade:1,created_at:time,updated_at:time})];
 const local={account_id:uid,rows:Object.fromEntries(CUTOVER_TABLES.map(t=>[t,structuredClone(remote[t]).map(r=>({...r,synced:true}))])),queue:[],omitted_unowned_count:0,unscoped_rows_count:0,external_dependency_queue_count:0};
 const p=local.rows.persons[0];p.isDefault=p.is_default;delete p.is_default;
 for(let i=0;i<10;i++)local.rows.medicamentos[i].catalog_snapshot=snapshot(i);
 for(let i=0;i<11;i++)local.rows.medicamentos[i].laboratorio_etiqueta='Synthetic local label';
 local.rows.medicamentos[11].data_receita='';local.rows.medicamentos[11].proxima_renovacao='';
 delete local.rows.medicamentos[12].estoque_horarios;delete local.rows.medicamentos[12].historico_dosagens;
 delete local.rows.medicamentos[13].lembrete_receita_modo;local.rows.medicamentos[13].tratamento_ids=null;
 for(const [i,r] of local.rows.renovacoes.entries()){delete r.a3_location_changes;if(i<15)r.exige_nova_receita=null;if(i<2)r.document_id=id(800+i);}
 for(const [i,r] of local.rows.retiradas.entries()){delete r.a3_location_changes;if(i<4)r.horario='08:00';}
 for(const r of local.rows.medicos)delete r.a1_identity_revision;
 for(const r of local.rows.farmacias)delete r.is_sus;
 for(const r of local.rows.tratamentos)r.observacoes='';
 local.rows.doseLogs[0].synced=false;
 return {local,remote};
}
const fields=Object.fromEntries(CUTOVER_TABLES.map(t=>[t,[...codec.MACRO02_R3_REMOTE_COLUMNS[t].split(','),'synced','isDefault','visual_icon_expanded','laboratorio_etiqueta','cid_id']]));
function check(f,c=codec,p=preview,df=fields){return p(c.normalizeMacro02RemoteForComparison({rows:f.remote}).rows,c.normalizeMacro02LocalForComparison(f.local),df);}
let failed=0,passed=0;
async function test(name,fn){try{await fn();passed++;console.log('PASS '+name);}catch(e){failed++;console.log('FAIL '+name+' '+e.stack);}}
const count=(p,t,field,category='FIELD_DIVERGENCE')=>p.differences.find(d=>d.table===t&&d.field===field&&d.category===category)?.count??0;
(async()=>{
await test('exact 2247 baseline reproduces all 81 divergent rows and all reported field counts',()=>{
 const f=fixture(),oldFields=Object.fromEntries(CUTOVER_TABLES.map(t=>[t,fields[t].filter(k=>!['laboratorio_etiqueta','cid_id'].includes(k))]));
 const p=check(f,prior,oldPreview,oldFields);
 assert.equal(p.counts.divergent,81);
 for(const [t,n] of Object.entries({doseLogs:1,medicamentos:14,renovacoes:42,retiradas:8,medicos:7,farmacias:6,tratamentos:3}))assert.equal(count(p,t,undefined,'DIVERGENT_ROWS'),n,t);
 const expected={doseLogs:{synced:1},medicamentos:{UNMAPPED:11,catalog_snapshot:10,data_receita:1,estoque_horarios:1,proxima_renovacao:1,historico_dosagens:1,lembrete_receita_modo:1,tratamento_ids:1},renovacoes:{exige_nova_receita:15,a3_location_changes:42,document_id:2},retiradas:{a3_location_changes:8,horario:4},medicos:{a1_identity_revision:7},farmacias:{is_sus:6},tratamentos:{observacoes:3}};
 for(const [t,cols] of Object.entries(expected))for(const [k,n] of Object.entries(cols))assert.equal(count(p,t,k),n,t+'.'+k);
 assert.equal(p.counts.unsyncedRows,1);assert.equal(p.counts.missingDependencies,2);for(const side of ['local','remote'])assert.equal(p.dependencies[side].find(d=>d.category==='DETACHED_RENEWAL').count,7);
 console.log('BASELINE_2247_REPRODUCED_81');
});
await test('only proven wire equivalences converge; real catalog/document/unsynced blockers remain',()=>{
 const f=fixture(),before=prior.exportMacro02ExactRecoveryImage(f.local),p=check(f);
 assert.equal(codec.exportMacro02ExactRecoveryImage(f.local),before,'typed bytes unchanged');
 assert.equal(p.counts.divergent,13);assert.equal(p.counts.unsyncedRows,1);assert.equal(p.counts.missingDependencies,2);
 assert.equal(count(p,'medicamentos','catalog_snapshot'),10);assert.equal(count(p,'renovacoes','document_id'),2);
 assert.equal(count(p,'doseLogs','synced'),1);assert.equal(p.allowsActivation,false);assert(!p.blockers.includes('REMOTE_ONLY'));
 assert.throws(()=>ready(codec.normalizeMacro02LocalForComparison(f.local)),/MISSING_DEPENDENCY/);
 console.log('SAFE_REPRESENTATIONS_68_MATERIAL_BLOCKERS_13');
});
await test('diagnostic distinguishes side, shape, absent catalog and stranded dose without ACK or raw data',()=>{
 const f=fixture(),l=codec.normalizeMacro02LocalForComparison(f.local),r=codec.normalizeMacro02RemoteForComparison({rows:f.remote}).rows;
 const items=auditLegacyCutoverEvidence(f.local,f.remote,l,r),get=(cat)=>items.filter(x=>x.category===cat).reduce((n,x)=>n+x.count,0);
 assert.equal(get('CATALOG_REMOTE_ABSENT'),10);assert.equal(get('LOCAL_DOCUMENT_TARGET_NOT_IN_SNAPSHOT'),2);assert.equal(get('REMOTE_DOCUMENT_TARGET_PRESENT'),2);assert.equal(get('DOSE_REMOTE_FACT_PRESENT_NOT_ACK'),1);assert.equal(get('LOCAL_METADATA_RETAINED'),11);
 const safe=new Macro02PreflightError(items).report;assert(!safe.includes('Synthetic'));assert(!safe.includes(uid));assert(safe.includes('OBJECT_TO_NULL'));assert(safe.includes('laboratorio_etiqueta'));
 const x=fixture();x.local.rows.medicamentos[0].privateUnknown='DO_NOT_EXPORT';const report=new Macro02PreflightError(auditLegacyCutoverEvidence(x.local,x.remote,codec.normalizeMacro02LocalForComparison(x.local),codec.normalizeMacro02RemoteForComparison({rows:x.remote}).rows)).report;
 assert(report.includes('UNKNOWN_LOCAL_FIELD'));assert(!report.includes('privateUnknown'));assert(!report.includes('DO_NOT_EXPORT'));assert(check(x).blockers.includes('DIVERGENT_ROWS'));
});
function representationOnly(){const f=fixture();for(let i=0;i<10;i++)f.remote.medicamentos[i].catalog_snapshot=structuredClone(f.local.rows.medicamentos[i].catalog_snapshot);for(let i=0;i<2;i++)f.local.rows.renovacoes[i].document_id=f.remote.renovacoes[i].document_id;f.local.rows.doseLogs[0].synced=true;return f;}
// These explicit fixture edits model independently resolved material facts,
// NOT an automatic repair algorithm and NOT a claim about the physical device.
await test('representation-only Legacy passes exact preparation; historical fields survive typed backup',()=>{
 const f=representationOnly(),p=check(f);assert.deepEqual(p.blockers,[]);ready(codec.normalizeMacro02LocalForComparison(f.local));
 const bytes=codec.exportMacro02ExactRecoveryImage(f.local),decoded=codec.readMacro02ExactRecoveryImage(JSON.parse(bytes),uid);
 assert.equal(codec.exportMacro02ExactRecoveryImage(decoded),bytes);assert.equal(decoded.rows.medicamentos[0].laboratorio_etiqueta,'Synthetic local label');
 assert(!Object.hasOwn(decoded.rows.renovacoes[0],'a3_location_changes'));assert.equal(decoded.rows.renovacoes[0].exige_nova_receita,null);
});
await test('negative controls: actual clinical changes, nonzero seconds, flags, unmapped, missing docs, pending intent remain blocked',()=>{
 for(const edit of [f=>f.local.rows.medicamentos[0].catalog_snapshot.reference.canonicalName='Different',f=>f.local.rows.medicamentos[0].data_receita='2026-10-01',f=>f.local.rows.medicamentos[0].estoque_horarios=['12:00'],f=>f.local.rows.medicamentos[0].historico_dosagens=[{dosagem_antiga:'2 mg'}],f=>f.local.rows.medicamentos[0].lembrete_receita_modo='manual',f=>f.local.rows.medicamentos[0].cid_id=id(99),f=>f.local.rows.medicamentos[0].privateField='x',f=>f.local.rows.renovacoes[0].exige_nova_receita=true,f=>f.local.rows.renovacoes[0].a3_location_changes=[{reason:'synthetic'}],f=>f.local.rows.retiradas[0].horario='08:00:01',f=>f.local.rows.medicos[0].a1_identity_revision=1,f=>f.local.rows.farmacias[0].is_sus=true,f=>f.local.rows.tratamentos[0].observacoes='not empty',f=>f.local.rows.renovacoes[0].document_id=id(999),f=>f.local.rows.doseLogs[0].synced=false]){const f=representationOnly();edit(f);assert(check(f).blockers.length>0);}
 const f=representationOnly();f.local.queue.push({id:id(990),chave:'doseLogs:'+id(600),table:'doseLogs',operation:'update',payload:{id:id(600),user_id:uid,person_id:pid}});assert(check(f).blockers.includes('PENDING_QUEUE'));
});
await test('local-only labels survive same-scope ordinary pull; foreign row cannot inherit them',()=>{
 const {preserveMedicationTreatmentLinks:merge}=load('lib/sync/medication-pull-links.ts'),f=representationOnly(),l=f.local.rows.medicamentos[0],r=f.remote.medicamentos[0];
 assert.equal(merge(r,l).laboratorio_etiqueta,l.laboratorio_etiqueta);assert(!Object.hasOwn(merge({...r,id:id(999)},l),'laboratorio_etiqueta'));assert(!Object.hasOwn(merge({...r,person_id:id(999)},l),'laboratorio_etiqueta'));
});
await test('writer ACK finalizer rollback, exact queued postimage, no concurrent deletion or synthetic acknowledgement',async()=>{
 const {finalizeLegacyDoseAck:finish}=load('lib/sync/legacy-dose-ack.ts');const dose={id:id(600),user_id:uid,person_id:pid,medicamento_id:id(100),data:'2026-11-26',horario:'08:00',quantidade:1,created_at:time,updated_at:time,synced:false};const payload={...dose};delete payload.synced;
 const item={id:id(990),chave:'doseLogs:'+dose.id,table:'doseLogs',operation:'update',payload,updated_at:time};const expected={...payload,tomado_em:null,ignorado_em:null,motivo:null};
 function host(){let d=structuredClone(dose),q=structuredClone(item);const h={transaction:async fn=>{const before=structuredClone([d,q]);try{return await fn()}catch(e){[d,q]=before;throw e}},readQueue:async()=>q,readDose:async()=>d,hasOtherQueue:async()=>false,markSynced:async()=>{d.synced=true;return 1},deleteQueue:async()=>{q=undefined}};return {h,get d(){return d},get q(){return q}};}
 let x=host();assert(await finish(x.h,item,expected,[expected]));assert(x.d.synced);assert.equal(x.q,undefined);
 x=host();x.h.deleteQueue=async()=>{throw Error('interrupted')};await assert.rejects(finish(x.h,item,expected,[expected]),/interrupted/);assert(!x.d.synced);assert(x.q);
 x=host();x.d.quantidade=2;assert.equal(await finish(x.h,item,expected,[expected]),false);assert(x.q);assert(!x.d.synced);
 x=host();await assert.rejects(finish(x.h,item,expected,[{...expected,quantidade:2}]));assert(x.q);assert(!x.d.synced);
 x=host();x.h.readQueue=async()=>undefined;assert.equal(await finish(x.h,item,expected,[expected]),false);assert(!x.d.synced);
});
console.log('LEGACY_2247_FULL_COLLECTION passed='+passed+' failed='+failed);if(failed)process.exitCode=1;
})();
