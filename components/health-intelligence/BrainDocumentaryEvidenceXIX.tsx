"use client";
import {useMemo,useState} from "react";
import {BookOpenCheck,ChevronRight,FileSearch} from "lucide-react";
import type {HealthInsightContext} from "@/lib/health-insights";
import {buildBrainDocumentaryCardsXIX} from "@/lib/health-intelligence/brain-documentary-evidence-xix";
export function BrainDocumentaryEvidenceXIX({context,onNavigate}:{context:HealthInsightContext|null|undefined;onNavigate:(href:string)=>void}){
 const cards=useMemo(()=>buildBrainDocumentaryCardsXIX(context),[context]);
 const [expanded,setExpanded]=useState(false);
 return <section aria-label="Conhecimento documental no Brain" className="space-y-2.5 rounded-[18px] border border-surface-border/60 bg-surface p-3">
  <h3 className="text-sm font-bold text-ink-primary">Evidências documentais</h3>
  <p className="text-xs leading-relaxed text-ink-muted">Consulta às referências vinculadas aos registros desta pessoa. Não é uma avaliação de segurança terapêutica.</p>
  {cards.length===0?<p role="status" className="text-xs text-ink-secondary">Nenhum destaque documental confirmado neste contexto. Isso não significa ausência de informação ou risco.</p>:null}
  {(expanded?cards:cards.slice(0,3)).map(card=>{const review=card.kind==="review";const Icon=review?FileSearch:BookOpenCheck;return <article key={card.id} className={`min-w-0 rounded-xl border p-3 ${review?"border-sky-300/25 bg-sky-300/[.05]":"border-emerald-300/25 bg-emerald-300/[.05]"}`}>
   <div className="flex items-start gap-2.5"><Icon size={18} className={`mt-0.5 shrink-0 ${review?"text-sky-300":"text-emerald-300"}`} aria-hidden="true"/><div className="min-w-0 flex-1"><h4 className="break-words text-xs font-bold text-ink-primary">{card.title}</h4><p className="mt-1 break-words text-xs font-semibold text-ink-secondary">{card.name}</p><p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{card.description}</p></div></div>
   <button type="button" onClick={()=>onNavigate(card.href)} className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-surface-border px-2.5 text-xs font-semibold text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">{card.action}<ChevronRight size={15} aria-hidden="true"/></button>
  </article>})}
  {cards.length>3&&<button type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)} className="min-h-11 w-full rounded-lg border border-surface-border text-xs font-semibold text-ink-secondary">{expanded?"Ver menos":`Ver mais ${cards.length-3} referências`}</button>}
 </section>;
}
