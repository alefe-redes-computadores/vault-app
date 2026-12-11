"use client";
import dynamic from "next/dynamic";
import { ClinicalDisclosure } from "@/components/saude/ClinicalDisclosure";
import { BrainFeatureDiscovery } from "@/components/health-intelligence/BrainFeatureDiscovery";
import { BrainAttentionOverview } from "@/components/health-intelligence/BrainAttentionOverview";
import {Compass} from "lucide-react";
import { withReturnTarget } from "@/lib/navigation/return-context";
import { BRAIN_NAME } from "@/lib/health-intelligence/version";
import {requestVaultContextSearch} from "@/lib/navigation/vault-context-search";
import {Search as ContextSearchIcon} from "lucide-react";
// VAULT_INTELLIGENCE_COMPACT_V70
// Mais -> Central de atenção -> Saúde longitudinal.

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, BrainCircuit, ChevronLeft, ChevronRight, CircleCheck, CreditCard, Database, FileText, KeyRound, Landmark, ShieldCheck, WalletCards } from "lucide-react";
import { ExperienceContextPanel } from "@/components/saude/ExperienceContextPanel";
import { ClinicalEpisodePulseP4 } from "@/components/home/ClinicalEpisodePulseP4";
import { PageTransition } from "@/components/PageTransition";
import { VaultInsightSheet } from "@/components/vault-intelligence/VaultInsightSheet";
import { HealthInsightSheet } from "@/components/vault-intelligence/HealthInsightSheet";
import { useSharedHealthIntelligence as useHealthIntelligence } from "@/contexts/HealthIntelligenceContext";
import type { HealthInsight } from "@/lib/health-insights";
import { useVaultIntelligence } from "@/hooks/useVaultIntelligence";
import type { VaultGeneralInsight, VaultInsightKind } from "@/lib/vault-intelligence/types";
import { useReturnContext } from "@/hooks/useReturnContext";
import {useAuth} from "@/hooks/useAuth";
import {useActivePersonId} from "@/hooks/useActivePersonId";
import { CareForecastAgenda } from "@/components/saude/CareForecastAgenda";
import { BrainCarePlan } from "@/components/health-intelligence/BrainCarePlan";
import { BrainNextStep } from "@/components/health-intelligence/BrainNextStep";
import { BrainActiveProbeCard } from "@/components/health-intelligence/BrainActiveProbeCard";
import { BrainEvidenceWindowCI360 } from "@/components/health-intelligence/BrainEvidenceWindowCI360";
import { BrainSafetyEvidenceCI360 } from "@/components/health-intelligence/BrainSafetyEvidenceCI360";
import { BrainDocumentaryEvidenceXIX } from "@/components/health-intelligence/BrainDocumentaryEvidenceXIX";
import { BrainLongitudinalCI360 } from "@/components/health-intelligence/BrainLongitudinalCI360";
const DoseEvidenceBrief = dynamic(() => import("@/components/saude/DoseEvidenceBrief").then(module => module.DoseEvidenceBrief), { loading: () => <p role="status" className="p-3 text-xs text-ink-muted">Carregando análise…</p> });
const CareAccessBrief = dynamic(() => import("@/components/saude/CareAccessBrief").then(module => module.CareAccessBrief), { loading: () => <p role="status" className="p-3 text-xs text-ink-muted">Carregando análise…</p> });
const UpcomingDoseAgenda = dynamic(() => import("@/components/saude/UpcomingDoseAgenda").then(module => module.UpcomingDoseAgenda), { loading: () => <p role="status" className="p-3 text-xs text-ink-muted">Carregando análise…</p> });
const PrescriptionPlanningBrief = dynamic(() => import("@/components/saude/PrescriptionPlanningBrief").then(module => module.PrescriptionPlanningBrief), { loading: () => <p role="status" className="p-3 text-xs text-ink-muted">Carregando análise…</p> });
const CareFinancialOutlook = dynamic(() => import("@/components/saude/CareFinancialOutlook").then(module => module.CareFinancialOutlook), { loading: () => <p role="status" className="p-3 text-xs text-ink-muted">Carregando análise…</p> });
import { ClinicalSectionNav } from "@/components/saude/ClinicalSectionNav";
import { CareRelationshipRoutes } from "@/components/saude/CareRelationshipRoutes";
import { CareJourney360 } from "@/components/saude/CareJourney360";

const kindMeta: Record<VaultInsightKind, { label: string; classes: string }> = {
  attention: { label: "Atenção", classes: "border-amber-400/25 bg-amber-400/10 text-amber-300" },
  security: { label: "Proteção", classes: "border-violet-400/25 bg-violet-400/10 text-violet-300" },
  data_quality: { label: "Qualidade", classes: "border-rose-400/25 bg-rose-400/10 text-rose-300" },
  organization: { label: "Organização", classes: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300" },
  financial: { label: "Financeiro", classes: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300" },
};

export default function VaultIntelligencePage() {
  const router = useRouter();
  const {user}=useAuth(),{activePersonId}=useActivePersonId();
  const { backTarget, preserveReturn } = useReturnContext("/mais");
  const intelligence = useVaultIntelligence();
  const health = useHealthIntelligence({ includeAudit: false });
  const [selected, setSelected] = useState<VaultGeneralInsight | null>(null);
  const selectionScope=health.context?.userId&&health.context?.personId?JSON.stringify([health.context.userId,health.context.personId]):null;
  const [selection,setSelection]=useState<{scope:string;insight:HealthInsight}|null>(null);
  const selectedHealth=selectionScope&&selection?.scope===selectionScope?selection.insight:null;
  const setSelectedHealth=(insight:HealthInsight|null)=>setSelection(insight&&selectionScope?{scope:selectionScope,insight}:null);
  useEffect(()=>{setSelection(null);},[selectionScope]);
  const [expiredInsightNotice, setExpiredInsightNotice] = useState(false);
  const openedNotificationInsightRef = useRef<string | null>(null);
  const evidenceRef = useRef<HTMLDetailsElement>(null);
  const [evidenceOpened, setEvidenceOpened] = useState(false);

  useEffect(() => {
    const evidence = evidenceRef.current;
    const reveal = () => {
      if (evidence) evidence.open = true;
      setEvidenceOpened(true);
    };
    const revealEvidence = () => {
      if (window.location.hash === "#insight-evidencias") reveal();
    };
    evidence?.addEventListener("vault:reveal-clinical-section", reveal);
    revealEvidence();
    window.addEventListener("hashchange", revealEvidence);
    return () => {
      evidence?.removeEventListener("vault:reveal-clinical-section", reveal);
      window.removeEventListener("hashchange", revealEvidence);
    };
  }, []);

  // VAULT_INSIGHT_EXACT_ENTRY_V1
  // Deep-link nativo abre diretamente o sheet do Insight notificado.
  useEffect(() => {
    if (health.isLoading || typeof window === "undefined") return;

    const insightId =
      new URLSearchParams(window.location.search)
        .get("healthInsight")
        ?.trim();

    if (!insightId || openedNotificationInsightRef.current === insightId) {
      return;
    }

    openedNotificationInsightRef.current = insightId;

    const match = health.insights.find((item) => item.id === insightId);
    if (match) {
      setExpiredInsightNotice(false);
      setSelectedHealth(match);
    } else {
      // Evidence may have been resolved or reconciled since the notification.
      setExpiredInsightNotice(true);
    }
  }, [health.isLoading, health.insights]);
  const grouped = useMemo(() => {
    const order: VaultInsightKind[] = ["attention", "financial", "security", "data_quality", "organization"];
    return order.map((kind) => ({ kind, items: intelligence.insights.filter((item) => item.kind === kind) })).filter((group) => group.items.length);
  }, [intelligence.insights]);
  const coverage = intelligence.coverage;
  const counters = [
    { label: "Senhas", value: coverage?.credentials || 0, icon: KeyRound, tone: "text-violet-300" },
    { label: "Cartões", value: coverage?.cards || 0, icon: CreditCard, tone: "text-rose-300" },
    { label: "Contas", value: coverage?.accounts || 0, icon: Landmark, tone: "text-amber-300" },
    { label: "Documentos", value: coverage?.documents || 0, icon: FileText, tone: "text-emerald-300" },
    { label: "Compras", value: coverage?.acquisitions || 0, icon: WalletCards, tone: "text-orange-300" },
  ];

  return <PageTransition><main className="min-h-screen bg-void px-5 pb-32 pt-5 header-safe-top text-ink-primary vault-adaptive-tail">
    <header id="brain-overview" className="mx-auto flex max-w-2xl scroll-mt-24 items-start gap-3">
      <button type="button" onClick={() => router.replace(backTarget)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-surface-border bg-surface text-ink-muted" aria-label="Voltar"><ChevronLeft size={20}/></button>
      <div className="min-w-0"><p className="font-mono text-xs uppercase tracking-[0.16em] text-violet-300">VAULT Brain</p><h1 className="font-display text-2xl font-bold tracking-tight text-ink-primary">Central do Brain</h1><p className="mt-1 text-xs leading-relaxed text-ink-muted">Um próximo passo em destaque. Evidências, plano e histórico disponíveis sob demanda, sem presumir que algo foi realizado.</p></div>
      <button type="button" aria-label="Pesquisar no Brain" aria-haspopup="dialog" onClick={()=>requestVaultContextSearch()} className="grid size-11 shrink-0 place-items-center rounded-xl border border-surface-border/60 bg-surface-raised text-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"><ContextSearchIcon size={17} aria-hidden="true"/></button>
    </header>

    <div className="mx-auto mt-5 max-w-2xl space-y-3">
      <ClinicalSectionNav label="Áreas do VAULT Brain" layout="scroll" density="compact" priorityCount={3} items={[
        {id:"brain-overview",label:"Visão geral",icon:<BrainCircuit size={14}/>,iconClassName:"text-violet-300"},
        {id:"brain-attention",label:"Atenção",icon:<ShieldCheck size={14}/>,iconClassName:"text-coral"},
        {id:"insight-explore",label:"Explorar",icon:<Compass size={14}/>,iconClassName:"text-violet-300"},
        {id:"insight-decisoes",label:"Decisões",icon:<BrainCircuit size={14}/>,iconClassName:"text-violet-300",},
        {id:"insight-evidencias",label:"Evidências",icon:<ShieldCheck size={14}/>,iconClassName:"text-cyan-300",},
        {id:"insight-saude",label:"Saúde",icon:<AlertTriangle size={14}/>,iconClassName:"text-amber-300",},
        {id:"insight-cofre",label:"Cofre",icon:<Database size={14}/>,iconClassName:"text-emerald-300",},
      ]}/>
    </div>

    <BrainAttentionOverview userId={user?.id} personId={activePersonId} contextReady={!health.isLoading&&!health.error&&health.context?.userId===user?.id&&health.context?.personId===activePersonId} onNavigate={href=>router.push(withReturnTarget(href,"/inteligencia#brain-attention"))}/>
    <BrainFeatureDiscovery context={health.context} ready={!health.isLoading&&!health.error} onNavigate={href=>router.push(withReturnTarget(href,"/inteligencia#insight-explore"))}/>

    <details className="group mx-auto mt-4 max-w-2xl overflow-hidden rounded-[22px] border border-surface-border/70 bg-gradient-to-br from-emerald-400/[0.06] via-surface to-violet-400/[0.05]">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3"><div className="rounded-xl bg-emerald-400/10 p-2.5 text-emerald-300"><ShieldCheck size={19}/></div><div className="min-w-0 flex-1"><h2 className="text-sm font-bold">Leitura local e explicável</h2><p className="mt-0.5 truncate text-xs text-ink-muted">{coverage?.total || 0} itens analisados sem abrir dados sensíveis</p></div><ChevronRight size={15} className="text-ink-muted transition group-open:rotate-90"/></summary>
      <div className="border-t border-surface-border/50 px-4 py-3"><p className="text-xs leading-relaxed text-ink-muted">O motor cruza apenas metadados da pessoa ativa. Não abre senhas, número completo de cartão ou CVV e não promete segurança absoluta.</p><div className="mt-3 flex gap-2 overflow-x-auto pb-1">{counters.map(({ label, value, icon: Icon, tone }) => <div key={label} className="flex min-w-fit items-center gap-2 rounded-full border border-surface-border/50 bg-surface/70 px-3 py-2"><Icon size={13} className={tone}/><strong className="text-xs">{value}</strong><span className="text-[8px] uppercase text-ink-faint">{label}</span></div>)}</div></div>
    </details>

    <div className="mx-auto max-w-2xl"><BrainActiveProbeCard /></div>

    {/* VAULT_BRAIN_V4_EXPERIENCE_ENTRY */}
    {expiredInsightNotice && <div role="status" className="mx-auto mt-4 flex max-w-2xl items-start justify-between gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/[.06] p-3 text-xs text-amber-100">
      <p>O insight desta notificação não está mais disponível nos dados atuais. Isso não significa que o cuidado foi realizado. Consulte os alertas atuais para revisar as evidências.</p>
      <button type="button" onClick={() => setExpiredInsightNotice(false)} className="min-h-11 shrink-0 rounded-lg px-2 font-semibold">Entendi</button>
    </div>}
    <section id="insight-decisoes" className="mx-auto mt-6 max-w-2xl scroll-mt-24">
      <ClinicalEpisodePulseP4 returnTo="/inteligencia#insight-decisoes" />
      <ExperienceContextPanel origin="/inteligencia#insight-decisoes" />
      {!health.isLoading && health.careCommand?.decision ? (
        <BrainNextStep decision={health.careCommand.decision} onOpen={href => router.push(preserveReturn(href))} />
      ) : null}
      {/* O mapa do cuidado fica disponível na seção Cuidado conectado, sem duplicar na tela inicial. */}
      <button type="button" onClick={() => router.push(preserveReturn("/inteligencia/alertas"))} className="flex min-h-[72px] w-full items-center gap-3 rounded-[20px] border border-violet-400/20 bg-gradient-to-r from-violet-400/[0.07] to-surface p-3.5 text-left active:scale-[0.985]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-violet-400/10 text-violet-300"><BrainCircuit size={19}/></div>
        <div className="min-w-0 flex-1"><p className="text-sm font-bold">{BRAIN_NAME}</p><p className="mt-1 text-xs text-ink-muted">Atenção agora, segurança, padrões, qualidade dos dados e histórico persistente.</p></div>
        <ChevronRight size={17} className="text-ink-faint"/>
      </button>
       <button type="button" onClick={() => router.push(preserveReturn("/inteligencia/evolucoes"))} className="mt-2 flex min-h-[58px] w-full items-center gap-3 rounded-[18px] border border-surface-border/70 bg-surface px-3.5 py-2.5 text-left active:scale-[0.99]">
         <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-400/10 text-violet-300"><BrainCircuit size={17}/></div>
         <span className="min-w-0 flex-1"><strong className="block text-xs text-ink-primary">Evolução do Cérebro</strong><span className="mt-1 block text-[10px] leading-relaxed text-ink-muted">O que mudou, evidências, exemplos e limites de cada capacidade</span></span>
         <ChevronRight size={16} className="shrink-0 text-ink-faint"/>
      </button>
       <button type="button" onClick={() => router.push(preserveReturn("/saude/brain-v7"))} className="mt-2 flex min-h-14 w-full items-center gap-3 rounded-[18px] border border-sky-300/20 bg-surface px-3.5 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300">
         <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-sky-300/10 text-sky-300"><BrainCircuit size={17} aria-hidden="true"/></div>
         <span className="min-w-0 flex-1"><strong className="block text-xs text-ink-primary">Console clínico observacional · Brain V7</strong><span className="mt-1 block text-[11px] leading-relaxed text-ink-muted">Painel e dossiê de saúde; não é outro motor nem substitui os alertas do Cérebro.</span></span>
         <ChevronRight size={16} className="shrink-0 text-ink-faint" aria-hidden="true"/>
       </button>
       <nav aria-label="Ferramentas clínicas relacionadas" className="mt-2 grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
         <button type="button" onClick={() => router.push(preserveReturn("/saude/fenix"))} className="flex min-h-11 items-center gap-2 rounded-xl border border-surface-border bg-surface px-3 py-2 text-left text-xs font-semibold text-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><BrainCircuit size={16} aria-hidden="true"/><span>Fênix · acompanhamento</span><ChevronRight size={14} className="ml-auto shrink-0" aria-hidden="true"/></button>
         <button type="button" onClick={() => router.push(preserveReturn("/saude/pharmalens"))} className="flex min-h-11 items-center gap-2 rounded-xl border border-surface-border bg-surface px-3 py-2 text-left text-xs font-semibold text-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><ShieldCheck size={16} aria-hidden="true"/><span>PharmaLens · evidências</span><ChevronRight size={14} className="ml-auto shrink-0" aria-hidden="true"/></button>
       </nav>
    </section>

    <div className="mx-auto mt-3 max-w-2xl">
      <ClinicalDisclosure id="insight-relacoes" title="Cuidado conectado" description="Medicamentos, tratamentos e fornecimento" icon={<BrainCircuit size={18}/>} iconClassName="text-violet-300">{() => <div className="space-y-3"><CareRelationshipRoutes compact onNavigate={href=>router.push(preserveReturn(href))}/>{!health.isLoading && health.careCommand ? <CareJourney360 command={health.careCommand} onNavigate={href=>router.push(preserveReturn(href))} compact /> : null}</div>}</ClinicalDisclosure>
    </div>

    {!health.isLoading ? <div className="mx-auto mt-3 max-w-2xl"><ClinicalDisclosure id="insight-agenda" title="Agenda de compromissos" description="Retiradas, aquisições planejadas e projeções" icon={<FileText size={18}/>} iconClassName="text-cyan-300">{() => <CareForecastAgenda context={health.context} forecast={health.careCommand?.forecast} onNavigate={(href) => router.push(preserveReturn(`${href}`))}/>}</ClinicalDisclosure></div> : null}

    {!health.isLoading && health.careCommand ? <div className="mx-auto mt-3 max-w-2xl"><ClinicalDisclosure id="insight-plano" title="Plano de cuidado completo" description={`${health.careCommand.plan.items.length} etapas · revisar por prioridade, sem registrar ações automaticamente`} icon={<BrainCircuit size={18}/>} iconClassName="text-violet-300">{() => health.careCommand ? <BrainCarePlan plan={health.careCommand.plan} onNavigate={(href) => router.push(preserveReturn(href))}/> : null}</ClinicalDisclosure></div> : null}

    {/* VAULT_V320_BRAIN_EVIDENCE: primary care decisions remain above; extra lenses below. */}
      <details ref={evidenceRef} onToggle={event => { if (event.currentTarget.open) setEvidenceOpened(true); }} id="insight-evidencias" className="group mx-auto mt-3 max-w-2xl scroll-mt-24 rounded-[18px] border border-violet-400/15 bg-violet-400/[0.025] px-3 py-1">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2 text-left">
          <span className="min-w-0"><strong className="block text-xs font-semibold text-ink-primary">Explorar planejamento e evidências</strong><span className="block text-[10px] text-ink-muted">Documentos, doses, aquisições e horizonte financeiro</span></span>
          <ChevronRight size={16} className="shrink-0 text-violet-300 transition group-open:rotate-90"/>
        </summary>
        {evidenceOpened ? <div className="space-y-3 border-t border-surface-border/50 py-3">
    <p className="text-xs leading-relaxed text-ink-muted">Confira a origem, o período e a amostra de cada sinal. Uma associação é uma hipótese para investigar e não comprova causa.</p>
    {!health.isLoading ? <BrainEvidenceWindowCI360 context={health.context} onNavigate={href=>router.push(preserveReturn(href))}/> : null}
    {!health.isLoading ? <BrainDocumentaryEvidenceXIX key={`${health.context?.userId??""}:${health.context?.personId??""}`} context={health.context} onNavigate={href=>router.push(href)}/> : null}
    {!health.isLoading ? <BrainSafetyEvidenceCI360 context={health.context} onNavigate={href=>router.push(preserveReturn(href))}/> : null}
    {!health.isLoading ? <BrainLongitudinalCI360 context={health.context} onNavigate={href=>router.push(preserveReturn(href))}/> : null}
    {health.isLoading ? <p role="status" className="text-xs text-ink-muted">Carregando evidências de saúde…</p> : null}
    {!health.isLoading && health.careCommand ? <section className="mx-auto mt-4 max-w-2xl"><CareAccessBrief portfolio={health.careCommand.documents} onNavigate={(href)=>router.push(preserveReturn(href))}/></section> : null}

    {!health.isLoading ? <section className="mx-auto mt-4 max-w-2xl"><DoseEvidenceBrief context={health.context} onNavigate={(href)=>router.push(preserveReturn(href))}/></section> : null}

    {!health.isLoading ? <section className="mx-auto mt-4 max-w-2xl"><UpcomingDoseAgenda context={health.context} onNavigate={(href)=>router.push(preserveReturn(href))}/></section> : null}

    {!health.isLoading ? <section className="mx-auto mt-4 max-w-2xl"><PrescriptionPlanningBrief context={health.context} onNavigate={(href)=>router.push(preserveReturn(href))}/></section> : null}

    {!health.isLoading&&health.careCommand?<CareFinancialOutlook command={health.careCommand} realized30={coverage?.financialSpend30d||0} realized90={coverage?.financialSpend90d||0}/>:null}
        </div> : null}
      </details>

    <section id="insight-saude" className="mx-auto mt-6 max-w-2xl scroll-mt-24">
      <div className="flex items-end justify-between gap-3"><div><h2 className="font-bold">Saúde agora</h2><p className="text-xs text-ink-muted">Sinais priorizados pelo histórico da pessoa ativa.</p></div><div className="rounded-full border border-violet-400/20 bg-violet-400/[0.07] px-3 py-1.5 font-mono text-[9px] text-violet-300">{health.maturity.score}% contexto</div></div>
      {health.isLoading ? <div className="mt-3 rounded-[20px] border border-surface-border bg-surface p-4 text-xs text-ink-muted">Analisando histórico de saúde…</div> : health.experienceHighlights.length ? <div className="mt-3 space-y-2.5">{health.experienceHighlights.slice(0, 2).map((insight) => <button key={insight.id} type="button" onClick={() => setSelectedHealth(insight)} style={{contentVisibility:"auto",containIntrinsicSize:"94px"}} className="flex w-full items-center gap-3 rounded-[20px] border border-violet-400/15 bg-violet-400/[0.04] p-3.5 text-left active:scale-[0.985]"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-400/10 text-violet-300">{insight.urgencia === "alta" ? <AlertTriangle size={18}/> : <BrainCircuit size={18}/>}</div><div className="min-w-0 flex-1"><p className="break-words text-sm font-bold">{insight.titulo}</p><p className="mt-1 line-clamp-2 text-xs text-ink-muted">{insight.mensagem}</p><p className="mt-2 font-mono text-xs uppercase text-ink-faint">Confiança {insight.confianca} · amostra {insight.amostra}</p></div><ChevronRight size={17} className="shrink-0 text-ink-faint"/></button>)}{health.experienceHighlights.length > 2 ? <button type="button" onClick={() => router.push(preserveReturn("/inteligencia/alertas"))} className="w-full rounded-xl px-3 py-2 text-xs font-semibold text-violet-300">Ver mais {health.experienceHighlights.length - 2} na Central</button> : null}</div> : <div className="mt-3 rounded-[20px] border border-emerald-400/15 bg-emerald-400/[0.04] p-4"><p className="text-xs font-semibold text-emerald-300">Sem sinal prioritário agora</p><p className="mt-1 text-xs text-ink-muted">Os dados disponíveis não produziram destaque com confiança e amostra suficientes.</p></div>}
    </section>

    <section id="insight-cofre" className="mx-auto mt-6 max-w-2xl scroll-mt-24">
      <div className="flex items-end justify-between"><div><h2 className="font-bold">Cofre e organização</h2><p className="text-xs text-ink-muted">Mais urgente primeiro, com evidências auditáveis.</p></div><div className="flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 font-mono text-[9px] text-ink-muted"><Database size={12}/>{coverage?.total || 0} itens</div></div>
      {intelligence.isLoading ? <div className="mt-4 rounded-[20px] border border-surface-border bg-surface p-5 text-sm text-ink-muted">Analisando metadados locais…</div> : grouped.length === 0 ? <div className="mt-4 rounded-[20px] border border-emerald-400/20 bg-emerald-400/5 p-5"><div className="flex items-center gap-2 font-semibold text-emerald-400"><CircleCheck size={18}/>Nenhuma pendência observada</div><p className="mt-2 text-xs leading-relaxed text-ink-muted">Os dados disponíveis não produziram alertas agora. Isso não equivale a uma auditoria externa de segurança.</p></div> : <div className="mt-4 space-y-4">{grouped.map(({ kind, items }) => <details key={kind} open={kind === "attention"} className="group rounded-[20px] border border-surface-border/50 bg-surface/40 p-3"><summary className="mb-2 flex cursor-pointer list-none items-center gap-2"><span className={`rounded-full border px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wide ${kindMeta[kind].classes}`}>{kindMeta[kind].label}</span><span className="text-[10px] text-ink-muted">{items.length} sinais</span><ChevronRight size={15} className="ml-auto text-ink-muted transition group-open:rotate-90"/></summary><div className="space-y-2.5">{items.map((insight) => <button key={insight.id} type="button" onClick={() => setSelected(insight)} className="flex w-full items-center gap-3 rounded-[20px] border border-surface-border bg-surface p-4 text-left transition active:scale-[0.985]"><div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border ${kindMeta[kind].classes}`}>{kind === "attention" ? <AlertTriangle size={18}/> : <BrainCircuit size={18}/>}</div><div className="min-w-0 flex-1"><p className="text-sm font-bold">{insight.title}</p><p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">{insight.message}</p><p className="mt-2 font-mono text-xs uppercase text-ink-faint">Confiança {insight.confidence} · amostra {insight.sample}</p></div><ChevronRight size={17} className="shrink-0 text-ink-faint"/></button>)}</div></details>)}</div>}
    </section>
    <VaultInsightSheet insight={selected} onClose={() => setSelected(null)} onNavigate={(href) => { setSelected(null); router.push(preserveReturn(href)); }}/>
    <HealthInsightSheet insight={selectedHealth} onClose={() => setSelectedHealth(null)} onNavigate={(href) => { setSelectedHealth(null); router.push(preserveReturn(href)); }}/>
  </main></PageTransition>;
}
