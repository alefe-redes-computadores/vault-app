'use strict';
const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const ts = require('typescript');
const { createClient } = require('@supabase/supabase-js');
require('fake-indexeddb/auto');
const Dexie = require('dexie').default;
const account = 'synthetic-provider-account';
const pullFile = 'lib/sync/pull.ts';
const pullSource = fs.readFileSync(pullFile, 'utf8');
const providerSource = fs.readFileSync('components/Providers.tsx', 'utf8');

function transpile(text) {
  return ts.transpileModule(text, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
}

function moduleLoader(overrides) {
  const modules = new Map();
  function load(filename) {
    if (modules.has(filename)) return modules.get(filename).exports;
    const unit = { exports: {} };
    modules.set(filename, unit);
    new Function('require', 'module', 'exports', transpile(fs.readFileSync(filename, 'utf8')))(
      specifier => {
        if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
        if (specifier.startsWith('@/')) return load(specifier.slice(2) + '.ts');
        if (specifier.startsWith('.')) return load(path.join(path.dirname(filename), specifier) + '.ts');
        return require(specifier);
      },
      unit, unit.exports
    );
    return unit.exports;
  }
  return load;
}

(async () => {
  let hanging = true;
  let hangReads = 0;
  let hangClosed = false;
  let additional = new Map();
  let responseCounts = new Map();
  let transientResponses = new Map();
  let beforeReply = async () => {};
  const listeners = new Set();
  const emit=(event,uid)=>listeners.forEach(fn=>fn(event,uid?{user:{id:uid}}:null));
  const served = [];
  const server = createServer(async (request, response) => {
    const table = new URL(request.url, 'http://localhost').pathname.split('/').at(-1);
    served.push(table);
    if (table === 'health_profiles' && hanging) {
      hangReads++;
      response.on('close', () => { hangClosed = true; });
      return;
    }
    await beforeReply(table);
    response.setHeader('Content-Type', 'application/json');
    const failures=transientResponses.get(table);
    if(failures?.length){
      response.statusCode=failures.shift();
      response.end(JSON.stringify({code:'QA_HTTP_'+response.statusCode,message:'Synthetic gateway refusal'}));
      return;
    }
    const rows=additional.has(table)?additional.get(table):table === 'health_profiles' ? [
      { id: 'existing', user_id: account, person_id: 'p', marker: 'remote' },
      { id: 'new', user_id: account, person_id: 'p', marker: 'remote' },
    ] : table === 'persons' ? [{ id: 'profile', user_id: account, name: 'Synthetic profile', is_default: true }] : [];
    if(request.headers.prefer?.includes('count=exact')){
      const count=responseCounts.has(table)?responseCounts.get(table):rows.length;
      if(count!==null)response.setHeader('Content-Range',rows.length?`0-${rows.length-1}/${count}`:`*/${count}`);
      if(count>rows.length)response.statusCode=206;
    }
    response.end(JSON.stringify(rows));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const supabase = createClient('http://127.0.0.1:' + server.address().port, 'synthetic-only', {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  supabase.auth.getUser = async () => ({ data: { user: { id: account } }, error: null });
  supabase.auth.onAuthStateChange=fn=>{listeners.add(fn);return {data:{subscription:{unsubscribe:()=>listeners.delete(fn)}}};};

  const db = new Dexie('vault-provider-recovery-' + crypto.randomUUID());
  const stores = Object.fromEntries([...pullSource.matchAll(/\bdb\.([a-z]\w*)/gi)]
    .map(match => match[1]).filter(name => name !== 'transaction')
    .map(name => [name, 'id,user_id,person_id,medicamento_id,chave']));
  db.version(1).stores(stores);
  try {
    const queued = { id: 'queue', table: 'health_profiles', operation: 'update', payload: { id: 'existing', user_id: account } };
    const local = { id: 'existing', user_id: account, person_id: 'p', marker: 'local', synced: false };
    await db.syncQueue.add(queued);
    await db.health_profiles.add(local);
    const load = moduleLoader({
      '@/lib/db': { db },
      '@/lib/supabase/client': { supabase },
      '@/lib/vital-runtime/canonical': { pullCanonicalVital: async () => {} },
      '@/lib/sync/macro02-dose-receipts': { readMacro02DoseReceipts: async () => new Map() },
    });
    const { pullAllData } = load(pullFile);
    const { runVaultPullSingleFlight } = load('lib/sync/coordinator.ts');

    const start = providerSource.indexOf('  // INITIAL PULL');
    const end = providerSource.indexOf('  // PUSH QUEUE AFTER PULL', start);
    assert(start !== -1 && end > start);
    const effect = providerSource.slice(start, end);
    const phases = [];
    const slowOwners = [];
    const hasPulledRef = { current: false };
    let done = null;
    let error = null;
    let finish;
    let backgroundResolve;
    const background = new Promise(resolve => { backgroundResolve = resolve; });
    const run = new Function(
      'useEffect', 'user', 'loading', 'isOnline', 'ownedPersonCount', 'isPullDone', 'pullAttempt', 'hasPulledRef',
      'pullUserRef', 'window', 'runVaultPullSingleFlight', 'pullAllData', 'getPullFailureMessage',
      'setPullError', 'setVaultSyncRuntime', 'setIsPullDone', 'setSlowPullOwner', transpile(effect)
    );
    const runEffect = attempt => {
      const completion = new Promise(resolve => { finish = resolve; });
      run(callback => callback(), { id: account }, false, true, 1, false, attempt, hasPulledRef,
        { current: account }, { setTimeout, clearTimeout }, runVaultPullSingleFlight, pullAllData, () => null,
        message => { error = message; }, state => {
          phases.push(state.phase);
          if (state.phase === 'background') backgroundResolve();
          if (state.phase === 'error') finish('error');
        }, id => { done = id; finish('done'); }, owner => { slowOwners.push(owner); });
      return completion;
    };
    const timeout = delay(25_000, 'test timeout', { ref: false });
    const first = runEffect(0);
    assert.equal(await Promise.race([background.then(() => 'background'), timeout]), 'background');
    assert.equal(done, null);
    assert.equal(error, null);
    assert.equal(hangClosed, false);
    assert.equal(slowOwners.at(-1), account, 'Slow state belongs only to the current owner');
    assert.equal((await db.persons.get('profile'))?.user_id, account, 'Owner profile imported before unrelated hanging read completes');
    assert.equal((await db.persons.get('profile'))?.isDefault, true);
    assert.equal(served.filter(table => table === 'persons').length, 1, 'Priority does not duplicate profile query');
    assert.equal(await Promise.race([first, timeout]), 'error');
    assert.equal(hangClosed, true);
    assert.equal(hangReads, 1);
    assert.match(error, /Tempo limite/);
    assert.equal(hasPulledRef.current, false);
    assert.equal(slowOwners.at(-1), null, 'Slow state cleared after failure');
    assert.deepEqual(await db.syncQueue.toArray(), [queued]);
    assert.deepEqual(await db.health_profiles.get(local.id), local);

    hanging = false;
    assert.equal(await Promise.race([runEffect(1), timeout]), 'done');
    assert.equal(done, account);
    assert.equal(error, null);
    await pullAllData(account);
    assert.equal(slowOwners.at(-1), null, 'Slow state cleared after successful retry');
    assert.deepEqual(await db.health_profiles.get(local.id), local);
    assert.equal((await db.health_profiles.get('new')).marker, 'remote');
    assert.equal(await db.health_profiles.count(), 2);
    assert.deepEqual(await db.syncQueue.toArray(), [queued]);
    assert(served.length > 3);
    assert.deepEqual(phases, ['pulling', 'background', 'error', 'pulling']);
    console.log('PROVIDER_RECOVERY_PASS: real effect and pull, background, HTTP abort, retry, queue and idempotent Dexie merge');
    assert.equal(listeners.size,0);
    // RLS-bound relations may arrive late. Synthetic wrong-account and wrong-
    // person rows must never mutate a local historical projection.
    const own=(id,person_id='p')=>({id,user_id:account,person_id,synced:true,updated_at:'2026-11-25T10:00:00Z'});
    const exam=id=>({...own(id),tratamento_ids:['old'],cid_ids:['old-cid']});
    await db.exames.bulkPut([exam('good'),exam('racing'),exam('cross-person'),{...exam('foreign'),user_id:'foreign'}, {...exam('unsynced'),synced:false}]);
    await db.tratamentos.bulkPut([{...own('t'),cid_ids:['old-cid']},own('t-other','other'),{...own('t-foreign'),user_id:'foreign'}]);
    await db.cids.bulkPut([own('cid'),own('cid-other','other')]);
    additional=new Map([
      ['exame_tratamentos',[{exame_id:'good',tratamento_id:'t'},{exame_id:'racing',tratamento_id:'t'},{exame_id:'cross-person',tratamento_id:'t-other'},{exame_id:'foreign',tratamento_id:'t'},{exame_id:'unsynced',tratamento_id:'t'}]],
      ['exame_cids',[{exame_id:'good',cid_id:'cid'},{exame_id:'cross-person',cid_id:'cid-other'},{exame_id:'foreign',cid_id:'cid'}]],
      ['tratamento_cids',[{tratamento_id:'t',cid_id:'cid'},{tratamento_id:'t-foreign',cid_id:'cid'}]],
    ]);
    beforeReply=async table=>{if(table==='exame_tratamentos')await db.syncQueue.put({id:'late',table:'exames',chave:'exames:racing',operation:'update',payload:{id:'racing',user_id:account}});};
    await pullAllData(account);
    assert.deepEqual((await db.exames.get('good')).tratamento_ids,['t']);
    assert.deepEqual((await db.exames.get('good')).cid_ids,['cid']);
    assert.deepEqual((await db.tratamentos.get('t')).cid_ids,['cid']);
    for(const id of ['racing','cross-person','foreign','unsynced'])assert.deepEqual((await db.exames.get(id)).tratamento_ids,['old']);
    assert.deepEqual((await db.exames.get('cross-person')).cid_ids,['old-cid']);
    assert.equal(await db.syncQueue.count(),2);
    console.log('XVIII_HISTORICAL_RELATION_SCOPE_AND_FRESH_QUEUE_PASS');
    // Sign out and return to the original identity while an actual HTTP read
    // is in flight. A late result must not regain authority.
    additional.set('health_profiles',[{id:'late-remote',user_id:account,person_id:'p',marker:'late'}]);
    let switched=false;
    beforeReply=async table=>{if(table==='health_profiles'&&!switched){switched=true;emit('SIGNED_OUT',null);emit('SIGNED_IN',account);}};
    await assert.rejects(pullAllData(account),/Conta alterada/);
    assert.equal(await db.health_profiles.get('late-remote'),undefined);
    assert.equal(listeners.size,0);
    beforeReply=async()=>{};
    await pullAllData(account);
    assert.equal((await db.health_profiles.get('late-remote')).marker,'late');
    assert.equal(listeners.size,0);
    console.log('XVIII_FULL_PULL_SESSION_INVALIDATION_AND_RETRY_PASS');
    // Use real Dexie updating hooks to invalidate the session while a write
    // has entered IndexedDB, not merely before the HTTP response is returned.
    additional = new Map([['exame_tratamentos',[{exame_id:'good',tratamento_id:'t'}]]]);
    await db.exames.update('good',{tratamento_ids:['original-before-rollback']});
    const beforeExam=await db.exames.get('good');
    const beforeQueue=await db.syncQueue.toArray();
    let invalidatedInsideWrite=false;
    const rotateDuringUpdate=(changes,id)=>{
      if(id==='good'&&Object.hasOwn(changes,'tratamento_ids')){
        invalidatedInsideWrite=true;
        emit('SIGNED_OUT',null);
        emit('SIGNED_IN',account);
      }
    };
    db.exames.hook('updating',rotateDuringUpdate);
    try {await assert.rejects(pullAllData(account),/Conta alterada/);}
    finally {db.exames.hook('updating').unsubscribe(rotateDuringUpdate);}
    assert.equal(invalidatedInsideWrite,true);
    assert.deepEqual(await db.exames.get('good'),beforeExam);
    assert.deepEqual(await db.syncQueue.toArray(),beforeQueue);
    assert.equal(listeners.size,0);
    await pullAllData(account);
    assert.deepEqual((await db.exames.get('good')).tratamento_ids,['t']);
    assert.equal(listeners.size,0);
    console.log('XVIII_HISTORICAL_RELATION_TRANSACTION_ROLLBACK_AND_RETRY_PASS');
    // Exact PostgREST count, not length heuristics: test cap below 900,
    // unavailable count, malformed target, duplicate edge and recovery.
    const beforeIncomplete=await db.exames.get('good');
    const beforeIncompleteQueue=await db.syncQueue.toArray();
    await db.tratamentos.put(own('t-second'));
    const cases=[
      {rows:[{exame_id:'good',tratamento_id:'t-second'}],count:2},
      {rows:[{exame_id:'good',tratamento_id:'t-second'}],count:null},
      {rows:[{exame_id:'good',tratamento_id:'t-second'},{exame_id:'good',tratamento_id:null}],count:2},
      {rows:[{exame_id:'good',tratamento_id:'t-second'},{exame_id:'good',tratamento_id:'t-second'}],count:2},
    ];
    for(const c of cases){
      additional=new Map([['exame_tratamentos',c.rows]]);
      responseCounts=new Map([['exame_tratamentos',c.count]]);
      await pullAllData(account);
      assert.deepEqual(await db.exames.get('good'),beforeIncomplete);
      assert.deepEqual(await db.syncQueue.toArray(),beforeIncompleteQueue);
      assert.equal(listeners.size,0);
      assert.equal(load('lib/sync/diagnostics.ts').getPullDiagnostics().incomplete,true);
    }
    responseCounts.clear();
    additional=new Map([['exame_tratamentos',[{exame_id:'good',tratamento_id:'t'},{exame_id:'good',tratamento_id:'t-second'}]]]);
    await pullAllData(account);
    assert.deepEqual((await db.exames.get('good')).tratamento_ids,['t','t-second']);
    assert.deepEqual(await db.syncQueue.toArray(),beforeIncompleteQueue);
    assert.equal(listeners.size,0);
    console.log('XVIII_RELATION_COMPLETENESS_AND_RETRY_PASS=5');
    // Local edit and ACK completed during a remote read: the queue alone
    // cannot prove this older response is still authoritative.
    const ackedExam={...await db.exames.get('good'),tratamento_ids:['t-second'],updated_at:'2026-11-26T10:00:00Z',synced:true};
    additional=new Map([['exame_tratamentos',[{exame_id:'good',tratamento_id:'t'}]]]);
    let acked=false;
    beforeReply=async table=>{if(table==='exame_tratamentos'&&!acked){
      acked=true;
      await db.transaction('rw',[db.exames,db.syncQueue],async()=>{
        await db.exames.put({...ackedExam,synced:false});
        await db.syncQueue.add({id:'ack-race',table:'exames',operation:'update',payload:{id:'good',user_id:account}});
      });
      await db.transaction('rw',[db.exames,db.syncQueue],async()=>{
        await db.exames.put(ackedExam);await db.syncQueue.delete('ack-race');
      });
    }};
    await pullAllData(account);
    assert.equal(acked,true);
    assert.deepEqual(await db.exames.get('good'),ackedExam,'ACKED_EDIT_MUST_SURVIVE_DELAYED_RELATION');
    assert.equal(load('lib/sync/diagnostics.ts').getPullDiagnostics().incomplete,true);
    assert.deepEqual(await db.syncQueue.toArray(),beforeIncompleteQueue);
    beforeReply=async()=>{};
    additional=new Map([['exame_tratamentos',[{exame_id:'good',tratamento_id:'t-second'}]]]);
    await pullAllData(account);
    assert.deepEqual(await db.exames.get('good'),ackedExam);
    console.log('XVIII_ACKED_EDIT_PRESERVED_AND_RECONCILED_PASS');
    const medication={...own('med'),tratamento_ids:['t-second']};
    await db.medicamentos.put(medication);
    for(const id of ['t-other','t-foreign','not-present']){
      additional=new Map([['medicamento_tratamentos',[{medicamento_id:'med',tratamento_id:id}]]]);
      await pullAllData(account);
      assert.deepEqual(await db.medicamentos.get('med'),medication);
      assert.equal(load('lib/sync/diagnostics.ts').getPullDiagnostics().incomplete,true);
    }
    const ackedMed={...medication,tratamento_ids:['t'],updated_at:'2026-11-26T10:00:00Z'};
    additional=new Map([['medicamento_tratamentos',[{medicamento_id:'med',tratamento_id:'t-second'},{medicamento_id:'med',tratamento_id:'t'}]]]);
    let medAcked=false;
    beforeReply=async table=>{if(table==='medicamento_tratamentos'&&!medAcked){
      medAcked=true;await db.transaction('rw',[db.medicamentos,db.syncQueue],async()=>{
        await db.medicamentos.put({...ackedMed,synced:false});
        await db.syncQueue.add({id:'med-ack-race',table:'medicamentos',operation:'update',payload:{id:'med',user_id:account}});
      });
      await db.transaction('rw',[db.medicamentos,db.syncQueue],async()=>{
        await db.medicamentos.put(ackedMed);await db.syncQueue.delete('med-ack-race');
      });
    }};
    await pullAllData(account);
    assert.equal(medAcked,true);
    assert.deepEqual(await db.medicamentos.get('med'),ackedMed);
    assert.equal(load('lib/sync/diagnostics.ts').getPullDiagnostics().incomplete,true);
    beforeReply=async()=>{};
    additional=new Map([['medicamento_tratamentos',[{medicamento_id:'med',tratamento_id:'t'},{medicamento_id:'med',tratamento_id:'t-second'}]]]);
    await pullAllData(account);
    assert.deepEqual((await db.medicamentos.get('med')).tratamento_ids,['t','t-second']);
    assert.deepEqual(await db.syncQueue.toArray(),beforeIncompleteQueue);
    console.log('XVIII_M105_TARGET_AND_ACKED_EDIT_GUARD_PASS=5');
    additional.set('health_devices',[{...own('device-recovery'),marker:'remote'}]);
    transientResponses=new Map([['health_devices',[502]]]);
    let gatewayReadStart=served.length;
    await pullAllData(account);
    assert.equal(served.slice(gatewayReadStart).filter(x=>x==='health_devices').length,2);
    assert.equal((await db.health_devices.get('device-recovery')).marker,'remote');
    assert.equal(load('lib/sync/diagnostics.ts').getPullDiagnostics().incomplete,false);
    additional.set('health_devices',[{...own('device-should-not-appear'),marker:'remote'}]);
    transientResponses=new Map([['health_devices',[502,502,502]]]);
    gatewayReadStart=served.length;
    await pullAllData(account);
    assert.equal(served.slice(gatewayReadStart).filter(x=>x==='health_devices').length,2);
    assert.equal(await db.health_devices.get('device-should-not-appear'),undefined);
    assert.equal(load('lib/sync/diagnostics.ts').getPullDiagnostics().incomplete,true);
    transientResponses=new Map([['health_devices',[403]]]);
    gatewayReadStart=served.length;
    await pullAllData(account);
    assert.equal(served.slice(gatewayReadStart).filter(x=>x==='health_devices').length,1);
    assert.equal(load('lib/sync/diagnostics.ts').getPullDiagnostics().incomplete,true);
    assert.deepEqual(await db.syncQueue.toArray(),beforeIncompleteQueue);
    assert.equal(listeners.size,0);
    console.log('XVIII_SILENT_READ_RECOVERY_BOUNDED_PASS=3');
  } finally {
    server.closeAllConnections();
    server.close();
    await db.delete();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
