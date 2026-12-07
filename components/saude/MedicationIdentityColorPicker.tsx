"use client";

import { MEDICATION_IDENTITY_COLORS } from "@/lib/medications/form-presentation";
import { Check } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { triggerHaptic } from "@/lib/haptics";
import { readCustomIdentityColors, MEDICATION_PALETTE_EVENT } from "@/lib/medications/identity-custom-color";

/** M7: paleta acessível única para edição e criação.
 * A regra canônica de até duas cores permanece em toggleMedicationIdentityColor
 * nas páginas; este componente nunca persiste nem limita cores por conta própria.
 */
export function MedicationIdentityColorPicker({
  colors,
  onToggleColor,
  density = "regular",
  maxColors = 2,
  ownerId,
  children,
}: {
  colors: readonly string[];
  onToggleColor: (color: string) => void;
  density?: "regular" | "compact";
  maxColors?: 1 | 2;
  ownerId?: string;
  children?: ReactNode;
}) {
  const [saved,setSaved]=useState<{owner?:string;colors:string[]}>({colors:[]});
  useEffect(()=>{const refresh=()=>setSaved({owner:ownerId,colors:readCustomIdentityColors(ownerId)});refresh();window.addEventListener(MEDICATION_PALETTE_EVENT,refresh);return()=>window.removeEventListener(MEDICATION_PALETTE_EVENT,refresh);},[ownerId]);
  const palette=[...new Set<string>([...MEDICATION_IDENTITY_COLORS,...(saved.owner===ownerId?saved.colors:[])])];
  const customColors = colors.filter(color => !palette.includes(color));

  return (
    <div className="space-y-3">
    <div className={`flex flex-wrap ${density === "compact" ? "gap-2.5" : "gap-3"}`} role="group" aria-label="Cores do medicamento">
      {palette.map(hex => {
        const active = colors.includes(hex);
        const order = colors.indexOf(hex);
        return (
          <button
            type="button"
            key={hex}
            onClick={() => {triggerHaptic("light");onToggleColor(hex);}}
            aria-label={`Selecionar cor ${hex}`}
            aria-pressed={active}
            className={`h-11 w-11 shrink-0 rounded-full border-[3px] transition-[transform,border-color,box-shadow] active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300 motion-reduce:transform-none motion-reduce:transition-none ${active ? "scale-105 border-emerald-300 shadow-[0_0_0_1px_rgba(0,0,0,.25)]" : "border-surface-border/25"}`}
            style={{ backgroundColor: hex }}
          >{active&&<span aria-hidden="true" className="grid size-6 place-items-center rounded-full border border-white/20 bg-black/65 text-[10px] font-bold text-white">{maxColors===2?order+1:<Check size={13}/>}</span>}</button>
        );
      })}
      {children}
    </div>
    {colors.length>0&&<div className="flex flex-wrap gap-2" aria-label="Ordem das cores escolhidas">{colors.map((color,index)=><span key={`${color}-${index}`} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-surface-border/60 bg-surface-raised/50 px-2 text-[10px] text-ink-secondary"><span className="size-3.5 rounded-full border border-white/25" style={{backgroundColor:color}}/>{maxColors===2?`${index+1}ª cor`: 'Cor'} · {color}</span>)}</div>}
    {customColors.length > 0 && (
      <div className="flex flex-wrap gap-2" role="group" aria-label="Cores personalizadas selecionadas">
        {customColors.map(color => (
          <button key={color} type="button" onClick={() => onToggleColor(color)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-surface-border px-3 text-xs text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300"
            aria-label={`Remover cor personalizada ${color}`}>
            <span aria-hidden="true" className="size-4 rounded-full border border-white/20" style={{ backgroundColor: color }} />
            {color} <span aria-hidden="true">×</span>
          </button>
        ))}
      </div>
    )}
    <p className="text-xs text-ink-muted" role="status">{colors.length} de {maxColors} cores selecionadas{colors.length ? ` · ${colors.join(" e ")}` : ""}</p>
    </div>
  );
}
