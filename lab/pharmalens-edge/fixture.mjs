import { createWorker } from './worker.mjs';
import { r2Storage, storageAdapter } from './storage.mjs';

export function fixtureAuthority() {
  const items=new Map(), revoked=new Set();
  const identity=new Map([['Bearer '+ 'a'.repeat(32),'a'],['Bearer '+ 'b'.repeat(32),'b']]);
  const members={a:'10000000-0000-4000-8000-000000000001',b:'10000000-0000-4000-8000-000000000002'};
  const deny=(status)=>({ok:false,status});
  async function authority(token,{op,id,person,size,sha256,key}) {
    const owner=identity.get(token);
    if(!owner||revoked.has(owner)) return deny(403);
    const scoped=owner+':'+id;
    let row=items.get(scoped);
    if(op==='reserve'){
      if(person!==members[owner])return deny(404);
      if(row&&(row.person!==person||row.sha256!==sha256||row.size!==size))return deny(409);
      if(!row){
        if([...items.values()].filter(item=>item.owner===owner).length>=8)return deny(429);
        row={owner,person,size,sha256,key:crypto.randomUUID(),provider:'r2',state:'reserved',expiresAt:new Date(Date.now()+300_000).toISOString()};
        items.set(scoped,row);
      }
    }
    if(!row)return deny(404);
    if(key&&key!==row.key)return deny(409);
    if(op==='erase')row.state='deleted';
    else if(['reconcile','cleanup_ack'].includes(op)){
      if(row.state==='reserved' && Date.parse(row.expiresAt)<=Date.now() && op==='reconcile')row.state='deleted';
      if(row.state==='reserved')return deny(409);
    }else if(row.state==='deleted')return deny(410);
    else if(row.state==='reserved'&&!(Date.parse(row.expiresAt)>Date.now()))return deny(410);
    else if(op.startsWith('download')&&row.state!=='active')return deny(404);
    else if(op.startsWith('upload')&&row.state!=='reserved')return deny(409);
    else if(op==='commit')row.state='active';
    return {ok:true,...row};
  }
  return {authority,members,items,revoked};
}

const durableFixture=fixtureAuthority();
export default {
  async fetch(request,env){
    const worker=createWorker({
      authority:durableFixture.authority,
      storage:storageAdapter({r2:r2Storage(env.PRIVATE_R2)}),
      limiter:async()=>true,
    });
    return worker(request,{catalog:true,write:true,origins:['http://localhost','https://localhost']});
  }
};
