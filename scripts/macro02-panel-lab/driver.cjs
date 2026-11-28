'use strict';
// All data below is synthetic. Network is local HTTP or browser-intercepted
// official-shaped GET; never send a request to the real Supabase project.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const ts=require(path.resolve('node_modules/typescript'));
const tools=process.env.LAB_TOOLS,{build}=require(path.join(tools,'node_modules/esbuild')),{chromium}=require(path.join(tools,'node_modules/playwright'));
const uid='00000000-0000-4000-8000-000000000001',pid='00000000-0000-4000-8000-000000000002',mid='00000000-0000-4000-8000-000000000104';
const did=n=>'00000000-0000-4000-8000-'+String(880000+n).padStart(12,'0');
const date='2026-11-26T11:00:00.123Z';
const ownerEmail=JSON.parse(fs.readFileSync('lib/diagnostics/macro02-evidence/owner-scope.ts','utf8').match(/EVIDENCE_OWNER_EMAIL\s*=\s*("[^"\n]+");/)[1]);
const lit=s=>"'"+String(s).replaceAll("'","''")+"'";
const pg=(sql,auth=true)=>execFileSync('docker',['exec','-i',process.env.LAB_PG_CID,'psql','-X','-h','/tmp','-v','ON_ERROR_STOP=1','-qAt','-U','postgres','-d','postgres'],{input:(auth?"SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub',"+lit(uid)+",false) \\g /dev/null\n":"")+sql+'\n',encoding:'utf8',maxBuffer:32*1024*1024}).trim();
const json=(sql,auth=true)=>JSON.parse(pg(sql,auth));
const tableNames=new Set('a1_prescription_links a1_supply_locations a1_treatment_phases cids documents dose_logs farmacias fornecimento_ciclos fornecimento_documentos fornecimento_itens fornecimentos hospitais locais medicamento_tratamentos medicamentos medicos persons renovacoes retiradas tratamentos'.split(' '));
const allFields='id,user_id,person_id,medicamento_id,data,horario,tomado_em,ignorado_em,quantidade,dose_kind,motivo,unidade_dose,unidade_dose_rotulo,fonte_unidade,estoque_movimento,farmaco_snapshot,created_at,updated_at'.split(',');
const readRows=(table,offset=0)=>{
 assert(tableNames.has(table));assert(Number.isSafeInteger(offset)&&offset>=0);
 const where=table==='medicamento_tratamentos'?'':'WHERE user_id='+lit(uid)+'::uuid';
 return json("SELECT jsonb_build_object('data',COALESCE((SELECT jsonb_agg(to_jsonb(q) ORDER BY q.id) FROM (SELECT * FROM public."+table+' '+where+" ORDER BY id OFFSET "+offset+" LIMIT 200) q),'[]'::jsonb),'count',(SELECT count(*) FROM public."+table+' '+where+'));');
};
const stock=()=>pg('SELECT estoque_quantidade FROM public.medicamentos WHERE id='+lit(mid)+'::uuid;');
const doseCount=id=>pg('SELECT count(*) FROM public.dose_logs WHERE id='+lit(id)+'::uuid;');
const write=(payload,selection)=>{
 assert.equal(selection,allFields.join(','));assert.equal(payload.user_id,uid);assert.equal(payload.person_id,pid);assert.equal(payload.medicamento_id,mid);
 const cols=Object.keys(payload);assert(cols.length>0&&cols.every(k=>allFields.includes(k)));assert(cols.includes('id'));
 const q=cols.join(','),update=cols.filter(k=>k!=='id').map(k=>k+'=EXCLUDED.'+k).join(',');
 return json("WITH saved AS (INSERT INTO public.dose_logs ("+q+") SELECT "+q+" FROM jsonb_populate_record(NULL::public.dose_logs,"+lit(JSON.stringify(payload))+"::jsonb) ON CONFLICT(id) DO UPDATE SET "+update+" RETURNING "+selection+") SELECT COALESCE(jsonb_agg(to_jsonb(saved)),'[]'::jsonb) FROM saved;");
};
let mode='normal',requests=0;
const server=http.createServer(async(req,res)=>{
 try{
  if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><title>synthetic legacy writer</title>')}
  assert.equal(req.method,'POST');assert.equal(req.url,'/ack');let body='';for await(const chunk of req)body+=chunk;assert(body.length<100000);
  const {payload,selection}=JSON.parse(body),rows=write(payload,selection);requests++;
  const m=mode;mode='normal';
  if(m==='lost'){res.writeHead(503,{'Content-Type':'application/json'});return res.end('{"error":{"message":"synthetic committed response lost"}}')}
  if(m==='wrong')rows[0].quantidade=123;
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({data:rows,error:null}));
 }catch{res.writeHead(500,{'Content-Type':'application/json'});res.end('{"error":{"message":"synthetic transport error"}}')}
});
const mockPlugin={name:'no-production-client',setup(b){b.onResolve({filter:/^@\/lib\/supabase\/client$/},()=>({path:'synthetic',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const supabase={};',loader:'js'}));}};
async function bundle(src){return (await build({stdin:{contents:src,resolveDir:process.cwd(),loader:'ts'},bundle:true,write:false,platform:'browser',target:'chrome130',define:{'process.env.NODE_ENV':'"test"','process.env.NEXT_PUBLIC_SUPABASE_URL':'"https://example.invalid"','process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY':'"synthetic-only"'},plugins:[mockPlugin]})).outputFiles[0].text}
const source=ts.createSourceFile('hooks/useSyncQueue.ts',fs.readFileSync('hooks/useSyncQueue.ts','utf8'),ts.ScriptTarget.Latest,true);
let writer;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(source)==='syncDoseLog')writer=n.getText(source);ts.forEachChild(n,visit)}visit(source);assert(writer);
const writerBundle=()=>bundle([
 "import {db} from '@/lib/db';",
 "import {enfileirarOperacao} from '@/lib/sync/enfileirarOperacao';",
 "import {finalizeLegacyDoseAck} from '@/lib/sync/legacy-dose-ack';",
 "import {DOSE_PREMIUM_SELECT,dosePremiumWireFields,assertDosePremiumAck} from '@/lib/dose-premium/wire-fields';",
 "const UID="+JSON.stringify(uid)+",PID="+JSON.stringify(pid)+",MID="+JSON.stringify(mid)+";",
 "const requireUserId=x=>{if(x!==UID)throw Error('scope');return x};const requirePersonId=x=>{if(x!==PID)throw Error('scope');return x};const requirePayloadId=x=>x.payload.id;",
 "const isMacro02Atomic=x=>{if(x.payload.macro02_atomic!==undefined||x.payload.macro02_compound!==undefined||x.payload.macro02_metadata!==undefined)throw Error('nonlegacy');return false;};",
 "let beforeAck=null;const requireSupabase=()=>({from:t=>{if(t!=='dose_logs')throw Error('table');return {upsert:(payload,opts)=>({select:async selection=>{if(opts.onConflict!=='id')throw Error('conflict');const response=await fetch('/ack',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({payload,selection})});const result=await response.json();if(beforeAck){const fn=beforeAck;beforeAck=null;await fn();}return result;}})}}});",
 "const "+writer+";",
 "const read=async id=>({dose:await db.doseLogs.get(id),queue:await db.syncQueue.where('chave').equals('doseLogs:'+id).toArray()});",
 "async function stage(id,quantity=1,updated="+JSON.stringify(date)+"){const row={id,user_id:UID,person_id:PID,medicamento_id:MID,data:'2026-11-26',horario:'08:0'+id.slice(-1),quantidade:quantity,tomado_em:"+JSON.stringify(date)+",dose_kind:'scheduled',created_at:"+JSON.stringify(date)+",updated_at:updated,synced:false};await db.transaction('rw',[db.doseLogs,db.syncQueue],async()=>{await db.doseLogs.put(row);await enfileirarOperacao('doseLogs','update',row,{dispatchSync:false});});}",
 "globalThis.labWriter={stage,read,send:async(id,fault)=>{const q=(await read(id)).queue[0];if(!q)throw Error('no queue');if(fault==='concurrent')beforeAck=()=>stage(id,2,'2026-11-26T11:01:00Z');if(fault==='rollback'){const table=db.syncQueue,del=table.delete;table.delete=async()=>{throw Error('fault after marker');};try{return await syncDoseLog(q);}finally{table.delete=del;}}return syncDoseLog(q);}};"
].join('\n'));
const seedBundle=()=>bundle([
 "import {db} from '@/lib/db';",
 "import {CUTOVER_TABLES} from '@/lib/dose-premium/cutover-recovery';",
 "import {captureMacro02LocalCutover} from '@/lib/dose-premium/cutover-local-snapshot';",
 "import {exactMacro02LocalIdentity,exportMacro02ExactRecoveryImage} from '@/lib/dose-premium/cutover-storage-codec';",
 "import {createPrivatePreparationStore} from '@/lib/dose-premium/private-preparation-store';",
 "const uid="+JSON.stringify(uid)+";",
 "const cap=()=>{const t=[...CUTOVER_TABLES,'syncQueue'];return captureMacro02LocalCutover({transaction:run=>db.transaction('r',t.map(x=>db.table(x)),run),readTable:x=>db.table(x).toArray(),assertSession(){},validateLocal:exactMacro02LocalIdentity,requireAllQueueDependenciesClear:true},uid)};",
 "globalThis.labSeed={seed:async(source)=>{await db.transaction('rw',CUTOVER_TABLES.map(t=>db.table(t)),async()=>{for(const t of CUTOVER_TABLES){for(const r of source[t]){let x={...r,synced:true};if(t==='persons'){x.isDefault=r.is_default===true;delete x.is_default;}if(t==='medicamentos'){x.tratamento_ids=source.medicamento_tratamentos.filter(y=>y.medicamento_id===r.id).map(y=>y.tratamento_id).sort();if(r.id==="+JSON.stringify(mid)+"){x.laboratorio_etiqueta='DO_NOT_EXPORT_SYNTHETIC_LABEL';x.catalog_snapshot={schema:1,reference:{canonicalName:'DO_NOT_EXPORT_SYNTHETIC_CATALOG'}};x.privateUnknownKey='DO_NOT_EXPORT_UNKNOWN';x.estabelecimento_id='00000000-0000-4000-8000-000000889997';x.tratamento_id='00000000-0000-4000-8000-000000889998';}}if(t==='doseLogs')x.synced=false;if(t==='documents'&&r.id.endsWith('000000880101'))continue;if(t==='renovacoes'&&r.id.endsWith('000000880112'))x.document_id='00000000-0000-4000-8000-000000889999';await db.table(t).add(x);}}});},identity:async()=>exactMacro02LocalIdentity(await cap()),backup:async()=>{const bytes=exportMacro02ExactRecoveryImage(await cap());const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(bytes))),b=>b.toString(16).padStart(2,'0')).join('');const s=createPrivatePreparationStore();try{await s.add({account_id:uid,operation_id:crypto.randomUUID(),sha256,epoch:null,completed:false,bytes});}finally{s.close();}},mutate:async(value='DO_NOT_EXPORT_MUTATION')=>{await db.medicamentos.update("+JSON.stringify(mid)+",{observacoes:value});},tamper:async()=>{const s=await new Promise((ok,bad)=>{const r=indexedDB.open('vault-macro02-private-preparation-v1',10);r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error)});await new Promise((ok,bad)=>{const t=s.transaction('copies','readwrite');const store=t.objectStore('copies'),r=store.get(uid);r.onsuccess=()=>store.put({...r.result,sha256:'0'.repeat(64)});t.oncomplete=ok;t.onerror=bad;});s.close();}};"
].join('\n'));
async function run(){
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 let failed=0;
 const test=async(name,fn)=>{try{await fn();console.log(name+'_PASS')}catch(e){failed++;console.log(name+'_FAIL '+(e?.stack??'synthetic failure'))}};
 try{
  // Seed remote facts only in the disposable PostgreSQL fixture. No application writer is used.
  pg("INSERT INTO public.dose_logs(id,user_id,person_id,medicamento_id,data,horario,quantidade,created_at,updated_at) VALUES ("+[did(1),uid,pid,mid,'2026-11-26','08:01',1,date,date].map(lit).join(',')+");",false);
  // Two remote-valid document references, distinct local capture/link cases.
  const docA=did(101),docB=did(102),rxA=did(111),rxB=did(112);
  pg("INSERT INTO public.documents(id,user_id,person_id,title) VALUES ("+[docA,uid,pid,'Synthetic document A'].map(lit).join(',')+"),("+[docB,uid,pid,'Synthetic document B'].map(lit).join(',')+");",false);
  pg("INSERT INTO public.renovacoes(id,user_id,person_id,medicamento_id,data,document_id) VALUES ("+[rxA,uid,pid,mid,'2026-11-26',docA].map(lit).join(',')+"),("+[rxB,uid,pid,mid,'2026-11-26',docB].map(lit).join(',')+");",false);
  const ctx=await browser.newContext({ignoreHTTPSErrors:true});let ownerFailure=false,getCount=0,remoteFailure=false,remoteChange=false,authFailure=false,medReads=0,remoteCountInvalid=false,localChangeDuringRead=false,sessionChangeDuringRead=false;
  const API='https://gqxqbfkcgfhsqtwjlhvz.supabase.co';
  await ctx.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin==='https://localhost'&&url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>synthetic native origin</title>'});
   assert.equal(url.origin,API);if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'https://localhost','Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'authorization,apikey,prefer,range,range-unit','Access-Control-Max-Age':'0'}});assert.equal(req.method(),'GET');assert.equal(req.headers().authorization,'Bearer synthetic-session-token-never-export');assert(req.headers().apikey.startsWith('sb_publishable_'));getCount++;
   const headers={'Access-Control-Allow-Origin':'https://localhost','Access-Control-Expose-Headers':'Content-Range','Content-Type':'application/json'};
   if(url.pathname==='/auth/v1/user')return route.fulfill({headers,body:JSON.stringify({id:authFailure?did(99):uid,email:ownerFailure?'unauthorized@example.invalid':ownerEmail})});
   if(remoteFailure)return route.fulfill({status:503,headers,body:'{}'});
   const t=url.pathname.split('/').pop();assert(tableNames.has(t));assert.equal(url.searchParams.get('select'),'*');assert.equal(url.searchParams.get('order'),'id.asc');assert.equal(url.searchParams.get('user_id'),t==='medicamento_tratamentos'?null:'eq.'+uid);
   const offset=Number(req.headers().range.split('-')[0]),result=readRows(t,offset);
   if(t==='medicamentos'){medReads++;if(remoteChange&&medReads%2===0&&result.data[0])result.data[0].observacoes='synthetic remote change';if(localChangeDuringRead){localChangeDuringRead=false;await p.evaluate(()=>labSeed.mutate('DO_NOT_EXPORT_CONCURRENT_CHANGE'));}if(sessionChangeDuringRead){sessionChangeDuringRead=false;await p.evaluate(()=>{const k='sb-gqxqbfkcgfhsqtwjlhvz-auth-token',s=JSON.parse(localStorage.getItem(k));s.access_token='changed-synthetic';localStorage.setItem(k,JSON.stringify(s))});}}
   return route.fulfill({headers:{...headers,'Content-Range':remoteCountInvalid?'*/unknown':result.count?'0-'+(result.count-1)+'/'+result.count:'*/0'},body:JSON.stringify(result.data)});
  });
  const p=await ctx.newPage();await p.goto('https://localhost/');await p.evaluate(({uid})=>{globalThis.Capacitor={getPlatform:()=> 'android'};localStorage.setItem('sb-gqxqbfkcgfhsqtwjlhvz-auth-token',JSON.stringify({user:{id:uid},access_token:'synthetic-session-token-never-export',expires_at:Date.now()/1000+3600}));},{uid});
  await p.addScriptTag({content:await seedBundle()});
  const remote=Object.fromEntries([...tableNames].map(t=>[t==='dose_logs'?'doseLogs':t,readRows(t).data]));await p.evaluate(x=>labSeed.seed(x),remote);
  const original=await p.evaluate(()=>labSeed.identity()),collector=fs.readFileSync(process.env.LAB_COLLECTOR,'utf8');
  const beforeRemote=JSON.stringify([...tableNames].map(t=>readRows(t)));
  const panel=fs.readFileSync(process.env.LAB_PANEL,'utf8');
  const adapter=fs.readFileSync(process.env.LAB_ADAPTER,'utf8');
  await p.addScriptTag({content:adapter});
  await p.addScriptTag({content:panel});
  const privacy=line=>assert(!/DO_NOT_EXPORT|synthetic-session-token|00000000-0000-4000|privateUnknownKey|canonicalName/.test(line)&&!line.includes(ownerEmail));
  const collectPanel=async()=>{
   await p.getByRole('checkbox',{name:'Autorizo uma conferência somente leitura nesta sessão.'}).check();
   await p.getByRole('button',{name:'Gerar diagnóstico',exact:true}).click();
   await p.getByRole('button',{name:'Copiar diagnóstico',exact:true}).waitFor({timeout:120000});
   await p.getByText('Ver relatório sanitizado',{exact:true}).click();
   const value=await p.getByRole('textbox',{name:'Relatório sanitizado'}).inputValue();privacy(value);
   return JSON.parse(value.slice('VAULT_M02_EVIDENCE '.length));
  };

  const collectOriginal=async()=>{const message=p.waitForEvent('console',{predicate:m=>m.text().startsWith('VAULT_M02_EVIDENCE '),timeout:120000});await p.addScriptTag({content:collector});const line=(await message).text();assert(!/DO_NOT_EXPORT|synthetic-session-token|00000000-0000-4000|privateUnknownKey|canonicalName/.test(line));return JSON.parse(line.slice('VAULT_M02_EVIDENCE '.length));};
  const collect=async()=>{const value=await p.evaluate(()=>labEvidence.collect(labEvidence.uid,new AbortController().signal));privacy(value);return JSON.parse(value.slice('VAULT_M02_EVIDENCE '.length));};
  await test('PANEL_NO_AUTOMATIC_READ_OR_CLIPBOARD',async()=>{const before=getCount;assert(await p.getByRole('button',{name:'Gerar diagnóstico'}).isDisabled());await p.waitForTimeout(100);assert.equal(getCount,before);assert.equal(await p.evaluate(()=>labPanel.copies.length),0)});
  await test('PANEL_CERTIFIED_REPORT_PARITY_AND_EXPLICIT_COPY',async()=>{const expected=await collectOriginal(),actual=await collectPanel();assert.deepEqual(actual,expected);assert.equal(await p.evaluate(()=>labPanel.copies.length),0);await p.getByRole('button',{name:'Copiar diagnóstico'}).click();assert.equal(await p.evaluate(()=>labPanel.copies.length),1);assert.deepEqual(JSON.parse((await p.evaluate(()=>labPanel.copies[0])).slice('VAULT_M02_EVIDENCE '.length)),expected);assert.equal(await p.evaluate(()=>labSeed.identity()),original)});
  await test('PANEL_ACCOUNT_SCOPE_AND_OWNER_DENY',async()=>{const n=getCount;const wrong=await p.evaluate(()=>labEvidence.collect('00000000-0000-4000-8000-000000000099',new AbortController().signal));assert.equal(JSON.parse(wrong.slice('VAULT_M02_EVIDENCE '.length)).reason,'ACCOUNT_SCOPE');assert.equal(getCount,n);ownerFailure=true;try{const r=await collect();assert.equal(r.reason,'ACCOUNT_SCOPE')}finally{ownerFailure=false}});
  await test('PANEL_REQUIRES_NEW_CONSENT',async()=>{assert(await p.getByRole('button',{name:'Gerar diagnóstico'}).isDisabled());await p.evaluate(()=>labPanel.render(false,false));await p.getByRole('region',{name:'Diagnóstico Central Premium'}).waitFor({state:'detached'});await p.evaluate(()=>labPanel.render(true,false));await p.getByRole('region',{name:'Diagnóstico Central Premium'}).waitFor();assert(await p.getByRole('button',{name:'Gerar diagnóstico'}).isDisabled());assert.equal(await p.getByRole('button',{name:'Copiar diagnóstico'}).count(),0)});
  await test('PANEL_EXTERNAL_CONSOLE_DENIED',async()=>{const n=getCount;await p.evaluate(()=>labPanel.render(true,true));await p.getByText('Desative o console avançado e reabra o VAULT antes da coleta.').waitFor();assert.equal(await p.getByRole('button',{name:'Gerar diagnóstico'}).count(),0);assert.equal(getCount,n);await p.evaluate(()=>labPanel.render(true,false));await p.getByRole('button',{name:'Gerar diagnóstico'}).waitFor()});
  await test('PANEL_CANCEL_ABORTS_WITHOUT_REPORT',async()=>{await p.getByRole('checkbox').check();await p.getByRole('button',{name:'Gerar diagnóstico'}).click();await p.getByRole('button',{name:'Cancelar',exact:true}).click();await p.getByText('Conferência cancelada.').waitFor();await p.waitForTimeout(150);assert.equal(await p.getByRole('button',{name:'Copiar diagnóstico'}).count(),0);assert.equal(await p.evaluate(()=>labSeed.identity()),original)});

  await test('COLLECTOR_NO_PRIVATE_STORE_CREATION',async()=>{const before=await p.evaluate(()=>indexedDB.databases());const r=await collect();assert.equal(r.coverage,'stable_owner_scoped_local_and_authenticated_remote_read',JSON.stringify(r));assert.equal(r.backup.state,'STORE_ABSENT');assert.equal(r.unmapped.byField.laboratorio_etiqueta,1);assert.equal(r.unmapped.rowsWithOther,1);assert.equal(r.unmapped.byField.estabelecimento_id,1);assert.equal(r.unmapped.byField.tratamento_id,1);assert.equal(r.material.historicalRelations.estabelecimento_id_NOT_REDUNDANT,1);assert.equal(r.material.historicalRelations.tratamento_id_NOT_REDUNDANT,1);assert.equal(r.material.document.SAME_REFERENCE_REMOTE_TARGET_LOCAL_MISSING,1);assert.equal(r.material.document.DIFFERENT_REFERENCE,1);assert.equal(r.material.document.LOCAL_REFERENCE_TARGET_ABSENT_BOTH,1);assert.equal(r.material.catalog.LOCAL_PRESENT_REMOTE_ABSENT,1);assert.equal(r.material.catalog.LOCAL_ENVELOPE_INVALID,1);assert(r.material.dose.REMOTE_FACTS_EQUAL_NOT_ACK>0);assert(r.material.dose.NO_ORIGINAL_QUEUE>0);assert(r.queue.unsyncedDose>0);assert(r.comparison.blockers.includes('DIVERGENT_ROWS'));assert(r.comparison.diagnostic.includes('CATALOG_REMOTE_ABSENT'));assert.deepEqual(await p.evaluate(()=>indexedDB.databases()),before);assert.equal(await p.evaluate(()=>labSeed.identity()),original);assert.equal(r.activationAuthorized,false)});
  await test('COLLECTOR_REAL_PRIVATE_CIPHER_AND_HASH',async()=>{await p.evaluate(()=>labSeed.backup());const r=await collect();assert.equal(r.backup.state,'COPY_VERIFIED');assert.equal(r.backup.equalsCurrent,true);assert.equal(r.backup.bound,false);assert.equal(await p.evaluate(()=>labSeed.identity()),original)});
  await test('COLLECTOR_STALE_PRIVATE_COPY_STAYS_UNCHANGED',async()=>{await p.evaluate(()=>labSeed.mutate());const before=await p.evaluate(()=>labSeed.identity());const r=await collect();assert.equal(r.backup.state,'COPY_VERIFIED');assert.equal(r.backup.equalsCurrent,false);assert.equal(await p.evaluate(()=>labSeed.identity()),before)});
  await test('COLLECTOR_CORRUPT_PRIVATE_COPY_REJECTED',async()=>{await p.evaluate(()=>labSeed.tamper());const before=await p.evaluate(()=>labSeed.identity());const r=await collect();assert.equal(r.backup.state,'COPY_UNCONFIRMED');assert.equal(await p.evaluate(()=>labSeed.identity()),before)});
  await test('COLLECTOR_REMOTE_FAILURE_NO_FALSE_GREEN',async()=>{remoteFailure=true;try{const r=await collect();assert.equal(r.coverage,'INCOMPLETE');assert.equal(r.reason,'REMOTE_READ');assert.equal(r.activationAuthorized,false)}finally{remoteFailure=false}});
  await test('COLLECTOR_CROSS_ACCOUNT_REJECTED',async()=>{authFailure=true;try{const r=await collect();assert.equal(r.coverage,'INCOMPLETE');assert.equal(r.reason,'ACCOUNT_SCOPE')}finally{authFailure=false}});
  await test('COLLECTOR_REMOTE_CHANGE_REJECTED',async()=>{remoteChange=true;medReads=0;try{const r=await collect();assert.equal(r.coverage,'INCOMPLETE');assert.equal(r.reason,'REMOTE_CHANGED')}finally{remoteChange=false}});
  await test('COLLECTOR_REMOTE_COUNT_UNAVAILABLE_REJECTED',async()=>{remoteCountInvalid=true;try{const r=await collect();assert.equal(r.reason,'REMOTE_READ')}finally{remoteCountInvalid=false}});
  await test('COLLECTOR_LOCAL_CHANGE_REJECTED',async()=>{localChangeDuringRead=true;try{const r=await collect();assert.equal(r.reason,'LOCAL_CHANGED')}finally{localChangeDuringRead=false}});
  await test('COLLECTOR_SESSION_CHANGE_REJECTED',async()=>{sessionChangeDuringRead=true;try{const r=await collect();assert.equal(r.reason,'SESSION_CHANGED')}finally{await p.evaluate(()=>{const k='sb-gqxqbfkcgfhsqtwjlhvz-auth-token',s=JSON.parse(localStorage.getItem(k));s.access_token='synthetic-session-token-never-export';localStorage.setItem(k,JSON.stringify(s))})}});
  await test('COLLECTOR_WRONG_ENVIRONMENT_NO_REMOTE_REQUEST',async()=>{const n=getCount;await p.evaluate(()=>{globalThis.Capacitor={getPlatform:()=> 'web'}});const r=await collect();assert.equal(r.reason,'ENVIRONMENT');assert.equal(getCount,n)});
  assert.equal(JSON.stringify([...tableNames].map(t=>readRows(t))),beforeRemote,'remote rows changed by collector');
  console.log('PANEL_REMOTE_POSTIMAGE_UNCHANGED_PASS');
  await ctx.close();
  console.log('FULL_FAILURE_COLLECTION='+failed);console.log('REAL_HTTP_WRITER_REQUESTS='+requests);console.log('PRODUCTION_REQUESTS=0');if(failed)process.exitCode=1;
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
}
run().catch(e=>{console.error(e);process.exitCode=1;server.close()});
