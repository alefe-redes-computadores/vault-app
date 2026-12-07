'use strict';
const fs=require('node:fs');
const path=require('node:path');
const http=require('node:http');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createClient}=require('@supabase/supabase-js');
const tmp=process.env.RUNNER_TEMP;
if(!tmp)throw Error('Runner-only isolated lab');
const root=path.resolve(__dirname,'../..');
const tools=path.join(tmp,'auth360-browser/node_modules');
const {chromium}=require(path.join(tools,'playwright-core'));
const esbuild=require(path.join(tools,'esbuild'));
const status=JSON.parse(fs.readFileSync(path.join(tmp,'auth360-local-status.json'),'utf8'));
const api=status.API_URL;
const key=status.PUBLISHABLE_KEY||status.ANON_KEY;
const mail=status.MAILPIT_URL||status.INBUCKET_URL||'http://127.0.0.1:54324';
const local=(url,port)=>{const p=new URL(url);return ['localhost','127.0.0.1'].includes(p.hostname)&&p.port===String(port)&&p.protocol==='http:'};
assert.ok(local(api,54321)&&local(mail,54324)&&typeof key==='string','Only local Auth/SMTP allowed');
const origin='http://127.0.0.1:3000';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const make=()=>createClient(api,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
const password=()=> 'V@ult-Synthetic-'+randomUUID();
const fixtures=Array.from({length:4},(_,i)=>({email:'vault-auth360-'+i+'-'+randomUUID()+'@example.com',password:password()}));
const checks=[];
const pass=name=>{checks.push(name);console.log('PASS '+name)};
async function signup(f){
 const {data,error}=await make().auth.signUp(f);
 assert.ok(!error&&data.user&&data.session,'Synthetic signup failed');
 f.id=data.user.id;
}
async function signIn(c,email,password){
 const {data,error}=await c.auth.signInWithPassword({email,password});
 assert.ok(!error&&data.session,'Synthetic sign-in failed');
 return data.session;
}
async function readMail(email){
 for(let i=0;i<40;i++){
  const r=await fetch(mail+'/api/v1/messages');
  assert.ok(r.ok,'Mailpit list failed');
  const items=(await r.json()).messages||[];
  const item=items.find(m=>m.To?.some(t=>t.Address===email)&&/reset|recover|password/i.test(m.Subject||''));
  if(item){
   const r=await fetch(mail+'/api/v1/message/'+encodeURIComponent(item.ID));
   assert.ok(r.ok,'Mailpit message failed');
   const message=await r.json();
   const html=message.HTML||'';
   const links=[...html.matchAll(/href=["']([^"']+)["']/gi)].map(m=>m[1].replace(/&amp;/g,'&').replace(/&#38;/g,'&'));
   const link=links.find(raw=>{try{const u=new URL(raw);return local(u.href,54321)&&u.pathname==='/auth/v1/verify'&&u.searchParams.get('type')==='recovery'}catch{return false}});
   assert.ok(link,'No real local Auth recovery link in captured SMTP');
   return link;
  }
  await delay(250);
 }
 throw Error('No actual SMTP message in Mailpit');
}
async function verify(link){
 const res=await fetch(link,{redirect:'manual'});
 assert.ok([302,303,307].includes(res.status),'Expected Auth verification redirect');
 const target=res.headers.get('location');
 assert.ok(target,'Missing callback redirect');
 return target;
}
async function sessionOwner(page){
 return page.evaluate(async()=>{const r=await window.vaultAuthLab.client.auth.getSession();return r.data.session?.user.id??null});
}
async function request(page,email){
 const ok=await page.evaluate(async email=>!(await window.vaultAuthLab.recovery.requestPasswordRecovery(email)).error,email);
 assert.ok(ok,'Product recovery request rejected');
}
async function open(page,target){
 const url=new URL(target);
 assert.equal(url.origin,origin,'Unexpected callback origin');
 await page.goto(target);
 await page.waitForFunction(()=>!!window.vaultAuthLab);
 return page.evaluate(async()=>{
  try{const p=await window.vaultAuthLab.recovery.beginRecovery(window.location.href);return {owner:p.owner,expires:p.expiresAt>Date.now()}}catch{return null}
 });
}
async function run(){
 for(const f of fixtures)await signup(f);
 const [a,b,c,d]=fixtures;
 const built=await esbuild.build({absWorkingDir:root,entryPoints:['lab/authentication-360/browser-entry.ts'],bundle:true,write:false,platform:'browser',format:'iife',tsconfig:'tsconfig.json',define:{
  'process.env.NEXT_PUBLIC_SUPABASE_URL':JSON.stringify(api),
  'process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY':JSON.stringify(key),
  'process.env.NEXT_PUBLIC_VAULT_NATIVE_RUNTIME':JSON.stringify('web'),
  'process.env.NODE_ENV':JSON.stringify('production')
 }});
 const js=built.outputFiles[0].contents;
 const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  if(req.url==='/entry.js'){res.setHeader('Content-Type','application/javascript');return res.end(js)}
  res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><meta charset="utf-8"><body><script src="/entry.js"></script></body></html>');
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3000,'127.0.0.1',resolve)});
 const browser=await chromium.launch({headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await ctx.newPage();await page.goto(origin);await page.waitForFunction(()=>!!window.vaultAuthLab);
  const authB=await page.evaluate(async f=>{const r=await window.vaultAuthLab.client.auth.signInWithPassword(f);return r.data.user?.id??null},{email:b.email,password:b.password});
  assert.equal(authB,b.id);
  const otherA=make();const oldA=await signIn(otherA,a.email,a.password);
  await request(page,a.email);
  const link=await readMail(a.email);
  pass('SMTP recovery message received for synthetic A');
  const target=await verify(link);
  const proof=await open(page,target);
  assert.equal(proof?.owner,a.id);assert.equal(proof?.expires,true);
  assert.equal(await sessionOwner(page),b.id);
  pass('Real web callback and PKCE; owner B session untouched');
  assert.ok(await page.evaluate(async({owner,pw})=>{try{await window.vaultAuthLab.recovery.finishPasswordRecovery(owner,pw);return false}catch{return true}},{owner:b.id,pw:password()}));
  pass('Recovery proof rejects a foreign owner');
  const next=password();
  const result=await page.evaluate(async({owner,pw})=>{const r=await window.vaultAuthLab.recovery.finishPasswordRecovery(owner,pw);return {ok:!r.error,revoked:r.revoked}},{owner:a.id,pw:next});
  assert.ok(result.ok&&result.revoked,'Recovery password update and revocation failed');
  assert.equal(await sessionOwner(page),b.id);
  assert.ok((await make().auth.signInWithPassword({email:a.email,password:a.password})).error);
  await signIn(make(),a.email,next);
  assert.ok((await make().auth.refreshSession({refresh_token:oldA.refresh_token})).error,'Old A refresh token still valid');
  pass('New password works, old password and old A refresh token rejected, B retained');
  assert.equal(await open(page,target),null);
  const reused=await verify(link);
  assert.ok(new URL(reused).searchParams.has('error')||new URL(reused).hash.includes('error')||!new URL(reused).searchParams.get('code'),'Email link reused');
  pass('Real PKCE code and email link replay rejected');
  const wrong=await page.evaluate(async({owner,pw,next})=>(await window.vaultAuthLab.account.changeAccountPassword(owner,pw,next)).ok,{owner:b.id,pw:password(),next:password()});
  assert.equal(wrong,false,'Wrong current password accepted');
  const foreign=await page.evaluate(async({owner,pw,next})=>(await window.vaultAuthLab.account.changeAccountPassword(owner,pw,next)).ok,{owner:a.id,pw:next,next:password()});
  assert.equal(foreign,false);
  const newB=password();
  const changed=await page.evaluate(async({owner,pw,next})=>(await window.vaultAuthLab.account.changeAccountPassword(owner,pw,next)).ok,{owner:b.id,pw:b.password,next:newB});
  assert.equal(changed,true,'Authenticated password change failed');
  assert.ok((await make().auth.signInWithPassword({email:b.email,password:b.password})).error);
  await signIn(make(),b.email,newB);
  pass('Authenticated password change; wrong password and foreign owner rejected');
  const refreshedB=await page.evaluate(async f=>{const r=await window.vaultAuthLab.client.auth.signInWithPassword(f);return r.data.user?.id??null},{email:b.email,password:newB});
  assert.equal(refreshedB,b.id);
  const anotherB=await signIn(make(),b.email,newB);
  const revoked=await page.evaluate(async owner=>(await window.vaultAuthLab.account.revokeOtherAccountSessions(owner)).ok,b.id);
  assert.equal(revoked,true);
  assert.ok((await make().auth.refreshSession({refresh_token:anotherB.refresh_token})).error);
  assert.equal(await sessionOwner(page),b.id);
  const currentRefreshed=await page.evaluate(async()=>{const r=await window.vaultAuthLab.client.auth.refreshSession();return r.data.user?.id??null});
  assert.equal(currentRefreshed,b.id);
  pass('Other sessions revoked; current session refresh remains valid');
  await request(page,c.email);
  const cLink=await readMail(c.email);
  const cTarget=await verify(cLink);
  const wrongCtx=await browser.newContext();const wrongPage=await wrongCtx.newPage();
  assert.equal(await open(wrongPage,cTarget),null);
  pass('Different browser without verifier cannot exchange PKCE code');
  await wrongCtx.close();
  // Android transport is exercised with the actual native redirect and product core in Chromium.
  // This is NOT a physical Android intent/WebView certification.
  const nativeCtx=await browser.newContext();const nativePage=await nativeCtx.newPage();
  await nativePage.goto(origin);await nativePage.waitForFunction(()=>!!window.vaultAuthLab);
  await nativePage.evaluate(()=>window.vaultAuthLab.native());
  await request(nativePage,d.email);
  const dLink=await readMail(d.email);const dTarget=await verify(dLink);
  const parsed=new URL(dTarget);assert.equal(parsed.protocol,'vault:');assert.equal(parsed.hostname,'callback');
  await nativePage.reload();await nativePage.waitForFunction(()=>!!window.vaultAuthLab);
  const nativeProof=await nativePage.evaluate(async target=>{try{return (await window.vaultAuthLab.recovery.beginRecovery(target)).owner}catch{return null}},dTarget);
  assert.equal(nativeProof,d.id,'Native callback after cold page reload failed');
  const newD=password();
  const nativeDone=await nativePage.evaluate(async({owner,pw})=>!(await window.vaultAuthLab.recovery.finishPasswordRecovery(owner,pw)).error,{owner:d.id,pw:newD});
  assert.ok(nativeDone);await signIn(make(),d.email,newD);
  pass('Native URI + PKCE verifier persistence + real reset in Chromium transport lab');
  // A fresh recovery email must expire on the actual server, not a mocked clock.
  const expired={email:'vault-expire-'+randomUUID()+'@example.com',password:password()};await signup(expired);
  await request(page,expired.email);const expiryLink=await readMail(expired.email);
  await delay(32000);
  const expiredTarget=await verify(expiryLink);
  assert.ok(!new URL(expiredTarget).searchParams.get('code')||new URL(expiredTarget).searchParams.has('error')||new URL(expiredTarget).hash.includes('error'),'Expired email link accepted');
  assert.equal(await open(page,expiredTarget),null);
  pass('Actual server email-link expiry rejected');
  console.log('AUTH360_REAL_MAILPIT_PASS '+checks.length);
 }finally{await browser.close();await new Promise(r=>server.close(r))}
}
run().catch(e=>{console.error('AUTH360_REAL_MAILPIT_FAIL',e?.message||'unknown failure');process.exitCode=1});
