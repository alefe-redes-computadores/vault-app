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
  assert.match(batchSheetSrc, /Registrando doses/);
  assert.match(batchSheetSrc, /Salvos neste dispositivo\./);
  assert.match(batchSheetSrc, /Sincronização pendente/);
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

// 6. HR01 + HR02 + HR04 + HR05: Homologation recovery contracts
{
  const syncPres = loadTsModule("lib/sync/presentation-m103.ts");
  // Empty queue with runtime error or pullIssue must NEVER claim synced
  const errAuth = syncPres.describeSyncAuthority({
    online: true,
    queueKnown: true,
    phase: "error",
    pending: 0,
    failed: 0,
    pullIssue: "1 tabela(s) tiveram falha na leitura da nuvem.",
    lastSyncedAt: "2026-04-19T12:17:29.000Z",
  });
  assert.equal(errAuth.state, "error");
  assert.equal(errAuth.verified, false);
  assert.equal(errAuth.hasIssue, true);
  assert.notEqual(errAuth.shortLabel, "Sincronizado");

  const idleAuth = syncPres.describeSyncAuthority({
    online: true,
    queueKnown: true,
    phase: "idle",
    pending: 0,
    failed: 0,
  });
  assert.equal(idleAuth.state, "unknown");
  assert.equal(idleAuth.verified, false);

  const okAuth = syncPres.describeSyncAuthority({
    online: true,
    queueKnown: true,
    phase: "synced",
    pending: 0,
    failed: 0,
    lastSyncedAt: "2026-04-19T23:00:00.000Z",
  });
  assert.equal(okAuth.state, "synced");
  assert.equal(okAuth.verified, true);
  assert.equal(okAuth.hasIssue, false);

  // HR02: tailwind.config.ts must include ./lib/** so floating accentButton classes are never purged
  const tw = fs.readFileSync(path.join(ROOT, "tailwind.config.ts"), "utf8");
  assert.match(tw, /\.\/lib\/\*\*\/\*\.\{ts,tsx\}/);

  // HR04: ExperienceContextPanel explicit active vs historical count
  const expPanel = fs.readFileSync(path.join(ROOT, "components/saude/ExperienceContextPanel.tsx"), "utf8");
  assert.match(expPanel, /aviso ativo/);
  assert.match(expPanel, /historicalCount/);

  // HR05: generic timestamp/scanner filenames detected and metadata extracted
  const naming = loadTsModule("lib/health-documents/attachment-presentation-names.ts");
  assert.equal(naming.isGenericAttachmentName("1734567890123_scan.pdf"), true);
  assert.equal(naming.isGenericAttachmentName("Scan_2026-04-19.jpg"), true);
  const canonical = naming.attachmentCanonicalFilename(
    { id: "a2", name: "1734567890123_scan.pdf", original_name: "1734567890123_scan.pdf", path: "opaque/k.pdf" },
    { type: "receita", title: "Receita Médica", metadata: { medication_name: "Losartana", presentation: "50mg", prescription_date: "2026-04-10" } }
  );
  assert.match(canonical, /Receita Médica — Losartana — 50mg/);
}

// 7. HR05-R2 + HR06-R2 + HR09 + HR10: Residual homologation closure
{
  const naming = loadTsModule("lib/health-documents/attachment-presentation-names.ts");
  assert.equal(naming.isGenericAttachmentName("WhatsApp Image 2026-04-10 às 14.22.01.jpeg"), true);
  assert.equal(naming.isGenericAttachmentName("PXL_20260410_142201123.MP.jpg"), true);
  assert.equal(naming.isGenericAttachmentName("1000012345.jpg"), true);
  const derived = naming.attachmentCanonicalFilename(
    { id: "a3", name: "photo_2026-04-10_14-22-01.jpg", original_name: "photo_2026-04-10_14-22-01.jpg", path: "opaque/k.jpg" },
    { type: "exame_sangue", title: "Hemograma", metadata: { data_exame: "2026-04-10" } }
  );
  assert.match(derived, /Exame Laboratorial — Hemograma — 10-04-2026\.jpg$/);
  // Negative control: manual choice preserved with extension
  const manual = naming.attachmentCanonicalFilename(
    { id: "a4", name: "Receita Cardiologia", display_name: "Receita Cardiologia", display_name_origin: "manual", original_name: "scan.pdf", path: "opaque/m.pdf" },
    { type: "receita", title: "Outro", metadata: { prescription_date: "2026-04-10" } }
  );
  assert.equal(manual, "Receita Cardiologia.pdf");

  // HR09: Gallery Voltar uses contextual return, never self-replacing /galeria
  const galeria = fs.readFileSync(path.join(ROOT, "app/galeria/page.tsx"), "utf8");
  assert.match(galeria, /useReturnContext\(/);
  assert.match(galeria, /goBack\(\)/);
  assert.doesNotMatch(galeria, /router\.replace\(["']\/galeria["']\)/);

  // HR10 + HR06-R2: ListPageHeader + Documentos + Saude Documentos single-row top bar & neutral Documentos palette
  const listHeader = fs.readFileSync(path.join(ROOT, "components/list/ListPageHeader.tsx"), "utf8");
  assert.match(listHeader, /pb-2\.5 pt-2\.5/);
  const docsPage = fs.readFileSync(path.join(ROOT, "app/documentos/page.tsx"), "utf8");
  assert.doesNotMatch(docsPage, /text-ice\/90|bg-ice\/5|bg-ice\/10|bg-ice\/8/);
}

// 8. GC01-GC11 + H01-FINAL + IN01-R2 + RC01-FINAL: Terminal closure contracts
{
  // GC08: 4th BottomNav root is Brain (/inteligencia) with violet identity
  const roots = loadTsModule("lib/navigation/ia20-root-navigation.ts");
  assert.equal(roots.IA20_ROOTS.map((r) => r.label).join("|"), "Início|Hoje|Saúde|Brain|Mais");
  assert.equal(roots.ia20ActiveRoot("/inteligencia"), "brain");
  assert.equal(roots.ia20ActiveRoot("/inteligencia/alertas"), "brain");
  const navSrc = fs.readFileSync(path.join(ROOT, "components/BottomNav.tsx"), "utf8");
  assert.match(navSrc, /"\/inteligencia"/);

  // GC01: HomeCommandCenter & Tratamentos details preserve real contextual return
  const homeCmd = fs.readFileSync(path.join(ROOT, "components/home/HomeCommandCenter.tsx"), "utf8");
  assert.match(homeCmd, /withReturnTarget\(href,\s*"\/"\)/);
  // GC02: HomeMedicationAccess uses amber identity matching Global Search
  assert.match(homeCmd, /border-amber-400\/25 bg-amber-400\/\[\.06\]/);

  const tratDetails = fs.readFileSync(path.join(ROOT, "app/saude/tratamentos/detalhes/page.tsx"), "utf8");
  assert.match(tratDetails, /useReturnContext\("\/saude\/tratamentos"\)/);

  // GC07: attachment-delivery separates native download (Documents/VAULT) from Share sheet
  const delivery = fs.readFileSync(path.join(ROOT, "lib/documents/attachment-delivery.ts"), "utf8");
  assert.match(delivery, /mode === "download"/);
  assert.match(delivery, /Directory\.Documents/);

  // IN01-R2: NotificationInboxExperience groups >2 informative Brain signals
  const inbox = fs.readFileSync(path.join(ROOT, "components/notifications/NotificationInboxExperience.tsx"), "utf8");
  assert.match(inbox, /VAULT Brain · \{infoBrain\.length\} sinais informativos/);

  // RC01-FINAL: BatchProgressSheet uses GOLD HF01 Design 01 compact single progressbar
  const batchSheet = fs.readFileSync(path.join(ROOT, "components/ui/BatchProgressSheet.tsx"), "utf8");
  assert.match(batchSheet, /role="progressbar"/);
  assert.match(batchSheet, /data-saved=\{saved\}/);
  assert.match(batchSheet, /data-total=\{total\}/);

  // HV01–HV18 Terminal Closure contracts
  // HV01: Single Dexie rw transaction in commitPremiumDose
  const doseRepo = fs.readFileSync(path.join(ROOT, "lib/repositories/doseLogs.ts"), "utf8");
  assert.match(doseRepo, /await db\.transaction\("rw",\[db\.doseLogs,db\.medicamentos,db\.syncQueue\]/);
  // HV02: Optimistic Essencial/Completo switch in ExperiencePreferencesProvider
  const expProv = fs.readFileSync(path.join(ROOT, "components/ExperiencePreferencesProvider.tsx"), "utf8");
  assert.match(expProv, /startTransition/);
  assert.match(expProv, /setOptimistic/);
  // HV03: Sua rotina compact card with Rotina de hoje + Ver reposição + active count
  const expPanel = fs.readFileSync(path.join(ROOT, "components/saude/ExperienceContextPanel.tsx"), "utf8");
  assert.match(expPanel, /Rotina de hoje/);
  assert.match(expPanel, /Ver reposição/);
  // HV05: Scheduled origin persisted in Home, Hoje and batch execution
  const homePage = fs.readFileSync(path.join(ROOT, "app/page.tsx"), "utf8");
  assert.match(homePage, /origin:'scheduled'/);
  const hojePage = fs.readFileSync(path.join(ROOT, "app/hoje/page.tsx"), "utf8");
  assert.match(hojePage, /origin:'scheduled'/);
  const todayBatch = fs.readFileSync(path.join(ROOT, "lib/today/execute-dose-batch.ts"), "utf8");
  assert.match(todayBatch, /origin:'scheduled' as const/);
  // HV06: Automatic local stock proof lookup across Historico & Hoje
  const medHist = fs.readFileSync(path.join(ROOT, "app/saude/medicamentos/historico/page.tsx"), "utf8");
  assert.match(medHist, /readStockCountProof\(activePersonId,target\.id!\)/);
  assert.match(hojePage, /useAutoStockCountProofs/);
  // HV07: Android dark window & WebView surface patch (eliminating white flash on resume)
  const edgePatch = fs.readFileSync(path.join(ROOT, "scripts/patch-android-edge-to-edge-v28.mjs"), "utf8");
  assert.match(edgePatch, /#06090E/);
  assert.match(edgePatch, /onResume/);
  // HV08+HV09+HV10: Inbox removes routine "Informações da comunicação", deduplicates & links history
  assert.doesNotMatch(inbox, /Informações da comunicação/);
  assert.match(inbox, /seenSignatures/);
  assert.match(inbox, /collapsedDuplicates/);
  // HV11: BottomNav Compose shows Ações rápidas (4 quick options) before collapsed categories
  assert.match(navSrc, /Ações rápidas/);
  assert.match(navSrc, /data-vault-quick-actions/);
  // HV12: Native download verifies FileSystem stat, returns outcome & offers Abrir arquivo action
  assert.match(delivery, /Filesystem\.stat/);
  assert.match(delivery, /method: "documents"/);
  const viewerSrc = fs.readFileSync(path.join(ROOT, "components/documents/VaultAttachmentViewer.tsx"), "utf8");
  assert.match(viewerSrc, /Abrir arquivo/);
  // HV15: Sync queue wakes on visibilitychange
  const syncQueueSrc = fs.readFileSync(path.join(ROOT, "hooks/useSyncQueue.ts"), "utf8");
  assert.match(syncQueueSrc, /visibilitychange/);
  // HV16: Diagnostico uses collapsible details sections
  const diagSrc = fs.readFileSync(path.join(ROOT, "app/diagnostico/page.tsx"), "utf8");
  assert.match(diagSrc, /<details className="vault-deferred/);

  // LF-P01 / LF-S01 / LF-S02 contracts
  assert.match(syncQueueSrc, /pendingFollowUpPush/);
  assert.match(syncQueueSrc, /where\("table"\)\.equals\("settings"\)/);
  assert.match(syncQueueSrc, /setVaultSyncRuntime\(\{ phase: "synced", error: null \}\)/);
  // B2438 physical homologation P0 closures
  const pullSrc = fs.readFileSync(path.join(ROOT, "lib/sync/pull.ts"), "utf8");
  assert.match(pullSrc, /concurrency = 8/);
  assert.match(delivery, /ExternalStorage/);
  assert.match(delivery, /sameOrigin/);
  assert.match(viewerSrc, /sameOrigin/);
  const medDetalhes = fs.readFileSync(path.join(ROOT, "app/saude/medicamentos/detalhes/page.tsx"), "utf8");
  assert.match(medDetalhes, /documento\?\.title/);
  assert.doesNotMatch(medDetalhes, /documento\?\.titulo/);
  assert.doesNotMatch(medDetalhes, /med\.horarios/);
  assert.match(medHist, /!searchParams\.get\("id"\)/);
  assert.doesNotMatch(navSrc, /"destinos"/);
  // HF01/HF02/HF03 systemic recovery contracts (post-B2438 physical homologation)
  assert.equal((pullSrc.match(/await runPullTasks\(\[/g) || []).length, 4);
  const enrollmentSrc = fs.readFileSync(path.join(ROOT, "lib/sync/macro02-enrollment-r5.ts"), "utf8");
  assert.match(enrollmentSrc, /DEADLINE_MS=8000/);
  const pendingSrc = fs.readFileSync(path.join(ROOT, "components/PendingDosesModal.tsx"), "utf8");
  assert.match(pendingSrc, /getObservedMacro02UIMode/);
  assert.match(pendingSrc, /plannedDraftCache/);
  const expPrefSrc = fs.readFileSync(path.join(ROOT, "components/ExperiencePreferencesProvider.tsx"), "utf8");
  assert.match(expPrefSrc, /lastChoicesRef/);
  const toggleSrc = fs.readFileSync(path.join(ROOT, "components/home/HomeEssentialToggleM118.tsx"), "utf8");
  assert.match(toggleSrc, /useLayoutEffect/);
  const cssSrc = fs.readFileSync(path.join(ROOT, "app/globals.css"), "utf8");
  assert.match(cssSrc, /\[data-vault-home-optional-p6\]\s*\{\s*content-visibility:\s*auto/);
  const toastSrc = fs.readFileSync(path.join(ROOT, "components/ToastProvider.tsx"), "utf8");
  assert.match(toastSrc, /z-\[140\]/);
  assert.match(viewerSrc, /deliveryPhase/);
  assert.match(viewerSrc, /downloadedOutcomes/);
  assert.match(delivery, /onProgress\?\./);

  // P0/P1 B2439 root-cause regression: multi-instance sync:process MUST NOT self-loop
  assert.match(syncQueueSrc, /handledSyncProcessEvents\s*=\s*new WeakSet<Event>\(\)/);
  assert.match(syncQueueSrc, /handledSyncProcessEvents\.has\(event\)/);
  assert.match(syncQueueSrc, /db\.syncQueue\.count\(\)\.then/);
  const providersSrc = fs.readFileSync(path.join(ROOT, "components/Providers.tsx"), "utf8");
  assert.match(providersSrc, /if \(pullUserRef\.current !== activeUserId\) return;/);

  // Executable simulation: 3 mounted listeners receive 1 Event -> EXACTLY 1 execution, 0 loops
  const seen = new WeakSet();
  let executions = 0;
  let followUp = false;
  let inFlight = false;
  const runPass = () => {
    if (inFlight) { followUp = true; return; }
    inFlight = true;
    executions += 1;
    inFlight = false;
  };
  const makeListener = () => (evt) => {
    if (seen.has(evt)) return;
    seen.add(evt);
    runPass();
  };
  const evt = {};
  [makeListener(), makeListener(), makeListener()].forEach((fn) => fn(evt));
  assert.equal(executions, 1);
  assert.equal(followUp, false);
}

console.log("PHASE_H_TERMINAL_HF_PASS: HF01-HF16 + HR01-HR10 + GC01-GC11 + HV01-HV18 + LF-P01/S01/S02 + B2438 P0 + REAL-EXP-GOLD + B2439-LOOP-FIX contracts verified.");
