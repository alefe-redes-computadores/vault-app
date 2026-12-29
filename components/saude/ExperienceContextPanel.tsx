"use client";
import Link from "next/link";
import {useState} from "react";
import {BottomSheet} from "@/components/ui/BottomSheet";
import {Activity,CalendarDays,ChevronDown,ChevronRight,ClipboardList,Clock3,HeartPulse,Package,Pill,Stethoscope,FileText} from "lucide-react";
import {useExperienceContext} from "@/contexts/HealthIntelligenceContext";
import {withReturnTarget} from "@/lib/navigation/return-context";
import type {ExperienceContextItem} from "@/lib/health-intelligence/experience-context";
import {ExperienceEntityIcon} from "./ExperienceEntityIcon";

const GROUPS=[
 {id:"supply",label:"Retiradas e estoque",description:"Fornecimento e disponibilidade",Icon:Package,tone:"text-amber-300 bg-amber-400/10"},
 {id:"prescription",label:"Receitas e renovações",description:"Documentos e validade",Icon:FileText,tone:"text-sky-300 bg-sky-400/10"},
 {id:"care",label:"Tratamentos",description:"Acompanhamentos e cuidados vinculados",Icon:Stethoscope,tone:"text-violet-300 bg-violet-400/10"},
 {id:"routine",label:"Rotina e acompanhamento",description:"Agenda, registros e próximas ações",Icon:CalendarDays,tone:"text-ice bg-ice/10"},
] as const;
type GroupId=typeof GROUPS[number]["id"];
const groupOf=(item:ExperienceContextItem):GroupId=>item.category==="acesso"&&["withdrawal","acquisition","stock","supply"].includes(item.phenomenon??"")?"supply":item.phenomenon==="prescription"?"prescription":["tratamento","reabilitação","monitoramento"].includes(item.category)?"care":"routine";
const stateLabel:Record<ExperienceContextItem["state"],string>={"atual":"Em acompanhamento","previsto":"Previsto","histórico":"Histórico","dados insuficientes":"Informação a conferir"};
export function ExperienceContextPanel({day,origin,onNavigate,showSummary=true,compact=false}:{day?:string;origin:string;onNavigate?:(href:string)=>void;showSummary?:boolean;compact?:boolean}){
 const entries=useExperienceContext(day);
 const [open,setOpen]=useState(false),[category,setCategory]=useState<GroupId|null>(null),[page,setPage]=useState(0),[expandedKey,setExpandedKey]=useState<string|null>(null);
 if(!entries)return null;
 const current=entries.filter(item=>item.state!=="histórico");
 const selected=entries.filter(item=>groupOf(item)===category);
 const pageCount=Math.max(1,Math.ceil(selected.length/5)),pageIndex=Math.min(page,pageCount-1);
 const compactCategoryLabel=(item:ExperienceContextItem)=>item.category==="acesso"?"Disponibilidade":item.phenomenon==="prescription"?"Processo / Receita":"Planejamento";
 const render=(item:ExperienceContextItem)=>{
  const group=GROUPS.find(g=>g.id===groupOf(item))!,Icon=item.category==="rotina"?Pill:item.category==="monitoramento"?HeartPulse:item.category==="reabilitação"?Activity:group.Icon;
  return <li key={item.key}><Link href={withReturnTarget(item.href,origin)} onClick={event=>{
    if(event.defaultPrevented||event.button!==0||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    setOpen(false);if(onNavigate){event.preventDefault();onNavigate(withReturnTarget(item.href,origin));}
  }} className="flex min-h-[68px] min-w-0 items-center gap-3 border-b border-surface-border/70 py-3 text-left last:border-b-0 focus-visible:ring-2 focus-visible:ring-ice">
    <ExperienceEntityIcon item={item} fallbackIcon={Icon} fallbackTone={group.tone}/>
    <span className="min-w-0 flex-1 break-words"><strong className="block text-sm font-medium text-ink-primary">{item.label}</strong><span className="mt-1 block text-xs text-ink-muted">{item.provenance}</span>{item.state!=="atual"&&<span className="mt-1 block text-xs text-ink-muted">{stateLabel[item.state]}</span>}</span>
    <ChevronRight size={17} className="shrink-0 text-ink-muted" aria-hidden="true"/>
  </Link></li>;
 };
 const renderCompactRow=(item:ExperienceContextItem)=>{
  const group=GROUPS.find(g=>g.id===groupOf(item))!,Icon=item.category==="rotina"?Pill:item.category==="monitoramento"?HeartPulse:item.category==="reabilitação"?Activity:group.Icon;
  const isOpenRow=expandedKey===item.key;
  return <li key={item.key} className="py-1 first:pt-0 last:pb-0">
   <button type="button" aria-expanded={isOpenRow} onClick={()=>setExpandedKey(isOpenRow?null:item.key)} className="flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left hover:bg-surface/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
    <ExperienceEntityIcon item={item} fallbackIcon={Icon} fallbackTone={group.tone}/>
    <span className="min-w-0 flex-1">
     <span className="flex items-center gap-1.5">
      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">{compactCategoryLabel(item)}</span>
      <span className="text-[10px] text-ink-faint">·</span>
      <span className="truncate text-xs font-semibold text-ink-primary">{item.label}</span>
     </span>
     <span className="block truncate text-[11px] text-ink-muted">{item.provenance}</span>
    </span>
    <ChevronDown size={15} className={`shrink-0 text-ink-muted transition-transform ${isOpenRow?"rotate-180":""}`} aria-hidden="true"/>
   </button>
   {isOpenRow&&<div className="mt-1 flex items-center justify-between gap-2 rounded-xl border border-surface-border/60 bg-surface px-3 py-2 text-xs">
    <div className="min-w-0 flex-1">
     <p className="text-ink-secondary">{item.provenance}</p>
     {item.state!=="atual"&&<p className="mt-0.5 text-[11px] text-ink-muted">{stateLabel[item.state]}</p>}
    </div>
    <Link href={withReturnTarget(item.href,origin)} onClick={event=>{
      if(event.defaultPrevented||event.button!==0||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
      if(onNavigate){event.preventDefault();onNavigate(item.href);}
    }} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-ice">Abrir <ChevronRight size={14}/></Link>
   </div>}
  </li>;
 };
  const historicalCount=entries.length-current.length;
  const openShortcut=(href:string,event:React.MouseEvent<HTMLAnchorElement>)=>{
   if(event.defaultPrevented||event.button!==0||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
   if(onNavigate){event.preventDefault();onNavigate(withReturnTarget(href,origin));}
  };
  return <section className={showSummary?"min-w-0 space-y-2.5 rounded-2xl border border-surface-border bg-surface-raised px-3.5 py-3":"space-y-2"} aria-label="Sua rotina">
  {showSummary&&compact&&<>
   <div className="flex items-center gap-2">
    <Clock3 size={17} className="shrink-0 text-emerald-300" aria-hidden="true"/>
    <div className="min-w-0 flex-1">
     <h2 className="text-sm font-semibold text-ink-primary">Sua rotina</h2>
     <p className="text-[11px] text-ink-muted">Horários e organização</p>
    </div>
    <span className="text-[11px] text-ink-muted">{current.length} {current.length===1?"aviso ativo":"avisos ativos"}</span>
   </div>
   <div className="grid grid-cols-2 gap-2">
    <Link href={withReturnTarget("/hoje",origin)} onClick={e=>openShortcut("/hoje",e)} className="flex min-h-10 items-center justify-between gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] px-2.5 text-xs font-medium text-ink-primary">
     <span className="flex min-w-0 items-center gap-1.5 truncate"><CalendarDays size={14} className="shrink-0 text-emerald-300"/><span className="truncate">Rotina de hoje</span></span>
     <ChevronRight size={14} className="shrink-0 text-ink-muted"/>
    </Link>
    <Link href={withReturnTarget("/saude/medicamentos",origin)} onClick={e=>openShortcut("/saude/medicamentos",e)} className="flex min-h-10 items-center justify-between gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] px-2.5 text-xs font-medium text-ink-primary">
     <span className="flex min-w-0 items-center gap-1.5 truncate"><Package size={14} className="shrink-0 text-emerald-300"/><span className="truncate">Ver reposição</span></span>
     <ChevronRight size={14} className="shrink-0 text-ink-muted"/>
    </Link>
   </div>
   {current.length>0?<ul aria-label="Cuidados em destaque" className="divide-y divide-surface-border/50">{current.slice(0,3).map(renderCompactRow)}</ul>:<p className="py-1 text-xs text-ink-muted">Nenhum cuidado atual ou previsto neste recorte.</p>}
  </>}
  {showSummary&&!compact&&<><div className="flex items-center gap-2"><Clock3 size={20} className="shrink-0 text-emerald-300" aria-hidden="true"/><div className="min-w-0 flex-1"><h2 className="text-base font-semibold text-ink-primary">Sua rotina</h2><p className="text-xs text-ink-muted">Horários e organização</p></div><span className="text-xs text-ink-muted">{current.length} {current.length===1?"aviso ativo":"avisos ativos"}</span></div>
  <div className="grid grid-cols-2 gap-2">
   <Link href={withReturnTarget("/hoje",origin)} onClick={e=>openShortcut("/hoje",e)} className="flex min-h-11 items-center justify-between gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] px-3 text-xs font-medium text-ink-primary">
    <span className="flex min-w-0 items-center gap-1.5 truncate"><CalendarDays size={15} className="shrink-0 text-emerald-300"/><span className="truncate">Rotina de hoje</span></span>
    <ChevronRight size={15} className="shrink-0 text-ink-muted"/>
   </Link>
   <Link href={withReturnTarget("/saude/medicamentos",origin)} onClick={e=>openShortcut("/saude/medicamentos",e)} className="flex min-h-11 items-center justify-between gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.06] px-3 text-xs font-medium text-ink-primary">
    <span className="flex min-w-0 items-center gap-1.5 truncate"><Package size={15} className="shrink-0 text-emerald-300"/><span className="truncate">Ver reposição</span></span>
    <ChevronRight size={15} className="shrink-0 text-ink-muted"/>
   </Link>
  </div>
  {current.length>0?<ul aria-label="Cuidados em destaque" className="divide-y divide-surface-border/60">{current.slice(0,4).map(render)}</ul>:<p className="py-2 text-sm text-ink-muted">Nenhum cuidado atual ou previsto neste recorte.</p>}</>}
  <button type="button" onClick={()=>{setCategory(null);setPage(0);setOpen(true)}} className="flex min-h-11 w-full items-center gap-2 rounded-xl border-t border-surface-border/50 pt-2 text-left text-sm font-medium text-emerald-300"><ClipboardList size={17}/><span className="flex-1">Ver rotina completa</span><span className="text-xs text-ink-muted">{`${current.length} ${current.length===1?"registro ativo":"registros ativos"}`}</span><ChevronRight size={17}/></button>
  <BottomSheet isOpen={open} onClose={()=>setOpen(false)} title="Sua rotina" height="auto">
   <div className="space-y-3"><p className="text-sm text-ink-muted">Todos os cuidados em acompanhamento{historicalCount>0?` · ${current.length} ativos · ${historicalCount} histórico`:""}</p>
   <div className="grid grid-cols-4 gap-1.5" aria-label="Filtrar rotina">{[{id:null,label:"Todos",Icon:ClipboardList,tone:"text-ice"},...GROUPS.filter(g=>g.id!=="routine").map(g=>({...g,label:g.id==="supply"?"Retiradas":g.id==="prescription"?"Receitas":"Cuidado"}))].map(({id,label,Icon,tone})=><button type="button" key={id??"all"} aria-pressed={category===id} onClick={()=>{setCategory(id);setPage(0)}} className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1 text-[11px] ${category===id?"border-ice/40 bg-ice/10 text-ice":"border-surface-border bg-surface text-ink-muted"}`}><Icon size={19} className={tone}/>{label}</button>)}</div>
   {category===null?<div className="grid gap-2">{GROUPS.map(({id,label,description,Icon,tone})=><button key={id} type="button" onClick={()=>{setCategory(id);setPage(0)}} className="flex min-h-[76px] items-center gap-3 rounded-2xl bg-surface p-3 text-left"><span className={`grid size-11 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={22}/></span><span className="min-w-0 flex-1"><strong className="block text-sm">{label}</strong><span className="mt-1 block text-xs text-ink-muted">{description}</span></span><span className="text-sm text-ink-muted">{entries.filter(x=>groupOf(x)===id).length}</span><ChevronRight size={16}/></button>)}</div>:<>
   <h3 className="font-semibold">{GROUPS.find(g=>g.id===category)?.label}</h3>
   {selected.length?<ul className="divide-y divide-surface-border/60">{selected.slice(pageIndex*5,pageIndex*5+5).map(render)}</ul>:<p className="text-sm text-ink-muted">Nenhum registro neste grupo.</p>}
   {pageCount>1&&<div className="flex items-center justify-between"><button type="button" disabled={pageIndex===0} onClick={()=>setPage(pageIndex-1)} className="min-h-11 disabled:opacity-40">Anterior</button><span>{pageIndex+1} / {pageCount}</span><button type="button" disabled={pageIndex+1>=pageCount} onClick={()=>setPage(pageIndex+1)} className="min-h-11 disabled:opacity-40">Próxima</button></div>}</>}
   </div>
  </BottomSheet>
 </section>;
}
