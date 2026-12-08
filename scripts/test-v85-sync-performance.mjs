import fs from "node:fs";

const read = (path) => fs.readFileSync(path, "utf8");
const ok = (value, message) => { if (!value) throw new Error(`V85: ${message}`); };

const providers = read("components/Providers.tsx");
const realtime = read("hooks/useSupabaseRealtime.ts");
const coordinator = read("lib/sync/coordinator.ts");
const feedback = read("components/GlobalSyncIssueAlert.tsx");

ok(providers.includes("runVaultPullSingleFlight"), "pull global não está deduplicado");
ok(providers.includes("useSupabaseRealtime(user?.id)"), "Realtime não reutiliza a identidade do AuthProvider");
ok(!realtime.includes("auth.getUser"), "Realtime ainda faz validação remota duplicada");
ok(!realtime.includes("onAuthStateChange"), "Realtime ainda instala listener de autenticação duplicado");
ok(coordinator.includes("activePulls"), "coordenador single-flight ausente");
ok(coordinator.includes("yieldToFirstPaint"), "primeiro paint não foi priorizado");
// UX11 replaces the timed activity indicator with silence on healthy sync.
ok(feedback.includes('failedCount <= 0 && runtime.phase !== "error" && !queueUnavailable) return null'),
  "sincronização saudável deve ficar silenciosa e erros devem permanecer acessíveis");
ok(!feedback.includes("animate-ping") && feedback.includes('role="alert"'),
  "o alerta de falha deve ser acessível sem indicador persistente de atividade");
ok(feedback.includes('router.push("/diagnostico")'), "falha não leva ao diagnóstico");

console.log("V85 SYNC PERFORMANCE — CONTRATO OK");
