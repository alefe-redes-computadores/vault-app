import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");
const ok = (condition, message) => {
  if (!condition) throw new Error(`V61-FINAL: ${message}`);
  console.log(`OK: ${message}`);
};

const memoryPath = "lib/health-intelligence/insight-memory.ts";
ok(fs.existsSync(memoryPath), "insight-memory existe");

const memory = read(memoryPath);
const policy = read("lib/health-intelligence/notification-policy.ts");
const brainNext = read("lib/health-intelligence/brain-next.ts");
const reconciler = read("components/InsightNotificationReconciler.tsx");
const longitudinal = read("lib/health-intelligence/longitudinal-insights.ts");

ok(/export function getHealthInsightSemanticKey\s*\(/.test(memory), "semantic key estável exportada");
ok(/export function getHealthInsightStateSignature\s*\(/.test(memory), "state signature exportada");
ok(/state_escalated/.test(memory) && /didEscalate\s*\(/.test(memory), "escalada de estado implementada");
ok(/state_changed/.test(memory) && /didChangeSubstantially\s*\(/.test(memory), "mudança substantiva implementada");
ok(/12 \* 60 \* 60 \* 1000/.test(memory) && /36 \* 60 \* 60 \* 1000/.test(memory) && /72 \* 60 \* 60 \* 1000/.test(memory), "cooldown adaptativo 12h/36h/72h");
ok(/storageKey\(personId, semanticKey\)/.test(memory), "memória é person-scoped");
ok(/catch\s*\{[\s\S]*?return null;[\s\S]*?\}/.test(memory) && /localStorage\.setItem/.test(memory), "falha de storage é tolerada");

ok(/export function rankHealthInsightNotificationCandidates\s*\(/.test(policy), "policy ranqueia múltiplos candidatos");
ok(/categoria === ["']agenda["']/.test(policy) && /return false/.test(policy), "agenda excluída do push comportamental");
ok(/compareBrainSignals/.test(policy) && /gravidadeSeguranca/.test(brainNext) && /urgencia/.test(brainNext) && /confianca/.test(brainNext) && /amostra/.test(brainNext) && /dataQualityPenalty/.test(brainNext), "ranking usa gravidade, urgência, confiança, amostra e qualidade de dados");
ok(/export function selectHealthInsightNotificationCandidate\s*\(/.test(policy), "compatibilidade antiga preservada");
ok(/export function getHealthInsightNotificationRoute\s*\(/.test(policy), "helper de rota contextual existe");
ok(
  /\?insight=/.test(policy) &&
  /encodeURIComponent\(insightId\)/.test(policy) &&
  /\/inteligencia\/alertas\?insight=/.test(policy) &&
  /["']\/inteligencia\/alertas["']/.test(policy),
  "helper abre alerta persistente exato e preserva fallback do Cérebro V5"
);

ok(reconciler.includes("rankHealthInsightNotificationCandidates(insights,Math.max(5,insights.length))")&&reconciler.includes("await publishInternal(novel.slice(1))"), "ranking integral e demais revisões preservadas na Inbox sem alarme duplicado");
ok(/shouldDeliverHealthInsight\(activePersonId, candidate\)/.test(reconciler), "memória é consultada por candidato antes da seleção");
ok(reconciler.includes("const novel=eligible.filter")&&reconciler.includes("shouldCommunicateBrainRevision({decision:item.decision")&&reconciler.includes("alreadyCommunicated:!!key&&priorInternal.has(key)")&&reconciler.includes("const selected = novel[0]"), "primeira revisão material elegível, com deduplicação por origem e sem repetição por relógio");
ok(/await scheduleWithInbox\(\[\s*\{/.test(reconciler) && reconciler.includes("notifications=>LocalNotifications.schedule({notifications})"), "ciclo agenda uma única notificação");
ok(/getHealthInsightNotificationRoute\(\s*candidate\s*\)/.test(reconciler), "reconciliador usa helper de rota");

const asyncFlows = [...reconciler.matchAll(/void \(async \(\) => \{([\s\S]*?)\}\)\(\)\.catch/g)];
const asyncFlow = asyncFlows.find((match) => match[1].includes("recordHealthInsightDelivery("));
ok(Boolean(asyncFlow), "fluxo assíncrono de entrega identificado");
const flow = asyncFlow?.[1] ?? "";
const schedule = flow.lastIndexOf("await scheduleWithInbox(");
const record = flow.indexOf("recordHealthInsightDelivery(");
ok(schedule >= 0 && record > schedule && read("lib/notification-inbox/native.ts").includes("const result=await schedule("), "memória é gravada somente após await schedule");

ok(/retiradas:\s*context\.retiradas\.filter\(\(item\) => item\.person_id === context\.personId\)/.test(longitudinal), "retiradas são person-scoped no longitudinal");

console.log("VAULT V61-FINAL — CONTRATO OK");
