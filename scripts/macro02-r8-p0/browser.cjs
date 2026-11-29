'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {fixture,id,uid,pid}=require('../test-vault-macro02-real-evidence.cjs');
const {chromium}=require(process.env.P0_PLAYWRIGHT);
const out=process.env.P0_OUT;
const probe=fs.readFileSync(path.join(out,'P0-PROBE-REVIEW-KEYLESS.js'),'utf8');
assert(!probe.includes('vault_macro02_reconcile_legacy_r8'));
const emails=[...new Set(probe.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)||[])];assert.equal(emails.length,1);
const testCode=probe.replace(emails[0],'synthetic-owner@example.invalid').replace('__VAULT_P0_PUBLIC_KEY__','sb_publishable_SYNTHETIC_ONLY');
const project='gqxqbfkcgfhsqtwjlhvz',key='sb-'+project+'-auth-token';
function testFixture(allExact=false){
 const f=fixture(),exact=allExact?[0,1,2,3]:[0,4,5,6];
 for(let i=0;i<14;i++)if(!exact.includes(i)){f.local.rows.medicamentos[i].catalog_snapshot.reference.presentations=[];if(i>=4)f.remote.medicamentos[i].catalog_snapshot.reference.presentations=[];}
 // Synthetic nonexact candidate carries a documented rule, not a patient-specific truth.
 if(!allExact){
  const m=f.local.rows.medicamentos[1],ref=m.catalog_snapshot.reference,src={id:'synthetic',authority:'anvisa',label:'Synthetic source',version:'fixture-v1',url:'https://www.gov.br/anvisa/pt-br',verifiedAt:'2026-11-20'};
  m.tipo_receita='comum';f.remote.medicamentos[1].tipo_receita='comum';
  ref.regulatoryIdentity={referenceType:'product',productId:id(989995)};ref.sources=[src];ref.activeIngredients=['Synthetic Compound'];
  ref.regulatoryRules=[{vaultPrescriptionType:'amarela',prescriptionModelCode:'notificacao_a',prescriptionModel:'A',sources:[src]}];
 }
 const extra={...f.remote.doseLogs[845],id:id(989996),data:'2026-11-29',tomado_em:'2026-11-29T05:58:00Z',horario:'05:58'};
 f.remote.doseLogs.push(extra);f.local.rows.doseLogs.push({...extra,synced:true});return f;
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-component-update','--disable-sync']});
 const reports=[];
 try{for(const name of ['distribution','all_missing_exact','no_consent','external_console','non_native','wrong_owner','schema_mismatch','remote_changed','session_changed','new_dose_conflict']){
  const f=testFixture(name==='all_missing_exact');if(name==='new_dose_conflict')f.local.rows.doseLogs.at(-1).quantidade=2;
  const context=await browser.newContext({serviceWorkers:'block'});const page=await context.newPage();const calls=[],unexpected=[],reads={};
  await context.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),method=req.method(),p=u.pathname;
   if(u.origin==='https://localhost'&&method==='GET')return route.fulfill({status:200,contentType:'text/html',body:'<html><body>Synthetic-only lab</body></html>'});
   if(u.origin!=='https://'+project+'.supabase.co'){unexpected.push('DESTINATION');return route.abort();}
   const headers={'Access-Control-Allow-Origin':'https://localhost','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Expose-Headers':'Content-Range'};
   if(method==='OPTIONS')return route.fulfill({status:204,headers,body:''});
   calls.push([method,p]);
   if(method==='GET'&&p==='/auth/v1/user'){
    if(name==='session_changed'&&calls.length===1)await page.evaluate(k=>{const x=JSON.parse(localStorage.getItem(k));x.access_token='CHANGED_SYNTHETIC';localStorage.setItem(k,JSON.stringify(x));},key);
    return route.fulfill({status:200,headers,json:{id:uid,email:name==='wrong_owner'?'wrong@example.invalid':'synthetic-owner@example.invalid'}});
   }
   if(method==='POST'&&p==='/rest/v1/rpc/vault_macro02_read_legacy_evidence_r8'){
    const body=req.postDataJSON();assert.deepEqual(Object.keys(body),['p_ids']);assert.equal(body.p_ids.length,3);return route.fulfill({status:200,headers,json:[]});
   }
   if(method==='GET'&&p.startsWith('/rest/v1/')){
    const t=p.split('/').at(-1)==='dose_logs'?'doseLogs':p.split('/').at(-1);if(!Object.hasOwn(f.remote,t)){unexpected.push('TABLE');return route.abort();}
    const rows=structuredClone(f.remote[t]);reads[t]=(reads[t]??0)+1;
    if(name==='remote_changed'&&t==='medicamentos'&&reads[t]>1)rows[0].estoque_quantidade++;
    const [a,z]=req.headers().range.split('-').map(Number);headers['Content-Range']=rows.length?a+'-'+Math.min(z,rows.length-1)+'/'+rows.length:'*/0';
    return route.fulfill({status:200,headers,json:rows.slice(a,z+1)});
   }
   unexpected.push('METHOD_OR_RPC');return route.abort();
  });
  await page.goto('https://localhost/mais');
  await page.evaluate(async ({rows,uid,key,version,native,external})=>{
   globalThis.Capacitor={getPlatform:()=>native?'android':'web'};if(external)globalThis.eruda={};
   localStorage.setItem(key,JSON.stringify({user:{id:uid},access_token:'SYNTHETIC_SESSION_SENTINEL',expires_at:Date.now()/1000+600}));
   const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('vault-db',version);q.onupgradeneeded=()=>{for(const t of Object.keys(rows))q.result.createObjectStore(t,{keyPath:'id'});};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
   await new Promise((resolve,reject)=>{const tx=db.transaction(Object.keys(rows),'readwrite');for(const [t,values] of Object.entries(rows))for(const r of values){if(t==='medicamentos')r.catalog_snapshot.reference.optional=undefined;tx.objectStore(t).put(r);}tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();
  },{rows:{...f.local.rows,syncQueue:[]},uid,key,version:name==='schema_mismatch'?599:600,native:name!=='non_native',external:name==='external_console'});
  const inspect=()=>page.evaluate(async()=>{
   const db=await new Promise((resolve,reject)=>{const q=indexedDB.open('vault-db');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});const names=Array.from(db.objectStoreNames);const tx=db.transaction(names,'readonly');
   const rows=await Promise.all(names.map(t=>new Promise((resolve,reject)=>{const q=tx.objectStore(t).getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);})));db.close();return {rows:JSON.stringify(rows),storage:JSON.stringify(Object.entries(localStorage).sort()),dbs:JSON.stringify(await indexedDB.databases())};
  });
  const before=await inspect();await page.evaluate(testCode);const res=await page.evaluate(c=>globalThis.__VAULT_R8_P0_TRACE__(c),name==='no_consent'?'NO':'SOMENTE_LEITURA_R8_P0');const after=await inspect();
  assert.deepEqual(unexpected,[]);assert.equal(before.rows,after.rows);assert.equal(before.dbs,after.dbs);if(name!=='session_changed')assert.equal(before.storage,after.storage);
  assert.equal(await page.evaluate(()=>Boolean(globalThis.__VAULT_R8_P0_TRACE__)),false);
  for(const sentinel of ['SYNTHETIC_SESSION_SENTINEL','CHANGED_SYNTHETIC',uid,pid,'Synthetic Catalog','synthetic-owner@'])assert(!res.includes(sentinel),'private sentinel');
  const positive=['distribution','all_missing_exact','new_dose_conflict'].includes(name);
  if(positive){
   const d=JSON.parse(res.slice(res.indexOf(' ')+1));assert.equal(d.coverage,'stable_owner_scoped_local_and_authenticated_remote_read',d.reason);const a=d.planAudit,s=a.strict,c=a.preservationOnlyCounterfactual;
   assert.equal(a.allowsWrite,false);assert.equal(a.allowsActivation,false);assert.equal(a.allowsAck,false);
   if(name==='distribution'){assert.equal(s.trace.CATALOG_VALIDATOR_REJECTED,3);assert.equal(s.admitted,false);assert.equal(c.finalItems,7);assert.equal(c.admitted,true);const auth=a.authorityAudit;assert.equal(auth.complete,true);assert.equal(auth.counts.MISSING_CATALOG,4);assert.equal(auth.counts.NONEXACT_PRESENTATION,3);assert.equal(auth.counts.NONEXACT_RAW_REGULATORY_VERIFIED,1);assert.equal(auth.counts.NONEXACT_CONTROLLED_FILTER_TRUE,1);assert.equal(auth.counts.NONEXACT_PRODUCT_ID_REFERENCE,1);assert.equal(auth.counts.NONEXACT_KNOWLEDGE_CONFLICT,1);assert.equal(auth.counts.NONEXACT_UX360_OFFICIAL??0,0);assert.equal(auth.counts.NONEXACT_OFFICIAL_GUIDANCE??0,0);assert.equal(auth.allowsAuthorityPromotion,false);console.log('P0_AUTHORITY_CONSUMER_RISK_REPRODUCED');}
   if(name==='all_missing_exact'){assert.equal(s.admitted,true);assert.equal(s.finalItems,7);}
   if(name==='new_dose_conflict'){assert.equal(s.admitted,false);assert.equal(c.admitted,false);}
   reports.push({name,strict:s.admitted,counterfactual:c.admitted,requests:calls.length,authority:a.authorityAudit});
  }else{assert(/INCOMPLETE|CONSENT_OR_TRUSTED_CONSOLE_REQUIRED/.test(res),'nonpositive must fail closed');reports.push({name,requests:calls.length});}
  console.log('P0_BROWSER_PASS '+name);await context.close();
 }}finally{await browser.close();}
 fs.writeFileSync(path.join(out,'BROWSER-RECEIPT.json'),JSON.stringify({format:'R8_P0_CHROMIUM_SYNTHETIC_ONLY',passed:reports.length,physicalAndroid:false,productionNetwork:false,productionWrites:0,actualProbeSha256:crypto.createHash('sha256').update(probe).digest('hex'),cases:reports},null,2)+'\n');
 console.log('P0_BROWSER_GATE_PASS '+reports.length);
})().catch(e=>{console.error(e);process.exitCode=1;});
