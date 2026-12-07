'use strict';
// Only a disposable local PG lab with synthetic records and active synthetic enrollment.
// No external host, no production auth, no service role RPC bypass.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),cache=new Map();
function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports;}
const {projectResidualMetadataRow}=load('lib/dose-premium/cutover-metadata-batch.ts');
const {parseMacro02MetadataIntent}=load('lib/dose-premium/cutover-metadata-intent.ts');
const {assertMacro02MetadataAck}=load('lib/dose-premium/cutover-metadata-transport-r5.ts');
const {normalizeMedicationClinicalContextM1}=load('lib/clinical/episode-m1.ts');
const {captureStockCount,cycleAfterConfirmedCount,explicitStockUnit}=load('lib/dose-premium/stock-cycle.ts');
const {observedStockContext}=load('lib/dose-premium/stock-context.ts');
const {parseStockAtomicIntent,assertAtomicAck}=load('lib/dose-premium/atomic-envelope.ts');
const {preferredHomeDoseDraft,captureHomeDoseReview,homeStockReviewIssue,prepareHomeDoseConfirmation}=load('lib/dose-premium/home-review.ts');
const uid='00000000-0000-4000-8000-000000000001',pid='00000000-0000-4000-8000-000000000002',epoch='00000000-0000-4000-8000-000000000003',mid='00000000-0000-4000-8000-000000000204';
const socket=process.env.VAULT_RESIDUAL_PG_SOCKET,port=process.env.VAULT_RESIDUAL_PG_PORT||'54329';
if(!socket||!socket.startsWith('/tmp/')||!/^\d+$/.test(port))throw Error('Disposable unix socket required');
const sqlj=x=>'$wire$'+JSON.stringify(x)+'$wire$::jsonb';
function pg(sql,auth=true){const prefix=auth?"SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','"+uid+"',false) \\g /dev/null\n":'';const result=cp.execFileSync('psql',['-X','-qAt','-h',socket,'-p',port,'-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1'],{input:prefix+sql,encoding:'utf8'}).trim();return result;}
assert.equal(JSON.parse(pg('select public.vault_macro02_read_enrollment_r5();')).epoch,epoch);
const read=()=>JSON.parse(pg("select to_jsonb(m) from public.medicamentos m where id='"+mid+"';"));
const before=read();assert.equal(before.nome,'Synthetic');assert.equal(before.estoque_quantidade,10);assert.equal(before.estoque_ciclo_id,null);
const scope={user_id:uid,person_id:pid,medicationId:mid},presentation=['capsula','1mg','capsula',''];
const unit={unidade_dose:'tablet',unidade_dose_rotulo:null,fonte_unidade:'declared'};
const habit={presentation,unit};const ctx=normalizeMedicationClinicalContextM1(before.contexto_clinico_m1);
const after={...before,contexto_clinico_m1:{...ctx,dose_habitual_r02:habit},updated_at:'2026-11-26T12:02:00Z'};
const intent=parseMacro02MetadataIntent({format:'macro02-metadata-r3',account_id:uid,epoch,operation_id:'00000000-0000-4000-8000-000000009810',changes:[{table:'medicamentos',kind:'medication-metadata',before:projectResidualMetadataRow('medicamentos',before),after:projectResidualMetadataRow('medicamentos',after)}]});
const metaSql='select public.vault_macro02_commit_metadata_r5('+sqlj(intent)+');';
const ack=JSON.parse(pg(metaSql));assertMacro02MetadataAck(intent,ack);assert.deepEqual(JSON.parse(pg(metaSql)),ack);
const remote=read();assert.deepEqual(remote.contexto_clinico_m1.dose_habitual_r02,habit);assert.equal(remote.estoque_quantidade,10);assert.equal(remote.estoque_ciclo_id,null);
const review={...captureHomeDoseReview({user_id:uid,person_id:pid,medicamento_id:mid,data:'2026-11-26',horario:'08:00'},[],1),stockRow:remote,presentation,habitual:remote.contexto_clinico_m1.dose_habitual_r02};
const draft=preferredHomeDoseDraft(review);assert.equal(draft.code,'tablet');assert.equal(draft.quantity,'1');
assert.match(homeStockReviewIssue(review,prepareHomeDoseConfirmation(review,draft,false,false)),/contagem confirmada/);
const count=10,afterCount={...remote,estoque_ciclo_id:cycleAfterConfirmedCount(remote,count,()=> '00000000-0000-4000-8000-000000009811'),estoque_quantidade:count,estoque_data_referencia:'2026-11-26',updated_at:'2026-11-26T12:03:00Z',macro02_stock_managed:true};
const stock=parseStockAtomicIntent({version:2,mode:'count',operationId:'00000000-0000-4000-8000-000000009812',previous:null,after:null,stockBefore:observedStockContext(remote,scope),stockAfter:observedStockContext(afterCount,scope),stockRevisionBefore:remote.updated_at,stockRevisionAfter:afterCount.updated_at,stockReferenceAfter:afterCount.estoque_data_referencia,beforeCount:captureStockCount(remote),afterCount:captureStockCount(afterCount),acquisition:null,countedCurrentStock:count,initialStockQuantity:null,sequence:1,predecessor:null});
const stockSql="select public.vault_macro02_commit_atomic_r5('"+epoch+"'::uuid,"+sqlj(stock)+');';
const stockAck=JSON.parse(pg(stockSql));assertAtomicAck(stock,stockAck);assert.deepEqual(JSON.parse(pg(stockSql)),stockAck);
const final=read();assert.equal(final.estoque_ciclo_id,afterCount.estoque_ciclo_id);assert.equal(final.estoque_quantidade,10);assert.deepEqual(final.contexto_clinico_m1.dose_habitual_r02,habit);
assert.equal(homeStockReviewIssue({...review,stockRow:final},prepareHomeDoseConfirmation(review,draft,false,false)),null);
assert.equal(explicitStockUnit('comp.'),'tablet');assert.equal(explicitStockUnit('CÁPSULAS'),'capsule');assert.equal(explicitStockUnit('mg'),'mg');
console.log('R02_REAL_RPC_LAB_PASS: canonical metadata ACK, independent authenticated read, idempotent replay, legacy missing cycle refusal, explicit count ACK, persistent cycle and preference, no balance change.');
