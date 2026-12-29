"use client";

import { memo } from "react";
import { CalendarDays, CalendarCheck, CheckCircle2, Clock, XCircle, Info } from "lucide-react";
import { todayTemporalGuidance } from "@/lib/today/today-temporal-guidance";

type Props = {
  isHoje: boolean;
  isPassado: boolean;
  isFuturo: boolean;
  pending: number;
  upcoming?: number;
  unconfirmed: number;
  completed: number;
  ignored: number;
  recorded: number;
  projected: number;
  percentage: number;
  canonicalToday?: { ready: boolean; conflict: boolean; adherencePercent: number | null; resolutionPercent: number | null; total: number; taken: number; ignored: number };
  dataReady?: boolean;
};

/** P14 R3 — Resumo visual puro. Nenhuma mutação de doses, estoque ou sync. */
export const TodayRoutinePulse = memo(function TodayRoutinePulse({
  isHoje, isPassado, isFuturo, pending, upcoming = 0, unconfirmed, completed, ignored, recorded, projected, percentage, canonicalToday, dataReady,
}: Props) {
  // Previsão e registro não são a mesma autoridade clínica.
  const due = Math.max(0, pending - upcoming);
  const pendingText = isHoje
    ? `${due} pendente${due === 1 ? "" : "s"}`
    : `${unconfirmed} ${isPassado ? "sem confirmação" : "previstas"}`;
  const safePercentage = Number.isFinite(percentage) ? Math.max(0, Math.min(100, percentage)) : 0;
  const temporalGuidance = todayTemporalGuidance({ isFuturo, isPassado, recorded, unconfirmed });
  if (dataReady === false || (canonicalToday && !canonicalToday.ready)) return <p role="status" className="mt-2 rounded-xl border border-surface-border/60 p-3 text-xs text-ink-muted">Carregando rotina de doses…</p>;
  if (canonicalToday?.conflict) return <p role="status" className="mt-2 rounded-xl border border-amber-300/30 p-3 text-xs text-amber-300">Há registros de doses para conferir. Consulte a Central Premium.</p>;
  return (
    <div className="mt-2 rounded-[20px] border border-surface-border/65 bg-gradient-to-br from-ice/[0.08] via-surface-raised/65 to-surface/50 px-3.5 py-2.5 shadow-sm" data-temporal-authority={isFuturo ? "projected" : isPassado ? "historical" : "today"} aria-live="polite" aria-atomic="true" aria-label={isFuturo ? "Resumo de doses previstas" : "Resumo da rotina registrada"}>
      <div className="flex min-w-0 items-baseline justify-between gap-3">
        <strong className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
          {isHoje && <CalendarCheck size={17} className="shrink-0 text-emerald-300" aria-hidden="true" />}
          {isHoje ? "Rotina programada" : isFuturo ? "Planejamento do dia" : "Rotina registrada"}
        </strong>
        <div className="shrink-0 text-right">
          <strong className={`font-mono text-lg font-bold tabular-nums ${isFuturo ? "text-violet-300" : "text-emerald-300"}`}>{isFuturo ? projected : isPassado && recorded===0 ? "—" : canonicalToday && canonicalToday.adherencePercent===null ? "—" : `${safePercentage}%`}</strong>
          <span className="ml-1 text-xs text-ink-muted" title={canonicalToday?"Home, Hoje e Central Premium usam a mesma projeção do dia.":"O Hoje resume a linha do tempo da data selecionada, com um recorte diferente da Home, que considera apenas medicamentos contínuos."}>{isFuturo ? "previstas" : isPassado && recorded===0 ? "sem registros" : canonicalToday ? "tomadas registradas" : "rotina do dia"}</span>
        </div>
      </div>
      {!isFuturo && recorded > 0 && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-void/60" role="progressbar" aria-label="Progresso de doses registradas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={safePercentage} aria-valuetext={`${completed} ${completed===1?"tomada confirmada":"tomadas confirmadas"}, ${ignored} ${ignored===1?"ignorada":"ignoradas"}, ${unconfirmed} sem confirmação`}>
          <div className="h-full rounded-full bg-emerald-400 transition-[width] motion-reduce:transition-none" style={{ width: `${safePercentage}%` }} />
        </div>
      )}
      {isHoje ? (
        <ul className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
          <li className="grid justify-items-center gap-1 rounded-xl bg-void/45 px-1 py-2 text-emerald-300">
            <CheckCircle2 size={15} aria-hidden="true" />
            <strong className="text-lg tabular-nums">{completed}</strong>
            <span>{canonicalToday ? "Tomadas" : "Concluídas"}</span>
          </li>
          <li className={`grid justify-items-center gap-1 rounded-xl bg-void/45 px-1 py-2 ${due > 0 ? "text-amber-300" : "text-ink-muted"}`} aria-label={pendingText}>
            <Clock size={15} aria-hidden="true" />
            <strong className="text-lg tabular-nums">{due}</strong>
            <span>Pendentes</span>
          </li>
          <li className="grid justify-items-center gap-1 rounded-xl bg-void/45 px-1 py-2 text-sky-300" aria-label={`${upcoming} próxima${upcoming === 1 ? "" : "s"}`}>
            <CalendarDays size={15} aria-hidden="true" />
            <strong className="text-lg tabular-nums">{upcoming}</strong>
            <span>Próximas</span>
          </li>
        </ul>
      ) : (
        <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-semibold">
          {!isFuturo && <span className="inline-flex items-center gap-1 text-emerald-400"><CheckCircle2 size={12} aria-hidden="true" />{completed} {completed === 1 ? "concluída" : "concluídas"}</span>}
          <span className={isFuturo ? "inline-flex items-center gap-1 text-violet-300" : "inline-flex items-center gap-1 text-ink-muted"}><CalendarDays size={12} aria-hidden="true" />{pendingText}</span>
        </div>
      )}
      {!isFuturo && ignored > 0 && <span className="mt-2 inline-flex items-center gap-1 text-xs text-ink-secondary"><XCircle size={12} aria-hidden="true" />{ignored} ignorada{ignored === 1 ? "" : "s"}</span>}
      {canonicalToday?.resolutionPercent != null && <p className="mt-1 text-[11px] text-ink-muted">{canonicalToday.taken + canonicalToday.ignored} de {canonicalToday.total} ocorrências programadas resolvidas ({canonicalToday.resolutionPercent}%).</p>}
      <span className="sr-only">{isFuturo ? "Planejamento futuro não significa dose tomada." : isPassado ? "Sem confirmação histórica não significa dose ignorada." : "Doses ignoradas e pendentes não contam como tomadas."}</span>
      {isHoje && <details className="relative mt-1 w-fit text-[11px] text-ink-muted">
        <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice" aria-label="Entender por que os totais de Hoje e da Home podem diferir"><Info size={14} aria-hidden="true"/>Entender o progresso</summary>
        <p className="max-w-xs rounded-xl border border-surface-border/50 bg-surface-raised px-3 py-2 leading-relaxed text-ink-secondary">{canonicalToday?"Home, Hoje e Central Premium compartilham as ocorrências programadas. Doses SOS e extras não entram na meta; a fila de revisão da Home também inclui datas anteriores.":"Este total é da linha do tempo selecionada. A Home resume apenas a rotina de medicamentos contínuos; os totais podem ser diferentes."}</p>
      </details>}
      {temporalGuidance && <details className="mt-3 border-t border-surface-border/35 pt-2 text-xs text-ink-muted">
        <summary className="flex min-h-9 cursor-pointer items-center font-medium text-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">Entender este resumo</summary>
        <p className="pb-1 leading-relaxed" role="note">{temporalGuidance}</p>
      </details>}
    </div>
  );
});
