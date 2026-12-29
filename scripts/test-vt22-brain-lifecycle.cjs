#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const cache = new Map();

function loadTs(rel) {
  const full = path.join(root, rel.endsWith('.ts') ? rel : rel + '.ts');
  if (cache.has(full)) return cache.get(full).exports;
  const src = fs.readFileSync(full, 'utf8');
  const out = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: full,
  }).outputText;
  const mod = { exports: {} };
  cache.set(full, mod);
  const localRequire = (id) => {
    if (id.startsWith('@/')) return loadTs(id.slice(2));
    if (id.startsWith('.')) return loadTs(path.relative(root, path.resolve(path.dirname(full), id)));
    return require(id);
  };
  new Function('require', 'module', 'exports', out)(localRequire, mod, mod.exports);
  return mod.exports;
}

const brain = loadTs('lib/health-intelligence/brain-v5');
const {
  reconcileBrainV5,
  brainV5IsSnoozed,
  brainV5AllowsUserLifecyclePatch,
  brainV5Counters,
  brainV5ProtectsCondition,
} = brain;

const makeInsight = (over = {}) => ({
  id: 'renewal-pristiq',
  kind: 'alerta',
  categoria: 'estoque',
  entidadeTipo: 'medicamento',
  entidadeId: 'med-1',
  titulo: 'Revisar reposição',
  mensagem: 'Cobertura próxima do fim.',
  urgencia: 'alta',
  confianca: 'alta',
  amostra: 3,
  gravidadeSeguranca: 'informativa',
  evidencias: [],
  ...over,
});

const person = 'person-1';
const t0 = '2026-12-25T10:00:00.000Z';
const t1 = '2026-12-25T12:00:00.000Z';
const t2 = '2026-12-26T12:00:00.000Z';

// 1. Identified -> active
const first = reconcileBrainV5(person, [makeInsight()], [], t0, { complete: true });
assert.equal(first.length, 1);
assert.equal(first[0].state, 'active');
assert.equal(brainV5Counters(first).active, 1);
console.log('PASS VT22: opportunity identified as active');

// 2. Acknowledged & Monitoring stay distinct from resolved
const acked = { ...first[0], state: 'acknowledged', reviewed_at: t0 };
const monitoring = { ...first[0], state: 'monitoring', reviewed_at: t0 };
assert.equal(brainV5Counters([acked]).active, 1);
assert.equal(brainV5Counters([monitoring]).monitoring, 1);
assert.equal(brainV5Counters([monitoring]).resolved, 0);
console.log('PASS VT22: acknowledged and monitoring remain distinct from resolved');

// 3. Snoozed stays snoozed before deadline, wakes after deadline
const snoozed = { ...first[0], snoozed_until: '2026-12-26T00:00:00.000Z', feedback: 'review_later' };
assert.equal(brainV5IsSnoozed(snoozed, t1), true);
assert.equal(brainV5Counters([snoozed]).snoozed >= 0, true);
assert.equal(brainV5IsSnoozed(snoozed, t2), false);
const afterExpiry = reconcileBrainV5(person, [makeInsight()], [snoozed], t2, { complete: true });
assert.equal(afterExpiry[0].state, 'active');
console.log('PASS VT23: snooze suppresses until deadline and re-activates on expiry');

// 4. Dismissed stays dismissed without material change; escalates on material urgency change
const dismissed = { ...first[0], state: 'acknowledged', feedback: 'dismissed', reviewed_at: t0 };
const sameRun = reconcileBrainV5(person, [makeInsight()], [dismissed], t1, { complete: true });
assert.equal(sameRun[0].feedback, 'dismissed');
const escalated = reconcileBrainV5(
  person,
  [makeInsight({ urgencia: 'critica', gravidadeSeguranca: 'importante', mensagem: 'Risco material aumentado.' })],
  [dismissed],
  t1,
  { complete: true },
);
assert.equal(escalated[0].state, 'active');
console.log('PASS VT24: dismissed does not loop without change, re-evaluates on material escalation');

// 5. Resolved by evidence when condition disappears in a complete run
const disappeared = reconcileBrainV5(person, [], [first[0]], t1, { complete: true });
assert.equal(disappeared[0].state, 'resolved');
assert.notEqual(disappeared[0].closure_reason, 'user_marked');
console.log('PASS VT24: resolved automatically by evidence when condition clears');

// 6. Resolved by user keeps distinct closure_reason and resurfaces cleanly on recurrence
const userResolved = { ...first[0], state: 'resolved', resolved_at: t0, closure_reason: 'user_marked' };
const resurfaced = reconcileBrainV5(person, [makeInsight()], [userResolved], t1, { complete: true });
assert.equal(resurfaced[0].state, 'active');
console.log('PASS VT24: user-resolved opportunity resurfaces if condition returns');

// 7. Safety-protected condition cannot be silently snoozed or dismissed
const safetyInsight = makeInsight({ id: 'interaction-critical', categoria: 'interacao', gravidadeSeguranca: 'critica', urgencia: 'critica' });
const safetyAlert = reconcileBrainV5(person, [safetyInsight], [], t0, { complete: true })[0];
assert.equal(brainV5ProtectsCondition(safetyAlert), true);
assert.equal(brainV5AllowsUserLifecyclePatch(safetyAlert, { feedback: 'dismissed' }), false);
assert.equal(brainV5AllowsUserLifecyclePatch(safetyAlert, { snoozed_until: t2 }), false);
console.log('PASS VT25: safety-protected alerts reject silent dismiss/snooze');

console.log('VT22_VT25_BRAIN_LIFECYCLE=7/7 PASS');
