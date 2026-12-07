"use client";

import { memo, type ReactNode } from "react";
import type {PremiumDaySummary} from "@/lib/today/experience-day-summary";
import { homeRoutineSummaryNote } from "@/lib/home/routine-summary-note";

type Props = {
  eyebrow: string; title: string; description: string; color: string;
  completed: number; scheduled: number; progress: number;
  onOpen: () => void; onOpenToday?: () => void; ctaLabel?: string;
  indicators?: ReactNode; contextLabel?: string;
  canonicalSummary?:PremiumDaySummary; unavailable?:boolean;
};

/** UI360 R4: linha compacta e indicadores abertos no mesmo container do evento.
 * Rotina, SOS e agenda mantêm as autoridades anteriores; é apenas apresentação.
 */
export const HomeDailyHero = memo(function HomeDailyHero({
  completed, scheduled, progress, onOpen, ctaLabel, indicators, title, description, canonicalSummary, unavailable=false,
}: Props) {
  const safeProgress = scheduled > 0 && Number.isFinite(progress) ? Math.max(0, Math.min(100, progress)) : 0;
  const safeCompleted = scheduled > 0 && Number.isFinite(scheduled) && Number.isFinite(completed)
    ? Math.max(0, Math.min(Math.floor(scheduled), Math.floor(completed))) : 0;
  return <div className="space-y-2 px-3.5 pb-3" data-vault-ui360-r4-routine aria-label="Resumo unificado da rotina">
    <button type="button" onClick={onOpen}
      className="block min-h-[68px] w-full rounded-xl py-2 text-left transition-colors active:bg-surface-raised/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
      aria-label={`Rotina programada de hoje: ${unavailable ? "Resumo indisponível para conferência" : scheduled > 0 ? `${safeCompleted} de ${scheduled} doses confirmadas` : "sem horários programados"}. ${ctaLabel || "Revisar doses"}`}>
      <span className="flex min-w-0 items-center justify-between gap-2">
        <span className="min-w-0 text-sm font-semibold leading-snug text-ink-primary">Rotina programada de hoje {!canonicalSummary && <span className="font-normal text-ink-muted">· contínuos</span>}</span>
        <strong className="shrink-0 font-display text-lg font-bold tabular-nums text-emerald-300">{unavailable ? "—" : scheduled > 0 ? `${safeCompleted}/${scheduled}` : "Sem horários"}</strong>
      </span>
      {!unavailable && <span className="mt-2 block h-2 overflow-hidden rounded-full bg-surface-raised ring-1 ring-inset ring-surface-border/30"
        role="progressbar" aria-label="Progresso da rotina programada" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={safeProgress} aria-valuetext={scheduled > 0 ? `${safeCompleted} dose${safeCompleted===1?"":"s"} confirmada${safeCompleted===1?"":"s"} de ${scheduled} prevista${scheduled===1?"":"s"}` : "Sem horários programados"}>
        <span className="block h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-[width] motion-reduce:transition-none" style={{width:`${safeProgress}%`}}/>
      </span>}
      {unavailable ? <span className="mt-1 block text-[11px] text-ink-muted">{canonicalSummary?.conflict?"Registros para conferir":"Confirmando a rotina…"}</span> : canonicalSummary?.resolutionPercent!=null && <span className="mt-1 block text-[11px] text-ink-muted">{canonicalSummary.taken} {canonicalSummary.taken===1?"tomada":"tomadas"} · {canonicalSummary.ignored} {canonicalSummary.ignored===1?"ignorada":"ignoradas"} · {canonicalSummary.resolutionPercent}% resolvidas</span>}
      <span className="sr-only" role="note">{!unavailable && <>{title}. {description}. {homeRoutineSummaryNote(scheduled, safeCompleted)} {canonicalSummary ? "Projeção da Central Premium. SOS fora da meta." : "Home: horários de contínuos. Hoje e Medicamentos podem ter denominadores diferentes. SOS fora da meta."}</>}
      </span>
    </button>
    {indicators}
    {ctaLabel && <button type="button" onClick={onOpen} className="min-h-11 w-full rounded-xl border border-ice/20 bg-ice/[.045] px-3 text-left text-xs font-semibold text-ice active:bg-surface-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">{ctaLabel}</button>}
  </div>;
});
