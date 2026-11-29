'use strict';
// Physical CATEGORY counts only. All values, IDs and dates are synthetic.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache=new Map();
function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const src=fs.readFileSync(file,'utf8');assert.equal(ts.createSourceFile(file,src,ts.ScriptTarget.Latest,true).parseDiagnostics.length,0);new Function('module','exports','require',ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports;}
const C=load('lib/dose-premium/cutover-storage-codec.ts');
const R=load('lib/dose-premium/cutover-recovery.ts');
const P=load('lib/dose-premium/cutover-projection-lab.ts');
const H=load('lib/dose-premium/cutover-legacy-reconcile.ts');
const S=load('lib/medication-catalog/legacy-recovery.ts');
const stock=load('lib/dose-premium/stock-evidence.ts');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),uid=id(77777),pid=id(77778),epoch=id(77779),at='2026-11-26T12:00:00.123Z';
const empty=()=>Object.fromEntries(R.CUTOVER_TABLES.map(t=>[t,[]]));
const row=(t,n,extra={})=>({...Object.fromEntries(C.MACRO02_R3_REMOTE_COLUMNS[t].split(',').map(k=>[k,null])),id:id(n),user_id:uid,created_at:at,updated_at:at,...extra});
const medName=n=>'Synthetic Catalog '+n;
function snapshot(n){return {schema:1,lookup_key:medName(n).toLowerCase(),catalog_signature:'synthetic-r8',resolved_at:at,quality:1,match_kind:'exact',reference:{id:'synthetic-'+n,canonicalName:medName(n),sources:[{id:'synthetic',label:'Synthetic source fixture',authority:'anvisa'}],presentations:[{label:'1 mg comprimido',pharmaceuticalForm:'comprimido'}],regulatoryIdentity:{referenceType:'product',productId:'synthetic-'+n}}};}
function fixture(){
 const remote=empty();remote.persons=[row('persons',77778,{name:'Synthetic',is_default:false})];
 remote.documents=Array.from({length:14},(_,i)=>row('documents',880500+i,{person_id:pid,title:'Synthetic document',is_favorite:false}));
 remote.medicamentos=Array.from({length:14},(_,i)=>row('medicamentos',880100+i,{person_id:pid,nome:medName(i),dosagem:'1 mg',formato:'comprimido',forma_farmaceutica:'comprimido',lembrete_receita_modo:'automatico',macro02_stock_managed:false,estoque_quantidade:10,estoque_horarios:[],historico_dosagens:[],tratamento_ids:null,catalog_snapshot:i<4?null:snapshot(i)}));
 remote.renovacoes=Array.from({length:42},(_,i)=>row('renovacoes',880200+i,{person_id:pid,medicamento_id:i<7?id(889000+i):id(880100+i%14),data:'2024-01-01',a3_location_changes:[],exige_nova_receita:false,document_id:i>=9&&i<23?id(880500+i-9):null}));
 remote.retiradas=Array.from({length:8},(_,i)=>row('retiradas',880300+i,{person_id:pid,medicamento_id:id(880100+i),data:'2026-11-26',horario:'08:00:00',tipo:'sus',status:'agendada',exige_nova_receita:false,reagendamentos:[],a3_location_changes:[]}));
 remote.medicos=Array.from({length:7},(_,i)=>row('medicos',880400+i,{nome:'Synthetic doctor',a1_identity_revision:0}));
 remote.farmacias=Array.from({length:6},(_,i)=>row('farmacias',880420+i,{nome:'Synthetic pharmacy',is_sus:false}));
 remote.tratamentos=Array.from({length:3},(_,i)=>row('tratamentos',880440+i,{person_id:pid,nome:'Synthetic treatment',status:'ativo',visual_icon_revision:0,visual_icon_expanded:null}));
 remote.medicamento_tratamentos=Array.from({length:9},(_,i)=>({id:id(880700+i),medicamento_id:id(880100+i),tratamento_id:id(880440+i%3)}));
 remote.doseLogs=Array.from({length:846},(_,i)=>{const day=new Date(Date.UTC(2026,0,1+Math.floor(i/14))).toISOString().slice(0,10);return row('doseLogs',881000+i,{person_id:pid,medicamento_id:id(880100+i%14),data:day,horario:'08:00',quantidade:1,tomado_em:day+'T08:00:00Z',dose_kind:'scheduled'});});
 const local={account_id:uid,rows:Object.fromEntries(R.CUTOVER_TABLES.map(t=>[t,t==='medicamento_tratamentos'?[]:structuredClone(remote[t]).map(r=>({...r,synced:true}))])),queue:[],omitted_unowned_count:0,unscoped_rows_count:0,external_dependency_queue_count:0};
 local.rows.persons[0].isDefault=false;delete local.rows.persons[0].is_default;
 for(let i=0;i<14;i++){const m=local.rows.medicamentos[i];m.catalog_snapshot=snapshot(i);m.catalog_snapshot.reference.optional=undefined;m.tratamento_ids=i<9?[id(880440+i%3)]:i===13?null:[];if(i<11)m.laboratorio_etiqueta=i===0?null:'Synthetic label';}
 for(const r of local.rows.renovacoes){delete r.a3_location_changes;r.exige_nova_receita=null;}
 local.rows.renovacoes[7].document_id=id(889100);local.rows.renovacoes[8].document_id=id(889101);
 for(const r of local.rows.retiradas){delete r.a3_location_changes;r.horario='08:00';}
 for(const r of local.rows.medicos)delete r.a1_identity_revision;
 for(const r of local.rows.farmacias)delete r.is_sus;
 for(const r of local.rows.tratamentos)r.observacoes='';
 local.rows.doseLogs[0].synced=false;
 return {local,remote};
}
const compare=(local,remote,history=[])=>P.previewMacro02UnfencedComparison(C.normalizeMacro02RemoteForComparison({rows:remote}).rows,C.normalizeMacro02LocalForComparison(local),undefined,history);
const plan=f=>H.planLegacyEvidenceReconciliation(f.local,f.remote,[],S.validLegacyCatalogEnvelope);
function archive(items){return items.filter(i=>i.kind!=='catalog').map(i=>({user_id:uid,person_id:i.expected.person_id,medication_id:i.expected.medicamento_id,record_id:i.expected.id,kind:i.kind,reference_id:i.reference_id??null,classification:i.kind==='document'?'legacy_document_reference_unavailable':'legacy_fact_observed_no_ack_stock_unknown',remote_preimage:i.expected,recorded_at:at}));}
const proofs=items=>{const a=archive(items);return H.parseLegacyHistoryProofs(a,uid,a.map(x=>x.record_id));};
module.exports={fixture,snapshot,medName,id,uid,pid,epoch,at,equalVersionCatalogAdoption:S.equalVersionCatalogAdoption,preserveMedicationTreatmentLinks:load('lib/sync/medication-pull-links.ts').preserveMedicationTreatmentLinks};
if(require.main===module){
let failed=0,passed=0;
function test(name,fn){try{fn();passed++;console.log('PASS '+name);}catch(e){failed++;console.log('FAIL '+name+' '+e.stack);}}
test('exact physical categories 14 snapshots, 846 doses, 7 divergences, 2 dependencies, 1 unconfirmed',()=>{
 const f=fixture(),p=compare(f.local,f.remote);
 assert.equal(p.counts.divergent,7);assert.equal(p.counts.missingDependencies,2);assert.equal(p.counts.unsyncedRows,1);assert.equal(f.local.rows.doseLogs.length,846);
 for(const side of ['local','remote'])assert.equal(p.dependencies[side].find(x=>x.category==='DETACHED_RENEWAL').count,7);
 assert.equal(f.local.rows.medicamentos.filter(x=>Object.hasOwn(x,'laboratorio_etiqueta')).length,11);
});
test('atomic plan four catalog only, two archived references, one no-ACK observation; strict without readback',()=>{
 const f=fixture(),before=C.exportMacro02ExactRecoveryImage(f.local),remoteBefore=R.cutoverCanonical(f.remote),p=plan(f);
 assert(p.admitted);assert.deepEqual(p.items.map(x=>x.kind),['catalog','catalog','catalog','catalog','document','document','dose']);
 assert.equal(C.exportMacro02ExactRecoveryImage(f.local),before);assert.equal(R.cutoverCanonical(f.remote),remoteBefore);
 for(let i=0;i<14;i++){const a=f.remote.medicamentos[i],b=p.expectedRemote.medicamentos[i];assert.deepEqual({...a,catalog_snapshot:b.catalog_snapshot},b);}
 assert.deepEqual(p.expectedRemote.doseLogs,f.remote.doseLogs);assert.deepEqual(p.expectedRemote.renovacoes,f.remote.renovacoes);
 assert(compare(f.local,p.expectedRemote).blockers.length>0);
 const ready=compare(f.local,p.expectedRemote,proofs(p.items));assert.deepEqual(ready.blockers,[]);assert.deepEqual(ready.historical.map(x=>[x.category,x.count]),[['HISTORICAL_DOCUMENT_UNAVAILABLE',2],['HISTORICAL_DOSE_NO_ACK_STOCK_UNKNOWN',1]]);
 assert.equal(ready.allowsActivation,false);assert.equal(ready.allowsReplay,false);
 assert.equal(f.local.rows.doseLogs[0].synced,false);assert.equal(f.local.rows.doseLogs[0].estoque_movimento,null);assert.equal(f.local.rows.renovacoes[7].document_id,id(889100));
 assert.equal(C.exportMacro02ExactRecoveryImage(f.local),before);assert(Object.hasOwn(C.readMacro02ExactRecoveryImage(JSON.parse(before),uid).rows.medicamentos[0].catalog_snapshot.reference,'optional'));
 R.assertMacro02LocalPreparationCandidate(C.normalizeMacro02LocalForComparison(f.local));assert.throws(()=>R.assertMacro02LocalPreparation(C.normalizeMacro02LocalForComparison(f.local)));
});
test('exact add-only fenced restore of original historical renewal, never from remote null',()=>{
 const f=fixture(),p=plan(f),h=proofs(p.items),backup=f.local,live=structuredClone(backup);live.rows.renovacoes.splice(7,1);
 const raw=C.normalizeMacro02RemoteForComparison({format:'macro02-raw-pg-lab-v1',account_id:uid,epoch,fence_id:'m02-cutover-lab:'+uid+':'+epoch,complete:true,allows_activation:false,allows_replay:false,rows:p.expectedRemote});
 const q=P.planMacro02ProjectedRecoveryLab(raw,C.normalizeMacro02LocalForComparison(live),C.normalizeMacro02LocalForComparison(backup),epoch,h).plan;
 const exact=C.materializeExactMacro02Adds(live,backup,q.adds);assert.equal(exact.adds.length,1);assert.equal(exact.adds[0].row.document_id,id(889100));assert.equal(exact.expectedAfter,C.exactMacro02LocalIdentity(backup));
});
const negatives=[
 ['catalog version mismatch',f=>f.local.rows.medicamentos[0].updated_at='2026-11-26T12:00:00.124Z'],
 ['catalog presentation mismatch',f=>f.local.rows.medicamentos[0].catalog_snapshot.reference.presentations[0].label='2 mg comprimido'],
 ['catalog already nonnull different',f=>f.remote.medicamentos[0].catalog_snapshot={...snapshot(0),quality:9}],
 ['unknown local field',f=>f.local.rows.medicamentos[0].unknownClinical='retained'],
 ['same-version clinical field conflict',f=>f.local.rows.medicamentos[0].estoque_quantidade=11],
 ['relational treatment conflict',f=>f.local.rows.medicamentos[0].tratamento_ids=[]],
 ['active inbound withdrawal',f=>f.local.rows.retiradas[0].renovacao_origem_id=f.local.rows.renovacoes[7].id],
 ['document target actually present',f=>{const d=row('documents',889100,{person_id:pid,title:'Synthetic recovered document',is_favorite:false});f.remote.documents.push(d);f.local.rows.documents.push({...d,synced:true});}],
 ['document remote different live reference',f=>f.remote.renovacoes[7].document_id=f.remote.documents[0].id],
 ['dose fact different',f=>f.local.rows.doseLogs[0].quantidade=2],
 ['dose remote absent',f=>f.remote.doseLogs.shift()],
 ['dose not factual',f=>{f.local.rows.doseLogs[0].tomado_em=null;f.remote.doseLogs[0].tomado_em=null;}],
 ['dose stock proof mismatch',f=>f.local.rows.doseLogs[0].estoque_movimento={state:'unknown'}],
 ['dose duplicate slot',f=>{const d={...f.remote.doseLogs[0],id:id(889999)};f.remote.doseLogs.push(d);f.local.rows.doseLogs.push({...d,synced:true});}],
 ['original queue remains',f=>f.local.queue.push({id:id(889999),table:'doseLogs',operation:'update',chave:'doseLogs:'+f.local.rows.doseLogs[0].id,payload:{id:f.local.rows.doseLogs[0].id,user_id:uid,person_id:pid}})],
 ['external queue',f=>f.local.external_dependency_queue_count=1],
 ['unowned queue',f=>f.local.omitted_unowned_count=1],
 ['cross person',f=>f.local.rows.doseLogs[0].person_id=id(99999)]
];
for(const [name,mutate] of negatives)test('no partial batch: '+name,()=>{const f=fixture();mutate(f);const before=C.exactMacro02ValueIdentity(f);let p;try{p=plan(f);}catch(e){assert(e instanceof Error);return;}assert.equal(p.admitted,false);assert.equal(p.items.length,0);assert.equal(C.exactMacro02ValueIdentity(f),before);});
test('archive does not waive changed raw server marker, version or identity',()=>{
 const f=fixture(),p=plan(f),h=proofs(p.items);
 for(const mutate of [r=>r.doseLogs[0].synced=true,r=>r.doseLogs[0].updated_at='2026-11-26T12:00:00.124Z',r=>r.renovacoes[7].document_id=id(889111)]){const remote=structuredClone(p.expectedRemote);mutate(remote);assert(compare(f.local,remote,h).blockers.length>0);}
 const bad=archive(p.items);bad[0].user_id=id(99999);assert.throws(()=>H.parseLegacyHistoryProofs(bad,uid,bad.map(x=>x.record_id)));
});
test('same-version second device can fill empty envelope without replacing local raw attributes',()=>{
 const f=fixture(),p=plan(f),m={...f.local.rows.medicamentos[0],catalog_snapshot:null},before=C.exactMacro02ValueIdentity(m),peer=p.expectedRemote.medicamentos[0];
 assert.deepEqual(S.equalVersionCatalogAdoption(m,peer),peer.catalog_snapshot);assert.equal(C.exactMacro02ValueIdentity(m),before);
 for(const patch of [{synced:false},{estoque_quantidade:11},{person_id:id(99999)},{updated_at:'2026-11-26T12:00:00.124Z'},{catalog_snapshot:snapshot(1)}])assert.equal(S.equalVersionCatalogAdoption({...m,...patch},peer),null);
});
test('unknown old stock never becomes a debit, credit or fabricated receipt; future writer remains independent',()=>{
 const identity={user_id:uid,person_id:pid,medicationId:id(880100),doseId:id(881000)},ctx={user_id:uid,person_id:pid,medicationId:id(880100),unit:'tablet',basis:'synthetic-new-cycle',balance:10};
 const x={identity,stock:ctx,previous:null,wasTaken:true,willBeTaken:true,quantity:1,unit:{},adjustStock:true,asOf:at,factUnchanged:true};
 const unchanged=stock.planStockChange(x);assert.equal(unchanged.kind,'ready');assert.equal(unchanged.delta,0);assert.equal(unchanged.next.state,'unknown');
 assert.equal(stock.planStockChange({...x,willBeTaken:false,factUnchanged:false}).kind,'blocked');
 const history=stock.planStockChange({...x,willBeTaken:false,factUnchanged:false,historicalReview:true});assert.equal(history.delta,0);assert.equal(history.next.state,'unknown');
});
console.log('M02_R8_FULL_FAILURE_COLLECTION='+failed+' PASS='+passed);if(failed)process.exitCode=1;
// P0 mandatory extension; keep Stability historical inventory unchanged.
require('./macro02-p0-definitive-contracts.cjs');
}
