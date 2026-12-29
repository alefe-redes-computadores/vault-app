#!/usr/bin/env node
'use strict';
/**
 * ONE — Constitutional Governance Gate (Q01–Q12) with adversarial negative self-test.
 * Reuses existing certified gates without duplicating suites.
 * Fails hard on governance drift, missing routes/gates, sub-11px regression,
 * private-storage bypass, or CI wiring removal.
 */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

const REQUIRED_PHASE_H_SCRIPTS = [
  'scripts/test-local-fonts-resilience.cjs',
  'scripts/test-vd01-vd06-document-integrity.cjs',
  'scripts/test-gv01-gv06-batch-unit.cjs',
  'scripts/test-gv03-batch-wave-behavioral.cjs',
  'scripts/test-gold-o4-render.cjs',
  'scripts/test-unit-memory-behavioral.cjs',
  'scripts/test-vlt-603-private-storage.cjs',
  'scripts/test-vlt-g03-startup-diagnostics.cjs',
  'scripts/hml/verify-contract-layers.cjs',
  'scripts/test-constitutional-q01-q12.cjs',
];

const ROUTE_FLOOR = 159;

function countRoutes(dir) {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countRoutes(full);
    else if (entry.name === 'page.tsx') count += 1;
  }
  return count;
}

// Pure validators reused by both real check AND Q10 adversarial negative self-test
function validateNoSub11px(src, label) {
  for (const bad of ['text-[8px]', 'text-[9px]', 'text-[10px]']) {
    if (src.includes(bad)) {
      throw new Error(`Q01 violation in ${label}: found forbidden ${bad}`);
    }
  }
}

function validateNoGoogleFont(src, label) {
  if (src.includes('next/font/google')) {
    throw new Error(`Q01/Q11 violation in ${label}: forbidden next/font/google import`);
  }
}

function validateNoRawPrivateGalleryUrl(src, label) {
  if (src.includes('src={item.url}')) {
    throw new Error(`Q04/Q08 violation in ${label}: raw private item.url passed to iframe/img`);
  }
}

function validateResetSyncFailureSafe(src) {
  const fnMatch = /export function resetSyncFailure\([\s\S]*?\n\}/.exec(src);
  if (!fnMatch) throw new Error('Q05 violation: resetSyncFailure missing');
  for (const forbidden of ['payload:', 'document_before:', 'document_dispatch:', 'chave:', 'operation:']) {
    if (fnMatch[0].includes(forbidden)) {
      throw new Error(`Q05 violation: resetSyncFailure mutates ${forbidden}`);
    }
  }
}

function validateGovernanceIntegrity(agentsSrc, workflowSrc, vercelCfg) {
  assert.match(agentsSrc, /Q01/, 'AGENTS.md missing Q01');
  assert.match(agentsSrc, /Q12/, 'AGENTS.md missing Q12');
  assert.match(agentsSrc, /ZERO FALSE GREEN/, 'AGENTS.md missing ZERO FALSE GREEN');
  assert.match(agentsSrc, /HOLD/, 'AGENTS.md missing HOLD');
  assert.equal(vercelCfg?.git?.deploymentEnabled, false, 'Q11 violation: vercel.json must keep git.deploymentEnabled === false');
  for (const script of REQUIRED_PHASE_H_SCRIPTS) {
    assert.ok(fs.existsSync(path.join(ROOT, script)), `Q11 violation: missing required script ${script}`);
    assert.ok(workflowSrc.includes(script), `Q11 violation: ${script} not wired into guardian-xxii-phase-g-focused.yml`);
  }
}

function runQ10AdversarialSelfTest() {
  let caught = 0;
  assert.throws(() => { caught++; validateNoSub11px('<span className="text-[9px]">x</span>', 'synthetic'); });
  assert.throws(() => { caught++; validateNoGoogleFont('import { Inter } from "next/font/google";', 'synthetic'); });
  assert.throws(() => { caught++; validateNoRawPrivateGalleryUrl('<img src={item.url} />', 'synthetic'); });
  assert.throws(() => {
    caught++;
    validateResetSyncFailureSafe('export function resetSyncFailure(i) {\n  return { document_before: null };\n}');
  });
  assert.throws(() => {
    caught++;
    validateGovernanceIntegrity('missing rules', '', { git: { deploymentEnabled: true } });
  });
  return caught;
}

function main() {
  // Q01–Q05 real surface checks
  const guardedTypographyFiles = [
    'app/inteligencia/page.tsx',
    'app/inteligencia/saude/page.tsx',
    'components/vault-intelligence/BrainV5DetailSheet.tsx',
    'components/SyncDoseRefreshSummary.tsx',
    'components/galeria/DocumentViewer.tsx',
    'app/saude/mapa/page.tsx',
    'app/diagnostico/page.tsx',
    'components/PendingDosesModal.tsx',
    'components/home/HomeCommandCenter.tsx',
    'components/home/HomeQuickMetrics.tsx',
    'app/documentos/page.tsx',
    'app/mais/page.tsx',
    'app/hoje/page.tsx',
    'components/health-intelligence/HealthInsightExplanationSheet.tsx',
    'components/saude/CareRhythmPanel.tsx',
    'components/saude/QuickDoseModal.tsx',
    'components/hoje/TodayDoseTimelineCard.tsx',
    'components/health-intelligence/BrainLongitudinalCI360.tsx',
    'components/vault-intelligence/HealthInsightSheet.tsx',
    'components/saude/HealthAvatar.tsx',
    'app/saude/retiradas/detalhes/page.tsx',
    'app/saude/registros/relatorio/page.tsx',
    'app/saude/medicos/page.tsx',
    'app/saude/medicos/detalhes/page.tsx',
    'app/saude/medicamentos/detalhes/page.tsx',
    'app/saude/renovacao/page.tsx',
    'app/saude/retiradas/nova/page.tsx',
    'app/saude/documentos/page.tsx',
    'app/saude/documentos/detalhes/page.tsx',
    'app/saude/locais/page.tsx',
  ];
  for (const rel of guardedTypographyFiles) {
    validateNoSub11px(fs.readFileSync(path.join(ROOT, rel), 'utf8'), rel);
  }
  validateNoGoogleFont(fs.readFileSync(path.join(ROOT, 'app/layout.tsx'), 'utf8'), 'app/layout.tsx');
  validateNoRawPrivateGalleryUrl(
    fs.readFileSync(path.join(ROOT, 'components/galeria/DocumentViewer.tsx'), 'utf8'),
    'components/galeria/DocumentViewer.tsx'
  );
  validateResetSyncFailureSafe(fs.readFileSync(path.join(ROOT, 'lib/sync/queue-health.ts'), 'utf8'));

  // Q09 route coverage floor (prevent silent disappearance of routes)
  const routeCount = countRoutes(path.join(ROOT, 'app'));
  assert.ok(routeCount >= ROUTE_FLOOR, `Q09 violation: route count dropped (${routeCount} < ${ROUTE_FLOOR})`);

  // Q10 adversarial negative self-test (prove checks catch real mutations)
  const mutationsCaught = runQ10AdversarialSelfTest();
  assert.equal(mutationsCaught, 5, 'Q10 expected 5 adversarial mutations caught');

  // Q11 governance & CI wiring integrity (single canonical AGENTS.md, no competing CLAUDE.md/GEMINI.md)
  assert.ok(!fs.existsSync(path.join(ROOT, 'CLAUDE.md')), 'Q11 violation: competing CLAUDE.md detected');
  assert.ok(!fs.existsSync(path.join(ROOT, 'GEMINI.md')), 'Q11 violation: competing GEMINI.md detected');
  const agentsSrc = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8');
  const workflowSrc = fs.readFileSync(path.join(ROOT, '.github/workflows/guardian-xxii-phase-g-focused.yml'), 'utf8');
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  validateGovernanceIntegrity(agentsSrc, workflowSrc, vercelCfg);

  // Q12 succession integrity
  const hmlDoc = fs.readFileSync(path.join(ROOT, 'docs/HML-MUSE-OPERACIONAL.md'), 'utf8');
  assert.match(hmlDoc, /NÃO AFERIDO/, 'Q12 violation: HML doc must distinguish Macro02 Gen2 as NÃO AFERIDO');
  assert.match(hmlDoc, /HOLD/, 'Q12 violation: HML doc must preserve production HOLD');

  // Re-run parity gate summary without duplicating its implementation
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/hml/check-pull-schema-parity.cjs')], {
    cwd: ROOT,
    stdio: ['ignore', 'ignore', 'inherit'],
  });

  console.log(
    `CONSTITUTIONAL_Q01_Q12_GATE=PASS routes=${routeCount}/${ROUTE_FLOOR} scripts_wired=${REQUIRED_PHASE_H_SCRIPTS.length} q10_mutations_caught=${mutationsCaught}/5`
  );
}

main();
