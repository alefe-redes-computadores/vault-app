'use strict';
const {createServer}=require('node:http');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {readFileSync}=require('node:fs');
const ts=require('typescript');
const {createClient}=require('@supabase/supabase-js');
require('fake-indexeddb/auto');
const Dexie=require('dexie').default;
const run=(file)=>{
 const unit={exports:{}};
 const js=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('module','exports',js)(unit,unit.exports);
 return unit.exports;
};
const {runVaultPullSingleFlight}=run('lib/sync/coordinator.ts');
const {runPullReadWithDeadline}=run('lib/sync/pull-request-deadline.ts');
(async()=>{
 let pending=0,requests=0, closed;
 const disconnected=new Promise(resolve=>{closed=resolve;});
 const s=createServer((req,res)=>{
   requests++;
   if(req.url.startsWith('/rest/v1/hang')){pending++;res.once('close',()=>{pending--;closed();});return;}
   res.setHeader('Content-Type','application/json');res.end('[{"id":"synthetic-fact"}]');
 });
 s.listen(0,'127.0.0.1');
 await once(s,'listening');
 const root='http://127.0.0.1:'+s.address().port;
 const supabase=createClient(root,'synthetic-only',{auth:{autoRefreshToken:false,persistSession:false}});
 const db=new Dexie('vault-recovery-lab-'+crypto.randomUUID());
 db.version(1).stores({facts:'id',queue:'id'});
 await db.facts.add({id:'existing'});
 await db.queue.add({id:'pending-operation',fact:'existing'});
 try {
   const hanging=runVaultPullSingleFlight('synthetic',()=>runPullReadWithDeadline(signal=>supabase.from('hang').select('*').abortSignal(signal),400),true);
   assert.equal(runVaultPullSingleFlight('synthetic',()=>assert.fail('duplicate concurrent read')),hanging);
   await assert.rejects(hanging,/Tempo limite/);
   await disconnected;
   assert.equal(pending,0);
   assert.equal(requests,1);
   assert.deepEqual(await db.queue.toArray(),[{id:'pending-operation',fact:'existing'}]);
   for(let i=0;i<2;i++){
    await runVaultPullSingleFlight('synthetic',async()=>{
      const result=await runPullReadWithDeadline(signal=>supabase.from('retry').select('*').abortSignal(signal),1500);
      assert.equal(result.error,null);
      await db.transaction('rw',db.facts,db.queue,async()=>{await db.facts.bulkPut(result.data);});
    },true);
   }
   assert.deepEqual(await db.facts.toCollection().primaryKeys(),['existing','synthetic-fact']);
   assert.deepEqual(await db.queue.toArray(),[{id:'pending-operation',fact:'existing'}]);
   assert.equal(requests,3);
   console.log('PASS loopback HTTP: abort disconnects real hang, releases single-flight, retry converges without duplicate fixture facts. Uses Supabase transport and a hermetic Dexie test database.');
 }finally{await db.delete();s.closeAllConnections();s.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
