"use client";

import {useState} from "react";
import {Store,Building2,Landmark,Cross,HeartPulse,Pill,MapPin,Phone,ChevronRight,Check,Palette} from "lucide-react";
import type {Farmacia} from "@/lib/types";
import {pharmacyIdentity,PHARMACY_ICONS,type PharmacyIdentity,type PharmacyIcon} from "@/lib/medications/pharmacy-identity";
import {medicationHslHex,normalizeMedicationIdentityHex} from "@/lib/medications/identity-custom-color";

const icons={store:Store,building:Building2,landmark:Landmark,cross:Cross,"heart-pulse":HeartPulse,pill:Pill};
const labels:Record<PharmacyIcon,string>={store:"Farmácia",building:"Unidade","landmark":"Serviço público",cross:"Saúde","heart-pulse":"Cuidado",pill:"Medicamentos"};
export function PharmacyGlyph({icon,size=20}:{icon:PharmacyIcon;size?:number}){const Icon=icons[icon]??Store;return <Icon size={size} aria-hidden="true"/>;}
export function PharmacyAvatar({pharmacy,size=22}:{pharmacy:Pick<Farmacia,"observacoes"|"tipo"|"is_sus">;size?:number}){
  const identity=pharmacyIdentity(pharmacy);
  return <span className="grid size-12 shrink-0 place-items-center rounded-2xl" style={{backgroundColor:identity.color+"20",color:identity.color}}><PharmacyGlyph icon={identity.icon} size={size}/></span>;
}
export function PharmacySelectionCard({pharmacy}:{pharmacy:Farmacia}){
  return <div className="flex min-h-16 w-full min-w-0 items-center gap-3">
    <PharmacyAvatar pharmacy={pharmacy}/>
    <div className="min-w-0 flex-1 text-left">
      <p className="break-words text-sm font-semibold text-ink-primary">{pharmacy.nome}</p>
      {pharmacy.endereco?.trim()&&<p className="mt-1.5 flex items-start gap-1.5 break-words text-xs leading-relaxed text-ink-muted"><MapPin size={14} className="mt-0.5 shrink-0"/><span className="min-w-0 break-words">{pharmacy.endereco}</span></p>}
      {pharmacy.telefone?.trim()&&<p className="mt-1 flex items-center gap-1.5 break-words text-xs text-ink-muted"><Phone size={14} className="shrink-0"/>{pharmacy.telefone}</p>}
    </div>
    <ChevronRight size={17} className="shrink-0 text-ink-muted"/>
  </div>;
}
export function PharmacyIdentityEditor({name,value,onChange}:{name:string;value:PharmacyIdentity|null;onChange:(value:PharmacyIdentity|null)=>void}){
  const identity=value??{icon:"store" as const,color:"#34D399"};
  const [h,setH]=useState(158),[s,setS]=useState(65),[l,setL]=useState(52);
  const [draft,setDraft]=useState("");
  const normalized=normalizeMedicationIdentityHex(draft);
  const updateColor=(color:string)=>{onChange({...identity,color});setDraft("");};
  const slide=(a:number,b:number,c:number)=>{setH(a);setS(b);setL(c);updateColor(medicationHslHex(a,b,c));};
  return <section aria-label="Identidade visual da farmácia" className="space-y-3 rounded-[22px] border border-surface-border bg-surface-raised/40 p-3">
    <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-primary"><Palette size={17} className="text-emerald-300"/>Identidade visual</h3>
    <div className="flex min-h-16 items-center gap-3 rounded-2xl bg-surface p-3"><span className="grid size-12 shrink-0 place-items-center rounded-2xl" style={{backgroundColor:identity.color+"20",color:identity.color}}><PharmacyGlyph icon={identity.icon} size={24}/></span><p className="min-w-0 break-words text-sm font-semibold">{name.trim()||"Nome da farmácia"}</p></div>
    <div className="grid grid-cols-3 gap-2" role="group" aria-label="Ícone da farmácia">{PHARMACY_ICONS.map(icon=><button type="button" key={icon} aria-pressed={identity.icon===icon} onClick={()=>onChange({...identity,icon})} className="flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border border-surface-border px-1 py-2 text-[10px] text-ink-secondary aria-pressed:border-ice aria-pressed:text-ice"><PharmacyGlyph icon={icon}/>{labels[icon]}</button>)}</div>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Cores da farmácia">{["#34D399","#EF4444","#60A5FA","#FBBF24","#A78BFA","#F472B6","#FFFFFF"].map(color=><button type="button" key={color} aria-label={"Cor "+color} aria-pressed={identity.color===color} onClick={()=>updateColor(color)} className="grid size-11 place-items-center rounded-full border-2 border-white/20 aria-pressed:border-white" style={{backgroundColor:color}}>{identity.color===color&&<span className="grid size-5 place-items-center rounded-full bg-black/60 text-white"><Check size={13}/></span>}</button>)}</div>
    <details className="rounded-xl border border-surface-border p-2"><summary className="min-h-11 cursor-pointer py-3 text-xs font-semibold text-ice">Personalizar cor</summary>
      <label className="block text-xs text-ink-muted">Matiz<input type="range" min="0" max="359" value={h} onChange={e=>slide(Number(e.target.value),s,l)} className="block h-11 w-full accent-emerald-300"/></label>
      <label className="block text-xs text-ink-muted">Saturação<input type="range" min="0" max="100" value={s} onChange={e=>slide(h,Number(e.target.value),l)} className="block h-11 w-full accent-emerald-300"/></label>
      <label className="block text-xs text-ink-muted">Luminosidade<input type="range" min="0" max="100" value={l} onChange={e=>slide(h,s,Number(e.target.value))} className="block h-11 w-full accent-emerald-300"/></label>
      <div className="flex min-w-0 items-center gap-2"><input aria-label="Código HEX opcional" value={draft} placeholder={identity.color} onChange={e=>setDraft(e.target.value)} maxLength={7} className="min-h-11 min-w-0 flex-1 rounded-xl border border-surface-border bg-surface px-3 text-sm"/><button type="button" disabled={!normalized} onClick={()=>normalized&&updateColor(normalized)} className="min-h-11 shrink-0 rounded-xl bg-ice/10 px-3 text-xs text-ice disabled:opacity-40">Aplicar</button></div>
    </details>
    {value&&<button type="button" onClick={()=>onChange(null)} className="min-h-11 w-full rounded-xl border border-surface-border text-xs text-ink-muted">Restaurar identidade padrão</button>}
  </section>;
}
