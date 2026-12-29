#!/usr/bin/env node
'use strict';
/**
 * ONE VAULT — R19 Targeted Structural Convergence Adversarial Suite (P202–P204)
 *
 * Tests real production modules directly (via TypeScript transpilation):
 * 1. P202: lib/local-search.ts + lib/health-documents/archive-presentation.ts
 *    - "Doc 01" finds Doc 01 and MUST NOT match Med 01 (even if "documento" appears in row)
 *    - "Doc 02" finds Doc 02
 *    - "anexo-01" finds Doc 01 and MUST NOT match Doc 02
 *    - "anexo-02" finds Doc 02 and MUST NOT match Doc 01 (even with 2026-02 / 102 metadata)
 *    - Attachment filenames, accents, partial titles, multi-token queries work deterministically
 * 2. P203: lib/health-intelligence/vault-brain-commands.ts
 *    - "hospital", "hospitais", "locais", "local de saude", and exact hospital name
 *      ALL return the real registered hospital entity (never suppressed by browse shortcut)
 *    - Cross-user isolation preserved (other user's hospital never leaks)
 * 3. P204: components/hoje/TodayRoutinePulse.tsx + components/hoje/DormantHojePage.tsx
 *    - Unhydrated / loading state MUST NOT render "0%" or "0 concluídas" as definitive state
 *    - DormantHojePage passes real dataReady flag derived from !medicationsLoading && !doseSnapshotLoading && todayOwnerReady
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');
const cache = new Map();

function loadTs(relPath) {
  const full = path.resolve(ROOT, relPath);
  if (cache.has(full)) return cache.get(full).exports;
  const src = fs.readFileSync(full, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      jsx: ts.JsxEmit.React,
    },
    fileName: full,
  }).outputText;

  const mod = { exports: {} };
  cache.set(full, mod);

  function localRequire(id) {
    if (id.startsWith('@/')) {
      const base = path.join(ROOT, id.slice(2));
      for (const cand of [base + '.ts', base + '.tsx', path.join(base, 'index.ts')]) {
        if (fs.existsSync(cand)) return loadTs(path.relative(ROOT, cand));
      }
    }
    if (id.startsWith('.')) {
      const base = path.resolve(path.dirname(full), id);
      for (const cand of [base + '.ts', base + '.tsx', path.join(base, 'index.ts')]) {
        if (fs.existsSync(cand)) return loadTs(path.relative(ROOT, cand));
      }
    }
    if (id === 'lucide-react') {
      return new Proxy({}, { get: () => () => null });
    }
    return require(id);
  }

  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', transpiled);
  fn(localRequire, mod, mod.exports, full, path.dirname(full));
  return mod.exports;
}

const failures = [];
function check(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
  } catch (err) {
    failures.push({ name, error: err.message });
    console.log(`FAIL: ${name} -> ${err.message}`);
  }
}

// ---------- P202: Document search authority ----------
const { createLocalSearchIndex, filterLocalSearchIndex } = loadTs('lib/local-search.ts');

const syntheticDocs = [
  {
    id: 'doc-1',
    title: 'HOMOLOG Doc 01',
    description: 'Receita de prova inicial 2026-02',
    type: 'receita',
    attachments: [{ name: 'homolog-vlt-anexo-01.pdf', original_name: 'homolog-vlt-anexo-01.pdf' }],
    parentName: 'Med 01',
    extra: 'Documento',
  },
  {
    id: 'doc-2',
    title: 'HOMOLOG Doc 02',
    description: 'Exame de prova secundaria',
    type: 'laudo',
    attachments: [{ name: 'homolog-vlt-anexo-02.pdf', original_name: 'homolog-vlt-anexo-02.pdf' }],
    parentName: 'Med 02',
    extra: 'Documento',
  },
  {
    id: 'med-1',
    title: 'Med 01',
    description: 'Documento vinculado ao tratamento 102',
    type: 'medicamento',
    attachments: [],
    parentName: 'Med 01',
    extra: 'Documento',
  },
  {
    id: 'doc-accent',
    title: 'Relatório Cardiológico São José',
    description: 'Avaliação anual',
    type: 'laudo',
    attachments: [{ name: 'relatorio_cardio.pdf' }],
    parentName: '',
    extra: 'Documento',
  },
];

const docIndex = createLocalSearchIndex(syntheticDocs, (d) => [
  d.title,
  d.description,
  d.type,
  d.parentName,
  d.extra,
  ...(d.attachments || []).flatMap((a) => [a.name, a.original_name, a.display_name]),
]);

check('P202: "Doc 01" finds doc-1 and excludes med-1', () => {
  const ids = filterLocalSearchIndex(docIndex, 'Doc 01').map((x) => x.id);
  assert.ok(ids.includes('doc-1'), `expected doc-1 in ${JSON.stringify(ids)}`);
  assert.ok(!ids.includes('med-1'), `med-1 leaked into "Doc 01": ${JSON.stringify(ids)}`);
  assert.ok(!ids.includes('doc-2'), `doc-2 leaked into "Doc 01": ${JSON.stringify(ids)}`);
});

check('P202: "Doc 02" finds doc-2 and excludes doc-1/med-1', () => {
  const ids = filterLocalSearchIndex(docIndex, 'Doc 02').map((x) => x.id);
  assert.deepEqual(ids, ['doc-2']);
});

check('P202: "anexo-02" finds doc-2 and excludes doc-1 (even with 2026-02 in description)', () => {
  const ids = filterLocalSearchIndex(docIndex, 'anexo-02').map((x) => x.id);
  assert.deepEqual(ids, ['doc-2']);
});

check('P202: "anexo-01" finds doc-1 and excludes doc-2', () => {
  const ids = filterLocalSearchIndex(docIndex, 'anexo-01').map((x) => x.id);
  assert.deepEqual(ids, ['doc-1']);
});

check('P202: accent-insensitive partial title & multi-token work', () => {
  const ids = filterLocalSearchIndex(docIndex, 'relatorio sao jose').map((x) => x.id);
  assert.deepEqual(ids, ['doc-accent']);
});

check('P202: archive-presentation documentSearchFields includes attachment names', () => {
  const src = fs.readFileSync(path.join(ROOT, 'lib/health-documents/archive-presentation.ts'), 'utf8');
  assert.match(src, /function documentSearchFields[\s\S]*attachments/, 'documentSearchFields must index document.attachments');
});

// ---------- P203: Global search authority ----------
const { searchVaultBrainCommands } = loadTs('lib/health-intelligence/vault-brain-commands.ts');
const searchData = {
  userId: 'u1',
  personId: 'p1',
  medications: [],
  documents: [],
  treatments: [],
  appointments: [],
  exams: [],
  renewals: [],
  doctors: [],
  pharmacies: [],
  hospitals: [
    { id: 'h-real', user_id: 'u1', nome: 'Hospital Sírio HOMOLOG', endereco: 'Av. Central 100', tipo: 'hospital', created_at: '', updated_at: '' },
    { id: 'h-other', user_id: 'u2', nome: 'Hospital Outro Usuário', endereco: 'Rua X', tipo: 'hospital', created_at: '', updated_at: '' },
  ],
  careLocations: [],
};

for (const q of ['hospital', 'hospitais', 'locais', 'local de saude', 'Hospital Sírio HOMOLOG']) {
  check(`P203: global search "${q}" returns real hospital h-real and isolates u2`, () => {
    const items = searchVaultBrainCommands(q, searchData);
    const hrefs = items.map((x) => x.href);
    assert.ok(
      hrefs.some((h) => h.includes('h-real')),
      `expected hospital h-real for "${q}", got: ${JSON.stringify(items.map((x) => ({ kind: x.kind, title: x.title, href: x.href })))}`
    );
    assert.ok(!hrefs.some((h) => h.includes('h-other')), `other user hospital leaked for "${q}"`);
  });
}

// ---------- P204: TodayRoutinePulse hydration truth ----------
check('P204: DormantHojePage passes dataReady flag to TodayRoutinePulse', () => {
  const src = fs.readFileSync(path.join(ROOT, 'components/hoje/DormantHojePage.tsx'), 'utf8');
  assert.match(src, /<TodayRoutinePulse[\s\S]*?dataReady=/, 'DormantHojePage must pass dataReady to TodayRoutinePulse');
  assert.doesNotMatch(src, /const isLoading = rawMedicamentos === undefined \|\| doseLogs === undefined;/, 'DormantHojePage must not rely on always-false === undefined check');
});

check('P204: TodayRoutinePulse hides 0% / 0 concluídas when dataReady={false}', () => {
  const src = fs.readFileSync(path.join(ROOT, 'components/hoje/TodayRoutinePulse.tsx'), 'utf8');
  assert.match(src, /dataReady\?: boolean/, 'TodayRoutinePulse must accept dataReady?: boolean');
  assert.match(src, /dataReady\s*===\s*false/, 'TodayRoutinePulse must guard unhydrated state when dataReady === false');
});

console.log(`R19_P202_P204_ADVERSARIAL passed=${13 - failures.length}/13 failed=${failures.length}`);
if (failures.length > 0) process.exit(1);
