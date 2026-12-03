import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {processEdgeFixture,edgeFixtureEnabled,edgeFixtureScopeMatches} from '../../lib/sync/edge-attachment-lab.mjs';
import {fixtureAuthority} from './fixture.mjs';
import {createWorker} from './worker.mjs';

test('persistent outbox keeps a lost ACK and resumes without a second object or cross-account upload', async()=>{
  const db = new Dexie('edge-queue-lab');
  db.version(1).stores({persons:'id',syncQueue:'id,chave'});
  try {
    const id = crypto.randomUUID();
    const userId = crypto.randomUUID();
    const {authority,members,items} = fixtureAuthority();
    const person = members.a;
    const item = {id:crypto.randomUUID(),chave:'edge_attachment_lab:'+id,table:'edge_attachment_lab',
      operation:'add',updated_at:new Date().toISOString(),payload:{id,user_id:userId,person_id:person}};
    const blobs = new Map();
    const worker = createWorker({authority,limiter:async()=>true,storage:()=>({
      async create(key,bytes){
        if(blobs.has(key)) return false;
        blobs.set(key,bytes);
        return true;
      },
      async get(key){return blobs.has(key) ? new Response(blobs.get(key)).body : null;},
      async remove(key){blobs.delete(key);},
      async exists(key){return blobs.has(key);},
    })});
    let loseAck = true;
    let calls = 0;
    let session = {user:{id:userId},access_token:'a'.repeat(32)};
    const fetcher = async (url, request)=>{
      calls++;
      const response = await worker(new Request(url,request),{write:true});
      if (loseAck && url.pathname.endsWith('/finalize')) throw Error('lost response');
      return response;
    };
    const config = {enabled:true,endpoint:'https://edge.example/',
      scope:{authOrigin:'https://synthetic-auth.example',expectedAuthOrigin:'https://synthetic-auth.example/',userId,personId:person}};
    await db.persons.add({id:person,user_id:userId});
    await db.syncQueue.add(item);
    const process = override=>processEdgeFixture(db,item,userId,override??config,async()=>session,fetcher);
    assert.equal(await process({...config,enabled:false}),false);
    assert.equal(await process({...config,scope:undefined}),false);
    assert.equal(await process({...config,scope:{...config.scope,expectedAuthOrigin:'https://wrong-auth.example'}}),false);
    assert.equal(await process({...config,scope:{...config.scope,personId:crypto.randomUUID()}}),false);
    assert.equal(await process({...config,scope:{...config.scope,userId:crypto.randomUUID()}}),false);
    assert.equal(await process({...config,endpoint:'http://edge.example/'}),false);
    assert.equal(calls,0);
    assert.equal(await db.syncQueue.count(),1);
    await assert.rejects(process(),/sem confirmação/);
    assert.equal(items.size,1);
    assert.equal([...items.values()][0].state,'active');
    assert.equal(await db.syncQueue.count(),1);
    db.close();
    await db.open();
    loseAck=false;
    session={user:{id:'another'},access_token:'b'.repeat(32)};
    const previousCalls=calls;
    assert.equal(await process(),false);
    assert.equal(calls,previousCalls);
    session={user:{id:userId},access_token:'a'.repeat(32)};
    assert.equal(await process(),true);
    assert.equal(await db.syncQueue.count(),0);
    assert.equal(items.size,1);
    assert.equal([...blobs.keys()].filter(key=>key.startsWith('final/')).length,1);
  } finally {await db.delete();}
});

test('canary requires exact synthetic Auth origin, owner, person and separate HTTPS gateway',()=>{
  const userId=crypto.randomUUID(),personId=crypto.randomUUID();
  const config={enabled:true,endpoint:'https://edge.example/',scope:{authOrigin:'https://auth.example/',expectedAuthOrigin:'https://auth.example',userId,personId}};
  assert.equal(edgeFixtureEnabled(config),true);
  assert.equal(edgeFixtureScopeMatches(config,userId,personId),true);
  assert.equal(edgeFixtureScopeMatches(config,userId,crypto.randomUUID()),false);
  assert.equal(edgeFixtureScopeMatches(config,crypto.randomUUID(),personId),false);
  for(const endpoint of ['https://auth.example/','https://edge.example/path','https://edge.example/?x=1','https://user:pw@edge.example/','not-a-url'])assert.equal(edgeFixtureEnabled({...config,endpoint}),false);
  assert.equal(edgeFixtureEnabled({...config,scope:{...config.scope,authOrigin:'https://other.example'}}),false);
  assert.equal(edgeFixtureEnabled({...config,scope:{...config.scope,userId:undefined}}),false);
  assert.equal(edgeFixtureEnabled({...config,enabled:false}),false);
});
