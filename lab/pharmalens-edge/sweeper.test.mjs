import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Miniflare } from 'miniflare';
import { bytes, sha256, id } from './png-fixture.mjs';
import { sweep } from './sweeper.mjs';
import { r2Storage } from './storage.mjs';

const secret=process.env.EDGE_TEST_JWT_SECRET;
const origin=new URL(process.env.EDGE_TEST_POSTGREST);
assert.equal(origin.hostname,'127.0.0.1');
assert.equal(process.env.PGDATABASE,'vault_edge_synthetic_lab');
assert(secret?.startsWith('synthetic-edge-'));
const jwt=role=>{
 const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
 const raw=encode({alg:'HS256',typ:'JWT'})+'.'+encode({role,exp:Math.floor(Date.now()/1000)+180});
 return raw+'.'+createHmac('sha256',secret).update(raw).digest('base64url');
};
const rpc=(input,role='edge_lab_sweeper',proof='synthetic-sweep-only')=>fetch(
 new URL('/rpc/vault_edge_lab_sweep',origin),{method:'POST',headers:{
  authorization:'Bearer '+jwt(role),'x-vault-edge-sweep-proof':proof,'content-type':'application/json'},
 body:JSON.stringify({p_input:input}),
});
const authority=async input=>{
 const response=await rpc(input);
 assert.equal(response.status,200);
 return response.json();
};
const sql=command=>execFileSync('psql',['-XAt','-v','ON_ERROR_STOP=1','-c',command],{encoding:'utf8'}).trim();
const mf=new Miniflare({modules:true,script:'export default { fetch(){return new Response(null,{status:404})} }',
  compatibilityDate:'2026-07-30',r2Buckets:['PRIVATE_R2']});
const owner='30000000-0000-4000-8000-000000000001';
const person='10000000-0000-4000-8000-000000000001';
try {
 sql("update vault_edge_lab.settings set sweeper_digest=sha256(convert_to('synthetic-sweep-only','UTF8'))");
 for(const [n,state] of [[1,'reserved'],[2,'active']]){
   sql("insert into vault_edge_lab.attachments(owner,person,id,object_id,provider,size,sha256,state,expires_at) "+
    "values ('"+owner+"','"+person+"','"+id(n)+"','"+id(n+10)+"','r2',"+bytes.length+",'"+sha256+"','"+state+"',now()-interval '2 minutes')");
 }
 sql("delete from public.persons where id='"+person+"'; delete from auth.sessions where user_id='"+owner+"'");
 const bucket=await mf.getR2Bucket('PRIVATE_R2');
 const adapter=r2Storage(bucket);
 for(const n of [1,2])for(const zone of ['staging','final'])await bucket.put(zone+'/'+id(n+10),bytes);
 assert.equal((await rpc({op:'claim'},'authenticated')).ok,false);
 assert.equal((await (await rpc({op:'claim'},'edge_lab_sweeper','wrong')).json()).ok,false);
 const concurrent=await Promise.all([authority({op:'claim'}),authority({op:'claim'})]);
 const leases=concurrent.map(r=>r.item);
 assert(leases.every(Boolean));
 assert.notEqual(leases[0].key,leases[1].key);
 assert.equal((await authority({op:'claim'})).item,null);
 const deleted=leases.find(item=>item.state==='deleted');
 sql("update vault_edge_lab.attachments set cleanup_lease_until=now()-interval '1 second'");
 let fail=true;
 const failed=await sweep({authority,storage:()=>({...adapter,remove:async key=>{
    if(key.endsWith(deleted.key)&&fail){fail=false;throw Error('provider unavailable');}
    return adapter.remove(key);
 }})});
 assert.deepEqual(failed,{completed:1,deferred:1,stopped:false});
 assert.equal((await authority({op:'ack',lease:deleted.lease,state:'deleted'})).ok,false);
 assert.equal(sql("select count(*) from vault_edge_lab.deletion_fence"),'1');
 assert(await adapter.exists('final/'+id(11)));
 assert(await adapter.exists('final/'+id(12)));
 assert(!(await adapter.exists('staging/'+id(12))));
 sql("update vault_edge_lab.attachments set cleanup_lease_until=now()-interval '1 second' where cleanup_lease is not null");
 assert.deepEqual(await sweep({authority,storage:()=>adapter}),{completed:1,deferred:0,stopped:false});
 assert(!(await adapter.exists('final/'+id(11))));
 assert(await adapter.exists('final/'+id(12)));
 assert.equal(sql("select count(*) from vault_edge_lab.deletion_fence"),'1');
 assert.deepEqual(await sweep({authority,storage:()=>adapter}),{completed:0,deferred:0,stopped:false});
 console.log('EDGE_ADMIN_SWEEP_PASS: account and session removed, two exclusive leases, delayed retry, stale ACK denied, active final preserved, tombstone retained');
} finally { await mf.dispose(); }
