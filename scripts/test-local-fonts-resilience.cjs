#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

function walk(dirs) {
  const out = [];
  for (const d of dirs) {
    const abs = path.join(root, d);
    if (!fs.existsSync(abs)) continue;
    const stack = [abs];
    while (stack.length) {
      const cur = stack.pop();
      for (const e of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, e.name);
        if (e.isDirectory()) stack.push(full);
        else if (/\.(ts|tsx|js|jsx)$/.test(e.name)) out.push(full);
      }
    }
  }
  return out;
}

// 1. Zero next/font/google imports anywhere in app code
const googleImports = [];
for (const file of walk(['app', 'components', 'lib', 'hooks'])) {
  const text = fs.readFileSync(file, 'utf8');
  if (text.includes('next/font/google')) {
    googleImports.push(path.relative(root, file));
  }
}
assert.deepEqual(googleImports, [], `Forbidden next/font/google imports found: ${googleImports.join(', ')}`);

// 2. app/layout.tsx must load all 3 approved typography variables via next/font/local
const layoutSrc = fs.readFileSync(path.join(root, 'app/layout.tsx'), 'utf8');
assert.match(layoutSrc, /from\s+["']next\/font\/local["']/);
assert.match(layoutSrc, /--font-display/);
assert.match(layoutSrc, /--font-body/);
assert.match(layoutSrc, /--font-mono/);

// 3. All 4 WOFF2 files exist, are non-empty, and carry valid wOF2 magic bytes
const expectedFonts = [
  'app/fonts/space-grotesk-latin-var.woff2',
  'app/fonts/inter-latin-var.woff2',
  'app/fonts/ibm-plex-mono-latin-400.woff2',
  'app/fonts/ibm-plex-mono-latin-500.woff2',
];
for (const rel of expectedFonts) {
  const buf = fs.readFileSync(path.join(root, rel));
  assert.ok(buf.length > 5000, `Font file unexpectedly small: ${rel} (${buf.length} bytes)`);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'wOF2', `Invalid WOFF2 magic header: ${rel}`);
}

// 4. License inventory must document OFL-1.1
const licenses = fs.readFileSync(path.join(root, 'app/fonts/LICENSES.txt'), 'utf8');
assert.match(licenses, /OFL-1\.1/);

console.log('LOCAL_FONTS_RESILIENCE_TEST=9/9 PASS');
