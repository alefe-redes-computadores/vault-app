#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const root = path.resolve(__dirname, '..');
const srcPath = path.join(root, 'components/ui/BatchProgressSheet.tsx');
const tsSource = fs.readFileSync(srcPath, 'utf8');
const transpiled = ts.transpileModule(tsSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
  fileName: srcPath,
}).outputText;

const IconStub = (name) => (props) => React.createElement('svg', { 'data-icon': name, ...props });
const mocks = {
  react: React,
  'react/jsx-runtime': require('react/jsx-runtime'),
  'lucide-react': {
    AlertCircle: IconStub('AlertCircle'),
    CheckCircle2: IconStub('CheckCircle2'),
    Loader2: IconStub('Loader2'),
  },
  '@/components/ui/BottomSheet': {
    BottomSheet: ({ isOpen, children }) => (isOpen ? React.createElement('div', { 'data-sheet': true }, children) : null),
  },
};

const moduleObj = { exports: {} };
vm.runInNewContext(transpiled, {
  module: moduleObj,
  exports: moduleObj.exports,
  require: (spec) => {
    if (mocks[spec]) return mocks[spec];
    throw new Error(`Unexpected import: ${spec}`);
  },
}, { filename: 'BatchProgressSheet.js' });

const { BatchProgressContent } = moduleObj.exports;

// 1. Checking phase
const checkingHtml = renderToStaticMarkup(
  React.createElement(BatchProgressContent, { phase: 'checking', total: 8, saved: 0, failed: 0 })
);
assert.match(checkingHtml, /data-phase="checking"/);
assert.match(checkingHtml, /Conferindo seleção/);
assert.match(checkingHtml, /Seleção conferida/);
assert.match(checkingHtml, /Registrando doses/);
assert.match(checkingHtml, /Confirmação na nuvem/);
assert.match(checkingHtml, /Os registros já salvos serão preservados/);

// 2. Writing phase (6 de 8 / 75% — exact GOLD O4 screenshot state)
const writingHtml = renderToStaticMarkup(
  React.createElement(BatchProgressContent, { phase: 'writing', total: 8, saved: 6, failed: 0 })
);
assert.match(writingHtml, /data-phase="writing"/);
assert.match(writingHtml, /6 de 8/);
assert.match(writingHtml, /75%/);
assert.match(writingHtml, /width:75%/);
assert.match(writingHtml, /6 salvos localmente · 2 em andamento/);
assert.match(writingHtml, /Confirmação na nuvem/);

// 3. All saved locally (8 de 8 / 100%) — must STILL separate local save from cloud confirmation!
const localDoneHtml = renderToStaticMarkup(
  React.createElement(BatchProgressContent, { phase: 'writing', total: 8, saved: 8, failed: 0 })
);
assert.match(localDoneHtml, /8 de 8/);
assert.match(localDoneHtml, /100%/);
assert.match(localDoneHtml, /aguardando confirmação na nuvem/);
assert.ok(!/Confirmado na nuvem/i.test(localDoneHtml), 'Must NEVER claim cloud confirmation during local save');

// 4. Real SSR render timing across batch sizes N=1,2,4,8,16
const timings = [];
for (const n of [1, 2, 4, 8, 16]) {
  const items = Array.from({ length: n }, (_, i) => ({
    key: `d${i}`,
    label: `Med ${i + 1}`,
    status: i < Math.ceil(n / 2) ? 'saved' : 'writing',
  }));
  const t0 = performance.now();
  const html = renderToStaticMarkup(
    React.createElement(BatchProgressContent, {
      phase: 'writing',
      total: n,
      saved: Math.ceil(n / 2),
      failed: 0,
      items,
      checkMs: 12,
      writeMs: 45,
    })
  );
  const ms = Number((performance.now() - t0).toFixed(3));
  assert.ok(html.length > 200);
  timings.push({ n, ssr_ms: ms, bytes: html.length });
}

console.log('GOLD_O4_SSR_TIMINGS=' + JSON.stringify(timings));
console.log('GOLD_O4_RENDER_BEHAVIORAL_TEST=4/4 PASS');
