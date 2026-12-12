"use client";
import {useMemo,useState} from "react";
import {ChevronRight,ShieldAlert,Package,BrainCircuit} from "lucide-react";
import {useSharedBrainLedger} from "@/contexts/HealthIntelligenceContext";
import {brainAttentionOverview,brainExactAnalysisHref,brainV5Presentation} from "@/lib/health-intelligence/brain-v5";
import {brainPrioritySurface} from "@/lib/ui/brain-priority-surface";
/** BR04 uses the existing ledger. No extra evaluator, subscription, mutation
 * or communication receipt. A loading/error state must not imply safety. */
export function BrainAttentionOverview({userId,personId,contextReady,onNavigate}:{userId:string|null|undefined;personId:string|null|undefined;contextReady:boolean;onNavigate:(href:string)=>void}){
 const ledger=useSharedBrainLedger();
 const expected=userId&&personId?JSON.stringify([userId,personId]):null;
 const scoped=!!expected&&ledger.scopeKey===expected;
 const rows=useMemo(()=>scoped?brainAttentionOverview(ledger.records,personId):[],[ledger.records,personId,scoped]);
 const [expandedScope,setExpandedScope]=useState<string|null>(null);
 const expanded=!!expected&&expandedScope===expected;
 const initialVisible=useMemo(()=>rows.filter((row,index)=>index<3||row.snapshot.gravidade_seguranca==="critica"),[rows]);
 const visible=expanded?rows:initialVisible;
 const hidden=rows.length-initialVisible.length;
 const pending=!scoped||ledger.isLoading||!contextReady;
 return <section id="brain-attention" aria-labelledby="brain-attention-heading" className="mx-auto mt-4 max-w-2xl scroll-mt-24 space-y-3">
  <h2 id="brain-attention-heading" className="flex items-center gap-2 text-lg font-semibold"><ShieldAlert size={20} aria-hidden="true" className="text-coral"/>Atenção prioritária</h2>
  {(pending||ledger.error)&&<p role="status" className="rounded-xl border border-surface-border bg-surface p-3 text-xs leading-relaxed text-ink-muted">{ledger.error?"Não foi possível atualizar todas as análises. Consulte as evidências já registradas.":scoped?"Atualizando o contexto. As condições já registradas continuam disponíveis.":"Carregando a análise da pessoa ativa."}</p>}
  {!rows.length&&!pending&&!ledger.error&&<p className="rounded-xl border border-surface-border bg-surface p-3 text-sm text-ink-muted">Nenhuma condição prioritária registrada nesta análise. Isso não representa uma avaliação clínica completa.</p>}
  {visible.map(row=>{
   const surface=brainPrioritySurface(row),presentation=brainV5Presentation(row),operational=row.snapshot.categoria==="estoque"||row.snapshot.categoria==="renovacao";
   const Icon=operational?Package:surface.rank>=2?ShieldAlert:BrainCircuit;
   return <article key={row.key} data-br04-condition className={"overflow-hidden rounded-[22px] border p-3.5 "+surface.card}>
    <div className="flex items-start gap-3"><span className={"grid size-11 shrink-0 place-items-center rounded-xl border "+presentation.tone}><Icon size={21} aria-hidden="true"/></span><div className="min-w-0 flex-1"><p className={"text-xs font-semibold "+surface.ink}>{surface.label}</p><h3 className="mt-1 break-words text-base font-semibold text-ink-primary">{row.snapshot.titulo}</h3></div></div>
    <p className={"mt-3 inline-flex rounded-lg border border-current/20 px-2 py-1 text-xs "+surface.ink}>Em acompanhamento</p>
    <p className="mt-2 break-words text-sm leading-relaxed text-ink-secondary">{row.snapshot.mensagem}</p>
    <button type="button" onClick={()=>onNavigate(brainExactAnalysisHref(row))} className={"mt-3 flex min-h-12 w-full items-center justify-between gap-2 border-t border-current/15 pt-2 text-left text-sm font-semibold focus-visible:outline focus-visible:outline-ice "+surface.ink}>Consultar análise e evidências<ChevronRight size={18} className="shrink-0" aria-hidden="true"/></button>
   </article>;
  })}
  {hidden>0&&<button type="button" aria-expanded={expanded} onClick={()=>setExpandedScope(expanded?null:expected)} className="min-h-11 w-full rounded-xl border border-surface-border bg-surface text-sm text-ink-secondary">{expanded?"Mostrar menos":"Mostrar outras "+hidden+" condições"}</button>}
  <button type="button" onClick={()=>onNavigate("/inteligencia/alertas")} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-surface-border px-3 text-left text-sm text-violet-300">Consultar todas as análises<ChevronRight size={17} aria-hidden="true"/></button>
 </section>;
}
