#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const HOSTS=Object.freeze(['https://my.useonevault.com.br','https://vault-app-ebon.vercel.app']);
function verifyIdentity(value,sha){assert.match(sha,/^[0-9a-f]{40}$/,'Invalid expected SHA');assert.ok(value&&value.schema===1&&value.runtime==='web'&&/^\d+\.\d+\.\d+$/.test(value.version||''),'Invalid Web identity');assert.equal(value.commit,sha,'Web commit differs from authorized release');return value}
async function verifyPublic(sha,{fetcher=fetch}={}){
 assert.match(sha,/^[0-9a-f]{40}$/);
 const result=await Promise.all(HOSTS.map(async origin=>{
  const url=new URL('/vault-release.json',origin);url.searchParams.set('check',randomUUID());
  const response=await fetcher(url,{redirect:'error',cache:'no-store',headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(15000)});
  assert.ok(response.ok,'Web identity unavailable: '+origin);
  assert.equal(new URL(response.url).origin,origin,'Unexpected identity origin');
  assert.match(response.headers.get('content-type')||'',/application\/json/i,'Identity is not JSON');
  assert.match(response.headers.get('cache-control')||'',/\bno-store\b/i,'Identity may be stale');
  return {origin,...verifyIdentity(await response.json(),sha)};
 }));
 assert.equal(result[0].version,result[1].version,'Web versions differ');return result;
}
if(require.main===module)verifyPublic(process.argv[2]).then(r=>console.log('VAULT_PUBLICATION_PARITY_PASS '+JSON.stringify(r))).catch(e=>{console.error('VAULT_PUBLICATION_PARITY_FAIL '+e.message);process.exitCode=1});
module.exports={HOSTS,verifyIdentity,verifyPublic};
