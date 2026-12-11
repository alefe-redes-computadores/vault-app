import assert from 'node:assert/strict';
import {test} from 'node:test';
import {edgeAttachmentClient} from './client.mjs';
import {MAX_BYTES} from './content.mjs';

const id='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const intent={id,person:other,sha256:'a'.repeat(64),size:1,body:new Uint8Array([0])};
const endpoint='https://edge.example/';
const ok=(state,ackId=id)=>Response.json({id:ackId,state});
function rig(respond){
  const calls=[];let token='fixture-token';
  const client=edgeAttachmentClient({endpoint,getAccessToken:async()=>token,fetcher:async(url,options)=>{
    const phase=url.pathname.split('/').at(-1);calls.push(phase);
    return respond(phase,options,()=>{token='different-fixture-token';});
  }});
  return {client,calls};
}
test('foreign or malformed success ACK never advances the intention',async()=>{
  for(const response of [()=>ok('reserved',other),()=>ok('staged'),()=>Response.json({state:'active'}),()=>Response.json(null),()=>new Response('ok'),()=>Response.json({id,state:'reserved',padding:'x'.repeat(5000)})]){
    const {client,calls}=rig(response);
    assert.deepEqual(await client.resume(intent),{state:'retry'});
    assert.deepEqual(calls,['reserve']);
  }
});
test('staging and finalization ACKs must correspond to the exact phase and id',async()=>{
  for(const wrong of ['upload','finalize']){
    const {client,calls}=rig(phase=>phase===wrong?ok('active',other):ok({reserve:'reserved',upload:'staged',finalize:'active'}[phase]));
    assert.deepEqual(await client.resume(intent),{state:'retry'});
    assert.deepEqual(calls,wrong==='upload'?['reserve','upload']:['reserve','upload','finalize']);
  }
});
test('session rotation during a successful response cannot confirm the old intention',async()=>{
  for(const at of ['reserve','upload','finalize']){
    const {client}=rig((phase,_options,rotate)=>{if(phase===at)rotate();return ok({reserve:'reserved',upload:'staged',finalize:'active'}[phase]);});
    assert.deepEqual(await client.resume(intent),{state:'needs_session'});
  }
});
test('lost ACK and concurrent upload conflict preserve same intent and deliberate retry',async()=>{
  let fail=true;
  const {client,calls}=rig(phase=>{
    if(phase==='reserve')return ok('reserved');
    if(phase==='upload')return new Response(null,{status:409});
    if(fail){fail=false;throw Error('lost ACK');}
    return ok('active');
  });
  assert.deepEqual(await client.resume(intent),{state:'retry'});
  assert.deepEqual(await client.resume(intent),{id,state:'active'});
  assert.deepEqual(calls,['reserve','upload','finalize','reserve','upload','finalize']);
});
test('download is bounded and never released after credential rotation',async()=>{
  const cases=[
    [()=>new Response(new Uint8Array(MAX_BYTES+1),{headers:{'content-type':'image/png'}}),'retry'],
    [()=>new Response('html',{headers:{'content-type':'text/html'}}),'retry'],
    [(_p,_o,rotate)=>{rotate();return new Response(new Uint8Array([1]),{headers:{'content-type':'image/png'}});},'needs_session'],
  ];
  for(const [respond,state] of cases)assert.deepEqual(await rig(respond).client.read(id),{state});
  const result=await rig(()=>new Response(new Uint8Array([1]),{headers:{'content-type':'image/png'}})).client.read(id);
  assert.equal(result.state,'active');assert.equal(result.file.size,1);
});
test('erase cannot acknowledge an unrelated object or unexpected state',async()=>{
  assert.deepEqual(await rig(()=>ok('deleted',other)).client.erase(id),{state:'retry'});
  assert.deepEqual(await rig(()=>ok('active')).client.erase(id),{state:'retry'});
  assert.deepEqual(await rig(()=>ok('deleted')).client.erase(id),{id,state:'deleted'});
});

test('session change takes precedence over malformed ACK or failure response',async()=>{
  for(const response of [()=>Response.json({state:'reserved'}),()=>new Response('bad',{status:503}),()=>ok('reserved',other)]){
    const {client,calls}=rig((_phase,_options,rotate)=>{rotate();return response();});
    assert.deepEqual(await client.resume(intent),{state:'needs_session'});
    assert.deepEqual(calls,['reserve']);
  }
});
