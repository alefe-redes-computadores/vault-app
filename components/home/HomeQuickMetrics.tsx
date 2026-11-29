"use client";

import { memo } from "react";
import { CalendarDays, CheckCircle2, Clock3, Pill } from "lucide-react";

type HomeQuickMetricsProps = {
  appointments: number;
  /** Home-owned responsive breakpoint, preserved from the pre-extraction layout (V196). */
  className: string;
  pendingDoses: number;
  medications: number;
  /** M110: valor real de doses programadas concluídas; opcional para consumidores legados. */
  completedDoses?: number;
  extrasTaken: number;
  onNavigate: (href: string) => void;
  onOpenPending: () => void;
  doseReady?: boolean;
  reviewReady?: boolean;
};

/**
 * P10 — Atalhos operacionais da Home: números vêm das autoridades existentes.
 * Não cria dose, não confunde SOS com adesão e não movimenta estoque.
 * Componente isolado para evitar manter quatro cartões dentro da Home pesada.
 */
export const HomeQuickMetrics = memo(function HomeQuickMetrics({
  appointments, className, pendingDoses, medications, completedDoses, extrasTaken, onNavigate, onOpenPending, doseReady=true, reviewReady=true,
}: HomeQuickMetricsProps) {
  const metrics = [
    { key: "agenda", label: "Agenda", value: appointments, Icon: CalendarDays, accent: "text-ice", action: () => onNavigate("/hoje") },
    { key: "pendentes", label: "Revisar doses", value: pendingDoses, Icon: Clock3, accent: pendingDoses > 0 ? "text-coral" : "text-emerald-300", action: onOpenPending },
    { key: "medicamentos", label: completedDoses === undefined ? "Remédios" : "Concluídas", value: completedDoses ?? medications, Icon: completedDoses === undefined ? Pill : CheckCircle2, accent: "text-emerald-300", action: () => onNavigate(completedDoses === undefined ? "/saude/medicamentos" : "/hoje?focus=doses&status=tomados") },
    { key: "extra", label: "SOS / extra", value: extrasTaken, Icon: CheckCircle2, accent: "text-sky-300", action: () => onNavigate("/hoje?focus=doses") },
  ];
  // SOS/extra zerado nao ocupa espaco morto; os tres indicadores base permanecem disponiveis.
  const visible = metrics.filter(metric => metric.key !== "extra" || metric.value > 0);
  return <nav aria-label="Atalhos de saúde da Home" className={`grid grid-cols-4 border-t border-surface-border/40 ${className}`} style={{gridTemplateColumns:`repeat(${visible.length}, minmax(0, 1fr))`}}>
    {visible.map(({key,label,value,Icon,accent,action}, index) => {
      const available=key==="agenda"|| (key==="pendentes"?reviewReady:doseReady);
      return (
      <button key={key} type="button" onClick={action}
        aria-label={`${label}: ${available?value:"aguardando conferência"}. ${key === "pendentes" ? "Abrir revisão de doses" : "Abrir seção"}`}
        className={`group flex min-h-[58px] min-[380px]:min-h-[76px] min-w-0 flex-col items-center justify-center gap-1 px-1 py-2 text-center ${value===0 ? "opacity-70 hover:opacity-100" : ""} transition-[background-color,opacity,transform] hover:bg-surface-raised/40 active:scale-[0.98] active:bg-surface-raised/60 motion-reduce:transform-none motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${index < visible.length-1 ? "border-r border-surface-border/40" : ""}`}>
        <span className="flex min-w-0 items-center justify-center gap-1 text-[10px] leading-tight text-ink-muted"><Icon size={15} aria-hidden="true" className={accent}/><span className="min-w-0 break-words leading-tight" title={label}>{label}</span></span>
        <strong className={`font-mono text-xl font-bold tabular-nums tracking-tight ${key === "pendentes" && value > 0 ? "text-coral" : "text-ink-primary"}`}>{available?value:"—"}</strong>
      </button>
    );})}
  </nav>;
});
