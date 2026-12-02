"use client";

import Link from "next/link";
import {useState} from "react";
import {BottomSheet} from "@/components/ui/BottomSheet";
import { Activity, CalendarDays, ChevronDown, ChevronRight, ClipboardList, HeartPulse, Pill, Wallet } from "lucide-react";
import { useExperienceContext } from "@/contexts/HealthIntelligenceContext";
import { withReturnTarget } from "@/lib/navigation/return-context";
import { TreatmentIdentityIconR03 } from "./TreatmentIdentityR03";

const appearance = {
  rotina: [Pill,"text-teal-300"],
  agenda: [CalendarDays,"text-sky-300"],
  tratamento: [HeartPulse,"text-emerald-300"],
  reabilitação: [Activity,"text-teal-300"],
  monitoramento: [HeartPulse,"text-rose-300"],
  registros: [ClipboardList,"text-amber-200"],
  acesso: [Wallet,"text-violet-300"],
} as const;

export function ExperienceContextPanel({day, origin, onNavigate}: {
  day?: string;
  origin: string;
  onNavigate?: (href: string) => void;
}) {
  const entries = useExperienceContext(day);
  const [open,setOpen]=useState(false);
  const [category,setCategory]=useState<string|null>(null);
  const [page,setPage]=useState(0);
  if (!entries) return null;
  const current = entries.filter(item => item.state !== "histórico");


  const render = (item: typeof entries[number]) => {
    const [Icon, tone] = appearance[item.category];
    return <li key={item.key}>
      <Link href={withReturnTarget(item.href, origin)}
        onClick={event => {
          if (!onNavigate || event.defaultPrevented || event.button !== 0 ||
              event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
          event.preventDefault();
          setOpen(false);
          onNavigate(item.href);
        }}
        className="flex min-h-12 min-w-0 items-center gap-2 rounded-xl border border-surface-border/60 px-2.5 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
        {item.entityId ? <TreatmentIdentityIconR03 entity={{id:item.entityId}} size={17} className="shrink-0"/> :
          <Icon size={17} className={`shrink-0 ${tone}`} aria-hidden="true"/>}
        <span className="min-w-0 flex-1 break-words">
          <span className={`block text-[11px] font-semibold ${tone}`}>{item.category} · {item.state}</span>
          <strong className="block text-xs text-ink-primary">{item.label}</strong>
          <span className="block text-[11px] text-ink-muted">{item.provenance}</span>
        </span>
        <ChevronRight size={16} className="shrink-0 text-ink-muted" aria-hidden="true"/>
      </Link>
    </li>;
  };


  const groups = [...new Set(entries.map(item=>item.category))];
  const selected = entries.filter(item=>item.category===category);
  const pageCount=Math.max(1,Math.ceil(selected.length/5));
  const pageIndex=Math.min(page,pageCount-1);
  return <section className="space-y-2" aria-label="Contexto do cuidado">
    {current.length>0&&<ul aria-label="Contextos atuais e previstos" className="grid gap-2">{current.slice(0,3).map(render)}</ul>}
    <button type="button" onClick={()=>{setCategory(null);setPage(0);setOpen(true)}} className="flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm font-semibold text-ice"><ClipboardList size={18}/><span className="flex-1">Ver rotina completa</span><span className="text-xs text-ink-muted">{entries.length}</span><ChevronRight size={16}/></button>
    <BottomSheet isOpen={open} onClose={()=>setOpen(false)} title="Sua rotina" height="full">
      <div className="space-y-3">
        <p className="text-sm text-ink-muted">Todos os cuidados em acompanhamento</p>
        {category===null?<div className="grid gap-2">{groups.map(group=>{const [Icon,tone]=appearance[group];return <button key={group} type="button" onClick={()=>{setCategory(group);setPage(0)}} className="flex min-h-16 items-center gap-3 rounded-2xl bg-surface-raised p-3 text-left"><Icon size={22} className={tone}/><strong className="flex-1 capitalize">{group}</strong><span>{entries.filter(x=>x.category===group).length}</span><ChevronRight size={16}/></button>})}</div>:<>
          <button type="button" onClick={()=>setCategory(null)} className="min-h-11 text-sm text-ice">Voltar aos grupos</button>
          <h3 className="font-semibold capitalize">{category}</h3>
          <ul className="grid gap-2">{selected.slice(pageIndex*5,pageIndex*5+5).map(render)}</ul>
          {pageCount>1&&<div className="flex items-center justify-between"><button type="button" disabled={pageIndex===0} onClick={()=>setPage(pageIndex-1)} className="min-h-11 disabled:opacity-40">Anterior</button><span>{pageIndex+1} / {pageCount}</span><button type="button" disabled={pageIndex+1>=pageCount} onClick={()=>setPage(pageIndex+1)} className="min-h-11 disabled:opacity-40">Próxima</button></div>}
        </>}
        {!entries.length&&<p className="text-sm text-ink-muted">Nenhum contexto neste recorte.</p>}
      </div>
    </BottomSheet>
  </section>;
}
