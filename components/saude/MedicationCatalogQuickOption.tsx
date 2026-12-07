"use client";

import { memo } from "react";
import { Check, FileSearch, Pill, Droplets, Factory } from "lucide-react";
import type { MedicationCatalogQuickSearchResult } from "@/lib/medication-catalog/supabase-provider";

type Props = {
  result: MedicationCatalogQuickSearchResult;
  selected: boolean;
  onSelect: () => void | Promise<void>;
};

/** Apenas apresenta uma referência; hidratação e decisão ficam no formulário. */
export const MedicationCatalogQuickOption = memo(function MedicationCatalogQuickOption({ result, selected, onSelect }: Props) {
  const preview=result.preview;
  const forms=preview?.presentations??[];
  const Icon=forms.length?forms.every(f=>/solu[cç]|gotas|suspens[aã]|xarope|l[ií]quid/i.test(f))?Droplets:Pill:FileSearch;
  return <button
    type="button"
    aria-pressed={selected}
    aria-label={`Usar referência ${result.canonicalName}${preview?.manufacturer?` · ${preview.manufacturer}`:""}${preview?.registrationNumber?` · ${preview.registrationNumber}`:""}`}
    aria-description={selected ? "Referência já escolhida" : "Escolher referência"}
    onClick={onSelect}
    className={`flex min-h-14 w-full items-start gap-3 border-b border-surface-border/30 px-3.5 py-3 text-left transition-colors last:border-b-0 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-violet-300 motion-reduce:transition-none ${
      selected ? "bg-emerald-400/[0.07]" : "hover:bg-surface/80 active:bg-surface-raised"
    }`}
  >
    <span className={`grid size-10 shrink-0 place-items-center rounded-xl bg-surface ${forms.length?"text-ice":"text-violet-300"}`}><Icon size={20} aria-hidden="true"/></span>
    <span className="min-w-0 flex-1">
      <span className="block break-words text-sm font-semibold leading-snug text-ink-primary">{result.canonicalName}</span>
      <span className="mt-1 block break-words text-xs font-medium text-ice">{forms.length?forms.slice(0,3).join(" / ")+(forms.length>3?` · +${forms.length-3} apresentações`:""):result.referenceType==="substance"?"Princípio ativo · referência geral":"Apresentação a conferir"}</span>
      {!!preview?.ingredients.length&&<span className="mt-1 block break-words text-xs text-ink-secondary">{preview.ingredients.join(" + ")}</span>}
      {preview?.manufacturer&&<span className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-muted"><Factory size={12} className="shrink-0"/><span className="break-words">{preview.manufacturer}</span></span>}
      {(preview?.registrationNumber||result.registrationLocator)&&<span className="mt-1 block text-[10px] text-ink-muted">Registro: {preview?.registrationNumber||result.registrationLocator}</span>}
    </span>
    {selected ? <span className="flex shrink-0 items-center gap-1 rounded-lg border border-emerald-400/20 bg-emerald-400/[0.07] px-2 py-1 text-[11px] font-semibold text-emerald-200"><Check size={13} aria-hidden="true"/>Escolhida</span> : null}
  </button>;
});
