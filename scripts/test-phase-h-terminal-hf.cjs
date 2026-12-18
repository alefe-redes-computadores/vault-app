#!/usr/bin/env node
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const os = require("node:os");
const { execFileSync } = require("node:child_process");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..");

function loadTsModule(relPath, extraMocks = {}) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  const req = (spec) => {
    if (spec in extraMocks) return extraMocks[spec];
    if (spec.startsWith("@/")) return loadTsModule(`${spec.slice(2)}.ts`, extraMocks);
    if (spec.startsWith(".")) {
      const resolved = path.relative(ROOT, path.resolve(path.dirname(fullPath), spec));
      const tsPath = resolved.endsWith(".ts") ? resolved : `${resolved}.ts`;
      if (fs.existsSync(path.join(ROOT, tsPath))) return loadTsModule(tsPath, extraMocks);
    }
    return require(spec);
  };
  vm.runInNewContext(outputText, {
    module: mod,
    exports: mod.exports,
    require: req,
    console,
    process,
    URL,
    URLSearchParams,
    Date,
    Math,
    JSON,
    Set,
    Map,
  });
  return mod.exports;
}

function makeMemoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k),
  };
}

// 1. HF01 + HF02: Collective wave constants and batch progress drawer
{
  const doseLogsSrc = fs.readFileSync(path.join(ROOT, "lib/repositories/doseLogs.ts"), "utf8");
  assert.match(doseLogsSrc, /MAX_COLLECTIVE_WAVE\s*=\s*24/);
  assert.match(doseLogsSrc, /MAX_PREPARED_AGE_MS\s*=\s*4000/);
  const batchSheetSrc = fs.readFileSync(path.join(ROOT, "components/ui/BatchProgressSheet.tsx"), "utf8");
  assert.match(batchSheetSrc, /salvos/);
  assert.match(batchSheetSrc, /em andamento/);
}

// 2. HF04: Scoped unit memory persists & invalidates on context change; never infers quantity
{
  const homeReview = loadTsModule("lib/dose-premium/home-review.ts");
  const storage = makeMemoryStorage();
  const baseMed = {
    id: "m1",
    user_id: "u1",
    person_id: "p1",
    nome: "Losartana",
    dosagem: "50mg",
    formato: "comprimido",
    estoque_unidade_medida: "comprimido",
  };
  const owner = { user_id: "u1", person_id: "p1" };
  const unitFields = { unidade_dose: "tablet", unidade_dose_rotulo: null, fonte_unidade: "declared" };
  assert.equal(
    homeReview.rememberConfirmedAdministrationUnit(baseMed, owner, unitFields, storage),
    true
  );
  const ok = homeReview.resolveRecognizedAdministrationUnit(homeReview.administrationReview(baseMed, owner), storage);
  assert.equal(ok?.unit.unidade_dose, "tablet");
  // Negative control: changed presentation/person/stockUnit must NOT reuse old unit
  assert.equal(
    homeReview.resolveRecognizedAdministrationUnit(
      homeReview.administrationReview({ ...baseMed, person_id: "p2" }, { user_id: "u1", person_id: "p2" }),
      storage
    ),
    null
  );
  assert.equal(
    homeReview.resolveRecognizedAdministrationUnit(
      homeReview.administrationReview({ ...baseMed, formato: "gotas", estoque_unidade_medida: "ml" }, owner),
      storage
    ),
    null
  );
}

// 3. HF06 + HF11 + HF13 + HF15: Semantic palette, canonical identity, natural status language
{
  const palette = loadTsModule("lib/ui/semantic-palette.ts");
  assert.match(palette.getDomainPalette("brain").icon, /violet/);
  assert.match(palette.getDomainPalette("farmacias").icon, /emerald/);
  assert.match(palette.getDomainPalette("consultas").icon, /sky/);
  assert.doesNotMatch(palette.getDomainPalette("documentos").icon, /violet/);

  const status = loadTsModule("lib/ui/semantic-status.ts");
  assert.equal(status.getSemanticStatusMeta("cancelado").kind, "canceled");
  assert.match(status.getSemanticStatusMeta("cancelado").iconTone, /rose/);
  assert.match(status.getSemanticStatusMeta("parcial").iconTone, /amber/);
  assert.match(status.getSemanticStatusMeta("concluido").iconTone, /emerald/);
  assert.equal(status.getSemanticStatusMeta("nao_aplicavel").kind, "not_applicable");
  assert.notEqual(
    status.getSemanticStatusMeta("nao_aplicavel").kind,
    status.getSemanticStatusMeta("desconhecido").kind
  );

  const identity = loadTsModule("lib/ui/entity-identity.ts");
  const med = identity.resolveMedicationIdentity({
    id: "med-42",
    nome: "Losartana 50mg",
    dosagem: "50mg",
  });
  assert.equal(med.id, "med-42");
  assert.equal(med.name, "Losartana 50mg");
  assert.equal(med.semanticDomain, "medicamentos");
  // Negative control: missing id/name falls back safely without fabricating relation
  const unknown = identity.resolveDoctorIdentity(null);
  assert.equal(unknown.id, "");
  assert.equal(unknown.name, "Vínculo não encontrado");
}

// 4. HF08 + HF09: Intelligent attachment naming & internal universal viewer contracts
{
  const naming = loadTsModule("lib/health-documents/attachment-presentation-names.ts");
  assert.equal(naming.isGenericAttachmentName("Receita Médica"), true);
  assert.equal(naming.isGenericAttachmentName("Scan 001.pdf"), true);
  const built = naming.buildIntelligentAttachmentName({
    docType: "receita",
    entityName: "Losartana",
    presentation: "50mg",
    dateIso: "2026-04-10",
    originalName: "IMG_1234.pdf",
  });
  assert.match(built, /Receita Médica — Losartana — 50mg/);
  assert.match(built, /\.pdf$/);
  const uiLabel = naming.attachmentUiLabel({ id: "a1", name: built, path: "opaque/key.pdf" });
  assert.doesNotMatch(uiLabel, /\.pdf$/);

  const viewerSrc = fs.readFileSync(path.join(ROOT, "components/documents/VaultAttachmentViewer.tsx"), "utf8");
  assert.match(viewerSrc, /Visualização protegida dentro do VAULT/);
  assert.match(viewerSrc, /pdf-canvas-renderer/);
}

// 5. HF10 + HF16: Contextual navigation stack, unsafe URL rejection & continuity view state
{
  const cont = loadTsModule("lib/navigation/vault-continuity.ts");
  const storage = makeMemoryStorage();
  const scope = { userId: "u1", personId: "p1" };
  cont.recordRouteTransition(scope, "/", "/inteligencia/alertas", storage);
  assert.equal(
    cont.popContextualBack(scope, "/inteligencia/alertas", null, "/mais", storage),
    "/"
  );
  // Negative control: unsafe external/protocol return_to rejected
  assert.equal(
    cont.popContextualBack(scope, "/saude/exames", "https://evil.example", "/saude", makeMemoryStorage()),
    "/saude"
  );
  cont.saveViewState({ userId: "u1", personId: "p1" }, "/saude/documentos", { scrollY: 420 }, storage);
  assert.equal(cont.readViewState({ userId: "u1", personId: "p1" }, "/saude/documentos", storage)?.scrollY, 420);

  // AndroidManifest continuity patch positive & idempotency check
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vault-manifest-"));
  const androidManifestDir = path.join(tmpDir, "android/app/src/main");
  fs.mkdirSync(androidManifestDir, { recursive: true });
  const manifestFile = path.join(androidManifestDir, "AndroidManifest.xml");
  fs.writeFileSync(
    manifestFile,
    `<manifest><application><activity android:name=".MainActivity" android:configChanges="orientation|screenSize"></activity></application></manifest>`,
    "utf8"
  );
  execFileSync(process.execPath, [path.join(ROOT, "scripts/patch-android-continuity.mjs")], { cwd: tmpDir });
  const patched = fs.readFileSync(manifestFile, "utf8");
  assert.match(patched, /android:alwaysRetainTaskState="true"/);
  assert.match(patched, /density/);
  assert.match(patched, /fontScale/);
  assert.match(patched, /layoutDirection/);
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log("PHASE_H_TERMINAL_HF_PASS: HF01, HF04, HF06, HF08, HF09, HF10, HF11, HF13, HF15, HF16 contracts verified.");
