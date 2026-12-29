// app/page.tsx
"use client";
import {CareContinuity} from "@/components/care-continuity/CareContinuity";
import { HomeFeatureOpportunity } from "@/components/health-intelligence/BrainFeatureDiscovery";
import { useRouteContinuityState } from "@/hooks/useVaultContinuity";
import {administrationFeedback} from "@/lib/user-operation-feedback";
import {HomeBrainPriorityCards} from "@/components/home/HomeBrainPriorityCards";
import {HomeBrainLedgerDetail} from "@/components/home/HomeBrainLedgerDetail";
import {NotificationQuickMenu} from "@/components/notifications/NotificationInboxExperience";
import {useMacro02ModeR5,useScopedMacro02Display} from "@/hooks/useMacro02ModeR5";
import {buildTodayTimelineItems} from "@/lib/today/build-timeline-items";
import {adaptTodayDoseCenter} from "@/lib/dose-premium/today-adapter";
import {premiumRoutineEvidence,projectPremiumDaySummary,homeRoutineDestination} from "@/lib/today/experience-day-summary";
import {hasKnownEmptyMedicationStock} from "@/lib/medication-availability";
import { selectHomeDocumentAlerts, countHomeTakenDoseLogs, selectHomeOverdueWithdrawals } from "@/lib/home/home-view-projections";
import { projectHomeDashboardAlerts } from "@/lib/home/home-dashboard-alerts";
import { selectHomeAttentionP4R3 } from "@/lib/home/home-attention-authority-p4-r3";
import { safeReturnTarget, withReturnTarget } from "@/lib/navigation/return-context";
import { formatVaultClinicalDateBR } from "@/lib/home/format-clinical-date";
import { TreatmentIdentityIconR03, useTreatmentIdentityColorResolverR03 } from "@/components/saude/TreatmentIdentityR03";
import { contextualWithdrawalHrefM2 } from "@/lib/careflow-m2/withdrawal-coherence";
import { CareFlowSummaryM2 } from "@/components/saude/CareFlowSummaryM2";
import { ExamAgendaM2 } from "@/components/saude/ExamAgendaM2";
import { ClinicalEpisodePulseP4 } from "@/components/home/ClinicalEpisodePulseP4";
import { TreatmentContinuityA4 } from "@/components/saude/TreatmentContinuityA4";
import { VaccinationAccessA8 } from "@/components/saude/VaccinationAccessA8";
import { A10ContextLink } from "@/components/saude/A10ContextLink";
import { A9ReadOnlySummary360 } from "@/components/saude/A9ReadOnlySummary360";
import { RehabM5AgendaStrip } from "@/components/saude/RehabM5AgendaStrip";
import { HospitalizationA5AgendaStrip } from "@/components/saude/HospitalizationA5AgendaStrip";
import {WithdrawalPreparationView} from "@/components/saude/WithdrawalPreparationSummary";
import {homeOperationalShortcut} from "@/lib/home/home-viva-p4";
import {homeEvidenceFacts} from "@/lib/home/context-evidence";
import {useSupplyOverview} from "@/hooks/useSupplyOverview";
import {brainV5PriorityReason} from "@/lib/health-intelligence/brain-v5";
import {activeHomeBrainPriority,continuityAlreadyPresented} from "@/lib/home/experience-brain-priority";
import {brainContextTitle,brainContextAnalysisDate} from "@/lib/health-intelligence/brain-context-title";
import {brainV5Presentation,type BrainV5Alert} from "@/lib/health-intelligence/brain-v5";
import {homeLedgerInsight,homeBrainMedicationIds,homeBrainCategory,continuityOwnsStockEvent,scopedBrainMedication} from "@/lib/home/organization-experience-refinement";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  Bell,
  Building2,
  Calendar,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  Clock,
  CheckCircle2,
  FileText,
  FlaskConical,
  FolderHeart,
  FolderLock,
  HeartPulse,
  Droplets,
  Info,
  Landmark,
  MapPin,
  Pill,
  Stethoscope,
  Store,
  Syringe,
  WalletCards,
} from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";

import { useAuth } from "@/hooks/useAuth";
import { usePersons } from "@/hooks/usePersons";
import { useDocuments } from "@/hooks/useDocuments";
import { useMedicamentos } from "@/hooks/useMedicamentos";
import { medicationsForOwner } from "@/lib/health-intelligence/medication-owner-scope";
import { useMedicos } from "@/hooks/useMedicos";
import { useFarmacias } from "@/hooks/useFarmacias";
import { useHospitais } from "@/hooks/useHospitais";
import { useLocais } from "@/hooks/useLocais";
import { useDoseLogs } from "@/hooks/useDoseLogs";
import { doseLogsRepository } from "@/lib/repositories/doseLogs";
import { civilDoseInstant } from "@/lib/dose-premium/review-intent";
import { readDoseUnit } from "@/lib/dose-premium/historical-unit";
import { captureHomeDoseReview, assertHomeReviewScope, homeReviewKey, indexHomeReviewRows, rowsForHomeReview, administrationPresentation } from "@/lib/dose-premium/home-review";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { useSharedHealthIntelligence as useHealthIntelligence } from "@/contexts/HealthIntelligenceContext";
import { useBrainV5Pulse } from "@/hooks/useBrainV5Pulse";
import { useRetiradas } from "@/hooks/useRetiradas";
import { MEDICATION_ALERT_PREF_EVENT } from "@/lib/health-intelligence/medication-alert-policy";
import { useLocalDay } from "@/hooks/useLocalDay";
import { isOverdueWithdrawal, openWithdrawalsDueBy, withdrawalDaysOverdue } from "@/lib/withdrawal-agenda";

import { useHapticFeedback } from "@/lib/haptics";
import { useToast } from "@/components/ToastProvider";
import { db } from "@/lib/db";

import {
  addDaysToLocalDate,
  alertLevelColor,
  getDocumentAlerts,
  type AlertLevel,
} from "@/lib/health-utils";

import {
  gerarAlertasVisaoGeral,
  type AlertaVisaoGeral,
  type HealthInsight,
} from "@/lib/health-insights";

import {
  buildMedicationCareOpportunities,
} from "@/lib/health-intelligence/medication-care-opportunities";
import {
  suppressOperationalOverlap,
} from "@/lib/health-intelligence/home-signal-orchestration";
import { buildDoseSlotIndex, doseSlotIsResolved, resolveDoseSlot } from "@/lib/dose-slot-authority";

import { PageTransition } from "@/components/PageTransition";
import {VitalContextCard} from "@/components/vital/VitalContextCard";
import { ClinicalDisclosure } from "@/components/saude/ClinicalDisclosure";
import { CardListSkeleton } from "@/components/loading/CardListSkeleton";
import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";
import { MedicationCareOpportunityQueue } from "@/components/saude/MedicationCareOpportunityQueue";
import {
  PendingDosesModal,
  type PendingDose,
  type PendingDoseResolution,
} from "@/components/PendingDosesModal";
import { HealthInsightExplanationSheet } from "@/components/health-intelligence/HealthInsightExplanationSheet";
import { HomeCommandCenter, HomeMedicationAccess } from "@/components/home/HomeCommandCenter";
import { useCareFlowM2 } from "@/hooks/useCareFlowM2";
import { HomeEssentialToggleM118 } from "@/components/home/HomeEssentialToggleM118";
import { buildHomeFinancialSummary } from "@/lib/home/financial-summary";
import { buildHomeDoseProgress } from "@/lib/home/dose-progress";
import { nextHomeRoutineDoseP71 } from "@/lib/home/next-routine-dose-p71";
import { routineNarrativeP7R3 } from "@/lib/home/routine-narrative-p7r3";
import { HomeActionNowCardP7R3, type HomeContextKind360 } from "@/components/home/HomeActionNowCardP7R3";
import { countHomeTodayAppointments } from "@/lib/home/appointment-metrics";
import { selectHomeDayEvents } from "@/lib/home/appointment-day-selection";
import { buildHomePendingDoseProjection } from "@/lib/home/pending-dose-projection";
import { buildHomePendingBrief } from "@/lib/home/home-pending-brief";
import { HomeQuickMetrics } from "@/components/home/HomeQuickMetrics";
import { HomeAgendaBreakdown } from "@/components/home/HomeAgendaBreakdown";
import { HomeDoseQuantityFollowUp } from "@/components/home/HomeDoseQuantityFollowUp";
import { HomeDailyHero } from "@/components/home/HomeDailyHero";
import { HomeAttentionRail } from "@/components/home/HomeAttentionRail";
import { homeAdministrativeWithdrawalAlertsP5P4, continuationWithdrawalAlreadyVisibleP5 } from "@/lib/home/home-withdrawal-single-surface-p5-p4";
import { HomeBrainEvidenceGroup } from "@/components/home/HomeBrainEvidenceGroup";
import { groupHomeBrainEvidence } from "@/lib/home/brain-evidence-groups";
import { homeAgendaCountsM147, homeAgendaBucketM147, sortHomeWithdrawalsM147, mergeExactWithdrawalAliasesM147 } from "@/lib/home/home-agenda-m147";
import { HomeSectionNav } from "@/components/home/HomeSectionNav";
import { VaultUpdateHomePromptM117 } from "@/components/updates/VaultUpdateHomePromptM117";
import { VaultBrainCommand } from "@/components/health-intelligence/VaultBrainCommand";
import { AlertRow, getAlertIcon, type DashboardAlert } from "@/components/home/HomeAlertRow";

// ============================================================
// HELPERS
// ============================================================

function getCurrentTimeHHMM(): string {
  return new Date().toLocaleTimeString(
    "pt-BR",
    {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }
  );
}


function mapUrgenciaToAlertLevel(
  urgencia:
    AlertaVisaoGeral["urgencia"]
): AlertLevel {
  switch (urgencia) {
    case "alta":
      return "urgente";

    case "media":
      return "atencao";

    default:
      return "ok";
  }
}

// ============================================================
// ALERTAS DA HOME
// ============================================================

// ============================================================
// HOME
// ============================================================

export default function HomePage() {
 const macro02Mode=useMacro02ModeR5();
  const resolveTreatmentColor = useTreatmentIdentityColorResolverR03();
 const {events:homeCareFlowEvents=[]}=useCareFlowM2();
 const supplyOverview=useSupplyOverview();
 const sourceNotesById=useMemo(() => new Map((supplyOverview?.renewals||[]).filter(r=>r.id).map(r=>[r.id!,r])),[supplyOverview?.renewals]);
  const router = useRouter();
  useRouteContinuityState("/");

  const {
    trigger,
  } = useHapticFeedback();
  const { showToast } = useToast();

  const {
    user,
    loading:
      authLoading,
  } = useAuth();

  const persons =
    usePersons();

  const {
    activePersonId,
  } =
    useActivePersonId();

  const macro02ModeForDisplay=useScopedMacro02Display(macro02Mode,authLoading?null:user?.id,activePersonId);
  const homeDoseScopeRef=useRef({user_id:user?.id??"",person_id:activePersonId??""});
  homeDoseScopeRef.current={user_id:user?.id??"",person_id:activePersonId??""};

  const healthIntelligence =
    useHealthIntelligence();

  // Ledger-only: não executa uma segunda análise clínica na Home.
  const brainV5Pulse = useBrainV5Pulse();

  const hoje = useLocalDay();
  const homeContextFacts=useMemo(()=>homeEvidenceFacts(healthIntelligence.context,brainV5Pulse.records,user?.id||"",activePersonId||"",hoje),[healthIntelligence.context,brainV5Pulse.records,user?.id,activePersonId,hoje]);

  const ontem =
    addDaysToLocalDate(
      hoje,
      -1
    );

  // ==========================================================
  // RELÓGIO REATIVO
  // ==========================================================

  const [
    horaAtual,
    setHoraAtual,
  ] =
    useState(
      getCurrentTimeHHMM
    );

  useEffect(() => {
    const updateClock =
      () => {
        setHoraAtual(
          getCurrentTimeHHMM()
        );
      };

    updateClock();

    const interval =
      window.setInterval(
        updateClock,
        30_000
      );

    return () => {
      window.clearInterval(
        interval
      );
    };
  }, []);

  // ==========================================================
  // PESSOA ATIVA
  // ==========================================================

  const activePerson =
    useMemo(() => {
      if (
        !activePersonId
      ) {
        return null;
      }

      return (
        persons.find(
          (person) =>
            person.id ===
            activePersonId
        ) || null
      );
    }, [
      persons,
      activePersonId,
    ]);

  const displayName =
    activePerson?.name ||
    user?.user_metadata
      ?.full_name ||
    user?.email?.split(
      "@"
    )[0] ||
    "Usuário";

  const avatarUrl =
    activePerson?.avatar_url ||
    user?.user_metadata
      ?.avatar_url;

  // ==========================================================
  // DOCUMENTOS
  // ==========================================================

  const documents =
    useDocuments(
      activePersonId ||
        undefined
    );

  // ==========================================================
  // MEDICAMENTOS
  // ==========================================================

  const {
    medicamentos:
      medicamentosTodas,
    isLoading: medicationsLoading,
  } =
    useMedicamentos();

  // R9 R7: a Home e Hoje compartilham o mesmo isolamento por conta e pessoa.
  const medicamentos = useMemo(
    () => medicationsForOwner(medicamentosTodas, activePersonId, user?.id),
    [medicamentosTodas, activePersonId, user?.id],
  );

  const medicamentosAtivos =
    useMemo(
      () =>
        medicamentos.filter(
          (
            medicamento: any
          ) =>
            medicamento.status !==
            "descontinuado"
        ),
      [medicamentos]
    );

  const medicamentosById =
    useMemo(
      () => new Map(medicamentos.map((medicamento: any) => [medicamento.id, medicamento])),
      [medicamentos]
    );

  // ==========================================================
  // ENTIDADES GLOBAIS
  // ==========================================================

  const {
    medicos = [],
  } =
    useMedicos();

  const {
    farmacias = [],
  } =
    useFarmacias();

  const {
    hospitais = [],
  } =
    useHospitais();

  const {
    locais = [],
  } =
    useLocais();

  // ==========================================================
  // DOSE LOGS
  // ==========================================================

  const {
    doseLogs,
    isLoading: doseLogsHojeLoading,

  } =
    useDoseLogs(
      hoje,
      user?.id ?? null
    );

  const {
    doseLogs:
      doseLogsOntem,
    isLoading: doseLogsOntemLoading,

  } =
    useDoseLogs(
      ontem,
      user?.id ?? null
    );

  // Um agendamento explícito não desaparece da Home depois de "ontem".
  // A consulta é reativa e restrita à pessoa/conta; só inclui dias anteriores
  // aos slots que os hooks de hoje e ontem já carregam.
  const plannedEarlier = useLiveQuery(
    () => activePersonId && user?.id
      ? db.doseLogs.where("[user_id+person_id]").equals([user.id, activePersonId]).filter(log =>
          log.dose_kind === "planned" &&
          log.data < ontem && !log.tomado_em && !log.ignorado_em).toArray()
      : [],
    [activePersonId, user?.id, ontem]
  );

  // Uma única leitura reativa sustenta a fila limitada de revisão (7 dias).
  // Ausência de log continua sendo apenas "sem desfecho", nunca não adesão.
  const reviewDoseLogs = useLiveQuery(
    () => activePersonId && user?.id
      ? db.doseLogs.where("[user_id+person_id+data]")
          .between([user.id,activePersonId,addDaysToLocalDate(hoje,-6)],
                   [user.id,activePersonId,hoje],true,true)
          .sortBy("id")
      : [],
    [activePersonId, user?.id, hoje]
  );

  // ==========================================================
  // ENTIDADES CLÍNICAS PERSON-SCOPED
  // ==========================================================

  // V260: uma assinatura indexada substitui cinco observadores independentes.
  // O snapshot carrega a identidade do proprietário para nunca renderizar o
  // resultado atrasado da pessoa/conta anterior durante uma troca de perfil.
  const homeClinicalData = useLiveQuery(async () => {
    if (!activePersonId || !user?.id) return null;
    const owner = [user.id, activePersonId] as [string, string];
    const [tratamentos, exames, renovacoes, consultas, cirurgias] = await Promise.all([
      db.tratamentos.where("[user_id+person_id]").equals(owner).toArray(),
      db.exames.where("[user_id+person_id]").equals(owner).toArray(),
      db.renovacoes.where("[user_id+person_id]").equals(owner).toArray(),
      db.consultas.where("[user_id+person_id]").equals(owner).toArray(),
      db.cirurgias.where("[user_id+person_id]").equals(owner).toArray(),
    ]);
    return { userId: user.id, personId: activePersonId, tratamentos, exames, renovacoes, consultas, cirurgias };
  }, [activePersonId, user?.id]);
  const homeClinicalReady = Boolean(homeClinicalData && homeClinicalData.userId === user?.id && homeClinicalData.personId === activePersonId);
  const tratamentos = homeClinicalReady ? homeClinicalData!.tratamentos : [];
  const exames = homeClinicalReady ? homeClinicalData!.exames : [];
  const renovacoes = homeClinicalReady ? homeClinicalData!.renovacoes : [];
  const consultas = homeClinicalReady ? homeClinicalData!.consultas : [];
  const cirurgias = homeClinicalReady ? homeClinicalData!.cirurgias : [];

  const {
    retiradas,
  } =
    useRetiradas();

  // ==========================================================
  // COMPROMISSOS DE HOJE
  // ==========================================================

  const consultasHoje =
    useMemo(
      () =>
        selectHomeDayEvents(consultas, hoje, true),
      [
        consultas,
        hoje,
      ]
    );

  const examesHoje =
    useMemo(
      () =>
        selectHomeDayEvents(exames, hoje, false),
      [
        exames,
        hoje,
      ]
    );

  const cirurgiasHoje =
    useMemo(
      () =>
        selectHomeDayEvents(cirurgias, hoje, true),
      [
        cirurgias,
        hoje,
      ]
    );

  const retiradasHoje =
    useMemo(
      () => openWithdrawalsDueBy(retiradas, hoje),
      [
        retiradas,
        hoje,
      ]
    );

  const retiradasAtrasadas = useMemo(
    () => selectHomeOverdueWithdrawals(retiradasHoje, hoje),
    [retiradasHoje, hoje]
  );

  // VAULT_M147_P1_AGENDA: hora local declarada, ordem e visibilidade sem alterar eventos.
  const retiradasAgendaM147 = useMemo(() =>
    sortHomeWithdrawalsM147(retiradasHoje, hoje, horaAtual), [retiradasHoje, hoje, horaAtual]);
  const resumoAgendaM147 = useMemo(() => homeAgendaCountsM147([
    ...consultasHoje.map(item=>({data:item.data,horario:item.horario})),
    ...cirurgiasHoje.map(item=>({data:item.data,horario:item.horario})),
    ...examesHoje.map(item=>({data:item.data,horario:item.horario})),
    ...retiradasHoje.map(item=>({data:item.data,horario:item.horario})),
  ],hoje,horaAtual),[consultasHoje,cirurgiasHoje,examesHoje,retiradasHoje,hoje,horaAtual]);

  // P7 FIX9: o mesmo ID fica em UMA superficie administrativa na Agenda.
  // A origem useRetiradas ja e restrita a user.id + activePersonId.
  const renderRetiradaAgendaP7 = (retirada: (typeof retiradasAgendaM147)[number]) => {
    const medicamentoLigado = medicamentosById.get(retirada.medicamento_id);
    const medicamentoNome = (retirada.medicamento_nome || medicamentoLigado?.nome || "").trim();
    const medicamentoFormato = String(medicamentoLigado?.formato || "").toLowerCase();
    const usaGotas = /gotas|solu[cç][aã]o|l[ií]quido|spray|col[ií]rio/.test(medicamentoFormato);
    const acquisitionKind = String(medicamentoLigado?.tipo_aquisicao || "").toLowerCase();
    const isSusWithdrawal = acquisitionKind === "sus";
    const isPurchasedWithdrawal = acquisitionKind === "comprado";
    const linkedTreatments = tratamentos.filter((treatment: any) =>
      Array.isArray(medicamentoLigado?.tratamento_ids) && medicamentoLigado.tratamento_ids.includes(treatment.id)
    );
    const treatmentAccent = linkedTreatments.length === 1 ? resolveTreatmentColor(linkedTreatments[0]) : null;
    const treatmentLabel = linkedTreatments.length === 1
      ? linkedTreatments[0]?.nome
      : linkedTreatments.length > 1 ? `${linkedTreatments.length} tratamentos` : null;
    const bucket = homeAgendaBucketM147(retirada, hoje, horaAtual);
    const dias = withdrawalDaysOverdue(retirada.data, hoje);
    const status = bucket === "pendente_anterior"
      ? `Pendente há ${dias} dia${dias === 1 ? "" : "s"}`
      : bucket === "horario_passado" ? "Horário previsto já passou"
      : bucket === "ainda_hoje" ? "Prevista para hoje"
      : "Sem horário confirmado";
    return <button type="button" key={retirada.id}
      aria-label={`Conferir retirada de ${medicamentoNome || "medicamento não identificado"}. ${status}`}
      onClick={() => { trigger("vibrate"); router.push(withReturnTarget(`/saude/retiradas/detalhes?id=${retirada.id}`, "/")); }}
      data-vault-withdrawal-relational-card
      className="flex min-h-[78px] w-full items-center justify-between gap-3 rounded-[18px] border border-emerald-300/15 bg-gradient-to-r from-emerald-300/[.045] to-surface/65 px-3 py-2.5 text-left shadow-sm transition-colors active:bg-surface-raised/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
      style={treatmentAccent ? { borderLeftWidth: 3, borderLeftColor: treatmentAccent } : undefined}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl border ${medicamentoLigado ? "border-surface-border/40 bg-surface-raised/45" : "border-emerald-300/15 bg-emerald-300/[.065] text-emerald-200"}`} aria-hidden="true">
        {medicamentoLigado ? <MedicationFormatIcon formato={medicamentoLigado.formato} cores={medicamentoLigado.cores} size={27}/> : <Pill size={17}/>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-bold text-ink-primary">{medicamentoNome || "Medicamento não identificado"}</span>
        <span className="mt-0.5 block truncate text-[11px] text-ink-muted">{isSusWithdrawal ? "Retirada programada no SUS" : isPurchasedWithdrawal ? "Retirada em farmácia / compra" : "Retirada programada"}</span>
        {treatmentLabel && <span data-vault-withdrawal-treatment className="mt-1 inline-flex max-w-full truncate rounded-md border px-1.5 py-0.5 text-[9px] font-semibold" style={treatmentAccent ? { borderColor: `${treatmentAccent}35`, backgroundColor: `${treatmentAccent}12`, color: treatmentAccent } : undefined}>{treatmentLabel}</span>}
        <span className={`mt-1 block truncate text-[10px] font-semibold ${bucket === "pendente_anterior" || bucket === "horario_passado" ? "text-coral" : "text-emerald-300"}`}>{status} · {formatVaultClinicalDateBR(retirada.data)}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1"><span className="font-mono text-xs font-bold text-emerald-300">{retirada.horario || "Revisar"}</span><ChevronRight size={14} className="text-emerald-300" aria-hidden="true"/></span>
    </button>;
  };

  // R9 R8: contabiliza apenas eventos já filtrados pelos repositórios; nenhuma nova leitura.
  const totalCompromissosHoje = countHomeTodayAppointments({
    consultations: consultasHoje,
    exams: examesHoje,
    surgeries: cirurgiasHoje,
    withdrawals: retiradasHoje.filter(item => item.data === hoje),
  });

  // ==========================================================
  // DOSES PENDENTES
  // ==========================================================

  // Premium Home reads the very same timeline builder and Macro02 adapter as Hoje.
  // No second clinical engine, no writer and no full-history read for this summary.
  const premiumHomeView=useMemo(()=>{
    const scope={user_id:user?.id??"",person_id:activePersonId??""};
    const ready=macro02ModeForDisplay==='premium'&&homeClinicalReady&&!medicationsLoading&&!doseLogsHojeLoading;
    const items=ready?buildTodayTimelineItems({
      medicamentos,doseLogs,medicos,tratamentos,farmacias,hospitais,
      historicoDoses:doseLogs,registros:[],renovacoes,dataSelecionada:hoje,isHoje:true,
      userId:user?.id,personId:activePersonId||undefined,
    }):[];
    const slots=buildDoseSlotIndex(doseLogs,{userId:user?.id,personId:activePersonId||undefined});
    return adaptTodayDoseCenter({scope,snapshotScope:scope,snapshotDay:hoje,day:hoje,today:hoje,now:horaAtual,asOf:new Date().toISOString(),
      load:ready?"ready":"loading",items,logs:doseLogs,
      keyOf:item=>item.logId?`log:${item.logId}`:JSON.stringify([item.medicamentoId,hoje,item.horario]),
      isRoutine:premiumRoutineEvidence,isEligible:()=>false,stockState:()=>'unknown',
      resolveSlot:item=>resolveDoseSlot(slots,item.medicamentoId||"",hoje,item.horario),
      plannedQuantityLabel:()=>undefined,
    });
  },[macro02ModeForDisplay,homeClinicalReady,medicationsLoading,doseLogsHojeLoading,medicamentos,doseLogs,medicos,tratamentos,farmacias,hospitais,renovacoes,user?.id,activePersonId,hoje,horaAtual]);
  const premiumHomeSummary=projectPremiumDaySummary(premiumHomeView);
  const doseProjectionReady=!medicationsLoading&&!doseLogsHojeLoading&&!doseLogsOntemLoading&&plannedEarlier!==undefined&&reviewDoseLogs!==undefined
    &&(macro02ModeForDisplay==='legacy'||macro02ModeForDisplay==='premium'&&premiumHomeView.ready);
  const dosesPendentesAtrasadas = useMemo<PendingDose[]>(() => {
    if(!doseProjectionReady)return [];
    const reviewIndex=indexHomeReviewRows([...(reviewDoseLogs??[]),...(plannedEarlier??[]),...doseLogsOntem,...doseLogs]);
    const backlog = buildHomePendingDoseProjection({
    medications: medicamentosAtivos,
    reviewLogs: reviewDoseLogs??[],
    plannedEarlier: plannedEarlier??[],
    yesterdayLogs: doseLogsOntem,
    todayLogs: doseLogs,
    userId: user?.id,
    personId: activePersonId || undefined,
    today: hoje,
    yesterday: ontem,
    currentTime: horaAtual,
  });
    // Older occurrences retain the existing bounded review authority. The current
    // day is the canonical Center partition, not an independent pending calculation.
    const current=macro02ModeForDisplay==='premium'?[...premiumHomeView.groups.overdue,...premiumHomeView.groups.due_now].filter(row=>row.routine).map(row=>({
      medicamentoId:row.medication_id,nome:row.name,formato:row.format,cores:row.colors,data:row.day,horario:row.hour,diaLabel:"Hoje" as const,
      stockUnavailable:Boolean(medicamentosById.get(row.medication_id)&&hasKnownEmptyMedicationStock(medicamentosById.get(row.medication_id))),
    })):null;
    const reviewRows=current?[...backlog.filter(row=>row.data!==hoje),...current]:backlog;
    return reviewRows.map(dose=>{const scope={user_id:user?.id??"",person_id:activePersonId??"",medicamento_id:dose.medicamentoId,data:dose.data,horario:dose.horario};const medication=medicamentosById.get(dose.medicamentoId);return {...dose,review:{...captureHomeDoseReview(scope,rowsForHomeReview(reviewIndex,scope),medication?.estoque_unidade_por_dose),habitual:medication?.contexto_clinico_m1?.dose_habitual_r02,presentation:medication&&administrationPresentation(medication),stockRow:medication}};});
  }, [
    medicamentosById,
    doseProjectionReady,
    macro02ModeForDisplay,premiumHomeView,
    medicamentosAtivos,
    reviewDoseLogs,
    plannedEarlier,
    doseLogsOntem,
    doseLogs,
    user?.id,
    activePersonId,
    hoje,
    ontem,
    horaAtual,
  ]);

  // P9: explicação enxuta, somente evidência de slots já abertos.
  const homePendingBrief = useMemo(() => buildHomePendingBrief(dosesPendentesAtrasadas), [dosesPendentesAtrasadas]);

  const dosesTomadasHoje = useMemo(
    () => countHomeTakenDoseLogs(doseLogs),
    [doseLogs]
  );

  const doseProgress = useMemo(
    () => buildHomeDoseProgress(medicamentosAtivos, doseLogs),
    [medicamentosAtivos, doseLogs]
  );
  const totalDosesPlanejadasHoje = macro02ModeForDisplay==='premium'?premiumHomeSummary.total:doseProgress.planned;
  const dosesTomadasDaRotinaHoje = macro02ModeForDisplay==='premium'?premiumHomeSummary.taken:doseProgress.taken;
  const progressoDosesHoje = macro02ModeForDisplay==='premium'?premiumHomeSummary.adherencePercent??0:doseProgress.percentage;
  const homeRoutineReady=macro02ModeForDisplay==='legacy'&&!medicationsLoading&&!doseLogsHojeLoading||macro02ModeForDisplay==='premium'&&premiumHomeSummary.ready&&!premiumHomeSummary.conflict;
  const extrasTakenToday=macro02ModeForDisplay==='premium'?premiumHomeSummary.extra:Math.max(0, dosesTomadasHoje - dosesTomadasDaRotinaHoje);
  const proximaDoseContinuosP71 = useMemo(() =>
    nextHomeRoutineDoseP71(medicamentosAtivos, doseLogs || [], horaAtual),
    [medicamentosAtivos, doseLogs, horaAtual]
  );
  const contextoRotinaP71 = proximaDoseContinuosP71
    ? `${proximaDoseContinuosP71.overdue ? "Revisar horário" : "Próxima"}: ${proximaDoseContinuosP71.name} · ${proximaDoseContinuosP71.time}`
    : totalDosesPlanejadasHoje > 0 && dosesTomadasDaRotinaHoje === totalDosesPlanejadasHoje
      ? "Registros de doses contínuas concluídos hoje" : "Confira os horários e registros em Hoje";


  // ==========================================================
  // MOTOR CANÔNICO DE ALERTAS
  // ==========================================================

  const healthInsights =
    useMemo(
      () =>
        gerarAlertasVisaoGeral({
          medicamentos:
            medicamentosAtivos,

          consultas,

          exames,

          cirurgias,

          retiradas,
        }),
      [
        medicamentosAtivos,
        consultas,
        exames,
        cirurgias,
        retiradas,
      ]
    );

  const documentInsights = useMemo(
    () => !activePersonId ? [] : selectHomeDocumentAlerts(documents || [], activePersonId),
    [documents, activePersonId]
  );

  const operationalAlerts = useMemo<DashboardAlert[]>(() => {
    const base = projectHomeDashboardAlerts(healthInsights, documentInsights, {
      getLevel: mapUrgenciaToAlertLevel, getIcon: getAlertIcon, getColor: alertLevelColor,
    });
    return base.map(alert=>{
      if(alert.kind==="consulta")return {...alert,icon:<Stethoscope size={18} className="text-sky-300"/>};
      if(!["estoque","receita","sus"].includes(alert.kind))return alert;
      const evidence=healthInsights.find(item=>item.id===alert.id);
      if(!evidence?.entidadeId)return alert;
      const event=retiradas.find(row=>row.id===evidence.entidadeId && row.user_id===user?.id && row.person_id===activePersonId);
      const medId=event?.medicamento_id || (evidence.link.startsWith("/saude/medicamentos/detalhes?")?evidence.entidadeId:null);
      const med=medId ? medicamentosById.get(medId) : null;
      if(!med || med.user_id!==user?.id || med.person_id!==activePersonId)return alert;
      return {...alert,icon:<MedicationFormatIcon formato={med.formato} cores={med.cores} size={26}/>};
    });
  },[healthInsights,documentInsights,retiradas,medicamentosById,user?.id,activePersonId]);

  /*
   * Alertas imediatos continuam no bloco Atenção.
   *
   * Esta seleção contém somente padrões longitudinais:
   * - com destino navegável;
   * - confiança média ou alta;
   * - sem repetir estoque e renovação;
   * - limitados para não sobrecarregar a Home.
   */
  const rawLongitudinalHighlights =
    healthIntelligence.highlights;

  // V228: atualizar cards quando o usuário personaliza alertas de um SOS.
  const [medAlertRevision,setMedAlertRevision] = useState(0);
  useEffect(() => {
    const updated=()=>setMedAlertRevision(value=>value+1);
    window.addEventListener(MEDICATION_ALERT_PREF_EVENT,updated);
    return ()=>window.removeEventListener(MEDICATION_ALERT_PREF_EVENT,updated);
  },[]);
  const medicationCareOpportunities =
    useMemo(
      () =>
        buildMedicationCareOpportunities({
          medicamentos:
            medicamentosAtivos,

          tratamentos,

          renovacoes,

          retiradas,
          documents,
          links: healthIntelligence.context?.prescriptionLinks,

          limit:
            8,
        }),
      [
        medicamentosAtivos,
        tratamentos,
        renovacoes,
        retiradas,
        documents,
        healthIntelligence.context?.prescriptionLinks,
        medAlertRevision,
      ]
    );

  const primaryMedicationCareOpportunity =
    medicationCareOpportunities[0] ??
    null;

  const rawPrimaryCareCommandM2 =
    healthIntelligence.careCommand?.decision?.lane === "now" ||
    healthIntelligence.careCommand?.decision?.lane === "prepare"
      ? healthIntelligence.careCommand.decision
      : null;

  // VAULT_HOME_INTELLIGENCE_ORCHESTRATION_V96
  // Atenção é operacional; Intelligence é analítico.
  const longitudinalHighlights =
    useMemo(
      () =>
        suppressOperationalOverlap(
          rawLongitudinalHighlights,
          medicationCareOpportunities
        ),
      [
        rawLongitudinalHighlights,
        medicationCareOpportunities,
      ]
    );

  // M133: somente projeção visual; todos os insights originais permanecem na lista.
  const activePriorityBrain=useMemo(()=>user?.id&&activePersonId&&brainV5Pulse.scopeKey===JSON.stringify([user.id,activePersonId])?activeHomeBrainPriority(brainV5Pulse.records,activePersonId,new Date().toISOString()):[],[brainV5Pulse.records,brainV5Pulse.scopeKey,user?.id,activePersonId,horaAtual]);
  const promotedBrainIds=useMemo(()=>new Set(activePriorityBrain.map(item=>item.insight_id)),[activePriorityBrain]);
  const homeBrainPriorityVisible=activePriorityBrain.slice(0,3);
  const remainingBrainHighlights=useMemo(()=>longitudinalHighlights.filter(item=>!promotedBrainIds.has(item.id)),[longitudinalHighlights,promotedBrainIds]);
  const homeBrainGroups = useMemo(() => groupHomeBrainEvidence(remainingBrainHighlights), [remainingBrainHighlights]);

  const safePrimaryCareCommandM2=useMemo(()=>contextualWithdrawalHrefM2(rawPrimaryCareCommandM2,medicamentosAtivos,retiradas),[rawPrimaryCareCommandM2,medicamentosAtivos,retiradas]);
  // Mantém a única autoridade usada pela Home, porém já reconciliada.
  const primaryCareCommand = safePrimaryCareCommandM2;

  const resumoContextual =
    useMemo(
      () => {
        if (
          dosesPendentesAtrasadas.length >
          0
        ) {
          return {
            eyebrow:
              "Ação agora",

            title:
              dosesPendentesAtrasadas.length ===
              1
                ? "Uma dose está aguardando"
                : `${dosesPendentesAtrasadas.length} doses estão aguardando`,

            description:
              homePendingBrief.description,

            color:
              "#FB7185",
            href: "/?open=pending-doses",
          };
        }

        // Do not let a generic Brain prescription prompt override the
        // evidence-based purchase step for the SAME medication.
        if (primaryCareCommand && !medicationCareOpportunities.some(
          item => item.medicamentoId === primaryCareCommand.medicationId &&
            item.careStage === "acquisition_needed" &&
            primaryCareCommand.href.includes("/nova-receita")
        )) {
          return {
            eyebrow: primaryCareCommand.lane === "now" ? "Ação agora" : "Próxima etapa",
            title: primaryCareCommand.title,
            description: [primaryCareCommand.reason, primaryCareCommand.supplyRoute ? `Origem: ${primaryCareCommand.supplyRoute}.` : ""].filter(Boolean).join(" "),
            color: primaryCareCommand.lane === "now" ? "#FB7185" : "#FBBF24",
            href: primaryCareCommand.href,
          };
        }

        if (
          primaryMedicationCareOpportunity &&
          primaryMedicationCareOpportunity.level !==
            "planning"
        ) {
          return {
            eyebrow:
              primaryMedicationCareOpportunity.level ===
              "urgent"
                ? "Atenção ao tratamento"
                : "Planejamento",

            title: primaryMedicationCareOpportunity.title,

            description: primaryMedicationCareOpportunity.message,


            color:
              primaryMedicationCareOpportunity.level ===
              "urgent"
                ? "#FB7185"
                : "#FBBF24",
            href: primaryMedicationCareOpportunity.actionHref,
          };
        }

        if (retiradasAtrasadas.length > 0) {
          const count = retiradasAtrasadas.length;
          return {
            eyebrow: "Pendências anteriores",
            title: count === 1 ? "Uma retirada vencida" : `${count} retiradas vencidas`,
            description: "Retiradas de datas anteriores permanecem abertas até conclusão, reagendamento ou encerramento.",
            color: "#FB7185",
            href: "/hoje",
          };
        }

        if (
          totalCompromissosHoje >
          0
        ) {
          return {
            eyebrow:
              "Agenda de hoje",

            title:
              totalCompromissosHoje ===
              1
                ? "Você tem um compromisso"
                : `Você tem ${totalCompromissosHoje} compromissos`,

            description:
              "Compromissos programados para a data de hoje.",

            color:
              "#38BDF8",
            href: "/hoje",
          };
        }

        if (
          operationalAlerts.length >
          0
        ) {
          return {
            eyebrow:
              "Registros disponíveis",

            title:
              "Rotina em dia",

            description:
              `${operationalAlerts.length} lembrete${
                operationalAlerts.length ===
                1
                  ? ""
                  : "s"
              } para planejar com calma.`,

            color:
              "#34D399",
            href: "/hoje",
          };
        }

        return {
          eyebrow:
            "Registros disponíveis",

          title:
            "Nenhuma pendência identificada",

          description:
            "Nenhuma pendência foi identificada nos registros disponíveis. Isso não confirma ausência de necessidade ou sofrimento.",

          color:
            "#34D399",
          href: "/hoje",
        };
      },
      [
        dosesPendentesAtrasadas.length,
        homePendingBrief.description,
        primaryCareCommand,
        primaryMedicationCareOpportunity,
        medicationCareOpportunities,
        retiradasAtrasadas.length,
        totalCompromissosHoje,
        operationalAlerts.length,
      ]
    );

  // UI360 R4: kind is visual presentation of a canonical decision / real destination.
  // Do not derive from medicine names, infer a medical condition or write records.
  const homeContextKind360: HomeContextKind360 = dosesPendentesAtrasadas.length > 0 ? "dose"
    : /\/saude\/careflow(?:\/|[?#]|$)/.test(resumoContextual.href) ? "careflow"
    : /(?:documento\s+SUS|processo p[úu]blico)/i.test(`${resumoContextual.title} ${resumoContextual.description}`) ? "documento"
    : /\/saude\/(?:fornecimento|documentos)(?:\/|[?#]|$)/.test(resumoContextual.href) ? "documento"
    : /\/(?:exames)(?:\/|[?#]|$)/.test(resumoContextual.href) ? "exame"
    : /\/consultas(?:\/|[?#]|$)/.test(resumoContextual.href) ? "consulta"
    : /\/(?:nova-receita|renovacao)(?:\/|[?#]|$)/.test(resumoContextual.href) ? "receita"
    : /\/retiradas(?:\/|[?#]|$)/.test(resumoContextual.href) ? "retirada"
    : /\/(?:estoque|contagem)(?:\/|[?#]|$)/.test(resumoContextual.href) ? "estoque"
    : totalCompromissosHoje > 0 && resumoContextual.href === "/hoje"
      ? consultasHoje.length > 0 && examesHoje.length === 0 && cirurgiasHoje.length === 0 ? "consulta"
        : examesHoje.length > 0 && consultasHoje.length === 0 && cirurgiasHoje.length === 0 ? "exame"
        : "agenda"
    : resumoContextual.href === "/hoje" ? "rotina" : "outro";

  const routineContextP7R3 = routineNarrativeP7R3({
    scheduled:totalDosesPlanejadasHoje, completed:dosesTomadasDaRotinaHoje,
    overdue:dosesPendentesAtrasadas.filter(item=>item.diaLabel==="Hoje" && medicamentosById.get(item.medicamentoId)?.tipo_uso==="continuo").length,
    localHour:Number(horaAtual.slice(0,2)),
  });
  // M130: a decisão principal não volta como um segundo cartão com o mesmo
  // destino. A autoridade e a fila continuam intactas; muda apenas a projeção
  // compacta da Home.
  // A38: a Agenda é a única CTA para o MESMO ID de retirada administrativa.
  // Nenhuma observação independente de receita, estoque ou segurança clínica é ocultada.
  const aliasesRetiradaM147 = useMemo(() => mergeExactWithdrawalAliasesM147(retiradasAgendaM147, operationalAlerts),
    [retiradasAgendaM147,operationalAlerts]);
  const unifiedAlerts = useMemo(
    () => homeAdministrativeWithdrawalAlertsP5P4(
      selectHomeAttentionP4R3(operationalAlerts, resumoContextual, aliasesRetiradaM147.aliasIds),
      retiradasAgendaM147
    ),
    [operationalAlerts, resumoContextual, aliasesRetiradaM147, retiradasAgendaM147]
  );
  const duplicatePrimaryWithdrawalP5 = Boolean(primaryMedicationCareOpportunity && continuationWithdrawalAlreadyVisibleP5(primaryMedicationCareOpportunity.actionHref, retiradasAgendaM147));
  // UX360 R4: evitar segunda superfície de estoque para o mesmo medicamento
  // explicitamente identificado no bloco Atenção; nunca deduzir pelo nome.
  const primaryStockMedication=scopedBrainMedication(medicamentos,primaryMedicationCareOpportunity?.medicamentoId,user?.id,activePersonId);
  const primaryStockKnownEmpty=Boolean(primaryStockMedication&&hasKnownEmptyMedicationStock(primaryStockMedication));
  const primaryOwnsStockEvent=Boolean(primaryMedicationCareOpportunity&&!duplicatePrimaryWithdrawalP5&&unifiedAlerts.some(alert=>continuityOwnsStockEvent(primaryMedicationCareOpportunity,alert,primaryStockKnownEmpty)));
  const visibleOperationalAlerts=primaryOwnsStockEvent?unifiedAlerts.filter(alert=>!continuityOwnsStockEvent(primaryMedicationCareOpportunity!,alert,primaryStockKnownEmpty)):unifiedAlerts;
  const duplicatePrimaryStockUXR4 = Boolean(!primaryOwnsStockEvent && primaryMedicationCareOpportunity &&
    primaryMedicationCareOpportunity.level !== "urgent" &&
    ["stock_review","acquisition_needed"].includes(primaryMedicationCareOpportunity.careStage) &&
    unifiedAlerts.some(alert => {
      if (alert.kind !== "estoque") return false;
      try {
        const uri = new URL(alert.href, "https://vault.invalid");
        return (uri.searchParams.get("id") || uri.searchParams.get("medicamento_id")) === primaryMedicationCareOpportunity.medicamentoId;
      } catch { return false; }
    }));
  const quantityFollowUpInsight = healthIntelligence.insights.find(item => item.id.startsWith("quantidade-confirmada-")) ?? null;
  const quantityFollowUpFeedback = quantityFollowUpInsight
    ? healthIntelligence.experienceFeedback.find(item => item.insightId === quantityFollowUpInsight.id)
    : undefined;
  const quantityFollowUpChecked = quantityFollowUpFeedback?.feedback === "already_knew";
  const followUpMedication = scopedBrainMedication(
    medicamentos, quantityFollowUpInsight?.entidadeTipo === "medicamento" ? quantityFollowUpInsight.entidadeId : undefined,
    user?.id, activePersonId,
  );
  const followUpTreatments = followUpMedication ? tratamentos.filter(item => item.id &&
    item.user_id === user?.id && item.person_id === activePersonId &&
    (followUpMedication.tratamento_ids?.includes(item.id) || item.medicamento_ids?.includes(followUpMedication.id!))) : [];
  const followUpTreatmentIds = new Set(followUpTreatments.map(item => item.id!));
  const followUpConsultation = followUpMedication ? consultas.filter(item => item.id && item.user_id === user?.id &&
    item.person_id === activePersonId && item.status === "agendada" && item.data && item.data >= hoje &&
    (item.medicamento_ids?.includes(followUpMedication.id!) || item.tratamento_ids?.some(id => followUpTreatmentIds.has(id))))
    .sort((a, b) => a.data.localeCompare(b.data) || (a.horario ?? "").localeCompare(b.horario ?? ""))[0] : undefined;
  const followUpDoctorIds = new Set(followUpTreatments.flatMap(item => item.medico_ids ?? []));
  if (followUpMedication?.medico_id) followUpDoctorIds.add(followUpMedication.medico_id);
  const followUpDoctor = medicos.find(item => item.id && item.user_id === user?.id && item.person_id === activePersonId &&
    (item.id === followUpConsultation?.medico_id || !followUpConsultation?.medico_id &&
      followUpDoctorIds.size === 1 && followUpDoctorIds.has(item.id)));
  // Mesmo ID de evidência = uma única superfície; medicamentos com títulos parecidos
  // podem representar fatos distintos e não devem ser silenciados por semelhança textual.
  const quantityAlreadyInBrain = Boolean(quantityFollowUpInsight && (promotedBrainIds.has(quantityFollowUpInsight.id)||longitudinalHighlights.some(item =>
    item.id === quantityFollowUpInsight.id
  )));

  // ==========================================================
  // FINANCEIRO
  // ==========================================================

  const metricasFinanceiras = useMemo(
    () => buildHomeFinancialSummary(renovacoes),
    [renovacoes]
  );
  // MODAL DE DOSES
  // ==========================================================

  const [
    modalPendenciasAberto,
    setModalPendenciasAberto,
  ] =
    useState(false);

  // P7: abertura explícita após biometria, sem confirmar tomada automaticamente.
  useEffect(() => {
    const open = () => setModalPendenciasAberto(true);
    window.addEventListener("vault:open-pending-doses", open);
    const url = new URL(window.location.href);
    if (url.searchParams.get("open") === "pending-doses") {
      open();
      url.searchParams.delete("open");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    }
    return () => window.removeEventListener("vault:open-pending-doses", open);
  }, []);

  // One review surface and the existing canonical callback serve both daily and retrospective entry.
  const careScope={user_id:user?.id??"",person_id:activePersonId??""};
  const careIdentity=JSON.stringify([careScope.user_id,careScope.person_id]);
  const careIdentityRef=useRef(careIdentity);careIdentityRef.current=careIdentity;
  const [careSelection,setCareSelection]=useState<{scope:string;keys:readonly string[]}|null>(null);
  const [careVerified,setCareVerified]=useState<{scope:string;keys:readonly string[]}>({scope:careIdentity,keys:[]});
  const [careReturnRevision,setCareReturnRevision]=useState(0);
  useEffect(()=>{setCareSelection(null);setCareVerified({scope:careIdentity,keys:[]});setCareReturnRevision(0);},[careIdentity]);
  const pendingReviewDoses=useMemo(()=>{
    if(!careSelection||careSelection.scope!==careIdentity)return dosesPendentesAtrasadas;
    const keys=new Set(careSelection.keys);return dosesPendentesAtrasadas.filter(dose=>keys.has(homeReviewKey(dose.review)));
  },[dosesPendentesAtrasadas,careSelection,careIdentity]);

  const [mostrarTodosCompromissos, setMostrarTodosCompromissos] = useState(false);

  const [
    mostrarTodosAlertas,
    setMostrarTodosAlertas,
  ] =
    useState(false);

  const hasImmediateAttentionP7 = visibleOperationalAlerts.some(
    item => item.level === "urgente" || item.level === "vencido"
  );
  useEffect(() => {
    // A primeira prioridade continua visível no trilho; as demais sob demanda.
    setMostrarTodosAlertas(false);
  }, [activePersonId]);

  const [
    insightExplicado,
    setInsightExplicado,
  ] =
    useState<
      HealthInsight | null
    >(null);

  const [
    mostrarFontesInteligencia,
    setMostrarFontesInteligencia,
  ] =
    useState(false);

  const [homeLedgerSelection,setHomeLedgerSelection]=useState<{scope:string;alert:BrainV5Alert}|null>(null);
  const brainOriginScope=JSON.stringify([user?.id,activePersonId]);
  const homeSelectedLedger=homeLedgerSelection?.scope===brainOriginScope?homeLedgerSelection.alert:null;
  const homeModalScope=useRef(brainOriginScope);
  const homeModalScopeValid=homeModalScope.current===brainOriginScope;
  const openHomeLedger=(alert:BrainV5Alert)=>{if(alert.person_id!==activePersonId)return;trigger("vibrate");setMostrarFontesInteligencia(false);setHomeLedgerSelection({scope:brainOriginScope,alert});setInsightExplicado(homeLedgerInsight(alert,brainContextTitle(alert,healthIntelligence.context,user?.id,activePersonId)));};
  useEffect(()=>{homeModalScope.current=brainOriginScope;setHomeLedgerSelection(null);setInsightExplicado(null);setMostrarFontesInteligencia(false);},[brainOriginScope]);
  useEffect(()=>{if(!user?.id||!activePersonId||!homeClinicalReady||brainV5Pulse.isLoading)return;const key=`vault:home:brain-return:${brainOriginScope}`;try{const saved=sessionStorage.getItem(key);if(saved===null)return;sessionStorage.removeItem(key);const state=JSON.parse(saved);const y=typeof state==="number"?state:state?.y;const alert=typeof state?.key==="string"&&Number.isFinite(state.at)&&Date.now()>=state.at&&Date.now()-state.at<=30*60*1000?brainV5Pulse.records.find(a=>a.key===state.key&&a.person_id===activePersonId&&(a.episode??1)===state.episode):null;if(alert)openHomeLedger(alert);if(Number.isFinite(y)&&y>=0)requestAnimationFrame(()=>requestAnimationFrame(()=>{window.scrollTo(0,y);if(typeof state?.insightId==="string"){const target=Array.from(document.querySelectorAll<HTMLButtonElement>("[data-brain-insight-id]")).find(node=>node.dataset.brainInsightId===state.insightId);target?.focus({preventScroll:true});}}));}catch{}},[brainOriginScope,homeClinicalReady,brainV5Pulse.isLoading,brainV5Pulse.records]);
  const navigateHomeBrain=(href:string)=>{try{sessionStorage.setItem(`vault:home:brain-return:${brainOriginScope}`,JSON.stringify({y:window.scrollY,insightId:homeSelectedLedger?.insight_id??null,key:homeSelectedLedger?.key??null,episode:homeSelectedLedger?.episode??1,at:Date.now()}));}catch{}setHomeLedgerSelection(null);setInsightExplicado(null);setMostrarFontesInteligencia(false);router.push(withReturnTarget(href,"/"));};

  const [
    processandoDoseId,
    setProcessandoDoseId,
  ] =
    useState<
      string | null
    >(
      null
    );
  const doseResolutionLockRef = useRef(false);

  const persistResolveDosePendente =
    async (
      dose:
        PendingDose,
      resolution:
        PendingDoseResolution,
      feedbackMode?: "collective"
    ) => {
      const processingKey =
        [
          dose.data,
          dose.medicamentoId,
          dose.horario,
        ].join(
          ":"
        );

      if (doseResolutionLockRef.current) {
        throw Error("Outra revisão de dose está em andamento.");
      }

      doseResolutionLockRef.current = true;
      if (feedbackMode !== "collective") setProcessandoDoseId(
        processingKey
      );

      try {
        // Review carries the snapshot and owner from the actual displayed pending item.
        // Read the live scope before every batch item; a profile change cannot redirect a write.
        const scope=homeDoseScopeRef.current;
        assertHomeReviewScope(dose.review,scope,dose);
        if(macro02Mode==='checking')throw Error('Aguarde a confirmação da autoridade deste aparelho.');
        if(macro02Mode==='unavailable')throw Error('Não foi possível validar a sessão. Tente novamente antes de registrar.');
        if(macro02Mode==='hold')throw Error('Confira a autoridade deste aparelho na Central de segurança.');
        if(macro02Mode!=='legacy'&&macro02Mode!=='premium')throw Error('Autoridade de gravação indisponível.');
        if(resolution.kind==='ignored'){
          const id=await doseLogsRepository.setStatus({personId:scope.person_id,medicamentoId:dose.medicamentoId,data:dose.data,horario:dose.horario,status:'ignored',motivo:resolution.motivo,origin:'scheduled',expected:dose.review.expected,onlyIfPending:true,requireKnownEmptyStock:resolution.requireKnownEmptyStock,adjustStock:false,collectivePreparation:resolution.collectivePreparation});
          const saved=await doseLogsRepository.getById(id,scope.person_id);
          if(!saved||saved.id!==id||saved.user_id!==scope.user_id||saved.person_id!==scope.person_id||saved.medicamento_id!==dose.medicamentoId||saved.data!==dose.data||saved.horario.slice(0,5)!==dose.horario||!saved.ignorado_em||saved.tomado_em||saved.motivo!==(resolution.motivo?.trim()||'nao_realizada'))throw Error('Registro local requer conferência antes de nova tentativa.');
        }else{
          if(macro02Mode==='premium'&&!resolution.confirmation)throw Error('Confira a quantidade e a unidade antes de registrar.');
          if(macro02Mode==='legacy'&&resolution.confirmation)throw Error('A declaração explícita pertence à experiência Premium ainda não confirmada neste aparelho. Nenhum registro foi alterado.');
          const asOf=new Date().toISOString();
          const actualAt=resolution.kind==='scheduled'?civilDoseInstant(dose.data,dose.horario,asOf):resolution.kind==='now'?(resolution.confirmedAt??asOf):civilDoseInstant(resolution.takenAtLocal.slice(0,10),resolution.takenAtLocal.slice(11),asOf);
          const id=await doseLogsRepository.setStatus({personId:scope.person_id,medicamentoId:dose.medicamentoId,data:dose.data,horario:dose.horario,status:'taken',tomadoEm:actualAt,quantidade:resolution.confirmation?.quantity,unit:resolution.confirmation?.unit,origin:'scheduled',expected:dose.review.expected,onlyIfPending:true,adjustStock:resolution.confirmation?.adjustStock??dose.data===hoje,automaticStock:macro02Mode==='premium',requireRegisteredStock:resolution.requireRegisteredStock,collectivePreparation:resolution.collectivePreparation});
          const saved=await doseLogsRepository.getById(id,scope.person_id);
          const actualUnit=readDoseUnit(saved??{}),expectedUnit=readDoseUnit(resolution.confirmation?.unit??{});
          if(!saved||saved.id!==id||saved.user_id!==scope.user_id||saved.person_id!==scope.person_id||saved.medicamento_id!==dose.medicamentoId||saved.data!==dose.data||saved.horario.slice(0,5)!==dose.horario||saved.ignorado_em||Date.parse(saved.tomado_em??'')!==Date.parse(actualAt)||(resolution.confirmation!==undefined&&saved.quantidade!==resolution.confirmation.quantity)||actualUnit.state!==expectedUnit.state||JSON.stringify(actualUnit.fields)!==JSON.stringify(expectedUnit.fields))throw Error("Registro local requer conferência antes de nova tentativa.");
          if (feedbackMode === "collective") return;
          if(macro02Mode==='premium'){
            const feedback=administrationFeedback(saved.estoque_movimento,saved.synced===true);
            showToast(feedback.message,feedback.tone,feedback.reviewStock?9000:undefined,undefined,undefined,undefined,feedback.detailLines);
            trigger(saved.estoque_movimento?.state==='applied'?'success':'vibrate');
            return;
          }
        }

        if (feedbackMode !== "collective") trigger("success");
      } catch (
        error
      ) {
        console.error(
          "[Home] Erro ao resolver dose pendente:",
          error
        );

        if (feedbackMode !== "collective") trigger("error");
        throw error;
      } finally {
        doseResolutionLockRef.current = false;
        if (feedbackMode !== "collective") setProcessandoDoseId(
          null
        );
      }
    };
  const handleResolveDosePendente=async(dose:PendingDose,resolution:PendingDoseResolution,feedback?:"collective")=>{
    const scope=careIdentityRef.current,key=homeReviewKey(dose.review);
    await persistResolveDosePendente(dose,resolution,feedback);
    // The existing callback has already verified the canonical local read-back.
    // Never credit another person, a vanished row or merely selected intent.
    if(careIdentityRef.current===scope&&careSelection?.scope===scope)setCareVerified(previous=>({scope,keys:[...new Set([...(previous.scope===scope?previous.keys:[]),key])]}));
  };


  // ==========================================================
  // AÇÕES
  // ==========================================================

  // ==========================================================
  // LOADING
  // ==========================================================

  if (authLoading) {
    return (
      <main className="min-h-screen bg-void px-5 pb-36 pt-6 vault-adaptive-tail">
        <div className="mb-6 space-y-3">
          <div className="h-5 w-32 animate-pulse rounded-lg bg-surface-raised" />
          <div className="h-9 w-52 animate-pulse rounded-xl bg-surface-raised" />
        </div>

        <div className="mb-5 h-44 animate-pulse rounded-[28px] border border-surface-border/50 bg-surface" />

        <CardListSkeleton />
      </main>
    );
  }

  // ==========================================================
  // VIEW
  // ==========================================================

  return (
    <PageTransition>
      <main className="min-h-screen overflow-x-hidden bg-void pb-36 vault-adaptive-tail">
        {/* =====================================================
            HEADER
        ===================================================== */}

        <header className="sticky top-0 z-20 border-b border-surface-border/30 bg-void/85 px-5 pb-3 pt-3 backdrop-blur-xl">
          <motion.div
            initial={{
              opacity: 0,
              y: 8,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              duration: 0.22,
            }}
            className="mx-auto flex max-w-3xl items-center justify-between gap-2"
          >
            <button
              type="button"
              onClick={() => {
                trigger(
                  "vibrate"
                );

                router.push(
                  "/mais"
                );
              }}
              className="flex min-w-0 items-center gap-3 text-left"
            >
              {avatarUrl ? (
                <span className="glow-ice flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full">
                  <img
                    src={
                      avatarUrl
                    }
                    alt={
                      displayName
                    }
                    loading="lazy"
                    className="h-full w-full rounded-full object-cover"
                  />
                </span>
              ) : (
                <div className="ring-gradient glow-ice flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-void">
                  {displayName
                    .charAt(
                      0
                    )
                    .toUpperCase()}
                </div>
              )}

              <div className="min-w-0">
                <p className="font-mono text-xs uppercase tracking-[0.14em] text-ice/80">
                  Vault Saúde
                </p>

                <h1 className="mt-0.5 truncate font-display text-lg font-semibold tracking-tight text-ink-primary">
                  Olá,{" "}
                  {
                    displayName.split(
                      " "
                    )[0]
                  }
                </h1>
              </div>
            </button>

            <div className="flex shrink-0 items-center gap-1.5">
              <NotificationQuickMenu/>
              <HomeSectionNav
                hasAttention={visibleOperationalAlerts.length > 0}
                hasBrain={longitudinalHighlights.length > 0 || (!brainV5Pulse.isLoading && (brainV5Pulse.counters.active > 0 || brainV5Pulse.counters.new > 0))}
              />
              <VaultBrainCommand data={{
                userId: user?.id,
                personId: activePersonId,
                medications: medicamentos,
                documents,
                treatments: tratamentos,
                appointments: consultas,
                exams: exames,
                 renewals: renovacoes,
                 withdrawals: retiradas,
                 surgeries: cirurgias,
                 doctors: medicos,
                 pharmacies: farmacias,
                 hospitals: hospitais,
                 careLocations: locais,
                 supplyProcesses: supplyOverview?.data?.processos ?? [],
               }} />
            <button
              type="button"
              onClick={() => {
                trigger(
                  "vibrate"
                );

                router.push("/hoje");
              }}
              aria-label={`Abrir Hoje. Horário atual: ${horaAtual}`}
              className="hidden min-h-11 shrink-0 items-center gap-2 rounded-full border border-surface-border/50 bg-surface px-3 py-2 min-[420px]:flex text-[10px] font-semibold text-ink-muted shadow-sm transition-all active:scale-95"
            >
              <Clock
                size={
                  13
                }
                className="text-ice"
              />

              {
                horaAtual
              }
            </button>
            </div>
          </motion.div>
        </header>

        <section className="mx-auto max-w-3xl space-y-5 px-4 pt-4 sm:px-5">

          <VaultUpdateHomePromptM117 />
          <HomeEssentialToggleM118 />
          {/* VAULT_M144_HOME_ENTRY · M149: item integrado na grade de áreas da Home, não um botão solto. */}
          <p className="sr-only" role="note"><span className="sr-only">Home: prioridades e decisões · Hoje: horários e registros · Brain: explicações e evidências. </span>Prioridades de hoje · acessos principais · demais indicadores sob demanda.</p>


          {/* UI360 R4: evento, rotina e quatro contadores dividem uma superfície. */}
          <motion.section
            id="home-agora"
            initial={{
              opacity: 0,
              y: 10,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              duration: 0.24,
              delay: 0.02,
            }}
            className="relative space-y-3"
          >
            <HomeActionNowCardP7R3 title={resumoContextual.title} description={resumoContextual.description}
              eyebrow={resumoContextual.eyebrow} kind={homeContextKind360}
              urgent={dosesPendentesAtrasadas.length > 0 || retiradasAtrasadas.length > 0 || primaryCareCommand?.lane === "now" || primaryMedicationCareOpportunity?.level === "urgent"}
              onAction={()=>{trigger("vibrate");if(resumoContextual.href==="/?open=pending-doses")setModalPendenciasAberto(true);else router.push(safeReturnTarget(resumoContextual.href, "/hoje"));}}/>
            {/* R4: rotina sem parágrafo, sem botão avulso, com indicadores abertos. */}
            <div className="overflow-hidden rounded-[22px] border border-surface-border bg-gradient-to-br from-surface-raised/50 via-surface to-surface shadow-sm">
            <HomeDailyHero eyebrow="Rotina de hoje" title={routineContextP7R3.title}
              description={routineContextP7R3.description} color={resumoContextual.color}
              completed={dosesTomadasDaRotinaHoje} scheduled={totalDosesPlanejadasHoje}
              progress={progressoDosesHoje}
              canonicalSummary={macro02ModeForDisplay==='premium'?premiumHomeSummary:undefined}
              unavailable={!homeRoutineReady}
              hideReviewLabel={resumoContextual.href==="/?open=pending-doses"}
              ctaLabel={doseProjectionReady && dosesPendentesAtrasadas.length > 0 ? "Revisar doses pendentes" : undefined}
              onOpen={() => { trigger("vibrate"); if(homeRoutineDestination(doseProjectionReady,dosesPendentesAtrasadas.length)==="review") setModalPendenciasAberto(true); else router.push("/hoje?focus=doses"); }}
              onOpenToday={() => { trigger("vibrate"); router.push("/hoje?focus=doses"); }}
              indicators={<HomeQuickMetrics
                appointments={totalCompromissosHoje} className="min-[380px]:grid-cols-4 min-w-0"
                pendingDoses={dosesPendentesAtrasadas.length} medications={medicamentosAtivos.length}
                completedDoses={dosesTomadasDaRotinaHoje}
                extrasTaken={extrasTakenToday} doseReady={homeRoutineReady} reviewReady={doseProjectionReady}
                onNavigate={href=>{trigger("vibrate"); router.push(href);}}
                onOpenPending={()=>{trigger("vibrate");if(doseProjectionReady)setModalPendenciasAberto(true);else router.push("/hoje?focus=doses");}}
              />}
            />
            <div className="border-t border-surface-border/70 px-3 pb-3 pt-2"><HomeMedicationAccess onNavigate={href=>{trigger("vibrate");router.push(withReturnTarget(href,"/"));}}/></div>
            </div>
          </motion.section>
          <CareContinuity key={careIdentity} scope={careScope} today={hoje}
            ready={doseProjectionReady&&macro02ModeForDisplay==='premium'} doses={dosesPendentesAtrasadas}
            verifiedKeys={careVerified.scope===careIdentity?careVerified.keys:[]} returnRevision={careReturnRevision}
            medications={medicamentos}
            onIndividual={()=>{setCareSelection(null);setModalPendenciasAberto(true);}}
            onReview={keys=>{setCareSelection({scope:careIdentity,keys:[...keys]});setModalPendenciasAberto(true);}}
            onAdd={id=>router.push(`/saude/medicamentos/revisao-retroativa?medicamento_id=${encodeURIComponent(id)}&origem=care-continuity&return_to=${encodeURIComponent('/?open=care-continuity')}`)} />
          {/* ===================================================
              ATENÇÃO
          =================================================== */}

          {visibleOperationalAlerts.length >
            0 && (
            <motion.section
              id="home-atencao"
              initial={{
                opacity: 0,
                y: 10,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
              transition={{
                duration: 0.24,
                delay: 0.04,
              }}
              className="space-y-3"
            >
              {/* P15 R8: renderização read-only; a autoridade e a ordem vêm de unifiedAlerts. */}
              <HomeAttentionRail alerts={visibleOperationalAlerts} description={hasImmediateAttentionP7 ? "Há registros prioritários para conferir" : "O que merece prioridade agora"} expanded={mostrarTodosAlertas}
                onToggle={() => { trigger("vibrate"); setMostrarTodosAlertas(previous => !previous); }}
                renderAlert={alert => <AlertRow alert={{...alert, href: withReturnTarget(alert.href, "/")}} />} />
            </motion.section>
          )}

          <HomeFeatureOpportunity context={healthIntelligence.context} ready={homeClinicalReady&&!healthIntelligence.isLoading&&!healthIntelligence.error&&!hasImmediateAttentionP7&&activePriorityBrain.length===0} excludedHref={resumoContextual.href} onNavigate={href=>router.push(withReturnTarget(href,"/"))}/>

          {/* VAULT_BRAIN_V5_4_R2_HOME_INTELLIGENCE_RAIL */}

          {(activePriorityBrain.length > 0 || longitudinalHighlights.length > 0 ||
            Boolean(!quantityAlreadyInBrain && quantityFollowUpInsight) ||
            (!brainV5Pulse.isLoading &&
              (brainV5Pulse.counters.active > 0 || brainV5Pulse.counters.new > 0))) && (
            <motion.section
              id="home-brain"
              initial={{
                opacity: 0,
                y: 10,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
              transition={{
                duration: 0.24,
                delay: 0.05,
              }}
              className="space-y-3"
            >
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Activity
                      size={15}
                      className="text-violet-400"
                    />

                    <button type="button" onClick={() => navigateHomeBrain("/inteligencia")} className="flex items-center gap-1.5 text-left active:scale-[0.98]" aria-label="Abrir Central de Inteligência">
                      <h2 className="font-display text-base font-semibold tracking-tight text-ink-primary">VAULT Brain</h2>
                      <ChevronRight size={13} className="text-violet-300" />
                    </button>
                  </div>

                  <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-ink-secondary" aria-label="Leitura humana do VAULT Brain">
                    {activePriorityBrain.length ? `${activePriorityBrain.length} ${activePriorityBrain.length===1?"sinal prioritário":"sinais prioritários"} · evidências sob demanda` : "Observações do seu histórico disponíveis para revisão"}
                  </p>
                  <span className="sr-only">
                    {healthIntelligence.maturity.totalRecords} registros analisados
                    {(() => {
                      const attentionCount = brainV5Pulse.journeys.filter(item => item.requires_attention).length;
                      if (attentionCount > 0) return ` · ${attentionCount} ${attentionCount === 1 ? "decisão em atenção" : "decisões em atenção"}`;
                      if (brainV5Pulse.brief.total > 0) return ` · ${brainV5Pulse.brief.total} ${brainV5Pulse.brief.total === 1 ? "decisão acompanhada" : "decisões acompanhadas"}`;
                      return "";
                    })()}
                    {/* BR04: unread metadata is not a new clinical observation or a priority counter. */}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    trigger(
                      "vibrate"
                    );

                    setInsightExplicado(
                      null
                    );

                    setMostrarFontesInteligencia(
                      true
                    );
                  }}
                  className="flex min-h-11 shrink-0 items-center gap-1.5 px-2 text-xs font-semibold text-violet-300 transition-all active:scale-95"
                  aria-label={`Ver fontes da análise. ${healthIntelligence.maturity.sourcesWithData} de ${healthIntelligence.maturity.totalSources} com dados.`}
                >
                  <Info size={14}/> Fontes
                </button>
              </div>

              {homeBrainPriorityVisible.length>0&&<HomeBrainPriorityCards key={brainOriginScope} records={activePriorityBrain} titleFor={alert=>brainContextTitle(alert,healthIntelligence.context,user?.id,activePersonId)} medicationFor={alert=>{const ids=homeBrainMedicationIds(alert.snapshot);return ids.length===1?scopedBrainMedication(medicamentos,ids[0],user?.id,activePersonId):undefined;}} onOpen={openHomeLedger}/>}

          {/* M93: o mesmo insight de quantidade realmente confirmada, com consulta da pessoa ativa.
              Não gera nova interpretação nem substitui alertas de segurança. */}
          {!quantityAlreadyInBrain && quantityFollowUpInsight && !quantityFollowUpChecked && (
            <details className="group overflow-hidden rounded-[18px] border border-amber-300/20 bg-gradient-to-br from-amber-400/[.045] to-surface" aria-label="Acompanhamento contextual do Brain">
              <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2.5 px-3 py-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-amber-300/10 text-amber-200"><AlertCircle size={15}/></span>
                <span className="min-w-0 flex-1"><strong className="block text-xs font-bold text-ink-primary">Brain · acompanhamento do registro</strong><span className="block truncate text-[11px] text-amber-200">{quantityFollowUpInsight.titulo}</span></span>
                <span className="shrink-0 rounded-lg bg-amber-300/10 px-2 py-1 text-[10px] font-semibold text-amber-200">{quantityFollowUpInsight.gravidadeSeguranca === "critica" ? "Prioritário" : "Conferir"}</span>
                <ChevronRight size={14} className="shrink-0 text-ink-muted transition-transform group-open:rotate-90"/>
              </summary>
              <div className="border-t border-amber-300/10 p-2">
                <HomeDoseQuantityFollowUp
                  insight={quantityFollowUpInsight}
                  feedback={quantityFollowUpFeedback}
                  nextConsultationDate={followUpConsultation?.data ?? null}
                  consultationId={followUpConsultation?.id}
                  treatmentId={followUpTreatments.length === 1 ? followUpTreatments[0].id : undefined}
                  doctorId={followUpDoctor?.id}
                  onMarkChecked={async insight => { await healthIntelligence.sendExperienceFeedback(insight, "already_knew"); }}
                  onNavigate={href => { trigger("vibrate"); router.push(withReturnTarget(href, "/")); }}
                />
                <button type="button" onClick={()=>{trigger("vibrate");try{sessionStorage.setItem(`vault:home:brain-return:${brainOriginScope}`,JSON.stringify({y:window.scrollY,insightId:null,key:null,episode:1,at:Date.now()}));}catch{}router.push("/inteligencia/alertas");}} className="mt-2 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-violet-300/20 bg-violet-300/[.055] px-3 text-xs font-semibold text-violet-200"><Activity size={14}/>Explorar observações no VAULT Brain</button>
              </div>
            </details>
          )}

              {/* VAULT_V321_HOME_EVIDENCE: urgent evidence defaults open; routine analysis stays optional. */}
              {/* M10_HOME_FOCUS: Brain abre em prioridade se não houver trilho operacional; não duplica a atenção. */}
              {remainingBrainHighlights.length > 0 && (
                <ClinicalDisclosure
                  key={longitudinalHighlights.some(item => item.gravidadeSeguranca === "critica" || item.gravidadeSeguranca === "importante" || item.gravidadeSeguranca === "atencao") ? "priority" : "routine"}
                  id="home-health-evidence"
                  title="Ver observações do Brain"
                  description={`${homeBrainGroups.length} grupo${homeBrainGroups.length === 1 ? "" : "s"} · ${remainingBrainHighlights.length} análise${remainingBrainHighlights.length === 1 ? "" : "s"}`}
                  icon={<Activity size={18}/>}
                  defaultOpen={remainingBrainHighlights.some(item=>item.gravidadeSeguranca==="critica"||item.gravidadeSeguranca==="importante"||item.gravidadeSeguranca==="atencao")}
                >
              {() => <>
              <div className="grid grid-cols-1 gap-2 min-[620px]:grid-cols-2" aria-label="Sinais do Brain organizados por prioridade">
                {remainingBrainHighlights.map(
                  (
                    insight
                  ) => {
                    const group = homeBrainGroups.find(candidate => candidate.insights[0]?.id === insight.id);
                    // Só o primeiro insight do grupo monta o cartão; os demais ficam acessíveis dentro dele.
                    if (!group) return null;
                    if (group.insights.length > 1) return (
                      <HomeBrainEvidenceGroup key={group.key} insights={group.insights}
                        verifiedMedicationName={group.insights[0]?.entidadeTipo === "medicamento" && group.insights[0]?.entidadeId
                           ? scopedBrainMedication(medicamentos,group.insights[0]?.entidadeId,user?.id,activePersonId)?.nome ?? null
                           : null}
                        verifiedMedication={group.insights[0]?.entidadeTipo==="medicamento"?scopedBrainMedication(medicamentos,group.insights[0]?.entidadeId,user?.id,activePersonId):undefined}
                         onOpen={selected => {
                          trigger("vibrate");
                          setMostrarFontesInteligencia(false);
                          setInsightExplicado(selected);
                        }}/>
                    );
                    return (
                    <button
                      key={
                        insight.id
                      }
                      type="button"
                      onClick={() => {
                        trigger(
                          "vibrate"
                        );

                        setMostrarFontesInteligencia(
                          false
                        );

                        setInsightExplicado(
                          insight
                        );
                      }}
                      className={`flex min-w-0 items-start gap-2.5 rounded-[16px] border p-3 text-left transition-colors active:bg-surface-raised ${insight.gravidadeSeguranca === "critica" ? "border-red-400/35 bg-red-400/[0.07]" : insight.gravidadeSeguranca === "importante" ? "border-coral/30 bg-coral/[0.06]" : insight.gravidadeSeguranca === "atencao" ? "border-amber-400/25 bg-amber-400/[0.05]" : "border-violet-400/20 bg-violet-400/[0.04]"}`}
                    >
                      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${insight.gravidadeSeguranca === "critica" ? "bg-red-400/10 text-red-300" : insight.gravidadeSeguranca === "importante" ? "bg-coral/10 text-coral" : insight.gravidadeSeguranca === "atencao" ? "bg-amber-400/10 text-amber-300" : "bg-violet-400/10 text-violet-300"}`}>
                        {insight.entidadeTipo==="medicamento"&&insight.entidadeId&&medicamentosById.has(insight.entidadeId)?<MedicationFormatIcon formato={medicamentosById.get(insight.entidadeId)?.formato} cores={medicamentosById.get(insight.entidadeId)?.cores} size={23}/>:(insight.gravidadeSeguranca === "critica" || insight.gravidadeSeguranca === "importante") ? <AlertCircle size={17}/> : <Activity
                          size={17}
                        />}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-violet-400/10 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-wider text-violet-300">
                            {
                              insight
                                .categoria
                                .replace(
                                  "_",
                                  " "
                                )
                            }
                          </span>

                          <span className="text-[9px] text-ink-faint">
                            Confiança{" "}
                            {
                              insight.confianca
                            }

                            {" · amostra "}

                            {
                              insight.amostra
                            }
                          </span>
                          {insight.gravidadeSeguranca && <span className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] uppercase ${insight.gravidadeSeguranca === "critica" ? "bg-red-400/10 text-red-300" : insight.gravidadeSeguranca === "importante" ? "bg-coral/10 text-coral" : insight.gravidadeSeguranca === "atencao" ? "bg-amber-400/10 text-amber-300" : "bg-cyan-400/10 text-cyan-300"}`}>{insight.gravidadeSeguranca}</span>}
                        </div>

                        <p className="mt-1 line-clamp-1 text-xs font-bold text-ink-primary">
                          {
                            insight.titulo
                          }
                        </p>

                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                          {
                            insight.mensagem
                          }
                        </p>
                      </div>

                      <ChevronRight
                        size={15}
                        className="shrink-0 text-violet-300"
                      />
                    </button>
                    );
                  }
                )}
              </div>

              {remainingBrainHighlights.length > 1 && (
                <div className="flex items-center justify-between px-1"><span className="text-xs text-ink-muted">Todas as observações continuam acessíveis por sinal</span><span className="font-mono text-[9px] text-violet-300/80">{remainingBrainHighlights.length} observações</span></div>
              )}

              </>}

                </ClinicalDisclosure>
              )}

              {longitudinalHighlights.length === 0 && brainV5Pulse.top && !promotedBrainIds.has(brainV5Pulse.top.insight_id) && (
                <button type="button" onClick={() => openHomeLedger(brainV5Pulse.top!)} className="flex w-full items-center gap-3 rounded-[20px] border border-violet-400/20 bg-violet-400/[0.04] p-3.5 text-left active:scale-[0.985]">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-400/10 text-violet-300"><Activity size={16}/></div>
                  <div className="min-w-0 flex-1"><p className="line-clamp-1 text-xs font-bold text-ink-primary">{brainV5Pulse.top.snapshot.titulo}</p><p className="mt-1 line-clamp-1 text-xs text-ink-muted">{brainV5Pulse.brief.headline} · {brainV5PriorityReason(brainV5Pulse.top)}</p></div>
                  <ChevronRight size={14} className="shrink-0 text-violet-300"/>
                </button>
              )}

            </motion.section>
          )}

          {/* M150 P5 P5: acessos essenciais imediatamente apos o resumo da rotina. */}
          {/* M136: destino clínico mais frequente agora fica na primeira dobra. */}
          <HomeCommandCenter gastoMes={metricasFinanceiras.gastoMesAtual}
            diferencaMes={metricasFinanceiras.diff}
            totalRede={medicos.length + farmacias.length + hospitais.length + locais.length} mode="primary" medicationAccessAlreadyShown
            viva={{userId:user?.id||"",personId:activePersonId||"",today:hoje,medications:medicamentosAtivos,consultations:consultas,events:homeCareFlowEvents,evidenceFacts:homeContextFacts,operationalContext:homeOperationalShortcut(primaryCareCommand,healthIntelligence.careCommand?.plan.ownerKey,user?.id||"",activePersonId||"")}} />
          <CareFlowSummaryM2 />
          <div data-vault-home-optional-p6="episodes"><ClinicalEpisodePulseP4 /></div>

          {/* M145: Compromissos reais primeiro; análises e cards de evidência vêm depois. */}
          {/* ===================================================
              COMPROMISSOS DE HOJE
          =================================================== */}

          {consultasHoje.length + cirurgiasHoje.length + examesHoje.length + retiradasAgendaM147.length >
            0 && (
            <motion.section
              id="home-compromissos"
              initial={{
                opacity: 0,
                y: 10,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
              transition={{
                duration: 0.24,
                delay: 0.06,
              }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Calendar
                      size={
                        15
                      }
                      className="text-ice"
                    />

                    <h2 className="font-display text-sm font-semibold text-ink-primary">
                      {retiradasAtrasadas.length > 0 ? "Agenda e pendências anteriores" : "Agenda de hoje"}
                    </h2>
                  </div>

                  <p className="mt-0.5 text-xs text-ink-muted">
                    {totalCompromissosHoje} {totalCompromissosHoje === 1 ? "compromisso de hoje" : "compromissos de hoje"}{retiradasAtrasadas.length > 0 ? ` · ${retiradasAtrasadas.length} de datas anteriores` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    trigger(
                      "vibrate"
                    );

                    router.push(
                      "/hoje"
                    );
                  }}
                  className="text-[10px] font-semibold text-ice"
                >
                  Ver agenda
                </button>
              </div>

              <div
                className="space-y-2"
              >
                {(mostrarTodosCompromissos ? consultasHoje : consultasHoje.slice(0, 3)).map(
                  (
                    consulta: any
                  ) => (
                    <button
                      type="button"
                      key={
                        consulta.id
                      }
                      onClick={() => {
                        trigger(
                          "vibrate"
                        );

                        router.push(
                          withReturnTarget(`/saude/consultas/detalhes?id=${consulta.id}`, "/")
                        );
                      }}
                      className="flex w-full items-center gap-3 rounded-[20px] border border-surface-border/50 bg-surface p-3.5 text-left shadow-sm transition-all active:scale-[0.985]"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-ice/10 text-ice">
                        <Stethoscope
                          size={
                            17
                          }
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink-primary">
                          {consulta.especialidade ||
                            "Consulta"}
                        </p>

                        <p className="truncate text-xs text-ink-muted">
                          {consulta.medico
                            ? `Dr(a). ${consulta.medico}`
                            : "Profissional não informado"}
                        </p>
                      </div>

                      <span className="shrink-0 font-mono text-[11px] font-semibold text-coral">
                        {consulta.horario ||
                          "Hoje"}
                      </span>
                    </button>
                  )
                )}

                {(mostrarTodosCompromissos ? cirurgiasHoje : cirurgiasHoje.slice(0, Math.max(0, 3 - consultasHoje.length))).map(
                  (
                    cirurgia: any
                  ) => (
                    <button
                      type="button"
                      key={
                        cirurgia.id
                      }
                      onClick={() => {
                        trigger(
                          "vibrate"
                        );

                        router.push(
                          withReturnTarget(`/saude/cirurgias/detalhes?id=${cirurgia.id}`, "/")
                        );
                      }}
                      className="flex w-full items-center gap-3 rounded-[20px] border border-surface-border/50 bg-surface p-3.5 text-left shadow-sm transition-all active:scale-[0.985]"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-sky-400/10 text-sky-300">
                        <Syringe
                          size={
                            17
                          }
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink-primary">
                          {cirurgia.procedimento ||
                            "Cirurgia"}
                        </p>

                        <p className="text-xs text-ink-muted">
                          Procedimento agendado
                        </p>
                      </div>

                      <span className="shrink-0 font-mono text-[11px] font-semibold text-coral">
                        Hoje
                      </span>
                    </button>
                  )
                )}

                {(mostrarTodosCompromissos ? examesHoje : examesHoje.slice(0, Math.max(0, 3 - consultasHoje.length - cirurgiasHoje.length))).map(
                  (
                    exame: any
                  ) => (
                    <button
                      type="button"
                      key={
                        exame.id
                      }
                      onClick={() => {
                        trigger(
                          "vibrate"
                        );

                        router.push(
                          withReturnTarget(`/saude/exames/detalhes?id=${exame.id}`, "/")
                        );
                      }}
                      className="flex w-full items-center gap-3 rounded-[20px] border border-surface-border/50 bg-surface p-3.5 text-left shadow-sm transition-all active:scale-[0.985]"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-cyan-400/10 text-cyan-300">
                        <FlaskConical
                          size={
                            17
                          }
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink-primary">
                          {exame.nome ||
                            "Exame"}
                        </p>

                        <p className="text-xs text-ink-muted">
                          Exame programado para hoje
                        </p>
                      </div>

                      <span className="shrink-0 font-mono text-[11px] font-semibold text-coral">
                        Hoje
                      </span>
                    </button>
                  )
                )}

                {retiradasAgendaM147.length > 0 && (
                  <div className="space-y-1.5" aria-label="Retiradas pendentes na agenda">
                    <p className="px-1 text-[11px] font-semibold text-ink-secondary">Retiradas pendentes · {retiradasAgendaM147.length}</p>
                    {retiradasAgendaM147.slice(0, 3).map(renderRetiradaAgendaP7)}
                    {retiradasAgendaM147.length > 3 && (
                      <button type="button" onClick={() => { trigger("vibrate"); router.push("/saude/retiradas?return_to=%2F"); }} className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-surface-border/50 bg-surface-raised/35 px-3 text-xs font-semibold text-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
                        Ver mais {retiradasAgendaM147.length - 3} na Agenda <ChevronRight size={14} aria-hidden="true"/>
                      </button>
                    )}
                  </div>
                )}

                {consultasHoje.length + cirurgiasHoje.length + examesHoje.length > 3 && (
                  <button type="button" aria-expanded={mostrarTodosCompromissos} onClick={() => setMostrarTodosCompromissos(value => !value)} className="min-h-11 w-full rounded-xl border border-surface-border/60 bg-surface-raised/40 px-3 text-xs font-semibold text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
                    {mostrarTodosCompromissos ? "Recolher compromissos" : `Ver mais ${consultasHoje.length + cirurgiasHoje.length + examesHoje.length - 3} compromisso${consultasHoje.length + cirurgiasHoje.length + examesHoje.length - 3 === 1 ? "" : "s"}`}
                  </button>
                )}

              </div>
            </motion.section>
          )}

          {/* ===================================================
              INTELIGÊNCIA DE SAÚDE — PULSO + RAIL PRIORIZADO
          =================================================== */}

          {primaryMedicationCareOpportunity && !duplicatePrimaryWithdrawalP5 && !duplicatePrimaryStockUXR4 && (
            <motion.section
              initial={{
                opacity:
                  0,
                y:
                  10,
              }}
              animate={{
                opacity:
                  1,
                y:
                  0,
              }}
              transition={{
                duration:
                  0.24,
                delay:
                  0.08,
              }}
              className=""
            >
              <div
                className={`rounded-[20px] border p-3 shadow-sm ${
                  primaryMedicationCareOpportunity.level ===
                  "urgent"
                    ? "border-coral/30 bg-gradient-to-br from-coral/10 via-surface to-surface"
                    : primaryMedicationCareOpportunity.level ===
                        "attention"
                      ? "border-amber-400/25 bg-gradient-to-br from-amber-400/8 via-surface to-surface"
                      : "border-ice/20 bg-gradient-to-br from-ice/8 via-surface to-surface"
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      primaryMedicationCareOpportunity.level ===
                      "urgent"
                        ? "bg-coral/15 text-coral"
                        : primaryMedicationCareOpportunity.level ===
                            "attention"
                          ? "bg-amber-400/10 text-amber-400"
                          : "bg-ice/10 text-ice"
                    }`}
                  >
                    <MedicationFormatIcon
                      formato={primaryMedicationCareOpportunity.formato}
                      cores={primaryMedicationCareOpportunity.cores}
                      size={23}
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`font-mono text-[8px] font-bold uppercase tracking-[0.18em] ${
                        primaryMedicationCareOpportunity.level ===
                        "urgent"
                          ? "text-coral"
                          : primaryMedicationCareOpportunity.level ===
                              "attention"
                            ? "text-amber-400"
                            : "text-ice"
                      }`}
                    >
                      Continuidade do tratamento
                    </p>

                    <h2 className="mt-1 text-sm font-bold text-ink-primary">
                      {
                        primaryMedicationCareOpportunity.title
                      }
                    </h2>

                    <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                      {
                        primaryMedicationCareOpportunity.message
                      }
                    </p>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span className="rounded-full border border-surface-border/70 bg-surface-raised px-2 py-1 font-mono text-[8px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                        {primaryMedicationCareOpportunity.careStageLabel}
                      </span>
                      {primaryMedicationCareOpportunity.plannedAcquisitionCount ? (
                        <span className="rounded-full border border-surface-border/60 bg-surface-raised px-2 py-1 text-[10px] text-ink-muted">
                          Futuro · não altera estoque
                        </span>
                      ) : null}
                    </div>

                    {primaryMedicationCareOpportunity.latestRenewalDate && (
                      <p className="mt-2 font-mono text-xs text-ink-faint">
                        {primaryMedicationCareOpportunity.latestRenewalKind === "receita"
                          ? "Última receita registrada: "
                          : "Última aquisição registrada: "}
                        {formatVaultClinicalDateBR(primaryMedicationCareOpportunity.latestRenewalDate)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      trigger("vibrate");

                      router.push(
                        primaryMedicationCareOpportunity.actionHref
                      );
                    }}
                    className={`rounded-xl px-3 py-2.5 text-[10px] font-bold transition-all active:scale-[0.98] ${
                      primaryMedicationCareOpportunity.level ===
                      "urgent"
                        ? "bg-emerald-300 text-void"
                        : "bg-emerald-300 text-void"
                    }`}
                  >
                    {primaryMedicationCareOpportunity.actionLabel}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      trigger("vibrate");

                      router.push(
                        primaryMedicationCareOpportunity.medicationHref
                      );
                    }}
                    className="rounded-xl border border-surface-border bg-surface-raised px-3 py-2.5 text-[10px] font-semibold text-ink-primary transition-all active:scale-[0.98]"
                  >
                    Ver medicamento
                  </button>
                </div>

                {primaryMedicationCareOpportunity.treatmentHref && (
                  <button
                    type="button"
                    onClick={() => {
                      trigger("vibrate");

                      router.push(
                        primaryMedicationCareOpportunity.treatmentHref!
                      );
                    }}
                    className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-surface-border/70 bg-surface-raised/70 px-3 py-2.5 text-left transition-all active:scale-[0.98]"
                  >
                    <TreatmentIdentityIconR03 entity={primaryMedicationCareOpportunity.treatmentId?{id:primaryMedicationCareOpportunity.treatmentId}:null} size={18} className="shrink-0"/>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-ink-primary">
                        Ver tratamento vinculado
                      </p>

                      <p className="truncate text-xs text-ink-muted">
                        {
                          primaryMedicationCareOpportunity.treatmentName
                        }
                      </p>
                    </div>

                    <ChevronRight
                      size={14}
                      className="shrink-0 text-ink-faint"
                    />
                  </button>
                )}


                {!primaryMedicationCareOpportunity.treatmentHref && primaryMedicationCareOpportunity.medicamentoId && (
                  <button type="button" aria-label={`Relacionar um tratamento ao medicamento ${primaryMedicationCareOpportunity.medicamentoNome}`}
                    onClick={() => { trigger("vibrate"); router.push(`/saude/medicamentos/editar?id=${encodeURIComponent(primaryMedicationCareOpportunity.medicamentoId)}&return_to=${encodeURIComponent("/")}`); }}
                    className="mt-2 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-sky-300/25 bg-sky-300/[.04] px-3 py-2.5 text-left text-xs font-semibold text-sky-200">
                    <FolderHeart size={17} className="shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1">Relacionar tratamento</span><ChevronRight size={15} aria-hidden="true" className="shrink-0" />
                  </button>
                )}

                <p className="mt-3 text-center text-xs leading-relaxed text-ink-faint">
                  O Vault cruza seus próprios registros de estoque, renovação e tratamento. Isso não substitui orientação profissional.
                </p>
              </div>
              {medicationCareOpportunities.length > 1 ? (
                <div className="mt-2" data-vault-home-optional-p6="continuity">
                  <div id="home-continuity-other">
                    <MedicationCareOpportunityQueue
                      items={medicationCareOpportunities.slice(1).filter(item => !continuationWithdrawalAlreadyVisibleP5(item.actionHref, retiradasAgendaM147)&&!continuityAlreadyPresented(item,unifiedAlerts))}
                      onNavigate={(href)=>{trigger("vibrate");router.push(withReturnTarget(href, "/"));}}
                    />
                  </div>
                </div>
              ) : null}
            </motion.section>
          )}

          {(duplicatePrimaryWithdrawalP5||duplicatePrimaryStockUXR4)&&medicationCareOpportunities.length>1&&<div data-vault-home-optional-p6="continuity"><MedicationCareOpportunityQueue items={medicationCareOpportunities.slice(1).filter(item=>!continuationWithdrawalAlreadyVisibleP5(item.actionHref,retiradasAgendaM147)&&!continuityAlreadyPresented(item,unifiedAlerts))} onNavigate={href=>{trigger("vibrate");router.push(withReturnTarget(href, "/"));}}/></div>}

          {/* ===================================================
              TRATAMENTOS
          =================================================== */}

          <motion.section data-vault-home-optional-p6="treatments"
            initial={{
              opacity: 0,
              y: 10,
            }}
            animate={{
              opacity: 1,
              y: 0,
            }}
            transition={{
              duration: 0.24,
              delay: 0.08,
            }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <FolderHeart
                    size={
                      15
                    }
                    className="text-sky-300"
                  />

                  <h2 className="font-display text-sm font-semibold text-ink-primary">
                    Tratamentos
                  </h2>
                </div>

                <p className="mt-0.5 text-xs text-ink-muted">
                  Acompanhamentos desta pessoa
                </p>
              </div>

              {tratamentos.length >
                0 && (
                <button
                  type="button"
                  onClick={() => {
                    trigger(
                      "vibrate"
                    );

                    router.push(
                      "/saude/tratamentos"
                    );
                  }}
                  className="text-[10px] font-semibold text-ice"
                >
                  Ver todos
                </button>
              )}
            </div>

            {tratamentos.length ===
            0 ? (
              <button
                type="button"
                onClick={() => {
                  trigger(
                    "vibrate"
                  );

                  router.push(
                    "/saude/tratamentos"
                  );
                }}
                className="flex w-full items-center justify-between rounded-[22px] border border-dashed border-surface-border/60 bg-surface/40 px-4 py-4 text-left transition-all active:scale-[0.985]"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-300">
                    <FolderHeart
                      size={
                        16
                      }
                    />
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-ink-primary">
                      Nenhum tratamento cadastrado
                    </p>

                    <p className="text-xs text-ink-muted">
                      Toque para acessar Tratamentos
                    </p>
                  </div>
                </div>

                <ChevronRight
                  size={
                    15
                  }
                  className="text-ink-faint"
                />
              </button>
            ) : (
              <div
                className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2"
              >
                {tratamentos
                  .slice(
                    0,
                    4
                  )
                  .map(
                  (
                    tratamento: any
                  ) => {

                    const cor =
                      resolveTreatmentColor(tratamento) ||
                      "#8B5CF6";

                    return (
                      <button
                        type="button"
                        key={
                          tratamento.id
                        }
                        onClick={() => {
                          trigger(
                            "vibrate"
                          );

                          router.push(
                            withReturnTarget(`/saude/tratamentos/detalhes?id=${tratamento.id}`, "/")
                          );
                        }}
                        className="flex min-h-[70px] w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-[20px] border bg-surface px-3 py-2.5 text-left shadow-sm transition-colors active:scale-[0.985] motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
                        style={{
                          borderColor:
                            `${cor}30`,

                          borderLeftWidth:
                            3,

                          borderLeftColor:
                            cor,
                        }}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                            style={{
                              backgroundColor:
                                `${cor}15`,

                              color:
                                cor,
                            }}
                          >
                            <TreatmentIdentityIconR03 entity={tratamento} size={17}/>
                          </div>

                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink-primary">
                              {
                                tratamento.nome
                              }
                            </p>

                            <p className="truncate text-xs text-ink-muted">
                              {tratamento.status ===
                              "ativo"
                                ? "Em andamento"
                                : tratamento.status ===
                                    "concluido"
                                  ? "Concluído"
                                  : "Suspenso"}
                            </p>
                          </div>
                        </div>

                        <ChevronRight
                          size={
                            15
                          }
                          className="shrink-0 text-ink-faint"
                        />
                      </button>
                    );
                  }
                )}

              </div>
            )}
          </motion.section>

          {/* ===================================================
              ACESSO RÁPIDO
          =================================================== */}

          {/* V33: fatos próprios em widgets de leitura; não disputam a primeira dobra. */}
          <div data-vault-v33="care-continuity" data-vault-home-optional-p6="extended-care" className="space-y-2">
            <TreatmentContinuityA4 context="home" maxItems={2} />
            <RehabM5AgendaStrip />
            <HospitalizationA5AgendaStrip />
            <VaccinationAccessA8 context="home" />
            <A9ReadOnlySummary360 context="home" />
            <A10ContextLink context="home" compact />
          </div>
          <div data-vault-home-optional-p6="exam-agenda"><ExamAgendaM2 compact /></div>
          <VitalContextCard origin="/" day={hoje}/>
          <div id="home-organizacao-secao" data-vault-home-optional-p6="organization" className="scroll-mt-24" role="region" aria-label="Acompanhamento de saúde">
            <HomeCommandCenter
              gastoMes={metricasFinanceiras.gastoMesAtual}
              diferencaMes={metricasFinanceiras.diff}
              totalRede={medicos.length + farmacias.length + hospitais.length + locais.length}
              mode="secondary"
              onOpenOccurrences={() => { trigger("vibrate"); router.push("/saude/central-m144?return_to=%2F"); }}
            />
          </div>



        </section>

        {/* =====================================================
            EXPLICABILIDADE DA INTELIGÊNCIA
        ===================================================== */}

        {homeModalScopeValid&&homeSelectedLedger&&!mostrarFontesInteligencia&&<HomeBrainLedgerDetail key={homeSelectedLedger.key} alert={homeSelectedLedger} onClose={()=>{setHomeLedgerSelection(null);setInsightExplicado(null);}} onNavigate={navigateHomeBrain}/>}
        <HealthInsightExplanationSheet
          isOpen={
            homeModalScopeValid&&(!homeSelectedLedger||mostrarFontesInteligencia)&&(Boolean(insightExplicado)||mostrarFontesInteligencia)
          }
          mode={
            mostrarFontesInteligencia
              ? "sources"
              : "insight"
          }
          insight={
            insightExplicado
          }
          sources={
            healthIntelligence
              .maturity
              .sources
          }
          analysisDate={homeSelectedLedger?brainContextAnalysisDate(homeSelectedLedger.last_detected_at):undefined}
          relatedMedications={insightExplicado?homeBrainMedicationIds({entidade_tipo:insightExplicado.entidadeTipo,entidade_id:insightExplicado.entidadeId,entidade_ids:insightExplicado.entidadeIds,relacoes_contextuais:insightExplicado.relacoesContextuais}).flatMap(id=>{const med=scopedBrainMedication(medicamentos,id,user?.id,activePersonId);return med?[med]:[]}):[]}
          onDossier={homeSelectedLedger?()=>navigateHomeBrain(`/inteligencia/alertas?insight=${encodeURIComponent(homeSelectedLedger.insight_id)}`):undefined}
          onClose={() => {
            setHomeLedgerSelection(null);
            setInsightExplicado(
              null
            );

            setMostrarFontesInteligencia(
              false
            );
          }}
          onNavigate={navigateHomeBrain}
        />

        {/* =====================================================
            MODAL DE DOSES
        ===================================================== */}

        {modalPendenciasAberto&&<PendingDosesModal
          initialReviewKeys={careSelection?.scope===careIdentity?careSelection.keys:undefined}
          authorityPending={macro02Mode!=='premium'&&macro02Mode!=='legacy'}
          authorityUnavailable={macro02Mode==='unavailable'}
          key={JSON.stringify([user?.id,activePersonId])}
          isOpen={
            modalPendenciasAberto
          }
          onClose={() => {
            trigger(
              "vibrate"
            );

            setModalPendenciasAberto(false);
            if(careSelection?.scope===careIdentity)setCareReturnRevision(value=>value+1);
            setCareSelection(null);
          }}
          doses={
            pendingReviewDoses
          }
          onResolveDose={
            handleResolveDosePendente
          }
          isProcessingDose={
            processandoDoseId
          }
          onExpand={() => {
            setModalPendenciasAberto(
              false
            );

            setCareSelection(null);
            // P8: a expansão abre a área de doses, não o topo genérico do Hoje.
            router.push(
              "/hoje?focus=doses"
            );
          }}
        />}

      </main>
    </PageTransition>
  );
}
