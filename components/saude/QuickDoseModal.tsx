// components/saude/QuickDoseModal.tsx
"use client";
import {administrationFeedback,operationFeedback} from "@/lib/user-operation-feedback";
import {VaultSearchField} from "@/components/ui/VaultSearchField";
import {administrationReview,rememberConfirmedAdministrationUnit,resolveRecognizedAdministrationUnit,preferredAdministrationDraft,preferredNewAdministrationDraft,compatibleNewDoseQuantity,previewNewAdministrationStock} from "@/lib/dose-premium/home-review";
import { RecognizedUnitCard } from "@/components/hoje/RecognizedUnitCard";
import {AdministrationStockSetup} from "@/components/hoje/AdministrationStockSetup";
import {DormantQuickDoseModal} from "@/components/saude/DormantQuickDoseModal";
import {useMacro02ModeR5} from "@/hooks/useMacro02ModeR5";
import {Macro02AuthorityHoldR5} from "@/components/saude/Macro02AuthorityHoldR5";
import {useRouter} from "next/navigation";
import { CustomDatePicker } from "@/components/DatePicker";
import { HealthDateTimePicker } from "@/components/saude/HealthDateTimePicker";
import { DoseHistoricalUnitField, unitDraftSnapshot, type UnitDraft } from "@/components/hoje/DoseHistoricalUnitField";
import { DOSE_UNITS, readDoseUnit, describeHistoricalDose, type DoseUnitFields } from "@/lib/dose-premium/historical-unit";
import { HealthTimePicker } from "@/components/saude/HealthTimePicker";
import { civilDoseInstant, quickAdministrationInstant } from "@/lib/dose-premium/review-intent";
import { buildDoseSlotIndex, resolveDoseSlot } from "@/lib/dose-slot-authority";
import { verifyDoseSnapshotAck, type DoseSnapshot } from "@/lib/dose-premium/compatibility";
import { cycleIdentity, explicitStockUnit } from "@/lib/dose-premium/stock-cycle";
import { medicationStockCountHref, medicationStockReviewHref } from "@/lib/health-intelligence/medication-restock-navigation";
import { useAuth } from "@/hooks/useAuth";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { historicalPharmaceuticalIdentity } from "@/lib/dose-premium/pharmaceutical-snapshot";
import { BottomSheet } from "@/components/ui/BottomSheet";

import {
  AnimatePresence,
  motion,
} from "framer-motion";

import {
  AlertTriangle,
  CalendarClock,
  ChevronDown,
  PackageCheck,
  SlidersHorizontal,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  Minus,
  Pill,
  Plus,
  Search,
  Timer,
  X,
  Zap,
} from "lucide-react";

import {
  useMedicamentos,
} from "@/hooks/useMedicamentos";

import {
  useActivePersonId,
} from "@/hooks/useActivePersonId";

import {
  useDoseLogs,
} from "@/hooks/useDoseLogs";

import {
  doseLogsRepository,
} from "@/lib/repositories/doseLogs";

import {
  getLocalTodayISO,
} from "@/lib/health-utils";

import {
  assessDoseQuantitySafety,
} from "@/lib/health-intelligence/dose-quantity-safety";

import {
  useHapticFeedback,
} from "@/lib/haptics";

import {
  useToast,
} from "@/components/ToastProvider";

import type {
  DoseLog,
  Medicamento,
} from "@/lib/types";

import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";
import { contextualDoseQuantity } from "@/lib/dose-plan-authority";
import { reconcileQuickDoseDraftSTB, selectQuickDoseMedicationSTB, editQuickDoseQuantitySTB, isQuickDoseContextSTB, maySuggestQuickDoseQuantitySTB, isValidQuickDoseDateSTB, type QuickDoseDraftSessionSTB } from "@/lib/ui/quick-dose-draft-stb";

// ============================================================
// TIPOS
// ============================================================

interface QuickDoseModalProps {
  isOpen: boolean;
  onClose: () => void;

  /*
   * Quando informado, abre diretamente para um medicamento
   * específico.
   */
  preselectedMedicamentoId?: string;
  initialSlot?: {day:string;hour:string};

  onSuccess?: () => void;
  /** Care-session input; the owning journal may checkpoint it locally, never as a clinical fact. */
  sessionDraft?: QuickDoseSessionDraft | null;
  onSessionDraft?: (draft: QuickDoseSessionDraft) => void;
  onSessionCheckpoint?: (draft: QuickDoseSessionDraft) => void;
  prepareCareCommit?: (draft: QuickDoseSessionDraft) => Promise<import('@/lib/care-continuity/draft-journal').CareDraftCommit>;
  settleCareCommit?: (record?:Readonly<DoseLog>) => Promise<void>;
  onReviewed?: () => void;
  onHistoryNavigation?: () => void;
  onPersisted?: (record: Readonly<DoseLog>) => void;
}

type QuickDoseHistoryDraft = {
  token: string;
  accountId: string;
  personId: string;
  medicationId: string;
  expiresAt: number;
  origin: string;
  day: string;
  hour: string;
  now: boolean;
  quantity: number;
  extra: boolean;
  reason: string;
  unitChoice: { key: string; draft: UnitDraft; touched: boolean } | null;
};
export type QuickDoseSessionDraft = Omit<QuickDoseHistoryDraft,'token'|'expiresAt'|'origin'> & {
  quantityText?: string | null;
  actualDraft?: {context:string;value:string} | null;
};
let pausedHistoryDraft: QuickDoseHistoryDraft | null = null;

type DoseMode =
  | "scheduled"
  | "ad-hoc";

// ============================================================
// HELPERS — HORÁRIO
// ============================================================



function isValidTime(
  value: string
): boolean {
  const match =
    /^(\d{2}):(\d{2})$/.exec(
      value
    );

  if (!match) {
    return false;
  }

  const hours =
    Number(
      match[1]
    );

  const minutes =
    Number(
      match[2]
    );

  return (
    Number.isInteger(
      hours
    ) &&
    Number.isInteger(
      minutes
    ) &&
    hours >=
      0 &&
    hours <=
      23 &&
    minutes >=
      0 &&
    minutes <=
      59
  );
}

function getCurrentTime(now = new Date()): string {

  return `${String(
    now.getHours()
  ).padStart(
    2,
    "0"
  )}:${String(
    now.getMinutes()
  ).padStart(
    2,
    "0"
  )}`;
}

function timeToMinutes(
  value: string
): number {
  if (
    !isValidTime(
      value
    )
  ) {
    return Number.POSITIVE_INFINITY;
  }

  const [
    hour,
    minute,
  ] =
    value
      .split(":")
      .map(Number);

  return (
    hour *
      60 +
    minute
  );
}

function buildLocalTakenAtIso(date:string,time:string):string {
  return civilDoseInstant(date,time,new Date().toISOString());
}

// ==========================================================
// HELPERS — MEDICAMENTO / DOSE
// ============================================================

function normalizeSchedules(
  medicamento?: Medicamento
): string[] {
  if (
    !medicamento ||
    medicamento.tipo_uso !==
      "continuo" ||
    !Array.isArray(
      medicamento.estoque_horarios
    )
  ) {
    return [];
  }

  return Array.from(
    new Set(
      medicamento.estoque_horarios
        .map(
          (horario) =>
            horario
              ?.trim()
        )
        .filter(
          (
            horario
          ): horario is string =>
            Boolean(
              horario
            ) &&
            isValidTime(
              horario
            )
        )
    )
  ).sort(
    (
      first,
      second
    ) =>
      timeToMinutes(
        first
      ) -
      timeToMinutes(
        second
      )
  );
}

function isTakenLog(
  log: DoseLog
): boolean {
  return Boolean(
    log.tomado_em
  );
}

function findRecommendedSchedule(
  medicamento: Medicamento,
  doseLogs: DoseLog[]
): string | null {
  const schedules =
    normalizeSchedules(
      medicamento
    );

  if (
    schedules.length ===
    0
  ) {
    return null;
  }

  const medicationLogs =
    doseLogs.filter(
      (log) =>
        log.medicamento_id ===
        medicamento.id
    );

  const takenSchedules =
    new Set(
      medicationLogs
        .filter(
          isTakenLog
        )
        .map(
          (log) =>
            log.horario
        )
    );

  const pendingSchedules =
    schedules.filter(
      (horario) =>
        !takenSchedules.has(
          horario
        )
    );

  /*
   * Se todas as doses programadas já foram tomadas,
   * mantemos a rotina e selecionamos o horário mais próximo.
   *
   * Como setStatus é idempotente, uma segunda confirmação
   * daquele mesmo slot não descontará estoque novamente.
   */
  const candidates =
    pendingSchedules.length >
    0
      ? pendingSchedules
      : schedules;

  const currentMinutes =
    timeToMinutes(
      getCurrentTime()
    );

  return (
    [...candidates].sort(
      (
        first,
        second
      ) =>
        Math.abs(
          timeToMinutes(
            first
          ) -
            currentMinutes
        ) -
        Math.abs(
          timeToMinutes(
            second
          ) -
            currentMinutes
        )
    )[0] ||
    null
  );
}

function resolveDefaultDoseQuantity(medicamento?: Medicamento, slot?: DoseLog): number {
  return contextualDoseQuantity(medicamento, slot) ?? 0;
}

function resolveQuantityStep(unit: string | null, medication?: Medicamento): number {
  if (unit === "ml") return 0.1;
  const configured = medication?.estoque_unidade_por_dose;
  if (unit === "tablet" && explicitStockUnit(medication?.estoque_unidade_medida) === "tablet" &&
      typeof configured === "number" && Number.isFinite(configured) &&
      configured > 0 && configured % 1 === 0.5) return 0.5;
  return 1;
}

function formatQuantity(value: number): string {
  return String(value).replace(".", ",");
}

// ============================================================
// COMPONENTE
// ============================================================

export function PremiumQuickDoseModal({
  isOpen,
  onClose,
  preselectedMedicamentoId,
  initialSlot,
  onSuccess,
  historyDraft, sessionDraft, onSessionDraft, onSessionCheckpoint, prepareCareCommit, settleCareCommit, onReviewed, onPersisted, onHistoryNavigation,
}: QuickDoseModalProps & { historyDraft?: QuickDoseHistoryDraft | null }) {
  const router=useRouter();
  const saveLock=useRef(false);
  const draftSessionSTB=useRef<QuickDoseDraftSessionSTB|null>(null);
  const extraReasonInputRef=useRef<HTMLInputElement>(null);


  const {
    trigger,
  } =
    useHapticFeedback();

  const {
    showToast,
  } =
    useToast();

  const {
    medicamentos:
      rawMedicamentos,
  } =
    useMedicamentos();

  const {
    activePersonId,
  } =
    useActivePersonId();

  const {user}=useAuth();
  // A durable care seed must be available on the first render of this
  // editor, not after a default/quantity suggestion has been committed.
  const scopedSeed=sessionDraft&&sessionDraft.accountId===user?.id&&sessionDraft.personId===activePersonId&&
    (!preselectedMedicamentoId||preselectedMedicamentoId===sessionDraft.medicationId)&&
    isValidQuickDoseDateSTB(sessionDraft.day)&&isValidTime(sessionDraft.hour)?sessionDraft:null;
  const [useCurrentInstant, setUseCurrentInstant] = useState(()=>scopedSeed?.now??!initialSlot);
  const [unitChoice,setUnitChoice]=useState<{key:string;draft:UnitDraft;touched:boolean}|null>(()=>scopedSeed?.unitChoice??null);
  const today = getLocalTodayISO();
  const maxScheduleDate = useMemo(() => {
    const date = new Date(`${today}T12:00:00`);
    date.setDate(date.getDate() + 30);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }, [today]);
  // VAULT_RETROACTIVE_DOSE_V70
  const [doseDate,setDoseDate]=useState(()=>scopedSeed?.day??today);
  const [actualDraft,setActualDraft]=useState<{context:string;value:string}|null>(()=>scopedSeed?.actualDraft??null);
  const reviewedSlotRef=useRef<{context:string;expected:DoseSnapshot|null}|null>(null);
  const { doseLogs, isLoading: doseScopeLoading } = useDoseLogs(doseDate,user?.id??null);

  // ==========================================================
  // MEDICAMENTOS DISPONÍVEIS
  // ==========================================================

  const medicamentosAtivos =
    useMemo(
      () => {
        if (
          !activePersonId ||
          !user?.id ||
          !rawMedicamentos
        ) {
          return [];
        }

        return rawMedicamentos.filter(
          (
            medicamento:
              Medicamento
          ) =>
            (medicamento.status !==
              "descontinuado" ||
              medicamento.tipo_uso ===
                "sos" ||
              medicamento.tipo_uso ===
                "esporadico") &&
            medicamento.person_id ===
              activePersonId && medicamento.user_id === user.id
        );
      },
      [
        rawMedicamentos,
        activePersonId,
        user?.id,
      ]
    );

  // ==========================================================
  // ESTADO
  // ==========================================================

  const [
    doseMedId,
    setDoseMedId,
  ] =
    useState(()=>scopedSeed?.medicationId??"");

  const [
    doseQtd,
    setDoseQtd,
  ] =
    useState(()=>scopedSeed?.quantity??0);

  const [
    doseHora,
    setDoseHora,
  ] =
    useState(()=>scopedSeed?.hour??"");

  const [
    searchQuery,
    setSearchQuery,
  ] =
    useState("");

  const [
    isSaving,
    setIsSaving,
  ] =
    useState(false);

  const [
    lateDoseDecisionOpen,
    setLateDoseDecisionOpen,
  ] =
    useState(
      false
    );

  const [
    quantitySafetyOpen,
    setQuantitySafetyOpen,
  ] =
    useState(
      false
    );

  const [quantityInput, setQuantityInput] = useState<string | null>(()=>scopedSeed?.quantityText??null);
  const [acceptedUnusualQuantity, setAcceptedUnusualQuantity] = useState<string | null>(null);

  const [registerAsExtra, setRegisterAsExtra] =
    useState(()=>scopedSeed?.extra??false);

  const [doseReason, setDoseReason] =
    useState(()=>scopedSeed?.reason??"");
  const [extraReasonErrorM1,setExtraReasonErrorM1]=useState(false);

  // ==========================================================
  // MEDICAMENTO SELECIONADO
  // ==========================================================

  const targetMedicationId =
    preselectedMedicamentoId ||
    doseMedId;

  const selectedMed =
    medicamentosAtivos.find(
      (
        medicamento
      ) =>
        medicamento.id ===
        targetMedicationId
    );

  const horariosProgramados=useMemo(()=>Array.from(new Set([
    ...normalizeSchedules(selectedMed),
    ...doseLogs.filter(log=>log.user_id===user?.id&&log.person_id===activePersonId&&log.medicamento_id===selectedMed?.id&&log.data===doseDate&&log.dose_kind==='planned').map(log=>log.horario),
  ].filter(isValidTime))).sort(),[selectedMed,doseLogs,doseDate,user?.id,activePersonId]);
  const existingSlot=useMemo(()=>resolveDoseSlot(buildDoseSlotIndex(doseLogs,{userId:user?.id,personId:activePersonId??undefined}),selectedMed?.id??'',doseDate,doseHora),[doseLogs,user?.id,activePersonId,selectedMed?.id,doseDate,doseHora]);
  const existingScheduledLog=existingSlot.records.length===1?existingSlot.records[0]:undefined;
  const doseMode:DoseMode=!useCurrentInstant&&!registerAsExtra&&(horariosProgramados.includes(doseHora)||existingSlot.records.length>0)?'scheduled':'ad-hoc';

  const chosenDoseTime =
    isValidTime(doseHora)
      ? new Date(`${doseDate}T${doseHora}:00`).getTime()
      : Number.NaN;
  const scheduledInFuture = doseMode==='scheduled'&&chosenDoseTime>Date.now();
  const willScheduleAdHoc =
    doseMode === "ad-hoc" && !useCurrentInstant &&
    Number.isFinite(chosenDoseTime) &&
    chosenDoseTime > Date.now();

  const [setupBusy,setSetupBusy]=useState(false);
  const review=administrationReview(selectedMed,{user_id:user?.id??'',person_id:activePersonId??''},doseMode==='scheduled'&&existingScheduledLog?.id&&existingScheduledLog.person_id?{...existingScheduledLog,id:existingScheduledLog.id,person_id:existingScheduledLog.person_id}:null);
  const newAdministration=doseMode==='ad-hoc'&&!willScheduleAdHoc;
  const preferred=(newAdministration?preferredNewAdministrationDraft:preferredAdministrationDraft)(review,typeof window==='undefined'?undefined:window.localStorage);
  const unitContext=JSON.stringify([selectedMed?.user_id,activePersonId,selectedMed?.id,review.presentation]);
  const actualContext=JSON.stringify([unitContext,doseDate,doseHora,doseMode]);
  const existingActual=existingScheduledLog?.tomado_em?new Date(existingScheduledLog.tomado_em):null;
  const actualDefault=existingActual&&Number.isFinite(existingActual.valueOf())?`${existingActual.getFullYear()}-${String(existingActual.getMonth()+1).padStart(2,'0')}-${String(existingActual.getDate()).padStart(2,'0')}T${String(existingActual.getHours()).padStart(2,'0')}:${String(existingActual.getMinutes()).padStart(2,'0')}`:"";
  const actualValue=actualDraft?.context===actualContext?actualDraft.value:actualDefault;
  const currentUnitChoice=unitChoice?.key===unitContext?unitChoice:null;
  const historicalUnit=doseMode==='scheduled'?readDoseUnit(existingScheduledLog??{}):readDoseUnit({});
  const unitDraft:UnitDraft=currentUnitChoice?.draft??preferred;
  const unitReviewed=currentUnitChoice?.touched??preferred.unitReviewed;
  const recognizedUnit=selectedMed&&!willScheduleAdHoc&&historicalUnit.state!=='known'?resolveRecognizedAdministrationUnit(review,typeof window==='undefined'?undefined:window.localStorage):null;
  const unitDetailsRef=useRef<HTMLDetailsElement>(null);
  const scheduledAlreadyTaken =
    doseMode ===
      "scheduled" &&
    Boolean(
      existingScheduledLog
        ?.tomado_em
    );

  const quantityStep = resolveQuantityStep(
    historicalUnit.state === "known" ? historicalUnit.fields.unidade_dose : unitDraft.code,
    selectedMed
  );

  const doseUnit = historicalUnit.state === "known" ? historicalUnit.fields.unidade_dose : unitDraft.code;
  const customUnitLabel = historicalUnit.state === "known" ? historicalUnit.fields.unidade_dose_rotulo : unitDraft.customLabel.trim();
  const quantityContext = JSON.stringify([actualContext, actualValue, useCurrentInstant, registerAsExtra, doseUnit, customUnitLabel, doseQtd]);
  const accountId = user?.id;
  const medicationId = selectedMed?.id;

  const quantityHistoryKey = JSON.stringify([accountId, activePersonId, medicationId, unitContext, doseUnit, customUnitLabel, doseDate, doseHora, useCurrentInstant, existingScheduledLog?.id]);
  // P17: one scoped historical read for contextual display and existing
  // quantity safety. Last documented administration is a fact, not advice.
  const quantityHistory = useLiveQuery(async () => {
    if (!isOpen || !accountId || !activePersonId || !medicationId) return undefined;
    const through = useCurrentInstant ? Date.now() : new Date(`${doseDate}T${doseHora}:00`).valueOf();
    const now=Date.now();
    const taken=await db.doseLogs.where("[user_id+person_id]").equals([accountId,activePersonId]).filter(log=>
      log.medicamento_id===medicationId && !!log.tomado_em && !log.ignorado_em &&
      Number.isFinite(Date.parse(log.tomado_em)) && Date.parse(log.tomado_em)<=now
    ).toArray();
    taken.sort((a,b)=>Date.parse(a.tomado_em!)-Date.parse(b.tomado_em!));
    const latest=taken.at(-1)??null;
    const rows=Number.isFinite(through)&&doseUnit?taken.filter(log=>{
      if(log.id===existingScheduledLog?.id||Date.parse(log.tomado_em!)>=through)return false;
      const unit=readDoseUnit(log),snapshot=historicalPharmaceuticalIdentity(log);
      return unit.state==="known"&&unit.fields.unidade_dose===doseUnit&&
        (doseUnit!=="custom"||unit.fields.unidade_dose_rotulo===customUnitLabel)&&
        !!snapshot&&snapshot.dosagem===(selectedMed?.dosagem||null)&&
        snapshot.formato===(selectedMed?.formato||null)&&
        snapshot.forma_farmaceutica===(selectedMed?.forma_farmaceutica||null);
    }):[];
    return {key:quantityHistoryKey,quantities:rows.slice(-20).map(row=>row.quantidade??0),latest};
  }, [isOpen,quantityHistoryKey]);
  const historyReady=quantityHistory?.key===quantityHistoryKey;
  const lastDocumentedDose=historyReady?quantityHistory?.latest:null;
  const isAdditionalRegistration=!!selectedMed&&doseMode==="ad-hoc"&&!willScheduleAdHoc&&selectedMed.tipo_uso!=="sos"&&selectedMed.tipo_uso!=="esporadico";

  const quantitySafetyAssessment = assessDoseQuantitySafety({
    quantity: doseQtd,
    configuredQuantity: doseUnit && explicitStockUnit(selectedMed?.estoque_unidade_medida) === doseUnit
      ? selectedMed?.estoque_unidade_por_dose : null,
    historicalQuantities: quantityHistory?.key === quantityHistoryKey ? quantityHistory.quantities : undefined,
    unitLabel: doseUnit === "custom" ? customUnitLabel || "unidade informada" : doseUnit ? DOSE_UNITS[doseUnit][1] : "unidade não informada",
  });

  const sessionDraftCallback=useRef(onSessionDraft);sessionDraftCallback.current=onSessionDraft;
  const sessionSnapshot=useRef<QuickDoseSessionDraft|null>(null);
  sessionSnapshot.current=user?.id&&activePersonId&&selectedMed?.id?{accountId:user.id,personId:activePersonId,medicationId:selectedMed.id,day:doseDate,hour:doseHora,now:useCurrentInstant,quantity:doseQtd,extra:registerAsExtra,reason:doseReason,unitChoice:currentUnitChoice,quantityText:quantityInput,actualDraft}:null;
  useEffect(()=>()=>{if(sessionSnapshot.current)sessionDraftCallback.current?.(sessionSnapshot.current);},[]);
  // Only the care workspace supplies this port. Coalesce typing; do not
  // change the clinical writer or send a draft to the remote queue.
  const checkpointCallback=useRef(onSessionCheckpoint);checkpointCallback.current=onSessionCheckpoint;
  const checkpointKey=onSessionCheckpoint&&isOpen&&sessionSnapshot.current?JSON.stringify(sessionSnapshot.current):null;
  const lastCheckpoint=useRef<string|null>(null);
  useEffect(()=>{
    if(!checkpointKey)return;
    const flush=()=>{
      const current=sessionSnapshot.current;
      if(!current||!checkpointCallback.current||JSON.stringify(current)!==checkpointKey||lastCheckpoint.current===checkpointKey)return;
      lastCheckpoint.current=checkpointKey;checkpointCallback.current(current);
    };
    const timer=window.setTimeout(flush,220);
    const onHidden=()=>{if(document.visibilityState==='hidden')flush();};
    document.addEventListener('visibilitychange',onHidden);
    window.addEventListener('pagehide',flush);
    return()=>{window.clearTimeout(timer);document.removeEventListener('visibilitychange',onHidden);window.removeEventListener('pagehide',flush);};
  },[checkpointKey]);

  // ==========================================================
  // RESET / ABERTURA
  // ==========================================================

  useEffect(
    () => {
      const transition=reconcileQuickDoseDraftSTB(draftSessionSTB.current,isOpen,activePersonId,preselectedMedicamentoId);
      draftSessionSTB.current=transition.session;
      if (transition.reset==="none") return;
      setUnitChoice(null);setActualDraft(null);reviewedSlotRef.current=null;
      setDoseQtd(0);
      setQuantityInput(null);

      setSearchQuery(
        ""
      );

      setLateDoseDecisionOpen(
        false
      );

      setQuantitySafetyOpen(
        false
      );

      setAcceptedUnusualQuantity(
        null
      );

      setRegisterAsExtra(false);
      setDoseReason("");
      setExtraReasonErrorM1(false);
      const preservedDraft=historyDraft??sessionDraft;
      if (transition.reset === "session" && preservedDraft &&
          preservedDraft.accountId === user?.id && preservedDraft.personId === activePersonId &&
          (!preselectedMedicamentoId || preselectedMedicamentoId === preservedDraft.medicationId)) {
        draftSessionSTB.current = editQuickDoseQuantitySTB(selectQuickDoseMedicationSTB(transition.session, preservedDraft.medicationId));
        setDoseMedId(preservedDraft.medicationId);
        setDoseDate(preservedDraft.day);
        setDoseHora(preservedDraft.hour);
        setUseCurrentInstant(preservedDraft.now);
        setDoseQtd(preservedDraft.quantity);
        setRegisterAsExtra(preservedDraft.extra);
        setDoseReason(preservedDraft.reason);
        setUnitChoice(preservedDraft.unitChoice);
        if(sessionDraft){setQuantityInput(sessionDraft.quantityText??null);setActualDraft(sessionDraft.actualDraft??null);}
        return;
      }
      if (transition.reset==="session") {
        setUseCurrentInstant(!initialSlot);
        setDoseDate(initialSlot?.day??today);
        setDoseHora(initialSlot?.hour??getCurrentTime());
      }

      if (
        preselectedMedicamentoId
      ) {
        setDoseMedId(
          preselectedMedicamentoId
        );

        return;
      }

      setDoseMedId("");
    },
    [
      isOpen,
      preselectedMedicamentoId,
      activePersonId,
      today,
      historyDraft,
      sessionDraft,
      user?.id,
    ]
  );

  /* STB-01: suggestions follow the selected slot only before a manual quantity edit.
   * Date/time are never reset by reactive medication or dose-log updates. */
  useEffect(
    () => {
      if (
        !isOpen ||
        !selectedMed ||
        !maySuggestQuickDoseQuantitySTB(draftSessionSTB.current,activePersonId,selectedMed.id)
      ) {
        return;
      }

      setDoseQtd(
        newAdministration ? (compatibleNewDoseQuantity(review, doseUnit) ?? 0) : resolveDefaultDoseQuantity(selectedMed, doseMode==='scheduled'?existingScheduledLog:undefined)
      );

      // M137: não substituir o horário escolhido ao atualizar quantidade.
      // O efeito de abertura já define o horário inicial.
    },
    [
      isOpen,
      activePersonId,
      preselectedMedicamentoId,
      selectedMed?.id,
      selectedMed?.estoque_unidade_por_dose,
      doseDate,
      doseHora,
      existingScheduledLog?.id,
      existingScheduledLog?.quantidade,
      doseMode, newAdministration, doseUnit, selectedMed?.estoque_unidade_medida,
    ]
  );

  // ==========================================================
  // BUSCA
  // ==========================================================

  const filteredMedicamentos =
    useMemo(
      () => {
        const normalizedQuery =
          searchQuery
            .toLowerCase()
            .trim();

        if (
          !normalizedQuery
        ) {
          return medicamentosAtivos;
        }

        return medicamentosAtivos.filter(
          (
            medicamento
          ) => {
            const nome =
              medicamento.nome
                ?.toLowerCase() ||
              "";

            const dosagem =
              medicamento.dosagem
                ?.toLowerCase() ||
              "";

            return (
              nome.includes(
                normalizedQuery
              ) ||
              dosagem.includes(
                normalizedQuery
              )
            );
          }
        );
      },
      [
        medicamentosAtivos,
        searchQuery,
      ]
    );

  // ==========================================================
  // SELEÇÃO
  // ==========================================================

  const handleSelectMedication =
    (
      medicamento:
        Medicamento
    ) => {
      if (
        !medicamento.id ||
        isSaving
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      if (preselectedMedicamentoId && preselectedMedicamentoId!==medicamento.id) return;
      if (targetMedicationId!==medicamento.id) {
        draftSessionSTB.current=selectQuickDoseMedicationSTB(draftSessionSTB.current,medicamento.id);
        setUnitChoice(null);setActualDraft(null);reviewedSlotRef.current=null;
        setDoseQtd(0);
        setQuantityInput(null);
        setRegisterAsExtra(false);
        setDoseReason("");
        setExtraReasonErrorM1(false);
        setLateDoseDecisionOpen(false);
      }
      setDoseMedId(
        medicamento.id
      );

      setQuantitySafetyOpen(
        false
      );

      setAcceptedUnusualQuantity(
        null
      );
    };

  const handleSelectSchedule =
    (
      horario:
        string
    ) => {
      if (
        isSaving
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      setAcceptedUnusualQuantity(null);
      setUseCurrentInstant(false);
      setDoseHora(
        horario
      );

      setLateDoseDecisionOpen(
        false
      );
    };

  const markQuantityEditedSTB=()=>{
    draftSessionSTB.current=editQuickDoseQuantitySTB(draftSessionSTB.current);
    setAcceptedUnusualQuantity(null);
  };

  const handleDecreaseQuantity =
    () => {
      if (
        isSaving
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      markQuantityEditedSTB();
      setQuantityInput(null);
      setDoseQtd(
        (
          current
        ) =>
          Math.max(
            quantityStep,
            Number(
              (
                current -
                quantityStep
              ).toFixed(
                3
              )
            )
          )
      );
    };

  const handleIncreaseQuantity =
    () => {
      if (
        isSaving
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      markQuantityEditedSTB();
      setQuantityInput(null);
      setDoseQtd(
        (
          current
        ) =>
          Number(
            (
              current +
              quantityStep
            ).toFixed(
              3
            )
          )
      );
    };

  // ==========================================================
  // CLOSE
  // ==========================================================

  const handleClose =
    () => {
      if (
        isSaving
      ) {
        return;
      }

      if (
        quantitySafetyOpen
      ) {
        trigger(
          "vibrate"
        );

        setQuantitySafetyOpen(
          false
        );

        return;
      }

      if (
        lateDoseDecisionOpen
      ) {
        trigger(
          "vibrate"
        );

        setLateDoseDecisionOpen(
          false
        );

        return;
      }

      trigger(
        "vibrate"
      );

      onClose();
    };

  // ==========================================================
  // SALVAR
  // ==========================================================

  const handleSalvar =
    async (
      options?: {
        tomadoEm?: string;
        status?: "taken" | "ignored";
        skipLatePrompt?: boolean;
        skipQuantityGuard?: boolean;
      }
    ) => {
      if (
        isSaving || saveLock.current
      ) {
        return;
      }

      if (
        !activePersonId
      ) {
        trigger(
          "error"
        );

        showToast(
          "Pessoa ativa não identificada.",
          "error"
        );

        return;
      }

      if (
        !selectedMed?.id
      ) {
        trigger(
          "error"
        );

        showToast(
          "Selecione um medicamento.",
          "error"
        );

        return;
      }

      if (
        !isValidTime(
          doseHora
        )
      ) {
        trigger(
          "error"
        );

        showToast(
          "Informe um horário válido.",
          "error"
        );

        return;
      }

      if (!isQuickDoseContextSTB(draftSessionSTB.current,activePersonId,selectedMed.id)) {
        showToast("Confira a pessoa e o medicamento antes de registrar.","error");
        return;
      }
      if (!isValidQuickDoseDateSTB(doseDate) || doseDate>maxScheduleDate) {
        showToast("Informe uma data válida.","error");
        return;
      }

      if (selectedMed.tipo_uso === "temporario" && doseMode === "ad-hoc" &&
          (!registerAsExtra || !doseReason.trim())) {
        setExtraReasonErrorM1(true);
        trigger("error");
        showToast("Dose fora do período: marque como extra e informe uma justificativa antes de salvar.", "error");
        window.requestAnimationFrame(()=>extraReasonInputRef.current?.focus());
        return;
      }

      const requestedStatus = options?.status ?? "taken";
      if (requestedStatus==="taken" && (doseMode!=="scheduled"||options?.skipLatePrompt) && (!Number.isFinite(doseQtd) || doseQtd<=0)) {
        trigger(
          "error"
        );

        showToast(
          "Informe uma quantidade válida.",
          "error"
        );

        return;
      }

      const quantityAlreadyAccepted =
        acceptedUnusualQuantity === quantityContext;

      if (
        !willScheduleAdHoc &&
        requestedStatus ===
          "taken" && Number.isFinite(doseQtd) && doseQtd>0 &&
        quantitySafetyAssessment.level !==
          "normal" &&
        !options?.skipQuantityGuard &&
        !quantityAlreadyAccepted
      ) {
        trigger(
          quantitySafetyAssessment.level ===
            "high"
            ? "error"
            : "vibrate"
        );

        setQuantitySafetyOpen(
          true
        );

        return;
      }

      // Macro02: explicit temporal decision is required even at the expected minute.
      // Editing the actual timestamp never changes the occurrence's civil slot.
      let expected:DoseSnapshot|null=null;
      if(doseMode==='scheduled'){
        if(doseScopeLoading||!user?.id||existingSlot.state==='conflict'||existingSlot.records.length>1){showToast('Confira os registros deste horário antes de alterar.','info');return;}
        if(!Number.isFinite(chosenDoseTime)){showToast('Confira o horário programado.','info');return;}
        if(requestedStatus==='ignored'&&chosenDoseTime>Date.now()){showToast('O horário programado ainda não chegou. Não confirme uma falta futura.','info');return;}
        if(requestedStatus==='taken'&&options?.skipLatePrompt&&(!options.tomadoEm||!Number.isFinite(Date.parse(options.tomadoEm))||Date.parse(options.tomadoEm)>Date.now())){showToast('Informe o instante real da tomada, não futuro.','info');return;}
        if(existingScheduledLog){if(!existingScheduledLog.id||!existingScheduledLog.person_id||existingScheduledLog.user_id!==user.id||existingScheduledLog.person_id!==activePersonId){showToast('Registro fora do contexto ativo.','error');return;}expected={...existingScheduledLog,id:existingScheduledLog.id,person_id:existingScheduledLog.person_id};}
        if(requestedStatus==='taken'&&!options?.skipLatePrompt){reviewedSlotRef.current={context:actualContext,expected};trigger('vibrate');setLateDoseDecisionOpen(true);return;}
        const reviewed=reviewedSlotRef.current;
        if(!reviewed||reviewed.context!==actualContext||Boolean(reviewed.expected)!==Boolean(expected)||reviewed.expected&&expected&&!verifyDoseSnapshotAck(reviewed.expected,expected)){showToast('A dose mudou desde a revisão. Confira novamente.','info');setLateDoseDecisionOpen(false);return;}
        expected=reviewed.expected;
      }

      let explicitUnit:DoseUnitFields|undefined;
      if(doseScopeLoading||!user?.id||selectedMed.user_id!==user.id){showToast("Aguarde a confirmação dos registros da pessoa ativa.","info");return;}
      if(setupBusy){showToast('Aguarde a gravação do cadastro.','info');return;}
      if(!willScheduleAdHoc&&requestedStatus==='taken'){
        if(historicalUnit.state==='invalid'){showToast('Unidade histórica inconsistente. Revise antes de alterar.','error');return;}
        if(historicalUnit.state==='known'){explicitUnit=historicalUnit.fields;}
        else{
          if(!unitReviewed){showToast('Confira e declare a unidade realmente administrada.','info');return;}
          try{explicitUnit=unitDraftSnapshot(unitDraft);}catch(error){showToast(operationFeedback(error,'Confira a unidade'),'error');return;}
        }

      }
      if(!prepareCareCommit)onReviewed?.();
      const savingSessionSTB=draftSessionSTB.current;
      saveLock.current=true;
      setIsSaving(
        true
      );

      setLateDoseDecisionOpen(
        false
      );

      setQuantitySafetyOpen(
        false
      );

      trigger(
        "vibrate"
      );

      let careDraftCommit:import('@/lib/care-continuity/draft-journal').CareDraftCommit|undefined;
      let careSettled=false;
      try {
        if(prepareCareCommit){
          if(willScheduleAdHoc||useCurrentInstant||doseDate>=today||!sessionSnapshot.current)throw Error('Confira a data anterior do rascunho.');
          careDraftCommit=await prepareCareCommit(sessionSnapshot.current);
          if(draftSessionSTB.current!==savingSessionSTB)return;
        }
        let savedDoseId:string|undefined;
        if (willScheduleAdHoc) {
          await doseLogsRepository.agendarDoseAvulsa({
            personId: activePersonId,
            medicamentoId: selectedMed.id,
            data: doseDate,
            horario: doseHora,
            quantidade: doseQtd,
            motivo: doseReason,
          });

          if (typeof window !== "undefined") {
            window.dispatchEvent(new Event("sync:process"));
          }
          if (draftSessionSTB.current!==savingSessionSTB) return;
          trigger("success");
          showToast(`Dose de ${selectedMed.nome} agendada para ${doseHora}. O estoque não foi alterado.`, "success");
          onSuccess?.();
          onClose();
          return;
        }

        /*
         * Dose programada:
         *
         * medicamento + pessoa + data + horário
         *
         * É um slot único.
         */
        const confirmedAt = new Date();
        const writeDay = useCurrentInstant ? [confirmedAt.getFullYear(), String(confirmedAt.getMonth() + 1).padStart(2, "0"), String(confirmedAt.getDate()).padStart(2, "0")].join("-") : doseDate;
        const writeHour = useCurrentInstant ? getCurrentTime(confirmedAt) : doseHora;
        const adHocActualAt = doseMode === 'ad-hoc'
          ? quickAdministrationInstant(writeDay, writeHour, useCurrentInstant, confirmedAt)
          : undefined;
        if (
          doseMode ===
          "scheduled"
        ) {
          savedDoseId=await doseLogsRepository.setStatus({
            ...(careDraftCommit?{careDraftCommit}:{}),
            unit:explicitUnit,adjustStock:true,automaticStock:requestedStatus==='taken',
            expected,
            personId:
              activePersonId,

            medicamentoId:
              selectedMed.id,

            data:
              doseDate,

            horario:
              doseHora,

            status:
              requestedStatus,

            quantidade: requestedStatus==='taken'?doseQtd:undefined,

            tomadoEm:
              requestedStatus ===
                "taken"
                ? (options?.tomadoEm ?? (doseDate<today ? buildLocalTakenAtIso(doseDate,doseHora) : undefined))
                : undefined,
          });
        } else {
          if (
            requestedStatus ===
            "ignored"
          ) {
            throw new Error(
              "Uma tomada avulsa não pode ser marcada como não tomada."
            );
          }

          /*
           * SOS / esporádica / horário fora da rotina:
           *
           * cada confirmação representa um evento independente.
           */
          savedDoseId=await doseLogsRepository.registrarTomadaAvulsa({
            ...(careDraftCommit?{careDraftCommit}:{}),
            unit:explicitUnit,adjustStock:true,automaticStock:true,
            tomadoEm:adHocActualAt,
            personId:
              activePersonId,

            medicamentoId:
              selectedMed.id,

            data:
              writeDay,

            horario:
              writeHour,

            quantidade:
              doseQtd,

            doseKind:
              selectedMed.tipo_uso === "sos" || selectedMed.tipo_uso === "esporadico"
                ? "sos"
                : "extra",

            motivo:
              doseReason,
          });
        }

        // The repository already requests sync after its durable transaction.
        // Do not issue a redundant sync event before the local readback.
        if (draftSessionSTB.current!==savingSessionSTB) return;
        const savedEvidence=savedDoseId?await doseLogsRepository.getById(savedDoseId,activePersonId):undefined;
        if (draftSessionSTB.current!==savingSessionSTB) return;
        const savedUnit=readDoseUnit(savedEvidence??{});
        const expectedTakenAt=options?.tomadoEm??adHocActualAt;
        if(!savedEvidence||savedEvidence.user_id!==user.id||savedEvidence.person_id!==activePersonId||savedEvidence.medicamento_id!==selectedMed.id||savedEvidence.data!==writeDay||savedEvidence.horario.slice(0,5)!==writeHour||(requestedStatus==='taken'&&(!savedEvidence.tomado_em||Boolean(savedEvidence.ignorado_em)||savedEvidence.quantidade!==doseQtd||savedUnit.state==='invalid'||savedUnit.fields.unidade_dose!==(explicitUnit?.unidade_dose??null)||savedUnit.fields.unidade_dose_rotulo!==(explicitUnit?.unidade_dose_rotulo??null)||savedUnit.fields.fonte_unidade!==(explicitUnit?.fonte_unidade??null)||Boolean(expectedTakenAt&&Date.parse(savedEvidence.tomado_em)!==Date.parse(expectedTakenAt))))||(requestedStatus==='ignored'&&(!savedEvidence.ignorado_em||Boolean(savedEvidence.tomado_em)))){showToast('O registro local requer conferência. Consulte o histórico antes de tentar novamente.','info');return;}
        if(requestedStatus==='taken'&&explicitUnit&&user?.id)try{rememberConfirmedAdministrationUnit(selectedMed,{user_id:user.id,person_id:activePersonId},explicitUnit,window.localStorage);}catch{/* optional memory */}
        if(requestedStatus==='taken'){
          const feedback=administrationFeedback(savedEvidence.estoque_movimento,savedEvidence.synced===true);
          trigger(feedback.tone==="success"?"success":"vibrate");
          showToast(feedback.message, feedback.tone, feedback.reviewStock ? 9000 : undefined, feedback.reviewStock ? {
            label: "Conciliar estoque",
            onClick: () => router.push(medicationStockReviewHref(selectedMed.id!, writeDay)),
          } : undefined,undefined,undefined,feedback.detailLines);
        }else{
          trigger("success");
          showToast(`Não tomada de ${selectedMed.nome} registrada. ${savedEvidence.synced?'Sincronização confirmada.':'Aguardando sincronização.'}`,"success");
        }

        // From here the local fact has already been verified. A consumer/UI
        // callback must not reclassify a committed record as a failed write.
        try {
          if(careDraftCommit){await settleCareCommit?.(savedEvidence);careSettled=true;}
          onPersisted?.(savedEvidence);
          onSuccess?.();
          onClose();
        } catch {
          showToast("Registro salvo neste aparelho. Não foi possível concluir o retorno à tela anterior. Confira o histórico.", "warning");
        }
      } catch (
        error:
          unknown
      ) {
        console.error(
          "[QuickDoseModal] Falha ao registrar dose:",
          error
        );

        if (draftSessionSTB.current!==savingSessionSTB) return;
        trigger(
          "error"
        );

        showToast(
          operationFeedback(error,"Não foi possível confirmar a dose",true),
          "error"
        );
      } finally {
        if(careDraftCommit&&!careSettled)await settleCareCommit?.();
        saveLock.current=false;
        setIsSaving(
          false
        );
      }
    };

  // ==========================================================
  // CLOSED
  // ==========================================================

  if (
    !isOpen
  ) {
    return null;
  }

  // ==========================================================
  // VISUAL
  // ==========================================================

  const stockQuantity =
    selectedMed
      ?.estoque_quantidade;

  const stockUnit =
    selectedMed
      ?.estoque_unidade_medida ||
    "unidade(s)";

  let previewUnit: DoseUnitFields | null = null;
  if (unitReviewed) { try { previewUnit=unitDraftSnapshot(unitDraft); } catch { /* incomplete voluntary unit */ } }
  const stockPreview=newAdministration&&useCurrentInstant&&previewUnit?previewNewAdministrationStock(review,doseQtd,previewUnit,new Date().toISOString()):null;
  const unitLabel=doseUnit==="custom"?customUnitLabel:doseUnit?DOSE_UNITS[doseUnit][doseQtd===1?0:1]:"Unidade a conferir";
  return (
    <BottomSheet isOpen={isOpen} compact hideFooterWhileTyping title={doseMode==="scheduled"?"Registrar dose":isAdditionalRegistration?"Dose extra":"Dose avulsa"} onClose={handleClose}
      dismissible={!isSaving&&!setupBusy} footer={
          <button
            type="button"
            onClick={
              () =>
                handleSalvar()
            }
            disabled={
              isSaving || setupBusy || quantitySafetyOpen || lateDoseDecisionOpen ||
              !activePersonId ||
              !selectedMed ||
              !isValidTime(
                doseHora
              ) ||
              !Number.isFinite(
                doseQtd
              ) ||
              doseQtd <=
                0
            }
            className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 py-2 font-bold text-void shadow-lg shadow-emerald-500/20 transition-all hover:bg-emerald-600 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300"
          >
            {isSaving ? (
              <>
                <Loader2
                  size={
                    18
                  }
                  className="motion-safe:animate-spin"
                />

                {willScheduleAdHoc ? "Agendando..." : "Registrando..."}
              </>
            ) : willScheduleAdHoc ? (
              <>
                <Clock size={18} />
                Agendar dose
              </>
            ) : scheduledAlreadyTaken ? (
              <>
                <CheckCircle2
                  size={
                    18
                  }
                />

                Atualizar registro
              </>
            ) : (
              <>
                <Zap
                  size={
                    18
                  }
                  fill="currentColor"
                />

                {doseMode==='scheduled'?'Revisar tomada programada':isAdditionalRegistration?'Registrar dose extra':useCurrentInstant?'Registrar dose avulsa':'Registrar tomada retroativa'}
              </>
            )}
          </button>
      }>
        <AnimatePresence>
          {quantitySafetyOpen &&
            selectedMed && (
              <motion.div
                initial={{
                  opacity:
                    0,
                }}
                animate={{
                  opacity:
                    1,
                }}
                exit={{
                  opacity:
                    0,
                }}
                className="absolute inset-0 z-40 flex items-end bg-void/90 p-3 backdrop-blur-md sm:items-center"
                onPointerDown={
                  (
                    event
                  ) => {
                    if (
                      event.target ===
                        event.currentTarget &&
                      !isSaving
                    ) {
                      setQuantitySafetyOpen(
                        false
                      );
                    }
                  }
                }
              >
                <motion.div
                  initial={{
                    opacity:
                      0,

                    y:
                      24,

                    scale:
                      0.98,
                  }}
                  animate={{
                    opacity:
                      1,

                    y:
                      0,

                    scale:
                      1,
                  }}
                  exit={{
                    opacity:
                      0,

                    y:
                      24,

                    scale:
                      0.98,
                  }}
                  onPointerDown={
                    (
                      event
                    ) =>
                      event.stopPropagation()
                  }
                  className={`w-full rounded-[28px] border p-5 shadow-2xl ${
                    quantitySafetyAssessment.level ===
                    "high"
                      ? "border-coral/40 bg-surface"
                      : "border-amber-400/30 bg-surface"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                        quantitySafetyAssessment.level ===
                        "high"
                          ? "bg-coral/15 text-coral"
                          : "bg-amber-400/10 text-amber-400"
                      }`}
                    >
                      <AlertTriangle
                        size={
                          20
                        }
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-[11px] font-bold uppercase tracking-[0.16em] ${
                          quantitySafetyAssessment.level ===
                          "high"
                            ? "text-coral"
                            : "text-amber-400"
                        }`}
                      >
                        {quantitySafetyAssessment.level ===
                        "high"
                          ? "Confirmação reforçada"
                          : "Revise a quantidade"}
                      </p>

                      <h4 className="mt-1 text-base font-bold text-ink-primary">
                        {quantitySafetyAssessment.level ===
                        "high"
                          ? "Essa quantidade está muito fora do seu padrão"
                          : "Essa quantidade parece incomum"}
                      </h4>

                      {/* M94: valores explícitos, sem chamar a referência de dose correta. */}
                      <div className="mt-3 grid grid-cols-2 gap-2" aria-label="Comparação com a referência registrada">
                        <div className="min-w-0 rounded-xl border border-coral/25 bg-coral/[0.07] p-2.5">
                          <p className="text-[11px] font-semibold text-ink-muted">Você informou</p>
                          <p className="mt-1 text-xl font-bold tabular-nums text-coral">{formatQuantity(doseQtd)}</p>
                          <p className="text-[11px] text-ink-muted">{quantitySafetyAssessment.unitLabel}</p>
                        </div>
                        <div className="min-w-0 rounded-xl border border-surface-border/60 bg-void/30 p-2.5">
                          <p className="text-[11px] font-semibold text-ink-muted">Referência registrada</p>
                          <p className="mt-1 text-xl font-bold tabular-nums text-ink-primary">{quantitySafetyAssessment.baseline !== null ? formatQuantity(quantitySafetyAssessment.baseline) : "—"}</p>
                          <p className="text-[11px] text-ink-muted">{quantitySafetyAssessment.unitLabel}</p>
                        </div>
                      </div>
                      <div className="mt-2 space-y-1 text-xs text-ink-muted">
                        <p>Cadastro: {quantitySafetyAssessment.configuredReference != null ? formatQuantity(quantitySafetyAssessment.configuredReference) : "sem valor comparável"}</p>
                        <p>Histórico: {quantitySafetyAssessment.historicalReference != null ? `${formatQuantity(quantitySafetyAssessment.historicalReference)} · mediana de ${quantitySafetyAssessment.historicalSample} registros` : "amostra comparável insuficiente"}</p>
                      </div>
                      {quantitySafetyAssessment.ratio !== null && (
                        <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">A quantidade informada é aproximadamente <strong className={quantitySafetyAssessment.level === "high" ? "text-coral" : "text-amber-400"}>{quantitySafetyAssessment.ratio}×</strong> a referência interna. Esta comparação não determina uma dose clinicamente segura.</p>
                      )}
                    </div>
                  </div>

                  {quantitySafetyAssessment.suggestedQuantity !== null && (
                    <p className="mt-3 rounded-xl border border-ice/20 bg-ice/[0.045] px-3 py-2.5 text-[11px] leading-relaxed text-ink-secondary">
                      <strong className="block text-ice">Possível erro de digitação</strong>
                      Confira o valor digitado. A referência serve apenas para comparação. Ela não é uma recomendação de dose.
                    </p>
                  )}

                  {quantitySafetyAssessment.level ===
                    "high" && (
                    <div className="mt-4 rounded-2xl border border-coral/30 bg-coral/10 p-3.5">
                      <p className="text-xs font-bold text-coral">
                        Se essa quantidade já foi tomada
                      </p>

                      <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                        O Vault não determina se uma quantidade é clinicamente segura. Se houver suspeita de intoxicação, sintomas importantes ou preocupação com o que foi ingerido, procure orientação imediatamente.
                      </p>

                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <a
                          href="tel:192"
                          className="flex items-center justify-center rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-xs font-bold text-coral"
                        >
                          SAMU · 192
                        </a>

                        <a
                          href="tel:08007226001"
                          className="flex items-center justify-center rounded-xl border border-surface-border bg-surface-raised px-3 py-2.5 text-center text-xs font-bold text-ink-primary"
                        >
                          Disque-Intoxicação
                        </a>
                      </div>

                      <p className="mt-2 text-center font-mono text-[11px] text-ink-faint">
                        0800 722 6001
                      </p>
                    </div>
                  )}

                  <div className="mt-4 space-y-2">
                    <button type="button" disabled={isSaving}
                      onClick={() => {
                        trigger("vibrate");
                        setQuantitySafetyOpen(false);
                      }}
                      className="flex min-h-12 w-full items-center justify-center rounded-2xl border border-ice/30 bg-ice/10 px-4 py-3 text-xs font-bold text-ice active:scale-[0.99] motion-reduce:transform-none"
                    >
                      Corrigir quantidade
                    </button>

                    <button
                      type="button"
                      disabled={
                        isSaving
                      }
                      onClick={
                        () => {
                          setAcceptedUnusualQuantity(quantityContext);

                          setQuantitySafetyOpen(
                            false
                          );

                          void handleSalvar({
                            skipQuantityGuard:
                              true,
                          });
                        }
                      }
                      className={`w-full rounded-2xl border px-4 py-3 text-xs font-bold active:scale-[0.99] ${
                        quantitySafetyAssessment.level ===
                        "high"
                          ? "border-coral/40 bg-coral/15 text-coral"
                          : "border-amber-400/30 bg-amber-400/10 text-amber-300"
                      }`}
                    >
                      Confirmar{" "}
                      {
                        formatQuantity(
                          doseQtd
                        )
                      }{" "}
                      {
                        quantitySafetyAssessment.unitLabel
                      }
                    </button>
                  </div>

                  <p className="mt-3 text-center text-[11px] leading-relaxed text-ink-faint">
                    Este alerta compara apenas seu cadastro e seu histórico. Não representa limite clínico ou toxicológico.
                  </p>
                </motion.div>
              </motion.div>
            )}
        </AnimatePresence>

        <AnimatePresence>
          {lateDoseDecisionOpen &&
            selectedMed &&
            doseMode ===
              "scheduled" && (
              <motion.div
                initial={{
                  opacity:
                    0,
                }}
                animate={{
                  opacity:
                    1,
                }}
                exit={{
                  opacity:
                    0,
                }}
                className="absolute inset-0 z-30 flex items-end bg-void/80 p-3 backdrop-blur-sm sm:items-center"
                onClick={
                  () =>
                    setLateDoseDecisionOpen(
                      false
                    )
                }
              >
                <motion.div
                  initial={{
                    opacity:
                      0,

                    y:
                      20,

                    scale:
                      0.98,
                  }}
                  animate={{
                    opacity:
                      1,

                    y:
                      0,

                    scale:
                      1,
                  }}
                  exit={{
                    opacity:
                      0,

                    y:
                      20,

                    scale:
                      0.98,
                  }}
                  onClick={
                    (
                      event
                    ) =>
                      event.stopPropagation()
                  }
                  className="max-h-full w-full overflow-y-auto overscroll-contain rounded-[26px] border border-surface-border bg-surface-raised p-5 shadow-2xl"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-400">
                      <Clock
                        size={
                          20
                        }
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-400">
                        Horário real da tomada
                      </p>

                      <h4 className="mt-1 text-base font-bold text-ink-primary">
                        Quando você tomou?
                      </h4>

                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        {
                          selectedMed.nome
                        }{" "}
                        estava programado para{" "}
                        <strong className="text-ink-primary">
                          {
                            doseHora
                          }
                        </strong>
                        . O Vault usa sua resposta para diferenciar atraso na tomada de atraso apenas no registro.
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 space-y-2">
                    {scheduledInFuture&&<p className="rounded-xl border border-ice/20 bg-ice/5 p-3 text-xs text-ice">Horário programado ainda não chegou. Registre somente uma administração que já aconteceu; o horário original será mantido.</p>}
                    {!scheduledInFuture&&<button
                      type="button"
                      disabled={
                        isSaving
                      }
                      onClick={
                        () => {try{void handleSalvar({tomadoEm:buildLocalTakenAtIso(doseDate,doseHora),status:'taken',skipLatePrompt:true});}catch(error){showToast(operationFeedback(error,'Confira o horário'),'error');}}
                      }
                      className="flex w-full items-center gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-3.5 text-left transition-all active:scale-[0.99]"
                    >
                      <CheckCircle2
                        size={
                          18
                        }
                        className="shrink-0 text-emerald-400"
                      />

                      <span>
                        <span className="block text-sm font-semibold text-ink-primary">
                          Tomei às{" "}
                          {
                            doseHora
                          }
                        </span>

                        <span className="mt-0.5 block text-[11px] text-ink-muted">
                          Só esqueci de registrar no Vault.
                        </span>
                      </span>
                    </button>}

                    <button
                      type="button"
                      disabled={
                        isSaving
                      }
                      onClick={
                        () =>
                          handleSalvar({
                            tomadoEm:
                              new Date()
                                .toISOString(),

                            status:
                              "taken",

                            skipLatePrompt:
                              true,
                          })
                      }
                      className="flex w-full items-center gap-3 rounded-2xl border border-ice/25 bg-ice/10 p-3.5 text-left transition-all active:scale-[0.99]"
                    >
                      <Timer
                        size={
                          18
                        }
                        className="shrink-0 text-ice"
                      />

                      <span>
                        <span className="block text-sm font-semibold text-ink-primary">
                          Tomei agora ·{" "}
                          {
                            getCurrentTime()
                          }
                        </span>

                        <span className="mt-0.5 block text-[11px] text-ink-muted">
                          Salvar o instante atual, sem mudar a programação original.
                        </span>
                      </span>
                    </button>

                    <section className="space-y-2 rounded-2xl border border-surface-border bg-surface/70 p-3">
                      <p className="text-sm font-semibold text-ink-primary">Tomei em outra data e horário</p><p className="text-xs text-ink-muted">Informe o instante real. O dia e horário programados serão preservados.</p>
                      <HealthDateTimePicker draftKey={actualContext} value={actualValue} onChange={value=>setActualDraft({context:actualContext,value})} max={`${today}T23:59`} disabled={isSaving}/>
                      <button type="button" disabled={isSaving||!actualValue} onClick={()=>{try{const [day,hour]=actualValue.split('T');const at=civilDoseInstant(day,hour,new Date().toISOString());void handleSalvar({tomadoEm:at,status:'taken',skipLatePrompt:true});}catch(error){showToast(operationFeedback(error,'Confira a data e hora reais'),'error');}}} className="min-h-11 w-full rounded-xl border border-ice/30 bg-ice/5 text-sm font-semibold text-ice disabled:opacity-50">Registrar neste instante</button>
                    </section>
                    {!scheduledInFuture&&<button
                      type="button"
                      disabled={
                        isSaving
                      }
                      onClick={
                        () =>
                          handleSalvar({
                            status:
                              "ignored",

                            skipLatePrompt:
                              true,
                          })
                      }
                      className="flex w-full items-center gap-3 rounded-2xl border border-coral/25 bg-coral/10 p-3.5 text-left transition-all active:scale-[0.99]"
                    >
                      <X
                        size={
                          18
                        }
                        className="shrink-0 text-coral"
                      />

                      <span>
                        <span className="block text-sm font-semibold text-ink-primary">
                          Não tomei
                        </span>

                        <span className="mt-0.5 block text-[11px] text-ink-muted">
                          Marcar esta dose programada como não tomada.
                        </span>
                      </span>
                    </button>}
                  </div>

                  <button
                    type="button"
                    disabled={
                      isSaving
                    }
                    onClick={
                      () =>
                        setLateDoseDecisionOpen(
                          false
                        )
                    }
                    className="mt-3 w-full rounded-xl py-2.5 text-xs font-semibold text-ink-muted"
                  >
                    Voltar
                  </button>
                </motion.div>
              </motion.div>
            )}
        </AnimatePresence>

        <div className="space-y-2.5">
          {/* ==================================================
              SEM PESSOA ATIVA
              ================================================== */}

          {!activePersonId && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4">
              <AlertTriangle
                size={
                  18
                }
                className="mt-0.5 shrink-0 text-amber-400"
              />

              <div>
                <p className="text-sm font-semibold text-amber-300">
                  Pessoa ativa necessária
                </p>

                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Selecione uma pessoa ativa antes de registrar uma dose.
                </p>
              </div>
            </div>
          )}

          {/* ==================================================
              SELEÇÃO DO MEDICAMENTO
              ================================================== */}

          {!preselectedMedicamentoId && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Medicamento
                </label>

                <span className="text-[11px] text-ink-faint">
                  {
                    filteredMedicamentos.length
                  }{" "}
                  disponível
                  {filteredMedicamentos.length ===
                  1
                    ? ""
                    : "is"}
                </span>
              </div>

              <div className="relative">


                <VaultSearchField placeholder="Buscar medicamento ou dosagem..." value={
                    searchQuery
                  } disabled={
                    isSaving
                  } onChange={
                    (
                      event
                    ) =>
                      setSearchQuery(
                        event.target.value
                      )
                  } />
              </div>

              {filteredMedicamentos.length >
              0 ? (
                <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-2 scrollbar-hide">
                  {filteredMedicamentos.map(
                    (
                      medicamento
                    ) => {
                      if (
                        !medicamento.id
                      ) {
                        return null;
                      }

                      const isSelected =
                        doseMedId ===
                        medicamento.id;

                      return (
                        <button
                          type="button"
                          key={
                            medicamento.id
                          }
                          disabled={
                            isSaving
                          }
                          onClick={
                            () =>
                              handleSelectMedication(
                                medicamento
                              )
                          }
                          className={`flex w-[92px] flex-shrink-0 flex-col items-center gap-2 rounded-[20px] border p-3 transition-all active:scale-95 disabled:opacity-50 ${
                            isSelected
                              ? "border-emerald-400 bg-emerald-400/10 shadow-md shadow-emerald-400/5"
                              : "border-surface-border/50 bg-surface-raised"
                          }`}
                        >
                          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-surface-border/60 bg-void/55">
                            <MedicationFormatIcon
                              formato={medicamento.formato}
                              cores={medicamento.cores}
                              size={25}
                            />
                          </div>

                          <span className="w-full truncate text-center text-[11px] font-semibold text-ink-primary">
                            {
                              medicamento.nome
                            }
                          </span>

                          {medicamento.dosagem && (
                            <span className="-mt-1 w-full truncate text-center text-[11px] text-ink-muted">
                              {
                                medicamento.dosagem
                              }
                            </span>
                          )}
                        </button>
                      );
                    }
                  )}
                </div>
              ) : (
                <div className="rounded-2xl border border-surface-border/50 bg-surface-raised p-4 text-center">
                  <Pill
                    size={
                      20
                    }
                    className="mx-auto mb-2 text-ink-faint"
                  />

                  <p className="text-xs text-ink-muted">
                    Nenhum medicamento ativo encontrado para a pessoa selecionada.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ==================================================
              MEDICAMENTO ATUAL
              ================================================== */}

          {selectedMed && <section className="rounded-2xl border border-surface-border/50 bg-surface-raised p-2.5" aria-label="Medicamento e saldo">
            <div className="flex items-start gap-2.5"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-void/55"><MedicationFormatIcon formato={selectedMed.formato} cores={selectedMed.cores} size={24}/></span><div className="min-w-0 flex-1"><p className="break-words text-sm font-bold text-ink-primary">{selectedMed.nome}</p><p className="mt-1 text-xs text-ink-muted">{selectedMed.dosagem||'Dosagem não informada'}{selectedMed.forma_farmaceutica||selectedMed.formato?` · ${selectedMed.forma_farmaceutica||selectedMed.formato}`:''}</p></div></div>
            <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-emerald-300"><PackageCheck size={14} aria-hidden="true"/>Estoque registrado · <strong className={typeof stockQuantity==='number'&&stockQuantity<=0?'text-coral':'text-ink-primary'}>{typeof stockQuantity==='number'?`${formatQuantity(stockQuantity)} ${stockUnit}`:'Não informado'}</strong></p>
            <details className="mt-2 rounded-xl border border-surface-border/65 bg-void/35 p-2.5"><summary className="cursor-pointer text-xs font-semibold text-ink-muted">Histórico recente</summary><div className="mt-2" role="status">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-secondary"><Clock size={14} aria-hidden="true"/>Última tomada documentada</p>
              {!historyReady?<p className="mt-1 text-xs text-ink-muted">Consultando histórico local…</p>:lastDocumentedDose?<div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1"><span className="text-sm font-semibold text-ink-primary">{describeHistoricalDose(lastDocumentedDose)}</span><time className="text-xs text-ink-muted" dateTime={lastDocumentedDose.tomado_em??undefined}>{new Date(lastDocumentedDose.tomado_em!).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})}</time></div>:<p className="mt-1 text-xs text-ink-muted">Nenhuma tomada documentada encontrada.</p>}
            </div>
            <button type="button" disabled={isSaving} onClick={() => {
              const origin = new URL(window.location.href);
              origin.searchParams.delete("quick_dose_resume");
              const returnOrigin = new URL(origin.href);
              returnOrigin.searchParams.delete("return_to");
              const returnTo = returnOrigin.pathname + returnOrigin.search + returnOrigin.hash;
              if (user?.id && activePersonId) {
                const token = crypto.randomUUID();
                pausedHistoryDraft = {
                  token, accountId: user.id, personId: activePersonId,
                  medicationId: selectedMed.id!, expiresAt: Date.now() + 5 * 60_000, origin: returnTo,
                  day: doseDate, hour: doseHora, now: useCurrentInstant, quantity: doseQtd,
                  extra: registerAsExtra, reason: doseReason, unitChoice: currentUnitChoice,
                };
                window.setTimeout(() => {
                  if (pausedHistoryDraft?.token === token) pausedHistoryDraft = null;
                }, 5 * 60_000);
                origin.searchParams.set("quick_dose_resume", token);
              }
              const query = new URLSearchParams({
                id: selectedMed.id!,
                day: doseDate,
                return_to: origin.pathname + origin.search + origin.hash,
              });
              if(sessionSnapshot.current)onSessionDraft?.(sessionSnapshot.current);
              if(onHistoryNavigation)onHistoryNavigation();else onClose();
              router.push(`/saude/medicamentos/historico?${query}`);
            }} className="mt-1 min-h-11 text-left text-xs font-semibold text-ice">Abrir histórico de doses</button></details>
          </section>}

          {preselectedMedicamentoId &&
            !selectedMed && (
              <div className="flex items-start gap-3 rounded-2xl border border-coral/30 bg-coral/10 p-4">
                <AlertTriangle
                  size={
                    18
                  }
                  className="mt-0.5 shrink-0 text-coral"
                />

                <div>
                  <p className="text-sm font-semibold text-coral">
                    Medicamento indisponível
                  </p>

                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    O medicamento não existe, está suspenso ou não pertence à pessoa ativa.
                  </p>
                </div>
              </div>
            )}

          {/* ==================================================
              TIPO DE REGISTRO
              ================================================== */}

          {isAdditionalRegistration&&<div role="note" className="rounded-xl border border-ice/20 bg-ice/[.04] px-3 py-2.5 text-xs leading-relaxed text-ink-secondary">Este registro acrescenta uma tomada ao histórico. Não substitui um horário da rotina e não indica que outra dose seja segura.</div>}
          {selectedMed && <p className="text-xs font-semibold text-ice">
            {doseMode==='scheduled' ? (scheduledAlreadyTaken?'Dose programada já registrada':'Dose programada') : isAdditionalRegistration?'Dose extra · evento adicional':'Tomada avulsa'}
          </p>}

          {/* ==================================================
              HORÁRIOS PROGRAMADOS
              ================================================== */}

          {(selectedMed?.tipo_uso === "continuo" || selectedMed?.tipo_uso === "temporario") &&
            horariosProgramados.length >
              0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    {selectedMed?.tipo_uso === "temporario" ? "Horários do período" : "Rotina de hoje"}
                  </label>

                  <span className="text-[11px] text-ink-faint">
                    Toque para selecionar
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {horariosProgramados.map(
                    (
                      horario
                    ) => {
                      const existing =
                        doseLogs.find(
                          (
                            log
                          ) =>
                            log.medicamento_id ===
                              selectedMed.id &&
                            log.data ===
                              doseDate &&
                            log.horario ===
                              horario
                        );

                      const taken =
                        Boolean(
                          existing?.tomado_em
                        );

                      const selected =
                        doseHora ===
                        horario;

                      return (
                        <button
                          type="button"
                          key={
                            horario
                          }
                          disabled={
                            isSaving
                          }
                          onClick={
                            () =>
                              handleSelectSchedule(
                                horario
                              )
                          }
                          className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 font-mono text-xs font-bold transition-all active:scale-95 disabled:opacity-50 ${
                            selected
                              ? taken
                                ? "border-emerald-400 bg-emerald-400/15 text-emerald-400"
                                : "border-ice bg-ice/15 text-ice"
                              : taken
                                ? "border-emerald-400/20 bg-emerald-400/5 text-emerald-400"
                                : "border-surface-border/60 bg-surface-raised text-ink-muted"
                          }`}
                        >
                          {taken && (
                            <Check
                              size={
                                11
                              }
                            />
                          )}

                          {
                            horario
                          }
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            )}

          {/* ==================================================
              QUANTIDADE / HORÁRIO
              ================================================== */}

          <section className="space-y-2 rounded-2xl border border-surface-border bg-surface-raised/40 p-2.5" aria-label="Quantidade e unidade da dose">
            <div className="space-y-1.5">
              <p className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                {willScheduleAdHoc?"Quantidade planejada":"Quantidade efetivamente administrada"}
              </p>

              <div className="flex min-h-12 items-center justify-between gap-2 px-1">
                <button
                  type="button"
                  disabled={
                    isSaving || setupBusy || doseQtd <= quantityStep
                  }
                  onClick={
                    handleDecreaseQuantity
                  }
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-surface-border/60 bg-surface text-ink-primary transition-all active:scale-90 disabled:opacity-50"
                  aria-label="Diminuir quantidade"
                >
                  <Minus
                    size={
                      15
                    }
                  />
                </button>

                <div className="min-w-0 flex-1 text-center"><input
                  type="text"
                  inputMode="decimal"
                  aria-label={willScheduleAdHoc ? "Quantidade planejada" : "Quantidade administrada"}
                  value={quantityInput ?? (doseQtd > 0 ? formatQuantity(doseQtd) : "")}
                  placeholder="0"
                  disabled={isSaving}
                  className="min-h-12 w-full min-w-0 rounded-lg bg-transparent px-1 text-center text-4xl font-bold tabular-nums text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
                  onChange={event => {
                    const value = event.target.value;
                    if (!/^\d*(?:[.,]\d*)?$/.test(value)) return;
                    markQuantityEditedSTB();
                    setQuantityInput(value);
                    const quantity = Number(value.replace(",", "."));
                    setDoseQtd(Number.isFinite(quantity) ? quantity : 0);
                  }}
                  onBlur={() => setQuantityInput(null)}
                /><p className="break-words text-xs text-ink-muted">{unitLabel}</p></div>

                <button
                  type="button"
                  disabled={
                    isSaving
                  }
                  onClick={
                    handleIncreaseQuantity
                  }
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-surface-border/60 bg-surface text-ink-primary transition-all active:scale-90 disabled:opacity-50"
                  aria-label="Aumentar quantidade"
                >
                  <Plus
                    size={
                      15
                    }
                  />
                </button>
              </div>

            </div>

          <div className="mt-3 border-t border-surface-border pt-3"><div className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-primary"><CalendarClock size={17} className="text-ice"/>Data e horário</div>
            <div className="space-y-1.5">
              <div role="group" aria-label="Quando ocorreu" className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={useCurrentInstant} disabled={isSaving} onClick={() => {
                  setDoseDate(getLocalTodayISO());
                  setDoseHora(getCurrentTime());
                  setAcceptedUnusualQuantity(null);
                  setUseCurrentInstant(true);
                }} className={`min-h-11 flex-1 rounded-xl border px-2 text-sm ${useCurrentInstant ? "border-ice/50 text-ice" : "border-surface-border text-ink-muted"}`}>Agora</button>
                <button type="button" aria-pressed={!useCurrentInstant} disabled={isSaving} onClick={() => {
                  setAcceptedUnusualQuantity(null);
                  setUseCurrentInstant(false);
                }} className={`min-h-11 flex-1 rounded-xl border px-2 text-sm ${!useCurrentInstant ? "border-ice/50 text-ice" : "border-surface-border text-ink-muted"}`}>Outra data ou hora</button>
              </div>
              {!useCurrentInstant && <div className="grid gap-2 min-[360px]:grid-cols-2">
                <div className="min-w-0">
                  <p className="mb-1 text-xs font-semibold text-ink-primary">Data</p>
                  <CustomDatePicker value={doseDate} maxDate={maxScheduleDate} disabled={isSaving} onChange={next => {
                    if (isValidQuickDoseDateSTB(next) && next <= maxScheduleDate) {
                      setUseCurrentInstant(false);
                      setAcceptedUnusualQuantity(null);
                      setDoseDate(next);
                    }
                  }} />
                </div>
                <div className="min-w-0">
                  <p className="mb-1 text-xs font-semibold text-ink-primary">Horário</p>
                  <HealthTimePicker ariaLabel="Horário da dose" clearable={false} value={doseHora} disabled={isSaving} onChange={value => {
                    setUseCurrentInstant(false);
                    setAcceptedUnusualQuantity(null);
                    setDoseHora(value);
                  }} />
                </div>
              </div>}
            </div>
          </div>

          </section>

          {recognizedUnit&&unitReviewed&&(
            <RecognizedUnitCard
              unit={recognizedUnit.unit}
              source={recognizedUnit.source}
              disabled={isSaving}
              onChangeRequest={()=>{
                if(unitDetailsRef.current){
                  unitDetailsRef.current.open=true;
                  unitDetailsRef.current.scrollIntoView({behavior:"smooth",block:"nearest"});
                }
              }}
            />
          )}

          {selectedMed&&!willScheduleAdHoc&&<details ref={unitDetailsRef} aria-label="Unidade e movimentação" open={!unitReviewed&&historicalUnit.state!=='known'||undefined} className="space-y-2 rounded-2xl border border-surface-border bg-surface-raised/40 p-3"><summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-ink-primary"><SlidersHorizontal size={17} className="shrink-0 text-ink-muted"/><span className="flex-1">Informações complementares<span className="block text-xs font-normal text-ink-muted">Unidade, motivo e estoque</span></span><ChevronDown size={16} className="text-ink-muted"/></summary>
            {historicalUnit.state==='known'?<div className="space-y-1"><p className="text-xs font-semibold text-emerald-300">Unidade histórica confirmada</p><p className="break-words text-sm text-ink-primary">{describeHistoricalDose({...historicalUnit.fields,quantidade:doseQtd})}</p></div>:<DoseHistoricalUnitField compact showHint={!unitReviewed} reviewed={unitReviewed} value={unitDraft} disabled={isSaving} onChange={draft=>{if(newAdministration&&unitDraft.code!==null&&(draft.code!==unitDraft.code||draft.customLabel!==unitDraft.customLabel)){markQuantityEditedSTB();setDoseQtd(0);setQuantityInput(null);}setUnitChoice({key:unitContext,draft,touched:true});}}/>}
            <AdministrationStockSetup key={unitContext} review={review} draft={historicalUnit.state==='known'?{code:historicalUnit.fields.unidade_dose,customLabel:historicalUnit.fields.unidade_dose_rotulo??''}:unitDraft} reviewed={historicalUnit.state==='known'||unitReviewed} disabled={isSaving} onBusy={setSetupBusy}/>
            {newAdministration&&selectedMed.tipo_uso!=="temporario"&&(<label className="block">
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Motivo ou contexto (opcional)
              </span>
              <input
                ref={extraReasonInputRef}
                aria-invalid={extraReasonErrorM1}
                aria-describedby={extraReasonErrorM1?"m1-extra-reason-error":undefined}
                value={doseReason}
                onChange={(event) => {setDoseReason(event.target.value);setExtraReasonErrorM1(false);}}
                maxLength={160}
                placeholder={selectedMed.tipo_uso === "continuo" ? "Ex.: orientação excepcional" : "Ex.: sintoma observado"}
                className={`mt-2 h-[52px] w-full rounded-2xl border bg-surface-raised px-4 text-sm text-ink-primary outline-none focus:border-ice/50 ${extraReasonErrorM1?"border-rose-400 ring-2 ring-rose-400/25":"border-surface-border/50"}`}
              />
              {extraReasonErrorM1 && <span id="m1-extra-reason-error" role="alert" className="mt-2 block text-xs font-semibold text-rose-300">Informe o motivo e confirme a dose extra. A tomada não foi salva.</span>}
              </label>)}
          </details>}

          {newAdministration&&selectedMed&&!stockPreview&&<p role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-xs text-ink-muted">{!cycleIdentity(selectedMed.estoque_ciclo_id)?"Sem previsão de baixa: contagem ainda não comprovada neste aparelho.":"Saldo após registro ainda não calculável com segurança. A confirmação verifica unidade, cronologia e saldo."} O fato pode ser registrado; a conferência fica em Informações complementares.</p>}
          {stockPreview&&<div role="status" className="flex items-center gap-3 rounded-2xl bg-emerald-400/10 p-3"><PackageCheck size={21} className="shrink-0 text-emerald-300"/><div><p className="text-xs text-ink-muted">Saldo previsto após registro</p><p className="font-bold text-emerald-300 tabular-nums">{formatQuantity(Number(stockPreview.quantity.toFixed(6)))} {DOSE_UNITS[stockPreview.unit][stockPreview.quantity===1?0:1]}</p></div></div>}

          {selectedMed && willScheduleAdHoc && (
            <div className="flex items-start gap-3 rounded-2xl border border-ice/25 bg-ice/[0.07] p-3.5">
              <Clock size={17} className="mt-0.5 shrink-0 text-ice" />
              <div>
                <p className="text-xs font-bold text-ice">Esta dose será agendada</p>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">Ela ficará pendente para {doseDate.split("-").reverse().join("/")} às {doseHora}. Nenhuma unidade será retirada do estoque até você confirmar a tomada.</p>
              </div>
            </div>
          )}

          {selectedMed?.tipo_uso === "continuo" &&
            existingScheduledLog?.tomado_em && (
              <div className="rounded-2xl border border-amber-400/25 bg-amber-400/10 p-3.5">
                <p className="text-xs font-bold text-amber-300">
                  Já existe uma tomada neste horário
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  Escolha se deseja corrigir a tomada existente ou registrar outro evento no histórico.
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRegisterAsExtra(false)}
                    className={`rounded-xl border px-3 py-2 text-[11px] font-semibold ${!registerAsExtra ? "border-ice bg-ice/15 text-ice" : "border-surface-border text-ink-muted"}`}
                  >
                    Corrigir existente
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegisterAsExtra(true)}
                    className={`rounded-xl border px-3 py-2 text-[11px] font-semibold ${registerAsExtra ? "border-amber-400 bg-amber-400/15 text-amber-300" : "border-surface-border text-ink-muted"}`}
                  >
                    Escolher dose extra
                  </button>
                </div>
              </div>
            )}

          {selectedMed?.tipo_uso === "temporario" && doseMode === "ad-hoc" && <div role="note" className="rounded-xl border border-amber-300/30 bg-amber-300/[.04] px-3 py-3 text-xs text-amber-200">
            Este horário está fora do período registrado. Não será tratado como SOS automaticamente.
            <button type="button" aria-pressed={registerAsExtra} onClick={() => setRegisterAsExtra(value => !value)}
              className="mt-2 flex min-h-11 w-full items-center justify-center rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 font-semibold">
              {registerAsExtra ? "Dose extra selecionada" : "Registrar explicitamente como dose extra"}
            </button>
            <p className="mt-1 text-[11px]">Informe um motivo abaixo antes de registrar. Se a dose pertence ao período, selecione o horário programado.</p>
          </div>}
          {selectedMed && doseMode === "ad-hoc" && (willScheduleAdHoc||selectedMed.tipo_uso==="temporario") && (
            <details open={selectedMed.tipo_uso==="temporario"||undefined}>
              <summary className="min-h-11 cursor-pointer py-3 text-xs font-semibold text-ink-muted">Motivo ou contexto</summary>
              <label className="block">
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                {selectedMed.tipo_uso === "temporario" ? "Justificativa obrigatória para dose extra" : "Motivo ou contexto (opcional)"}
              </span>
              <input
                ref={extraReasonInputRef}
                aria-invalid={extraReasonErrorM1}
                aria-describedby={extraReasonErrorM1?"m1-extra-reason-error":undefined}
                value={doseReason}
                onChange={(event) => {setDoseReason(event.target.value);setExtraReasonErrorM1(false);}}
                maxLength={160}
                placeholder={selectedMed.tipo_uso === "continuo" ? "Ex.: orientação excepcional" : "Ex.: sintoma observado"}
                className={`mt-2 h-[52px] w-full rounded-2xl border bg-surface-raised px-4 text-sm text-ink-primary outline-none focus:border-ice/50 ${extraReasonErrorM1?"border-rose-400 ring-2 ring-rose-400/25":"border-surface-border/50"}`}
              />
              {extraReasonErrorM1 && <span id="m1-extra-reason-error" role="alert" className="mt-2 block text-xs font-semibold text-rose-300">Informe o motivo e confirme a dose extra. A tomada não foi salva.</span>}
              </label>
            </details>
          )}

        </div>
    </BottomSheet>
  );
}

export function QuickDoseModal(props: QuickDoseModalProps) {
  const { user } = useAuth();
  const { activePersonId } = useActivePersonId();
  const [historyDraft, setHistoryDraft] = useState<QuickDoseHistoryDraft | null>(null);
  useEffect(() => {
    if (!user?.id || !activePersonId) return;
    const url = new URL(window.location.href);
    const token = url.searchParams.get("quick_dose_resume");
    if (!token) return;
    url.searchParams.delete("quick_dose_resume");
    const origin = url.pathname + url.search + url.hash;
    window.history.replaceState(window.history.state, "", origin);
    const draft = pausedHistoryDraft;
    if (draft?.token !== token) return;
    pausedHistoryDraft = null;
    if (draft.accountId === user.id && draft.personId === activePersonId &&
        draft.origin === origin && draft.expiresAt >= Date.now()) setHistoryDraft(draft);
  }, [user?.id, activePersonId]);

  const matchingDraft = historyDraft && historyDraft.accountId === user?.id &&
    historyDraft.personId === activePersonId ? historyDraft : null;
  const isOpen = props.isOpen || matchingDraft !== null;
  const mode = useMacro02ModeR5(isOpen);
  const onClose = () => { setHistoryDraft(null); props.onClose(); };
  if (!isOpen) return null;
  if (mode === "premium") return <PremiumQuickDoseModal key={JSON.stringify([user?.id,activePersonId])} {...props} isOpen={isOpen} onClose={onClose} historyDraft={matchingDraft}/>;
  if (mode === "legacy" && !matchingDraft) return <DormantQuickDoseModal {...props}/>;
  return <Macro02AuthorityHoldR5 checking={mode === "checking"} unavailable={mode === "unavailable"} onClose={onClose}/>;
}
