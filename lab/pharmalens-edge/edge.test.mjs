import assert from 'node:assert/strict';
import { test } from 'node:test';
import { performance } from 'node:perf_hooks';
import { createWorker } from './worker.mjs';
import { fixtureAuthority } from './fixture.mjs';
import { r2Storage, storageAdapter, supabaseStorage } from './storage.mjs';

import {bytes,sha256,id} from './png-fixture.mjs';
const token=name=>'Bearer '+name.repeat(32);
const host='https://edge.test';
const path=(n,op)=>'/v1/attachments/'+id(n)+'/'+op;
const mkrequest=(route,method='GET',name='a',init={})=>new Request(host+route,{
 method,...init,headers:{...(name?{authorization:token(name)}:{}),...init.headers},
});
const intent=(person,sha=sha256,size=bytes.length)=>({body:JSON.stringify({person,sha256:sha,size,mime:'image/png'})});
const upload=(body=bytes)=>({body,headers:{'content-type':'image/png'}});
function rig(){
 const fixture=fixtureAuthority();
 const data=new Map(), counts={get:0,create:0,head:0,delete:0};
 const hooks={};
 const bucket={
   async get(key){counts.get++;await hooks.get?.(key);return data.has(key)?{body:new Blob([data.get(key)]).stream()}:null;},
   async put(key,value,options){
     counts.create++; await hooks.put?.(key);
     assert.equal(options.onlyIf.etagDoesNotMatch,'*');
     if(data.has(key))return null;
     data.set(key,new Uint8Array(value));return {};
   },
   async delete(key){counts.delete++;await hooks.delete?.(key);data.delete(key);},
   async head(key){counts.head++;return data.has(key)?{}:null;},
 };
 const cfg={catalog:true,write:true,origins:['http://localhost','https://localhost']};
 const worker=createWorker({
   authority:async (bearer,args)=>{const result=await fixture.authority(bearer,args);await hooks.rpc?.(args);return result;},
   storage:storageAdapter({r2:r2Storage(bucket)}),limiter:async()=>!hooks.throttled,
 });
 const call=(route,method,name,init)=>worker(mkrequest(route,method,name,init),cfg);
 return {...fixture,call,data,counts,hooks,cfg};
}
async function prepare(r,n){
 assert.equal((await r.call(path(n,'reserve'),'POST','a',intent(r.members.a))).status,200);
 assert.equal((await r.call(path(n,'upload'),'PUT','a',upload())).status,200);
}
test('public catalogue admits only anonymous canonical synthetic release and no private cache',async()=>{
 const r=rig(), route='/v1/catalog/synthetic-1';
 const valid=await r.call(route,'GET',null);
 assert.match(valid.headers.get('cache-control'),/^public,/);
 assert.equal((await valid.json()).redistributedSources,0);
 for(const init of [{headers:{cookie:'synthetic'}},{headers:{range:'bytes=0-1'}}])
   assert.equal((await r.call(route,'GET',null,init)).status,400);
 assert.equal((await r.call(route+'?profile=synth','GET',null)).status,400);
 assert.equal((await r.call(route,'GET','a')).status,400);
 assert.equal((await r.call('/v1/catalog/real-pharma','GET',null)).status,404);
 assert.equal((await r.call(path(1,'download'),'GET','b')).headers.get('cache-control'),'private, no-store');
 assert.equal((await r.call(route,'GET',null,{headers:{origin:'https://unknown.invalid'}})).status,403);
 assert.equal((await r.call(path(1,'upload'),'OPTIONS',null,{headers:{origin:'http://localhost'}})).status,204);
});
test('isolated scope, concurrent immutable replay, lost commit ACK, expiry and invalid upload',async()=>{
 const r=rig();
 assert.equal((await r.call(path(1,'reserve'),'POST','b',intent(r.members.a))).status,404);
 await prepare(r,1);
 assert.equal((await r.call(path(1,'upload'),'PUT','a',upload(Buffer.from('invalid')))).status,422);
 let first=true;
 r.hooks.rpc=({op})=>{if(op==='commit'&&first){first=false;throw Error('ACK lost');}};
 const results=await Promise.all([r.call(path(1,'finalize'),'POST'),r.call(path(1,'finalize'),'POST')]);
 assert(results.some(x=>x.status===503));
 assert.equal((await r.call(path(1,'finalize'),'POST')).status,200);
 assert.equal([...r.data.keys()].filter(x=>x.startsWith('final/')).length,1);
 assert.equal((await r.call(path(1,'download'),'GET','b')).status,404);
 assert.deepEqual(new Uint8Array(await (await r.call(path(1,'download'))).arrayBuffer()),new Uint8Array(bytes));
 assert.equal((await r.call(path(1,'upload'),'PUT','a',upload())).status,409);
 await prepare(r,2);
 r.items.get('a:'+id(2)).expiresAt='2000-01-01T00:00:00Z';
 assert.equal((await r.call(path(2,'finalize'),'POST')).status,410);
 assert.equal((await r.call(path(2,'reconcile'),'POST')).status,200);
});
test('revocation on read and finalize, tombstone prevents stale blob restore, repeatable cleanup',async()=>{
 const r=rig();
 await prepare(r,3);
 r.hooks.put=key=>{if(key.startsWith('final/'))r.revoked.add('a');};
 assert.equal((await r.call(path(3,'finalize'),'POST')).status,403);
 assert.equal(r.items.get('a:'+id(3)).state,'reserved');
 r.revoked.clear(); delete r.hooks.put;
 assert.equal((await r.call(path(3,'finalize'),'POST')).status,200);
 r.hooks.get=()=>r.revoked.add('a');
 assert.equal((await r.call(path(3,'download'))).status,404);
 r.revoked.clear();delete r.hooks.get;
 const old=new Map(r.data);
 assert.equal((await r.call(path(3,'erase'),'POST')).status,202);
 r.hooks.delete=()=>{throw Error('provider unavailable');};
 assert.equal((await r.call(path(3,'reconcile'),'POST')).status,503);
 delete r.hooks.delete;
 assert.equal((await r.call(path(3,'reconcile'),'POST')).status,200);
 for(const [key,value] of old)r.data.set(key,value);
 assert.equal((await r.call(path(3,'download'))).status,410);
 assert.equal((await r.call(path(3,'reconcile'),'POST')).status,200);
 assert.equal(r.data.size,0);
});
test('kill switch stops writes and keeps reads, rate limit and quota fail closed',async()=>{
 const r=rig();
 await prepare(r,4);
 assert.equal((await r.call(path(4,'finalize'),'POST')).status,200);
 r.cfg.write=false;
 assert.equal((await r.call(path(5,'reserve'),'POST','a',intent(r.members.a))).status,503);
 assert.equal((await r.call(path(4,'download'))).status,200);
 r.hooks.throttled=true;
 assert.equal((await r.call(path(4,'download'))).status,429);
 r.hooks.throttled=false;r.cfg.write=true;
 for(let n=5;n<12;n++)assert.equal((await r.call(path(n,'reserve'),'POST','a',intent(r.members.a))).status,200);
 assert.equal((await r.call(path(12,'reserve'),'POST','a',intent(r.members.a))).status,429);
});
test('Supabase adapter uses x-upsert false and bucket bulk DELETE without alternate provider',async()=>{
 const operations=[];
 const adapter=supabaseStorage({url:'https://storage.example.test',bucket:'edge-lab',apiKey:'synthetic',token:'synthetic',
   fetcher:async(url,options)=>{operations.push({url:url.pathname,options});return new Response(null,{status:options.method==='GET'?404:200});}});
 const key='staging/'+id(8);
 assert.equal(await adapter.create(key,bytes),true);
 await adapter.remove(key);
 assert.equal(await adapter.exists(key),false);
 assert.equal(operations[0].options.headers['x-upsert'],'false');
 assert.equal(operations[1].url,'/storage/v1/object/edge-lab');
 assert.deepEqual(JSON.parse(operations[1].options.body),{prefixes:[key]});
 assert.throws(()=>storageAdapter({supabase:adapter})('r2'),/provider unavailable/);
});
test('local comparative sample p50/p95 and storage operations',async()=>{
 const r=rig(),samples=[];
 await prepare(r,8); await r.call(path(8,'finalize'),'POST');
 for(let n=0;n<50;n++){const start=performance.now();await (await r.call(path(8,'download'))).arrayBuffer();samples.push(performance.now()-start);}
 samples.sort((a,b)=>a-b);
 console.log('EDGE_LOCAL_METRICS '+JSON.stringify({samples:samples.length,bytesPerDownload:bytes.length,p50ms:samples[24],p95ms:samples[47],storage:r.counts}));
});
test('offline caller retries same intent and keeps Auth token ownership',async()=>{
 const {edgeAttachmentClient}=await import('./client.mjs');
 const r=rig(), ids=[];
 let unavailable=true;
 const client=edgeAttachmentClient({endpoint:host,getAccessToken:async()=> 'a'.repeat(32),
   fetcher:async(url,options)=>{
     ids.push(url.pathname.split('/')[3]);
     if(unavailable)throw Error('offline');
     return r.call(url.pathname,options.method,'a',options);
   }});
 const operation={id:id(14),person:r.members.a,sha256,size:bytes.length,body:new Blob([bytes],{type:'image/png'})};
 assert.deepEqual(await client.resume(operation),{state:'retry'});
 unavailable=false;
 assert.equal((await client.resume(operation)).state,'active');
 assert.equal((await client.resume(operation)).state,'active');
 assert(ids.every(value=>value===operation.id));
 assert.equal(r.items.size,1);
});
test('public cache uses a canonical key and accepts only pinned bytes',async()=>{
 let stored=new Response('outdated synthetic content');
 const actions=[];
 const worker=createWorker({authority:async()=>assert.fail('catalog requested auth'),
   storage:()=>assert.fail('catalog touched attachment storage'),limiter:async()=>true,
   cache:{async match(key){actions.push(key.url);return stored.clone();},
     async put(key,response){actions.push(key.url);stored=response;}}});
 const config={catalog:true,origins:['https://localhost']};
 const response=await worker(mkrequest('/v1/catalog/synthetic-1','GET',null,{headers:{origin:'https://localhost'}}),config);
 assert.equal(response.headers.get('access-control-allow-origin'),'https://localhost');
 assert.equal((await response.json()).clinical,false);
 assert.equal(stored.headers.get('access-control-allow-origin'),null);
 assert.deepEqual(actions,Array(2).fill(host+'/v1/catalog/synthetic-1'));
 assert.equal((await worker(mkrequest('/v1/catalog/synthetic-1','GET',null),{catalog:false})).status,404);
});
