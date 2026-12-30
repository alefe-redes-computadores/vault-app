"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, ChevronDown, CloudOff, Loader2 } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";

export interface BatchProgressItem {
  key: string;
  label: string;
  status: "checking" | "writing" | "saved" | "failed";
  detail?: string;
}

export type BatchProgressPhase = "review" | "checking" | "writing" | "done" | "pending-sync" | "error";

export interface BatchProgressSheetProps {
  open: boolean;
  phase: BatchProgressPhase;
  total: number;
  saved: number;
  failed: number;
  items?: BatchProgressItem[];
  checkMs?: number;
  writeMs?: number;
  ariaLabel?: string;
  detailMessage?: string;
  onConfirm?: () => void;
  onReviewSelection?: () => void;
  onFinish?: () => void;
}

function recordCountLabel(count: number): string {
  return `${count} ${count === 1 ? "registro" : "registros"}`;
}

function confirmedCountLabel(count: number): string {
  return `${count} ${count === 1 ? "registro confirmado" : "registros confirmados"}`;
}

/** GOLD HF01 — Design 01: single compact bottom-sheet surface with progressive
 * disclosure, light typography (400/500/600), one progress indicator, and zero
 * internal sync jargon on the main screen. Technical metrics stay on data-*
 * attributes for diagnostics and automated tests. */
export function BatchProgressContent({
  phase,
  total,
  saved,
  failed,
  items,
  checkMs,
  writeMs,
  ariaLabel = "Processamento da revisão",
  detailMessage,
  onConfirm,
  onReviewSelection,
  onFinish,
}: Omit<BatchProgressSheetProps, "open">) {
  const [selectionExpanded, setSelectionExpanded] = useState(false);
  const safeTotal = Math.max(1, total);
  const completed = Math.min(safeTotal, saved + failed);
  const percent = Math.round((completed / safeTotal) * 100);
  const isLocalComplete = phase === "writing" && completed >= total && failed === 0;
  const effectivePhase: BatchProgressPhase = isLocalComplete ? "pending-sync" : phase;
  const hasItems = Boolean(items && items.length > 0);
  const hasFailures = effectivePhase === "error" || (effectivePhase === "writing" && failed > 0 && completed >= total);

  if (effectivePhase === "review") {
    return (
      <section
        aria-label={ariaLabel}
        data-phase="review"
        data-total={total}
        data-saved={saved}
        data-failed={failed}
        className="space-y-4 rounded-2xl bg-surface-raised px-5 py-5 text-ink-primary"
      >
        <div className="space-y-1.5">
          <h3 className="font-display text-lg font-medium tracking-tight text-ink-primary">
            Confirmar registros
          </h3>
          <p className="text-sm font-normal text-ink-secondary">
            Você selecionou {recordCountLabel(total)}.
          </p>
        </div>

        {hasItems && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setSelectionExpanded((open) => !open)}
              aria-expanded={selectionExpanded}
              className="flex min-h-11 w-full items-center justify-between text-left text-xs font-medium text-accent transition-opacity hover:opacity-85"
            >
              <span>Conferir seleção</span>
              <ChevronDown
                size={16}
                aria-hidden="true"
                className={`transition-transform duration-200 motion-reduce:transition-none ${selectionExpanded ? "rotate-180" : ""}`}
              />
            </button>
            {selectionExpanded && (
              <ul className="max-h-36 space-y-1.5 overflow-y-auto overscroll-contain border-t border-surface-border/60 pt-2">
                {items!.map((item) => (
                  <li
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-xl bg-void/25 px-3 py-2 text-xs text-ink-secondary"
                  >
                    <span className="min-w-0 flex-1 truncate font-medium text-ink-primary">
                      {item.label}
                    </span>
                    {item.detail && (
                      <span className="shrink-0 text-[11px] text-ink-muted">
                        {item.detail}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="space-y-2 pt-1">
          {onConfirm && (
            <button
              type="button"
              onClick={onConfirm}
              className="flex min-h-12 w-full items-center justify-center rounded-full bg-ink-primary px-5 text-sm font-medium text-void transition-opacity hover:opacity-90"
            >
              Confirmar {recordCountLabel(total)}
            </button>
          )}
          {onReviewSelection && (
            <button
              type="button"
              onClick={onReviewSelection}
              className="flex min-h-11 w-full items-center justify-center rounded-full text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
            >
              Revisar seleção
            </button>
          )}
        </div>
      </section>
    );
  }

  if (effectivePhase === "done" || effectivePhase === "pending-sync") {
    const confirmedCount = saved > 0 ? saved : total;
    const isPendingSync = effectivePhase === "pending-sync";
    return (
      <section
        aria-label={ariaLabel}
        data-phase={effectivePhase}
        data-total={total}
        data-saved={saved}
        data-failed={failed}
        data-check-ms={checkMs !== undefined ? Math.round(checkMs) : undefined}
        data-write-ms={writeMs !== undefined ? Math.round(writeMs) : undefined}
        className="space-y-4 rounded-2xl bg-surface-raised px-5 py-5 text-ink-primary"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-emerald-400/15 text-emerald-400">
            <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <h3 role="status" className="font-display text-lg font-medium tracking-tight text-ink-primary">
              {confirmedCountLabel(confirmedCount)}
            </h3>
            <p className="text-sm font-normal text-ink-secondary">
              {isPendingSync ? "Salvos neste dispositivo." : "Tudo certo com seus registros."}
            </p>
          </div>
        </div>

        {isPendingSync && (
          <p className="flex items-center gap-2 text-xs font-normal text-ink-muted">
            <CloudOff size={14} aria-hidden="true" className="shrink-0" />
            <span>Sincronização pendente</span>
          </p>
        )}

        {onFinish && (
          <button
            type="button"
            onClick={onFinish}
            className="flex min-h-12 w-full items-center justify-center rounded-full bg-ink-primary px-5 text-sm font-medium text-void transition-opacity hover:opacity-90"
          >
            Concluir
          </button>
        )}
      </section>
    );
  }

  if (hasFailures) {
    return (
      <section
        aria-label={ariaLabel}
        data-phase="error"
        data-total={total}
        data-saved={saved}
        data-failed={failed}
        data-check-ms={checkMs !== undefined ? Math.round(checkMs) : undefined}
        data-write-ms={writeMs !== undefined ? Math.round(writeMs) : undefined}
        className="space-y-4 rounded-2xl bg-surface-raised px-5 py-5 text-ink-primary"
      >
        <div className="flex items-start gap-3">
          <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-warm/15 text-warm">
            <AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <h3 role="alert" className="font-display text-lg font-medium tracking-tight text-ink-primary">
              Não foi possível concluir
            </h3>
            <p className="text-sm font-normal text-ink-secondary">
              {detailMessage || "Confira os registros antes de tentar novamente."}
            </p>
          </div>
        </div>

        {(onReviewSelection || onFinish) && (
          <button
            type="button"
            onClick={onReviewSelection || onFinish}
            className="flex min-h-12 w-full items-center justify-center rounded-full bg-ink-primary px-5 text-sm font-medium text-void transition-opacity hover:opacity-90"
          >
            Revisar registros
          </button>
        )}
      </section>
    );
  }

  // Checking / Writing: single compact progress indicator, zero technical jargon.
  return (
    <section
      aria-label={ariaLabel}
      data-phase={phase}
      data-total={total}
      data-saved={saved}
      data-failed={failed}
      data-check-ms={checkMs !== undefined ? Math.round(checkMs) : undefined}
      data-write-ms={writeMs !== undefined ? Math.round(writeMs) : undefined}
      className="space-y-4 rounded-2xl bg-surface-raised px-5 py-5 text-ink-primary"
    >
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ice/12 text-ice">
          <Loader2
            size={20}
            strokeWidth={1.8}
            className="animate-spin motion-reduce:animate-none"
            aria-hidden="true"
          />
        </span>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p role="status" className="font-display text-base font-medium tracking-tight text-ink-primary">
            Registrando doses
          </p>
          <p className="text-xs font-normal text-ink-secondary">
            Aguarde um instante.
          </p>
        </div>
      </div>

      <div
        role="progressbar"
        aria-label="Progresso do registro"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={phase === "checking" ? undefined : completed}
        className="h-1.5 w-full overflow-hidden rounded-full bg-void/40"
      >
        <div
          className={`h-full rounded-full bg-ice transition-[width] duration-200 motion-reduce:transition-none ${
            phase === "checking" ? "w-2/5 animate-pulse" : ""
          }`}
          style={phase === "checking" ? undefined : { width: `${percent}%` }}
        />
      </div>
    </section>
  );
}

export function BatchProgressSheet({
  open,
  ...props
}: BatchProgressSheetProps) {
  return (
    <BottomSheet
      isOpen={open}
      onClose={() => {}}
      height="auto"
      compact
      dismissible={false}
      backdrop="soft"
    >
      <BatchProgressContent {...props} />
    </BottomSheet>
  );
}
