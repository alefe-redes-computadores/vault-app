'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),http=require('node:http'),crypto=require('node:crypto'),ts=require('typescript');
const {createClient}=require('@supabase/supabase-js');
const root=path.resolve(__dirname,'..'),dir=process.argv[2],url=process.env.CORE_REST_URL,secret=process.env.CORE_JWT_SECRET;
assert(/^http:\/\/(?:172\.(?:1[6-9]|2[0-9]|3[01])\.|10\.|192\.168\.)[0-9.]+:3000$/.test(url));assert(secret.length>=32);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),uid=id(1),other=id(9);
const token=(sub,expires=Math.floor(Date.now()/1000)+600,key=secret)=>{
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url'),data=enc({alg:'HS256',typ:'JWT'})+'.'+enc({sub,role:'authenticated',aud:'authenticated',exp:expires});
 return data+'.'+crypto.createHmac('sha256',key).update(data).digest('base64url');
};
const tokens={owner:token(uid),other:token(other),expired:token(uid,1),invalid:token(uid,Math.floor(Date.now()/1000)+600,'wrong-synthetic-signing-key-000000000')};
let mode='normal',seen=[],held=null,heldTimer=null,server,client,identity=uid;
const proxy=http.createServer(async(req,res)=>{try{
 const chunks=[];for await(const c of req)chunks.push(c);
 const body=Buffer.concat(chunks),target=new URL(req.url,'http://127.0.0.1');
 assert(target.pathname.startsWith('/rest/v1/'));
 const suffix=target.pathname.slice('/rest/v1'.length)+target.search;
 const headers={...req.headers};delete headers.host;delete headers.connection;delete headers['content-length'];
 const remote=await fetch(url+suffix,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:body});
 const bytes=Buffer.from(await remote.arrayBuffer());
 if(target.pathname.endsWith('/rpc/vault_macro02_commit_compound_r6')){
  seen.push({intent:JSON.parse(body.toString()).p_intent,status:remote.status});
  if(mode==='lost'&&remote.ok){held=JSON.parse(bytes);heldTimer=setTimeout(()=>res.destroy(),45000);res.once('close',()=>clearTimeout(heldTimer));return;}
  if(mode==='slow'&&remote.ok)await new Promise(r=>setTimeout(r,2600));
 }
 res.statusCode=remote.status;for(const [k,v] of remote.headers)if(!['content-encoding','transfer-encoding','content-length','connection'].includes(k))res.setHeader(k,v);res.end(bytes);
 }catch(e){res.destroy(e);}});
const cache=new Map();
function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);
 new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>{
  if(n==='@/lib/db')return {db:{}};
  if(n==='@/lib/supabase/client')return {supabase:{rpc:(...a)=>client.rpc(...a),auth:{getUser:async()=>({data:{user:{id:identity}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}}};
  return n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n);
 });return m.exports;}
const receipt=load('lib/dose-premium/cutover-compound-r6.ts'),adapter=load('lib/sync/macro02-compound-r6.ts');
const intent=k=>JSON.parse(fs.readFileSync(path.join(dir,k+'.json'),'utf8'));
const item=k=>receipt.compoundQueueAnchorR6(intent(k));
const report=[];
(async()=>{try{
 await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));server=proxy;
 const origin='http://127.0.0.1:'+proxy.address().port;
 const sdk=t=>createClient(origin,'synthetic-anon-key',{accessToken:async()=>t});
 client=sdk(tokens.owner);
 const enroll=await client.rpc('vault_macro02_read_enrollment_r5');assert.equal(enroll.error,null);assert.equal(enroll.data.state,'premium');
 const unauthorized=await sdk(tokens.other).from('medicamentos').select('id');assert.equal(unauthorized.error,null);assert.deepEqual(unauthorized.data,[]);
 for(const t of [tokens.expired,tokens.invalid]){const denied=await sdk(t).from('medicamentos').select('id');assert(denied.error);assert.equal(denied.status,401);}
 const foreign=await sdk(tokens.other).rpc('vault_macro02_commit_compound_r6',{p_intent:intent('acquisition')});assert(foreign.error);
 const initial=await client.from('medicamentos').select('estoque_quantidade').eq('id',id(204)).single();assert.equal(initial.error,null);assert.equal(initial.data.estoque_quantidade,10);
 report.push('signed JWT, invalid/expired token, foreign account and RLS rejected');
 mode='slow';const started=Date.now(),adjust=await adapter.sendCompoundR6(item('adjustment'),uid);assert(Date.now()-started>=2500);receipt.assertCompoundAckR6(intent('adjustment'),adjust);
 report.push('actual production deadline adapter accepts delayed valid response');
 mode='lost';const before=structuredClone(item('acquisition'));const startedLost=Date.now();
 await assert.rejects(adapter.sendCompoundR6(before,uid),/M02_COMPOUND_REMOTE_UNAVAILABLE/);assert(Date.now()-startedLost>=29000&&Date.now()-startedLost<45000);assert(held);receipt.assertCompoundAckR6(intent('acquisition'),held);assert.deepEqual(before,item('acquisition'));
 const observer=sdk(tokens.owner);const observed=await observer.from('medicamentos').select('estoque_quantidade').eq('id',id(204)).single();assert.equal(observed.error,null);assert.equal(observed.data.estoque_quantidade,13);
 mode='normal';const replay=await adapter.sendCompoundR6(before,uid);assert.deepEqual(replay,held);const exact=seen.filter(x=>x.status===200&&x.intent.operation_id===intent('acquisition').operation_id);assert.equal(exact.length,2);assert.deepEqual(exact[0].intent,exact[1].intent);
 const changed=structuredClone(intent('acquisition'));changed.medication_after.nome='tampered fixture';const denyReplay=await client.rpc('vault_macro02_commit_compound_r6',{p_intent:changed});assert(denyReplay.error);
 report.push('actual PG commit, 30s deadline, independent read, exact replay receipt, changed replay rejected');
 for(const k of ['unquantified','prescription'])receipt.assertCompoundAckR6(intent(k),await adapter.sendCompoundR6(item(k),uid));
 const rows=await observer.from('renovacoes').select('id,quantidade').in('id',[id(205),id(305),id(405)]);assert.equal(rows.error,null);assert.equal(rows.data.length,3);assert.equal(rows.data.find(x=>x.id===id(305)).quantidade,null);
 const foreignRows=await sdk(tokens.other).from('renovacoes').select('id');assert.equal(foreignRows.error,null);assert.deepEqual(foreignRows.data,[]);
 report.push('acquisition, unknown quantity, prescription and separate client read verified');
 fs.mkdirSync('artifacts',{recursive:true});fs.writeFileSync('artifacts/authenticated-rpc-receipt.json',JSON.stringify({report,backend:'real isolated PG17 + PostgREST signed JWT',session:'synthetic signed JWT; GoTrue getUser/onAuthStateChange ports simulated',fullApp:false,production:false,physical:false},null,2));
 console.log('CORE_AUTHENTICATED_RPC_PASS: '+report.join(' | '));
 }finally{clearTimeout(heldTimer);if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}}})().catch(e=>{console.error(e);process.exitCode=1;});