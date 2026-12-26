#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pendingSrc = fs.readFileSync(path.join(root, 'components/PendingDosesModal.tsx'), 'utf8');
const hojeSrc = fs.readFileSync(path.join(root, 'app/hoje/page.tsx'), 'utf8');
const unitMemSrc = fs.readFileSync(path.join(root, 'lib/sync/unit-memory.ts'), 'utf8');
const syncQueueSrc = fs.readFileSync(path.join(root, 'hooks/useSyncQueue.ts'), 'utf8');
const intelSrc = fs.readFileSync(path.join(root, 'app/inteligencia/page.tsx'), 'utf8');
const brainSheetSrc = fs.readFileSync(path.join(root, 'components/vault-intelligence/BrainV5DetailSheet.tsx'), 'utf8');
const brainSaudeSrc = fs.readFileSync(path.join(root, 'app/inteligencia/saude/page.tsx'), 'utf8');

// 1. GV03-06: single-authority lock + wave commit optimization + active/dormant mutual exclusion
assert.match(pendingSrc, /resolutionLock\.current\s*=\s*true/);
assert.match(pendingSrc, /if\(wave\.length===1\)\{\s*setCollectiveProgress\(/);
assert.match(pendingSrc, /return <DormantPendingDosesModal/);
assert.match(hojeSrc, /<PendingDosesModal[^>]*isOpen=\{Boolean\(individualReview\)\}/);
assert.match(hojeSrc, /<BatchProgressSheet\s+open=\{Boolean\(batchProgress\)\}/);

// 2. GV01-02: canonical unit-memory persistence + visible warning on transient flush failure
assert.match(unitMemSrc, /medicamentosRepository\.saveHabitualDoseUnit\(/);
assert.match(unitMemSrc, /medicationPending\(queue,/);
assert.match(syncQueueSrc, /\[unit-memory\] Falha transitória/);

// 3. VLT-306 / AT15: pluralization & 11px floor
assert.match(intelSrc, /items\.length === 1 \? "sinal" : "sinais"/);
assert.ok(!intelSrc.includes('text-[9px]'), 'inteligencia/page.tsx must not use text-[9px]');
assert.ok(!brainSheetSrc.includes('text-[8px]'), 'BrainV5DetailSheet must not use text-[8px]');
assert.ok(!brainSaudeSrc.includes('text-[10px]'), 'inteligencia/saude/page.tsx must not use text-[10px]');

console.log('GV01_GV06_VLT306_MASTER_CONTRACT_TEST=11/11 PASS');
