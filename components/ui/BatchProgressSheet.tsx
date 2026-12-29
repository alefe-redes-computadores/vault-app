"use client";

import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";

export interface BatchProgressItem {
  key: string;
  label: string;
  status: "checking" | "writing" | "saved" | "failed";
  detail?: string;
}

export interface BatchProgressSheetProps {
  open: boolean;
  phase: "checking" | "writing";
  total: number;
  saved: number;
  failed: number;
  items?: BatchProgressItem[];
  checkMs?: number;
  writeMs?: number;
  ariaLabel?: string;
}

/** Single authoritative progress surface shared by inline modal flows
 * (PendingDosesModal) and standalone bottom-sheet flows (/hoje, /revisao-retroativa). */
export function BatchProgressContent({
  phase,
  total,
  saved,
  failed,
  items,
  checkMs,
  writeMs,
  ariaLabel = "Processamento da revisão",
}: Omit<BatchProgressSheetProps, "open">) {
  const safeTotal = Math.max(1, total);
  const completed = Math.min(safeTotal, saved + failed);
  const remaining = Math.max(0, total - completed);
  const percent = Math.round((completed / safeTotal) * 100);
  const allSavedLocal = phase === "writing" && remaining === 0 && failed === 0;

  return (
    <section
      aria-label={ariaLabel}
      data-phase={phase}
      data-total={total}
      data-saved={saved}
      data-failed={failed}
      data-check-ms={checkMs !== undefined ? Math.round(checkMs) : undefined}
      data-write-ms={writeMs !== undefined ? Math.round(writeMs) : undefined}
      className="space-y-2 rounded-2xl border border-emerald-400/20 bg-surface-raised p-3"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-emerald-400/12 text-emerald-300">
          {allSavedLocal ? (
            <CheckCircle2 size={18} aria-hidden="true" />
          ) : (
            <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p role="status" className="truncate text-sm font-semibold text-ink-primary">
            {phase === "checking"
              ? "Validando horários e estoque"
              : allSavedLocal
              ? "Salvo neste aparelho"
              : "Salvando no aparelho"}
          </p>
          <p className="text-xs text-ink-muted">
            {total} {total === 1 ? "selecionado" : "selecionados"}
            {phase === "writing" ? " · sincronização em segundo plano" : ""}
          </p>
        </div>
        {phase === "writing" && (
          <div className="shrink-0 text-right tabular-nums">
            <p className="text-sm font-bold text-ink-primary">
              {saved}/{total}
            </p>
          </div>
        )}
      </div>

      {phase === "checking" ? (
        <>
          <div className="flex items-baseline justify-between text-xs tabular-nums">
            <span className="font-semibold text-ink-primary">Conferindo seleção</span>
            <span className="text-ink-muted">{total} {total === 1 ? "item" : "itens"}</span>
          </div>
          <div
            role="progressbar"
            aria-label="Conferência em andamento"
            className="h-2 overflow-hidden rounded-full bg-void/40"
          >
            <div className="h-full w-2/5 animate-pulse rounded-full bg-emerald-400/75 motion-reduce:animate-none" />
          </div>
          <p className="text-xs text-ink-secondary">
            Conferindo unidade, horário e saldo antes de gravar neste aparelho.
          </p>
        </>
      ) : (
        <>
          <div className="flex items-baseline justify-between tabular-nums">
            <span className="text-base font-bold leading-none text-ink-primary">
              {saved} de {total}
            </span>
            <span className="text-xs font-medium text-emerald-300">{percent}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Registros processados"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={completed}
            className="h-2 overflow-hidden rounded-full bg-void/40"
          >
            <div
              className="h-full rounded-full bg-emerald-400 transition-[width] duration-200 motion-reduce:transition-none"
              style={{ width: `${percent}%` }}
            />
          </div>
          <p role="status" className="text-xs text-ink-secondary tabular-nums">
            {allSavedLocal
              ? "Registros salvos neste aparelho · aguardando confirmação na nuvem"
              : `${saved} ${saved === 1 ? "salvo localmente" : "salvos localmente"} · ${remaining} em andamento${failed > 0 ? ` · ${failed} para revisar` : ""}`}
          </p>
        </>
      )}

      <ul aria-label="Etapas do registro" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-surface-border/60 pt-2 text-[11px]">
        <li className="flex items-center gap-1.5">
          {phase === "checking" ? (
            <Loader2 size={13} className="shrink-0 animate-spin text-emerald-300 motion-reduce:animate-none" aria-hidden="true" />
          ) : (
            <CheckCircle2 size={13} className="shrink-0 text-emerald-300" aria-hidden="true" />
          )}
          <span className={phase === "checking" ? "font-medium text-ink-primary" : "text-ink-secondary"}>
            Seleção conferida
          </span>
        </li>
        <li className="flex items-center gap-1.5">
          {phase === "checking" ? (
            <span className="inline-block size-3 shrink-0 rounded-full bg-ink-muted/35" aria-hidden="true" />
          ) : allSavedLocal ? (
            <CheckCircle2 size={13} className="shrink-0 text-emerald-300" aria-hidden="true" />
          ) : (
            <Loader2 size={13} className="shrink-0 animate-spin text-emerald-300 motion-reduce:animate-none" aria-hidden="true" />
          )}
          <span className={phase === "writing" ? "font-medium text-ink-primary" : "text-ink-muted"}>
            Registrando doses
          </span>
        </li>
        <li className="flex items-center gap-1.5">
          <span className="inline-block size-3 shrink-0 rounded-full bg-ink-muted/35" aria-hidden="true" />
          <span className="text-ink-muted">Confirmação na nuvem</span>
        </li>
      </ul>

      <div className="rounded-xl bg-emerald-400/10 px-2.5 py-1.5 text-[11px] leading-snug text-ink-secondary">
        Os registros já salvos serão preservados caso a conexão seja interrompida.
      </div>

      {items && items.length > 0 && (
        <ul className="max-h-28 space-y-1 overflow-y-auto overscroll-contain border-t border-surface-border/60 pt-2">
          {items.map((item) => (
            <li
              key={item.key}
              className="flex items-center gap-2 rounded-xl bg-void/30 px-2.5 py-1.5 text-xs"
            >
              {item.status === "saved" ? (
                <CheckCircle2 size={14} className="shrink-0 text-emerald-300" aria-hidden="true" />
              ) : item.status === "failed" ? (
                <AlertCircle size={14} className="shrink-0 text-coral" aria-hidden="true" />
              ) : (
                <Loader2
                  size={14}
                  className={`shrink-0 animate-spin motion-reduce:animate-none ${
                    item.status === "writing" ? "text-emerald-300" : "text-ink-muted"
                  }`}
                  aria-hidden="true"
                />
              )}
              <span className="min-w-0 flex-1 truncate font-medium text-ink-primary">
                {item.label}
              </span>
              <span className="shrink-0 text-[11px] text-ink-muted">
                {item.status === "saved"
                  ? "Salvo"
                  : item.status === "failed"
                  ? "Revisar"
                  : item.status === "writing"
                  ? "Salvando…"
                  : "Validando…"}
              </span>
            </li>
          ))}
        </ul>
      )}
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
