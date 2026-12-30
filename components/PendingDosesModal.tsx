// components/PendingDosesModal.tsx
"use client";
import { useToast } from "@/components/ToastProvider";
import {operationFeedback} from "@/lib/user-operation-feedback";
import {DormantPendingDosesModal} from "@/components/DormantPendingDosesModal";
import {useAndroidModalViewport} from "@/hooks/useAndroidModalViewport";
import {useModalGuard,getTopVaultModalElement} from "@/hooks/useModalGuard";
import {parseNonnegativeDecimal} from "@/lib/forms/decimal-draft";
import {useAuth} from "@/hooks/useAuth";
import {useActivePersonId} from "@/hooks/useActivePersonId";
import {useMacro02AuthorityStatusR5} from "@/hooks/useMacro02ModeR5";
import {getObservedMacro02UIMode} from "@/lib/sync/macro02-device-r5";
import { ConfirmationModal } from "@/components/ConfirmationModal";
import { assessDoseQuantitySafety } from "@/lib/health-intelligence/dose-quantity-safety";
import {Macro02AuthorityHoldR5} from "@/components/saude/Macro02AuthorityHoldR5";
import { nextPendingDose, pendingDoseKey } from "@/lib/pending-dose-review";
import { summarizePendingTimeGroups } from "@/lib/health-intelligence/pending-dose-brief";
import { DoseHistoricalUnitField } from "@/components/hoje/DoseHistoricalUnitField";
import { declareDoseUnit, describeHistoricalDose, historicalDoseUnitLabel, readDoseUnit } from "@/lib/dose-premium/historical-unit";
import { assertHomeReviewScope, rememberConfirmedAdministrationUnit, resolveRecognizedAdministrationUnit, homeReviewKey, homeDoseDefaultKey, homeReviewConfigurationKey, applySelectedHomeQuantities, homeStockReviewIssue, initialHomeDoseDraft, preferredHomeDoseDraft, prepareHomeDoseConfirmation, readHomeDoseDefault, canonicalHomeDoseDefault, retireAcknowledgedHomeDoseDefault, type HomeDoseDraft, type HomeDoseReview, type HomeDoseConfirmation } from "@/lib/dose-premium/home-review";
import { RecognizedUnitCard } from "@/components/hoje/RecognizedUnitCard";
import {medicamentosRepository} from "@/lib/repositories/medicamentos";
import { withReturnTarget } from "@/lib/navigation/return-context";
import { PendingReviewPathsR3,ReviewTimeFieldsR3,ReviewActualDateTimeR3 } from "@/components/hoje/PendingReviewPathsR3";
import { retainUnfinishedReviewR3,validateReviewSelectionR3,type ReviewSelectionR3 } from "@/lib/dose-premium/review-selection-r3";
import { buildReviewTemporalProposalsR3,resolveReviewTimeChoiceR3,reviewTimeChoiceReadyR3,type ReviewTemporalDraftR3,type ReviewTimeChoiceR3 } from "@/lib/dose-premium/review-temporal-r3";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  motion,
} from "framer-motion";

import {
  ArrowLeft,
  Pencil,
  PackageX,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Loader2,
  Timer,
  X,
} from "lucide-react";

import {
  useHapticFeedback,
} from "@/lib/haptics";

import {db} from "@/lib/db";
import {useLiveQuery} from "dexie-react-hooks";
import { getLocalTodayISO } from "@/lib/health-utils";
import { civilDoseInstant } from "@/lib/dose-premium/review-intent";
import { doseLogsRepository, MAX_COLLECTIVE_WAVE, runCollectiveStatusWaves, prepareCheckedCollectiveStatusWave, type SetDoseStatusInput, type CollectiveDosePreparation } from "@/lib/repositories/doseLogs";
import { medicationPending } from "@/lib/dose-premium/atomic-envelope";
import {readMedicationQueueRowsMany} from "@/lib/sync/medication-chain";
import {captureStockCount,explicitStockUnit,cycleIdentity,type StockCountSnapshot} from "@/lib/dose-premium/stock-cycle";
import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";
import { BatchProgressContent, type BatchProgressItem } from "@/components/ui/BatchProgressSheet";

export type PendingDose = {
  review:HomeDoseReview;
  stockUnavailable?: boolean;
  medicamentoId: string;

  nome: string;

  formato?: string;

  cores?: string[];

  /**
   * Dia original do slot.
   *
   * Uma dose de ontem continua sendo de ontem mesmo
   * quando é resolvida hoje.
   */
  data: string;

  horario: string;

  diaLabel:
    | "Hoje"
    | "Ontem"
    | "Anterior";
};

export type PendingDoseResolution = { requireRegisteredStock?: boolean; requireKnownEmptyStock?:boolean; confirmation?:HomeDoseConfirmation; confirmedAt?:string; collectivePreparation?:CollectiveDosePreparation } & (
  | {
      kind:
        "scheduled";
    }
  | {
      kind:
        "now";
    }
  | {
      kind:
        "custom";

      /**
       * datetime-local:
       * YYYY-MM-DDTHH:mm
       */
      takenAtLocal:
        string;
    }
  | {
      kind:
        "ignored";
      motivo?: string;
    });

interface PendingDosesModalProps {
  /** Optional direct entry from Hoje; the actual slot snapshot must be in doses. */
  initialDoseKey?:string;
  initialReviewKeys?:readonly string[];
  initialIntent?:'taken'|'ignored';
  authorityPending?:boolean;
  authorityUnavailable?:boolean;
  isolatedMedicationId?:string;
  returnTo?:string;
  isOpen:
    boolean;

  onClose:
    () => void;

  doses:
    PendingDose[];

  onResolveDose:
    (
      dose:
        PendingDose,
      resolution:
        PendingDoseResolution,
      feedback?: "collective"
    ) =>
      Promise<void>;

  isProcessingDose:
    string | null;

  onExpand:
    () => void;
}

function getCurrentTimeHHMM(): string {
  return new Date()
    .toLocaleTimeString(
      "pt-BR",
      {
        hour:
          "2-digit",

        minute:
          "2-digit",

        hour12:
          false,
      }
    );
}

function PremiumPendingDosesModal({
  isOpen,
  onClose,
  doses,
  onResolveDose,
  isProcessingDose,
  onExpand, initialDoseKey, initialReviewKeys, initialIntent, authorityPending=false, authorityUnavailable=false, returnTo="/?open=pending-doses",
}: PendingDosesModalProps) {
  const {
    trigger,
  } =
    useHapticFeedback();

  const { showToast } = useToast();
  const reportBatch = (saved: number, total: number) => {
    const pending = total - saved;
    const details = pending ? { label: "Detalhes", onClick: () => {
      const firstError = dialogRef.current?.querySelector<HTMLElement>("[data-occurrence-error], [data-collective-error]");
      firstError?.scrollIntoView({ block: "nearest" });
    } } : undefined;
    const message = pending ? (saved ? `${saved} de ${total} confirmações salvas` : "Revisão não concluída.") : `${saved} ${saved === 1 ? "confirmação salva" : "confirmações salvas"}`;
    showToast(message, pending ? "warning" : "success", pending ? 7000 : undefined, details,undefined,"collective-dose-review",[
      `${saved} ${saved===1?"registro salvo":"registros salvos"} neste aparelho.`,
      `${pending} ${pending===1?"registro selecionado sem confirmação":"registros selecionados sem confirmação"}.`,
      "Sincronização com a nuvem em andamento pela fila local."
    ]);
    trigger(pending ? "vibrate" : "success");
  };
  const {layerStyle}=useAndroidModalViewport(isOpen);
  const [selectedDose, setSelectedDose] = useState<PendingDose | null>(null);
  const [adjusting,setAdjusting]=useState(false);
  const [nonTakeMode,setNonTakeMode]=useState(initialIntent==='ignored');
  const directOpened=useRef(false);
  const [batchDetails,setBatchDetails]=useState<string[]>([]);
  const listScroll=useRef(0);
  const [defaultNotice,setDefaultNotice]=useState("");
  const plannedDraftCache=useMemo(()=>{
    const storage=typeof window==='undefined'?undefined:window.localStorage;
    const map=new Map<string,HomeDoseDraft>();
    for(const dose of doses){
      const base=preferredHomeDoseDraft(dose.review,storage);
      const recognized=!base.unitReviewed?resolveRecognizedAdministrationUnit(dose.review,storage):null;
      const unitFields=recognized?.unit;
      map.set(homeReviewKey(dose.review),{
        ...base,
        ...(unitFields?.unidade_dose?{code:unitFields.unidade_dose,customLabel:unitFields.unidade_dose_rotulo??'',unitReviewed:true}:{}),
        quantity:dose.review.suggestedQuantity?.toString()??'',
      });
    }
    return map;
  },[doses,defaultNotice]);
  const plannedDraft=(dose:PendingDose):HomeDoseDraft=>{
    const cached=plannedDraftCache.get(homeReviewKey(dose.review));
    if(cached)return cached;
    const storage=typeof window==='undefined'?undefined:window.localStorage;
    const base=preferredHomeDoseDraft(dose.review,storage);
    const recognized=!base.unitReviewed?resolveRecognizedAdministrationUnit(dose.review,storage):null;
    const unitFields=recognized?.unit;
    return {
      ...base,
      ...(unitFields?.unidade_dose?{code:unitFields.unidade_dose,customLabel:unitFields.unidade_dose_rotulo??'',unitReviewed:true}:{}),
      quantity:dose.review.suggestedQuantity?.toString()??'',
    };
  };
  const [editingUnitKeys,setEditingUnitKeys]=useState<Record<string,boolean>>({});
  const canUsePlanned=(dose:PendingDose)=>!dose.review.blocked&&
    dose.review.suggestedQuantity!==null&&plannedDraft(dose).unitReviewed;
  // Preview the same explicit proposal that the existing writer will validate; never label it a past fact.
  const plannedDoseLabel=(dose:PendingDose)=>{try{const proposal=prepareHomeDoseConfirmation(dose.review,plannedDraft(dose),dose.diaLabel==='Anterior',false);return describeHistoricalDose({...proposal.unit,quantidade:proposal.quantity});}catch{return 'Quantidade ou unidade requer conferência';}};
  const [reviewDrafts,setReviewDrafts]=useState<Record<string,HomeDoseDraft>>({});
  const [batchSelected,setBatchSelected]=useState<string[]>([]);
  const [batchIgnored,setBatchIgnored]=useState<string[]>([]);
  const [guidedOrder,setGuidedOrder]=useState<string[]>([]);
  const [guidedIndex,setGuidedIndex]=useState(0);
  const [editingHabit,setEditingHabit]=useState(false);
  const [stockCount,setStockCount]=useState<{id:string;personId:string;expected:StockCountSnapshot;unit:string;value:string}|null>(null);
  const [stockNotice,setStockNotice]=useState("");
  const [stockSaving,setStockSaving]=useState(false);
  const medGroupKey=(dose:PendingDose)=>JSON.stringify([dose.review.scope.user_id,dose.review.scope.person_id,dose.medicamentoId]);
  const [batchTimes,setBatchTimes]=useState<ReviewTemporalDraftR3>({});
  const [batchTimeEditor,setBatchTimeEditor]=useState<string|null>(null);
  const [individualSaving,setIndividualSaving]=useState(false);
  const liveDosesRef=useRef(doses);
  liveDosesRef.current=doses;
  // Missing identity or known, conflicting historical units must never share a configuration.
  const configurationKey=(dose:PendingDose)=>homeReviewConfigurationKey(dose.review);
  const [quantityReview, setQuantityReview] = useState<{
    scope: string;
    entries: string[];
    confirm: () => Promise<void>;
  } | null>(null);
  const [occurrenceErrors,setOccurrenceErrors]=useState<Record<string,string>>({});
  const [groupNotice,setGroupNotice]=useState<Record<string,string>>({});
  const [preferenceBusy,setPreferenceBusy]=useState(false);
  const preferenceLock=useRef(false);
  const persistPreference=async(review:HomeDoseReview,unit:ReturnType<typeof declareDoseUnit>|null,onlyIfAbsent=false)=>{
    if(authorityPending||preferenceLock.current||!homeDoseDefaultKey(review)||!review.presentation)throw Error('Aguarde a autoridade ou confira a apresentação.');
    preferenceLock.current=true;setPreferenceBusy(true);
    try{await medicamentosRepository.saveHabitualDoseUnit(review.scope.medicamento_id,review.scope.person_id,review.presentation,unit,onlyIfAbsent);}
    finally{preferenceLock.current=false;setPreferenceBusy(false);}
  };
  const saveGroupPreference=async(dose:PendingDose,remove=false)=>{
    const key=configurationKey(dose);
    try {
      const live=liveDosesRef.current.find(row=>homeReviewKey(row.review)===homeReviewKey(dose.review));
      if(!live)throw Error('A ocorrência mudou. Atualize a revisão.');
      const known=readDoseUnit(live.review.expected??{}),draft=draftFor(live);
      const unit=remove?null:known.state==='known'?known.fields:draft.unitReviewed&&draft.code?declareDoseUnit(draft.code,'declared',draft.code==='custom'?draft.customLabel:undefined):null;
      if(!remove&&!unit)throw Error('Confira a unidade.');
      await persistPreference(live.review,unit);
      setGroupNotice(old=>({...old,[key]:remove?'Padrão removido do cadastro; sincronização solicitada.':'Unidade salva no cadastro; sincronização solicitada. Nenhuma tomada registrada.'}));
    }catch(error){setGroupNotice(old=>({...old,[key]:operationFeedback(error,'Não foi possível confirmar o padrão')}));}
  };
  const freshDraft=(dose:PendingDose):HomeDoseDraft=>preferredHomeDoseDraft(dose.review,typeof window==='undefined'?undefined:window.localStorage);
  const draftFor=(dose:PendingDose)=>reviewDrafts[homeReviewKey(dose.review)]??freshDraft(dose);
  const patchDraft=(dose:PendingDose,patch:Partial<HomeDoseDraft>)=>setReviewDrafts(prev=>{
    const key=homeReviewKey(dose.review);
    return {...prev,[key]:{...(prev[key]??freshDraft(dose)),...patch}};
  });
  const patchConfiguration=(dose:PendingDose,patch:Pick<HomeDoseDraft,'code'|'customLabel'|'unitReviewed'>)=>setReviewDrafts(prev=>{
    const next={...prev};
    for(const row of liveDosesRef.current){
      if(configurationKey(row)!==configurationKey(dose)||readDoseUnit(row.review.expected??{}).state==='known')continue;
      const key=homeReviewKey(row.review);
      next[key]={...(next[key]??freshDraft(row)),...patch};
    }
    return next;
  });
  const dateLabel=(dose:PendingDose)=>dose.data.split('-').reverse().join('/');
  const doseLabel=(dose:PendingDose)=>dose.nome+' · '+dateLabel(dose)+' · '+dose.horario;
  const batchDraft=(dose:PendingDose)=>draftFor(dose);
  const batchStockIssue=(dose:PendingDose)=>{
    const draft=batchDraft(dose);
    const live=liveDosesRef.current.find(row=>homeReviewKey(row.review)===homeReviewKey(dose.review));
    if(!live)return 'A pendência mudou. Atualize a revisão.';
    try{return homeStockReviewIssue(live.review,prepareHomeDoseConfirmation(live.review,draft,live.diaLabel==='Anterior',true));}
    catch(error){return operationFeedback(error,'Confira a configuração');}
  };
  const individualStockIssue=(dose:PendingDose)=>{
    try{return homeStockReviewIssue(dose.review,prepareHomeDoseConfirmation(dose.review,draftFor(dose),dose.diaLabel==='Anterior',false));}
    catch{return null;}
  };
  const reviewFields=(dose:PendingDose,bulk=false)=>{
    const draft=draftFor(dose),known=readDoseUnit(dose.review.expected??{});
    const storage=typeof window!=='undefined'?window.localStorage:undefined;
    const recognized=known.state!=='known'?resolveRecognizedAdministrationUnit(dose.review,storage):null;
    const preference=recognized?.unit??null;
    const rowKey=homeReviewKey(dose.review);
    const showUnitSelector=Boolean(editingUnitKeys[rowKey])||!recognized||(recognized.unit.unidade_dose!==draft.code||(recognized.unit.unidade_dose==='custom'&&(recognized.unit.unidade_dose_rotulo??'')!==draft.customLabel));
    const updateDefault=async(remove:boolean)=>{
      try{
        const live=doses.find(row=>homeReviewKey(row.review)===rowKey);
        if(!live)throw Error('A pendência mudou.');
        const fields=remove?null:known.state==='known'?known.fields:draft.unitReviewed&&draft.code?declareDoseUnit(draft.code,'declared',draft.code==='custom'?draft.customLabel:undefined):null;
        if(!remove&&!fields)throw Error('Confira a unidade antes de salvar.');
        await persistPreference(live.review,fields);
        setDefaultNotice(remove?'Padrão removido do cadastro; sincronização solicitada.':'Unidade salva no cadastro; sincronização solicitada.');
      }catch{
        setDefaultNotice('Não foi possível alterar o padrão. Confira a unidade e a pessoa ativa.');
      }
    };
    if(dose.review.blocked)return <p role="alert" className="rounded-xl border border-coral/30 p-3 text-xs text-coral">{dose.review.blocked}</p>;
    return <div className="min-w-0 space-y-3 rounded-2xl border border-surface-border bg-void/25 p-3">
      <label className="block space-y-1 text-sm font-medium text-ink-primary">Quantidade realmente administrada<input inputMode="decimal" type="text" value={draft.quantity} onChange={e=>patchDraft(dose,{quantity:e.target.value})} disabled={existeProcessamento} className="block min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3 text-base text-ink-primary" /></label>
      {dose.review.suggestedQuantity!==null&&<div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-ink-muted">Planejada: {dose.review.suggestedQuantity.toLocaleString('pt-BR')} · confira a tomada real.</p><button type="button" disabled={existeProcessamento} onClick={()=>patchDraft(dose,{quantity:String(dose.review.suggestedQuantity)})} className="min-h-11 rounded-xl border border-surface-border px-3 text-xs font-semibold text-ice">Usar quantidade planejada</button></div>}
      {known.state==='known'?<p className="text-xs text-emerald-300">Unidade do registro: {historicalDoseUnitLabel({...known.fields,quantidade:Number(draft.quantity.replace(',','.'))})}</p>:<>
        {recognized&&!showUnitSelector&&<RecognizedUnitCard unit={recognized.unit} source={recognized.source} disabled={existeProcessamento} onChangeRequest={()=>setEditingUnitKeys(old=>({...old,[rowKey]:true}))}/>}
        {showUnitSelector&&<DoseHistoricalUnitField value={{code:draft.code,customLabel:draft.customLabel}} onChange={v=>patchDraft(dose,{...v,unitReviewed:true})} disabled={existeProcessamento}/>}
      </>}
      {!bulk&&<div className="flex flex-wrap gap-2">
        {known.state!=='known'&&preference?.unidade_dose&&(draft.code!==preference.unidade_dose||draft.customLabel!==(preference.unidade_dose_rotulo??''))&&<button type="button" disabled={existeProcessamento} onClick={()=>{patchDraft(dose,{code:preference.unidade_dose,customLabel:preference.unidade_dose_rotulo??'',unitReviewed:true});setEditingUnitKeys(old=>({...old,[rowKey]:false}));}} className="min-h-11 rounded-xl border border-surface-border px-3 text-xs text-ice">Usar padrão · {historicalDoseUnitLabel(preference)}</button>}
        {(known.state==='known'||(draft.unitReviewed&&draft.code))&&(!preference||draft.code!==preference.unidade_dose||draft.customLabel!==(preference.unidade_dose_rotulo??''))&&<button type="button" disabled={existeProcessamento} onClick={()=>updateDefault(false)} className="min-h-11 rounded-xl border border-surface-border px-3 text-xs text-ice">Salvar unidade habitual no cadastro</button>}
        {defaultNotice&&<p role="status" className="w-full text-xs text-ink-muted">{defaultNotice}</p>}
      </div>}
      {dose.diaLabel==='Anterior'&&<p className="text-xs text-ink-muted">O escritor conferirá a contagem e o horário real antes de movimentar o estoque.</p>}
    </div>;
  };

  const [
    customTakenAt,
    setCustomTakenAt,
  ] =
    useState(
      ""
    );

  const [
    customTimeOpen,
    setCustomTimeOpen,
  ] =
    useState(
      false
    );

  const [isProcessingAll, setIsProcessingAll] = useState(false);
  const [collectiveReview,setCollectiveReview]=useState<ReviewSelectionR3|null>(null);
  const [collectiveResult,setCollectiveResult]=useState<{saved:number;unattempted:number;attention:number;errors:string[]}|null>(null);
  const [collectiveProgress,setCollectiveProgress]=useState<{total:number;saved:number;failed:number;phase:"checking"|"writing";items?:BatchProgressItem[];checkMs?:number;writeMs?:number}|null>(null);
  const collectiveOpen=collectiveReview!==null;
  const [amounts,setAmounts]=useState<Record<string,string>>({});
  const [collectiveChoices,setCollectiveChoices]=useState<ReviewTemporalDraftR3>({});
  const individualListRef=useRef<HTMLDivElement>(null);
  const {user:reviewOwner}=useAuth();
  const {activePersonId:reviewPerson}=useActivePersonId();
  const [collectiveError, setCollectiveError] = useState("");
  const [bulkResolutionOpen, setBulkResolutionOpen] = useState(false);
  const [bulkTargets,setBulkTargets]=useState<PendingDose[]>([]);
  const [resolvedInSession, setResolvedInSession] = useState(0);

  const saving = Boolean(isProcessingDose) || isProcessingAll || individualSaving || preferenceBusy || stockSaving;
  const existeProcessamento = saving || authorityPending;

  const resolvedKeysRef = useRef(new Set<string>());
  const remainingDoses = useMemo(
    () => doses.filter(dose=>!resolvedKeysRef.current.has(pendingDoseKey(dose))),
    [doses,resolvedInSession]
  );
  const { availableDoses, unavailableDoses, doseGroups, dosesOntem } = useMemo(() => {
    const available: PendingDose[] = [], unavailable: PendingDose[] = [], earlier: PendingDose[] = [], yesterday: PendingDose[] = [], today: PendingDose[] = [];
    for (const dose of remainingDoses) {
      (dose.stockUnavailable ? unavailable : available).push(dose);
      (dose.diaLabel === "Hoje" ? today : dose.diaLabel === "Ontem" ? yesterday : earlier).push(dose);
    }
    return {
      availableDoses: available,
      unavailableDoses: unavailable,
      dosesOntem: yesterday.length+earlier.length,
      doseGroups: [
        { key: "anteriores", label: "Dias anteriores", doses: earlier },
        { key: "ontem", label: "Ontem", doses: yesterday },
        { key: "hoje", label: "Hoje", doses: today },
      ].filter(group => group.doses.length > 0),
    };
  }, [remainingDoses]);
  const medicationGroups=useMemo(()=>{
    const groups=new Map<string,PendingDose[]>();
    for(const dose of availableDoses){const key=medGroupKey(dose),group=groups.get(key);if(group)group.push(dose);else groups.set(key,[dose]);}
    return [...groups.entries()];
  },[availableDoses]);
  const stockScope = remainingDoses[0]?.review.scope;
  const stockUser = stockScope?.user_id;
  const stockPerson = stockScope?.person_id;
  // Warm only exact pending medication cycles, before the person chooses an
  // outcome. This read never writes stock, dose or queue, and never gates UI.
  const proofTargets=useMemo(()=>JSON.stringify([...new Set(remainingDoses.filter(d=>!d.review.blocked&&d.review.scope.user_id===stockUser&&d.review.scope.person_id===stockPerson&&cycleIdentity(d.review.stockRow?.estoque_ciclo_id)).map(d=>JSON.stringify([d.medicamentoId,d.review.stockRow?.estoque_ciclo_id])))].sort()),[remainingDoses,stockUser,stockPerson]);
  const warmAttempts=useRef<{scope:string;targets:Set<string>}|null>(null);
  useEffect(()=>{
    if(!isOpen||authorityPending||!stockUser||!stockPerson){warmAttempts.current=null;return;}
    const scope=JSON.stringify([stockUser,stockPerson]);
    if(warmAttempts.current?.scope!==scope)warmAttempts.current={scope,targets:new Set()};
    const attempts=warmAttempts.current.targets;
    let cancelled=false;
    const targets=(JSON.parse(proofTargets) as string[]).filter(key=>!attempts.has(key));
    void (async()=>{for(let i=0;i<targets.length&&!cancelled;i+=4){
      const wave=targets.slice(i,i+4);
      wave.forEach(key=>attempts.add(key));
      await doseLogsRepository.warmStockCountProofs({user_id:stockUser,person_id:stockPerson},wave.map(key=>{
        const [medicationId,basis]=JSON.parse(key) as [string,string];return {medicationId,basis};
      }));
    }})();
    return ()=>{cancelled=true;};
  },[isOpen,authorityPending,stockUser,stockPerson,proofTargets]);
  const visibleMedicationIds=useMemo(()=>JSON.stringify([...new Set(remainingDoses.filter(d=>d.review.scope.user_id===stockUser&&d.review.scope.person_id===stockPerson).map(d=>d.medicamentoId))].sort()),[remainingDoses,stockUser,stockPerson]);
  const stockState = useLiveQuery(async () => {
    if (!isOpen || !stockUser || !stockPerson) return undefined;
    const scope = {user_id:stockUser, person_id:stockPerson};
    const ids=JSON.parse(visibleMedicationIds) as string[];
    const queue=await readMedicationQueueRowsMany(scope,ids);
    const awaiting=new Set<string>();
    for(const medicationId of ids)try{
      if(medicationPending(queue,{...scope,medicationId}).some(intent=>intent.version===2&&intent.mode==='count'))awaiting.add(medicationId);
    }catch{/* Display only; canonical writer still rejects inconsistent chains. */}
    return {scope,visibleMedicationIds,awaiting};
  }, [isOpen,stockUser,stockPerson,visibleMedicationIds]);

  const countAwaitingAck = (dose:PendingDose) => {
    const scope = dose.review.scope;
    if (!stockState || stockState.visibleMedicationIds!==visibleMedicationIds || stockState.scope.user_id!==scope.user_id || stockState.scope.person_id!==scope.person_id) return false;
    return stockState.awaiting.has(dose.medicamentoId);
  };
  const reviewScope={user_id:reviewOwner?.id??"",person_id:reviewPerson??""};
  const eligibleCollective=(dose:PendingDose,today:string,asOf:string)=>{
    // Eligibility only admits a draft; keep strict quantity/unit/stock preview
    // and actual-time receipt-based preflight for every selected occurrence.
    if(dose.data>today||dose.stockUnavailable||!canUsePlanned(dose)||resolvedKeysRef.current.has(pendingDoseKey(dose)))return false;
    try{
      assertHomeReviewScope(dose.review,reviewScope,dose);
      civilDoseInstant(dose.data,dose.horario,asOf);
      return !homeStockReviewIssue(dose.review,prepareHomeDoseConfirmation(dose.review,plannedDraft(dose),false,true));
    }catch{return false;}
  };
  const reviewToday=getLocalTodayISO();
  const reviewAsOf=new Date().toISOString();
  const datedPending=useMemo(()=>{
    const byDay=new Map<string,PendingDose[]>();
    for(const dose of remainingDoses){const group=byDay.get(dose.data);if(group)group.push(dose);else byDay.set(dose.data,[dose]);}
    return [...byDay.entries()].sort(([a],[b])=>b.localeCompare(a)).map(([day,rows])=>({day,rows:rows.sort((a,b)=>a.horario.localeCompare(b.horario))}));
  },[remainingDoses]);
  const reviewDays=new Set([...datedPending.map(group=>group.day),...[...resolvedKeysRef.current].map(key=>key.slice(0,10))]).size;
  const collectiveDraft=(dose:PendingDose,key:string)=>{
    const draft=plannedDraft(dose);
    return Object.hasOwn(amounts,key)?{...draft,quantity:amounts[key]}:draft;
  };
  const collectiveRows=collectiveProgress||collectiveResult?[]:remainingDoses.map(dose=>{
    const key=homeReviewKey(dose.review);
    let detail=plannedDoseLabel(dose),invalidAmount=false;
    if(Object.hasOwn(amounts,key)){
      try{
        const proposal=prepareHomeDoseConfirmation(dose.review,collectiveDraft(dose,key),dose.data<reviewToday,true);
        detail=describeHistoricalDose({...proposal.unit,quantidade:proposal.quantity});
      }catch{invalidAmount=true;detail="Confira a quantidade";}
    }
    return {...dose.review.scope,key,day:dose.data,hour:dose.horario,
      eligible:eligibleCollective(dose,reviewToday,reviewAsOf),label:dose.nome,detail,invalidAmount,
      quantity:amounts[key]??dose.review.suggestedQuantity?.toString()??"",
      icon:<MedicationFormatIcon formato={dose.formato} cores={dose.cores} size={23}/>,
    };
  });
  const setReviewChoice=(key:string,value:ReviewTimeChoiceR3|undefined)=>setCollectiveChoices(old=>({...old,[key]:value}));
  const openGuidedStage=(order:string[],start:number)=>{
    setBatchError("");setBatchDetails([]);setBatchTimes({});setCollectiveReview(null);setCollectiveChoices({});setAmounts({});
    setGuidedOrder(order);setEditingHabit(false);setBatchTimeEditor(null);setStockCount(null);setStockNotice('');
    for(let i=start;i<order.length;i++){
      const rows=liveDosesRef.current.filter(d=>!d.stockUnavailable&&!resolvedKeysRef.current.has(pendingDoseKey(d))&&medGroupKey(d)===order[i]);
      if(!rows.length)continue;
      setGuidedIndex(i);setBulkTargets(rows);setBatchSelected([]);setBatchIgnored([]);setBulkResolutionOpen(true);setStockConfirmationOpen(false);return;
    }
    setBulkResolutionOpen(false);setBulkTargets([]);setBatchSelected([]);setBatchIgnored([]);
    const faltas=liveDosesRef.current.filter(d=>d.stockUnavailable&&!resolvedKeysRef.current.has(pendingDoseKey(d)));
    if(faltas.length){setStockTargets(faltas);setStockSelected([]);setStockConfirmationOpen(true);}
    else setStockConfirmationOpen(false);
  };
  const startGuided=(key?:string)=>{const keys=medicationGroups.map(([id])=>id);setBatchError('');setBatchDetails([]);openGuidedStage(keys,key?Math.max(0,keys.indexOf(key)):0);};
  const chooseOccurrence=(key:string,choice:'taken'|'ignored'|'clear')=>{
    setBatchSelected(rows=>choice==='taken'?[...new Set([...rows,key])]:rows.filter(k=>k!==key));
    setBatchIgnored(rows=>choice==='ignored'?[...new Set([...rows,key])]:rows.filter(k=>k!==key));
    if(choice!=='taken')setBatchTimes(old=>({...old,[key]:undefined}));
  };
  const chooseGroup=(choice:'taken'|'ignored')=>{
    const keys=bulkTargets.filter(d=>!d.review.blocked).map(d=>homeReviewKey(d.review));
    setBatchSelected(choice==='taken'?keys:[]);setBatchIgnored(choice==='ignored'?keys:[]);
    if(choice==='ignored')setBatchTimes({});
  };
  const beginStockCount=async(dose:PendingDose)=>{
    if(existeProcessamento)return;
    try{const row=await db.medicamentos.get(dose.medicamentoId),scope=dose.review.scope;
      if(!row||row.user_id!==scope.user_id||row.person_id!==scope.person_id||!explicitStockUnit(row.estoque_unidade_medida))throw Error('Confira a unidade do estoque no cadastro.');
      if(cycleIdentity(row.estoque_ciclo_id))throw Error('O estoque já possui uma contagem confirmada neste aparelho.');
      if(countAwaitingAck(dose))throw Error('A contagem anterior aguarda confirmação da sincronização.');
      setStockCount({id:dose.medicamentoId,personId:scope.person_id,expected:captureStockCount(row),unit:row.estoque_unidade_medida!,value:''});setStockNotice('');
    }catch(e){setStockNotice(operationFeedback(e,'Não foi possível consultar o estoque'));}
  };
  const confirmStockCount=async()=>{
    if(!stockCount||existeProcessamento||resolutionLock.current)return;
    const parsed=parseNonnegativeDecimal(stockCount.value);if(parsed.state!=="valid"){setStockNotice('Informe a quantidade física atual em formato decimal válido.');return;}
    resolutionLock.current=true;setStockSaving(true);
    try{await medicamentosRepository.confirmStockCount(stockCount.id,stockCount.personId,parsed.value,stockCount.expected);setStockCount(null);setStockNotice('Contagem salva neste aparelho. Sincronização solicitada.');}
    catch(e){setStockNotice(operationFeedback(e,'Não foi possível confirmar a contagem',true));}
    finally{resolutionLock.current=false;setStockSaving(false);}
  };
  // Evidência de horários compartilhados, independente de estoque/ação em lote.
  const sameTimeGroups = useMemo(() => summarizePendingTimeGroups(remainingDoses).filter(group => group.medications > 1), [remainingDoses]);
  // Migrate only the explicit, presentation-scoped legacy preference. Never
  // recreate a removed preference or overwrite a canonical value.
  useEffect(()=>{
    if(!isOpen||authorityPending||saving||typeof window==='undefined')return;
    for(const d of remainingDoses)retireAcknowledgedHomeDoseDefault(d.review,window.localStorage);
  },[isOpen,authorityPending,saving,remainingDoses]);
  const [stockConfirmationOpen, setStockConfirmationOpen] = useState(false);
  const [stockTargets,setStockTargets]=useState<PendingDose[]>([]);
  const [stockSelected,setStockSelected]=useState<string[]>([]);
  const resolutionLock = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [batchError, setBatchError] = useState("");

  useEffect(
    () => {
      if (
        isOpen
      ) {
        return;
      }

      setCollectiveReview(null);setCollectiveChoices({});setAmounts({});setCollectiveError("");setCollectiveResult(null);
      setStockConfirmationOpen(false);
      setStockTargets([]);setStockSelected([]);
      setBulkResolutionOpen(false);
      setBulkTargets([]);setBatchSelected([]);setBatchIgnored([]);setGuidedOrder([]);setGuidedIndex(0);setStockCount(null);setStockNotice("");setBatchTimes({});setBatchTimeEditor(null);
      setBatchError("");
      setBatchDetails([]);setOccurrenceErrors({});setGroupNotice({});
      listScroll.current=0;
      setSelectedDose(null);
      directOpened.current=false;setNonTakeMode(initialIntent==='ignored');
      setResolvedInSession(0);
      setReviewDrafts({});
      resolvedKeysRef.current.clear();

      setCustomTakenAt(
        ""
      );

      setCustomTimeOpen(
        false
      );
    },
    [
      isOpen,
    ]
  );

  const handleClose =
    () => {
      if (
        saving||resolutionLock.current
      ) {
        return;
      }

      if (
        selectedDose
      ) {
        trigger(
          "vibrate"
        );

        setSelectedDose(null);

        setCustomTimeOpen(
          false
        );

        return;
      }

      trigger(
        "vibrate"
      );

      onClose();
    };

  useModalGuard({open:isOpen,dialogRef,onClose:handleClose,canDismiss:!saving});

  useEffect(() => {
    if (!isOpen) return;
    const frame=requestAnimationFrame(()=>{if(dialogRef.current){dialogRef.current.scrollTop=selectedDose?0:listScroll.current;if(getTopVaultModalElement()===dialogRef.current)dialogRef.current.focus({preventScroll:true});}});
    return()=>cancelAnimationFrame(frame);
  }, [selectedDose,isOpen]);

  useEffect(()=>{
    if(!isOpen||authorityPending||!initialDoseKey||directOpened.current)return;
    const dose=doses.find(row=>pendingDoseKey(row)===initialDoseKey);
    if(!dose)return;
    directOpened.current=true;
    setSelectedDose({...dose});setNonTakeMode(initialIntent==='ignored');
    setAdjusting(!canUsePlanned(dose));setCustomTakenAt("");
  },[isOpen,authorityPending,initialDoseKey,initialIntent,doses]);

  const careEntryOpened=useRef(false);
  useEffect(()=>{if(!isOpen)careEntryOpened.current=false;},[isOpen]);
  useEffect(()=>{
    if(!isOpen||authorityPending||!initialReviewKeys?.length||careEntryOpened.current)return;
    careEntryOpened.current=true;
    const selection:ReviewSelectionR3={scope:reviewScope,path:'specific',keys:[...initialReviewKeys]};
    if(initialReviewKeys.length===1){
      const dose=doses.find(row=>homeReviewKey(row.review)===initialReviewKeys[0]);
      if(dose&&!dose.review.blocked){try{assertHomeReviewScope(dose.review,reviewScope,dose);setSelectedDose({...dose});setNonTakeMode(false);setAdjusting(!canUsePlanned(dose));setCustomTakenAt('');return;}catch{/* Keep the scoped overview and its exceptions visible. */}}
    }
    if(validateReviewSelectionR3(selection,reviewScope,collectiveRows).ok){setCollectiveReview(selection);setCollectiveChoices({});setAmounts({});setCollectiveError('');}
    else setBatchError('Alguns registros precisam de revisão individual. Confira as pendências selecionadas.');
  },[isOpen,authorityPending,initialReviewKeys,doses,reviewOwner?.id,reviewPerson]);

  const handleStockBatch = async () => {
    if (existeProcessamento || resolutionLock.current || !stockSelected.length) return;
    const targets=stockTargets.filter(dose=>stockSelected.includes(homeReviewKey(dose.review)));
    if(!targets.length)return;
    resolutionLock.current = true;
    setIsProcessingAll(true); setBatchError("");
    const successful=new Set<string>(),failures:string[]=[],errors:Record<string,string>={};
    try {
      const work=targets.map(dose=>({value:dose,input:{personId:reviewScope.person_id,medicamentoId:dose.medicamentoId,data:dose.data,horario:dose.horario,status:'ignored' as const,motivo:'sem_estoque',expected:dose.review.expected,onlyIfPending:true,adjustStock:false,requireKnownEmptyStock:true}}));
      await runCollectiveStatusWaves(reviewScope,work,async(dose,ticket)=>{
        const live=liveDosesRef.current.find(row=>homeReviewKey(row.review)===homeReviewKey(dose.review));
        if(!live)throw Error('A pendência mudou. Abra a revisão atual.');
        assertHomeReviewScope(live.review,reviewScope,live);
        await onResolveDose(live,{kind:'ignored',motivo:'sem_estoque',requireKnownEmptyStock:true,collectivePreparation:ticket},'collective');
        resolvedKeysRef.current.add(pendingDoseKey(live));
        successful.add(homeReviewKey(live.review));
      },(dose,error)=>{const message=operationFeedback(error,'Não foi possível confirmar o registro');errors[homeReviewKey(dose.review)]=message;failures.push(`${dose.nome} · ${dose.horario}: ${message}`);});
      if(successful.size>0)setResolvedInSession(value=>value+successful.size);
      reportBatch(successful.size, targets.length);
      setStockTargets(rows=>rows.filter(row=>!successful.has(homeReviewKey(row.review))));
      setStockSelected(keys=>keys.filter(key=>!successful.has(key)));
      setBatchDetails(failures);setOccurrenceErrors(errors);
      setBatchError(`${successful.size} registradas · ${failures.length} sem confirmação · ${stockTargets.length-successful.size} permanecem pendentes.`);
      if(failures.length)requestAnimationFrame(()=>dialogRef.current?.querySelector('[data-occurrence-error]')?.scrollIntoView({block:'nearest'}));
      else setStockConfirmationOpen(false);
    } finally { resolutionLock.current = false; setIsProcessingAll(false); }
  };

  if (
    !isOpen
  ) {
    return null;
  }

  const reviewCount = bulkResolutionOpen ? bulkTargets.length : stockConfirmationOpen ? stockTargets.length : remainingDoses.length;
  const singleEntry=!selectedDose&&!collectiveOpen&&!collectiveResult&&!bulkResolutionOpen&&!stockConfirmationOpen&&remainingDoses.length===1;

  const handleExpand =
    () => {
      if (
        existeProcessamento
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      onExpand();
    };

  const quantityScope = JSON.stringify([stockUser, stockPerson]);
  const reviewUnusualQuantity = (dose: PendingDose, confirmation: HomeDoseConfirmation) => {
    const stock = dose.review.stockRow;
    if (!stock || !confirmation.unit.unidade_dose || confirmation.unit.unidade_dose !== explicitStockUnit(stock.estoque_unidade_medida)) return null;
    const assessment = assessDoseQuantitySafety({
      quantity: confirmation.quantity ?? 0,
      configuredQuantity: stock.estoque_unidade_por_dose,
    });
    return assessment.level === "normal" ? null : `${doseLabel(dose)} · ${describeHistoricalDose({ ...confirmation.unit, quantidade: confirmation.quantity })}`;
  };

  const handleResolveAll = async (choices:ReviewTemporalDraftR3, confirmed?: string) => {
    if(existeProcessamento||resolutionLock.current||(!batchSelected.length&&!batchIgnored.length))return;
    const selectedKeys=new Set(batchSelected),ignoredKeys=new Set(batchIgnored);
    const targets=bulkTargets.filter(dose=>selectedKeys.has(homeReviewKey(dose.review))||ignoredKeys.has(homeReviewKey(dose.review)));
    if(!targets.length)return;
    const confirmedAt=new Date().toISOString(),today=getLocalTodayISO();
    if(targets.some(dose=>selectedKeys.has(homeReviewKey(dose.review))&&!reviewTimeChoiceReadyR3(choices[homeReviewKey(dose.review)],dose.data,today)))return;
    const unusual = targets.flatMap(target => {
      const key = homeReviewKey(target.review);
      if (ignoredKeys.has(key)) return [];
      const live = liveDosesRef.current.find(row => homeReviewKey(row.review) === key);
      if (!live) return [];
      try {
        const confirmation = prepareHomeDoseConfirmation(live.review, batchDraft(live), live.diaLabel === 'Anterior', true);
        const label = reviewUnusualQuantity(live, confirmation);
        if (!label) return [];
        return [{ label, key: JSON.stringify([key, live.review.presentation, live.review.stockRow?.updated_at, confirmation, choices[key]]) }];
      } catch {
        return []; // The existing per-occurrence validation will report this draft.
      }
    });
    const requested = JSON.stringify([quantityScope, unusual.map(item => item.key)]);
    if (unusual.length && confirmed !== requested) {
      setQuantityReview({ scope: quantityScope, entries: unusual.map(item => item.label), confirm: () => handleResolveAll(choices, requested) });
      return;
    }

    resolutionLock.current=true;setIsProcessingAll(true);setBatchError('');setBatchDetails([]);
    const failures:string[]=[],errors:Record<string,string>={},successful=new Set<string>();
    try{
      const work:{value:{dose:PendingDose;resolution:PendingDoseResolution};input:SetDoseStatusInput}[]=[];
      const fail=(target:PendingDose,error:unknown)=>{const message=operationFeedback(error,'Não foi possível confirmar o registro');errors[homeReviewKey(target.review)]=message;failures.push(doseLabel(target)+': '+message);};
      for(const target of targets){
        const key=homeReviewKey(target.review);
        try{
          const dose=liveDosesRef.current.find(row=>homeReviewKey(row.review)===key);
          if(!dose)throw Error('A pendência mudou. Abra a revisão atual.');
          assertHomeReviewScope(dose.review,reviewScope,dose);
          const common={personId:reviewScope.person_id,medicamentoId:dose.medicamentoId,data:dose.data,horario:dose.horario,expected:dose.review.expected,onlyIfPending:true};
          if(ignoredKeys.has(key)){
            work.push({value:{dose,resolution:{kind:'ignored',motivo:'nao_realizada'}},input:{...common,status:'ignored',motivo:'nao_realizada',adjustStock:false}});
          }else{
            const confirmation=prepareHomeDoseConfirmation(dose.review,batchDraft(dose),dose.diaLabel==='Anterior',true);
            const choice=Object.hasOwn(choices,key)?choices[key]:undefined;
            const proposal=resolveReviewTimeChoiceR3({key,day:dose.data,hour:dose.horario},choice,today,confirmedAt);
            work.push({value:{dose,resolution:{...proposal.resolution,confirmedAt,confirmation,requireRegisteredStock:true}},input:{...common,status:'taken',tomadoEm:proposal.actualAt,quantidade:confirmation.quantity,unit:confirmation.unit,adjustStock:confirmation.adjustStock,automaticStock:true,requireRegisteredStock:true}});
          }
        }catch(error){fail(target,error);}
      }
      const tWriteStart=performance.now();
      const itemStatus=new Map<string,BatchProgressItem>(
        work.map(({value:{dose}})=>{const k=homeReviewKey(dose.review);return [k,{key:k,label:doseLabel(dose),status:"writing" as const}];})
      );
      if(targets.length>1)setCollectiveProgress({total:targets.length,saved:0,failed:0,phase:"writing",items:[...itemStatus.values()],writeMs:0});
      await runCollectiveStatusWaves(reviewScope,work,async({dose,resolution},ticket)=>{
        const key=homeReviewKey(dose.review);
        const current=liveDosesRef.current.find(row=>homeReviewKey(row.review)===key);
        if(!current||resolvedKeysRef.current.has(pendingDoseKey(current)))throw Error('A pendência mudou. Abra a revisão atual.');
        assertHomeReviewScope(current.review,reviewScope,current);
        await onResolveDose(current,{...resolution,collectivePreparation:ticket},'collective');
        successful.add(key);resolvedKeysRef.current.add(pendingDoseKey(current));
        itemStatus.set(key,{key,label:doseLabel(dose),status:"saved"});
        if(targets.length>1)setCollectiveProgress({total:targets.length,saved:successful.size,failed:failures.length,phase:"writing",items:[...itemStatus.values()],writeMs:performance.now()-tWriteStart});
        if(resolution.kind!=='ignored'&&resolution.confirmation?.unit&&current.review.stockRow){
          try{rememberConfirmedAdministrationUnit(current.review.stockRow,reviewScope,resolution.confirmation.unit,window.localStorage);}catch{/* optional memory */}
        }
      },({dose},error)=>{
        fail(dose,error);
        const key=homeReviewKey(dose.review);
        itemStatus.set(key,{key,label:doseLabel(dose),status:"failed"});
        if(targets.length>1)setCollectiveProgress({total:targets.length,saved:successful.size,failed:failures.length,phase:"writing",items:[...itemStatus.values()],writeMs:performance.now()-tWriteStart});
      });
      if(successful.size>0)setResolvedInSession(value=>value+successful.size);
    }finally{setCollectiveProgress(null);resolutionLock.current=false;setIsProcessingAll(false);}
    setBulkTargets(rows=>rows.filter(row=>!successful.has(homeReviewKey(row.review))));
    setBatchSelected(keys=>keys.filter(key=>!successful.has(key)));setBatchIgnored(keys=>keys.filter(key=>!successful.has(key)));
    setBatchTimes(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!successful.has(key))));
    setBatchDetails(failures);
    setOccurrenceErrors(previous=>{
      const next={...previous};
      for(const target of targets)delete next[homeReviewKey(target.review)];
      return {...next,...errors};
    });
    setBatchError(`${successful.size} registradas · ${failures.length} sem confirmação · ${bulkTargets.length-successful.size} permanecem pendentes neste medicamento.`);
    reportBatch(successful.size, targets.length);
    if(!failures.length){if(bulkTargets.length===1&&remainingDoses.length===1)onClose();else openGuidedStage(guidedOrder,guidedIndex+1);}
    else{requestAnimationFrame(()=>dialogRef.current?.querySelector('[data-occurrence-error]')?.scrollIntoView({block:'nearest'}));}
  };

  const handleCollectiveResolution = async () => {
    if(existeProcessamento||resolutionLock.current||!collectiveReview?.keys.length)return;
    const selection=collectiveReview;
    const confirmedAt=new Date().toISOString(),today=getLocalTodayISO();
    const live=liveDosesRef.current.filter(dose=>!resolvedKeysRef.current.has(pendingDoseKey(dose)));
    const tCheckStart=performance.now();
    let checkMs=0;
    let tWriteStart=0;
    const itemStatus=new Map<string,BatchProgressItem>(
      selection.keys.map(k=>{
        const d=live.find(row=>homeReviewKey(row.review)===k);
        return [k,{key:k,label:d?doseLabel(d):"Dose",status:"checking" as const}];
      })
    );
    const snapshotItems=()=>[...itemStatus.values()];
    resolutionLock.current=true;setIsProcessingAll(true);setCollectiveError("");
    setCollectiveProgress({total:selection.keys.length,saved:0,failed:0,phase:"checking",items:snapshotItems()});
    const scrollBefore=dialogRef.current?.scrollTop??0;
    let stockIssue:string|undefined;
    let attempted=0;
    setOccurrenceErrors({});
    const successful=new Set<string>();
    const failures:string[]=[];
    try{
      const rows=live.map(dose=>({...dose.review.scope,key:homeReviewKey(dose.review),day:dose.data,hour:dose.horario,eligible:eligibleCollective(dose,today,confirmedAt)}));
      const temporal=buildReviewTemporalProposalsR3({selection,scope:reviewScope,live:rows,choices:collectiveChoices,today,confirmedAt});
      const previewByKey=new Map(live.map(dose=>[homeReviewKey(dose.review),dose]));
      const proposals=temporal.map(proposal=>{
        const dose=previewByKey.get(proposal.key);
        if(!dose)throw Error("As pendências mudaram. Confira a seleção.");
        assertHomeReviewScope(dose.review,reviewScope,dose);
        const confirmation=prepareHomeDoseConfirmation(dose.review,collectiveDraft(dose,proposal.key),dose.data<today,true);
        if(reviewUnusualQuantity(dose,confirmation)){
          const message="Confira individualmente a quantidade deste registro.";
          setOccurrenceErrors(old=>({...old,[proposal.key]:message}));
          throw Error(message);
        }
        return {...proposal,dose,confirmation};
      });
      const checkStock=(onVerifiedProofs?:(proofs:ReadonlyMap<string,import("@/lib/dose-premium/stock-chronology").CountChronology|null>,epoch:string)=>void)=>doseLogsRepository.assertCollectiveStock(reviewScope,proposals.map(({dose,confirmation,actualAt})=>({
        medicationId:dose.medicamentoId,actualAt,quantity:confirmation.quantity,unit:confirmation.unit,
      })),confirmedAt,id=>{stockIssue=id;},onVerifiedProofs);
      for(let offset=0;offset<proposals.length;offset+=MAX_COLLECTIVE_WAVE){
        const wave=proposals.slice(offset,offset+MAX_COLLECTIVE_WAVE);
        const inputs: SetDoseStatusInput[]=wave.map(({dose,confirmation,actualAt})=>({
          personId:reviewScope.person_id,medicamentoId:dose.medicamentoId,data:dose.data,horario:dose.horario,status:'taken',
          tomadoEm:actualAt,quantidade:confirmation.quantity,unit:confirmation.unit,expected:dose.review.expected,
          onlyIfPending:true,automaticStock:true,adjustStock:confirmation.adjustStock,requireRegisteredStock:true,
        }));
        // First wave overlaps only read-only checks; later waves stay fresh.
        const tickets=offset===0?await prepareCheckedCollectiveStatusWave(reviewScope,inputs,checkStock)
          :await doseLogsRepository.prepareCollectiveStatusWave(reviewScope,inputs);
        try{
        if(offset===0){
          checkMs=performance.now()-tCheckStart;
          tWriteStart=performance.now();
          setCollectiveProgress({total:selection.keys.length,saved:0,failed:0,phase:"writing",items:snapshotItems(),checkMs});
        }
        let waveSaved=0;
        for(const [index,{key,dose,confirmation,resolution}] of wave.entries()){
        itemStatus.set(key,{key,label:doseLabel(dose),status:"writing"});
        if(wave.length===1){
          setCollectiveProgress({total:selection.keys.length,saved:successful.size,failed:failures.length,phase:"writing",items:snapshotItems(),checkMs,writeMs:performance.now()-tWriteStart});
        }
        try{
          const current=liveDosesRef.current.find(row=>homeReviewKey(row.review)===key);
          if(!current||resolvedKeysRef.current.has(pendingDoseKey(current)))throw Error("A pendência mudou. Abra a revisão atual.");
          assertHomeReviewScope(current.review,reviewScope,current);
          attempted++;
          await onResolveDose(current,{...resolution,confirmedAt,confirmation,requireRegisteredStock:true,collectivePreparation:tickets[index]},"collective");
          successful.add(key);resolvedKeysRef.current.add(pendingDoseKey(current));waveSaved++;
          itemStatus.set(key,{key,label:doseLabel(dose),status:"saved"});
          try{if(current.review.stockRow)rememberConfirmedAdministrationUnit(current.review.stockRow,reviewScope,confirmation.unit,window.localStorage);}catch{/* optional memory */}
        }catch(error){
          const message=operationFeedback(error,"Não foi possível confirmar o registro");
          failures.push(doseLabel(dose)+": "+message);
          itemStatus.set(key,{key,label:doseLabel(dose),status:"failed",detail:message});
          setOccurrenceErrors(previous=>({...previous,[key]:message}));
        }
        setCollectiveProgress({total:selection.keys.length,saved:successful.size,failed:failures.length,phase:"writing",items:snapshotItems(),checkMs,writeMs:performance.now()-tWriteStart});
        }
        if(waveSaved>0)setResolvedInSession(count=>count+waveSaved);
        }finally{doseLogsRepository.releaseCollectiveStatusWave(tickets);}
      }
      if(failures.length)setCollectiveError(failures.join("\n"));
    }catch(error){
      const message=operationFeedback(error,"Não foi possível conferir a seleção");
      const affected=stockIssue?live.filter(d=>d.medicamentoId===stockIssue&&selection.keys.includes(homeReviewKey(d.review))):[];
      const summary=affected.length
        ? affected[0].nome+" · "+message+" Revise a seleção deste medicamento."
        : message;
      if(affected.length)setOccurrenceErrors(Object.fromEntries(affected.map(d=>[homeReviewKey(d.review),message])));
      failures.push(summary);
      setCollectiveError((attempted===0?"Nenhuma gravação iniciada. ":"")+summary);
    }
    finally{
      if(attempted)trigger(successful.size===selection.keys.length?"success":"vibrate");
      const panel=dialogRef.current;
      if(!successful.size&&panel)requestAnimationFrame(()=>{
        if(dialogRef.current===panel&&!resolutionLock.current)panel.scrollTop=scrollBefore;
      });
      const next=retainUnfinishedReviewR3(selection,reviewScope,[...successful]);
      setCollectiveReview(next?.keys.length?next:null);
      setAmounts(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!successful.has(key))));
      setCollectiveChoices(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!successful.has(key))));
      setOccurrenceErrors(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!successful.has(key))));
      setCollectiveProgress(null);resolutionLock.current=false;setIsProcessingAll(false);
      const remainingAfter=liveDosesRef.current.filter(dose=>!resolvedKeysRef.current.has(pendingDoseKey(dose))).length;
      if(successful.size>0&&failures.length===0){
        setCollectiveResult(null);
        showToast(
          `${successful.size} ${successful.size===1?"confirmação salva":"confirmações salvas"}`,
          "success",
          undefined,
          undefined,
          undefined,
          "collective-dose-review",
          [
            `${successful.size} ${successful.size===1?"registro salvo":"registros salvos"} neste aparelho.`,
            "Sincronização com a nuvem em andamento pela fila local.",
            ...(remainingAfter>0?[`${remainingAfter} ${remainingAfter===1?"pendência restante":"pendências restantes"} preservada(s).`]:[]),
          ]
        );
        if(remainingAfter===0)onClose();
      }else if(successful.size>0&&failures.length>0){
        setCollectiveResult(null);
        showToast(
          `${successful.size} de ${selection.keys.length} confirmações salvas`,
          "warning",
          7000,
          undefined,
          undefined,
          "collective-dose-review",
          [
            `${successful.size} ${successful.size===1?"registro salvo":"registros salvos"} neste aparelho.`,
            ...failures,
            "Os registros pendentes permanecem selecionados para revisão.",
          ]
        );
      }
    }
  };

  const handleSelectDose =
    (
      dose:
        PendingDose
    ) => {
      if (
        existeProcessamento
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      listScroll.current=dialogRef.current?.scrollTop??0;
      setBatchError("");
      setBatchDetails([]);
      setDefaultNotice("");
      setAdjusting(!canUsePlanned(dose));
      setNonTakeMode(false);setSelectedDose({...dose});

      setBulkResolutionOpen(false);

      setCustomTakenAt("");

      setCustomTimeOpen(
        false
      );
    };

  const handleResolve =
    async (
      resolution:
        PendingDoseResolution,
      options?: {planned?:boolean; confirmedQuantity?:string}
    ) => {
      if (
        !selectedDose || resolutionLock.current ||
        existeProcessamento
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      setBatchError("");
      resolutionLock.current = true;setIndividualSaving(true);
      const resolvedDose = selectedDose;
      try {
        const liveDose = doses.find(dose=>homeReviewKey(dose.review)===homeReviewKey(resolvedDose.review));
        if(!liveDose)throw Error('A pendência mudou. Volte à lista e abra a revisão atual.');
        if(resolution.kind==='ignored'){
          await onResolveDose(liveDose,resolution);
        }else{
          const draft=options?.planned?plannedDraft(resolvedDose):draftFor(resolvedDose);
          const confirmation=prepareHomeDoseConfirmation(
            liveDose.review,{...draft,noStock:draft.code===null},resolvedDose.diaLabel==='Anterior',false
          );
          const unusual = reviewUnusualQuantity(liveDose, confirmation);
          const requested = JSON.stringify([quantityScope, homeReviewKey(liveDose.review),
            liveDose.review.presentation, liveDose.review.stockRow?.updated_at, confirmation, resolution]);
          if (unusual && options?.confirmedQuantity !== requested) {
            setQuantityReview({ scope: quantityScope, entries: [unusual],
              confirm: () => handleResolve(resolution, { ...options, confirmedQuantity: requested }) });
            return;
          }
          // Only the transaction can confirm the current stock basis and balance.
          await onResolveDose(liveDose,{...resolution,confirmation,requireRegisteredStock:false});
          try{if(reviewOwner?.id&&liveDose.review.stockRow)rememberConfirmedAdministrationUnit(liveDose.review.stockRow,reviewScope,confirmation.unit,window.localStorage);}catch{/* optional memory */}
        }
      }catch(e) {
        setBatchDetails([operationFeedback(e,"Não foi possível confirmar o registro")]);
        setBatchError(operationFeedback(e,'Não foi possível confirmar o registro'));
        requestAnimationFrame(()=>dialogRef.current?.querySelector('[data-individual-error]')?.scrollIntoView({block:'nearest'}));
        setAdjusting(true);
        return;
      }
      finally { resolutionLock.current = false;setIndividualSaving(false); }

      setResolvedInSession(value => value + 1);
      resolvedKeysRef.current.add(pendingDoseKey(resolvedDose));
      setStockTargets(rows=>rows.filter(row=>pendingDoseKey(row)!==pendingDoseKey(resolvedDose)));setStockSelected(keys=>keys.filter(k=>k!==homeReviewKey(resolvedDose.review)));setBulkTargets(rows=>rows.filter(row=>pendingDoseKey(row)!==pendingDoseKey(resolvedDose)));setBatchSelected(keys=>keys.filter(k=>k!==homeReviewKey(resolvedDose.review)));setBatchIgnored(keys=>keys.filter(k=>k!==homeReviewKey(resolvedDose.review)));
      const next = initialDoseKey ? nextPendingDose(resolvedDose,doses.filter(dose=>!resolvedKeysRef.current.has(pendingDoseKey(dose)))) : null;
      setSelectedDose(next ? {...next} : null);setNonTakeMode(false);
      setDefaultNotice("");
      setAdjusting(Boolean(next&&!canUsePlanned(next)));
      setBatchDetails([]);
      setCustomTakenAt("");

      setCustomTimeOpen(
        false
      );
      if(initialDoseKey&&!next)onClose();
    };

  return (
    <div
      role="presentation"
      style={layerStyle}
      className="fixed inset-0 z-50 flex items-end justify-center bg-void/80 px-2 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(.5rem,env(safe-area-inset-top))] backdrop-blur-md sm:items-center sm:p-4"
      onPointerDown={
        (
          event
        ) => {
          if (
            event.target ===
            event.currentTarget
          ) {
            handleClose();
          }
        }
      }
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pending-doses-title"
        aria-describedby="pending-doses-description"
        // Keep tap targets stable from the first visible frame.
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        onPointerDown={
          (
            event
          ) =>
            event.stopPropagation()
        }
        className={`max-h-full w-full max-w-[460px] scroll-pb-8 space-y-3 overflow-y-auto overscroll-contain border border-surface-border bg-surface p-3 shadow-2xl sm:p-4 ${selectedDose?"rounded-[24px] pb-3":"rounded-t-[24px] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-[26px]"}`}
      >
        <div className="sticky -top-3 z-20 -mx-3 -mt-3 flex items-start justify-between gap-4 border-b border-surface-border/60 bg-surface/95 px-3 pb-3 pt-3 backdrop-blur-xl sm:-top-4 sm:-mx-4 sm:-mt-4 sm:px-4 sm:pt-4">
          <div className="min-w-0">
            <h3
              id="pending-doses-title"
              className="font-display text-lg font-bold text-ink-primary"
            >
              {selectedDose?(nonTakeMode?"Registrar não tomada":"Confirmar dose"):collectiveResult?"Resumo da revisão":collectiveOpen?"Revisar pendências":reviewCount===1?"Dose pendente":"Doses pendentes"}
            </h3>

            <p
              id="pending-doses-description"
              className={collectiveOpen||collectiveResult?"sr-only":"mt-1 text-xs leading-relaxed text-ink-muted"}
            >
              {collectiveResult?"Confira o resultado dos registros selecionados.":authorityPending?"Aguarde a verificação para revisar doses.":selectedDose?"Confirme somente o que aconteceu.":reviewCount ===
              0
                ? "Nenhuma dose precisa de revisão agora."
                : `${reviewCount} ${
                    reviewCount ===
                    1
                      ? "dose precisa"
                      : "doses precisam"
                  } de revisão. Registre o que aconteceu.`}
            </p>

          </div>

          <button
            type="button"
            onClick={
              handleClose
            }
            disabled={
              saving
            }
            aria-label={selectedDose ? "Voltar para pendências" : "Fechar doses pendentes"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-raised text-ink-muted transition-all active:scale-95 disabled:opacity-40"
          >
            {selectedDose ? <ArrowLeft size={18}/> : <X size={18}/>}
          </button>
        </div>

        {!collectiveOpen&&!collectiveProgress&&!collectiveResult&&!selectedDose && !bulkResolutionOpen && !stockConfirmationOpen && !singleEntry && (remainingDoses.length>0||resolvedInSession>0) && <div className="space-y-3 rounded-2xl border border-surface-border/60 bg-void/25 p-3" aria-label="Resumo das doses pendentes">
          <div className="grid min-w-0 grid-cols-3 gap-2">{[{label:"A revisar",value:remainingDoses.length,tone:"text-amber-300"},{label:"Dias",value:reviewDays,tone:"text-sky-300"},{label:"Revisadas",value:resolvedInSession,tone:"text-emerald-300"}].map(metric=><div key={metric.label} className="flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-2 rounded-[16px] border border-surface-border/50 bg-surface-raised px-1.5 py-3 text-center"><strong className={"text-xl font-semibold tabular-nums "+metric.tone}>{metric.value}</strong><span className="break-words text-[11px] leading-tight text-ink-muted">{metric.label}</span></div>)}</div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-raised" role="progressbar" aria-label="Progresso da revisão" aria-valuemin={0} aria-valuemax={remainingDoses.length+resolvedInSession} aria-valuenow={resolvedInSession}><div className="h-full rounded-full bg-ice" style={{width:(resolvedInSession/Math.max(1,remainingDoses.length+resolvedInSession)*100)+"%"}}/></div>
          {unavailableDoses.length>0&&<p className="text-xs text-amber-200">{unavailableDoses.length} ocorrências com estoque indisponível · revisar individualmente</p>}
          <p className="text-[11px] leading-relaxed text-ink-muted">Cada ocorrência mantém seu próprio registro. Confirme somente o que aconteceu.</p>
        </div>}

        {resolvedInSession > 0 && (selectedDose||bulkResolutionOpen||stockConfirmationOpen) && <p role="status" aria-live="polite" className="rounded-xl border border-emerald-400/20 bg-emerald-400/[.055] px-3 py-2 text-[11px] text-emerald-200"><CheckCircle2 size={13} className="mr-1.5 inline"/>{resolvedInSession} {resolvedInSession===1?"dose revisada":"doses revisadas"} nesta sessão. A lista acompanha os registros salvos.</p>}

        {authorityPending && <div role="status" aria-live="polite" className="rounded-xl border border-surface-border bg-surface-raised p-3 text-xs text-ink-secondary">{authorityUnavailable?"Sessão indisponível. Nenhuma gravação liberada até nova conferência.":"Verificando se já é possível salvar…"} {authorityUnavailable&&<button type="button" className="ml-2 min-h-11 text-ice" onClick={()=>window.dispatchEvent(new Event("vault:macro02-device"))}>Tentar novamente</button>}</div>}
        {saving && !collectiveProgress && <p role="status" aria-live="polite" className="flex min-h-10 items-center gap-2 rounded-xl border border-ice/15 bg-ice/[.05] px-3 text-[11px] text-ice"><Loader2 size={14} className="animate-spin motion-reduce:animate-none"/>Salvando registro…</p>}
        {collectiveProgress && (
          <BatchProgressContent
            phase={collectiveProgress.phase}
            total={collectiveProgress.total}
            saved={collectiveProgress.saved}
            failed={collectiveProgress.failed}
            items={collectiveProgress.items}
            checkMs={collectiveProgress.checkMs}
            writeMs={collectiveProgress.writeMs}
          />
        )}

        <div className="contents">
        {batchError && !bulkResolutionOpen && !stockConfirmationOpen && !selectedDose && <div className="rounded-xl border border-amber-400/25 px-3 py-2 text-xs text-ink-primary">
          <p role="alert">{batchError}</p>
          {batchDetails.length>0&&<details className="mt-1"><summary className="min-h-9 cursor-pointer py-2 text-ice">Ver detalhes</summary><ul className="space-y-1 break-words">{batchDetails.map((detail,index)=><li key={index}>{detail}</li>)}</ul></details>}
        </div>}
        {selectedDose ? (
          <div className="space-y-3">
            <div className="rounded-[22px] border border-surface-border/50 bg-surface-raised p-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-surface-border/60 bg-void/55">
                  <MedicationFormatIcon
                    formato={selectedDose.formato}
                    cores={selectedDose.cores}
                    size={24}
                  />
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink-primary">
                      {
                        selectedDose.nome
                      }
                    </p>

                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        selectedDose.diaLabel ===
                        "Ontem"
                          ? "bg-coral/10 text-coral"
                          : "bg-amber-400/10 text-amber-400"
                      }`}
                    >
                      {
                        selectedDose.diaLabel
                      }
                    </span>
                  </div>

                  <p className="mt-1 font-mono text-[11px] text-ink-muted">
                    Programada para {selectedDose.data.split("-").reverse().join("/")} às {selectedDose.horario}
                  </p>
                  {typeof selectedDose.review.stockRow?.estoque_quantidade==='number'&&Number.isFinite(selectedDose.review.stockRow.estoque_quantidade)&&<p className="mt-1 text-xs text-ink-muted">Estoque registrado: {selectedDose.review.stockRow.estoque_quantidade.toLocaleString('pt-BR')} {selectedDose.review.stockRow.estoque_unidade_medida||"(unidade não informada)"}</p>}
                </div>
              </div>
            </div>

            {nonTakeMode?<div className="space-y-2" aria-label="Revisão de não tomada">
              {batchError&&<p data-individual-error role="alert" className="rounded-xl border border-coral/30 bg-coral/10 p-3 text-sm text-coral">{batchError}</p>}
              <p className="text-xs text-ink-muted">Não altera o estoque nem exige quantidade ou unidade administrada.</p>
              {selectedDose.stockUnavailable&&<button type="button" disabled={existeProcessamento||!!selectedDose.review.blocked} onClick={()=>void handleResolve({kind:'ignored',motivo:'sem_estoque',requireKnownEmptyStock:true})} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 text-left text-sm font-semibold"><PackageX size={19}/>Não tomei por falta</button>}
              <button type="button" disabled={existeProcessamento||!!selectedDose.review.blocked} onClick={()=>void handleResolve({kind:'ignored',motivo:'nao_realizada'})} className="flex min-h-12 w-full items-center gap-2 rounded-xl border border-coral/30 bg-coral/10 px-3 text-left text-sm font-semibold"><X size={19}/>{selectedDose.stockUnavailable?'Não tomei por outro motivo':'Não tomei'}</button>
              {selectedDose.review.blocked&&<p role="alert" className="text-xs text-coral">{selectedDose.review.blocked}</p>}
              <button type="button" disabled={existeProcessamento} onClick={()=>setNonTakeMode(false)} className="min-h-11 w-full rounded-xl border border-surface-border text-xs font-semibold">Revisar tomada</button>
            </div>:<>

            {adjusting?reviewFields(selectedDose):<div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-ink-muted">Dose prevista · {plannedDoseLabel(selectedDose)}</p>
              <button type="button" disabled={existeProcessamento} onClick={()=>{patchDraft(selectedDose,plannedDraft(selectedDose));setAdjusting(true);}} className="min-h-11 rounded-xl border border-surface-border px-3 text-xs font-semibold text-ice">Ajustar</button>
            </div>}
            {adjusting&&!selectedDose.stockUnavailable&&individualStockIssue(selectedDose)&&(
              <div className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-3">
                <p role="status" className="text-xs text-amber-200">{individualStockIssue(selectedDose)}</p>
                <a className="inline-flex min-h-11 items-center gap-1 text-sm text-sky-300"
                  href={withReturnTarget(`/saude/medicamentos/detalhes?id=${encodeURIComponent(selectedDose.medicamentoId)}#medicamento-estoque`,returnTo)}>
                  Conferir saldo e unidade do estoque <ChevronRight size={15}/>
                </a>
              </div>
            )}
            {selectedDose.stockUnavailable && <div className="flex items-start gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[.055] p-3"><PackageX size={18} className="mt-0.5 shrink-0 text-amber-300"/><div className="min-w-0"><p className="text-xs font-semibold text-amber-100">Estoque cadastrado zerado</p><p className="mt-1 text-[11px] leading-relaxed text-ink-muted">Escolha “faltou medicamento” se você não tomou. Se tomou, registre normalmente e depois confira o estoque.</p><a className="mt-1.5 inline-flex min-h-9 items-center py-2 text-xs font-semibold text-sky-300" href={withReturnTarget(`/saude/medicamentos/detalhes?id=${encodeURIComponent(selectedDose.medicamentoId)}#medicamento-estoque`,returnTo)}>Atualizar estoque <ChevronRight size={13}/></a></div></div>}
            <div className="space-y-3">
              {batchError&&<p data-individual-error role="alert" className="rounded-xl border border-coral/30 bg-coral/10 p-3 text-sm text-coral">{batchError}</p>}
              {selectedDose.stockUnavailable && <button type="button" disabled={existeProcessamento} onClick={()=>void handleResolve({kind:"ignored",motivo:"sem_estoque",requireKnownEmptyStock:true})} className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3 text-left disabled:opacity-50"><PackageX size={19} className="shrink-0 text-amber-300"/><span><span className="block text-sm font-semibold">Não tomei por falta</span><span className="mt-0.5 block text-[11px] text-ink-muted">Registra o motivo sem alterar o estoque.</span></span></button>}
              {selectedDose.stockUnavailable&&<button type="button" disabled={existeProcessamento} onClick={()=>void handleResolve({kind:"scheduled"},{planned:!adjusting})} className="min-h-11 w-full rounded-xl border border-amber-400/30 px-3 text-left text-sm font-semibold">Tomei, conferir estoque · {selectedDose.horario}</button>}
              <button
                type="button"
                disabled={existeProcessamento||(!adjusting&&!canUsePlanned(selectedDose))}
                onClick={()=>void handleResolve({kind:"scheduled"},{planned:!adjusting})}
                className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-ice p-3.5 text-left text-void active:scale-[0.99] disabled:opacity-40"
              >
                <CheckCircle2
                  size={
                    18
                  }
                  className="shrink-0 text-void"
                />

                <span>
                  <span className="block text-sm font-semibold text-void">
                    {adjusting?"Tomei no horário programado":"Tomei conforme o planejado"} ({" "}
                    {
                      selectedDose.horario
                    }
                    )
                  </span>

                  <span className="mt-0.5 block text-[11px] text-void/80">
                    Use apenas se tomou naquele horário e esqueceu de registrar.
                  </span>
                </span>
              </button>

              {selectedDose.diaLabel ===
                "Hoje" && (
                <button
                  type="button"
                  disabled={
                    existeProcessamento
                  }
                  onClick={
                    () =>
                      void handleResolve({
                        kind:
                          "now",
                      },{planned:!adjusting})
                  }
                  className="flex w-full items-center gap-3 rounded-2xl border border-emerald-400/35 bg-emerald-400/15 p-3.5 text-left active:scale-[0.99] disabled:opacity-50"
                >
                  <Timer
                    size={
                      18
                    }
                    className="shrink-0 text-emerald-300"
                  />

                  <span>
                    <span className="block text-sm font-semibold text-ink-primary">
                      Tomei agora ·{" "}
                      {
                        getCurrentTimeHHMM()
                      }
                    </span>

                    <span className="mt-0.5 block text-[11px] text-ink-muted">
                      Grava a hora real de agora; a hora programada permanece no histórico.
                    </span>
                  </span>
                </button>
              )}

              <button
                type="button"
                disabled={
                  existeProcessamento
                }
                onClick={
                  () => {
                    trigger(
                      "vibrate"
                    );

                    setCustomTimeOpen(
                      (
                        value
                      ) =>
                        !value
                    );
                  }
                }
                className="flex w-full items-center gap-3 rounded-2xl border border-surface-border bg-surface-raised p-3.5 text-left active:scale-[0.99] disabled:opacity-50"
              >
                <CalendarClock
                  size={
                    18
                  }
                  className="shrink-0 text-ink-muted"
                />

                <span>
                  <span className="block text-sm font-semibold text-ink-primary">
                    Tomei em outro horário
                  </span>

                  <span className="mt-0.5 block text-[11px] text-ink-muted">
                    Informe quando a dose realmente foi tomada.
                  </span>
                </span>
              </button>

              {customTimeOpen && (
                <div className="rounded-2xl border border-ice/20 bg-ice/5 p-3.5">
                  <label className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Data e hora reais
                  </label>

                  <ReviewActualDateTimeR3 day={customTakenAt.split("T")[0]??""} hour={customTakenAt.split("T")[1]??""} today={reviewToday} locked={existeProcessamento} onChange={(day,hour)=>setCustomTakenAt(day+"T"+hour)}/>

                  <button
                    type="button"
                    disabled={
                      existeProcessamento ||
                      !reviewTimeChoiceReadyR3({kind:'custom',day:customTakenAt.split("T")[0]??"",hour:customTakenAt.split("T")[1]??""},selectedDose.data,reviewToday)
                    }
                    onClick={
                      () =>
                        void handleResolve({
                          kind:
                            "custom",

                          takenAtLocal:
                            customTakenAt,
                        })
                    }
                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-ice px-3 py-2.5 text-xs font-bold text-void disabled:opacity-50"
                  >
                    {existeProcessamento ? (
                      <Loader2
                        size={
                          14
                        }
                        className="animate-spin"
                      />
                    ) : (
                      <CheckCircle2
                        size={
                          14
                        }
                      />
                    )}

                    Confirmar horário real
                  </button>
                </div>
              )}

              <button type="button" disabled={existeProcessamento} onClick={()=>{setNonTakeMode(true);setCustomTimeOpen(false);}} className="min-h-11 w-full rounded-xl border border-coral/50 bg-coral/15 text-sm font-semibold text-coral disabled:opacity-40">Não tomei / Ignorar</button>
            </div></>}

            <button
              type="button"
              disabled={
                existeProcessamento
              }
              onClick={
                () => {
                  trigger(
                    "vibrate"
                  );

                  setSelectedDose(null);

                  setCustomTimeOpen(
                    false
                  );
                }
              }
              className="w-full rounded-xl py-2.5 text-xs font-semibold text-ink-muted"
            >
              Voltar para pendências
            </button>
          </div>
        ) : (
          <>
            {!collectiveResult&&remainingDoses.length===0&&!authorityPending?<div className="rounded-2xl bg-emerald-400/10 p-5 text-center text-emerald-300"><CheckCircle2 className="mx-auto mb-2" size={24}/>Tudo em dia</div>:null}
            {collectiveResult&&<section data-vault-dp01-result aria-label="Resultado da revisão" className="space-y-3">
              <div role="status" className={`space-y-2 rounded-2xl border p-4 text-center ${collectiveResult.errors.length||remainingDoses.length?"border-amber-400/25 bg-amber-400/[.06]":"border-emerald-400/20 bg-emerald-400/[.06]"}`}><span className={`mx-auto grid size-12 place-items-center rounded-full ${collectiveResult.errors.length||remainingDoses.length?"bg-amber-400/10 text-amber-300":"bg-emerald-400/10 text-emerald-300"}`}>{collectiveResult.errors.length||remainingDoses.length?<Clock3 size={26} aria-hidden="true"/>:<CheckCircle2 size={26} aria-hidden="true"/>}</span><h4 className="text-base font-semibold text-ink-primary">{collectiveResult.errors.length||remainingDoses.length?"Revisão parcial":"Revisão concluída"}</h4><strong className="block text-sm text-emerald-300">{collectiveResult.saved} {collectiveResult.saved===1?"registro revisado":"registros revisados"}</strong><p className="text-xs leading-relaxed text-ink-secondary">{collectiveResult.saved} {collectiveResult.saved===1?"salvo":"salvos"} neste aparelho · {collectiveResult.attention} para revisar · {collectiveResult.unattempted} não processados.</p></div>
              {remainingDoses.length>0&&<div className="flex gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/10 p-3"><Clock3 size={20} className="shrink-0 text-amber-300"/><div><strong className="block text-sm">{remainingDoses.length} {remainingDoses.length===1?"registro restante":"registros restantes"}</strong><p className="text-xs text-ink-muted">Preservados para revisão posterior.</p></div></div>}
              <div className="flex items-start gap-3 rounded-xl bg-surface-raised p-3"><Clock3 size={20} className="shrink-0 text-sky-300"/><div><strong className="block text-sm">Sincronização</strong><p className="mt-1 text-xs text-ink-muted">Confira no histórico se a nuvem já recebeu os registros.</p></div></div>
              <details className="rounded-xl border border-surface-border bg-surface-raised px-3"><summary className="min-h-12 cursor-pointer py-3 text-sm font-semibold">Detalhes da revisão</summary><p className="pb-3 text-xs text-ink-muted">{collectiveResult.saved} registros verificados neste aparelho.</p></details>
              {collectiveResult.errors.length>0&&<p role="alert" className="whitespace-pre-line break-words text-xs text-coral">{collectiveResult.errors.join("\n")}</p>}
              {collectiveReview?.keys.length?<button type="button" disabled={existeProcessamento} onClick={()=>setCollectiveResult(null)} className="min-h-11 w-full rounded-xl border border-ice/30 text-sm text-ice">Conferir registros sem confirmação</button>:null}
              <button type="button" disabled={existeProcessamento} onClick={()=>{if(!remainingDoses.length&&!collectiveResult.errors.length){onClose();return;}setCollectiveResult(null);setCollectiveReview(null);setCollectiveChoices({});setAmounts({});setCollectiveError("");requestAnimationFrame(()=>{if(dialogRef.current)dialogRef.current.scrollTop=listScroll.current;});}} className="min-h-12 w-full rounded-xl bg-ice px-3 text-sm font-semibold text-void">{!remainingDoses.length&&!collectiveResult.errors.length?"Concluir":"Voltar às pendências"}</button>
            </section>}
            {singleEntry&&(()=>{const dose=remainingDoses[0];return <section aria-label="Pendência individual" className="space-y-3">
              <div className="rounded-2xl border border-surface-border/60 bg-surface-raised/60 p-3"><div className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface"><MedicationFormatIcon formato={dose.formato} cores={dose.cores} size={25}/></span><div className="min-w-0 flex-1"><strong className="block break-words text-sm">{dose.nome}</strong><p className="text-xs text-ink-muted">{dateLabel(dose)} · {dose.diaLabel}</p></div></div><details className="mt-2 border-t border-surface-border/60 pt-1"><summary className="min-h-10 cursor-pointer py-2 text-xs text-ink-secondary">Informações cadastradas</summary><p className="text-xs text-ink-muted">{plannedDoseLabel(dose)} · Programada às {dose.horario}</p>{dose.stockUnavailable&&<p className="mt-1 text-xs text-amber-200">Estoque indisponível</p>}{dose.review.blocked&&<p role="alert" className="text-xs text-coral">{dose.review.blocked}</p>}</details></div>
              <h4 className="text-sm font-semibold">O que aconteceu?</h4>
              <button type="button" disabled={existeProcessamento} onClick={()=>handleSelectDose(dose)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-ice/35 bg-ice/10 p-3 text-left"><CheckCircle2 size={20} className="shrink-0 text-ice"/><span className="min-w-0 flex-1"><strong className="block text-sm">Revisar ocorrência</strong><span className="block text-xs text-ink-muted">Conferir as informações do registro</span></span><ChevronRight size={17}/></button>
              <button type="button" disabled={existeProcessamento} onClick={handleExpand} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-surface-border/60 bg-surface-raised/50 p-3 text-left"><CalendarClock size={20} className="shrink-0 text-sky-300"/><span className="min-w-0 flex-1"><strong className="block text-sm">Consultar cronograma</strong><span className="block text-xs text-ink-muted">Visualizar o contexto completo</span></span><ChevronRight size={17}/></button>
              <button type="button" disabled={saving} onClick={handleClose} className="min-h-11 w-full text-xs text-ink-muted">Revisar depois</button>
            </section>})()}
            {!singleEntry&&!collectiveResult&&!bulkResolutionOpen&&!stockConfirmationOpen&&<PendingReviewPathsR3 scope={reviewScope} rows={collectiveRows} selection={collectiveReview} choices={collectiveChoices} today={reviewToday} locked={existeProcessamento} error={collectiveError} issues={occurrenceErrors}
              onSelection={(selection,resetChoices)=>{if(selection&&!collectiveReview)listScroll.current=dialogRef.current?.scrollTop??0;setCollectiveReview(selection);setCollectiveError("");setOccurrenceErrors({});if(resetChoices){setCollectiveChoices({});setAmounts({});}if(!selection)requestAnimationFrame(()=>{if(dialogRef.current)dialogRef.current.scrollTop=listScroll.current;});}}
              onQuantity={(key,value)=>{
                setCollectiveError("");setOccurrenceErrors({});
                setAmounts(old=>({...old,[key]:value}));
              }}
              onBulk={(keys,value)=>{
                setCollectiveError("");
                setCollectiveChoices(old=>({...old,...Object.fromEntries(keys.map(key=>[key,value]))}));
              }}
              onChoice={(key,value)=>{setCollectiveError("");setOccurrenceErrors({});if(!value)setAmounts(old=>{const next={...old};delete next[key];return next;});setReviewChoice(key,value);}} onReview={()=>void handleCollectiveResolution()}/>}
            {!singleEntry&&!collectiveResult&&!collectiveOpen&&!bulkResolutionOpen&&!stockConfirmationOpen&&remainingDoses.length>0&&<div role="region" ref={individualListRef} className="space-y-3" aria-label="Revisão individual">
              {datedPending.map(({day,rows})=><section key={day} className="space-y-2" aria-label={day}>
                <h4 className="flex items-center gap-2 text-sm font-semibold text-ink-secondary"><CalendarClock size={17} className="text-sky-300"/>{dateLabel(rows[0])}<span className="ml-auto text-xs font-medium text-amber-300">{rows.length} {rows.length===1?"pendente":"pendentes"}</span></h4>
                <div className="divide-y divide-surface-border/60 overflow-hidden rounded-2xl border border-surface-border bg-surface-raised/40">
                  {rows.map(dose=><button key={homeReviewKey(dose.review)} type="button" disabled={existeProcessamento} onClick={()=>handleSelectDose(dose)} className="flex min-h-[64px] w-full items-center gap-3 p-3 text-left disabled:opacity-40"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface"><MedicationFormatIcon formato={dose.formato} cores={dose.cores} size={25}/></span><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{dose.nome}</strong><span className="block text-xs text-ink-muted">{plannedDoseLabel(dose)} · Programada às {dose.horario}</span>{dose.stockUnavailable&&<span className="block text-xs text-amber-200">Estoque indisponível</span>}</span><ChevronRight size={18} className="shrink-0 text-ink-muted"/></button>)}
                </div>
              </section>)}
              {medicationGroups.length>0&&<details className="rounded-xl border border-surface-border/50 px-3"><summary className="min-h-11 cursor-pointer py-3 text-xs font-semibold text-ink-secondary">Opções de revisão por medicamento</summary><button type="button" disabled={existeProcessamento} onClick={()=>startGuided()} className="mb-2 min-h-12 w-full rounded-2xl bg-ice px-3 font-semibold text-void disabled:opacity-40">Iniciar revisão</button></details>}
              {unavailableDoses.length>0&&<button type="button" disabled={existeProcessamento} onClick={()=>openGuidedStage([],0)} className="flex min-h-14 w-full items-center gap-2 rounded-2xl border border-amber-400/35 bg-amber-400/10 p-3 text-left text-amber-200 disabled:opacity-40"><PackageX size={20}/><span className="flex-1"><strong className="block text-sm">Medicamentos sem estoque</strong><span className="text-xs">{unavailableDoses.length} ocorrências · revisar faltas</span></span><ChevronRight size={17}/></button>}
            </div>}
            {bulkResolutionOpen&&bulkTargets.length>0&&(()=>{
              const first=liveDosesRef.current.find(d=>homeReviewKey(d.review)===homeReviewKey(bulkTargets[0].review))??bulkTargets[0],draft=batchDraft(first),known=readDoseUnit(first.review.expected??{}),row=first.review.stockRow;
              const recognizedHabit=resolveRecognizedAdministrationUnit(first.review,typeof window!=='undefined'?window.localStorage:undefined);
              const habit=recognizedHabit?.unit??null;
              const quantities=[...new Set(bulkTargets.map(d=>d.review.suggestedQuantity))],chosen=batchSelected.length+batchIgnored.length;
              const singleOccurrence=remainingDoses.length===1&&bulkTargets.length===1;
              const nextMedication=remainingDoses.some(d=>!d.stockUnavailable&&guidedOrder.slice(guidedIndex+1).includes(medGroupKey(d)));
              const availableKeys=bulkTargets.filter(d=>!d.review.blocked).map(d=>homeReviewKey(d.review));
              const allTaken=availableKeys.length>0&&availableKeys.every(key=>batchSelected.includes(key));
              const allIgnored=availableKeys.length>0&&availableKeys.every(key=>batchIgnored.includes(key));
              const scheduledCount=batchSelected.filter(key=>batchTimes[key]?.kind==='scheduled').length;
              const allScheduled=batchSelected.length>0&&scheduledCount===batchSelected.length;
              const groupButton="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice disabled:opacity-40 ";
              const missingTime=bulkTargets.some(d=>batchSelected.includes(homeReviewKey(d.review))&&!reviewTimeChoiceReadyR3(batchTimes[homeReviewKey(d.review)],d.data,reviewToday));
              return <section className="space-y-3" aria-label="Revisão por medicamento">
                {guidedOrder.length>1&&<><div className="flex items-center justify-between text-xs text-ink-muted"><strong>Revisão por medicamento</strong><span>Etapa {guidedIndex+1} de {guidedOrder.length}</span></div>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-raised"><div className="h-full rounded-full bg-ice" style={{width:((guidedIndex+1)/Math.max(1,guidedOrder.length)*100)+'%'}}/></div></>}
                <div className="flex items-center gap-3"><span className="grid size-12 shrink-0 place-items-center rounded-xl bg-surface-raised"><MedicationFormatIcon formato={first.formato} cores={first.cores} size={28}/></span><div className="min-w-0 flex-1"><h4 className="text-lg font-semibold break-words">{first.nome}</h4><p className="text-xs text-ink-muted">{singleOccurrence?`${dateLabel(first)} · ${first.horario}`:`${bulkTargets.length} ${bulkTargets.length===1?"ocorrência pendente":"ocorrências pendentes"}`}</p></div></div>
                <div className="space-y-2 rounded-2xl bg-surface-raised p-3">
                  <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="text-xs text-ink-muted">Dose habitual cadastrada</p><p className="mt-1 text-lg font-semibold">{quantities.length===1&&quantities[0]!==null&&habit?describeHistoricalDose({...habit,quantidade:quantities[0]}):quantities.length>1?'Quantidades variam por ocorrência':draft.quantity&&draft.code?draft.quantity+' '+historicalDoseUnitLabel({unidade_dose:draft.code,unidade_dose_rotulo:draft.customLabel||null,fonte_unidade:'declared',quantidade:Number(draft.quantity)}):'Confira a unidade'}</p></div><button type="button" disabled={existeProcessamento} aria-label="Editar dose habitual" aria-expanded={editingHabit} className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-ice/40 px-3 text-sm font-semibold text-ice disabled:opacity-40" onClick={()=>setEditingHabit(v=>!v)}><Pencil size={16} aria-hidden="true"/>{editingHabit?"Fechar":"Editar"}</button></div>
                  <p className="text-xs text-ink-muted">Estoque registrado: {row?.estoque_quantidade??'não informado'} {row?.estoque_unidade_medida??''}</p>
                  {editingHabit&&<div className="space-y-2 border-t border-surface-border pt-2"><p className="text-xs text-ink-muted">A unidade habitual se aplica apenas a ocorrências compatíveis, sem modificar prescrições ou snapshots anteriores.</p>{known.state==='known'?<p className="text-xs">{historicalDoseUnitLabel(known.fields)}</p>:<DoseHistoricalUnitField value={{code:draft.code,customLabel:draft.customLabel}} onChange={v=>patchConfiguration(first,{...v,unitReviewed:true})} disabled={existeProcessamento}/>}<button type="button" disabled={existeProcessamento||(!draft.code&&known.state!=='known')} onClick={()=>void saveGroupPreference(first)} className="min-h-11 w-full rounded-xl bg-ice px-3 text-sm font-semibold text-void disabled:opacity-40">Salvar unidade habitual no cadastro</button>{habit&&<button type="button" disabled={existeProcessamento} onClick={()=>void saveGroupPreference(first,true)} className="min-h-11 text-xs text-ink-secondary">Remover padrão</button>}{groupNotice[configurationKey(first)]&&<p role="status" className="text-xs text-ink-secondary">{groupNotice[configurationKey(first)]}</p>}</div>}
                  {countAwaitingAck(first)&&<div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ice/25 p-3 text-xs text-ice"><p>Contagem salva neste aparelho. Aguardando confirmação da sincronização.</p><button type="button" className="min-h-11 underline" disabled={existeProcessamento} onClick={()=>window.dispatchEvent(new Event("sync:process"))}>Tentar sincronizar</button></div>}
                  {!countAwaitingAck(first)&&row&&typeof row.estoque_quantidade==='number'&&!cycleIdentity(row.estoque_ciclo_id)&&<div className="rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-200"><p>O saldo atual ainda precisa de uma contagem confirmada. Se você já contou, confira a sincronização antes de repetir.</p>{!stockCount&&<button type="button" disabled={existeProcessamento} className="mt-2 min-h-11 w-full rounded-xl border border-amber-400/40 text-sm" onClick={()=>void beginStockCount(first)}>Regularizar estoque</button>}{stockCount?.id===first.medicamentoId&&<div className="mt-2 space-y-2"><label className="block">Saldo físico atual ({stockCount.unit})<input value={stockCount.value} inputMode="decimal" disabled={existeProcessamento} onChange={e=>setStockCount(c=>c?{...c,value:e.target.value}:c)} className="mt-1 min-h-11 w-full rounded-lg border border-surface-border bg-surface px-3 text-base"/></label><button type="button" disabled={existeProcessamento} onClick={()=>void confirmStockCount()} className="min-h-11 w-full rounded-xl bg-ice font-semibold text-void disabled:opacity-40">Confirmar contagem física</button><button type="button" disabled={existeProcessamento} className="min-h-11" onClick={()=>setStockCount(null)}>Cancelar</button></div>}</div>}
                  {stockNotice&&<p role="status" className="text-xs text-ink-secondary">{stockNotice}</p>}
                </div>
                {bulkTargets.length>1&&<>
                  <p className="text-sm font-semibold text-ink-primary">O que aconteceu?</p>
                  {chosen===0&&availableKeys.length>1&&<button type="button" disabled={existeProcessamento}
                    className={groupButton+"border-ice/50 bg-ice/10 text-ice"}
                    onClick={()=>{
                      chooseGroup('taken');
                      setBatchTimes(Object.fromEntries(availableKeys.map(key=>[key,{kind:'scheduled'} as const])));
                    }}>Tomei todas nos horários programados</button>}
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" disabled={existeProcessamento||!availableKeys.length} aria-pressed={allTaken}
                      onClick={()=>chooseGroup('taken')} className={groupButton+(allTaken?'border-ice bg-ice text-void':'border-ice/50 bg-surface text-ice')}>
                      {allTaken&&<CheckCircle2 size={18} aria-hidden="true" className="shrink-0"/>}Marcar todas como tomadas</button>
                    <button type="button" disabled={existeProcessamento||!availableKeys.length} aria-pressed={allIgnored}
                      onClick={()=>chooseGroup('ignored')} className={groupButton+(allIgnored?'border-coral bg-coral text-void':'border-coral/50 bg-surface text-coral')}>
                      {allIgnored&&<CheckCircle2 size={18} aria-hidden="true" className="shrink-0"/>}Marcar todas como não tomadas</button>
                  </div>
                  {batchSelected.length>1&&<button type="button" disabled={existeProcessamento} aria-pressed={allScheduled}
                    className={groupButton+(allScheduled?'border-ice bg-ice text-void':'border-ice/50 bg-surface text-ice')}
                    onClick={()=>setBatchTimes(old=>({...old,...Object.fromEntries(batchSelected.map(key=>[key,{kind:'scheduled'} as const]))}))}>
                    {allScheduled&&<CheckCircle2 size={18} className="shrink-0" aria-hidden="true"/>}Usar horários programados nas selecionadas</button>}
                  <p role="status" aria-live="polite" className="text-xs leading-relaxed text-ink-secondary">
                    Tomei · {batchSelected.length}　Não tomei · {batchIgnored.length}　Sem resposta · {Math.max(0,availableKeys.length-chosen)}
                    {scheduledCount>0&&<span className="block font-semibold text-ice">No horário programado · {scheduledCount} de {batchSelected.length}</span>}
                    {bulkTargets.length>availableKeys.length&&<span className="block text-amber-200">Fora da seleção · {bulkTargets.length-availableKeys.length}</span>}
                  </p>
                  <p className="text-xs text-ink-muted">Confira cada resposta. Os registros só serão gravados ao salvar.</p>
                </>}
                {bulkTargets.map(dose=>{
                  const key=homeReviewKey(dose.review),live=liveDosesRef.current.find(d=>homeReviewKey(d.review)===key)??dose,d=batchDraft(live),selected=batchSelected.includes(key),ignored=batchIgnored.includes(key),issue=selected?batchStockIssue(live):null,unit=readDoseUnit(live.review.expected??{});
                  return <div key={key} className="space-y-2 rounded-2xl border border-surface-border p-3">
                    {!singleOccurrence&&<div className="flex items-center justify-between gap-2"><strong className="text-sm">{dateLabel(dose)} · {dose.horario}</strong><span className="text-xs text-ink-muted">{live.review.suggestedQuantity!==null?'Prevista: '+live.review.suggestedQuantity:''}</span></div>}
                    <div className="grid grid-cols-2 gap-2"><button type="button" disabled={existeProcessamento||!!dose.review.blocked} aria-pressed={selected} onClick={()=>chooseOccurrence(key,selected?'clear':'taken')} className={`min-h-11 rounded-xl border font-semibold disabled:opacity-35 ${selected?'border-ice bg-ice text-void':'border-ice/50 text-ice'}`}>Tomei</button><button type="button" disabled={existeProcessamento||!!dose.review.blocked} aria-pressed={ignored} onClick={()=>chooseOccurrence(key,ignored?'clear':'ignored')} className={`min-h-11 rounded-xl border font-semibold disabled:opacity-35 ${ignored?'border-coral bg-coral text-void':'border-coral/50 text-coral'}`}>Não tomei</button></div>
                    <button type="button" disabled={existeProcessamento} data-vault-dose-secondary-action="custom-time" onClick={()=>setBatchTimeEditor(k=>k===key?null:key)} aria-expanded={batchTimeEditor===key} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-ice/35 bg-surface-raised px-3 text-left text-sm text-ice"><Pencil size={15} aria-hidden="true" className="shrink-0"/>Alterar quantidade, unidade ou horário</button>
                    {batchTimeEditor===key&&<div className="space-y-2 rounded-xl bg-surface-raised p-3"><label className="block text-xs">Quantidade real<input aria-label="Quantidade real" inputMode="decimal" value={d.quantity} disabled={existeProcessamento} onChange={e=>patchDraft(live,{quantity:e.target.value})} className="mt-1 min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3 text-base"/></label>{unit.state==='known'?<p className="text-xs">{historicalDoseUnitLabel(unit.fields)}</p>:<DoseHistoricalUnitField value={{code:d.code,customLabel:d.customLabel}} onChange={v=>patchDraft(live,{...v,unitReviewed:true})} disabled={existeProcessamento}/>}<button type="button" disabled={existeProcessamento} className="min-h-11 text-xs text-ice" onClick={()=>handleSelectDose(live)}>Revisar individualmente</button></div>}
                    {selected&&<ReviewTimeFieldsR3 row={{day:live.data,hour:live.horario,label:live.nome}} today={reviewToday} choice={batchTimes[key]} locked={existeProcessamento} onChoice={value=>setBatchTimes(old=>({...old,[key]:value}))}/>}
                    {selected&&issue&&<p role="status" className="text-xs text-amber-200">{issue}</p>}
                    {occurrenceErrors[key]&&<p data-occurrence-error role="alert" className="rounded-lg bg-coral/10 p-2 text-xs text-coral">{occurrenceErrors[key]}</p>}
                    {dose.review.blocked&&<p role="alert" className="text-xs text-coral">{dose.review.blocked}</p>}
                  </div>;
                })}
                <div className="sticky bottom-0 z-10 -mx-1 space-y-2 rounded-xl border-t border-surface-border bg-surface/95 p-2 backdrop-blur">
                  {batchError&&<p role="status" aria-live="polite" className="text-xs text-ink-secondary">{batchError}</p>}
                  {!chosen&&<p className="text-xs text-ink-muted">Selecione pelo menos uma ocorrência para salvar.</p>}
                  {missingTime&&<p className="text-xs text-amber-200">Informe o horário real de cada registro selecionado.</p>}
                  <button type="button" data-vault-dose-primary-action="scheduled" disabled={existeProcessamento||!chosen||missingTime} onClick={()=>void handleResolveAll(batchTimes)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ice px-3 text-sm font-semibold text-void disabled:opacity-35">{isProcessingAll?<Loader2 size={18} className="animate-spin"/>:<CheckCircle2 size={18}/>}{nextMedication?"Salvar e revisar próximo medicamento":guidedOrder.length===1&&bulkTargets.length>1?"Salvar ocorrências":"Salvar e concluir"}</button>
                  <div className="flex gap-2">{!singleOccurrence&&<button type="button" disabled={existeProcessamento} onClick={()=>setBulkResolutionOpen(false)} className="min-h-11 flex-1 text-xs text-ink-secondary">Voltar</button>}<button type="button" disabled={existeProcessamento} onClick={()=>singleOccurrence?onClose():openGuidedStage(guidedOrder,guidedIndex+1)} className="min-h-11 flex-1 text-xs text-ink-secondary">Revisar depois</button></div>
                </div>
              </section>;
            })()}
            {stockConfirmationOpen&&<section className="space-y-3" aria-label="Faltas de medicamento">
              <h4 className="font-semibold text-amber-200">Faltas de medicamento — Revisar e concluir</h4><p className="text-xs text-ink-muted">Saldo zerado hoje não comprova que uma dose histórica não foi tomada. Marque apenas as faltas reais.</p>
              <button type="button" disabled={existeProcessamento} className="min-h-11 w-full rounded-xl border border-amber-400/40 text-xs text-amber-200" onClick={()=>setStockSelected(stockTargets.filter(d=>!d.review.blocked).map(d=>homeReviewKey(d.review)))}>Marcar todas como não tomadas por falta</button>
              {stockTargets.map(dose=>{const key=homeReviewKey(dose.review);return <div key={key} className="space-y-2 rounded-xl border border-surface-border p-3"><p className="text-sm font-semibold">{dose.nome}</p><p className="text-xs text-ink-muted">{dateLabel(dose)} · {dose.horario}</p><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={stockSelected.includes(key)} disabled={existeProcessamento||!!dose.review.blocked} onChange={e=>setStockSelected(keys=>e.target.checked?[...keys,key]:keys.filter(k=>k!==key))}/>Não tomei por falta</label><button type="button" disabled={existeProcessamento} onClick={()=>handleSelectDose(dose)} className="min-h-11 w-full rounded-xl border border-ice/40 text-sm text-ice">Tomei / outra situação</button>{occurrenceErrors[key]&&<p data-occurrence-error role="alert" className="rounded-lg bg-coral/10 p-2 text-xs text-coral">{occurrenceErrors[key]}</p>}</div>})}
              <div className="sticky bottom-0 z-10 space-y-2 bg-surface p-2">{batchError&&<p role="status" className="text-xs">{batchError}</p>}<button type="button" disabled={existeProcessamento||!stockSelected.length} onClick={()=>void handleStockBatch()} className="min-h-12 w-full rounded-2xl bg-amber-200 font-semibold text-void disabled:opacity-35">Confirmar faltas ({stockSelected.length})</button><button type="button" disabled={existeProcessamento} onClick={()=>setStockConfirmationOpen(false)} className="min-h-11 w-full text-xs text-ink-secondary">Revisar depois</button></div>
            </section>}
            {!collectiveOpen&&!singleEntry&&!collectiveResult&&<button
              type="button"
              onClick={handleExpand}
              disabled={existeProcessamento}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-surface-raised p-3.5 text-xs font-semibold text-ink-primary active:scale-95 disabled:opacity-50"
            >
              Abrir cronograma completo
              <ChevronRight size={14} />
            </button>}

            {!collectiveOpen&&!collectiveResult&&!bulkResolutionOpen && !stockConfirmationOpen && doses.length >
              1 && (
              <p className="text-center text-[11px] leading-relaxed text-ink-faint">
                A seleção não registra nenhuma ocorrência. Cada registro mantém sua própria revisão.
              </p>
            )}
          </>
        )}
        </div>
      </motion.div>
      <ConfirmationModal
        isOpen={quantityReview?.scope === quantityScope && !authorityPending}
        onClose={() => setQuantityReview(null)}
        onConfirm={async () => {
          const review = quantityReview;
          setQuantityReview(null);
          if (review?.scope === quantityScope && !authorityPending) await review.confirm();
        }}
        title="Conferir quantidades informadas"
        message={<div className="space-y-2 text-left"><p>Confira se estas quantidades acima da referência cadastrada correspondem ao que foi tomado.</p>
          <ul className="list-disc space-y-1 pl-4">{quantityReview?.entries.map((entry, index) => <li key={index}>{entry}</li>)}</ul></div>}
        cancelLabel="Corrigir quantidade"
        confirmLabel="Confirmar o que foi tomado"
        type="warning"
        aboveSheet
      />
    </div>
  );
}

export function PendingDosesModal(props:PendingDosesModalProps){
 const {mode,isolatedMedicationId}=useMacro02AuthorityStatusR5(props.isOpen);
 const {user}=useAuth(),{activePersonId}=useActivePersonId();
 const scope=user?.id&&activePersonId?JSON.stringify([user.id,activePersonId]):null;
 const premiumOwner=useRef<string|null>(null);
 if(!props.isOpen){premiumOwner.current=null;return null;}
 // HF01: avoid mounting Macro02AuthorityHoldR5 on Frame 1 and abruptly switching to
 // PremiumPendingDosesModal when this exact (user, person) scope was already observed
 // as 'premium'. Writes stay strictly fail-closed because authorityPending remains true.
 const observedPremium=Boolean(user?.id&&activePersonId&&getObservedMacro02UIMode(user.id,activePersonId)==='premium');
 const isolatedIndividual=mode==='hold'&&!!isolatedMedicationId&&isolatedMedicationId===props.isolatedMedicationId&&props.doses.length===1&&props.doses[0].medicamentoId!==isolatedMedicationId&&!!props.initialDoseKey;
 if(mode==='premium'||(mode==='checking'&&observedPremium))premiumOwner.current=scope;
 else if((mode!=='checking'&&mode!=='unavailable')||premiumOwner.current!==scope)premiumOwner.current=null;
 if(scope&&(isolatedIndividual||mode==='premium'||((mode==='checking'||mode==='unavailable')&&premiumOwner.current===scope)))return <PremiumPendingDosesModal key={scope} {...props} authorityPending={props.authorityPending||mode==='checking'||mode==='unavailable'} authorityUnavailable={props.authorityUnavailable||mode==='unavailable'}/>;
 if(mode==='hold'||mode==='checking'||mode==='unavailable'||props.authorityPending)return <Macro02AuthorityHoldR5 checking={mode==='checking'||(props.authorityPending&&!props.authorityUnavailable&&mode!=='hold')} unavailable={mode==='unavailable'||props.authorityUnavailable} onClose={props.onClose}/>;
 return <DormantPendingDosesModal {...props} onResolveDose={async(dose,resolution)=>{
  const matches=props.doses.filter(x=>x.data===dose.data&&x.horario===dose.horario&&x.medicamentoId===dose.medicamentoId);
  if(matches.length!==1)throw Error('Ocorrência ambígua; confira novamente.');
  await props.onResolveDose(matches[0],resolution.kind==='ignored'&&resolution.motivo==='sem_estoque'?{...resolution,requireKnownEmptyStock:true}:resolution);
 }}/>;
}
