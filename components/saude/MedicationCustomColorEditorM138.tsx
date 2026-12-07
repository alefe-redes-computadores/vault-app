"use client";

import { useId, useState } from "react";
import { Palette, Check, X } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { triggerHaptic } from "@/lib/haptics";
import { normalizeMedicationIdentityHex, medicationHslHex, rememberCustomIdentityColor, readCustomIdentityColors } from "@/lib/medications/identity-custom-color";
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
  const [open,setOpen]=useState(false);
  const [h,setH]=useState(355),[s,setS]=useState(86),[l,setL]=useState(50);
  const [draft,setDraft]=useState(medicationHslHex(355,86,50));
  const normalized=normalizeMedicationIdentityHex(draft);
  const selected=Boolean(normalized && colors.includes(normalized));
  const preview=normalized?(selected?[...colors]:toggleMedicationIdentityColor(colors,normalized,format??"capsula")):[...colors];
  const update=(nextH:number,nextS:number,nextL:number)=>{
    setH(nextH);setS(nextS);setL(nextL);setDraft(medicationHslHex(nextH,nextS,nextL));
  };
  const setHex=(value:string)=>{
    setDraft(value.toUpperCase());
    const hex=normalizeMedicationIdentityHex(value);
    if(!hex)return;
    const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
    const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,light=(max+min)/2;
    const hue=d===0?0:max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4;
    setH(Math.min(359,Math.round(hue*60)));setS(d===0?0:Math.round(d/(1-Math.abs(2*light-1))*100));setL(Math.round(light*100));
  };
  const apply=()=>{
    if (!normalized || selected) return;
    onChoose(normalized);
    rememberCustomIdentityColor(ownerId,normalized);
    triggerHaptic("success");setOpen(false);
  };
  const start=()=>{setH(355);setS(86);setL(50);setDraft(medicationHslHex(355,86,50));triggerHaptic("light");setOpen(true);};
  return <>
    <button type="button" aria-label="Personalizar cor" aria-haspopup="dialog" onClick={start} className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-surface-border focus-visible:outline focus-visible:outline-ice" style={{background:"conic-gradient(#ef4444,#f97316,#facc15,#22c55e,#22d3ee,#3b82f6,#8b5cf6,#ec4899,#ef4444)"}}><span className="grid size-7 place-items-center rounded-full bg-void/80 text-white"><Palette size={16}/></span></button>
    <BottomSheet isOpen={open} onClose={()=>setOpen(false)} title="Personalizar cor" hideFooterWhileTyping footer={<div className="grid grid-cols-2 gap-2"><button type="button" onClick={()=>{triggerHaptic("light");setOpen(false);}} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-surface-border text-sm text-ink-secondary"><X size={16}/>Cancelar</button><button type="button" disabled={!normalized||selected} onClick={apply} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-ice px-2 text-sm font-semibold text-void disabled:opacity-45"><Check size={16}/>Aplicar e salvar cor</button></div>}>
    <div className="mt-2 rounded-2xl bg-surface-raised p-4 text-center">
      <div className="mx-auto w-full max-w-[170px]"><PillStudioV8 medication={{formato:format??"capsula",cores:preview}} /></div>
      <p className="mt-2 text-xs text-ink-muted">Prévia da apresentação</p>
      <div className="mt-3 flex items-center justify-center gap-2 text-sm text-ink-primary"><span aria-hidden="true" className="size-8 rounded-full border border-white/40" style={{backgroundColor:normalized||"#000000"}}/>{normalized||"Cor inválida"}</div>
    </div>
    <div className="mt-4 space-y-4">
      <label className="block text-xs text-ink-secondary">Matiz
        <input aria-label="Matiz" type="range" min="0" max="359" value={h} onChange={e=>update(Number(e.target.value),s,l)} className="mt-2 block h-8 w-full cursor-pointer appearance-none rounded-full border border-white/20 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:size-7 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-void" style={{background:"linear-gradient(to right, red,yellow,lime,cyan,blue,magenta,red)"}}/>
      </label>
      <label className="block text-xs text-ink-secondary">Saturação
        <input aria-label="Saturação" type="range" min="0" max="100" value={s} onChange={e=>update(h,Number(e.target.value),l)} className="mt-2 block h-8 w-full cursor-pointer appearance-none rounded-full border border-white/20 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:size-7 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-void" style={{background:`linear-gradient(to right,hsl(${h} 0% ${l}%),hsl(${h} 100% ${l}%))`}}/>
      </label>
      <label className="block text-xs text-ink-secondary">Luminosidade
        <input aria-label="Luminosidade" type="range" min="0" max="100" value={l} onChange={e=>update(h,s,Number(e.target.value))} className="mt-2 block h-8 w-full cursor-pointer appearance-none rounded-full border border-white/20 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:size-7 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-void" style={{background:`linear-gradient(to right,#000,hsl(${h} ${s}% 50%),#fff)`}}/>
      </label>
    </div>
    {!!readCustomIdentityColors(ownerId).length&&<div className="mt-4 space-y-2"><p className="text-xs font-semibold text-ink-secondary">Cores recentes</p><div className="flex flex-wrap gap-2">{readCustomIdentityColors(ownerId).map(hex=><button key={hex} type="button" aria-label={`Usar cor recente ${hex}`} aria-pressed={normalized===hex} onClick={()=>{setHex(hex);triggerHaptic("light");}} className={`size-11 rounded-full border-2 ${normalized===hex?"border-ice":"border-surface-border"}`} style={{backgroundColor:hex}}/>)}</div></div>}
    <details className="mt-2 text-xs text-ink-muted"><summary className="min-h-11 cursor-pointer py-3">Informar código HEX (opcional)</summary>
      <label htmlFor={inputId} className="block text-xs text-ink-secondary">Código da cor</label>
      <input id={inputId} type="text" inputMode="text" autoComplete="off" spellCheck={false} maxLength={7} value={draft} onChange={e=>setHex(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();apply();}}} placeholder="#000000" aria-invalid={Boolean(draft)&&!normalized} className="mt-1 min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3 font-mono text-sm text-ink-primary"/>
      {Boolean(draft)&&!normalized&&<p role="alert" className="mt-1.5 text-xs text-amber-200">Digite uma cor válida: #000000, #FACC15 ou #FFF.</p>}
    </details>
    {selected&&<p role="status" className="mt-1.5 text-xs text-ink-muted">Cor já selecionada.</p>}
    </BottomSheet>
  </>;
}
