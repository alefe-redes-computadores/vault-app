'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const transpile=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
/** Full one-item event chain. Dexie and the canonical send/finalize port are
 * the same as the processor. Auth, snapshot comparison and mounted React
 * lifecycle are deterministic synthetic ports, never real device claims. */
module.exports=async function({db,load,uid,epoch,activeEnrollment,dispatchOne,itemId}){
 const table='macro02_device_enrollment';
 const proof={format:'macro02-device-r5',account_id:uid,epoch,generation:2,local_sha256:'a'.repeat(64),remote_sha256:'b'.repeat(64)};
 const enrollment={...activeEnrollment,generation:3};
 // The fixture store uses id as primary key; the runtime reads by account.
 let marker=proof,markerWrites=0,remoteReads=0,wakes=0,dispatches=0,dispatchError=null,work=null;
 const win=new EventTarget(),doc=new EventTarget(),storage=new Map();
 win.setTimeout=setTimeout;win.clearTimeout=clearTimeout;
 win.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 Object.defineProperty(doc,'visibilityState',{value:'visible'});
 const auth={onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})};
 const supabase={auth,rpc:async(name,args)=>{
  assert.equal(name,'vault_macro02_active_snapshot_r5');assert.equal(args.p_epoch,epoch);
  assert.equal(await db.syncQueue.count(),0,'snapshot must follow exact ACK');
  remoteReads++;
  return {data:{format:'macro02-active-snapshot-r5',account_id:uid,epoch,fence_id:'m02-active-r5:'+uid+':'+epoch}};
 }};
 // Device marker port is synthetic; receipt and outbox remain actual Dexie.
 const markerTable={get:async id=>{assert.equal(id,uid);return marker;},put:async next=>{marker=next;markerWrites++;}};
 const dbPort={syncQueue:db.syncQueue,table:name=>name===table?markerTable:db.table(name),transaction:async(_mode,_tables,run)=>run()};
 const deviceDeps={
  '@/lib/db':{db:dbPort},'@/lib/sync/macro02-authority-queue':{readMacro02AuthorityQueue:()=>db.syncQueue.toArray()},
  '@/lib/supabase/client':{supabase},'@/lib/supabase/local-auth':{getLocalFirstAuthUser:async()=>({data:{user:{id:uid}}})},
  '@/lib/dose-premium/cutover-device-authority-r5':load('lib/dose-premium/cutover-device-authority-r5.ts'),
  '@/lib/sync/macro02-enrollment-r5':{readMacro02EnrollmentR5:async()=>enrollment},
  '@/lib/dose-premium/cutover-auth-lifecycle':load('lib/dose-premium/cutover-auth-lifecycle.ts'),
  '@/lib/dose-premium/cutover-recovery':{CUTOVER_TABLES:[],cutoverCanonical:JSON.stringify},
  '@/lib/dose-premium/cutover-local-snapshot':{captureMacro02LocalCutover:async()=>{assert.equal(await db.syncQueue.count(),0);return {scoped:true};}},
  '@/lib/dose-premium/cutover-storage-codec':{exactMacro02LocalIdentity:JSON.stringify,normalizeMacro02LocalForComparison:x=>x,normalizeMacro02RemoteForComparison:x=>x},
  '@/lib/dose-premium/cutover-projection-lab':{projectMacro02CutoverLab:()=>({inspection:{localMatchesFence:true,blockers:[],differences:[]}})},
  './macro02-legacy-history':{readAuthenticatedLegacyHistory:async()=>[]}
 };
 const device={};
 new Function('exports','require','window','document','navigator',transpile('lib/sync/macro02-device-r5.ts'))(device,id=>deviceDeps[id]||{},win,doc,{onLine:true});
 win.addEventListener('sync:process',()=>{
  wakes++;
  if(work)return;
  work=(async()=>{
   try{
    const row=await db.syncQueue.get(itemId);assert(row);
    dispatches++;
    assert.deepEqual(await dispatchOne(row,enrollment),{kind:'attempted',finalized:true});
    assert.equal(await db.syncQueue.count(),0);
   }catch(error){dispatchError=error;}
   finally{win.dispatchEvent(new Event('sync:end'));}
  })();
 });
 let state=null,cleanup,mounted=false;
 const react={useState:()=>[state,next=>{state=next;}],useEffect:fn=>{if(!mounted){mounted=true;cleanup=fn();}}};
 const hookDeps={'react':react,'@/hooks/useAuth':{useAuth:()=>({user:{id:uid},loading:false})},
  '@/lib/supabase/client':{supabase},'@/lib/dose-premium/cutover-auth-lifecycle':deviceDeps['@/lib/dose-premium/cutover-auth-lifecycle'],
  '@/lib/sync/macro02-device-r5':device};
 const hook={};
 new Function('exports','require','window','document',transpile('hooks/useMacro02ModeR5.ts'))(hook,id=>{assert(hookDeps[id],id);return hookDeps[id];},win,doc);
 try{
  assert.equal(hook.useMacro02ModeR5(),'checking');
  const deadline=Date.now()+5000;
  while(state?.mode!=='premium'&&Date.now()<deadline){
   if(dispatchError)throw dispatchError;
   await new Promise(resolve=>setTimeout(resolve,10));
  }
  if(dispatchError)throw dispatchError;
  await work;
  assert.equal(hook.useMacro02ModeR5(),'premium');
  assert.equal(wakes,1);assert.equal(dispatches,1);
  assert.equal(markerWrites,1);assert.equal(marker.generation,enrollment.generation);assert.equal(remoteReads,2);
  assert.equal(await db.syncQueue.count(),0);
  console.log('XXII_MASTER_P0_ONE_ITEM_REAL_DEXIE_GATE_EXACT_ACK_AUTO_RECOVERY_UI_PASS');
 }finally{cleanup?.();}
};
