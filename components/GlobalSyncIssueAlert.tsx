// components/GlobalSyncIssueAlert.tsx
"use client";

import { AlertTriangle, ChevronRight } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useVaultSyncRuntime } from "@/lib/sync/runtime-status";
import { useSyncQueueSummary } from "@/hooks/useSyncQueueSummary";
import { getPullFailureMessage } from "@/lib/sync/diagnostics";
import { describeSyncAuthority } from "@/lib/sync/presentation-m103";

// VAULT_SYNC_TRUTH_V95_2
// Atividade saudável é silenciosa fora de Mais.
// Somente falha terminal interrompe o contexto atual.
export function GlobalSyncIssueAlert() {
  const router = useRouter();
  const pathname = usePathname().replace(/\/+$/, "") || "/";
  const runtime = useVaultSyncRuntime();
  const { pending: pendingCount, failed: failedCount, unavailable: queueUnavailable } = useSyncQueueSummary();
  const authority = describeSyncAuthority({
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    phase: runtime.phase,
    pending: pendingCount,
    failed: failedCount,
    pullIssue: getPullFailureMessage(),
    runtimeError: runtime.error,
    queueUnavailable,
    lastSyncedAt: runtime.lastSyncedAt,
  });

  // A fixed warning must not obscure the very screen used to inspect or recover the failure.
  if (pathname === "/diagnostico" || pathname === "/recuperacao") return null;
  if (!authority.hasIssue) return null;

  return (
    <button
      type="button"
      onClick={() => router.push("/diagnostico")}
      className="fixed left-1/2 z-[90] flex min-h-12 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center gap-2 rounded-2xl border border-coral/30 bg-surface/95 px-3 py-2.5 text-left text-coral shadow-xl shadow-black/30 backdrop-blur-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice active:scale-[0.985]"
      style={{ top: "calc(max(env(safe-area-inset-top, 0px), var(--vault-native-statusbar-fallback, 0px)) + 12px)" }}
      role="alert"
      aria-label="Abrir diagnóstico de sincronização"
    >
      <AlertTriangle size={16} className="shrink-0" />
      <span className="min-w-0 flex-1">
        <strong className="block text-xs">Sincronização precisa de atenção</strong>
        <span className="block truncate text-[10px] text-ink-muted">
          {authority.detail}
        </span>
      </span>
      <ChevronRight size={15} className="shrink-0" />
    </button>
  );
}
