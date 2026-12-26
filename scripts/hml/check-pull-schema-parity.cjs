#!/usr/bin/env node
'use strict';
/**
 * Reconciles BOTH:
 *   1. Pull schema parity (lib/sync/pull.ts + CLINICAL_EXAM_TABLES_M1 = 70 tables)
 *   2. Full frontend Supabase consumer parity (all .from() tables = 77 + all .rpc() = 22)
 *      including explicit RPC classification (required_legacy vs conditional_*).
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const pullSrc = fs.readFileSync(path.join(ROOT, 'lib/sync/pull.ts'), 'utf8');
const m1Src = fs.readFileSync(path.join(ROOT, 'lib/clinical-exams-m1/types.ts'), 'utf8');

const RPC_CLASSIFICATION = {
  search_medication_catalog: 'required_legacy',
  vault_macro02_read_enrollment_r5: 'required_legacy',
  vault_rx04_update_document: 'required_legacy',
  vault_rx04_delete_document: 'required_legacy',
  vault_macro02_active_snapshot_r5: 'conditional_macro02_gen2',
  vault_macro02_commit_atomic_r5: 'conditional_macro02_gen2',
  vault_macro02_commit_compound_r6: 'conditional_macro02_gen2',
  vault_macro02_commit_metadata_r5: 'conditional_macro02_gen2',
  vault_macro02_read_active_receipts_r7: 'conditional_macro02_gen2',
  vault_macro02_read_dose_receipts: 'conditional_macro02_gen2',
  vault_macro02_read_legacy_evidence_r8: 'conditional_macro02_gen2',
  vault_macro02_read_stock_count_v51: 'conditional_macro02_gen2',
  vault_macro02_reconcile_legacy_r8: 'conditional_macro02_gen2',
  vault_macro02_rx04_contract_v1: 'conditional_macro02_gen2',
  vault_macro02_cutover_snapshot_lab: 'conditional_lab',
  vault_set_treatment_visual_r04: 'conditional_visual_cas',
  vault_hc_canonical_snapshot: 'conditional_no_canonical_migration',
  vault_hc_review_apply: 'conditional_no_canonical_migration',
  vault_hc_review_heads: 'conditional_no_canonical_migration',
  vault_hc_review_read: 'conditional_no_canonical_migration',
  vault_vital_meal_f2_review: 'conditional_no_canonical_migration',
  vault_vital_recipe_f2_review: 'conditional_no_canonical_migration',
};

function walkSourceFiles(dirs) {
  const files = [];
  for (const dir of dirs) {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) continue;
    const stack = [abs];
    while (stack.length > 0) {
      const cur = stack.pop();
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === 'node_modules' || entry.name === '.next') continue;
          stack.push(full);
        } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
          files.push(full);
        }
      }
    }
  }
  return files;
}

function extractRequiredPullTables() {
  const tables = new Set();
  for (const m of pullSrc.matchAll(/\.from\(\s*["'`]([a-z0-9_]+)["'`]\s*\)/gi)) {
    tables.add(m[1].toLowerCase());
  }
  const m1Block = /CLINICAL_EXAM_TABLES_M1\s*=\s*\[([\s\S]*?)\]/.exec(m1Src);
  if (m1Block) {
    for (const m of m1Block[1].matchAll(/["']([a-z0-9_]+)["']/g)) {
      tables.add(m[1].toLowerCase());
    }
  }
  return [...tables].sort();
}

function extractAllFrontendTablesAndRpcs() {
  const tables = new Set();
  const rpcs = new Map();
  for (const file of walkSourceFiles(['lib', 'hooks', 'components', 'app'])) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/\.from\(\s*["'`]([a-z0-9_]+)["'`]\s*\)/gi)) {
      tables.add(m[1].toLowerCase());
    }
    for (const m of text.matchAll(/\.rpc\s*(?:<[^>]*>)?\s*\(\s*["'`]([a-z0-9_]+)["'`]\s*(?:,\s*\{([^}]*)\})?/gs)) {
      const fn = m[1];
      const body = m[2] || '';
      const keys = [...body.matchAll(/([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g)].map((k) => k[1]);
      if (!rpcs.has(fn)) rpcs.set(fn, new Set());
      for (const k of keys) rpcs.get(fn).add(k);
    }
  }
  const pullSet = new Set(extractRequiredPullTables());
  const allTables = [...tables].sort();
  const nonPullTables = allTables.filter((t) => !pullSet.has(t));
  const rpcSummary = [...rpcs.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, args]) => ({
      name,
      classification: RPC_CLASSIFICATION[name] || 'unclassified',
      params: [...args].sort(),
    }));
  return { allTables, nonPullTables, rpcSummary };
}

function checkParity(existingTables) {
  const required = extractRequiredPullTables();
  const have = new Set(existingTables.map((t) => t.toLowerCase()));
  const missing = required.filter((t) => !have.has(t));
  return { requiredCount: required.length, missing, required };
}

if (require.main === module) {
  const invArg = process.argv[2];
  if (!invArg) {
    const pullTables = extractRequiredPullTables();
    const { allTables, nonPullTables, rpcSummary } = extractAllFrontendTablesAndRpcs();
    const unclassified = rpcSummary.filter((r) => r.classification === 'unclassified');
    console.log(
      JSON.stringify(
        {
          pull_tables_count: pullTables.length,
          frontend_tables_count: allTables.length,
          non_pull_tables_delta: nonPullTables,
          rpcs_count: rpcSummary.length,
          required_legacy_rpcs: rpcSummary.filter((r) => r.classification === 'required_legacy').map((r) => r.name),
          unclassified_rpcs: unclassified.map((r) => r.name),
          rpcs: rpcSummary,
        },
        null,
        2
      )
    );
    if (unclassified.length > 0) process.exit(1);
    process.exit(0);
  }
  const existing = JSON.parse(fs.readFileSync(invArg, 'utf8'));
  const result = checkParity(Array.isArray(existing) ? existing : existing.tables || []);
  if (result.missing.length > 0) {
    console.error(`PULL_SCHEMA_PARITY=FAIL missing=${result.missing.join(',')}`);
    process.exit(1);
  }
  console.log(`PULL_SCHEMA_PARITY=PASS required=${result.requiredCount}/${result.requiredCount}`);
}

module.exports = { extractRequiredPullTables, extractAllFrontendTablesAndRpcs, checkParity, RPC_CLASSIFICATION };
