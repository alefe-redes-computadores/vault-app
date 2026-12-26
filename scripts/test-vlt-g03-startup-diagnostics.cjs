#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const srcPath = path.resolve(__dirname, '../lib/sync/startup-diagnostics.ts');
const source = fs.readFileSync(srcPath, 'utf8');
const transpiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

const mod = { exports: {} };
new Function('exports', 'require', 'module', transpiled)(mod.exports, require, mod);
const { classifyStartupError } = mod.exports;

const cases = [
  ['PGRST205: Could not find the table public.vault_members in the schema cache', 'schema', 'VLT-SCHEMA-01', true],
  ['42501: new row violates row-level security policy for table "persons"', 'authorization', 'VLT-AUTHZ-01', true],
  ['JWT expired (401)', 'auth', 'VLT-AUTH-01', false],
  ['VAULT_SETTINGS_LEDGER_GUARD: obsolete writer', 'provisioning', 'VLT-PROV-01', true],
  ['Failed to fetch: network timeout after 8000ms', 'connectivity', 'VLT-CONN-01', true],
  ['5 tabela(s) tiveram falha na leitura da nuvem.', 'initialization', 'VLT-INIT-01', true],
];

for (const [input, expectedCat, expectedCode, expectedRecoverable] of cases) {
  const result = classifyStartupError(input);
  assert.equal(result.category, expectedCat, `category mismatch for: ${input}`);
  assert.equal(result.code, expectedCode, `code mismatch for: ${input}`);
  assert.equal(result.recoverable, expectedRecoverable, `recoverable mismatch for: ${input}`);
  assert.ok(!result.guidance.includes('PGRST205'), 'guidance must not leak raw error codes');
  assert.ok(!result.guidance.includes('vault_members'), 'guidance must not leak internal table names');
}

console.log(`VLT_G03_STARTUP_DIAGNOSTICS_TEST=${cases.length}/${cases.length} PASS`);
