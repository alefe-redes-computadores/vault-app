"use client";

import { CheckCircle2, Loader2 } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";

export interface BatchProgressSheetProps {
  open: boolean;
  phase: "checking" | "writing";
  total: number;
  saved: number;
  failed: number;
  ariaLabel?: string;
}

export function BatchProgressSheet({
  open,
  phase,
  total,
  saved,
  failed,
  ariaLabel = "Processamento da revisão",
}: BatchProgressSheetProps) {
  const safeTotal = Math.max(1, total);
  const completed = Math.min(safeTotal, saved + failed);
  const remaining = Math.max(0, total - completed);
  const percent = Math.round((completed / safeTotal) * 100);

  return (
    <BottomSheet isOpen={open} onClose={() => {}} height="auto" compact dismissible={false}>
      <section aria-label={ariaLabel} className="space-y-3 py-1">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-emerald-400/12 text-emerald-300">
            {phase === "writing" && remaining === 0 && failed === 0 ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <Loader2 size={20} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p role="status" className="truncate text-sm font-semibold text-ink-primary">
              {phase === "checking" ? "Conferindo horários e estoque" : "Salvando no aparelho"}
            </p>
            <p className="text-xs text-ink-muted">
              {total} {total === 1 ? "selecionado" : "selecionados"}
            </p>
          </div>
          {phase === "writing" && (
            <div className="shrink-0 text-right tabular-nums">
              <p className="text-sm font-bold text-ink-primary">
                {saved} de {total}
              </p>
              <p className="text-[11px] font-semibold text-emerald-300">{percent}%</p>
            </div>
          )}
        </div>

        {phase === "checking" ? (
          <>
            <div
              role="progressbar"
              aria-label="Conferência em andamento"
              className="h-2 overflow-hidden rounded-full bg-surface-raised"
            >
              <div className="h-full w-2/5 animate-pulse rounded-full bg-emerald-400/75 motion-reduce:animate-none" />
            </div>
            <p className="text-xs text-ink-secondary">Nenhum registro salvo nesta revisão.</p>
          </>
        ) : (
          <>
            <div
              role="progressbar"
              aria-label="Registros processados"
              aria-valuemin={0}
              aria-valuemax={total}
              aria-valuenow={completed}
              className="h-2 overflow-hidden rounded-full bg-surface-raised"
            >
              <div
                className="h-full rounded-full bg-emerald-400 transition-[width] duration-200 motion-reduce:transition-none"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p role="status" className="text-xs text-ink-secondary tabular-nums">
              {saved} {saved === 1 ? "salvo" : "salvos"} · {remaining} em andamento
              {failed > 0 ? ` · ${failed} para revisar` : ""}
            </p>
          </>
        )}
      </section>
    </BottomSheet>
  );
}
