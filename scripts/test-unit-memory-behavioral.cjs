#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const srcPath = path.join(root, 'lib/sync/unit-memory.ts');
const tsSource = fs.readFileSync(srcPath, 'utf8');
const transpiled = ts.transpileModule(tsSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
    esModuleInterop: true,
  },
  fileName: srcPath,
}).outputText;

function createHarness({ userId = 'u1', meds = [], queue = [], pendingEntries = [], saveImpl }) {
  const cleared = [];
  const saved = [];
  const medMap = new Map(meds.map((m) => [m.id, m]));
  const mocks = {
    '@/lib/db': {
      db: {
        syncQueue: { toArray: async () => queue },
        medicamentos: { get: async (id) => medMap.get(id) },
      },
    },
    '@/lib/supabase/local-auth': {
      getLocalFirstAuthUser: async () => ({ data: { user: userId ? { id: userId } : null } }),
    },
    '@/lib/repositories/medicamentos': {
      medicamentosRepository: {
        saveHabitualDoseUnit: async (id, personId, pres, unit, enqueue) => {
          if (saveImpl) return saveImpl(id, personId, pres, unit, enqueue);
          saved.push({ id, personId, pres, unit, enqueue });
        },
      },
    },
    '@/lib/dose-premium/atomic-envelope': {
      medicationPending: (q, scope) =>
        q.filter(
          (item) =>
            item.user_id === scope.user_id &&
            item.person_id === scope.person_id &&
            item.medicationId === scope.medicationId
        ),
    },
    '@/lib/dose-premium/home-review': {
      administrationPresentation: (med) => [med.forma_farmaceutica || '', med.concentracao || ''],
      sameAdministrationPresentation: (a, b) => a[0] === b[0] && a[1] === b[1],
      readPendingHabitualUnitSync: (uid, pid) =>
        pendingEntries.filter((e) => e.user_id === uid && (!pid || e.person_id === pid)),
      clearPendingHabitualUnitSync: (medId, uid, pid) => {
        cleared.push({ medId, uid, pid });
      },
    },
  };

  const moduleObj = { exports: {} };
  const sandbox = {
    module: moduleObj,
    exports: moduleObj.exports,
    require: (spec) => {
      if (mocks[spec]) return mocks[spec];
      throw new Error(`Unexpected import: ${spec}`);
    },
    window: { localStorage: {} },
    console,
    Promise,
  };
  vm.runInNewContext(transpiled, sandbox, { filename: 'unit-memory.js' });
  return { flush: moduleObj.exports.flushPendingHabitualUnitSync, saved, cleared };
}

(async () => {
  // 1. Defers flush while coupled atomic dose/stock op is pending in syncQueue
  {
    const h = createHarness({
      meds: [{ id: 'm1', user_id: 'u1', person_id: 'p1', forma_farmaceutica: 'comprimido', concentracao: '50mg' }],
      queue: [{ user_id: 'u1', person_id: 'p1', medicationId: 'm1' }],
      pendingEntries: [{ medicamento_id: 'm1', user_id: 'u1', person_id: 'p1', presentation: ['comprimido', '50mg'], unit: 'comprimido' }],
    });
    await h.flush('u1', 'p1');
    assert.equal(h.saved.length, 0, 'Must defer while atomic op is pending');
    assert.equal(h.cleared.length, 0, 'Must keep pending entry while deferred');
  }

  // 2. Persists canonically and clears pending entry once queue is clear
  {
    const h = createHarness({
      meds: [{ id: 'm1', user_id: 'u1', person_id: 'p1', forma_farmaceutica: 'comprimido', concentracao: '50mg' }],
      queue: [],
      pendingEntries: [{ medicamento_id: 'm1', user_id: 'u1', person_id: 'p1', presentation: ['comprimido', '50mg'], unit: 'comprimido' }],
    });
    await h.flush('u1', 'p1');
    assert.equal(h.saved.length, 1);
    assert.deepEqual(h.saved[0], {
      id: 'm1',
      personId: 'p1',
      pres: ['comprimido', '50mg'],
      unit: 'comprimido',
      enqueue: true,
    });
    assert.equal(h.cleared.length, 1);
  }

  // 3. Preserves explicit null (removed habitual unit) without overwriting
  {
    const h = createHarness({
      meds: [{
        id: 'm1', user_id: 'u1', person_id: 'p1',
        forma_farmaceutica: 'comprimido', concentracao: '50mg',
        contexto_clinico_m1: { dose_habitual_r02: null },
      }],
      queue: [],
      pendingEntries: [{ medicamento_id: 'm1', user_id: 'u1', person_id: 'p1', presentation: ['comprimido', '50mg'], unit: 'comprimido' }],
    });
    await h.flush('u1', 'p1');
    assert.equal(h.saved.length, 0, 'Must never overwrite explicit null');
    assert.equal(h.cleared.length, 1, 'Must clear stale hint when canonical field already exists');
  }

  // 4. Invalidates & clears on presentation change
  {
    const h = createHarness({
      meds: [{ id: 'm1', user_id: 'u1', person_id: 'p1', forma_farmaceutica: 'gota', concentracao: '20mg/ml' }],
      queue: [],
      pendingEntries: [{ medicamento_id: 'm1', user_id: 'u1', person_id: 'p1', presentation: ['comprimido', '50mg'], unit: 'comprimido' }],
    });
    await h.flush('u1', 'p1');
    assert.equal(h.saved.length, 0, 'Must not apply unit across different presentations');
    assert.equal(h.cleared.length, 1);
  }

  // 5. Cross-person / cross-user isolation
  {
    const h = createHarness({
      meds: [{ id: 'm1', user_id: 'u1', person_id: 'p2', forma_farmaceutica: 'comprimido', concentracao: '50mg' }],
      queue: [],
      pendingEntries: [{ medicamento_id: 'm1', user_id: 'u1', person_id: 'p1', presentation: ['comprimido', '50mg'], unit: 'comprimido' }],
    });
    await h.flush('u1', 'p1');
    assert.equal(h.saved.length, 0, 'Must isolate across persons');
    assert.equal(h.cleared.length, 1);
  }

  // 6. Keeps pending entry for retry when repository throws
  {
    const h = createHarness({
      meds: [{ id: 'm1', user_id: 'u1', person_id: 'p1', forma_farmaceutica: 'comprimido', concentracao: '50mg' }],
      queue: [],
      pendingEntries: [{ medicamento_id: 'm1', user_id: 'u1', person_id: 'p1', presentation: ['comprimido', '50mg'], unit: 'comprimido' }],
      saveImpl: async () => { throw new Error('transient'); },
    });
    await h.flush('u1', 'p1');
    assert.equal(h.cleared.length, 0, 'Must retain pending entry when save fails');
  }

  console.log('UNIT_MEMORY_BEHAVIORAL_TEST=6/6 PASS');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
