"use client";

import { useEffect, useRef, useState } from "react";
import { isHistoricalMedicationFilter360 } from "@/lib/health-intelligence/medication-list-presentation";
import { Check, ChevronDown, SlidersHorizontal, Pill, Zap, AlertTriangle, CalendarDays, ShieldCheck, CircleOff, LayoutGrid } from "lucide-react";

export type MedicationFilterValue =
  | "todos"
  | "atencao"
  | "continuos"
  | "temporarios"
  | "sos"
  | "controlados"
  | "encerrados"
  | "periodos_finalizados"
  | "historico";

const PRIMARY: ReadonlyArray<readonly [MedicationFilterValue, string]> = [
  ["todos", "Ativos"],
  ["atencao", "Atenção"],
  ["sos", "SOS"],
];
const ADDITIONAL: ReadonlyArray<readonly [MedicationFilterValue, string]> = [
  ["continuos", "Contínuos"],
  ["temporarios", "Por período"],
  ["controlados", "Controlados"],
  ["encerrados", "Desfechos e descontinuados"],
  ["periodos_finalizados", "Prazo decorrido"],
];

/**
 * P15 R9 — Acessibilidade sem scroll horizontal ou dropdown cobrindo cards.
 * A seleção pertence à página; o disclosure só controla apresentação local.
 * Sem consultas remotas, sem armazenamento e sem nova autoridade de filtros.
 */
export function MedicationFilterBar({ value, onChange }: {
  value: MedicationFilterValue;
  onChange: (next: MedicationFilterValue) => void;
}) {
  const historical=isHistoricalMedicationFilter360(value);
  const FLAT_OPTIONS = historical ? ADDITIONAL.filter(([key])=>isHistoricalMedicationFilter360(key)) : [...PRIMARY.filter(([key])=>key!=="todos"), ...ADDITIONAL.filter(([key])=>!isHistoricalMedicationFilter360(key))];
  const FLAT_ICONS = {historico:CircleOff,todos:LayoutGrid,atencao:AlertTriangle,sos:Zap,continuos:Pill,temporarios:CalendarDays,controlados:ShieldCheck,encerrados:CircleOff,periodos_finalizados:CalendarDays};
  const [expanded, setExpanded] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const extra = ADDITIONAL.find(([key]) => key === value);
  useEffect(() => {
    if (!expanded) return;
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setExpanded(false);
        triggerRef.current?.focus();
      }
    };
    const dismissOutside = (event: PointerEvent) => {
      if (!event.target || triggerRef.current?.contains(event.target as Node) ||
          panelRef.current?.contains(event.target as Node)) return;
      setExpanded(false);
    };
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", dismissOutside);
    return () => {
      document.removeEventListener("keydown", dismiss);
      document.removeEventListener("pointerdown", dismissOutside);
    };
  }, [expanded]);
  const choose = (next: MedicationFilterValue) => {
    onChange(next);
    setExpanded(false);
    if (expanded) triggerRef.current?.focus();
  };
  const controlClass = (selected: boolean, highlighted: boolean) =>
    `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 motion-reduce:transform-none ${
      selected ? highlighted
        ? "border-amber-300/35 bg-amber-300/[.10] text-amber-200"
        : "border-emerald-300/30 bg-emerald-300/[.10] text-emerald-200"
        : "border-surface-border/50 bg-surface-raised/35 text-ink-muted"
    }`;
  return (
    <section className="px-1 py-1" aria-label="Filtros de medicamentos">
      <div role="group" aria-label="Coleção de medicamentos" className="mb-2 grid grid-cols-2 gap-1.5">
        <button type="button" aria-pressed={!historical} onClick={()=>choose("todos")} className={controlClass(!historical,false)}>Ativos</button>
        <button type="button" aria-pressed={historical} onClick={()=>choose("historico")} className={controlClass(historical,false)}>Histórico</button>
      </div>
      <div data-vault-r3-flat-filters className="grid grid-cols-2 gap-1.5 min-[390px]:grid-cols-3" aria-label={historical?"Filtros do histórico":"Filtros dos ativos"}>
        {FLAT_OPTIONS.map(([key,label])=>{const Icon=FLAT_ICONS[key];return <button key={key} type="button" aria-pressed={value===key} onClick={()=>choose(key)}
          className={`${controlClass(value===key,key==="atencao")} min-w-0 justify-start gap-1.5 px-2 text-left`}><Icon size={14} className="shrink-0" aria-hidden="true"/><span className="min-w-0 break-words">{label}</span></button>;})}
      </div>
      <div className="hidden" aria-hidden="true">
      <div className="flex min-w-0 items-center gap-1.5">
        {PRIMARY.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={value === key}
            onClick={() => choose(key)}
            className={`${controlClass(value === key, key === "atencao")} min-w-0 flex-1 px-1.5`}>
            {label}
          </button>
        ))}
        <button ref={triggerRef} type="button" aria-expanded={expanded} aria-controls="medication-more-filters"
          onClick={() => setExpanded(previous => !previous)}
          className={`${controlClass(Boolean(extra), false)} max-w-[44%] shrink-0 px-2.5`}
          aria-label={extra ? `Mais filtros. Atual: ${extra[1]}` : "Abrir mais filtros de medicamentos"}
          title={extra ? `Filtro atual: ${extra[1]}` : "Mostrar mais filtros"}>
          <SlidersHorizontal size={14} aria-hidden="true"/>
          <span className="max-w-[7rem] truncate">{extra ? extra[1] : "Filtros"}</span>
          <ChevronDown size={13} aria-hidden="true" className={expanded ? "rotate-180" : ""}/>
        </button>
      </div>
      {expanded && (
        <div id="medication-more-filters" ref={panelRef}
          className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-surface-border/35 bg-void/40 p-1.5"
          aria-label="Categorias adicionais">
          {ADDITIONAL.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={value === key}
              onClick={() => choose(key)}
              className={`${controlClass(value === key, false)} min-w-0 justify-between gap-1 px-2 text-left text-[11px] leading-tight min-h-11 h-full`}>
              <span className="min-w-0 break-words">{label}</span>{value === key && <Check size={14} className="shrink-0" aria-hidden="true"/>}
            </button>
          ))}
        </div>
      )}
      {extra && !expanded && <p className="sr-only" role="status">Filtro selecionado: {extra[1]}</p>}
      </div>
    </section>
  );
}
