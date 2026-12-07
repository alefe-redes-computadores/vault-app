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

test('native parser independent of WebView custom-scheme URL authority',()=>{
 const original=globalThis.URL;
 try{
  globalThis.URL=class extends original {
   constructor(raw,...args){if(String(raw).startsWith('vault:'))throw Error('custom-scheme URL implementation unavailable');super(raw,...args);}
  };
  assert.deepEqual(parse('vault://callback?code=abc&recovery=1'),{recovery:true,kind:'code',code:'abc',flowId:undefined});
  assert.deepEqual(parse('vault://callback/?recovery=1&code=abc&sb_flow_id=flow'),{recovery:true,kind:'code',code:'abc',flowId:'flow'});
  assert.equal(parse(origin+'/auth/callback?recovery=1&code=abc',origin).kind,'code');
 }finally{globalThis.URL=original;}
});
test('native exact textual authority, path, query and fragment are fail-closed',()=>{
 for(const raw of ['vault://callback.evil?code=x','vault://callback:443?code=x','vault://evil@callback?code=x','vault://callback@evil?code=x','vault://callback//?code=x','vault://callback/extra?code=x','vault://%63allback?code=x','vault://callback\\?code=x',' vault://callback?code=x','vault://callback?code=x\n','vault://callback?code=x y']) assert.equal(parse(raw,origin),null,raw);
 for(const tail of ['?recovery=1','?recovery=1&code=x&code=y','?recovery=1&code=x&error=denied','?recovery=1&code=x#access_token=x','?recovery=1&code=%20','?recovery=1&recovery=1&code=x']) assert.equal(parse('vault://callback'+tail,origin).kind,'invalid',tail);
});

// CV01-R03 public wording and unchanged callback authority.
test('CV01-R03 neutral public feedback and PKCE context',async()=>{
 const c=await import('../lib/supabase/account-contract.mjs');
 assert.equal(c.RECOVERY_SENT,'Se houver uma conta associada a este e-mail, você receberá instruções para redefinir sua senha.');
 assert.equal(c.PASSWORD_MISMATCH,'As senhas ainda não coincidem.');
 assert.equal(c.RECOVERY_CONTEXT,'Abra o link neste mesmo aparelho e navegador.');
 assert.equal(c.RECOVERY_INVALID,'Não foi possível usar este link. Solicite um novo link de recuperação para continuar.');
 assert.equal(c.PASSWORD_UPDATED,'Sua senha foi atualizada com sucesso.');
});


test('email syntax: local feedback before provider; no silent correction of trailing dot',async()=>{
 const {validAccountEmail}=await import('../lib/supabase/account-contract.mjs');
 for(const good of ['qa-auth@useonevault.com.br','  user+tag@sub.example.com  ','name@exemplo.ong'])assert.equal(validAccountEmail(good),true,good);
 for(const bad of ['qa-auth@useonevault.com.br.','user@example..com','user@.example.com','user@-example.com','user@example-.com','user@ex ample.com','user@@example.com','user@example',''])assert.equal(validAccountEmail(bad),false,bad);
});
