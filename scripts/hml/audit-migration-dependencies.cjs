#!/usr/bin/env node
'use strict';
/**
 * Computes a deterministic, dependency-safe topological order for all files in
 * supabase/migrations/*.sql without modifying any production migration file.
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const MIGRATIONS_DIR = path.join(ROOT, 'supabase/migrations');
const OUT_FILE = path.join(__dirname, 'migration-order.json');

function buildOrder() {
  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const creators = new Map();
  const contents = new Map();
  for (const file of files) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    contents.set(file, sql);
    for (const m of sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z0-9_]+)/gi)) {
      const table = m[1].toLowerCase();
      if (!creators.has(table)) creators.set(table, []);
      creators.get(table).push(file);
    }
  }

  // Build same-day dependency edges (never invert across distinct calendar days).
  const deps = new Map(files.map((f) => [f, new Set()]));
  for (const file of files) {
    const sql = contents.get(file);
    for (const m of sql.matchAll(/(?:alter\s+table\s+(?:if\s+exists\s+)?|references\s+|on\s+|from\s+|join\s+|update\s+|insert\s+into\s+)public\.([a-z0-9_]+)/gi)) {
      const table = m[1].toLowerCase();
      for (const creator of creators.get(table) || []) {
        if (creator !== file && creator.slice(0, 8) === file.slice(0, 8) && creator > file) {
          deps.get(file).add(creator);
        }
      }
    }
  }

  // Kahn's topological sort preserving lexicographical order when unblocked.
  const ordered = [];
  const remaining = new Set(files);
  while (remaining.size > 0) {
    const ready = [...remaining]
      .filter((f) => [...deps.get(f)].every((d) => !remaining.has(d)))
      .sort();
    if (ready.length === 0) {
      throw new Error('Cyclic dependency detected among migrations: ' + [...remaining].join(', '));
    }
    const next = ready[0];
    ordered.push(next);
    remaining.delete(next);
  }

  const reordered = ordered.filter((f, idx) => f !== files[idx]);
  return { total: ordered.length, reorderedCount: reordered.length, order: ordered };
}

const result = buildOrder();
if (process.argv.includes('--write')) {
  fs.writeFileSync(OUT_FILE, JSON.stringify(result, null, 2) + '\n', 'utf8');
  console.log(`MIGRATION_ORDER_WRITTEN=${result.total} reordered=${result.reorderedCount}`);
} else {
  console.log(JSON.stringify(result, null, 2));
}
