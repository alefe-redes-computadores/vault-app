const fs = require("node:fs");
const assert = require("node:assert/strict");

const read = path => fs.readFileSync(path, "utf8");
const ok = (name, fn) => { fn(); console.log("✓", name); };

const pending = read("components/PendingDosesModal.tsx");
const medications = read("app/saude/medicamentos/page.tsx");
const listCard = read("components/list/ListCard.tsx");
const operational = read("components/saude/MedicationOperationalStrip.tsx");
const hero = read("components/home/HomeDailyHero.tsx");
const alert = read("components/home/HomeAlertRow.tsx");
const attention = read("components/home/HomeAttentionRail.tsx");
const home = read("app/page.tsx");

ok("modal distingue caminho padrão da exceção", () => {
  assert.match(pending, /data-vault-dose-primary-action="scheduled"[^\n]*bg-ice[^\n]*text-void/);
  assert.match(pending, /data-vault-dose-secondary-action="custom-time"[^\n]*text-ice/);
  const fields=read("components/hoje/PendingReviewPathsR3.tsx");
  assert.match(fields,/Horário real informado/);
  assert.match(fields,/aria-pressed=\{choice\?\.kind==='scheduled'\}/);
  assert.match(fields,/aria-pressed=\{choice\?\.kind==='custom'\}/);
  assert.match(pending, /<ReviewTimeFieldsR3[\s\S]*Salvar e revisar próximo medicamento/);
  assert.match(pending, /disabled=\{existeProcessamento\|\|!chosen\|\|missingTime\}/);
});
ok("modal preserva safe area e contraste", () => {
  assert.match(pending, /pb-\[max\(1rem,env\(safe-area-inset-bottom\)\)\]/);
  assert.match(pending, /text-\[10px\] leading-relaxed text-ink-muted">Cada ocorrência mantém seu próprio registro/);
  assert.match(pending, /min-h-11 text-xs text-ice[^\n]*handleSelectDose\(live\)[^\n]*Revisar individualmente/);
});
ok("tarja regulatória é lateral, textual e clicável", () => {
  assert.match(listCard, /railSize\?: "standard" \| "slim" \| "label"/);
  assert.match(medications, /railSize="label"/);
  assert.match(medications, /writing-mode:vertical-rl/);
  assert.match(medications, /setSelectedRegulatory/);
  assert.doesNotMatch(medications, />Fonte confirmada</);
});
ok("compacto preserva os metadados sem botões invisíveis e desloca procedência para Ficha", () => {
  const sheet360=read("components/saude/MedicationSheet360R3.tsx");
  assert.match(medications, /data-vault-compact-medication-meta className="sr-only"/);
  assert.match(medications, /manufacturerH01=manufacturerFacts\.compactLabel/);
  assert.match(read('lib/medications/manufacturer-continuity.ts'), /Últ\. aquisição:/);
  assert.match(medications, /<MedicationProvenanceBadge name=\{manufacturerH01\}/);
  assert.match(medications, /openMedicationSheet360\("ficha"\)/);
  assert.doesNotMatch(medications, /openMedicationContextP7R3\("regime"\)/);
  assert.match(medications, /catalogManufacturer: catalogIdentity\?\.manufacturer/);
  assert.match(sheet360, /value\.catalogManufacturer/);
  assert.match(sheet360, /value\.provenance/);
  assert.doesNotMatch(medications, /data-vault-ui360-r2-med-evidence/);
});
ok("saldo vazio não cria equivalência visual redundante", () => {
  assert.match(operational, /redundantEmptyDetail/);
  assert.match(operational, /!redundantEmptyDetail/);
});
ok("rotina recupera contexto visual sem recalcular autoridade", () => {
  assert.match(hero, /\{title\}/);
  assert.match(hero, /\{description\}/);
  assert.match(hero, /role="progressbar"/);
  assert.doesNotMatch(hero, /contextLabel &&/);
  assert.match(home, /routineContextP7R3/);
});
ok("agenda mostra três retiradas ricas e ícones relacionais", () => {
  assert.match(home, /retiradasAgendaM147\.slice\(0, 3\)/);
  assert.match(home, /medicamentoLigado \? <MedicationFormatIcon formato=\{medicamentoLigado\.formato\}/);
  assert.match(home, /isSusWithdrawal \? "Retirada programada no SUS"/);
  assert.match(home, /isPurchasedWithdrawal \? "Retirada em farmácia \/ compra"/);
  assert.match(home, /Ver mais \{retiradasAgendaM147\.length - 3\} na Agenda/);
});
ok("atenção usa superfície neutra e entidade sem banho monocromático", () => {
  assert.match(attention, /border-surface-border\/50 bg-surface\/55/);
  assert.match(attention, /alerts\.slice\(0, 1\)/);
  assert.match(attention, /aria-expanded=\{expanded\}/);
  assert.match(alert, /case "estoque"[\s\S]*<Package size=\{17\}/);
  assert.match(alert, /border-surface-border\/65 bg-surface/);
  assert.doesNotMatch(alert, /borderColor:/);
});
ok("Brain lido deixa a primeira dobra usando autoridade existente", () => {
  assert.match(home, /quantityFollowUpFeedback/);
  assert.match(home, /feedback === "already_knew"/);
  assert.match(home, /quantityFollowUpInsight && !quantityFollowUpChecked/);
});

console.log("VAULT M153 P6 VISUAL RECOVERY — OK");
