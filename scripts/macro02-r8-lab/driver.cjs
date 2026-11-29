'use strict';
// Disposable PG17 and Chromium only. No physical records, service key or remote endpoint.
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const http=require('node:http');
const path=require('node:path');
const {build}=require(path.join(process.env.LAB_TOOLS,'node_modules/esbuild'));
const {chromium}=require(path.join(process.env.LAB_TOOLS,'node_modules/playwright'));
const {fixture,id,uid,pid,epoch,at}=require('../test-vault-macro02-real-evidence.cjs');
const f=fixture();
for(let i=0;i<14;i++)if(![0,4,5,6].includes(i)){f.local.rows.medicamentos[i].catalog_snapshot.reference.presentations=[];if(i>=4)f.remote.medicamentos[i].catalog_snapshot.reference.presentations=[];}
const extraDose={...f.remote.doseLogs.at(-1),id:id(989996),data:'2026-11-29',tomado_em:'2026-11-29T08:00:00Z'};f.remote.doseLogs.push(extraDose);f.local.rows.doseLogs.push({...extraDose,synced:true});
const sqlTable=t=>t==='doseLogs'?'dose_logs':t;
const lit=s=>"'"+String(s).replaceAll("'","''")+"'";
const u=s=>{assert.match(s,/^[a-f0-9-]{36}$/);return lit(s)+'::uuid'};
const j=x=>lit(JSON.stringify(x))+'::jsonb';
const pg=(sql,owner=null)=>execFileSync('docker',['exec','-i',process.env.LAB_PG_CID,'psql','-X','-h','/tmp','-v','ON_ERROR_STOP=1','-qAt','-U','postgres','-d','postgres'],{input:(owner?"SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub',"+lit(owner)+",false) \\g /dev/null\n":"")+sql+'\n',encoding:'utf8',maxBuffer:32*1024*1024,stdio:['pipe','pipe','pipe']}).trim();
const json=(sql,owner=uid)=>JSON.parse(pg(sql,owner));
const call=(name,args,owner=uid)=>json('SELECT public.'+name+'('+args+');',owner);
const tables=new Set(Object.keys(f.remote).map(sqlTable));
function read(table,offset=0){assert(tables.has(table));assert(Number.isInteger(offset)&&offset>=0);const where=table==='medicamento_tratamentos'?'':' WHERE user_id='+u(uid);return json("SELECT jsonb_build_object('data',coalesce((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id) FROM (SELECT * FROM public."+table+where+" ORDER BY id OFFSET "+offset+" LIMIT 200) q),'[]'::jsonb),'count',(SELECT count(*) FROM public."+table+where+"));");}
function all(){const r={};for(const t of Object.keys(f.remote)){let a=[];for(let off=0;;off+=200){const z=read(sqlTable(t),off);a.push(...z.data);if(a.length===z.count)break;assert(z.data.length===200);}r[t]=a;}return r;}
function seed(){const order=['persons','medicos','farmacias','hospitais','locais','documents','tratamentos','cids','medicamentos','renovacoes','retiradas','fornecimentos','fornecimento_ciclos','fornecimento_itens','fornecimento_documentos','a1_treatment_phases','a1_prescription_links','a1_supply_locations','doseLogs','medicamento_tratamentos'];const extra=[id(889100),id(889101)];for(const t of order){let rows=structuredClone(f.remote[t]);if(t==='documents')rows.push(...extra.map(x=>({...rows[0],id:x})));if(t==='renovacoes'){rows[7].document_id=extra[0];rows[8].document_id=extra[1];}if(rows.length)pg('INSERT INTO public.'+sqlTable(t)+' SELECT * FROM jsonb_populate_recordset(NULL::public.'+sqlTable(t)+','+j(rows)+');');}pg('DELETE FROM public.documents WHERE id IN ('+extra.map(u).join(',')+');');}
const reconcile=(items,owner=uid)=>call('vault_macro02_reconcile_legacy_r8',j(items),owner);
const history=(ids,owner=uid)=>call('vault_macro02_read_legacy_evidence_r8','ARRAY['+ids.map(u).join(',')+']::uuid[]',owner);
let repairs=0,completes=0,firstAdded=-1,repairItems,negativeFails=0;
const test=(name,fn)=>{try{fn();console.log('PASS '+name);}catch(e){negativeFails++;console.error('FAIL '+name,e.message);}};
const reject=(fn,re)=>{assert.throws(fn,e=>re.test(String(e.stderr||e.message)));};
async function main(){
 seed();const before=all();
 assert.equal(before.doseLogs.length,847);assert.equal(before.renovacoes[7].document_id,null);assert.equal(before.renovacoes[8].document_id,null);
 const batch=before.medicamentos.slice(0,4).map((r,i)=>({kind:'catalog',expected:r,snapshot:JSON.parse(JSON.stringify(f.local.rows.medicamentos[i].catalog_snapshot))}));
 const doc={kind:'document',expected:before.renovacoes[7],reference_id:id(889100)},dose={kind:'dose',expected:before.doseLogs[0]};
 const ids=[doc.expected.id,before.renovacoes[8].id,dose.expected.id];
 test('private archive ACL',()=>{assert.equal(pg("SELECT has_table_privilege('authenticated','vault_macro02_private.legacy_evidence_r8','SELECT') OR has_function_privilege('anon','public.vault_macro02_reconcile_legacy_r8(jsonb)','EXECUTE') OR has_function_privilege('service_role','public.vault_macro02_reconcile_legacy_r8(jsonb)','EXECUTE');"),'f')});
 test('foreign authenticated scope',()=>reject(()=>reconcile(batch,id(9)),/M02_R8_SCOPE/));
 test('CAS atomic rollback',()=>{const bad={...batch[1],expected:{...batch[1].expected,estoque_quantidade:999}};reject(()=>reconcile([batch[0],bad]),/M02_R8_CATALOG_CONFLICT/);assert.deepEqual(all(),before)});
 test('document live target rejected',()=>reject(()=>reconcile([{...doc,reference_id:before.documents[0].id}]),/M02_R8_DOCUMENT_UNRESOLVED/));
 test('dose changed fact rejected',()=>reject(()=>reconcile([{...dose,expected:{...dose.expected,quantidade:99}}]),/M02_R8_DOSE_UNRESOLVED/));
 test('duplicate batch rejected',()=>reject(()=>reconcile([dose,dose]),/M02_R8_DUPLICATE/));
 test('no archive after negative tests',()=>assert.deepEqual(history(ids),[]));
 console.log('R8_SQL_NEGATIVE_FAILURES='+negativeFails);
 if(negativeFails)throw Error('NEGATIVE_FAILURES');
 const bridge=async(type,a)=>{
 if(type==='rows')return {...read(a.table,a.offset),error:null};
 assert.equal(type,'rpc');let data;
 switch(a.name){
 case 'vault_macro02_read_enrollment_r5':data=call(a.name,'');break;
 case 'vault_macro02_read_legacy_evidence_r8':data=history(a.args.p_ids);break;
 case 'vault_macro02_reconcile_legacy_r8':repairs++;repairItems=a.args.p_items;data=reconcile(repairItems);if(repairs===1)return {data:null,error:{message:'synthetic lost reply after commit'}};break;
 case 'vault_macro02_recovery_claim_r3':data=call(a.name,[u(a.args.p_epoch),u(a.args.p_operation_id),a.args.p_acquire===true?'true':'false'].join(','));break;
 case 'vault_macro02_recovery_complete_r3':completes++;if(completes===1)firstAdded=a.args.p_receipt.added;data=call(a.name,j(a.args.p_receipt));if(completes===1)return {data:null,error:{message:'synthetic lost receipt after commit'}};break;
 case 'vault_macro02_active_snapshot_r5':data=call(a.name,u(a.args.p_epoch));break;
 default:throw Error('UNEXPECTED_RPC '+a.name);
 }return {data,error:null};};
 const srv=http.createServer(async(req,res)=>{try{if(req.method==='GET'&&req.url==='/'){res.setHeader('Content-Type','text/html');res.end('<!doctype html><title>isolated R8 P0</title><main id="root"></main>');return;}assert.equal(req.method,'POST');assert.equal(req.url,'/bridge');let body='';for await(const c of req)body+=c;const {type,a}=JSON.parse(body);const value=await bridge(type,a);res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));}catch(e){res.statusCode=500;res.end(JSON.stringify({data:null,error:{message:String(e.stderr||e.message)}}));}});
 await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));const origin='http://127.0.0.1:'+srv.address().port;
 let browser;
 try{
 const mock="const req=(type,a)=>fetch('/bridge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,a})}).then(r=>r.json());export const supabase={auth:{getUser:async()=>({data:{user:{id:"+JSON.stringify(uid)+"}},error:null}),getSession:async()=>({data:{session:{user:{id:"+JSON.stringify(uid)+"}}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},rpc:(name,args)=>req('rpc',{name,args}),from(table){const q={select(){return q},eq(){return q},order(){return q},range(offset){return req('rows',{table,offset})}};return q}};";
 const client=[
 "import {db} from '@/lib/db';",
 "import React from 'react';",
 "import {createRoot} from 'react-dom/client';",
 "import {Macro02PreparationR6} from '@/components/saude/Macro02PreparationR6';",
 "import {createPrivatePreparationStore} from '@/lib/dose-premium/private-preparation-store';",
 "import {prepareMacro02Private,resumeMacro02Private,readMacro02PrivateStatus} from '@/lib/sync/macro02-auto-preparation';",
 "import {verifyMacro02ActiveDeviceR5} from '@/lib/sync/macro02-device-r5';",
 "import {exportAuthenticatedMacro02RecoveryImage} from '@/lib/sync/macro02-operational-recovery';",
 "import {preflightMacro02BeforeFreeze} from '@/lib/sync/macro02-preflight';",
 "import {equalVersionCatalogAdoption} from '@/lib/medication-catalog/legacy-recovery';",
 "import {readMacro02ExactRecoveryImage} from '@/lib/dose-premium/cutover-storage-codec';",
 "import {readMacro02EnrollmentR5} from '@/lib/sync/macro02-enrollment-r5';",
 "const uid="+JSON.stringify(uid)+";",
 "Object.defineProperty(navigator.storage,'persisted',{value:async()=>true});",
 "const capture=()=>exportAuthenticatedMacro02RecoveryImage(uid);",
 "const root=createRoot(document.getElementById('root'));root.render(React.createElement(Macro02PreparationR6,{uid,synchronize:async()=>true,syncBusy:false}));",
 "globalThis.seedPrivate=async()=>{const x=await capture(),store=createPrivatePreparationStore();try{await store.add({account_id:uid,operation_id:crypto.randomUUID(),sha256:x.sha256,bytes:x.bytes,epoch:null,completed:false});return await store.read(uid);}finally{store.close();}};",
 "globalThis.lab={capture,seed:async rows=>{await db.transaction('rw',Object.keys(rows).map(t=>db.table(t)),async()=>{for(const [t,a] of Object.entries(rows)){await db.table(t).bulkAdd(a)}})},prepare:()=>prepareMacro02Private(uid,async()=>true),resume:()=>resumeMacro02Private(uid),status:()=>readMacro02PrivateStatus(uid),preflight:async()=>{const x=await capture();await preflightMacro02BeforeFreeze(uid,x.bytes,()=>{});},verify:()=>verifyMacro02ActiveDeviceR5(uid),enrollment:()=>readMacro02EnrollmentR5(uid),remove:id=>db.renovacoes.delete(id),adopt:async remote=>{await db.transaction('rw',db.medicamentos,async()=>{for(const r of remote){const l=await db.medicamentos.get(r.id),v=equalVersionCatalogAdoption(l,r);if(v)await db.medicamentos.update(r.id,{catalog_snapshot:v})}})},raw:async()=>readMacro02ExactRecoveryImage(JSON.parse((await capture()).bytes),uid)};"
 ].join('\n');
 const result=await build({stdin:{contents:client,resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'browser',jsx:'automatic',target:'chrome130',define:{'process.env.NODE_ENV':'"test"','process.env.NEXT_PUBLIC_SUPABASE_URL':JSON.stringify(origin),'process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY':'"synthetic-lab-only"'},plugins:[{name:'isolated-auth-transport',setup(b){b.onResolve({filter:/^@\/lib\/supabase\/client$/},()=>({path:'lab',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:mock,loader:'js'}));}}]});
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const newPage=async()=>{const ctx=await browser.newContext();await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());const page=await ctx.newPage();return {ctx,page,boot:async()=>{await page.goto(origin);await page.addScriptTag({content:result.outputFiles[0].text});}}};
 const a=await newPage(),b=await newPage();await a.boot();await b.boot();
 const local=structuredClone(f.local.rows);
 // Use real SQL postimages for all ordinary fields. Retain only the intentional physical distinctions.
 for(const t of Object.keys(local)){if(t==='medicamento_tratamentos')continue;for(let i=0;i<local[t].length;i++){const old=local[t][i],base=before[t][i];assert.equal(old.id,base.id);const next={...base,...old};for(const k of Object.keys(base))if(!Object.hasOwn(old,k))delete next[k];local[t][i]=next;}}
 const seedPage=async(p,second)=>p.evaluate(({rows,second})=>{for(const m of rows.medicamentos){if(second&&(m.id.endsWith('880100')||m.id.endsWith('880101')))m.catalog_snapshot=null;else m.catalog_snapshot.reference.optional=undefined;}return lab.seed(rows)},{rows:local,second});
 await seedPage(a.page,false);await seedPage(b.page,true);
 let cap=await a.page.evaluate(()=>lab.capture());assert.equal(await a.page.evaluate(()=>lab.status()),null);const existing=await a.page.evaluate(()=>seedPrivate());assert.equal(existing.sha256,cap.sha256);
 await assert.rejects(a.page.evaluate(()=>lab.preflight()),/MACRO02_PREFLIGHT_BLOCKED/);
 console.log('R8_REAL_PG17_PREFLIGHT_BLOCKED_PASS');
 const prepareUI=async(page)=>{await page.getByRole('checkbox').check({timeout:60000});await page.getByRole('button',{name:'Preparar Central Premium',exact:true}).click();};
 await prepareUI(a.page);
 await a.page.getByText('A sincronização comum não confirma sozinha a transição.',{exact:false}).waitFor({timeout:120000});await a.page.getByText('Detalhes técnicos da conferência',{exact:true}).click();
 assert.match(await a.page.getByLabel('Diagnóstico sanitizado').inputValue(),/R8_ORIGINAL_CATALOG_REJECTED=3/);
 console.log('P0_UI_EXISTING_COPY_RECONCILE_LOST_REPLY_PASS');
 assert.equal(repairs,1);assert.equal(repairItems.length,7);
 let after=all();assert.equal(after.medicamentos.filter(m=>m.catalog_snapshot!==null).length,14);
 for(let i=0;i<14;i++)assert.deepEqual({...before.medicamentos[i],catalog_snapshot:after.medicamentos[i].catalog_snapshot},after.medicamentos[i]);
 for(const t of Object.keys(before))if(t!=='medicamentos')assert.deepEqual(after[t],before[t]);
 assert.equal(history(ids).length,3);assert.deepEqual(history(ids,id(9)),[]);
 assert.equal((await a.page.evaluate(()=>lab.capture())).bytes,cap.bytes);assert.equal((await a.page.evaluate(()=>lab.status())).operation_id,existing.operation_id);
 assert.deepEqual(reconcile(repairItems),{format:'macro02-legacy-reconcile-r8',account_id:uid,count:7,allows_activation:false,allows_ack:false,allows_replay:false});
 assert.equal(history(ids).length,3);
 console.log('R8_ATOMIC_POSTIMAGE_NO_ACK_NO_STOCK_NO_CLINICAL_REPLAY_PASS');
 await a.boot();await prepareUI(a.page);await a.page.getByText('Cópia privada persistida e conferida.',{exact:false}).waitFor({timeout:120000});let prep=await a.page.evaluate(()=>lab.status());assert.equal(repairs,1);assert.equal(prep.sha256,createHash('sha256').update(cap.bytes).digest('hex'));
 assert.deepEqual(await a.page.evaluate(()=>lab.status()),prep);await a.boot();await prepareUI(a.page);await a.page.getByText('Cópia privada persistida e conferida.',{exact:false}).waitFor({timeout:120000});assert.deepEqual(await a.page.evaluate(()=>lab.status()),prep);console.log('P0_UI_READY_RESTART_PASS');
 // New legitimate dose after READY: keep old encrypted operation, create and verify new one.
 const oldPrep=prep,newDose={...extraDose,id:id(989997),data:'2026-11-30',tomado_em:'2026-11-30T08:00:00Z'};
 pg('INSERT INTO public.dose_logs SELECT * FROM jsonb_populate_record(NULL::public.dose_logs,'+j(newDose)+');');
 const newRemote=all().doseLogs.find(x=>x.id===newDose.id);
 for(const page of [a.page,b.page])await page.evaluate(row=>lab.seed({doseLogs:[{...row,synced:true}]}),newRemote);
 cap=await a.page.evaluate(()=>lab.capture());await a.boot();await prepareUI(a.page);
 await a.page.getByText('Cópia privada persistida e conferida.',{exact:false}).waitFor({timeout:120000});prep=await a.page.evaluate(()=>lab.status());
 assert.notEqual(prep.operation_id,oldPrep.operation_id);assert.equal(prep.sha256,cap.sha256);assert.equal(repairs,1);after=all();assert.equal(after.doseLogs.length,848);
 const retained=await a.page.evaluate(async ({uid,op})=>{const db=await new Promise((res,rej)=>{const q=indexedDB.open('vault-macro02-private-preparation-v1');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});try{const r=await new Promise((res,rej)=>{const q=db.transaction('previous','readonly').objectStore('previous').get([uid,op]);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});const aad=new TextEncoder().encode(JSON.stringify([r.account_id,r.operation_id,r.sha256,'macro02-auto-private-v1']));const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv,additionalData:aad},r.key,r.cipher);const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',plaintext)),b=>b.toString(16).padStart(2,'0')).join('');return {digest,nonextractable:!r.key.extractable};}finally{db.close();}},{uid,op:oldPrep.operation_id});
 assert.deepEqual(retained,{digest:oldPrep.sha256,nonextractable:true});console.log('P0_UI_SUPERSESSION_ENCRYPTED_OLD_COPY_READBACK_PASS');
 console.log('R8_REAL_CHROMIUM_PRIVATE_BACKUP_READY_RESTART_PASS');
 await b.page.evaluate(r=>lab.adopt(r),after.medicamentos);await b.page.evaluate(()=>lab.preflight());
 await a.page.evaluate(id=>lab.remove(id),doc.expected.id);
 pg('SELECT vault_macro02_private.cutover_freeze_r3('+u(uid)+','+u(epoch)+",'synthetic-r8-review');");
 reject(()=>reconcile(repairItems),/M02_/);
 await a.page.getByText('Preparação interrompida.',{exact:false}).waitFor({timeout:120000});
 assert.equal(firstAdded,1);assert.equal((await a.page.evaluate(()=>lab.capture())).bytes,cap.bytes);
 await a.boot();await a.page.getByText('Recibo confirmado pela recuperação autenticada.',{exact:false}).waitFor({timeout:120000});const completed=await a.page.evaluate(()=>lab.status());assert.equal(completed.completed,true);assert.equal(completed.operation_id,prep.operation_id);assert.equal(completes,2);
 const receipt=json('SELECT receipt FROM vault_macro02_private.cutover_recovery_claims_r3 WHERE user_id='+u(uid),null);
 assert.equal(receipt.source_sha256,prep.sha256);assert.equal(receipt.state,'local_verified');assert.equal(receipt.allows_activation,false);
 pg('SELECT vault_macro02_private.activate_account_r5('+u(uid)+','+u(epoch)+','+u(prep.operation_id)+",encode(sha256(convert_to(receipt::text,'UTF8')),'hex'),'synthetic-r8-review') FROM vault_macro02_private.cutover_recovery_claims_r3 WHERE user_id="+u(uid));
 await a.boot();assert.equal((await a.page.evaluate(()=>lab.enrollment())).state,'premium');
 await a.page.evaluate(()=>lab.verify());await b.page.evaluate(()=>lab.verify());
 const raw=await a.page.evaluate(()=>lab.raw());assert.equal(raw.rows.doseLogs[0].synced,false);assert.equal(raw.rows.renovacoes[7].document_id,id(889100));assert.equal(raw.rows.renovacoes[8].document_id,id(889101));
 assert.equal((await a.page.evaluate(()=>lab.capture())).bytes,cap.bytes);
 assert.deepEqual(all(),after);reject(()=>reconcile(repairItems),/M02_/);await assert.rejects(a.page.evaluate(()=>lab.prepare()),/NOT_LEGACY/);
 console.log('R8_REAL_CLAIM_RECEIPT_ACTIVATION_TWO_DEVICE_PASS');
 console.log('R8_REAL_EVIDENCE_LAB_PASS');
 }finally{if(browser)await browser.close();await new Promise(ok=>srv.close(ok));}
}
main().catch(e=>{console.error(e);process.exitCode=1});
