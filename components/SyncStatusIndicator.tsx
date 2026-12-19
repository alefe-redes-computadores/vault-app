// components/SyncStatusIndicator.tsx
"use client";
// VAULT_SYNC_INDICATOR_V56

import {
  useEffect,
  useState,
} from "react";
import { useRouter } from "next/navigation";

import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  RefreshCw,
} from "lucide-react";

import { useSyncQueueSummary } from "@/hooks/useSyncQueueSummary";

import {
  useVaultSyncRuntime,
} from "@/lib/sync/runtime-status";
import { getPullFailureMessage } from "@/lib/sync/diagnostics";
import { describeSyncAuthority } from "@/lib/sync/presentation-m103";

function useOnlineStatus() {
  const [
    online,
    setOnline,
  ] =
    useState(
      typeof navigator !==
        "undefined"
        ? navigator.onLine
        : true
    );

  useEffect(
    () => {
      const handleOnline =
        () =>
          setOnline(
            true
          );

      const handleOffline =
        () =>
          setOnline(
            false
          );

      window.addEventListener(
        "online",
        handleOnline
      );

      window.addEventListener(
        "offline",
        handleOffline
      );

      return () => {
        window.removeEventListener(
          "online",
          handleOnline
        );

        window.removeEventListener(
          "offline",
          handleOffline
        );
      };
    },
    []
  );

  return online;
}

interface SyncStatusIndicatorProps {
  onOpenDiagnostics?:
    () => void;
}

export function SyncStatusIndicator({
  onOpenDiagnostics,
}: SyncStatusIndicatorProps) {
  const router = useRouter();
  const online =
    useOnlineStatus();

  const syncRuntime =
    useVaultSyncRuntime();

  const { pending: pendingCount, failed: failedCount, unavailable: queueUnavailable } = useSyncQueueSummary();

  const handleClick =
    () => {
      if (
        failedCount ===
          0 &&
        pendingCount ===
          0
      ) {
        return;
      }

      if (
        onOpenDiagnostics
      ) {
        onOpenDiagnostics();

        return;
      }

      router.push("/diagnostico");
    };

  // M53: do not hide a terminal sync/IndexedDB failure behind a generic Offline label.
  if (!online && (failedCount > 0 || queueUnavailable || syncRuntime.phase === "error")) {
    return <button type="button"
      onClick={() => onOpenDiagnostics ? onOpenDiagnostics() : router.push("/diagnostico")}
      className="flex min-h-10 items-center gap-1.5 rounded-full px-2 text-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
      title="Offline e com falha de sincronização; abrir diagnóstico">
      <AlertTriangle size={14} />
      <span className="text-[11px] font-medium">Offline · revisar</span>
    </button>;
  }
  if (
    !online
  ) {
    return (
      <div className="flex items-center gap-1.5 text-amber-400">
        <CloudOff
          size={
            14
          }
        />

        <span className="text-[11px] font-medium">
          Offline
        </span>
      </div>
    );
  }

  if (
    syncRuntime.phase === "pulling" ||
    syncRuntime.phase === "pushing"
  ) {
    return (
      <div className="flex items-center gap-1.5 text-ice" role="status" aria-live="polite">
        <RefreshCw size={14} className="animate-spin" />
        <span className="text-[11px] font-medium">Sincronizando…</span>
      </div>
    );
  }

  // VAULT_SYNC_BACKGROUND_V64
  // Pull longo não é falha. Mantemos transparência sem spinner infinito.
  if (syncRuntime.phase === "background") {
    return (
      <div
        className="flex items-center gap-1.5 text-ink-muted"
        role="status"
        title="Atualização completa continua em segundo plano"
      >
        <RefreshCw size={14} />
        <span className="text-[11px] font-medium">Atualizando</span>
      </div>
    );
  }

  if (queueUnavailable) {
    return (
      <button type="button" onClick={() => router.push("/diagnostico")}
        className="flex min-h-10 items-center gap-1.5 rounded-full px-2 text-coral focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
        title="Não foi possível consultar a fila local de sincronização">
        <AlertTriangle size={14} />
        <span className="text-[11px] font-medium">Revisar fila</span>
      </button>
    );
  }

  if (
    failedCount >
    0
  ) {
    return (
      <button
        type="button"
        onClick={
          handleClick
        }
        className="flex cursor-pointer items-center gap-1.5 rounded-full bg-coral/10 px-2 py-0.5 text-coral transition-opacity hover:opacity-80"
        title="Clique para ver os erros de sincronização"
      >
        <AlertTriangle
          size={
            14
          }
        />

        <span className="text-[11px] font-medium">
          Erro ({failedCount})
        </span>
      </button>
    );
  }

  if (syncRuntime.phase === "error") {
    return (
      <button
        type="button"
        onClick={() => router.push("/diagnostico")}
        className="flex items-center gap-1.5 text-coral transition-opacity hover:opacity-80"
        role="status"
        title="Sincronização precisa de revisão; abrir diagnóstico"
      >
        <AlertTriangle size={14} />
        <span className="text-[11px] font-medium">Conferir sincronização</span>
      </button>
    );
  }

  if (
    pendingCount >
    0
  ) {
    return (
      <button
        type="button"
        onClick={
          handleClick
        }
        className="flex cursor-pointer items-center gap-1.5 text-ice transition-opacity hover:opacity-80"
        title="Itens aguardando sincronização"
      >
        <RefreshCw
          size={
            14
          }
        />

        <span className="text-[11px] font-medium">
          {pendingCount}{" "}
          {pendingCount ===
          1
            ? "na fila"
            : "na fila"}
        </span>
      </button>
    );
  }


  // VAULT_SYNC_IDLE_TRUTH_V63
  // "idle" significa que nenhuma operação está rodando. Nunca mostrar
  // spinner nesse estado, mesmo antes da primeira sincronização da sessão.
  const authority = describeSyncAuthority({
    online: isOnline,
    phase: syncRuntime.phase,
    pending: pendingCount,
    failed: failedCount,
    pullIssue: getPullFailureMessage(),
    runtimeError: syncRuntime.error,
    lastSyncedAt: syncRuntime.lastSyncedAt,
  });

  if (authority.state === "error") {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="flex cursor-pointer items-center gap-1.5 text-coral transition-opacity hover:opacity-80"
        title={authority.detail}
      >
        <AlertTriangle size={14} />
        <span className="text-[11px] font-medium">{authority.shortLabel}</span>
      </button>
    );
  }

  if (authority.state === "unknown") {
    return (
      <div className="flex items-center gap-1.5 text-ink-muted" role="status" title={authority.detail}>
        <RefreshCw size={14} />
        <span className="text-[11px] font-medium">{authority.shortLabel}</span>
      </div>
    );
  }
  const lastSyncLabel = syncRuntime.lastSyncedAt
    ? new Date(syncRuntime.lastSyncedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <div className="flex items-center gap-1.5 text-emerald-400" title={lastSyncLabel ? `Última sincronização concluída às ${lastSyncLabel}` : "Sincronização concluída"}>
      <CheckCircle2 size={14} />
      <span className="text-[11px] font-medium">{authority.shortLabel}</span>
    </div>
  );
}
