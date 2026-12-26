#!/usr/bin/env node
'use strict';
/**
 * Extracts every Supabase table referenced by lib/sync/pull.ts (single-line,
 * multiline, and dynamic CLINICAL_EXAM_TABLES_M1) and compares it against an
 * expected table inventory JSON (or stdin / file).
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const pullSrc = fs.readFileSync(path.join(ROOT, 'lib/sync/pull.ts'), 'utf8');
const m1Src = fs.readFileSync(path.join(ROOT, 'lib/clinical-exams-m1/types.ts'), 'utf8');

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

function checkParity(existingTables) {
  const required = extractRequiredPullTables();
  const have = new Set(existingTables.map((t) => t.toLowerCase()));
  const missing = required.filter((t) => !have.has(t));
  return { requiredCount: required.length, missing, required };
}

if (require.main === module) {
  const invArg = process.argv[2];
  if (!invArg) {
    console.log(JSON.stringify({ required: extractRequiredPullTables() }, null, 2));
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

module.exports = { extractRequiredPullTables, checkParity };
