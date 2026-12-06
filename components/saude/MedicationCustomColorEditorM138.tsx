"use client";

import { useId, useState } from "react";
import { Palette } from "lucide-react";
import { normalizeMedicationIdentityHex, medicationHslHex, rememberCustomIdentityColor } from "@/lib/medications/identity-custom-color";
import { toggleMedicationIdentityColor } from "@/lib/medications/identity-color-selection";
import { PillStudioV8 } from "@/components/saude/visual-studio/PillStudioV8";

/** Shared visual editor, with optional HEX entry and the same form reducer. */
export function MedicationCustomColorEditorM138({colors,onChoose,format,ownerId}: {
  colors: readonly string[];
  onChoose: (hex: string) => void;
  format?: string;
  ownerId?: string;
}) {
  const inputId=useId();
  const [h,setH]=useState(355),[s,setS]=useState(86),[l,setL]=useState(50);
  const [draft,setDraft]=useState(medicationHslHex(355,86,50));
  const normalized=normalizeMedicationIdentityHex(draft);
  const selected=Boolean(normalized && colors.includes(normalized));
  const preview=normalized?(selected?[...colors]:toggleMedicationIdentityColor(colors,normalized,format??"capsula")):[...colors];
  const update=(nextH:number,nextS:number,nextL:number)=>{
    setH(nextH);setS(nextS);setL(nextL);setDraft(medicationHslHex(nextH,nextS,nextL));
  };
  const apply=()=>{
    if (!normalized || selected) return;
    onChoose(normalized);
    rememberCustomIdentityColor(ownerId,normalized);
  };
  return <details className="mt-3 rounded-[22px] border border-surface-border/60 bg-surface p-3" aria-label="Personalizar cor">
    <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-ink-primary"><Palette size={18} className="text-emerald-300"/>Personalizar cor</summary>
    <div className="mt-2 rounded-2xl bg-surface-raised p-4 text-center">
      <div className="mx-auto w-full max-w-[170px]"><PillStudioV8 medication={{formato:format??"capsula",cores:preview}} /></div>
      <p className="mt-2 text-xs text-ink-muted">Prévia da apresentação</p>
      <div className="mt-3 flex items-center justify-center gap-2 text-sm text-ink-primary"><span aria-hidden="true" className="size-8 rounded-full border border-white/40" style={{backgroundColor:normalized||"#000000"}}/>{normalized||"Cor inválida"}</div>
    </div>
    <div className="mt-4 space-y-4">
      <label className="block text-xs text-ink-secondary">Matiz
        <input aria-label="Matiz" type="range" min="0" max="359" value={h} onChange={e=>update(Number(e.target.value),s,l)} className="mt-2 block h-11 w-full cursor-pointer accent-emerald-300" style={{background:"linear-gradient(to right, red,yellow,lime,cyan,blue,magenta,red)"}}/>
      </label>
      <label className="block text-xs text-ink-secondary">Saturação
        <input aria-label="Saturação" type="range" min="0" max="100" value={s} onChange={e=>update(h,Number(e.target.value),l)} className="mt-2 block h-11 w-full cursor-pointer accent-emerald-300" style={{background:`linear-gradient(to right,hsl(${h} 0% ${l}%),hsl(${h} 100% ${l}%))`}}/>
      </label>
      <label className="block text-xs text-ink-secondary">Luminosidade
        <input aria-label="Luminosidade" type="range" min="0" max="100" value={l} onChange={e=>update(h,s,Number(e.target.value))} className="mt-2 block h-11 w-full cursor-pointer accent-emerald-300" style={{background:`linear-gradient(to right,#000,hsl(${h} ${s}% 50%),#fff)`}}/>
      </label>
    </div>
    <details className="mt-2 text-xs text-ink-muted"><summary className="min-h-11 cursor-pointer py-3">Informar código HEX (opcional)</summary>
      <label htmlFor={inputId} className="block text-xs text-ink-secondary">Código da cor</label>
      <input id={inputId} type="text" inputMode="text" autoComplete="off" spellCheck={false} maxLength={7} value={draft} onChange={e=>setDraft(e.target.value.toUpperCase())} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();apply();}}} placeholder="#000000" aria-invalid={Boolean(draft)&&!normalized} className="mt-1 min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3 font-mono text-sm text-ink-primary"/>
      {Boolean(draft)&&!normalized&&<p role="alert" className="mt-1.5 text-xs text-amber-200">Digite uma cor válida: #000000, #FACC15 ou #FFF.</p>}
    </details>
    <button type="button" disabled={!normalized||selected} onClick={apply} className="mt-3 min-h-12 w-full rounded-2xl bg-ice px-3 text-sm font-semibold text-void disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">Aplicar e salvar cor</button>
    {selected&&<p role="status" className="mt-1.5 text-xs text-ink-muted">Cor já selecionada.</p>}
  </details>;
}
