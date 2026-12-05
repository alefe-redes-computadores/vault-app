"use client";
import { useEffect, useMemo, useState } from "react";
import { CalendarCheck2, ChevronRight, HeartPulse, ShieldCheck, Stethoscope, SlidersHorizontal, FileText, Package, Activity, type LucideIcon } from "lucide-react";
import { ExperienceContextPanel } from "@/components/saude/ExperienceContextPanel";
import { useHapticFeedback } from "@/lib/haptics";
import { useHomeContextPreference } from "@/hooks/useHomeContextPreference";
import { selectHomeActions, learnHomeNavigation, mergeHomeUseFacts, type HomeShortcut } from "@/lib/home/context-preferences";
import { HomeShortcutPreferences } from "./HomeShortcutPreferences";
import { buildHomeVivaFrontsP4, type HomeVivaInputP4, type HomeVivaFrontP4 } from "@/lib/home/home-viva-p4";

type Props={data:HomeVivaInputP4;onNavigate:(href:string)=>void};
const ICON:Record<HomeVivaFrontP4["id"],LucideIcon>={temporary:ShieldCheck,monitor:HeartPulse,consultation:Stethoscope,routine:CalendarCheck2};
const SHORTCUT_ICON:Record<HomeShortcut,LucideIcon>={routine:CalendarCheck2,prescriptions:FileText,supply:Package,symptoms:Activity,pressure:HeartPulse,consultations:Stethoscope};
const TONE:Record<HomeVivaFrontP4["tone"],string>={
  emerald:"border-emerald-300/25 bg-emerald-300/[.06] text-emerald-200",
  sky:"border-sky-300/25 bg-sky-300/[.06] text-sky-200",
  violet:"border-surface-border bg-surface text-emerald-200",
};
export function HomeVivaP4({data,onNavigate}:Props){
  const {trigger}=useHapticFeedback();
  const fronts=useMemo(()=>buildHomeVivaFrontsP4(data),[data.userId,data.personId,data.today,data.medications,data.consultations,data.events]);
  const [selected,setSelected]=useState<HomeVivaFrontP4["id"]|null>(null);
  useEffect(()=>setSelected(null),[data.userId,data.personId]);
  useEffect(()=>{if(selected&&!fronts.some(front=>front.id===selected))setSelected(null);},[selected,fronts]);
  const active=fronts.find(item=>item.id===selected)||fronts[0];
  const Icon=ICON[active.id];
  const {choice,usage,allowed,ready}=useHomeContextPreference(data.userId,data.personId,data.today);
  const [preferencesOpen,setPreferencesOpen]=useState(false);
  useEffect(()=>setPreferencesOpen(false),[data.userId,data.personId]);
  const presentationUsage=useMemo(()=>allowed&&ready?mergeHomeUseFacts(usage,data.evidenceFacts??[],data.today):usage,[allowed,ready,usage,data.evidenceFacts,data.today]);
  const actions=selectHomeActions(choice,presentationUsage,data.today,active.id==="routine"?data.operationalContext??null:{key:active.id,label:"Conferir registros",href:active.href});
  return <section aria-label="Acompanhamento contextual" data-vault-ia20-p4-home-viva
    className={`min-w-0 overflow-hidden rounded-[18px] border p-3 shadow-sm ${TONE[active.tone]}`}>
    <div className="flex items-center gap-2"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-black/10"><Icon size={18} aria-hidden="true"/></span>
      <span className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-wide">{active.label}</span><strong className="block break-words text-xs font-bold leading-snug text-ink-primary">{active.title}</strong></span>{allowed&&ready&&<button type="button" onClick={()=>setPreferencesOpen(true)} aria-label="Personalizar acessos" className="ml-auto grid size-11 shrink-0 place-items-center rounded-xl text-ink-muted focus-visible:outline focus-visible:outline-2"><SlidersHorizontal size={17}/></button>}</div>
    {fronts.length>=2?<div className="mt-2 flex flex-wrap gap-1" aria-label="Frentes de acompanhamento">{fronts.map(front=><button key={front.id} type="button" aria-pressed={active.id===front.id} onClick={()=>{trigger("light");setSelected(front.id);}}
      className={`min-h-11 min-w-0 rounded-lg border px-2 text-[10px] font-semibold focus-visible:outline focus-visible:outline-2 ${active.id===front.id?"border-current/50 bg-black/20":"border-surface-border/50 bg-black/5"}`}>{front.id==="temporary"?"Tratamento":front.id==="monitor"?"Pressão":"Consulta"}</button>)}</div>:null}
    <p className="mt-2 break-words text-[11px] leading-snug text-ink-secondary">{active.description}</p>
    <p className="mt-1 text-[10px] leading-snug text-ink-muted">{active.detail}</p>
    <div className="mt-2 grid min-w-0 grid-cols-2 gap-2" aria-label="Acessos rápidos">
      {actions.map((action,index)=>{const ActionIcon=action.shortcut?SHORTCUT_ICON[action.shortcut]:Icon;return <button key={index} type="button" onClick={()=>{if(allowed&&ready)learnHomeNavigation(data.userId,data.personId,data.today,action.href,action.shortcut);onNavigate(action.href);}} className="flex min-h-11 min-w-0 items-center justify-between gap-1 rounded-xl border border-current/20 bg-black/10 px-2 text-left text-[11px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-current active:opacity-80 motion-reduce:transition-none"><ActionIcon size={15} className="shrink-0" aria-hidden="true"/><span className="min-w-0 flex-1 break-words">{action.label}</span><ChevronRight size={14} className="shrink-0" aria-hidden="true"/></button>})}
    </div>
    {active.id!=="routine"&&!actions.some(action=>action.href===active.href)&&<button type="button" onClick={()=>onNavigate(active.href)} className="mt-1 min-h-11 text-left text-[11px] font-semibold text-ice focus-visible:outline">Conferir acompanhamento <ChevronRight className="inline" size={13}/></button>}
    {preferencesOpen&&allowed&&<HomeShortcutPreferences key={JSON.stringify([data.userId,data.personId])} userId={data.userId} personId={data.personId} choice={choice} onClose={()=>setPreferencesOpen(false)}/>}
    <div className="mt-3 border-t border-surface-border pt-2"><ExperienceContextPanel key={`${data.userId}:${data.personId}`} showSummary={false} origin="/" onNavigate={onNavigate}/></div>
  </section>;
}
