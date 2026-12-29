'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');

const ROOT = path.resolve(__dirname, '..');

function loadTs(relPath, mocks = {}) {
  const full = path.join(ROOT, relPath);
  const src = fs.readFileSync(full, 'utf8');
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', outputText);
  fn((id) => {
    if (id in mocks) return mocks[id];
    if (id.startsWith('@/')) {
      const target = id.slice(2);
      for (const ext of ['.ts', '.tsx', '/index.ts']) {
        const candidate = path.join(ROOT, target + ext);
        if (fs.existsSync(candidate)) {
          return loadTs(target + ext, mocks);
        }
      }
    }
    return require(id);
  }, mod, mod.exports);
  return mod.exports;
}

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function luminance([r, g, b]) {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function contrastRatio(hexA, hexB) {
  const l1 = luminance(hexToRgb(hexA));
  const l2 = luminance(hexToRgb(hexB));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function validateViewerNoClip(viewerSrc, rendererSrc) {
  assert.match(viewerSrc, /data-vault-viewer-scroll="true"/, 'T02: viewer scroll container marker missing');
  assert.ok(
    viewerSrc.includes('flex min-h-0 flex-1 items-start justify-start overflow-auto'),
    'T02: PDF scroll container must use items-start justify-start to prevent negative-scroll clipping'
  );
  assert.ok(
    !viewerSrc.includes('!pdfMode && zoom > 1 ? "items-start justify-start" : "items-center justify-center"'),
    'T02: forbidden legacy PDF centering regression detected'
  );
  assert.match(viewerSrc, /m-auto flex shrink-0 items-start justify-center/, 'T02: canvas wrapper must use m-auto');
  assert.match(viewerSrc, /fitScale\s*=/, 'T02: viewer must compute fitScale for 100% zoom');
  assert.match(rendererSrc, /ctx\.setTransform\(1,\s*0,\s*0,\s*1,\s*0,\s*0\)/, 'T02: renderer must reset transform before backing fill');
}

function validateLightContrast(cssSrc) {
  const lightBlock = /html\.light\s*\{([^}]+)\}/.exec(cssSrc);
  assert.ok(lightBlock, 'T07: html.light block missing');
  const surface = '#f9faf7';
  const expectedMin = 4.5;
  for (const token of ['--ice', '--coral', '--steel', '--violet']) {
    const m = new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6})`).exec(lightBlock[1]);
    assert.ok(m, `T07: html.light missing ${token} override`);
    const ratio = contrastRatio(m[1], surface);
    assert.ok(ratio >= expectedMin, `T07: ${token} (${m[1]}) contrast ${ratio.toFixed(2)} < ${expectedMin} on ${surface}`);
  }
  for (const hex of ['#065f46', '#115e59', '#155e75', '#075985', '#92400e', '#5b21b6', '#9f1239']) {
    assert.ok(cssSrc.includes(hex), `T07: missing light pastel override ${hex}`);
    const ratio = contrastRatio(hex, surface);
    assert.ok(ratio >= expectedMin, `T07: pastel override ${hex} contrast ${ratio.toFixed(2)} < ${expectedMin}`);
  }
}

function validateLocaisHospitals(locaisSrc) {
  assert.match(locaisSrc, /useHospitais/, 'T06: Locais must read useHospitais');
  assert.match(locaisSrc, /Hospitais cadastrados/, 'T06: Locais must display registered hospitals');
  assert.match(locaisSrc, /\/saude\/hospitais\/detalhes\?id=/, 'T06: Locais must link to hospital details');
  assert.ok(!/locaisRepository\.create\([\s\S]*hospital/.test(locaisSrc), 'T06: must never duplicate hospitals into locaisSaude');
}

function validateSearchIndexesPersonsAndHospitals() {
  const commands = loadTs('lib/health-intelligence/vault-brain-commands.ts');
  const index = commands.buildVaultSearchIndex({
    userId: 'u1',
    personId: 'p1',
    persons: [
      { id: 'p1', user_id: 'u1', name: 'Maria Sintética', color: '#0a7363', isDefault: true, created_at: '', updated_at: '', synced: true },
      { id: 'p2', user_id: 'u1', name: 'João Acompanhante', color: '#3b556e', isDefault: false, created_at: '', updated_at: '', synced: true },
      { id: 'p3', user_id: 'other-user', name: 'Conta Estrangeira', color: '#000', isDefault: false, created_at: '', updated_at: '', synced: true },
    ],
    hospitals: [
      { id: 'h1', user_id: 'u1', nome: 'Hospital Homolog Central', created_at: '', updated_at: '', synced: true },
    ],
    medications: [],
    documents: [],
    treatments: [],
    appointments: [],
    exams: [],
    renewals: [],
  });
  const maria = commands.queryVaultSearchIndex(index, 'Maria', 'global');
  assert.ok(maria.items.some((i) => i.kind === 'person' && i.title === 'Maria Sintética'), 'T05: global search must find owner person');
  const joao = commands.queryVaultSearchIndex(index, 'João', 'global', ['person']);
  assert.ok(joao.items.length === 1 && joao.items[0].href.includes('/pessoas?person=p2'), 'T05: Pessoas filter must find secondary person');
  const foreign = commands.queryVaultSearchIndex(index, 'Estrangeira', 'global');
  assert.equal(foreign.items.length, 0, 'T05: cross-account person must NEVER leak into search');
  const hospGlobal = commands.queryVaultSearchIndex(index, 'Homolog Central', 'global');
  assert.ok(hospGlobal.items.some((i) => i.kind === 'provider' && i.title.includes('Hospital Homolog Central')), 'T06: hospital in global search');
  const hospLocais = commands.queryVaultSearchIndex(index, 'Homolog Central', 'careLocations');
  assert.ok(hospLocais.items.some((i) => i.kind === 'provider' && i.title.includes('Hospital Homolog Central')), 'T06: hospital in careLocations scope');
}

function validateHojeAndPessoasWarm(hojeSrc, pessoasSrc) {
  assert.ok(
    hojeSrc.includes("if(scope&&(mode==='checking'||mode==='unavailable')&&displayMode==='legacy')return"),
    'T16: HojePage must render DormantHojePage when displayMode === legacy during warm checking/unavailable'
  );
  assert.ok(
    pessoasSrc.includes('sortedPersons.length === 0'),
    'T16: PessoasPage must only show CardListSkeleton on cold load when no local persons are loaded'
  );
}

function validateExtendedLightContrast(cssSrc) {
  const surface = '#f9faf7';
  for (const hex of ['#3730a3', '#6b21a8', '#9a3412', '#854d0e', '#9d174d', '#3f6212', '#475569']) {
    assert.ok(cssSrc.includes(hex), `T17: missing extended light contrast override ${hex}`);
    const ratio = contrastRatio(hex, surface);
    assert.ok(ratio >= 4.5, `T17: extended color ${hex} contrast ${ratio.toFixed(2)} < 4.5`);
  }
  assert.match(cssSrc, /html\.light button:disabled/, 'T17: light disabled button contrast rule missing');
}

function validateValidProofPdf() {
  const pdfPath = path.join(ROOT, 'scripts/hml/fixtures/homolog-vlt-anexo-02.pdf');
  assert.ok(fs.existsSync(pdfPath), 'T18: valid proof PDF fixture missing');
  const raw = fs.readFileSync(pdfPath, 'ascii');
  assert.ok(raw.startsWith('%PDF-1.4'), 'T18: proof PDF header invalid');
  assert.ok(raw.includes('MediaBox [0 0 595 842]'), 'T18: proof PDF must be standard A4');
  assert.ok(raw.includes('HOMOLOG-VLT-ANEXO-02'), 'T18: proof PDF marker missing');
  const pos = /(\d+)\s+(\d+)\s+Td/.exec(raw);
  assert.ok(pos, 'T18: proof PDF text origin missing');
  const x = Number(pos[1]), y = Number(pos[2]);
  assert.ok(x >= 48 && x <= 547 && y >= 48 && y <= 794, `T18: proof PDF marker (${x},${y}) outside safe 48pt margin`);
}

function validateTailwindThemeVars(twSrc, cssSrc) {
  assert.ok(twSrc.includes('rgb(var(--ice-rgb) / <alpha-value>)'), 'T27: tailwind ice must bind to --ice-rgb');
  assert.ok(twSrc.includes('rgb(var(--ice-soft-rgb) / <alpha-value>)'), 'T27: tailwind ice.soft must bind to --ice-soft-rgb');
  assert.ok(twSrc.includes('rgb(var(--coral-rgb) / <alpha-value>)'), 'T27: tailwind coral must bind to --coral-rgb');
  assert.ok(!twSrc.includes('DEFAULT: "#2FE3C9"'), 'T27: hardcoded pale cyan #2FE3C9 forbidden in tailwind.config.ts');
  assert.ok(cssSrc.includes('--ice-soft-rgb: 7 89 133;'), 'T27: html.light missing --ice-soft-rgb override');
}

function validateDisplaySessionContinuity(deviceSrc) {
  assert.ok(deviceSrc.includes('displayModeKeyPrefix'), 'T23/T24: display mode must persist in sessionStorage');
  assert.ok(deviceSrc.includes('offlineDenial.read(uid)'), 'T23/T24: sessionStorage display mode must honor offlineDenial');
  assert.ok(deviceSrc.includes("if(mode==='hold')clearSessionDisplayMode(uid)"), 'T23/T24: hold must clear display cache');
}

function validateLocaisLoadGuard(locaisSrc) {
  assert.ok(locaisSrc.includes('locaisLoading || hospitaisLoading'), 'T24: Locais must guard EmptyState during IndexedDB load');
}

function validatePluralization(homeSrc, metricsSrc, hospitaisSrc, doseCardSrc) {
  assert.ok(homeSrc.includes('decisão acompanhada'), 'T27: Home must support singular decisão acompanhada');
  assert.ok(metricsSrc.includes('completedDoses === 1 ? "Concluída" : "Concluídas"'), 'T27: HomeQuickMetrics singular Concluída');
  assert.ok(hospitaisSrc.includes('unidade disponível'), 'T27: Hospitais singular unidade disponível');
  assert.ok(doseCardSrc.includes('item.unidadePorDose === 1 ? "unidade" : "unidades"'), 'T27: TodayDoseTimelineCard singular unidade');
}

function main() {
  const viewerSrc = fs.readFileSync(path.join(ROOT, 'components/documents/VaultAttachmentViewer.tsx'), 'utf8');
  const rendererSrc = fs.readFileSync(path.join(ROOT, 'lib/documents/pdf-canvas-renderer.ts'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8');
  const twSrc = fs.readFileSync(path.join(ROOT, 'tailwind.config.ts'), 'utf8');
  const deviceSrc = fs.readFileSync(path.join(ROOT, 'lib/sync/macro02-device-r5.ts'), 'utf8');
  const locaisSrc = fs.readFileSync(path.join(ROOT, 'app/saude/locais/page.tsx'), 'utf8');
  const modeSrc = fs.readFileSync(path.join(ROOT, 'hooks/useMacro02ModeR5.ts'), 'utf8');
  const hojeSrc = fs.readFileSync(path.join(ROOT, 'app/hoje/page.tsx'), 'utf8');
  const pessoasSrc = fs.readFileSync(path.join(ROOT, 'app/pessoas/page.tsx'), 'utf8');
  const homeSrc = fs.readFileSync(path.join(ROOT, 'app/page.tsx'), 'utf8');
  const metricsSrc = fs.readFileSync(path.join(ROOT, 'components/home/HomeQuickMetrics.tsx'), 'utf8');
  const hospitaisSrc = fs.readFileSync(path.join(ROOT, 'app/saude/hospitais/page.tsx'), 'utf8');
  const doseCardSrc = fs.readFileSync(path.join(ROOT, 'components/hoje/TodayDoseTimelineCard.tsx'), 'utf8');

  validateViewerNoClip(viewerSrc, rendererSrc);
  validateLightContrast(cssSrc);
  validateExtendedLightContrast(cssSrc);
  validateTailwindThemeVars(twSrc, cssSrc);
  validateDisplaySessionContinuity(deviceSrc);
  validateLocaisHospitals(locaisSrc);
  validateLocaisLoadGuard(locaisSrc);
  validateSearchIndexesPersonsAndHospitals();
  validateHojeAndPessoasWarm(hojeSrc, pessoasSrc);
  validateValidProofPdf();
  validatePluralization(homeSrc, metricsSrc, hospitaisSrc, doseCardSrc);
  assert.ok(
    modeSrc.includes("(observed==='premium'||observed==='legacy')?observed:mode"),
    'T04: useScopedMacro02Display must preserve observed legacy mode on warm route change'
  );

  // Adversarial negative self-tests (T11 / T21 / T25)
  let caught = 0;
  assert.throws(() => { caught++; validateViewerNoClip('items-center justify-center', ''); });
  assert.throws(() => { caught++; validateLightContrast('html.light { --ice: #2fe3c9; }'); });
  assert.throws(() => { caught++; validateLocaisHospitals('export default function Page() { return null; }'); });
  assert.throws(() => { caught++; validateHojeAndPessoasWarm('if(mode==="legacy")return null;', 'if(isLoading)return <CardListSkeleton/>;'); });
  assert.throws(() => { caught++; validateExtendedLightContrast('html.light {}'); });
  assert.throws(() => { caught++; validateTailwindThemeVars('ice: { DEFAULT: "#2FE3C9" }', ''); });
  assert.throws(() => { caught++; validateDisplaySessionContinuity('let observedUIMode = null;'); });

  console.log(`R19_TERMINAL_CONVERGENCE_TEST=PASS checks=13 adversarial_caught=${caught}/7`);
}

main();
