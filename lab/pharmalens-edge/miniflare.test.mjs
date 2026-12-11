import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Miniflare } from 'miniflare';
import { bytes,sha256,id } from './png-fixture.mjs';

const secret=process.env.EDGE_TEST_JWT_SECRET;
const origin=new URL(process.env.EDGE_TEST_POSTGREST);
assert.equal(origin.hostname,'127.0.0.1');
assert.equal(process.env.PGDATABASE,'vault_edge_synthetic_lab');
assert(secret?.startsWith('synthetic-edge-'));
const jwt=owner=>{
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const raw=encode({alg:'HS256',typ:'JWT'})+'.'+encode({role:'authenticated',sub:owner,session_id:'4'+owner.slice(1),exp:Math.floor(Date.now()/1000)+180});
 return raw+'.'+createHmac('sha256',secret).update(raw).digest('base64url');
};
const first='30000000-0000-4000-8000-000000000001';
const second='30000000-0000-4000-8000-000000000002';
const person='10000000-0000-4000-8000-000000000001';
const host='http://localhost:8787';
const mf=new Miniflare({
  modules:true, modulesRoot:process.cwd(), scriptPath:'lab/pharmalens-edge/miniflare-entry.mjs',
  modulesRules:[{type:'ESModule',include:['**/*.mjs']}],
  compatibilityDate:'2026-07-30',r2Buckets:['PRIVATE_R2'],
  bindings:{TEST_POSTGREST:origin.href},
});
const call=(op,method,body,contentType,owner=first,n=1)=>mf.dispatchFetch(host+'/v1/attachments/'+id(n)+'/'+op,{
  method,body,headers:{authorization:'Bearer '+jwt(owner),...(contentType?{'content-type':contentType}:{})}
});
const sql=command=>execFileSync('psql',['-XAt','-v','ON_ERROR_STOP=1','-c',command],{encoding:'utf8'}).trim();
const intent=JSON.stringify({person,sha256,size:bytes.length,mime:'image/png'});
try {
  const catalog=await mf.dispatchFetch(host+'/v1/catalog/synthetic-1');
  assert.equal(catalog.status,200);
  assert.equal((await catalog.json()).clinical,false);
  assert.equal((await mf.dispatchFetch(host+'/v1/catalog/synthetic-1')).status,200);
  const noProof=await fetch(origin,{method:'POST',headers:{authorization:'Bearer '+jwt(first),'content-type':'application/json'},
      body:JSON.stringify({p_input:{op:'reserve',id:id(1),person,size:bytes.length,sha256,mime:'image/png'}})});
  assert.equal((await noProof.json()).ok,false);
  assert.equal((await call('reserve','POST',intent,'application/json',second)).status,404);
  const reservations=await Promise.all(Array.from({length:4},()=>call('reserve','POST',intent,'application/json')));
  assert(reservations.every(r=>r.status===200));
  assert.equal(sql("select bytes from vault_edge_lab.usage where scope='global'"),String(bytes.length));
  assert.equal((await call('upload','PUT',bytes,'image/png')).status,200);
  const finalize=await Promise.all(Array.from({length:3},()=>call('finalize','POST')));
  assert(finalize.every(r=>r.status===200));
  assert.deepEqual(new Uint8Array(await (await call('download','GET')).arrayBuffer()),new Uint8Array(bytes));
  assert.equal((await call('download','GET',undefined,undefined,second)).status,404);
  assert.equal((await call('reserve','POST',intent,'application/json',first,2)).status,429);
  const delay=[];
  for(let i=0;i<20;i++){
    const start=performance.now();
    const response=await call('download','GET');
    assert.equal(response.status,200);
    await response.arrayBuffer();
    delay.push(performance.now()-start);
  }
  delay.sort((a,b)=>a-b);
  console.log('EDGE_WORKER_LAB_METRICS '+JSON.stringify({samples:20,bytes:bytes.length,p50ms:delay[9],p95ms:delay[18]}));
  sql("update vault_edge_lab.settings set write_enabled=false");
  assert.equal((await call('reserve','POST',intent,'application/json')).status,503);
  assert.equal((await call('download','GET')).status,200);
  assert.equal((await call('erase','POST')).status,202);
  assert.equal((await call('download','GET')).status,410);
  assert.equal((await call('reconcile','POST')).status,200);
  const bucket=await mf.getR2Bucket('PRIVATE_R2');
  assert.equal((await bucket.list()).objects.length,0);
  const key=sql("select object_id from vault_edge_lab.attachments");
  await bucket.put('final/'+key,bytes);
  assert.equal((await call('download','GET')).status,410);
  assert.equal((await call('reconcile','POST')).status,200);
  assert.equal((await bucket.list()).objects.length,0);
  assert.equal(sql("select state from vault_edge_lab.attachments"),'deleted');
  const fence=JSON.parse(sql("select row_to_json(f) from vault_edge_lab.deletion_fence f"));
  assert.deepEqual(fence,{owner:first,id:id(1)});
  sql("update vault_edge_lab.settings set read_enabled=false,write_enabled=false");
  // Simulate restored old metadata. The current deletion fence remains outside
  // that snapshot. Reapply it before releasing the local HTTP gate.
  sql("truncate vault_edge_lab.deletion_fence; update vault_edge_lab.attachments set state='active'");
  await bucket.put('final/'+key,bytes);
  assert.equal((await call('download','GET')).status,503);
  sql("insert into vault_edge_lab.deletion_fence(owner,id) values ('"+fence.owner+"','"+fence.id+"')");
  sql("update vault_edge_lab.settings set read_enabled=true,write_enabled=true");
  assert.equal((await call('download','GET')).status,410);
  assert.equal((await call('reserve','POST',intent,'application/json')).status,410);
  assert.equal((await call('reconcile','POST')).status,200);
  assert.equal((await bucket.list()).objects.length,0);
  assert.equal(sql("select state from vault_edge_lab.attachments"),'deleted');
  sql("delete from public.persons where id='"+person+"'");
  assert.equal((await call('download','GET')).status,404);
  sql("delete from auth.sessions where user_id='"+first+"'");
  assert.equal((await call('download','GET')).status,403);
  console.log('EDGE_WORKER_PG_POSTGREST_R2_EMULATED_PASS');
} finally { await mf.dispose(); }
