"use client";

import {BrainCircuit,ChevronDown,AlertTriangle, CalendarClock, CheckCircle2, ChevronRight, Database, ExternalLink, FileSearch, History, Layers3, Pill, HeartPulse, FileText, Package, Stethoscope, ShieldAlert, ShieldCheck, X} from "lucide-react";
import {brainV5IsSnoozed, brainV5Lane, brainV5Presentation, brainV5PriorityReason, brainV5RequiresAttention, formatSnoozeDate} from "@/lib/health-intelligence/brain-v5";
import type {BrainV5Alert, BrainV5Feedback} from "@/lib/health-intelligence/brain-v5";
import {useLayoutEffect,useRef,useState} from "react";
import {groupBrainRelations,groupBrainRelationCards,type BrainRelationGroup} from "@/lib/health-intelligence/brain-relation-groups";
import {ExperienceEntityIcon} from "@/components/saude/ExperienceEntityIcon";
import {createPortal} from "react-dom";
import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";
import {useModalGuard} from "@/hooks/useModalGuard";
import { brainContextDestination, type BrainEvidenceContext, type BrainProvenanceKind } from "@/lib/health-intelligence/brain-evidence-context";
const provenanceLabel: Record<BrainProvenanceKind, string> = { fato_registrado: "Registro vinculado", evidencia_documental: "Evidência documental", observacao_calculada: "Observação calculada", inferencia_sustentada: "Inferência sustentada", hipotese: "Hipótese", conhecimento_externo: "Conhecimento externo", evidencia_insuficiente: "Proveniência insuficiente" };
import {summarizeRegulatorySources} from "@/lib/health-intelligence/regulatory-evidence";

const relationalDestinations = {
  medicamento: { path: "/saude/medicamentos/detalhes", icon: Pill, tone: "text-ice" },
  medico: { path: "/saude/medicos/detalhes", icon: Stethoscope, tone: "text-sky-300" },
  farmacia: { path: "/saude/farmacias/detalhes", icon: Package, tone: "text-emerald-300" },
  tratamento: { path: "/saude/tratamentos/detalhes", icon: HeartPulse, tone: "text-violet-300" },
  consulta: { path: "/saude/consultas/detalhes", icon: CalendarClock, tone: "text-sky-300" },
  exame: { path: "/saude/exames/detalhes", icon: FileSearch, tone: "text-sky-300" },
  exam_order: { path: "/saude/exames/pedidos", icon: FileText, tone: "text-violet-300" },
  exam_session: { path: "/saude/exames/pedidos", icon: CalendarClock, tone: "text-sky-300" },
  exam_order_item: { path: "/saude/exames/pedidos", icon: FileSearch, tone: "text-violet-300" },
  cirurgia: { path: "/saude/cirurgias/detalhes", icon: HeartPulse, tone: "text-sky-300" },
  documento: { path: "/saude/documentos/detalhes", icon: FileText, tone: "text-sky-300" },
  retirada: { path: "/saude/retiradas/detalhes", icon: Package, tone: "text-amber-300" },
  renovacao: { path: "/saude/renovacao/detalhes", icon: CalendarClock, tone: "text-amber-300" },
  registro: { path: "/saude/registros/detalhes", icon: History, tone: "text-violet-300" },
} satisfies Partial<Record<BrainEvidenceContext["relations"][number]["kind"], {path: string; icon: typeof Pill; tone: string}>>;

function relationDestination(kind: BrainEvidenceContext["relations"][number]["kind"]) {
  return Object.hasOwn(relationalDestinations, kind)
    ? relationalDestinations[kind as keyof typeof relationalDestinations]
    : null;
}

const FEEDBACK: Array<[BrainV5Feedback, string]> = [
  ["useful", "Útil"], ["already_knew", "Já sabia"], ["not_relevant", "Não relevante"],
  ["review_later", "Revisar depois"], ["dismissed", "Dispensar"],
];

function formatDate(iso: string) {
  const date = new Date(iso);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString("pt-BR", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"})
    : "Data indisponível";
}

function formatEvidence(value: string) {
  return value.replace(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))/g, raw => {
    const date = new Date(raw);
    return Number.isFinite(date.getTime()) ? date.toLocaleString("pt-BR", {day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}) : raw;
  });
}

export function BrainV5DetailSheet({alert, evidenceContext, related=[], contextTitle, familyLabel, stateLabel, onClose, onContext, onFeedback, onSnooze, onReview, onSelectRelated, returnScope}: {
  alert: BrainV5Alert;
  evidenceContext?: BrainEvidenceContext | null;
  related?: BrainV5Alert[];
  contextTitle?: (alert: BrainV5Alert) => string;
  familyLabel: string;
  stateLabel: string;
  onClose: () => void;
  onContext: (href: string) => void;
  onFeedback: (value: BrainV5Feedback) => void;
  onSnooze: (days: number) => void;
  onReview: () => void;
  onSelectRelated?: (alert: BrainV5Alert) => void;
  returnScope?: string | null;
}) {
  const [showAllRelated,setShowAllRelated]=useState(false);
  const sheetRef=useRef<HTMLElement>(null);
  const layerRef=useRef<HTMLDivElement>(null);
  useModalGuard({open:true,dialogRef:sheetRef,layerRef,onClose});
  const [relationCategory,setRelationCategory]=useState<BrainRelationGroup>("medications");
  const [limits,setLimits]=useState<Partial<Record<BrainRelationGroup,number>>>({});
  const receiptKey=returnScope?JSON.stringify(["vault:brain-detail-return:v1",returnScope,alert.person_id,alert.key,alert.episode??1]):null;
  const viewKey=JSON.stringify([returnScope??null,alert.person_id,alert.key,alert.episode??1]);
  useLayoutEffect(()=>{
    if(!sheetRef.current)return;
    setLimits({});setShowAllRelated(false);setRelationCategory("medications");
    sheetRef.current.scrollTop=0;
    sheetRef.current.querySelectorAll<HTMLDetailsElement>("details[data-brain-disclosure]").forEach(node=>{node.open=false;});
    if(!receiptKey)return;
    try{
      const raw=sessionStorage.getItem(receiptKey);sessionStorage.removeItem(receiptKey);if(!raw)return;
      const saved=JSON.parse(raw);if(!Number.isFinite(saved.at)||saved.at>Date.now()||Date.now()-saved.at>30*60*1000)return;
      if(!Array.isArray(saved.open)||!Number.isFinite(saved.y)||saved.y<0||saved.y>1000000)return;
      const next:Partial<Record<BrainRelationGroup,number>>={};
      for(const key of ["professionals","treatments","medications","pharmacies","prescriptions","documents","other"] as const){const n=saved.limits?.[key];if(Number.isInteger(n)&&n>=8&&n<=10000)next[key]=n;}
      setLimits(next);setShowAllRelated(saved.showAllRelated===true);
      if(["professionals","treatments","medications","pharmacies","prescriptions","documents","other"].includes(saved.category))setRelationCategory(saved.category);
      const root=sheetRef.current;
      // Category and pagination are state updates; their DOM is not present
      // until the reconciled render. Restore disclosure after that commit.
      let scrollFrame=0;
      const frame=requestAnimationFrame(()=>{
        root.querySelectorAll<HTMLDetailsElement>("details[data-brain-disclosure]").forEach(node=>{node.open=saved.open.includes(node.dataset.brainDisclosure);});
        scrollFrame=requestAnimationFrame(()=>{root.scrollTop=saved.y;});
      });
      return ()=>{cancelAnimationFrame(frame);if(scrollFrame)cancelAnimationFrame(scrollFrame);};
    }catch{/* optional UI state */}
  },[receiptKey,viewKey]);
  const navigate=(href:string)=>{
    if(receiptKey&&sheetRef.current){try{const root=sheetRef.current;sessionStorage.setItem(receiptKey,JSON.stringify({at:Date.now(),y:root.scrollTop,open:Array.from(root.querySelectorAll<HTMLDetailsElement>("details[data-brain-disclosure][open]")).map(node=>node.dataset.brainDisclosure),limits,showAllRelated,category:activeRelationCategory}));}catch{/* navigation remains available */}}
    onContext(href);
  };
  const groupedRelations=groupBrainRelationCards(groupBrainRelations(evidenceContext?.relations??[])).sort((a,b)=>Number(b.key==="medications")-Number(a.key==="medications"));
  const activeRelationCategory=groupedRelations.some(g=>g.key===relationCategory)?relationCategory:groupedRelations[0]?.key;
  const presentation = brainV5Presentation(alert);
  const urgent = brainV5RequiresAttention(alert);
  const canDefer = !urgent && alert.state !== "resolved" &&
    !["critica", "importante", "atencao"].includes(alert.snapshot.gravidade_seguranca ?? "");
  const canReview = canDefer && !alert.reviewed_at;
  const PriorityIcon = BrainCircuit;
  const lane = brainV5Lane(alert);
  const laneLabel = {now:"Agora",next:"Próximos dias",follow_up:"Acompanhar",review_data:"Revisar dados"}[lane];
  const evidenceLabel = {strong:"Forte",moderate:"Moderada",limited:"Limitada"}[alert.evidence_quality ?? "limited"];
  const actionLabel = {direct:"Ação disponível",guided:"Ação orientada",observe:"Somente acompanhar"}[alert.actionability ?? "observe"];
  const factors = alert.priority_factors;
  const comparison = alert.snapshot.comparacao;
  const sosComparison = Boolean(comparison && alert.snapshot.categoria==="uso_sos" && Number.isInteger(comparison.valorAnterior) && Number.isInteger(comparison.valorAtual) && comparison.valorAnterior>=0 && comparison.valorAtual>=0);
  const medicines = groupedRelations.find(group=>group.key==="medications")?.items.map(card=>card.entity)??[];
  const association = medicines.length > 1;
  const regulatory = summarizeRegulatorySources(alert.snapshot.fontes_externas);

  if(typeof document==="undefined")return null;
  return createPortal(
    <div ref={layerRef} className="fixed inset-0 z-[90] flex items-end justify-center bg-black/75 backdrop-blur-md" onClick={onClose}>
      <section ref={sheetRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="brain-detail-title" className="max-h-[calc(94dvh-env(safe-area-inset-top,0px))] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-t-[30px] border border-surface-border/80 bg-surface pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl sm:rounded-[28px]" onClick={event => event.stopPropagation()}>
        <header className="sticky top-0 z-10 border-b border-surface-border/50 bg-gradient-to-b from-surface-raised/75 to-surface/95 px-4 pb-4 pt-4 backdrop-blur-xl sm:px-5">
          <div aria-hidden="true" className="mx-auto mb-3 h-1 w-9 rounded-full bg-ink-muted/45"/>
          <div className="flex items-center gap-3">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${"border-violet-400/25 bg-violet-400/10 text-violet-300"}`}><PriorityIcon size={20}/></span>
            <div className="min-w-0 flex-1">
              <h2 id="brain-detail-title" className="break-words font-display text-xl font-semibold text-ink-primary">{comparison && medicines.length === 1 ? medicines[0].label : alert.snapshot.titulo}</h2><p className="mt-1 text-xs"><span className={presentation.tone.split(" ").at(-1)}>{presentation.label}</span></p>
            </div>
            <button type="button" aria-label="Fechar detalhe" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-surface-border bg-surface-raised/50 text-ink-primary transition-colors hover:bg-surface-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice" onClick={onClose}><X size={19}/></button>
          </div>
        </header>

        <div className="space-y-3 px-4 pt-4 sm:px-5">
          {comparison && medicines.length === 1 && <p className="text-xl font-semibold leading-snug text-ink-primary">{alert.snapshot.titulo}</p>}
          {association && <p className="text-sm font-medium text-ink-secondary">{medicines.length} medicamentos envolvidos · consulte as relações abaixo.</p>}
          {comparison && <section aria-label="Comparação entre períodos" className="rounded-2xl border border-surface-border/70 bg-void/40 p-3.5">
            <h3 className="text-sm font-medium text-ink-muted">{sosComparison?"Tomadas registradas por período":"Comparação documentada entre períodos"}</h3>
            <div className="mt-3 grid grid-cols-2 gap-4">
              {[
                {label: comparison.janelaAnterior, value: comparison.valorAnterior, tone: "bg-ink-muted"},
                {label: comparison.janelaAtual, value: comparison.valorAtual, tone: "bg-coral"},
              ].map(({label, value, tone}, index) => <div key={index} className="min-w-0">
                <p className="break-words text-xs text-ink-muted">{label}</p>
                <p className={`my-2 text-2xl font-semibold tabular-nums ${index===1?"text-coral":"text-ink-primary"}`}>{Number.isFinite(value)?value:"Não informado"}</p>
                {Number.isFinite(value)&&value>=0&&Number.isFinite(comparison.valorAnterior)&&Number.isFinite(comparison.valorAtual)&&comparison.valorAnterior>=0&&comparison.valorAtual>=0&&<div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-surface-border">
                  <div className={`h-full rounded-full ${tone}`} style={{width: `${100 * value / Math.max(1, comparison.valorAnterior, comparison.valorAtual)}%`}}/>
                </div>}
              </div>)}
            </div>
            {alert.snapshot.cobertura_dias && <p className="mt-4 border-t border-surface-border pt-3 text-xs text-ink-muted">
              {sosComparison?"Dias com uso registrado":"Cobertura documentada (dias)"} · {alert.snapshot.cobertura_dias.observados}/{alert.snapshot.cobertura_dias.total}
              {sosComparison && <span className="mt-2 block">{comparison.valorAnterior + comparison.valorAtual} registros analisados</span>}
            </p>}
          </section>}
          {!sosComparison && <section className={`rounded-2xl border p-4 ${urgent ? "border-rose-400/20 bg-rose-400/[.035]" : "border-surface-border/60 bg-black/10"}`}>
            <p className="text-sm leading-relaxed text-ink-primary">{alert.snapshot.mensagem}</p>
            {urgent?<p className="mt-2 flex items-center gap-2 text-[11px] font-semibold text-rose-200"><ShieldAlert size={13}/>Risco potencial identificado nos registros — não confirma um evento clínico.</p>:null}
          </section>}
          {alert.snapshot.acao_segura && <section aria-label="Orientação segura" className="flex gap-3 rounded-[22px] border border-amber-400/25 bg-amber-400/[.07] p-4">
            <AlertTriangle size={19} className="mt-0.5 shrink-0 text-amber-300"/>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-amber-200">Próximo passo seguro</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-primary">{alert.snapshot.acao_segura}</p>
            </div>
          </section>}

          {groupedRelations.length>0&&<section className="space-y-2 rounded-2xl border border-surface-border bg-surface-raised/40 p-3" aria-label="Relações com seu cuidado">
            <h3 className="text-sm font-semibold text-ink-primary">Relações com seu cuidado</h3>
            <p className="text-xs text-ink-muted">{groupedRelations.reduce((n,g)=>n+g.items.length,0)} vínculos confirmados no contexto atual</p>
            <div className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3" role="group" aria-label="Categorias de relações">
              {groupedRelations.map(group=>{
                const GroupIcon=group.key==="professionals"?Stethoscope:group.key==="treatments"?HeartPulse:group.key==="medications"?Pill:group.key==="pharmacies"?Package:group.key==="prescriptions"?CalendarClock:group.key==="documents"?FileText:Layers3;
                const tone=group.key==="medications"||group.key==="pharmacies"?"text-emerald-300":group.key==="treatments"?"text-violet-300":group.key==="prescriptions"?"text-amber-300":"text-sky-300";
                const active=activeRelationCategory===group.key;
                return <button key={group.key} type="button" aria-pressed={active} data-brain-relation-category={group.key} onClick={()=>setRelationCategory(group.key)} className={`flex min-h-20 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${active?"border-ice/50 bg-ice/10":"border-surface-border bg-surface"}`}><GroupIcon size={19} className={tone}/><span className="break-words text-xs font-semibold">{group.label}</span><span className="text-xs tabular-nums text-ink-muted">{group.items.length}</span></button>;
              })}
            </div>
            {groupedRelations.filter(group=>group.key===activeRelationCategory).map(group=>{
              const limit=limits[group.key]??8;
              return <section key={group.key} aria-label={group.label} data-brain-relation-panel={group.key} className="rounded-xl border border-surface-border/60 bg-surface">
                <ul className="divide-y divide-surface-border/60 border-t border-surface-border/60 px-3">
                  {group.items.slice(0,limit).map(({entity,references})=>{
                    const destination=relationDestination(entity.kind);
                    const href=brainContextDestination(entity.href??(destination?`${destination.path}?id=${encodeURIComponent(entity.id)}`:undefined));
                    const Icon=destination?.icon??Layers3;
                    const identity=entity.kind==="medicamento"?"medication":entity.kind==="tratamento"?"treatment":entity.kind==="medico"?"professional":entity.kind==="farmacia"?"pharmacy":null;
                    const content=<>{identity?<ExperienceEntityIcon item={{key:entity.id,category:"registros",state:"atual",label:entity.label,provenance:"Relação comprovada",href:href||"/inteligencia/alertas",priority:0,identity:{kind:identity,id:entity.id}}} fallbackIcon={Icon} fallbackTone={destination?.tone??"text-ink-secondary"}/>:<Icon size={18} className={`shrink-0 ${destination?.tone??"text-ink-secondary"}`}/>}<span className="min-w-0 flex-1 break-words text-sm"><span className="block font-semibold">{entity.label}</span>{entity.description&&<span className="block text-xs text-ink-muted">{entity.description}</span>}</span>{href&&<ChevronRight size={15} className="shrink-0 text-ink-muted"/>}</>;
                    const cls="flex min-h-12 w-full items-center gap-3 py-2.5 text-left";
                    const entityKey=JSON.stringify([entity.kind,entity.id]);
                    return <li key={entityKey}>{href?<button type="button" onClick={()=>navigate(href)} className={cls+" focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"}>{content}</button>:<div className={cls}>{content}</div>}
                      {references.length>1&&<details data-brain-disclosure={"relation:"+entityKey} className="mb-2 rounded-xl border border-surface-border/50 px-2">
                        <summary className="min-h-11 cursor-pointer py-3 text-xs font-semibold text-ink-secondary">{references.length} referências de evidência</summary>
                        <ul className="divide-y divide-surface-border/40">
                          {references.map((reference,index)=>{
                            const referenceHref=brainContextDestination(reference.href);
                            const detail=<span className="min-w-0 flex-1 break-words"><span className="block font-semibold">{reference.label}</span>{reference.description&&<span className="block text-ink-muted">{reference.description}</span>}</span>;
                            return <li key={JSON.stringify([reference.revision??null,reference.digest??null,index])}>{referenceHref?<button type="button" onClick={()=>navigate(referenceHref)} className="flex min-h-11 w-full items-center gap-2 py-2 text-left text-xs">{detail}<ChevronRight size={14} aria-hidden="true"/></button>:<div className="flex min-h-11 items-center gap-2 py-2 text-xs">{detail}</div>}</li>;
                          })}
                        </ul>
                      </details>}
                    </li>;
                  })}
                </ul>
                {group.items.length>limit&&<button type="button" onClick={()=>setLimits(old=>({...old,[group.key]:limit+8}))} className="min-h-11 w-full border-t border-surface-border/60 px-3 text-xs font-semibold text-ice">Mostrar mais relações ({group.items.length-limit})</button>}
              </section>;
            })}
          </section>}
          {medicines.length===1&&<button type="button" onClick={()=>navigate(`/saude/medicamentos/historico?id=${encodeURIComponent(medicines[0].id)}`)} className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-surface-border bg-surface-raised px-3 text-left text-sm"><History size={18} className="text-violet-300"/><span className="flex-1">Histórico do medicamento</span><ChevronRight size={16}/></button>}
          {evidenceContext && alert.insight_id && <button type="button"
            onClick={()=>navigate(`/saude/relatorios?${new URLSearchParams({ insight: alert.insight_id, person: alert.person_id, episode: String(alert.episode || 1) })}`)}
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ice p-3 text-sm font-semibold text-void">
            <FileText aria-hidden="true" size={18}/>Preparar resumo para consulta
          </button>}
          <details data-brain-disclosure="episode-history" className="group rounded-2xl border border-violet-400/20 p-3">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold"><History size={18} className="text-violet-300"/><span className="min-w-0 flex-1">Histórico do episódio<span className="block text-xs font-normal text-ink-muted">O que mudou desde o início</span></span><ChevronDown size={16} className="group-open:rotate-180"/></summary>
            <p className="mt-2 text-xs text-ink-muted">Primeira detecção: {formatDate(alert.episode_started_at??alert.first_detected_at)}</p>
            {!alert.episode_material_changes?.length&&<p className="mt-2 text-xs text-ink-muted">Nenhuma mudança material adicional registrada neste episódio.</p>}
            <ol className="mt-3 space-y-3">
              {(alert.episode_material_changes??[]).map((change,index)=><li key={`${change.at}-${index}`} className="border-l border-surface-border pl-3 text-sm">
                <p className="text-xs text-ink-muted">{formatDate(change.at)}</p>
                <p className="mt-1 break-words">{change.snapshot.mensagem}</p>
                <ul className="mt-2 space-y-1 text-xs text-ink-muted">{change.snapshot.evidencias.map((evidence,i)=><li key={i}>{formatEvidence(evidence)}</li>)}</ul>
              </li>)}
            </ol>
            <p className="mt-3 text-xs text-ink-muted">Acompanhamento documentado pelo Brain; não representa novas ocorrências clínicas.</p>
          </details>
          <details data-brain-disclosure="evidence" className="group space-y-3 rounded-2xl border border-sky-300/20 p-3">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold"><Database size={18} className="text-sky-300"/><span className="flex-1">Evidências e metodologia<span className="block text-xs font-normal text-ink-muted">Fontes, cobertura e limitações</span></span><ChevronDown size={16} className="group-open:rotate-180"/></summary>
            <p className="mt-2 text-xs text-ink-muted">{familyLabel} · {stateLabel}</p>
          {!!evidenceContext?.occurrences?.length && <details data-brain-disclosure="occurrences" className="group rounded-[20px] border border-surface-border bg-surface-raised p-3">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold"><History size={18} className="text-violet-300"/>Ocorrências relacionadas<ChevronDown size={16} className="ml-auto group-open:rotate-180"/></summary>
            <ol className="mt-3 border-l border-violet-400/25 pl-3">
              {evidenceContext.occurrences.map(item=><li key={item.id}>
                <button type="button" className="flex min-h-11 w-full items-center gap-3 py-2 text-left"
                  onClick={()=>navigate(`/saude/medicamentos/historico?${new URLSearchParams({id:item.medicationId,day:item.date})}`)}>
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-sm font-semibold">{item.label}</span>
                    <span className="block text-xs text-ink-muted"><time dateTime={item.at}>{formatEvidence(item.at)}</time> · {item.detail}</span>
                  </span>
                  <ChevronRight aria-hidden="true" size={16} className="shrink-0 text-ink-muted"/>
                </button>
              </li>)}
            </ol>
          </details>}

            {sosComparison && <p className="mt-2 text-sm leading-relaxed text-ink-muted">{alert.snapshot.mensagem}</p>}
            <div className="mt-3 space-y-2">{alert.snapshot.evidencias.length ? alert.snapshot.evidencias.map(evidence => <p key={evidence} className="flex gap-2 text-xs leading-relaxed text-ink-muted"><span className="text-violet-300">•</span><span>{formatEvidence(evidence)}</span></p>) : <p className="text-xs text-ink-muted">Esta regra não forneceu evidências textuais adicionais.</p>}</div>
            <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-surface-border/50 bg-surface-border/50 text-[11px] text-ink-muted"><span className="bg-surface p-2.5">Confiança <strong className="block capitalize text-ink-primary">{alert.snapshot.confianca}</strong></span><span className="bg-surface p-2.5">Amostra <strong className="block text-ink-primary">{alert.snapshot.amostra}</strong></span><span className="bg-surface p-2.5">Primeira detecção<strong className="block text-ink-primary">{evidenceContext ? (evidenceContext.temporal.firstDetectionAt ? formatDate(evidenceContext.temporal.firstDetectionAt) : "Data indisponível") : formatDate(alert.first_detected_at)}</strong></span><span className="bg-surface p-2.5">Última mudança<strong className="block text-ink-primary">{evidenceContext ? (evidenceContext.temporal.materialChangeAt ? formatDate(evidenceContext.temporal.materialChangeAt) : "Data indisponível") : formatDate(alert.last_detected_at)}</strong></span></div>
            <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">{alert.occurrences} {alert.occurrences===1?'atualização':'atualizações'} da análise · episódio {alert.episode || 1}{alert.snapshot.periodo_dias ? ` · janela de ${alert.snapshot.periodo_dias} ${alert.snapshot.periodo_dias===1?'dia':'dias'}` : ""}. Atualizações não representam novas ocorrências clínicas.</p>
          <section aria-label="Como o Brain priorizou" className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-surface-border/70 bg-surface-border/50 text-[11px] leading-snug text-ink-muted"><span className="min-w-0 break-words bg-surface p-3.5">Momento<strong className="mt-1 block text-ink-primary">{laneLabel}</strong></span><span className="min-w-0 break-words bg-surface p-3.5">Evidência<strong className="mt-1 block text-ink-primary">{evidenceLabel}</strong></span><span className="min-w-0 break-words bg-surface p-3.5">Utilidade<strong className="mt-1 block text-ink-primary">{actionLabel}</strong></span></section>
          <p className="rounded-xl border border-surface-border/50 bg-black/10 px-3 py-2 text-[11px] leading-relaxed text-ink-muted"><strong className="text-ink-primary">Por que está nesta posição:</strong> {brainV5PriorityReason(alert)}. Sua resposta altera a ordem sem apagar a evidência.</p>
          {factors&&<details data-brain-disclosure="priority-factors" className="group rounded-2xl border border-surface-border/60 bg-black/5 p-4"><summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 text-xs font-bold"><Database size={15} className="text-violet-300"/>Como a prioridade foi calculada<span className="ml-auto font-mono text-[11px] text-violet-300">{factors.total} pontos</span></summary><div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-ink-muted"><span className="rounded-xl bg-surface p-2.5">Gravidade<strong className="block text-ink-primary">+{factors.severity}</strong></span><span className="rounded-xl bg-surface p-2.5">Urgência<strong className="block text-ink-primary">+{factors.urgency}</strong></span><span className="rounded-xl bg-surface p-2.5">Evidência<strong className="block text-ink-primary">+{factors.evidence}</strong></span><span className="rounded-xl bg-surface p-2.5">Ação possível<strong className="block text-ink-primary">+{factors.actionability}</strong></span>{factors.dataQualityPenalty>0&&<span className="col-span-2 rounded-xl border border-amber-400/15 bg-amber-400/[.04] p-2.5">Penalidade por dados limitados<strong className="block text-amber-300">−{factors.dataQualityPenalty}</strong></span>}</div><p className="mt-3 text-[11px] leading-relaxed text-ink-faint">A pontuação organiza a fila; não mede risco médico nem probabilidade de diagnóstico.</p></details>}
          </details>

          {evidenceContext && <details data-brain-disclosure="analysis-context" className="rounded-2xl border border-surface-border/60 p-4">
            <summary className="min-h-8 cursor-pointer text-sm font-bold">Contexto e atualidade da análise</summary>
            <div className="mt-3 space-y-2 text-xs leading-relaxed text-ink-muted">
              {evidenceContext.analysisAgeDays === null
                ? <p>Data da última mudança indisponível para comparação.</p>
                : evidenceContext.analysisAgeDays > 30
                  ? <p>Última mudança da análise há mais de 30 dias. Confira a janela e as fontes antes de usar o contexto.</p>
                  : <p>A data indica quando a análise mudou. O horário dos registros continua nas evidências.</p>}
              {evidenceContext.windowDays === null
                ? <p>Janela de evidência não registrada.</p>
                : <p>Janela informada pelo produtor: {evidenceContext.windowDays} {evidenceContext.windowDays === 1 ? "dia" : "dias"}.</p>}
              <p>Última reavaliação do sinal no contexto atual: {evidenceContext?.temporal.lastEvaluationAt?formatDate(evidenceContext.temporal.lastEvaluationAt):"não disponível"}. Data do acontecimento e data de registro não informadas nesta análise. A reavaliação do Brain não confirma revisão clínica ou atualização da fonte externa.</p>
              {evidenceContext.lifecycle.recurringEpisode && <p>Sinal reapresentado no histórico do Brain; não comprova recorrência clínica.</p>}
              {evidenceContext.lifecycle.ledgerState === "resolved" && <p>Encerrado no Brain; não comprova resolução clínica. {evidenceContext.lifecycle.closureReason==="user_marked"?"Encerramento marcado pelo usuário.":evidenceContext.lifecycle.closureReason==="not_reported"?"Sinal não reapresentado na coleta completa.":evidenceContext.lifecycle.closureReason==="dose_episode_not_reported"?"Sinal não reapresentado na coleta de episódios de dose.":"Origem do encerramento não registrada."}</p>}
              {evidenceContext.unresolvedReferences > 0 && <p>{evidenceContext.unresolvedReferences} referência(s) sem vínculo confirmado no contexto atual.</p>}
              <ul aria-label="Proveniência da evidência" className="space-y-2">{evidenceContext.provenance.map((item,index)=><li key={index} className="break-words"><strong className="text-ink-primary">{provenanceLabel[item.kind]}</strong> · {item.label}<p>{item.authority} · {item.limitation}</p>{item.window && <p>Janela registrada: {item.window.from} a {item.window.to}.</p>}{item.origin==="external_reference" && <p>Revisão da fonte: {item.sourceReviewDate ?? "não comprovada"}.</p>}</li>)}</ul>
              {evidenceContext.action && <p><strong className="text-ink-primary">Contexto acionável:</strong> {evidenceContext.action.reason} · {evidenceContext.action.authority}. {evidenceContext.action.limitation}</p>}
              {evidenceContext.limitations === "insufficient" && <p>Os dados disponíveis são insuficientes para confirmar a observação.</p>}
            </div>
          </details>}
          {alert.snapshot.limitacao_seguranca && <section className="rounded-2xl border border-amber-400/20 bg-amber-400/[.05] p-4"><h3 className="flex items-center gap-2 text-xs font-bold text-amber-300"><ShieldCheck size={15}/>Limitações e segurança</h3><p className="mt-2 text-xs leading-relaxed text-ink-muted">{alert.snapshot.limitacao_seguranca}</p></section>}
          {regulatory.sources.length > 0 && <details data-brain-disclosure="regulatory" className="group rounded-2xl border border-surface-border/60 p-4"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-xs font-bold"><Database size={15} className="text-ice"/>Fontes regulatórias revisadas<span className="ml-auto text-ink-faint">{regulatory.current} atuais{regulatory.reviewDue?` · ${regulatory.reviewDue} revisar`:""}</span></summary><div className="border-t border-surface-border/50 pt-2">{regulatory.sources.map(({source,freshness}) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-start gap-2 py-2 text-xs leading-relaxed text-ice"><ExternalLink size={12} className="mt-0.5 shrink-0"/><span>{source.autoridade} · {source.titulo}<small className={`mt-1 block text-[11px] ${freshness==="current"?"text-emerald-300":"text-amber-300"}`}>Revisada em {source.revisadoEm.split("-").reverse().join("/")} · {freshness==="current"?"atual":"revisão necessária"}</small></span></a>)}</div></details>}


          {related.length > 0 && <section className="rounded-2xl border border-violet-400/15 bg-violet-400/[.035] p-4"><div className="flex items-center gap-2"><Layers3 size={15} className="text-violet-300"/><h3 className="text-sm font-bold">Sinais da mesma jornada</h3><span className="ml-auto rounded-full bg-violet-400/10 px-2 py-1 text-[11px] font-bold text-violet-300">{related.length}</span></div><p className="mt-1 text-xs leading-relaxed text-ink-muted">O Brain agrupou sinais do mesmo contexto para reduzir repetição. Continuam auditáveis separadamente; cada evidência permanece disponível para consulta.</p><div className="mt-3 space-y-2">{(showAllRelated?related:related.slice(0,3)).map(item=><button type="button" key={item.key} onClick={()=>onSelectRelated?.(item)} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-surface-border/50 bg-surface/70 p-3 text-left"><span className="min-w-0 flex-1"><strong className="block line-clamp-1 text-xs text-ink-primary">{contextTitle?.(item)??item.snapshot.titulo}</strong><span className="mt-0.5 block line-clamp-1 text-[11px] text-ink-muted">{brainV5PriorityReason(item)}</span></span><ChevronRight size={14} className="shrink-0 text-violet-300"/></button>)}{related.length>3&&<button type="button" onClick={()=>setShowAllRelated(value=>!value)} className="min-h-11 w-full rounded-xl border border-violet-400/20 px-3 text-xs font-semibold text-violet-300">{showAllRelated?"Mostrar menos":`Ver mais ${related.length-3} sinais`}</button>}</div></section>}

          {!!alert.previous_episodes?.length && <details data-brain-disclosure="previous-episodes" className="rounded-2xl border border-surface-border p-4">
            <summary className="cursor-pointer font-semibold">Episódios anteriores</summary>
            <ol className="mt-3 space-y-4">
              {alert.previous_episodes.map(episode => <li key={episode.episode} className="border-l border-surface-border pl-3 text-sm">
                <p className="font-semibold">{episode.final_snapshot.titulo}</p>
                <p className="text-xs text-ink-muted">Encerrado em {formatDate(episode.closed_at)}</p>
                <p className="mt-2">{episode.final_snapshot.mensagem}</p>
                {episode.initial_snapshot && <p className="mt-2 text-xs text-ink-muted">Observação inicial · {episode.initial_snapshot.mensagem}</p>}
                {!!episode.material_changes?.length && <ol className="mt-3 space-y-2 text-xs text-ink-muted">
                  {episode.material_changes.map((change,index)=><li key={`${change.at}-${index}`}><p>{formatDate(change.at)}</p><p className="break-words">{change.snapshot.mensagem}</p><ul className="mt-1 space-y-1">{change.snapshot.evidencias.map((evidence,i)=><li key={i}>{formatEvidence(evidence)}</li>)}</ul></li>)}
                </ol>}
                <ul className="mt-2 space-y-1 text-xs text-ink-muted">
                  {[...new Set([...(episode.initial_snapshot?.evidencias ?? []), ...episode.final_snapshot.evidencias])].map(evidence => <li key={evidence}>{formatEvidence(evidence)}</li>)}
                </ul>
              </li>)}
            </ol>
          </details>}
          {canDefer && <section className="rounded-2xl border border-surface-border/60 p-4"><div className="flex items-center gap-2"><CalendarClock size={15} className="text-amber-300"/><h3 className="text-sm font-bold">Retomar no momento certo</h3></div><p className="mt-1 text-[11px] leading-relaxed text-ink-muted">Sai das prioridades da Home e Hoje, mas permanece na memória e volta automaticamente. Uma mudança importante reabre antes do prazo.</p>{brainV5IsSnoozed(alert)&&<p className="mt-2 text-xs font-semibold text-amber-300">Programado para {formatSnoozeDate(alert.snoozed_until!)}</p>}<div className="mt-3 grid grid-cols-3 gap-2">{[[1,"Amanhã"],[7,"7 dias"],[30,"30 dias"]].map(([days,label])=><button type="button" key={days} onClick={()=>onSnooze(Number(days))} className="min-h-11 rounded-xl border border-amber-400/20 bg-amber-400/[.04] px-2 text-[11px] font-semibold text-amber-200">{label}</button>)}</div></section>}

          {canDefer && <section><p className="mb-2 text-[11px] font-bold uppercase tracking-[.14em] text-ink-faint">Esta observação foi útil?</p><div className="flex flex-wrap gap-2">{FEEDBACK.filter(([value])=>value!=="review_later").map(([value, label]) => <button type="button" key={value} onClick={() => onFeedback(value)} className={`rounded-full border px-3 py-2 text-[11px] ${alert.feedback === value ? "border-violet-400/40 bg-violet-400/10 text-violet-300" : "border-surface-border text-ink-muted"}`}>{label}</button>)}</div></section>}
          <div className="grid gap-2">
            {brainContextDestination(alert.snapshot.link) && <button type="button" onClick={()=>navigate(brainContextDestination(alert.snapshot.link)!)} className="min-h-11 rounded-2xl bg-ice p-3 text-sm font-bold text-void">Abrir contexto</button>}
            {canReview && <button type="button" onClick={onReview} className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-surface-border p-3 text-sm"><CheckCircle2 size={16} className="text-violet-300"/>Registrar que revisei</button>}
            {!canDefer&&alert.state!=="resolved"&&<p className="rounded-xl border border-surface-border p-3 text-xs leading-relaxed text-ink-muted">Esta análise permanece em acompanhamento conforme as evidências. Consultar ou ler uma comunicação não encerra a condição.</p>}
            {alert.reviewed_at && <p className="text-center text-xs text-ink-muted">Revisão registrada como informação documental. O Brain continua avaliando novas evidências.</p>}
          </div>
          <p className="text-xs leading-relaxed text-ink-muted">Observação baseada nos registros disponíveis. Não constitui diagnóstico ou orientação de dose.</p>
        </div>
      </section>
    </div>,document.body
  );
}
