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
 return <section id="brain-attention" aria-labelledby="brain-attention-heading" className="mx-auto mt-3 max-w-2xl scroll-mt-24 space-y-2.5">
  <h2 id="brain-attention-heading" className="flex items-center gap-2 text-base font-semibold"><ShieldAlert size={18} aria-hidden="true" className="text-coral"/>Atenção prioritária</h2>
  {(pending||ledger.error)&&<p role="status" className="rounded-xl border border-surface-border bg-surface p-2.5 text-xs leading-relaxed text-ink-muted">{ledger.error?"Não foi possível atualizar todas as análises. Consulte as evidências já registradas.":scoped?"Atualizando o contexto. As condições já registradas continuam disponíveis.":"Carregando a análise da pessoa ativa."}</p>}
  {!rows.length&&!pending&&!ledger.error&&<p className="rounded-xl border border-surface-border bg-surface p-3 text-xs text-ink-muted">Nenhuma condição prioritária registrada nesta análise. Isso não representa uma avaliação clínica completa.</p>}
  {visible.map(row=>{
   const surface=brainPrioritySurface(row),presentation=brainV5Presentation(row),operational=row.snapshot.categoria==="estoque"||row.snapshot.categoria==="renovacao";
   const Icon=operational?Package:surface.rank>=2?ShieldAlert:BrainCircuit;
   return <article key={row.key} data-br04-condition className={"overflow-hidden rounded-[18px] border p-3 "+surface.card}>
    <div className="flex items-start gap-2.5">
     <span className={"grid size-9 shrink-0 place-items-center rounded-xl border "+presentation.tone}><Icon size={18} aria-hidden="true"/></span>
     <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-1.5">
       <p className={"text-[11px] font-semibold "+surface.ink}>{surface.label}</p>
       <span className={"rounded-md border border-current/20 px-1.5 py-0.5 text-[10px] "+surface.ink}>Em acompanhamento</span>
      </div>
      <h3 className="mt-0.5 break-words text-sm font-semibold text-ink-primary">{row.snapshot.titulo}</h3>
      <p className="mt-1 line-clamp-2 break-words text-xs leading-relaxed text-ink-secondary">{row.snapshot.mensagem}</p>
     </div>
    </div>
    <button type="button" onClick={()=>onNavigate(brainExactAnalysisHref(row))} className={"mt-2 flex min-h-10 w-full items-center justify-between gap-2 border-t border-current/15 pt-1.5 text-left text-xs font-semibold focus-visible:outline focus-visible:outline-ice "+surface.ink}>Consultar análise e evidências<ChevronRight size={16} className="shrink-0" aria-hidden="true"/></button>
   </article>;
  })}
  {hidden>0&&<button type="button" aria-expanded={expanded} onClick={()=>setExpandedScope(expanded?null:expected)} className="min-h-11 w-full rounded-xl border border-surface-border bg-surface text-sm text-ink-secondary">{expanded?"Mostrar menos":"Mostrar outras "+hidden+" condições"}</button>}
  <button type="button" onClick={()=>onNavigate("/inteligencia/alertas")} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-surface-border px-3 text-left text-sm text-violet-300">Consultar todas as análises<ChevronRight size={17} aria-hidden="true"/></button>
 </section>;
}
