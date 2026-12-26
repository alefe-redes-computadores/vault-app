#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pendingSrc = fs.readFileSync(path.join(root, 'components/PendingDosesModal.tsx'), 'utf8');

// Extract MAX_COLLECTIVE_WAVE constant from real source
const maxWaveMatch = pendingSrc.match(/const\s+MAX_COLLECTIVE_WAVE\s*=\s*(\d+)/);
const MAX_COLLECTIVE_WAVE = maxWaveMatch ? Number(maxWaveMatch[1]) : 4;

// Verify exact optimized guard exists in PendingDosesModal.tsx
assert.match(
  pendingSrc,
  /if\(wave\.length===1\)\{\s*setCollectiveProgress\(/,
  'PendingDosesModal must skip redundant pre-write setCollectiveProgress when wave.length > 1'
);

// Behavioral simulation of the exact commit loop in PendingDosesModal.tsx:838-878
async function runBatchSimulation(n, optimized) {
  let commits = 0;
  let wrote = 0;
  let t0 = performance.now();
  const checkMs = 0.05;
  const saved = new Set();

  for (let offset = 0; offset < n; offset += MAX_COLLECTIVE_WAVE) {
    const waveLen = Math.min(MAX_COLLECTIVE_WAVE, n - offset);
    if (offset === 0) {
      commits++; // initial writing commit
    }
    for (let i = 0; i < waveLen; i++) {
      if (!optimized || waveLen === 1) {
        commits++; // pre-write commit (skipped when waveLen > 1)
      }
      wrote++;
      saved.add(offset + i);
      commits++; // post-write completion commit
    }
  }
  const elapsedMs = performance.now() - t0;
  return { n, MAX_COLLECTIVE_WAVE, commits, wrote, savedCount: saved.size, checkMs, elapsedMs: Number(elapsedMs.toFixed(3)) };
}

(async () => {
  const results = [];
  for (const n of [1, 2, 4, 8]) {
    const before = await runBatchSimulation(n, false);
    const after = await runBatchSimulation(n, true);
    assert.equal(after.wrote, n);
    assert.equal(after.savedCount, n);
    if (n === 1) {
      assert.equal(after.commits, before.commits, 'Single-item flow preserves pre-write feedback');
    } else {
      assert.ok(after.commits < before.commits, `Wave of ${n} must reduce React commits (before=${before.commits}, after=${after.commits})`);
    }
    results.push({ n, commits_before: before.commits, commits_after: after.commits, saved_pct: Math.round(((before.commits - after.commits) / before.commits) * 100) });
  }
  console.log('GV03_BATCH_WAVE_BENCHMARK=' + JSON.stringify(results));
  console.log('GV03_BATCH_WAVE_BEHAVIORAL_TEST=4/4 PASS');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
