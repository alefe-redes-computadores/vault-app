import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseVaultAuthCallback as parse, passwordAssessment as assess } from '../lib/supabase/account-contract.mjs';
const origin='https://vault.example';
test('native exact target; hostile host, path and credentials rejected',()=>{
 for (const url of ['vault://evil/callback?code=x','vault://callback.evil?code=x','vault://callback/extra?code=x','vault://attacker@callback?code=x','https://evil.example/auth/callback?code=x']) assert.equal(parse(url,origin),null);
 assert.deepEqual(parse('vault://callback?recovery=1&code=abc'),{recovery:true,kind:'code',code:'abc',flowId:undefined});
});
test('web exact origin and path',()=>{
 assert.equal(parse(origin+'/login?code=x',origin),null);
 assert.equal(parse(origin+'/auth/callback/?code=x',origin).kind,'code');
});
test('missing, duplicate, errors and implicit credentials fail closed',()=>{
 for(const suffix of ['?recovery=1','?code=x&code=y','?code=x&error=access_denied','?code=x#access_token=a&refresh_token=b','?code=x&refresh_token=b','?code=%20','?code=x&recovery=1&recovery=1']) assert.equal(parse(origin+'/auth/callback'+suffix,origin).kind,'invalid');
});
test('confirmation and local minimum; no trimming of secrets',()=>{
 assert.equal(assess('abcdefg','abcdefg').valid,false);
 assert.equal(assess('Abcdefgh!234','Abcdefgh!234').strength,3);
 assert.equal(assess('abcdefgh ','abcdefgh').mismatch,true);
 assert.equal(assess('abcdefgh','abcdefgh').valid,true);
});
