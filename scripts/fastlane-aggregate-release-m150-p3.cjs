#!/usr/bin/env node
'use strict';
// Run the canonical release matrix in collection mode and TypeScript even if
// either fails. The canonical gate owns the complete historical and GOLD lists.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const jobs = [
  {
    name: 'V63_V70_CANONICO',
    args: ['scripts/test-v63-release-gate.mjs'],
    env: { ...process.env, VAULT_V63_COLLECT_ALL: '1' },
  },
  {
    name: 'TSC',
    args: ['node_modules/typescript/bin/tsc', '--noEmit'],
    env: process.env,
  },
];

const outcomes = jobs.map(job => {
  console.log(`\n[VAULT Fast Lane] ${job.name}`);
  const result = spawnSync(process.execPath, job.args, { stdio: 'inherit', env: job.env });
  return { name: job.name, success: !result.error && result.status === 0 };
});
const failures = outcomes.filter(outcome => !outcome.success);
const lines = [
  `VAULT_FASTLANE_CANDIDATO=${process.env.GITHUB_SHA || 'LOCAL'}`,
  ...outcomes.map(outcome => `${outcome.name}=${outcome.success ? 'PASS' : 'FAIL'}`),
  `FALHAS=${failures.length}`,
  failures.length ? 'RESULTADO=BLOQUEADA_SEM_PUBLICACAO' : 'RESULTADO=GATE_INTEGRAL_APROVADO',
];
const report = process.env.VAULT_FASTLANE_REPORT || path.resolve('fastlane-diagnostico.txt');
fs.mkdirSync(path.dirname(report), { recursive: true });
fs.writeFileSync(report, lines.join('\n') + '\n');
console.log('\n' + lines.join('\n'));
if (failures.length) process.exitCode = 1;
