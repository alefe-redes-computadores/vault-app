import assert from 'node:assert/strict';
import {test} from 'node:test';
import {COMMERCIAL_CEILINGS,budgetPermits,runtimePolicy} from './runtime-policy.mjs';
import worker from './worker.mjs';
const now=Date.parse('2026-12-10T12:00:00Z'),runId='123456789';
const usage=Object.fromEntries(Object.keys(COMMERCIAL_CEILINGS).map(k=>[k,0]));
const reserve=Object.fromEntries(Object.keys(COMMERCIAL_CEILINGS).map(k=>[k,1]));
const snapshot={scope:'aggregate-account',runId,storageClass:'Standard',workersPlan:'Free',
 capturedAt:'2026-12-10T11:55:00Z',expiresAt:'2026-12-10T12:10:00Z',billingEndsAt:'2027-01-03T00:00:00Z',usage,reserve};
const env={EDGE_LAB_RUN:runId,EDGE_CANARY_UNTIL:'2026-12-10T12:30:00Z',EDGE_PRIVATE_WRITE:'on',EDGE_ORIGINS:'["http://127.0.0.1:8766"]',EDGE_BUDGET_SNAPSHOT:JSON.stringify(snapshot)};
test('stale write flag, missing evidence and expired canary remain closed',()=>{
 assert.equal(runtimePolicy({EDGE_PRIVATE_WRITE:'on'},now).write,false);
 assert.equal(runtimePolicy({...env,EDGE_CANARY_UNTIL:'2026-12-10T11:59:00Z'},now).write,false);
 assert.equal(runtimePolicy({...env,EDGE_CANARY_UNTIL:'2026-12-10T14:00:00Z'},now).write,false);
 assert.equal(runtimePolicy({...env,EDGE_BUDGET_SNAPSHOT:'broken'},now).write,false);
 assert.equal(runtimePolicy({...env,EDGE_PRIVATE_WRITE:'off'},now).write,false);
 assert.equal(runtimePolicy(env,now).write,true);
 assert.equal(runtimePolicy(env,now).diagnostics,false);
 assert.equal(runtimePolicy({...env,EDGE_SYNTHETIC_DIAGNOSTICS:'on'},now).diagnostics,true);
});
test('account-level commercial ceilings reserve headroom on every metric',()=>{
 assert.equal(budgetPermits(snapshot,runId,now),true);
 for(const [key,limit] of Object.entries(COMMERCIAL_CEILINGS)){
  assert.equal(budgetPermits({...snapshot,usage:{...usage,[key]:Math.floor(limit*.8)}},runId,now),false);
  assert.equal(budgetPermits({...snapshot,reserve:{...reserve,[key]:0}},runId,now),false);
  assert.equal(budgetPermits({...snapshot,usage:{...usage,[key]:-1}},runId,now),false);
 }
 for(const change of [{scope:'vault-only'},{storageClass:'Infrequent Access'},{workersPlan:'Paid'},{runId:'987'},{expiresAt:'2026-12-10T12:20:00Z'},{billingEndsAt:'2026-12-10T12:05:00Z'}])
  assert.equal(budgetPermits({...snapshot,...change},runId,now),false);
});
test('origin allowlist is canonical and cannot be a substring or credential-bearing URL',()=>{
 for(const raw of ['"https://edge.example"','["https://edge.example/path"]','["https://user:pass@edge.example"]','["http://edge.example"]','["https://edge.example/"]'])
  assert.throws(()=>runtimePolicy({...env,EDGE_ORIGINS:raw},now),/invalid origin/);
 assert.deepEqual(runtimePolicy(env,now).origins,['http://127.0.0.1:8766']);
});
test('actual Worker runtime rejects stale flag without opening RPC or emitting diagnostics',async()=>{
 const original=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;throw Error('no network permitted');};
 try{
  const resp=await worker.fetch(new Request('https://edge.example/v1/attachments/11111111-1111-4111-8111-111111111111/reserve',{
   method:'POST',headers:{authorization:'Bearer '+'a'.repeat(32),'CF-Connecting-IP':'192.0.2.1'}}),{
   EDGE_PRIVATE_WRITE:'on',EDGE_LAB_RUN:runId,EDGE_SYNTHETIC_DIAGNOSTICS:'on',
   SUPABASE_URL:'https://auth.example',SUPABASE_ANON_KEY:'synthetic',EDGE_AUTHORITY_PROOF:'synthetic',
   EDGE_RATE_LIMIT:{limit:async()=>({success:true})},
  });
  assert.equal(resp.status,503);assert.equal((await resp.json()).error,'writes_off');
  assert.equal(resp.headers.get('x-vault-lab-run'),null);assert.equal(resp.headers.get('x-vault-lab-stage'),null);
  assert.equal(calls,0);
 }finally{globalThis.fetch=original;}
});
