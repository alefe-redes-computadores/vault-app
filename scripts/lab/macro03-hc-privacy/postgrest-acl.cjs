'use strict';
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const claim = suffix => '00000000-0000-0000-0000-' + String(suffix).padStart(12, '0');
const base = new URL(process.env.VAULT_HC_LAB_POSTGREST_URL ?? 'http://127.0.0.1:3300');
const secret = process.env.VAULT_HC_LAB_POSTGREST_JWT_SECRET;
assert(base.protocol === 'http:' && base.hostname === '127.0.0.1' && base.port === '3300'
  && !base.username && !base.password && base.pathname === '/' && !base.search && !base.hash
  && secret?.startsWith('vault-macro03-postgrest-synthetic-'), 'Disposable loopback lab only');
function token(sub) {
  const enc = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = enc({ alg: 'HS256', typ: 'JWT' }) + '.' +
    enc({ role: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 120 });
  return unsigned + '.' + createHmac('sha256', secret).update(unsigned).digest('base64url');
}
async function request(path, { jwt, body, headers } = {}) {
  const response = await fetch(new URL(path, base), {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(jwt ? { authorization: 'Bearer ' + jwt } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...headers,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(5_000),
  });
  return { status: response.status, body: await response.json() };
}
const snapshot = (jwt, p_person) =>
  request('/rpc/vault_hc_canonical_snapshot', { jwt, body: { p_person, p_id: claim(5) } });

(async () => {
  const own = token(claim(1));
  const foreign = token(claim(3));
  assert.equal((await snapshot(undefined, claim(2))).status, 401);
  const positive = await snapshot(own, claim(2));
  assert.equal(positive.status, 200);
  assert.equal(positive.body.head.id, claim(5));
  assert.equal(positive.body.row.person_id, claim(2));
  assert.equal((await snapshot(foreign, claim(2))).status, 403);
  const otherPerson = await snapshot(own, claim(6));
  assert.equal(otherPerson.status, 200);
  assert.deepEqual(otherPerson.body, { head: null, row: null });

  const foreignRows = await request('/registros_saude?id=eq.' + claim(5), { jwt: foreign });
  assert.equal(foreignRows.status, 200);
  assert.deepEqual(foreignRows.body, []);
  const ownRows = await request('/registros_saude?id=eq.' + claim(5), { jwt: own });
  assert.equal(ownRows.status, 200);
  assert.equal(ownRows.body.length, 1);

  const privateLedger = await request('/write_receipts', {
    jwt: own, headers: { 'accept-profile': 'hc_review_lab' },
  });
  assert.equal(privateLedger.status, 406);
  assert.equal(privateLedger.body.code, 'PGRST106');
  console.log('HC_POSTGREST_ACL_PASS: JWT permissions, account and person isolation, private schema');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
