"use client";
import { useState } from "react";
import { CalendarClock, ChevronRight, FileHeart, Info, Link2, Paperclip } from "lucide-react";
import type { CareCommandSnapshot } from "@/lib/health-intelligence/care-command";

export function DocumentArchiveOverview({
  command,
  onNavigate,
}: {
  command: CareCommandSnapshot | null | undefined;
  onNavigate: (href: string) => void;
}) {
  const [showInfo, setShowInfo] = useState(false);
  if (!command) return null;
  const archive = command.archive;
  const decision = command.decision;
  const metrics = [
    { label: "Documentos", value: archive.total, detail: `${archive.recent30d} novo(s) em 30d`, Icon: FileHeart },
    { label: "Com arquivo", value: archive.withAttachments, detail: `${archive.withoutAttachments} sem anexo`, Icon: Paperclip },
    { label: "Vinculados", value: archive.linked, detail: `${archive.unlinked} sem relação explícita`, Icon: Link2 },
    {
      label: "Receitas futuras",
      value: archive.futureDated + archive.plannedPrescriptions,
      detail: `${archive.futureDated} documento(s) · ${archive.plannedPrescriptions} plano(s)`,
      Icon: CalendarClock,
    },
  ];

  return (
    <section
      aria-label="Resumo operacional do acervo clínico"
      className="rounded-[20px] border border-surface-border/60 bg-surface p-3"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-surface-border/60 bg-surface-raised text-ink-primary">
          <FileHeart size={17} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-[.14em] text-ink-muted">Acervo</p>
          <h2 className="mt-0.5 text-sm font-bold text-ink-primary">Arquivos, vínculos e planejamento</h2>
        </div>
        {archive.note ? (
          <button
            type="button"
            aria-label="Explicação do panorama do acervo"
            aria-expanded={showInfo}
            onClick={() => setShowInfo((v) => !v)}
            className="grid size-9 shrink-0 place-items-center rounded-xl border border-surface-border/50 bg-surface-raised text-ink-secondary hover:text-ink-primary"
          >
            <Info size={15} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {showInfo && archive.note ? (
        <p className="mt-2 rounded-xl border border-surface-border/50 bg-void/40 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
          {archive.note}
        </p>
      ) : null}

      <div className="mt-3 grid grid-cols-2 gap-2">
        {metrics.map(({ label, value, detail, Icon }) => (
          <div
            key={label}
            className="flex min-h-14 items-center gap-2 rounded-xl border border-surface-border/60 bg-surface-raised/65 p-2"
          >
            <Icon size={14} className="shrink-0 text-ink-secondary" aria-hidden="true" />
            <span className="min-w-0">
              <strong className="block text-xs text-ink-primary">
                {value} · {label}
              </strong>
              <span className="block truncate text-[10px] text-ink-muted">{detail}</span>
            </span>
          </div>
        ))}
      </div>

      {decision?.href ? (
        <button
          type="button"
          onClick={() => onNavigate(decision.href)}
          className="mt-2.5 flex min-h-11 w-full items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/[0.08] px-3 py-2 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[9px] font-bold uppercase tracking-wider text-violet-300">
              BRAIN · CONTEXTO RELACIONADO
            </span>
            <strong className="block truncate text-xs text-ink-primary">{decision.title}</strong>
          </span>
          <ChevronRight size={14} className="shrink-0 text-violet-300" aria-hidden="true" />
        </button>
      ) : null}
    </section>
  );
}
