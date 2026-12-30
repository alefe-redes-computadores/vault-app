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
    ChevronDown: IconStub('ChevronDown'),
    CloudOff: IconStub('CloudOff'),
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

// 1. GOLD HF01 Design 01 — Review (progressive disclosure)
const reviewHtml = renderToStaticMarkup(
  React.createElement(BatchProgressContent, {
    phase: 'review',
    total: 6,
    saved: 0,
    failed: 0,
    items: [{ key: 'd1', label: 'Med A', status: 'checking', detail: '10:00' }],
    onConfirm: () => {},
    onReviewSelection: () => {},
  })
);
assert.match(reviewHtml, /data-phase="review"/);
assert.match(reviewHtml, /Confirmar registros/);
assert.match(reviewHtml, /Você selecionou 6 registros\./);
assert.match(reviewHtml, /Conferir seleção/);
assert.match(reviewHtml, /Confirmar 6 registros/);
assert.match(reviewHtml, /Revisar seleção/);

// 2. Checking / Writing — single progress indicator, zero technical jargon
const checkingHtml = renderToStaticMarkup(
  React.createElement(BatchProgressContent, { phase: 'checking', total: 6, saved: 0, failed: 0 })
);
assert.match(checkingHtml, /data-phase="checking"/);
assert.match(checkingHtml, /Registrando doses/);
assert.match(checkingHtml, /Aguarde um instante\./);
assert.equal((checkingHtml.match(/role="progressbar"/g) || []).length, 1);
assert.ok(!/Seleção conferida|Confirmação na nuvem|syncQueue|Macro02|epoch|font-bold/i.test(checkingHtml), 'Must have zero technical jargon and no bold typography');

const writingHtml = renderToStaticMarkup(
  React.createElement(BatchProgressContent, { phase: 'writing', total: 8, saved: 6, failed: 0 })
);
assert.match(writingHtml, /data-phase="writing"/);
assert.match(writingHtml, /width:75%/);
assert.equal((writingHtml.match(/role="progressbar"/g) || []).length, 1);
assert.ok(!/Seleção conferida|Confirmação na nuvem|syncQueue|Macro02|epoch|font-bold/i.test(writingHtml));

// 3. Local completion MUST remain distinct from remote sync (Sincronização pendente)
const localDoneHtml = renderToStaticMarkup(
  React.createElement(BatchProgressContent, { phase: 'writing', total: 6, saved: 6, failed: 0, onFinish: () => {} })
);
assert.match(localDoneHtml, /data-phase="pending-sync"/);
assert.match(localDoneHtml, /6 registros confirmados/);
assert.match(localDoneHtml, /Salvos neste dispositivo\./);
assert.match(localDoneHtml, /Sincronização pendente/);
assert.match(localDoneHtml, /Concluir/);
assert.ok(!/Tudo certo com seus registros\./.test(localDoneHtml), 'Pending sync must NOT claim full cloud completion');

// 4. Fully synced state
const doneHtml = renderToStaticMarkup(
  React.createElement(BatchProgressContent, { phase: 'done', total: 6, saved: 6, failed: 0, onFinish: () => {} })
);
assert.match(doneHtml, /data-phase="done"/);
assert.match(doneHtml, /6 registros confirmados/);
assert.match(doneHtml, /Tudo certo com seus registros\./);
assert.match(doneHtml, /Concluir/);

// 5. Error / user decision state
const errHtml = renderToStaticMarkup(
  React.createElement(BatchProgressContent, { phase: 'error', total: 6, saved: 0, failed: 1, onReviewSelection: () => {} })
);
assert.match(errHtml, /data-phase="error"/);
assert.match(errHtml, /Não foi possível concluir/);
assert.match(errHtml, /Confira os registros antes de tentar novamente\./);
assert.match(errHtml, /Revisar registros/);

// 6. Real SSR render timing across batch sizes N=1,2,4,8,16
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

console.log('GOLD_HF01_SSR_TIMINGS=' + JSON.stringify(timings));
console.log('GOLD_HF01_DESIGN_01_RENDER_TEST=6/6 PASS');
