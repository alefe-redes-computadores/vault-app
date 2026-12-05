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
  const served = [];
  const server = createServer((request, response) => {
    const table = new URL(request.url, 'http://localhost').pathname.split('/').at(-1);
    served.push(table);
    if (table === 'health_profiles' && hanging) {
      hangReads++;
      response.on('close', () => { hangClosed = true; });
      return;
    }
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(table === 'health_profiles' ? [
      { id: 'existing', user_id: account, person_id: 'p', marker: 'remote' },
      { id: 'new', user_id: account, person_id: 'p', marker: 'remote' },
    ] : table === 'persons' ? [{ id: 'profile', user_id: account, name: 'Synthetic profile', is_default: true }] : []));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const supabase = createClient('http://127.0.0.1:' + server.address().port, 'synthetic-only', {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  supabase.auth.getUser = async () => ({ data: { user: { id: account } }, error: null });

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
  } finally {
    server.closeAllConnections();
    server.close();
    await db.delete();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
