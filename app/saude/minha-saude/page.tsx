"use client";
import { ExperienceContextPanel } from "@/components/saude/ExperienceContextPanel";
import { ClinicalEpisodePulseP4 } from "@/components/home/ClinicalEpisodePulseP4";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  ArrowLeft,
  Activity,
  Brain,
  ChevronRight,
  ChevronDown,
  Droplets,
  History,
  HeartPulse,
  Network,
  Plus,
  Settings,
  Watch,
  Bell,
  UserRound,
  BarChart3,
  Database,
  ListChecks,
  CalendarRange,
} from "lucide-react";
import { useHealthProfile } from "@/hooks/useHealthProfile";
import {avatarBodyContext,type AvatarBodyPart} from "@/lib/health-profile/avatar-body";
import { surgeryBodyLabel } from "@/lib/surgery-body";
import {AvatarBodyEvidence} from "@/components/saude/AvatarBodyEvidence";
import { useSharedHealthIntelligence as useHealthIntelligence } from "@/contexts/HealthIntelligenceContext";
import { useRegistrosSaude } from "@/hooks/useRegistrosSaude";
import { useHapticFeedback } from "@/lib/haptics";
import { useToast } from "@/components/ToastProvider";
import { CustomDatePicker } from "@/components/DatePicker";
import { MetricHistoryLink } from "@/components/saude/MetricHistoryLink";
import {clearMetricInsightQuery,type MetricInsightTarget} from "@/lib/health-profile/metric-link";
import { HealthMetricDetails } from "@/components/saude/HealthMetricDetails";
import { avatarWeightContext } from "@/lib/health-profile/avatar-readings";
import { avatarPreferenceKey } from "@/lib/health-profile/avatar-preference";
import { avatarInsightContext } from "@/lib/health-profile/avatar-context";
import { AvatarHealthContext } from "@/components/saude/AvatarHealthContext";
import { HealthTrendsExplorer } from "@/components/saude/HealthTrendsExplorer";
import { HealthAvatar as HealthBody } from "@/components/saude/HealthAvatar";
import { FenixMark } from "@/components/saude/FenixMark";
import {useForcedFenixRouteB} from "@/components/saude/FenixRouteContextB";
import {
  HealthDeviceIcon,
  HealthMetricIcon,
  METRIC_TONES,
} from "@/components/saude/HealthDeviceIcon";
import { HealthMeasurementForm } from "@/components/saude/HealthMeasurementForm";
import {
  HealthProfileEditor,
  HealthDeviceEditor,
} from "@/components/saude/HealthProfileEditor";
import dynamic from "next/dynamic";
import { ClinicalDisclosure } from "@/components/saude/ClinicalDisclosure";
const AvatarReadings = dynamic(
  () => import("@/components/saude/AvatarReadings").then(module => module.AvatarReadings),
  { loading: () => <p role="status" className="p-3 text-xs text-ink-muted">Carregando indicadores…</p> },
);
const HydrationPanel = dynamic(
  () =>
    import("@/components/saude/HydrationPanel").then((m) => m.HydrationPanel),
  {
    loading: () => (
      <p className="text-xs text-ink-muted">Carregando hidratação…</p>
    ),
  }
);
import { healthProfileRepository } from "@/lib/repositories/healthProfile";
import {
  METRICS,
  SKIN_TONES,
  type HealthMetric,
} from "@/lib/health-profile/types";
import { summarizeHealthDay, adjacentHealthDays } from "@/lib/health-profile/history-summary";
import { ageOn, bmi } from "@/lib/health-profile/metrics";
import { getLocalTodayISO } from "@/lib/health-utils";
import { ConfirmationModal } from "@/components/ConfirmationModal";
import { HealthInsightSheet } from "@/components/vault-intelligence/HealthInsightSheet";
import { withReturnTarget, safeReturnTarget } from "@/lib/navigation/return-context";
import type { HealthInsight } from "@/lib/health-insights";
import { NewHealthDataSummary } from "@/components/saude/NewHealthDataSummary";
import { buildHealthDashboardIndex } from "@/lib/health-profile/dashboard-index";
import { buildCareRhythm } from "@/lib/health-intelligence/care-rhythm";
import { useBrainV5Pulse } from "@/hooks/useBrainV5Pulse";
import { HealthHubLauncherR5 } from "@/components/saude/HealthHubLauncherR5";
import {VitalContextCard} from "@/components/vital/VitalContextCard";
import { A10ContextLink } from "@/components/saude/A10ContextLink";
import { AvatarCareWorkspace } from "@/components/saude/AvatarCareWorkspace";
import { AvatarEvidenceStripM102 } from "@/components/saude/AvatarEvidenceStripM102";
import { AvatarEvidenceLensM122 } from "@/components/saude/AvatarEvidenceLensM122";
import { ClinicalSectionNav } from "@/components/saude/ClinicalSectionNav";
import { buildMedicationSafetyCoverage } from "@/lib/health-intelligence/medication-safety-coverage";
import { PersonalHealthOverview } from "@/components/saude/PersonalHealthOverview";
import { CareRelationshipRoutes } from "@/components/saude/CareRelationshipRoutes";
import { CareJourney360 } from "@/components/saude/CareJourney360";
import { CareTrustPanelM119 } from "@/components/saude/CareTrustPanelM119";
import { CareHorizonM121 } from "@/components/saude/CareHorizonM121";
const HealthConnectPanel = dynamic(() => import("@/components/saude/HealthConnectPanel").then(m => m.HealthConnectPanel), { loading: () => <p className="p-3 text-xs text-ink-muted">Preparando sincronização…</p> });
const MedicationSafetyCoverage = dynamic(() => import("@/components/saude/MedicationSafetyCoverage").then(m => m.MedicationSafetyCoverage));

function DeferredHealthSection({id,title,description,badge,icon,children}:{id:string;title:string;description:string;badge?:string;icon:ReactNode;children:ReactNode}) {
  const [open,setOpen]=useState(false);
  // VAULT_V321_HEALTH_DEEP_LINK: navigation opens lazy sections, not empty anchors.
  useEffect(() => {
    const reveal = () => {
      let target = window.location.hash.slice(1);
      try { target = decodeURIComponent(target); } catch { /* invalid fragment */ }
      if (target === id) setOpen(true);
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [id]);
  return <section id={id} className="scroll-mt-24 overflow-hidden rounded-2xl border border-surface-border bg-surface/80">
    <button type="button" aria-expanded={open} aria-controls={`${id}-content`} onClick={()=>setOpen(value=>!value)} className="flex min-h-[60px] w-full items-center gap-2.5 px-3 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface-raised text-emerald-200">{icon}</span>
      <span className="min-w-0 flex-1"><strong className="block text-sm text-ink-primary">{title}</strong><span className="mt-0.5 block line-clamp-2 break-words text-[11px] leading-snug text-ink-muted">{description}</span></span>
      {badge?<span className="shrink-0 rounded-full border border-surface-border px-2 py-1 font-mono text-[9px] text-ink-muted">{badge}</span>:null}
      <ChevronDown size={16} className={`shrink-0 text-ink-muted transition-transform ${open?"rotate-180":""}`}/>
    </button>
    {open?<div id={`${id}-content`} className="vault-deferred space-y-3 border-t border-surface-border/60 p-3">{children}</div>:null}
  </section>;
}
/** P4: lightweight root. Fênix sources/Avatar/Brain mount only in the dedicated profile route. */
export default function MyHealthPage() {
  const data=useHealthProfile();
  const pathname=usePathname();
  const forceFenix=useForcedFenixRouteB();
  // Normalize harmless trailing slash without turning the Fênix route into the Hub.
  const isFenix=forceFenix||pathname==="/saude/fenix"||pathname?.replace(/\/+$/,'')==="/saude/fenix";
  return isFenix
    ? <HealthDashboard key={data.personId || "none"} data={data}/>
    : <HealthHubRootP4 key={data.personId || "none"} data={data}/>;
}
function HealthHubRootP4({data}:{data:ReturnType<typeof useHealthProfile>}){
  const router=useRouter();const {trigger}=useHapticFeedback();
  const {personId,person,error}=data;
  const open=(path:string)=>{trigger("vibrate");router.push(withReturnTarget(path,"/saude/minha-saude"));};
  useEffect(()=>{
    const redirectOldBookmark=()=>{
      let id=window.location.hash.slice(1);
      try{id=decodeURIComponent(id);}catch{return;}
      if(["meu-avatar","analises","fontes","indicadores","historico"].includes(id))
        router.replace(`/saude/fenix?return_to=%2Fsaude%2Fminha-saude#${encodeURIComponent(id)}`);
    };
    redirectOldBookmark();
    window.addEventListener("hashchange",redirectOldBookmark);
    return()=>window.removeEventListener("hashchange",redirectOldBookmark);
  },[router]);
  const openPersonalSectionFromHubP4=(id:string)=>{
    if(!["meu-avatar","analises","fontes","indicadores","historico"].includes(id))return;
    trigger("vibrate");router.push(`/saude/fenix?return_to=%2Fsaude%2Fminha-saude#${encodeURIComponent(id)}`);
  };
  return <main className="min-h-[100dvh] bg-void px-3.5 pb-[calc(11rem+env(safe-area-inset-bottom))] pt-5 min-[420px]:pt-6 text-ink-primary min-[420px]:px-4 vault-adaptive-tail">
    <div className="mx-auto max-w-xl space-y-3">
      <header className="flex items-center gap-3">
        <button type="button" onClick={()=>{trigger("vibrate");router.push("/");}} aria-label="Voltar ao início" className="grid size-11 shrink-0 place-items-center rounded-2xl border border-surface-border bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300"><ArrowLeft size={20}/></button>
        <div className="min-w-0 flex-1"><p className="text-[10px] uppercase tracking-[.12em] text-emerald-300">Saúde e rotina</p><h1 className="font-display text-xl font-semibold tracking-tight text-ink-primary">{"Minha saúde"}</h1></div>
        <button type="button" onClick={()=>open("/saude/lembretes")} aria-label="Configurar lembretes" className="grid size-11 shrink-0 place-items-center rounded-xl border border-surface-border/50 bg-surface/65 text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300"><Bell size={20}/></button>
      </header>
      {error?<p role="alert" className="rounded-xl border border-coral/30 p-3 text-xs text-coral">{error}</p>:null}
      {!personId?<p className="text-xs text-ink-muted">Selecione uma pessoa para organizar a saúde.</p>:<>
        <HealthHubLauncherR5 userId={person?.user_id||""} personId={personId} onOpenPersonalSection={openPersonalSectionFromHubP4}/>
        <button type="button" onClick={()=>open("/saude/fenix")} aria-label="Abrir Fênix e Perfil Clínico" className="flex min-h-[72px] w-full min-w-0 items-center gap-3 rounded-2xl border border-emerald-300/20 bg-emerald-300/[.045] p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-emerald-300/25 bg-emerald-300/10"><FenixMark size="xs"/></span>
          <span className="min-w-0 flex-1"><strong className="block text-sm text-ink-primary">Fênix e Perfil Clínico</strong><span className="mt-1 block text-[11px] text-ink-muted">Avatar, medidas, análises, fontes e histórico</span></span><ChevronRight size={17} className="shrink-0 text-emerald-300"/>
        </button>
      </>}
    </div>
  </main>;
}
function HealthDashboard({
  data,
}: {
  data: ReturnType<typeof useHealthProfile>;
}) {
  const router = useRouter(),
    { trigger } = useHapticFeedback(),
    { showToast } = useToast(),
    { registros, isLoading } = useRegistrosSaude();
  const fenixPath=usePathname();
  const forcedFenix=useForcedFenixRouteB();
  const profileOnly = forcedFenix || fenixPath?.replace(/\/+$/, "") === "/saude/fenix";
  const [bodyPart,setBodyPart]=useState<AvatarBodyPart|null>(null);
  const [brainSummaryOpen,setBrainSummaryOpen]=useState(false);
  // V158 keeps overview vs full metric-history semantically distinct.
  const [bodyMarkerKey,setBodyMarkerKey]=useState<string|null>(null);
  const selectBody=(part:AvatarBodyPart|null,markerKey?:string)=>{setBodyMarkerKey(markerKey||null);setBodyPart(part);};
  const intelligence = useHealthIntelligence({ includeAudit: false });
  const selectionScope=intelligence.context?.userId&&intelligence.context?.personId?JSON.stringify([intelligence.context.userId,intelligence.context.personId]):null;
  const [selection,setSelection]=useState<{scope:string;insight:HealthInsight}|null>(null);
  const selectedInsight=selectionScope&&selection?.scope===selectionScope?selection.insight:null;
  const setSelectedInsight=(insight:HealthInsight|null)=>setSelection(insight&&selectionScope?{scope:selectionScope,insight}:null);
  useEffect(()=>{setSelection(null);},[selectionScope]);
  const brainPulse = useBrainV5Pulse();
  const { personId, person, profile, devices, loading, error } = data;
  const [panel, setPanel] = useState<
      "profile" | "device" | "water" | HealthMetric | null
    >(null),
    [editDevice, setEditDevice] = useState<string | null>(null),
    [filter, setFilter] = useState<HealthMetric | null>(null),
    [metric, setMetric] = useState<HealthMetric | null>(null),
    [historyDate, setHistoryDate] = useState(getLocalTodayISO()),
    [archive, setArchive] = useState<string | null>(null),
    [busy, setBusy] = useState(false);
  const [insightTarget,setInsightTarget]=useState<MetricInsightTarget|null>(null);
  const closeMetric=()=>{setMetric(null);setInsightTarget(null);if(insightTarget){const query=clearMetricInsightQuery(new URLSearchParams(window.location.search));router.replace(`${profileOnly?"/saude/fenix":"/saude/minha-saude"}${query?`?${query}`:""}`);}};
  const deviceEditorRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(panel!=="device")return;const frame=requestAnimationFrame(()=>{deviceEditorRef.current?.scrollIntoView({block:"start",behavior:"auto"});deviceEditorRef.current?.focus({preventScroll:true});});return()=>cancelAnimationFrame(frame);},[panel,editDevice]);
  const profileEditorId = useId();
  const profileEditorRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const profileWasOpen = useRef(false);
  useEffect(() => {
    const opened = panel === "profile";
    const wasOpen = profileWasOpen.current;
    profileWasOpen.current = opened;
    if (!opened && (!wasOpen || panel !== null)) return;
    const frame = window.requestAnimationFrame(() => {
      if (opened) {
        profileEditorRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
        profileEditorRef.current?.focus({ preventScroll: true });
      } else {
        profileButtonRef.current?.scrollIntoView({ block: "nearest", behavior: "auto" });
        profileButtonRef.current?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [panel]);
  const lock = useRef(false),
    today = getLocalTodayISO();
  const dashboardIndex = useMemo(() => buildHealthDashboardIndex({ records: registros, devices, personId: personId || "", userId: person?.user_id || "", today }), [registros, devices, personId, person?.user_id, today]);
  const { records, latestByMetric, deviceById, activeDevices: active, archivedDevices } = dashboardIndex;
  const latest = (type: HealthMetric) => latestByMetric.get(type);
  const weightContext=useMemo(()=>avatarWeightContext(records,personId||"",person?.user_id||"",today),[records,personId,person?.user_id,today]);
  const bodyContext=useMemo(()=>avatarBodyContext(registros,intelligence.context?.cirurgias||[],devices,personId||"",person?.user_id||"",today),[registros,intelligence.context?.cirurgias,devices,personId,person?.user_id,today]);
  const avatarContext=useMemo(()=>avatarInsightContext(intelligence.insights),[intelligence.insights]);
  const safetyCoverage=useMemo(()=>intelligence.context?buildMedicationSafetyCoverage(intelligence.context):null,[intelligence.context]);
  // V225: share the Brain's person-owned snapshot, not new Dexie/live queries.
  const careRhythm=useMemo(()=>intelligence.context && personId && intelligence.context.personId===personId ? buildCareRhythm(intelligence.context,7,today) : null,[intelligence.context,personId,today]);
  const weight = weightContext.latest,
    index = bmi(weight?.valor_numerico, profile?.height_cm),
    age = ageOn(profile?.birth_date, today);
  const daySummary=useMemo(()=>summarizeHealthDay(records,historyDate),[records,historyDate]);
  const adjacentDays=useMemo(()=>adjacentHealthDays(records,historyDate,today),[records,historyDate,today]);
  const dayGroups=useMemo(()=>filter?new Map([[filter,daySummary.groups.get(filter)||[]]]):daySummary.groups,[daySummary,filter]);
  const visible=useMemo(()=>Array.from(dayGroups.values()).flat(),[dayGroups]);
  const go = useCallback((path: string) => {
    trigger("vibrate");
    router.push(path);
  }, [router, trigger]);
  const goFromHealth = useCallback((path: string) => go(withReturnTarget(path,profileOnly?"/saude/fenix":"/saude/minha-saude")), [go,profileOnly]);
  const openPersonalSectionR5=useCallback((id:string)=>{
    if(!["meu-avatar","analises","fontes","indicadores","historico"].includes(id))return;
    go(`/saude/fenix?return_to=%2Fsaude%2Fminha-saude#${encodeURIComponent(id)}`);
  },[go]);
  // Old bookmarks stay valid; the giant accordion is no longer mounted in the hub.
  useEffect(()=>{
    if(profileOnly)return;
    const relocate=()=>{
      const id=decodeURIComponent(window.location.hash.slice(1));
      if(["meu-avatar","analises","fontes","indicadores","historico"].includes(id))
        router.replace(`/saude/fenix?return_to=%2Fsaude%2Fminha-saude#${encodeURIComponent(id)}`);
    };
    try{relocate();}catch{/* invalid hash does not change navigation */}
    window.addEventListener("hashchange",relocate);
    return()=>window.removeEventListener("hashchange",relocate);
  },[profileOnly,router]);
  const open = (next: typeof panel) => {
    trigger("vibrate");
    setPanel(next);
  };
  async function archiveDevice() {
    if (!archive || !personId || lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const d = deviceById.get(archive);
      await healthProfileRepository.setDeviceActive(
        personId,
        archive,
        !d?.active
      );
      setArchive(null);
      trigger("success");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : "Não foi possível atualizar.",
        "error"
      );
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  function value(type: HealthMetric) {
    const r = latest(type);
    if (!r) return "Sem registro";
    if (type === "sono") {
      const mins = r.duracao_minutos;
      return mins !== undefined
        ? `${Math.floor(mins / 60)}h ${mins % 60}min`
        : r.valor_medicao || "Registrado";
    }
    return (
      r.valor_medicao ||
      `${r.valor_numerico ?? "—"} ${r.unidade_medida || METRICS[type].unit}`
    );
  }
  return (
    <main className="min-h-[100dvh] bg-void px-3.5 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5 min-[420px]:pt-6 text-ink-primary min-[420px]:px-4 vault-adaptive-tail">
      <div className="mx-auto max-w-xl space-y-4">
        <header className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => go(profileOnly?safeReturnTarget(new URLSearchParams(window.location.search).get("return_to"),"/saude/minha-saude"):"/")}
             aria-label={profileOnly?"Voltar à origem":"Voltar ao início"}
            className="grid size-11 shrink-0 place-items-center rounded-2xl border border-surface-border bg-surface text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300"
          >
            <ArrowLeft size={20} />
          </button>
          <div className="flex-1">
            <p className="text-xs uppercase tracking-[.14em] text-emerald-400">
              Saúde e rotina
            </p>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">{profileOnly?"Fênix e Perfil Clínico":"Minha saúde"}</h1>
          </div>
          <button
            type="button"
            onClick={() => go("/saude/lembretes")}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-surface-border/50 bg-surface/65 text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300"
            aria-label="Configurar lembretes"
          >
            <Bell size={20} />
          </button>
        </header>
        {error && (
          <p
            role="alert"
            className="rounded-2xl border border-coral/20 p-4 text-sm text-coral"
          >
            {error}
          </p>
        )}
        {!personId ? (
          <p className="text-sm text-ink-muted">
            Selecione uma pessoa para organizar a saúde.
          </p>
        ) : (
          <>
            {/* A10: navegação para fatos da pessoa, não outra Home nem outro Avatar. */}
            <A10ContextLink context="health" compact />
            {/* R5: a entrada é o launcher; o painel de Fênix e métricas permanece íntegro. */}
            {!profileOnly?<HealthHubLauncherR5 userId={person?.user_id||""} personId={personId||""} onOpenPersonalSection={openPersonalSectionR5}/>:null}
            {profileOnly?<VitalContextCard origin="/saude/fenix"/>:null}
            {profileOnly && <ClinicalEpisodePulseP4 returnTo="/saude/fenix" />}
            {profileOnly && <ExperienceContextPanel compact origin="/saude/fenix" />}
            <section id="painel-pessoal-r5" aria-label="Painel de saúde e Fênix" className="scroll-mt-24 overflow-hidden rounded-[22px] border border-emerald-300/20 bg-surface/60">
               {!profileOnly?<button type="button" onClick={()=>goFromHealth("/saude/fenix")} className="flex min-h-[72px] w-full items-center gap-3 p-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300" aria-label="Abrir Fênix e Perfil Clínico">
                 <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-emerald-300/25 bg-emerald-300/10"><FenixMark size="xs"/></span>
                 <span className="min-w-0 flex-1"><strong className="block text-sm text-ink-primary">Fênix e Perfil Clínico</strong><span className="mt-1 block text-[11px] leading-snug text-ink-muted">Avatar, medidas, fontes e histórico em uma página própria</span></span><ChevronRight size={17} className="shrink-0 text-emerald-300"/>
               </button>:null}
               {profileOnly?<div id="conteudo-painel-pessoal-r5" className="space-y-3 p-2.5">
                 <div className="flex items-center gap-2 rounded-xl border border-emerald-300/15 bg-emerald-300/[.045] px-3 py-2"><FenixMark size="xs"/><span className="text-xs text-ink-secondary">Seu perfil detalhado, organizado por assunto</span></div>
            <NewHealthDataSummary records={records} userId={person?.user_id||""} personId={personId} onOpen={()=>goFromHealth("/saude/registros")}/>
            {/* M118: five real navigation destinations; care relationship panels do not precede the Avatar. */}
            <ClinicalSectionNav label="Áreas de Fênix e Perfil Clínico" layout="grid" density="compact" priorityCount={5} items={[{id:"meu-avatar",label:"Fênix",icon:<FenixMark size="xs"/>,iconClassName:"text-amber-300",},{id:"analises",label:"Análises",icon:<BarChart3 size={14}/>,iconClassName:"text-violet-300",},{id:"fontes",label:"Fontes",icon:<Database size={14}/>,iconClassName:"text-sky-300",},{id:"indicadores",label:"Indicadores",icon:<ListChecks size={14}/>,iconClassName:"text-cyan-300",},{id:"historico",label:"Histórico",icon:<CalendarRange size={14}/>,iconClassName:"text-amber-300",}]}/>
            {/* M148: entrada principal no domínio de acompanhamento; não duplica a listagem de medicamentos. */}
            <button type="button" onClick={() => goFromHealth("/saude/central-m144")}
              className="my-3 flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-emerald-300/20 bg-emerald-300/[.045] px-3 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-emerald-400/25 bg-emerald-400/[.08]"><HeartPulse size={19} className="text-emerald-300" aria-hidden="true" /></span><span className="min-w-0 flex-1"><strong className="block text-xs text-ink-primary">Ocorrências, ciclos e vacinas</strong><span className="mt-0.5 block text-[11px] leading-snug text-ink-muted">Registrar eventos e acompanhar o histórico informado</span></span>
              <ChevronRight size={17} className="shrink-0 text-emerald-300" aria-hidden="true" />
            </button>
            {panel === "profile" && (
              <div id={profileEditorId} ref={profileEditorRef} role="region" aria-label="Configurações do perfil de saúde" tabIndex={-1} className="scroll-mt-24 rounded-[24px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">
                <HealthProfileEditor personId={personId} profile={profile} onClose={() => setPanel(null)} />
              </div>
            )}
            <section id="meu-avatar" className="scroll-mt-24 overflow-hidden rounded-[24px] border border-emerald-300/20 border-l-2 border-l-emerald-300/40 bg-[radial-gradient(circle_at_12%_8%,rgba(110,231,183,.09),transparent_38%),linear-gradient(145deg,rgba(110,231,183,.035),rgba(8,12,19,.72))] p-3 shadow-[0_18px_50px_rgba(0,0,0,.16)]">
              <div className="flex items-center gap-3">
                {person?.avatar_url ? (
                  <img
                    src={person.avatar_url}
                    alt=""
                    className="h-10 w-10 rounded-full object-cover"
                  />
                ) : (
                  <UserRound size={24} className="text-emerald-400" />
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="min-w-0 break-words font-semibold leading-snug">
                    {person?.name || "Seu perfil"}
                  </h2>
                  <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <FenixMark size="xs" label />
                    <span className="text-[10px] leading-snug text-ink-muted">{age !== null ? `${age} anos · ` : ""}Corpo e medidas</span>
                  </div>
                </div>
                <button
                  type="button"
                  ref={profileButtonRef}
                  onClick={() => {
                    open("profile");
                    if (panel === "profile") {
                      profileEditorRef.current?.scrollIntoView({ block: "start", behavior: "auto" });
                      profileEditorRef.current?.focus({ preventScroll: true });
                    }
                  }}
                  aria-expanded={panel === "profile"}
                  aria-controls={profileEditorId}
                  aria-label="Editar perfil de saúde"
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surface-raised text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"
                >
                  <Settings size={18} />
                </button>
              </div>
              {/* VAULT_V330_HEALTH_AVATAR_HIERARCHY: full-width 3D preview on narrow phones. */}
              <div className="mt-3 grid grid-cols-1 items-start gap-3 min-[480px]:grid-cols-[minmax(0,46%)_minmax(0,1fr)]">
                <div className="min-w-0 overflow-hidden rounded-2xl border border-emerald-300/10 bg-emerald-300/[0.025] shadow-inner">
                  <HealthBody key={personId} preferenceKey={avatarPreferenceKey(person?.user_id||"",personId||"")} personName={person?.name||""} skin={profile?.skin_tone || SKIN_TONES[2]} devices={devices} body={bodyContext} onBodySelect={selectBody} onBrainSelect={()=>{const insight=!intelligence.error&&!intelligence.isLoading?avatarContext.primary:null;if(insight){setSelectedInsight(insight);return;}setBrainSummaryOpen(true);}} onDeviceSelect={id=>{if(!devices.some(d=>d.id===id&&d.person_id===personId&&d.user_id===person?.user_id))return;setEditDevice(id);open("device");}} attention={intelligence.isLoading||intelligence.error||brainPulse.isLoading||!brainPulse.top?0:avatarContext.rank} expanded />
                  <AvatarEvidenceStripM102 context={bodyContext} onOpenMood={()=>selectBody('mood')} />
                </div>
                <div className="grid min-w-0 grid-cols-2 gap-2 self-center min-[420px]:grid-cols-3 min-[480px]:block min-[480px]:space-y-2" aria-label="Medidas principais do perfil">
                  <div className="rounded-xl border border-surface-border/60 bg-black/10 px-3 py-2">
                    <p className="text-xs uppercase tracking-wide text-ink-faint">Altura</p>
                    <p className="mt-0.5 text-base font-semibold">
                      {profile?.height_cm ? `${profile.height_cm} cm` : "—"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => open("peso")}
                    className="block min-h-14 w-full rounded-xl border border-emerald-300/15 bg-emerald-300/[.04] px-3 py-2 text-left focus-visible:outline focus-visible:outline-emerald-300"
                  >
                    <p className="text-xs uppercase tracking-wide text-ink-faint">Último peso</p>
                    <p className="mt-0.5 text-base font-semibold">
                      {weight?.valor_numerico
                        ? `${weight.valor_numerico} kg`
                        : "Registrar"}
                    </p>
                    {weight && (
                      <p className="text-xs text-ink-muted">
                        {weight.data.split("-").reverse().join("/")}
                      </p>
                    )}
                  </button>
                  <div className="col-span-2 min-[420px]:col-span-1 rounded-xl border border-surface-border/60 bg-black/10 px-3 py-2">
                    <p className="text-xs uppercase tracking-wide text-ink-faint">IMC calculado</p>
                    <p className="mt-0.5 text-base font-semibold">{index ?? "—"}</p>
                  </div>
                </div>
               </div>
               <div className="mt-3">
                 <AvatarEvidenceLensM122 context={intelligence.context} userId={person?.user_id||""} personId={personId||""} today={today} insights={!intelligence.error&&!intelligence.isLoading?intelligence.insights:[]} onNavigate={goFromHealth} onExplain={(insight)=>setSelectedInsight(insight)} />
                 {/* VAULT_PL7_P2_FENIX_LINK — lente observacional independente do Brain clínico */}
                 <button type="button" onClick={() => goFromHealth('/saude/pharmalens')} className="mt-2 flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-violet-400/25 bg-violet-400/[.06] px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
                   <span className="min-w-0"><strong className="block text-xs text-violet-200">PharmaLens · fabricantes</strong><span className="mt-0.5 block text-[11px] leading-snug text-ink-muted">Trocas documentadas, doses e contexto de saúde para consulta</span></span><ChevronRight size={17} className="shrink-0 text-violet-300"/>
                 </button>
               </div>
               <details className="mt-2 rounded-xl border border-emerald-300/10 bg-void/15 px-3 text-[11px] text-ink-muted">
                 <summary className="flex min-h-11 cursor-pointer items-center text-emerald-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">Como explorar seu Avatar</summary>
                 <p className="pb-3 leading-relaxed">O 3D funciona quando o aparelho permite. Toque no avatar para ampliar e ajustar aparência, enquadramento e acessórios; a ilustração continua como alternativa. As marcações representam registros, não um diagnóstico.</p>
               </details>
              <ClinicalDisclosure id="avatar-corpo-sinais" title="Corpo e sinais · explorar regiões" description="Indicadores e registros por região do corpo" icon={<Activity size={18}/>} iconClassName="text-emerald-300">
                {() => <>
                <AvatarReadings records={records} devices={devices} personId={personId} userId={person?.user_id||""} today={today} onView={type=>{trigger("vibrate");setMetric(type);}} onAdd={open}/>
                <div className="mb-2 mt-1 flex flex-wrap gap-2" aria-label="Explorar dados de saúde por região">
                  <button type="button" onClick={()=>setMetric('sono')} className="min-h-11 rounded-full border border-violet-400/15 px-3 text-[11px] text-violet-200">Cabeça · sono</button>
                  <button type="button" onClick={()=>goFromHealth('/saude/exames')} className="min-h-11 rounded-full border border-sky-400/15 px-3 text-[11px] text-sky-200">Olhos · exames</button>
                  <button type="button" onClick={()=>setMetric('frequencia_cardiaca')} className="min-h-11 rounded-full border border-rose-400/15 px-3 text-[11px] text-rose-200">Tórax · batimentos</button>
                  <button type="button" onClick={()=>setMetric('caminhada')} className="min-h-11 rounded-full border border-amber-400/15 px-3 text-[11px] text-amber-200">Pernas · caminhada</button>
                </div>
                <div className="flex flex-wrap gap-2 border-t border-surface-border/60 pt-2" aria-label="Outros registros representados no avatar">
                  <button type="button" onClick={()=>selectBody('mood')} className="min-h-11 rounded-xl border border-violet-400/20 px-3 text-xs text-violet-300">Humor</button>
                  <button type="button" onClick={()=>goFromHealth('/saude/registros/relatorio')} className="min-h-11 rounded-xl border border-emerald-400/20 bg-emerald-400/[.04] px-3 text-xs font-semibold text-emerald-200">Resumo para consulta</button>
                  {bodyContext.surgeryAgenda.total>0?<button type="button" onClick={()=>selectBody('surgery')} className="min-h-11 rounded-xl border border-surface-border px-3 text-xs text-ink-muted">Cirurgias</button>:null}
                  {bodyContext.supports.length>0?<button type="button" onClick={()=>selectBody('equipment')} className="min-h-11 rounded-xl border border-surface-border px-3 text-xs text-ink-muted">Equipamentos</button>:null}
                </div>
              </>}
              </ClinicalDisclosure>
              {careRhythm && (careRhythm.sleep.days>0 || careRhythm.walk.days>0 || careRhythm.mood.declaredDays>0) && <button type="button" onClick={()=>goFromHealth('/saude/registros/relatorio')} className="mt-2 flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-violet-400/15 bg-violet-400/[.04] px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300" aria-label="Ver relatório de sono, caminhada e humor no período">
                <span className="min-w-0"><strong className="block text-[11px] text-violet-200">Rotina documentada · últimos 7 dias</strong><span className="mt-0.5 block text-[10px] leading-relaxed text-ink-muted">Sono {careRhythm.sleep.days} dia(s) · caminhada {careRhythm.walk.days} · humor {careRhythm.mood.declaredDays}</span></span><ChevronRight size={16} className="shrink-0 text-violet-300"/>
              </button>}
              <details className="mt-2 text-[11px] leading-relaxed text-ink-muted"><summary className="min-h-11 cursor-pointer py-3">Sobre o perfil e o IMC</summary><p className="pb-3">O avatar representa suas escolhas e os registros disponíveis. O IMC não mede composição corporal. {age !== null && age < 20 ? "A avaliação de crianças e adolescentes utiliza idade e crescimento." : "Interprete com seu histórico e avaliação profissional."} <a href="https://www.cdc.gov/bmi/about/" target="_blank" rel="noreferrer" className="underline">Fonte: CDC</a></p></details>
              {!profile && (
                <button
                  type="button"
                  onClick={() => open("profile")}
                  className="mt-3 w-full rounded-xl border border-emerald-400/20 p-3 text-xs font-semibold text-emerald-400"
                >
                  Completar meu perfil
                </button>
              )}
            </section>
            <section className="rounded-2xl border border-surface-border border-l-2 border-l-violet-300/40 bg-surface p-3">
              <div className="flex items-center gap-3">
                <span className={`rounded-xl p-3 ${!intelligence.error&&!intelligence.isLoading&&intelligence.insights.some(x=>x.urgencia==='alta'||x.gravidadeSeguranca==='critica')?'bg-rose-400/10 text-rose-300':!intelligence.error&&!intelligence.isLoading&&intelligence.insights.some(x=>x.urgencia==='media')?'bg-amber-400/10 text-amber-300':'bg-violet-400/10 text-violet-300'}`}><Brain size={20}/></span>
                <div className="min-w-0 flex-1">
                  <button type="button" aria-expanded={brainSummaryOpen} onClick={()=>setBrainSummaryOpen(v=>!v)} className="flex min-h-11 w-full items-center justify-between text-left text-sm font-semibold">VAULT Brain <ChevronDown size={16} className={brainSummaryOpen?"rotate-180":""}/></button>
                  <p className="mt-1 text-xs text-ink-muted">
                    {intelligence.isLoading
                      ? "Analisando os registros disponíveis…"
                      : intelligence.error ? "Não foi possível atualizar a análise. Seus registros continuam disponíveis." : avatarContext.primary?.titulo || "Sem destaque prioritário nos registros disponíveis."}
                  </p>
                  {!brainPulse.isLoading&&brainPulse.counters.snoozed>0?<p className="mt-1 text-xs text-amber-300">{brainPulse.counters.snoozed} acompanhamento(s) programado(s) fora das prioridades atuais</p>:null}
                </div>
              </div>
              {brainSummaryOpen && (!intelligence.error && avatarContext.items.length > 0 ? (
                <ul className="mt-3 space-y-2">
                  {avatarContext.items.map((item) => (
                    <li key={item.id} className="border-l-2 border-violet-300/25 bg-surface/70 py-2 pl-3 pr-2">
                      <button type="button" onClick={()=>setSelectedInsight(item)} className="flex min-h-11 w-full items-center gap-2 text-left text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><span className="flex-1">{item.titulo}</span><ChevronRight size={14} className="shrink-0 text-violet-300"/><span className="sr-only">Ver evidências</span></button>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">{item.mensagem}</p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                  {intelligence.isLoading
                    ? "Os padrões aparecem quando a análise terminar."
                    : intelligence.error ? "Tente consultar a análise completa novamente." : "Ainda não há padrões com amostra suficiente. O Vault mostra apenas o que os registros sustentam."}
                </p>
              ))}
              <button type="button" onClick={() => goFromHealth("/inteligencia/saude")} className="mt-2 flex items-center gap-1 text-xs font-semibold text-violet-300">
                Ver análise e histórico completos <ChevronRight size={15} />
              </button>
            </section>
            {/* M146: mapa completo só depois da Fênix; nenhuma rota foi removida. */}
            <details className="group rounded-[18px] border border-emerald-400/15 bg-surface/40 p-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-xs font-semibold text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">
                <span className="flex items-center gap-2"><HeartPulse size={17} className="text-emerald-300"/> Panorama, mapa e vínculos do cuidado</span>
                <ChevronDown size={16} className="shrink-0 text-emerald-300 transition-transform group-open:rotate-180"/>
              </summary>
              <div className="space-y-2 border-t border-surface-border/40 pt-3">
                <ClinicalDisclosure id="minha-saude-panorama" title="Panorama do cuidado" description="Tratamentos, acompanhamento e próximos passos registrados" icon={<HeartPulse size={18}/>} iconClassName="text-emerald-300">
                  {() => <PersonalHealthOverview command={intelligence.careCommand} onNavigate={goFromHealth}/>}
                </ClinicalDisclosure>
                <ClinicalDisclosure id="minha-saude-mapa-cuidado" title="Mapa do cuidado" description="Medicamentos, retiradas, SUS, documentos e prioridades com suas origens preservadas" icon={<HeartPulse size={18}/>} iconClassName="text-violet-300">
                  {() => <CareJourney360 command={intelligence.careCommand} onNavigate={goFromHealth} compact />}
                </ClinicalDisclosure>
                <ClinicalDisclosure id="minha-saude-relacoes" title="Explorar áreas relacionadas" description="Medicamentos, tratamentos, fornecimento e documentos · acesso sob demanda" icon={<HeartPulse size={18}/>} iconClassName="text-emerald-300">{() => <CareRelationshipRoutes onNavigate={goFromHealth} compact/>}</ClinicalDisclosure>
              </div>
            </details>
            {/* M145: Vínculos/continuidade após a Fênix e o destaque do Brain. */}
            <CareTrustPanelM119 context={intelligence.context} userId={person?.user_id || ""} personId={personId} onNavigate={goFromHealth} />
            <CareHorizonM121 context={intelligence.context} command={intelligence.careCommand} userId={person?.user_id || ""} personId={personId} today={today} onNavigate={goFromHealth} />
            {/* VAULT_V321_AVATAR_CARE: Avatar and urgent summary remain in the first fold. */}
            <DeferredHealthSection id="avatar-care-workspace" title="Acompanhamento do Avatar" description="Plano contextual, vínculos clínicos e preparação detalhada" icon={<Brain size={18}/>} badge="explorar">
              <AvatarCareWorkspace context={intelligence.context} command={intelligence.careCommand} userId={person?.user_id||""} topAlert={brainPulse.top} alerts={brainPulse.records} onNavigate={goFromHealth}/>
            </DeferredHealthSection>
            <DeferredHealthSection id="analises" title="Análises e tendências" description="Evolução das medidas e cobertura dos dados usados pelo Brain" icon={<BarChart3 size={18}/>} badge={intelligence.isLoading?"analisando":"sob demanda"}>
              {safetyCoverage&&<MedicationSafetyCoverage coverage={safetyCoverage} compact/>}
              <HealthTrendsExplorer records={records} userId={person?.user_id||""} personId={personId||""} today={today}/>
            </DeferredHealthSection>
            <DeferredHealthSection id="fontes" title="Fontes e sincronização" description="Aparelhos, Samsung Health, Health Connect e origem das medidas" icon={<Database size={18}/>} badge={`${active.length} ativo${active.length===1?"":"s"}`}>
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div><h2 className="font-semibold">Minha rede de dados</h2><p className="mt-0.5 text-xs text-ink-muted">{active.length} {active.length===1?'aparelho ativo':'aparelhos ativos'}</p></div>
                <button
                  type="button"
                  onClick={() => {
                    setEditDevice(null);
                    open("device");
                  }}
                  className="flex min-h-11 items-center gap-1 rounded-xl px-3 text-xs font-semibold text-emerald-400"
                >
                  <Settings size={15} />
                  Gerenciar
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {active.map((d) => (
                  <button
                    type="button"
                    key={d.id}
                    onClick={() => {
                      setEditDevice(d.id);
                      open("device");
                    }}
                    className="flex min-h-11 max-w-full items-center gap-2 rounded-xl border border-surface-border bg-surface px-3 py-2 text-xs"
                  >
                    <HealthDeviceIcon kind={d.kind} color={d.color} />
                    <span className="min-w-0 break-words leading-snug">{d.name}</span>
                  </button>
                ))}

              </div>
              {!active.length && (
                <p className="text-xs text-ink-muted">
                  Adicione relógio, anel ou medidor para identificar de onde vêm
                  suas medidas.
                </p>
              )}
              {archivedDevices.length > 0 && (
                <details className="text-xs text-ink-muted">
                  <summary className="cursor-pointer py-2">
                    Aparelhos arquivados
                  </summary>
                  {archivedDevices.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setEditDevice(d.id);
                          open("device");
                        }}
                        className="flex items-center gap-2 p-3"
                      >
                        <HealthDeviceIcon kind={d.kind} color={d.color} />
                        {d.name}
                      </button>
                    ))}
                </details>
              )}
            </section>
            <HealthConnectPanel key={personId} personId={personId} personName={person?.name || "esta pessoa"} devices={devices} />
            </DeferredHealthSection>
            {panel === "device" && (
              <div ref={deviceEditorRef} tabIndex={-1} className="scroll-mt-24 space-y-2 rounded-2xl border border-emerald-300/20 bg-surface p-3 focus:outline-none">
                <HealthDeviceEditor key={editDevice || "new"} personId={personId} device={deviceById.get(editDevice || "")} onClose={() => setPanel(null)}/>
                {editDevice?<button type="button" onClick={() => setArchive(editDevice)} className="w-full rounded-xl border border-surface-border p-3 text-xs text-ink-muted">{deviceById.get(editDevice)?.active?"Arquivar aparelho, preservando histórico":"Reativar aparelho"}</button>:null}
              </div>
            )}
            <DeferredHealthSection id="indicadores" title="Indicadores de saúde" description="Últimos valores registrados e acesso ao histórico de cada medida" icon={<ListChecks size={18}/>} badge={`${Object.keys(METRICS).length} tipos`}>
            <section className="space-y-3">
              <div className="flex items-end justify-between gap-3"><div><h2 className="font-semibold">Meus registros</h2><p className="mt-1 text-xs text-ink-muted">Valores recentes e acesso ao histórico</p></div><button type="button" onClick={()=>goFromHealth('/saude/registros')} className="min-h-11 shrink-0 text-xs font-semibold text-emerald-400">Ver todos</button></div>
              <div className="overflow-hidden rounded-2xl border border-surface-border bg-surface">
                {(Object.keys(METRICS) as HealthMetric[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => { trigger("vibrate"); setMetric(type); }}
                    className="flex min-h-[68px] w-full items-center gap-3 border-b border-surface-border/70 px-3 py-2.5 text-left transition-colors last:border-b-0 hover:bg-surface-raised/50 active:bg-surface-raised"
                  >
                    <span className={`grid size-9 shrink-0 place-items-center rounded-xl bg-surface-raised ${METRIC_TONES[type]}`}><HealthMetricIcon type={type} size={18} /></span>
                    <span className="min-w-0 flex-1"><span className="block text-xs font-semibold text-ink-primary">{METRICS[type].label}</span><span className="mt-0.5 block break-words text-[10px] leading-snug text-ink-muted">{latest(type)?`Atualizado em ${latest(type)!.data.split("-").reverse().join("/")}`:"Sem registro"}</span></span>
                    <strong className="min-w-0 max-w-[48%] break-words text-right text-xs font-semibold leading-snug text-ink-primary">{loading || isLoading ? "Carregando…" : value(type)}</strong>
                    <ChevronRight size={15} className="shrink-0 text-ink-muted" />
                  </button>
                ))}
              </div>
            </section>
            </DeferredHealthSection>
            {bodyPart?<AvatarBodyEvidence surgeryMarkerKey={bodyMarkerKey} onShowAllSurgeries={()=>selectBody("surgery")} part={bodyPart} context={bodyContext} onClose={()=>selectBody(null)} onWeight={()=>{selectBody(null);setMetric('peso');}} onEquipment={()=>{selectBody(null);setEditDevice(null);open('device');}}/>:null}
            <MetricHistoryLink personId={loading||isLoading||!person?.user_id?"":personId} today={today} onOpen={target=>{setInsightTarget(target);setMetric(target.type);}}/>
            {metric && <HealthMetricDetails key={metric+(insightTarget?.since||"")+(insightTarget?.until||"")} initialRange={insightTarget?.type===metric?insightTarget:undefined} type={metric} records={records} devices={devices} today={today} onClose={closeMetric} onAdd={() => { closeMetric(); open(metric); }} onRecord={id => goFromHealth(`/saude/registros/detalhes?id=${encodeURIComponent(id)}`)} />}
            {panel && Object.prototype.hasOwnProperty.call(METRICS, panel) && (
              <HealthMeasurementForm
                key={panel}
                type={panel as HealthMetric}
                personId={personId}
                devices={devices}
                onClose={() => setPanel(null)}
              />
            )}
            <button
              type="button"
              aria-expanded={panel === "water"}
              onClick={() => open(panel === "water" ? null : "water")}
              className="flex w-full items-center gap-3 rounded-[22px] border border-ice/20 bg-surface p-4 text-left"
            >
              <Droplets size={22} className="text-cyan-300" />
              <div className="flex-1">
                <p className="text-sm font-semibold">Hidratação</p>
                <p className="text-xs text-ink-muted">
                  Registrar água e ajustar sua meta
                </p>
              </div>
              <ChevronRight size={18} className="text-ink-muted" />
            </button>
            {panel === "water" && <HydrationPanel embedded />}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => goFromHealth("/saude/registros/novo")}
                className="flex items-center gap-2 rounded-2xl border border-coral/20 bg-coral/[0.06] p-4 text-left text-xs"
              >
                <Activity size={20} className="text-coral" />
                Sintomas e humor
              </button>
              <button
                type="button"
                onClick={() => goFromHealth("/saude/registros")}
                className="flex items-center gap-2 rounded-2xl border border-ice/20 bg-ice/[0.045] p-4 text-left text-xs"
              >
                <History size={20} className="text-ice" />
                Linha de cuidado
              </button>
              <button
                type="button"
                onClick={() => goFromHealth("/saude/rede")}
                className="col-span-2 flex items-center gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.045] p-4 text-left"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">
                  <Network size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold">Profissionais e locais</span>
                  <span className="mt-0.5 block text-[10px] text-ink-muted">Profissionais, locais e cuidado contínuo</span>
                </span>
                <ChevronRight size={16} className="text-emerald-300" />
              </button>
            </div>
            <DeferredHealthSection id="historico" title="Histórico por dia" description="Navegue pelas datas, filtre medidas e abra cada registro" icon={<CalendarRange size={18}/>} badge={`${daySummary.total} no dia`}>
            <section className="rounded-2xl bg-surface-raised/20 p-1">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold">Registros do dia</h2>
                <button
                  type="button"
                  onClick={() => goFromHealth("/saude/registros")}
                  className="text-xs text-ink-muted"
                >
                  Ver todos
                </button>
              </div>
              <div className="mb-3"><CustomDatePicker label="Dia do histórico" value={historyDate} maxDate={today} onChange={v => setHistoryDate(v || today)} /></div>
              <div className="mt-3 grid grid-cols-1 gap-1.5 min-[350px]:grid-cols-3 sm:gap-2">
                <button type="button" disabled={!adjacentDays.previous} onClick={()=>{if(adjacentDays.previous)setHistoryDate(adjacentDays.previous);}} className="min-h-11 min-w-0 rounded-xl border border-surface-border px-2 text-[11px] leading-snug text-ink-muted disabled:opacity-40">Anterior com dados</button>
                <button type="button" disabled={historyDate===today} onClick={()=>setHistoryDate(today)} className="min-h-11 rounded-xl border border-emerald-400/25 px-2 text-xs text-emerald-300 disabled:opacity-40">Hoje</button>
                <button type="button" disabled={!adjacentDays.next} onClick={()=>{if(adjacentDays.next)setHistoryDate(adjacentDays.next);}} className="min-h-11 min-w-0 rounded-xl border border-surface-border px-2 text-[11px] leading-snug text-ink-muted disabled:opacity-40">Próximo com dados</button>
              </div>
              <p className="mb-3 rounded-xl bg-black/15 px-3 py-2 text-xs leading-relaxed text-ink-muted">{daySummary.total} registros no dia · {daySummary.imported} importados · {daySummary.manual} manuais{daySummary.unknown>0?` · ${daySummary.unknown} sem origem informada`:""}</p>
              <div className="mb-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setFilter(null)}
                  aria-pressed={!filter}
                  className={`rounded-full border px-3 py-2 text-[10px] ${
                    !filter
                      ? "border-emerald-400/30 text-emerald-400"
                      : "border-surface-border text-ink-muted"
                  }`}
                >
                  Todos
                </button>
                {(Object.keys(METRICS) as HealthMetric[]).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setFilter(type)}
                    aria-label={`Filtrar ${METRICS[type].label}`}
                    aria-pressed={filter === type}
                    className={`rounded-full border p-2 ${
                      filter === type
                        ? "border-emerald-400/30"
                        : "border-surface-border"
                    } ${METRIC_TONES[type]}`}
                  >
                    <HealthMetricIcon type={type} size={16} />
                  </button>
                ))}
              </div>
              {visible.length ? (
                Array.from(dayGroups.entries()).filter(([,group])=>group.length>0).map(([type, group]) => (
                  <details key={`${historyDate}:${type}`} className="group border-t border-surface-border">
                    <summary className="flex min-h-11 cursor-pointer items-center gap-3 py-3 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400">
                      <span className={METRIC_TONES[type as HealthMetric]}><HealthMetricIcon type={type as HealthMetric} /></span>
                      <span className="flex-1">{METRICS[type as HealthMetric]?.label || type}</span>
                      <span className="text-ink-muted">{group.length} registro(s) · {group[0].horario || "—"}</span>
                      <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" />
                    </summary>
                    {group.map((r) => {
                  const d = deviceById.get(r.device_id || "");
                  return (
                    <button
                      type="button"
                      key={r.id}
                      onClick={() => goFromHealth(`/saude/registros/detalhes?id=${r.id}`)}
                      className="flex w-full items-center gap-3 border-t border-surface-border py-3 text-left"
                    >
                      <span className={METRIC_TONES[r.tipo as HealthMetric]}>
                        <HealthMetricIcon type={r.tipo as HealthMetric} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold">
                          {r.nome} · {r.valor_medicao || "Registrado"}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">
                          {r.data.split("-").reverse().join("/")} · {r.horario}{" "}
                          ·{" "}
                          {r.source === "samsung_manual"
                            ? "Samsung Health · manual"
                            : r.source === "health_connect" ? "Samsung Health · Health Connect" : "Registro manual"}
                        </p>
                        {d && (
                          <span className="mt-1 flex items-center gap-1 text-[10px] text-ink-muted">
                            <HealthDeviceIcon
                              kind={d.kind}
                              color={d.color}
                              size={12}
                            />
                            {d.name}
                          </span>
                        )}
                      </div>
                      <ChevronRight size={16} className="text-ink-muted" />
                    </button>
                  );
                })}
                  </details>
                ))
              ) : (
                <p className="text-xs text-ink-muted">
                  {isLoading
                    ? "Carregando registros…"
                    : "Nenhum registro neste recorte. Ausência de registro não significa ausência de atividade."}
                </p>
              )}
            </section>
            </DeferredHealthSection>
              </div>:null}
            </section>
          </>
        )}
      </div>
      <HealthInsightSheet
        insight={selectedInsight}
        onClose={()=>setSelectedInsight(null)}
        onNavigate={href=>{setSelectedInsight(null);goFromHealth(href);}}
        onOpenCentral={selectedInsight?()=>{const id=selectedInsight.id;setSelectedInsight(null);goFromHealth(`/inteligencia/alertas?insight=${encodeURIComponent(id)}`);}:undefined}
      />
      <ConfirmationModal
        isOpen={!!archive}
        onClose={() => setArchive(null)}
        onConfirm={archiveDevice}
        isLoading={busy}
        title="Atualizar aparelho"
        message="Os registros e seus vínculos serão preservados."
        confirmLabel={
          deviceById.get(archive || "")?.active
            ? "Arquivar"
            : "Reativar"
        }
      />
    </main>
  );
}
