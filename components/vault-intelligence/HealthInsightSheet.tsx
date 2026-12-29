"use client";

import { AlertTriangle, BrainCircuit, ChevronRight, Database, ExternalLink, Info, ShieldCheck, X } from "lucide-react";
import { healthPriorityPresentation } from "@/lib/health-intelligence/priority";
import type { HealthInsight } from "@/lib/health-insights";
import { useRef } from "react";
import { useModalGuard } from "@/hooks/useModalGuard";
import { useOptionalHealthIntelligence } from "@/contexts/HealthIntelligenceContext";
import { summarizeRegulatorySources } from "@/lib/health-intelligence/regulatory-evidence";
import { EvidenceReceiptM119 } from "@/components/health-intelligence/EvidenceReceiptM119";
import { brainContextDestination } from "@/lib/health-intelligence/brain-evidence-context";
import { ClinicalSnapshotP6 } from "@/components/health-intelligence/ClinicalSnapshotP6";

type Props = {
  insight: HealthInsight | null;
  onClose: () => void;
  onNavigate: (href: string) => void;
  onOpenCentral?: () => void;
};

function tone(insight: HealthInsight) {
  return healthPriorityPresentation(insight).tone;
}

// VAULT_HEALTH_EXPLAINABILITY_V55
export function HealthInsightSheet({ insight, onClose, onNavigate, onOpenCentral }: Props) {
  const health=useOptionalHealthIntelligence();
  const dialogRef=useRef<HTMLElement>(null);
  const layerRef=useRef<HTMLDivElement>(null);
  useModalGuard({open:Boolean(insight),dialogRef,layerRef,onClose});
  if (!insight) return null;
  const evidence = insight.evidencias || [];
  const sources = insight.fontesInternas || [];
  const externalSources = insight.fontesExternas || [];
  const regulatory = summarizeRegulatorySources(externalSources);
  const coverage = insight.coberturaDias;
  const priority=healthPriorityPresentation(insight);
  const urgent=insight.urgencia==="alta"||insight.gravidadeSeguranca==="critica"||insight.gravidadeSeguranca==="importante";

  return (
    <div ref={layerRef} className="fixed inset-0 z-[140] isolate flex items-end bg-black/85 backdrop-blur-md" onClick={onClose}>
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="health-insight-title" onClick={(event) => event.stopPropagation()} className="max-h-[calc(92dvh-env(safe-area-inset-top,0px))] w-full overscroll-contain overflow-y-auto rounded-t-[30px] border-t border-surface-border bg-void shadow-[0_-24px_70px_rgba(0,0,0,.65)] px-4 pb-[calc(48px+env(safe-area-inset-bottom))] pt-4 sm:px-5">
        <div className="mx-auto max-w-2xl">
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-surface-border" />
          <div className="flex items-start gap-3">
            <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${tone(insight)}`}>{urgent ? <AlertTriangle size={19} /> : <BrainCircuit size={19} />}</div>
            <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className={`inline-flex rounded-full border px-2 py-1 text-[11px] font-semibold ${tone(insight)}`}>{priority.label}</span><span className="font-mono text-[11px] uppercase text-ink-muted">{insight.kind === "pattern" ? "Padrão longitudinal" : "Sinal de saúde"}</span></div><h2 id="health-insight-title" className="mt-2 break-words text-lg font-bold leading-snug">{insight.titulo}</h2></div>
            <button type="button" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-xl text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300" aria-label="Fechar"><X size={19} /></button>
          </div>
          <ClinicalSnapshotP6
            domain={insight.id.startsWith("quantidade-confirmada-")?"quantidade":urgent?"seguranca":"observacao"}
            summary={insight.mensagem} priority={priority.label}
            hasRegulatorySources={regulatory.sources.length>0}
            onOpenSafety={urgent?()=>onNavigate("/saude/plano-seguranca"):undefined}
            doseEvidence={insight.id.startsWith("quantidade-confirmada-")?{comparable:false}:undefined}/>
          <details className="mt-2 rounded-xl border border-surface-border/55 bg-void/20 px-3">
            <summary className="min-h-11 cursor-pointer content-center text-[11px] font-semibold text-ink-secondary">Ler explicação integral e contexto</summary>
            <p className="pb-3 text-xs leading-relaxed text-ink-muted">{insight.mensagem}</p>
          </details>
          {urgent&&insight.acaoSegura?<div className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.055] p-3"><div className="flex items-center gap-2 text-amber-200"><ShieldCheck size={15}/><p className="text-[11px] font-bold uppercase tracking-wide">Orientação segura</p></div><p className="mt-2 text-xs leading-relaxed text-ink-primary">{insight.acaoSegura}</p></div>:null}
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-y border-surface-border/70 py-3 text-[11px] text-ink-muted"><span>Confiança <strong className="capitalize text-ink-primary">{insight.confianca}</strong></span><span>Amostra <strong className="text-ink-primary">{insight.amostra}</strong></span><span>Período <strong className="text-ink-primary">{insight.periodoDias ? `${insight.periodoDias} ${insight.periodoDias === 1 ? "dia" : "dias"}` : "Atual"}</strong></span></div>
          {insight.comparacao && <div className="mt-3 rounded-2xl border border-surface-border p-3 text-xs text-ink-muted"><p>{insight.comparacao.janelaAnterior}: <strong>{insight.comparacao.valorAnterior}</strong></p><p className="mt-1">{insight.comparacao.janelaAtual}: <strong>{insight.comparacao.valorAtual}</strong></p><p className="mt-2 text-[11px]">{insight.comparacao.tendencia === "aumento" ? "Aumento nos registros" : insight.comparacao.tendencia === "queda" ? "Queda nos registros" : "Sem variação"}</p></div>}
          {insight.limitacaoSeguranca && <div className="mt-3 flex items-start gap-2 rounded-xl bg-void/25 p-3"><Info size={14} className="mt-0.5 shrink-0 text-ink-faint"/><div><p className="text-[11px] font-bold uppercase text-ink-muted">Limitações e segurança</p><p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{insight.limitacaoSeguranca}</p></div></div>}
          {coverage && <div className="mt-3 rounded-2xl border border-sky-400/15 bg-sky-400/[0.05] p-3"><div className="flex items-center gap-2 text-sky-300"><Database size={14} /><b className="text-[11px]">Cobertura observada</b></div><p className="mt-1 text-[11px] text-ink-muted">{coverage.observados} de {coverage.total} dias com evidência considerada.</p></div>}
          {evidence.length > 0 && <div className="mt-5"><p className="font-mono text-[11px] font-bold uppercase text-ink-muted">Por que o Vault mostrou isso?</p><div className="mt-2 space-y-2">{evidence.slice(0, 6).map((item, index) => <div key={`${item}-${index}`} className="rounded-2xl bg-void/30 px-3 py-2.5 text-[11px] leading-relaxed text-ink-muted">{item}</div>)}</div></div>}
          {insight.proveniencia?.length ? <div className="mt-3"><EvidenceReceiptM119 insight={insight}/>{health&&!health.isLoading&&!health.error&&health.insights.some(item=>item===insight)&&health.evaluatedAt?<p className="mt-2 text-[11px] text-ink-muted">Avaliação efetiva deste sinal: {new Date(health.evaluatedAt).toLocaleString("pt-BR")}. Não é a data de revisão da fonte.</p>:null}</div> : null}
          {sources.length > 0 && <div className="mt-4 rounded-2xl border border-surface-border bg-void/20 p-3"><div className="flex items-center gap-2"><ShieldCheck size={14} className="text-ice" /><b className="text-[11px]">Fontes internas</b></div><p className="mt-1 text-[11px] text-ink-muted">{sources.join(" · ")}</p></div>}
          {regulatory.sources.length>0?<details className="mt-3 rounded-xl border border-surface-border bg-void/20 p-3"><summary className="min-h-11 cursor-pointer content-center text-[11px] font-semibold text-ink-primary">Fontes regulatórias · {regulatory.current} atuais{regulatory.reviewDue?` · ${regulatory.reviewDue} a revisar`:""}</summary><ul className="mt-2 space-y-2">{regulatory.sources.map(({source,freshness})=><li key={source.url}><a href={source.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 rounded-lg border border-surface-border px-3 py-2 text-[11px] text-ice"><span className="min-w-0 flex-1"><strong className="block truncate">{source.autoridade}</strong><span className="mt-0.5 block text-ink-muted">{source.titulo}</span><span className={`mt-1 block text-[11px] ${freshness==="current"?"text-emerald-300":"text-amber-300"}`}>Revisada em {source.revisadoEm.split("-").reverse().join("/")} · {freshness==="current"?"vigência de revisão atual":"revisão editorial necessária"}</span></span><ExternalLink size={13} className="shrink-0"/></a></li>)}</ul></details>:null}
          {!urgent&&insight.acaoSegura?<div className="mt-4 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.05] p-3"><p className="font-mono text-[11px] uppercase text-emerald-300">Próximo passo seguro</p><p className="mt-1 text-[11px] text-ink-muted">{insight.acaoSegura}</p></div>:null}
          <div className="mt-5 grid gap-2 sm:grid-cols-2">
            {brainContextDestination(insight.link) && <button type="button" onClick={() => onNavigate(brainContextDestination(insight.link)!)} className="flex w-full items-center justify-between rounded-xl bg-ice px-4 py-3 text-sm font-bold text-void">Abrir contexto<ChevronRight size={17} /></button>}
            {onOpenCentral && <button type="button" onClick={onOpenCentral} className="flex w-full items-center justify-between rounded-xl border border-violet-400/25 px-4 py-3 text-sm font-semibold text-violet-300">Ver análise completa<ChevronRight size={17}/></button>}
          </div>
          <p className="mt-4 text-center text-[11px] text-ink-faint">O Vault organiza sinais do histórico registrado. Ele não diagnostica nem substitui avaliação profissional.</p>
        </div>
      </section>
    </div>
  );
}
