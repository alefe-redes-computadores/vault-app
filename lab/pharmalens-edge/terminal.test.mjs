import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { edgeAttachmentClient } from './client.mjs';
import { restoreSql, verifyRestoreManifest } from './restore.mjs';

const owner = '30000000-0000-4000-8000-000000000001';
const person = '10000000-0000-4000-8000-000000000001';
const session = '40000000-0000-4000-8000-000000000001';
const dataset = '50000000-0000-4000-8000-000000000001';
const id = '60000000-0000-4000-8000-000000000001';
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const key = publicKey.export({type:'spki',format:'pem'});

function signed(generation) {
  const bytes = Buffer.from(JSON.stringify({
    version:1, dataset, generation,
    deletions:[{owner,id}], revokedSessions:[session],
  }));
  const head = {dataset,generation,sha256:createHash('sha256').update(bytes).digest('hex')};
  return {bytes, head, signature:sign(null,bytes,privateKey)};
}

test('signed restore snapshot requires the external current dataset, generation and digest', () => {
  const {bytes, signature, head} = signed(2);
  assert.equal(verifyRestoreManifest(bytes,signature,key,head).generation,2);
  assert.throws(() => verifyRestoreManifest(bytes,signature,key,{...head,dataset:id}));
  assert.throws(() => verifyRestoreManifest(bytes,signature,key,signed(3).head));
  assert.throws(() => verifyRestoreManifest(bytes,Buffer.alloc(64),key,head));
  assert.throws(() => verifyRestoreManifest(Buffer.concat([bytes,Buffer.from(' ')]),signature,key,head));
});

test('offline resume stops before uploading when the active credential changes', async () => {
  const calls = [];
  let credential = 'synthetic-session-a';
  const client = edgeAttachmentClient({
    endpoint:'https://edge.example/',
    getAccessToken:async()=>credential,
    fetcher:async(url,request)=>{
      calls.push([url.pathname,request.headers.authorization]);
      credential = 'synthetic-session-b';
      return Response.json({state:'reserved'});
    },
  });
  assert.deepEqual(await client.resume({id,person,size:1,sha256:'a'.repeat(64),body:new Uint8Array(1)}),
    {state:'needs_session'});
  assert.deepEqual(calls,[[`/v1/attachments/${id}/reserve`,'Bearer synthetic-session-a']]);
});

test('quarantine, generation rollback, cleanup and session revocation use PostgreSQL', {
  skip: !process.env.EDGE_TEST_POSTGREST,
}, () => {
  function sql(input, shouldPass=true) {
    const result=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8'});
    assert.equal(result.error,undefined);
    assert.equal(result.status===0,shouldPass,result.stderr);
    return result.stdout.trim().split('\n').at(-1);
  }
  function authority() {
    // The fixture exposes the same authenticated role and claims used by PostgREST.
    return sql(`SET ROLE authenticated;
      SET request.jwt.claims='{"sub":"${owner}","session_id":"${session}"}';
      SET request.headers='{"x-vault-edge-proof":"synthetic-lab-proof"}';
      SELECT public.vault_edge_lab_authority('{"op":"download","id":"${id}"}')->>'status';`);
  }
  const manifest = n => {
    const {bytes,signature,head}=signed(n);
    return verifyRestoreManifest(bytes,signature,key,head);
  };
  sql(`INSERT INTO vault_edge_lab.attachments(owner,person,id,provider,size,sha256,state,expires_at,cleanup_checked_at)
    VALUES('${owner}','${person}','${id}','r2',1,repeat('a',64),'active',now()-interval '1 hour',now());`);
  sql(restoreSql('close'));
  assert.equal(authority(),'503');
  sql(restoreSql('release',manifest(2)),false);
  sql(restoreSql('apply',manifest(2)));
  sql(restoreSql('apply',manifest(1)),false);
  assert.equal(sql('SELECT state FROM vault_edge_lab.attachments;'),'deleted');
  sql(restoreSql('release',manifest(2)),false);
  sql("UPDATE vault_edge_lab.settings SET sweeper_digest=sha256(convert_to('synthetic-restore-proof','UTF8'));");
  const sweep = input => JSON.parse(sql(`SET ROLE edge_lab_sweeper;
    SET request.headers='{"x-vault-edge-sweep-proof":"synthetic-restore-proof"}';
    SELECT public.vault_edge_lab_sweep('${JSON.stringify(input)}');`));
  const {item}=sweep({op:'claim'});
  assert.equal(item.state,'deleted');
  assert.equal(sweep({op:'ack',lease:item.lease,state:'active'}).ok,false);
  assert.equal(sweep({op:'ack',lease:item.lease,state:'deleted'}).ok,true);
  sql(restoreSql('release',manifest(2)));
  assert.equal(authority(),'403');
  assert.equal(sql('SELECT read_enabled OR write_enabled FROM vault_edge_lab.settings;'),'f');
});
