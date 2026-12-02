// components/PendingDosesModal.tsx
"use client";
import {DormantPendingDosesModal} from "@/components/DormantPendingDosesModal";
import {useAndroidModalViewport} from "@/hooks/useAndroidModalViewport";
import {useAuth} from "@/hooks/useAuth";
import {useActivePersonId} from "@/hooks/useActivePersonId";
import {useMacro02ModeR5} from "@/hooks/useMacro02ModeR5";
import {Macro02AuthorityHoldR5} from "@/components/saude/Macro02AuthorityHoldR5";
import { nextPendingDose, pendingDoseCustomTime, pendingDoseKey } from "@/lib/pending-dose-review";
import { summarizePendingTimeGroups } from "@/lib/health-intelligence/pending-dose-brief";
import { DoseHistoricalUnitField } from "@/components/hoje/DoseHistoricalUnitField";
import { declareDoseUnit, describeHistoricalDose, historicalDoseUnitLabel, readDoseUnit } from "@/lib/dose-premium/historical-unit";
import { homeReviewKey, homeDoseDefaultKey, homeReviewConfigurationKey, applySelectedHomeQuantities, homeStockReviewIssue, initialHomeDoseDraft, preferredHomeDoseDraft, prepareHomeDoseConfirmation, readHomeDoseDefault, canonicalHomeDoseDefault, type HomeDoseDraft, type HomeDoseReview, type HomeDoseConfirmation } from "@/lib/dose-premium/home-review";
import {medicamentosRepository} from "@/lib/repositories/medicamentos";
import { withReturnTarget } from "@/lib/navigation/return-context";
import { HealthDateTimePicker } from "@/components/saude/HealthDateTimePicker";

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

import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";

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

export type PendingDoseResolution = { requireRegisteredStock?: boolean; requireKnownEmptyStock?:boolean; confirmation?:HomeDoseConfirmation; confirmedAt?:string } & (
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
  initialIntent?:'taken'|'ignored';
  authorityPending?:boolean;
  authorityUnavailable?:boolean;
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
        PendingDoseResolution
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

function getDefaultCustomValue(
  dose:
    PendingDose
): string {
  return pendingDoseCustomTime(dose);
}

function PremiumPendingDosesModal({
  isOpen,
  onClose,
  doses,
  onResolveDose,
  isProcessingDose,
  onExpand, initialDoseKey, initialIntent, authorityPending=false, authorityUnavailable=false, returnTo="/?open=pending-doses",
}: PendingDosesModalProps) {
  const {
    trigger,
  } =
    useHapticFeedback();

  const {layerStyle}=useAndroidModalViewport(isOpen);
  const [selectedDose, setSelectedDose] = useState<PendingDose | null>(null);
  const [adjusting,setAdjusting]=useState(false);
  const [nonTakeMode,setNonTakeMode]=useState(initialIntent==='ignored');
  const directOpened=useRef(false);
  const [batchDetails,setBatchDetails]=useState<string[]>([]);
  const listScroll=useRef(0);
  const [defaultNotice,setDefaultNotice]=useState("");
  const plannedDraft=(dose:PendingDose):HomeDoseDraft=>({
    ...preferredHomeDoseDraft(dose.review,typeof window==='undefined'?undefined:window.localStorage),
    quantity:dose.review.suggestedQuantity?.toString()??'',
  });
  const canUsePlanned=(dose:PendingDose)=>!dose.review.blocked&&
    dose.review.suggestedQuantity!==null&&plannedDraft(dose).unitReviewed;
  // Preview the same explicit proposal that the existing writer will validate; never label it a past fact.
  const plannedDoseLabel=(dose:PendingDose)=>{try{const proposal=prepareHomeDoseConfirmation(dose.review,plannedDraft(dose),dose.diaLabel==='Anterior',false);return describeHistoricalDose({...proposal.unit,quantidade:proposal.quantity});}catch{return 'Quantidade ou unidade requer conferência';}};
  const [reviewDrafts,setReviewDrafts]=useState<Record<string,HomeDoseDraft>>({});
  const [batchSelected,setBatchSelected]=useState<string[]>([]);
  const [batchTimes,setBatchTimes]=useState<Record<string,string>>({});
  const [batchTimeEditor,setBatchTimeEditor]=useState<string|null>(null);
  const [individualSaving,setIndividualSaving]=useState(false);
  const liveDosesRef=useRef(doses);
  liveDosesRef.current=doses;
  // Missing identity or known, conflicting historical units must never share a configuration.
  const configurationKey=(dose:PendingDose)=>homeReviewConfigurationKey(dose.review);
  const [occurrenceErrors,setOccurrenceErrors]=useState<Record<string,string>>({});
  const [groupNotice,setGroupNotice]=useState<Record<string,string>>({});
  const [preferenceBusy,setPreferenceBusy]=useState(false);
  const preferenceLock=useRef(false);
  const persistPreference=async(review:HomeDoseReview,unit:ReturnType<typeof declareDoseUnit>|null)=>{
    if(authorityPending||preferenceLock.current||!homeDoseDefaultKey(review)||!review.presentation)throw Error('Aguarde a autoridade ou confira a apresentação.');
    preferenceLock.current=true;setPreferenceBusy(true);
    try{await medicamentosRepository.saveHabitualDoseUnit(review.scope.medicamento_id,review.scope.person_id,review.presentation,unit);const key=homeDoseDefaultKey(review);if(key)try{window.localStorage.removeItem(key)}catch{};}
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
    }catch(error){setGroupNotice(old=>({...old,[key]:error instanceof Error?error.message:'Não foi possível salvar o padrão.'}));}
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
    catch(error){return error instanceof Error?error.message:'Confira a configuração.';}
  };
  const individualStockIssue=(dose:PendingDose)=>{
    try{return homeStockReviewIssue(dose.review,prepareHomeDoseConfirmation(dose.review,draftFor(dose),dose.diaLabel==='Anterior',false));}
    catch{return null;}
  };
  const reviewFields=(dose:PendingDose,bulk=false)=>{
    const draft=draftFor(dose),known=readDoseUnit(dose.review.expected??{});
    const preference=canonicalHomeDoseDefault(dose.review)??(dose.review.habitual===undefined&&typeof window!=='undefined'?readHomeDoseDefault(dose.review,window.localStorage):null);
    const updateDefault=async(remove:boolean)=>{
      try{
        const live=doses.find(row=>homeReviewKey(row.review)===homeReviewKey(dose.review));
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
      {known.state==='known'?<p className="text-xs text-emerald-300">Unidade do registro: {historicalDoseUnitLabel({...known.fields,quantidade:Number(draft.quantity.replace(',','.'))})}</p>:<DoseHistoricalUnitField value={{code:draft.code,customLabel:draft.customLabel}} onChange={v=>patchConfiguration(dose,{...v,unitReviewed:true})} disabled={existeProcessamento}/>}
      {!bulk&&<div className="flex flex-wrap gap-2">
        {known.state!=='known'&&preference?.unidade_dose&&<button type="button" disabled={existeProcessamento} onClick={()=>patchDraft(dose,{code:preference.unidade_dose,customLabel:preference.unidade_dose_rotulo??'',unitReviewed:true})} className="min-h-11 rounded-xl border border-surface-border px-3 text-xs text-ice">Usar padrão · {historicalDoseUnitLabel(preference)}</button>}
        {(known.state==='known'||(draft.unitReviewed&&draft.code))&&<button type="button" disabled={existeProcessamento} onClick={()=>updateDefault(false)} className="min-h-11 rounded-xl border border-surface-border px-3 text-xs text-ice">Salvar unidade habitual no cadastro</button>}
        {preference&&<button type="button" disabled={existeProcessamento} onClick={()=>updateDefault(true)} className="min-h-11 px-2 text-xs text-ink-muted">Remover padrão</button>}
        {defaultNotice&&<p role="status" className="w-full text-xs text-ink-muted">{defaultNotice}</p>}
      </div>}
      {dose.diaLabel==='Anterior'?<p className="text-xs text-ink-muted">Revisão histórica sem alterar o saldo atual.</p>:!bulk&&<label className="flex min-h-11 items-center gap-2 text-xs text-ink-muted"><input type="checkbox" checked={draft.noStock} onChange={e=>patchDraft(dose,{noStock:e.target.checked})} disabled={existeProcessamento}/> Registrar somente no histórico, sem alterar estoque</label>}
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
  const [bulkResolutionOpen, setBulkResolutionOpen] = useState(false);
  const [bulkTargets,setBulkTargets]=useState<PendingDose[]>([]);
  const [resolvedInSession, setResolvedInSession] = useState(0);

  const saving = Boolean(isProcessingDose) || isProcessingAll || individualSaving || preferenceBusy;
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
  // Evidência de horários compartilhados, independente de estoque/ação em lote.
  const sameTimeGroups = useMemo(() => summarizePendingTimeGroups(remainingDoses).filter(group => group.medications > 1), [remainingDoses]);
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

      setStockConfirmationOpen(false);
      setStockTargets([]);setStockSelected([]);
      setBulkResolutionOpen(false);
      setBulkTargets([]);setBatchSelected([]);setBatchTimes({});setBatchTimeEditor(null);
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

  useEffect(
    () => {
      if (
        !isOpen
      ) {
        return;
      }

      const handleKeyDown =
        (
          event:
            KeyboardEvent
        ) => {
          if (event.defaultPrevented || (event.target instanceof Element && event.target.closest('[role="dialog"]') && event.target.closest('[role="dialog"]') !== dialogRef.current)) return;
          if (
            event.key !==
            "Escape"
          ) {
            return;
          }

          if (
            saving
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

      window.addEventListener(
        "keydown",
        handleKeyDown
      );

      return () => {
        window.removeEventListener(
          "keydown",
          handleKeyDown
        );
      };
    },
    [
      isOpen,
      saving,
      selectedDose,
      onClose,
      trigger,
    ]
  );

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => { document.body.style.overflow = oldOverflow; if (previous?.isConnected) previous.focus(); };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const frame=requestAnimationFrame(()=>{if(dialogRef.current){dialogRef.current.scrollTop=selectedDose?0:listScroll.current;dialogRef.current.focus({preventScroll:true});}});
    return()=>cancelAnimationFrame(frame);
  }, [selectedDose,isOpen]);

  useEffect(()=>{
    if(!isOpen||authorityPending||!initialDoseKey||directOpened.current)return;
    const dose=doses.find(row=>pendingDoseKey(row)===initialDoseKey);
    if(!dose)return;
    directOpened.current=true;
    setSelectedDose({...dose});setNonTakeMode(initialIntent==='ignored');
    setAdjusting(!canUsePlanned(dose));setCustomTakenAt(getDefaultCustomValue(dose));
  },[isOpen,authorityPending,initialDoseKey,initialIntent,doses]);
  const handleStockBatch = async () => {
    if (existeProcessamento || resolutionLock.current || !stockSelected.length) return;
    const targets=stockTargets.filter(dose=>stockSelected.includes(homeReviewKey(dose.review)));
    if(!targets.length)return;
    resolutionLock.current = true;
    setIsProcessingAll(true); setBatchError("");
    const successful=new Set<string>(),failures:string[]=[];
    try {
      for (const dose of targets) {
        try {
          await onResolveDose(dose, {kind:"ignored", motivo:"sem_estoque",requireKnownEmptyStock:true});
          resolvedKeysRef.current.add(pendingDoseKey(dose));
          successful.add(homeReviewKey(dose.review));
          setResolvedInSession(value => value + 1);
        } catch(error){failures.push(`${dose.nome} · ${dose.horario}: ${error instanceof Error?error.message:"Registro não concluído."}`);}
      }
      setStockTargets(rows=>rows.filter(row=>!successful.has(homeReviewKey(row.review))));
      setStockSelected(keys=>keys.filter(key=>!successful.has(key)));
      setBatchDetails(failures);
      if(failures.length)setBatchError(`${successful.size} de ${targets.length} faltas registradas. Confira as pendências restantes.`);
      else setStockConfirmationOpen(false);
    } finally { resolutionLock.current = false; setIsProcessingAll(false); }
  };

  if (
    !isOpen
  ) {
    return null;
  }

  const handleClose =
    () => {
      if (
        saving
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

  const handleResolveAll = async (resolution: Extract<PendingDoseResolution,{kind:'scheduled'}>) => {
    if(existeProcessamento||resolutionLock.current||!batchSelected.length)return;
    const targets=bulkTargets.filter(dose=>batchSelected.includes(homeReviewKey(dose.review)));
    if(!targets.length)return;
    resolutionLock.current=true;setIsProcessingAll(true);setBatchError('');setBatchDetails([]);setOccurrenceErrors({});
    const failures:string[]=[],errors:Record<string,string>={},successful=new Set<string>();
    try{
      for(const target of targets){
        const key=homeReviewKey(target.review);
        try{
          const dose=liveDosesRef.current.find(row=>homeReviewKey(row.review)===key);
          if(!dose)throw Error('A pendência mudou. Abra a revisão atual.');
          const confirmation=prepareHomeDoseConfirmation(dose.review,batchDraft(dose),dose.diaLabel==='Anterior',true);
          // Only the canonical transaction may decide whether the current count can be debited.
          // A stale preview must not override that transaction or create a stock cycle.
          const actual=batchTimes[key];
          const event:PendingDoseResolution=actual?{kind:'custom',takenAtLocal:actual}:resolution;
          await onResolveDose(dose,{...event,confirmation,requireRegisteredStock:confirmation.adjustStock});
          successful.add(key);resolvedKeysRef.current.add(pendingDoseKey(dose));
          setResolvedInSession(value=>value+1);
        }catch(error){const message=error instanceof Error?error.message:'Registro não concluído.';errors[key]=message;failures.push(doseLabel(target)+': '+message);}
      }
    }finally{resolutionLock.current=false;setIsProcessingAll(false);}
    setBulkTargets(rows=>rows.filter(row=>!successful.has(homeReviewKey(row.review))));
    setBatchSelected(keys=>keys.filter(key=>!successful.has(key)));
    setBatchDetails(failures);setOccurrenceErrors(errors);
    setBatchError(successful.size+' de '+targets.length+' doses registradas.'+(failures.length?' Confira as ocorrências não registradas.':''));
    if(successful.size===bulkTargets.length)setBulkResolutionOpen(false);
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

      setCustomTakenAt(
        getDefaultCustomValue(
          dose
        )
      );

      setCustomTimeOpen(
        false
      );
    };

  const handleResolve =
    async (
      resolution:
        PendingDoseResolution,
      options?: {planned?:boolean;withoutStock?:boolean}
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
            liveDose.review,{...draft,noStock:options?.withoutStock||draft.noStock},resolvedDose.diaLabel==='Anterior',false
          );
          // Only the transaction can confirm the current stock basis and balance.
          await onResolveDose(liveDose,{...resolution,confirmation,requireRegisteredStock:confirmation.adjustStock});
        }
      }catch(e) {
        setBatchDetails([e instanceof Error ? e.message : "Salvamento interrompido."]);
        setBatchError(resolution.kind==='ignored'?'Não tomada não registrada. Sua seleção foi preservada.':'Dose não registrada. Seus dados foram preservados; veja o motivo abaixo.');
        setAdjusting(true);
        return;
      }
      finally { resolutionLock.current = false;setIndividualSaving(false); }

      setResolvedInSession(value => value + 1);
      resolvedKeysRef.current.add(pendingDoseKey(resolvedDose));
      const next = nextPendingDose(
        resolvedDose,
        doses.filter(dose => !resolvedKeysRef.current.has(pendingDoseKey(dose)))
      );
      setSelectedDose(next ? {...next} : null);setNonTakeMode(false);
      setDefaultNotice("");
      setAdjusting(Boolean(next&&!canUsePlanned(next)));
      setBatchDetails([]);
      if (next) setCustomTakenAt(getDefaultCustomValue(next));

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
        onKeyDown={event => {
          if (event.key !== "Tab" || !event.currentTarget.contains(event.target as Node)) return;
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]')).filter(x=>x.getClientRects().length);
          const first=items[0], last=items[items.length-1];
          if (!first) {event.preventDefault(); return;}
          if (event.shiftKey && (document.activeElement===first || document.activeElement===event.currentTarget)) {event.preventDefault();last.focus();}
          else if (!event.shiftKey && (document.activeElement===last || document.activeElement===event.currentTarget)) {event.preventDefault();first.focus();}
        }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pending-doses-title"
        aria-describedby="pending-doses-description"
        initial={{
          opacity:
            0,

          y:
            50,

          scale:
            0.96,
        }}
        animate={{
          opacity:
            1,

          y:
            0,

          scale:
            1,
        }}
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
            {!selectedDose&&<div className="mb-1.5 flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-coral/10 text-coral">
                <Clock3
                  size={
                    16
                  }
                />
              </div>

              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-coral">
                Rotina pendente
              </p>
            </div>}

            <h3
              id="pending-doses-title"
              className="font-display text-lg font-bold text-ink-primary"
            >
              {selectedDose?(nonTakeMode?"Registrar não tomada":"Confirmar dose"):"Doses para revisar"}
            </h3>

            <p
              id="pending-doses-description"
              className="mt-1 text-xs leading-relaxed text-ink-muted"
            >
              {authorityPending?"Aguarde a confirmação da autoridade para revisar doses.":selectedDose?"Confirme somente o que aconteceu.":remainingDoses.length ===
              0
                ? "Nenhuma dose precisa de revisão agora."
                : `${remainingDoses.length} ${
                    remainingDoses.length ===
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

        {!selectedDose && remainingDoses.length > 0 && <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-surface-border/60 bg-void/25" aria-label="Resumo das doses pendentes">
          <div className="px-3 py-2"><strong className="block font-mono text-base text-ink-primary">{remainingDoses.length}</strong><span className="text-[8px] font-bold uppercase tracking-wider text-ink-faint">Revisar</span></div>
          <div className="border-x border-surface-border/50 px-3 py-2"><strong className="block font-mono text-base text-coral">{dosesOntem}</strong><span className="text-[8px] font-bold uppercase tracking-wider text-ink-faint">Anteriores</span></div>
          <div className="px-3 py-2"><strong className={`block font-mono text-base ${unavailableDoses.length ? "text-amber-300" : "text-emerald-300"}`}>{unavailableDoses.length}</strong><span className="text-[8px] font-bold uppercase tracking-wider text-ink-faint">Sem saldo</span></div>
        </div>}

        {!selectedDose && sameTimeGroups.length > 0 && <div aria-label="Medicamentos com o mesmo horário pendente" className="space-y-1.5 rounded-xl border border-ice/15 bg-ice/[.035] px-3 py-2.5">
          <p className="text-[9px] font-bold uppercase tracking-[.12em] text-ice">Horários compartilhados · registros separados</p>
          {sameTimeGroups.slice(0, 3).map(group => <div key={`${group.day}-${group.time}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[10px]">
            <strong className="text-ink-primary">{group.dayLabel} · {group.time} · {group.medications} medicamentos</strong>
            <span className="min-w-0 text-ink-muted">{group.medicationNames.join(" · ")}</span>
          </div>)}
          <p className="text-[10px] leading-relaxed text-ink-muted">Cada medicamento é revisado individualmente. Nenhuma tomada é registrada ao abrir este painel.</p>
        </div>}

        {resolvedInSession > 0 && <p role="status" aria-live="polite" className="rounded-xl border border-emerald-400/20 bg-emerald-400/[.055] px-3 py-2 text-[10px] text-emerald-200"><CheckCircle2 size={13} className="mr-1.5 inline"/>{resolvedInSession} {resolvedInSession===1?"dose revisada":"doses revisadas"} nesta sessão. A lista acompanha os registros salvos.</p>}

        {authorityPending && <div role="status" aria-live="polite" className="rounded-xl border border-surface-border bg-surface-raised p-3 text-xs text-ink-secondary">{authorityUnavailable?"Sessão indisponível. Nenhuma gravação liberada até nova conferência.":"Conferindo autoridade de gravação…"} {authorityUnavailable&&<button type="button" className="ml-2 min-h-11 text-ice" onClick={()=>window.dispatchEvent(new Event("vault:macro02-device"))}>Tentar novamente</button>}</div>}
        {saving && <p role="status" aria-live="polite" className="flex min-h-10 items-center gap-2 rounded-xl border border-ice/15 bg-ice/[.05] px-3 text-[10px] text-ice"><Loader2 size={14} className="animate-spin"/>Salvando sem duplicar dose ou estoque…</p>}

        {batchError && !bulkResolutionOpen && <div className="rounded-xl border border-amber-400/25 px-3 py-2 text-xs text-ink-primary">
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
                      className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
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

                  <p className="mt-1 font-mono text-[10px] text-ink-muted">
                    Programada para {selectedDose.data.split("-").reverse().join("/")} às {selectedDose.horario}
                  </p>
                  {typeof selectedDose.review.stockRow?.estoque_quantidade==='number'&&Number.isFinite(selectedDose.review.stockRow.estoque_quantidade)&&<p className="mt-1 text-xs text-ink-muted">Estoque registrado: {selectedDose.review.stockRow.estoque_quantidade.toLocaleString('pt-BR')} {selectedDose.review.stockRow.estoque_unidade_medida||"(unidade não informada)"}</p>}
                </div>
              </div>
            </div>

            {nonTakeMode?<div className="space-y-2" aria-label="Revisão de não tomada">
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
            {selectedDose.stockUnavailable && <div className="flex items-start gap-3 rounded-2xl border border-amber-400/20 bg-amber-400/[.055] p-3"><PackageX size={18} className="mt-0.5 shrink-0 text-amber-300"/><div className="min-w-0"><p className="text-xs font-semibold text-amber-100">Estoque cadastrado zerado</p><p className="mt-1 text-[10px] leading-relaxed text-ink-muted">Escolha “faltou medicamento” se você não tomou. Se tomou, registre normalmente e depois confira o estoque.</p><a className="mt-1.5 inline-flex min-h-9 items-center py-2 text-xs font-semibold text-sky-300" href={withReturnTarget(`/saude/medicamentos/detalhes?id=${encodeURIComponent(selectedDose.medicamentoId)}#medicamento-estoque`,returnTo)}>Atualizar estoque <ChevronRight size={13}/></a></div></div>}
            <div className="space-y-3">
              {selectedDose.stockUnavailable && <button type="button" disabled={existeProcessamento} onClick={()=>void handleResolve({kind:"ignored",motivo:"sem_estoque",requireKnownEmptyStock:true})} className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3 text-left disabled:opacity-50"><PackageX size={19} className="shrink-0 text-amber-300"/><span><span className="block text-sm font-semibold">Não tomei por falta</span><span className="mt-0.5 block text-[10px] text-ink-muted">Registra o motivo sem alterar o estoque.</span></span></button>}
              {selectedDose.stockUnavailable&&<button type="button" disabled={existeProcessamento} onClick={()=>void handleResolve({kind:"scheduled"},{planned:!adjusting,withoutStock:true})} className="min-h-11 w-full rounded-xl border border-amber-400/30 px-3 text-left text-sm font-semibold">Tomei sem saldo · {selectedDose.horario}</button>}
              <button
                type="button"
                disabled={existeProcessamento||(!adjusting&&!canUsePlanned(selectedDose))}
                onClick={()=>void handleResolve({kind:"scheduled"},{planned:!adjusting})}
                className="flex w-full items-center gap-3 rounded-2xl border border-surface-border bg-surface-raised p-3.5 text-left active:scale-[0.99] disabled:opacity-50"
              >
                <CheckCircle2
                  size={
                    18
                  }
                  className="shrink-0 text-ink-secondary"
                />

                <span>
                  <span className="block text-sm font-semibold text-ink-primary">
                    {adjusting?"Tomei no horário programado":"Tomei conforme o planejado"} ({" "}
                    {
                      selectedDose.horario
                    }
                    )
                  </span>

                  <span className="mt-0.5 block text-[10px] text-ink-muted">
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

                    <span className="mt-0.5 block text-[10px] text-ink-muted">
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

                  <span className="mt-0.5 block text-[10px] text-ink-muted">
                    Informe quando a dose realmente foi tomada.
                  </span>
                </span>
              </button>

              {customTimeOpen && (
                <div className="rounded-2xl border border-ice/20 bg-ice/5 p-3.5">
                  <label className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
                    Data e hora reais
                  </label>

                  <HealthDateTimePicker value={customTakenAt} onChange={setCustomTakenAt} disabled={existeProcessamento} max={new Date().getFullYear()+"-"+String(new Date().getMonth()+1).padStart(2,"0")+"-"+String(new Date().getDate()).padStart(2,"0")+"T23:59"} className="mt-2" />

                  <button
                    type="button"
                    disabled={
                      existeProcessamento ||
                      !customTakenAt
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

              <button type="button" disabled={existeProcessamento} onClick={()=>{setNonTakeMode(true);setCustomTimeOpen(false);}} className="min-h-11 w-full rounded-xl border border-coral/25 text-sm font-semibold text-coral">Não tomei / Ignorar</button>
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
            <div className="space-y-2">
              {remainingDoses.length ===
              0 ? (authorityPending ? null : (
                <div className="rounded-[22px] border border-emerald-400/20 bg-emerald-400/5 px-4 py-6 text-center">
                  <CheckCircle2
                    size={
                      24
                    }
                    className="mx-auto text-emerald-400"
                  />

                  <p className="mt-2 text-sm font-semibold text-ink-primary">
                    Tudo em dia
                  </p>
                </div>
              )) : doseGroups.map(group => <section key={group.key} aria-labelledby={`pending-group-${group.key}`}>
                <div className="mb-1.5 flex items-end justify-between px-1"><h4 id={`pending-group-${group.key}`} className="text-[10px] font-bold uppercase tracking-[.14em] text-ink-muted">{group.label}</h4><span className="text-[9px] text-ink-faint">{group.doses.length} {group.doses.length===1?"dose":"doses"}</span></div>
                <div className="overflow-hidden rounded-xl border border-surface-border/55 bg-surface-raised/60">{group.doses.map(
                  (
                    dose
                  ) => {
                    const processingKey =
                      pendingDoseKey(
                        dose
                      );

                    const isProcessing =
                      isProcessingDose ===
                      processingKey;

                    return (
                      <button
                        type="button"
                        key={
                          processingKey
                        }
                        onClick={
                          () =>
                            handleSelectDose(
                              dose
                            )
                        }
                        disabled={
                          existeProcessamento
                        }
                        className={`flex min-h-[58px] w-full items-center justify-between gap-3 border-b border-surface-border/45 px-3 py-2.5 text-left last:border-b-0 active:bg-white/[.025] disabled:opacity-55 ${dose.stockUnavailable ? "bg-amber-400/[.035]" : ""}`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-surface-border/60 bg-void/55">
                            <MedicationFormatIcon
                              formato={dose.formato}
                              cores={dose.cores}
                              size={22}
                            />
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="break-words text-sm font-semibold text-ink-primary">
                                {
                                  dose.nome
                                }
                              </p>

                            </div>

                            <p className="mt-1 text-xs text-ink-muted">
                              {
                                dose.horario
                              }
                              {dose.stockUnavailable && <span className="ml-2 inline-flex items-center gap-1 text-[10px] font-medium text-amber-300"><PackageX size={11}/> Estoque zerado</span>}
                            </p>
                          </div>
                        </div>

                        {isProcessing ? (
                          <Loader2
                            size={
                              15
                            }
                            className="shrink-0 animate-spin text-ice"
                          />
                        ) : (
                          <ChevronRight
                            size={
                              15
                            }
                            className="shrink-0 text-ink-faint"
                          />
                        )}
                      </button>
                    );
                  }
                )}</div>
              </section>)}
            </div>

            {unavailableDoses.length > 0 && <div className="rounded-xl border border-amber-400/20 bg-amber-400/[.04] px-3 py-2.5">
              <div className="flex items-center justify-between gap-3"><div className="min-w-0"><div className="flex items-center gap-2 text-xs font-semibold text-amber-100"><PackageX size={15}/>{unavailableDoses.length} {unavailableDoses.length===1?"dose com estoque zerado":"doses com estoque zerado"}</div><p className="mt-1 text-[10px] leading-relaxed text-ink-muted">Saldo zerado não prova que a dose não foi tomada.</p></div>{!stockConfirmationOpen&&<button type="button" disabled={existeProcessamento} onClick={()=>{setStockTargets(unavailableDoses.filter(dose=>!resolvedKeysRef.current.has(pendingDoseKey(dose))));setStockSelected([]);setStockConfirmationOpen(true);}} className="min-h-10 shrink-0 rounded-xl border border-amber-400/20 px-3 text-[10px] font-semibold text-amber-200">Resolver faltas</button>}</div>
              {stockConfirmationOpen && <div className="mt-2 border-t border-amber-400/15 pt-2.5"><p className="text-xs leading-relaxed">Saldo zerado não comprova que você deixou de tomar. Selecione somente as doses que de fato não tomou por falta de medicamento.</p><div className="mt-2 space-y-1">{stockTargets.map(dose=>{const key=homeReviewKey(dose.review);return <label key={key} className="flex min-h-11 items-center gap-3 rounded-xl border border-surface-border p-2 text-xs"><input type="checkbox" className="h-5 w-5 accent-amber-300" disabled={existeProcessamento} checked={stockSelected.includes(key)} onChange={event=>setStockSelected(keys=>event.target.checked?[...keys,key]:keys.filter(k=>k!==key))}/><span>{dose.nome} · {dose.diaLabel} · {dose.horario}</span></label>;})}</div><div className="mt-2 flex gap-2"><button type="button" disabled={existeProcessamento||!stockSelected.length} onClick={()=>void handleStockBatch()} className="min-h-10 flex-1 rounded-xl bg-amber-200 px-3 text-xs font-bold text-void disabled:opacity-50">{isProcessingAll ? "Salvando…" : "Confirmar falta"}</button><button type="button" disabled={existeProcessamento} onClick={()=>setStockConfirmationOpen(false)} className="min-h-10 rounded-xl border border-surface-border px-3 text-xs">Cancelar</button></div></div>}
            </div>}
            {remainingDoses.length > 1 && (
              <div className="rounded-2xl border border-surface-border bg-surface-raised p-3">
                <p className="text-xs font-bold text-ink-primary">
                  Revisar várias doses
                </p>
                <p className="mt-1 text-[10px] leading-relaxed text-ink-muted">
                  Selecione apenas as tomadas que realmente aconteceram e confira suas quantidades e horários.
                </p>
                {!bulkResolutionOpen && <button
                  type="button"
                  onClick={() => {
                  trigger("vibrate");
                  const keys=new Set(remainingDoses.map(dose=>homeReviewKey(dose.review)));
                  setBulkTargets(remainingDoses.map(dose=>({...dose})));setBatchSelected(old=>old.filter(key=>keys.has(key)));setBatchTimes(old=>Object.fromEntries(Object.entries(old).filter(([key])=>keys.has(key))));
                  setBulkResolutionOpen(true);
                }}
                  disabled={existeProcessamento}
                  className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-ice px-4 py-3 text-xs font-bold text-void active:scale-[0.98] disabled:opacity-50"
                >
                  {isProcessingAll ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
                  {isProcessingAll ? "Registrando com segurança..." : `Revisar tomadas (${remainingDoses.length})`}
                </button>}

            {bulkResolutionOpen && bulkTargets.length > 0 && (
              <div className="rounded-[22px] border border-ice/20 bg-ice/5 p-3.5">
                <p className="text-sm font-semibold text-ink-primary">
                  Conferir tomadas
                </p>
                <p className="mt-1 text-[10px] leading-relaxed text-ink-muted">
                  Selecione as ocorrências realmente tomadas. Confira quantidade, horário e movimentação de estoque de cada uma antes de confirmar.
                </p>

                <div className="mt-3 space-y-2">
                  {Array.from(new Set(bulkTargets.map(configurationKey))).map(groupKey=>{
                    const group=bulkTargets.filter(dose=>configurationKey(dose)===groupKey);
                    const first=group[0],draft=batchDraft(first),known=readDoseUnit(first.review.expected??{});
                    return <section key={groupKey} className="space-y-3 rounded-2xl bg-surface-raised p-3">
                      <div className="flex items-center gap-3"><div className="grid size-11 shrink-0 place-items-center rounded-xl border border-surface-border bg-surface"><MedicationFormatIcon formato={first.formato} cores={first.cores} size={24}/></div><div className="min-w-0"><h4 className="break-words font-semibold text-ink-primary">{first.nome}</h4><p className="text-xs text-ink-muted">{group.length} ocorrências · configuração compatível</p></div></div>
                      {known.state==='known'?<p className="text-xs text-ink-secondary">Unidade: {historicalDoseUnitLabel(known.fields)}</p>:<DoseHistoricalUnitField value={{code:draft.code,customLabel:draft.customLabel}} onChange={v=>patchConfiguration(first,{...v,unitReviewed:true})} disabled={existeProcessamento}/>}
                      {homeDoseDefaultKey(first.review)&&<div className="flex flex-wrap gap-2">
                        {(known.state==='known'||(draft.unitReviewed&&draft.code))&&<button type="button" disabled={existeProcessamento} onClick={()=>saveGroupPreference(first)} className="min-h-11 rounded-xl border border-surface-border px-3 text-xs text-ice">Salvar unidade padrão</button>}
                        {(canonicalHomeDoseDefault(first.review)||(first.review.habitual===undefined&&typeof window!=='undefined'&&readHomeDoseDefault(first.review,window.localStorage)))&&<button type="button" disabled={existeProcessamento} onClick={()=>saveGroupPreference(first,true)} className="min-h-11 px-2 text-xs text-ink-muted">Remover padrão</button>}
                        {groupNotice[groupKey]&&<p role="status" className="w-full text-xs text-ink-muted">{groupNotice[groupKey]}</p>}
                      </div>}
                      <button type="button" disabled={existeProcessamento||!group.some(d=>batchSelected.includes(homeReviewKey(d.review))&&d.review.suggestedQuantity!==null&&!batchDraft(d).quantity.trim())} onClick={()=>setReviewDrafts(old=>({...old,...applySelectedHomeQuantities(group.map(d=>d.review),batchSelected,review=>old[homeReviewKey(review)]??preferredHomeDoseDraft(review,window.localStorage))}))} className="min-h-11 w-full rounded-xl border border-surface-border px-3 text-xs font-medium text-ice disabled:opacity-40">Preencher previstas nas selecionadas</button>
                      {group.map(dose=>{
                        const key=homeReviewKey(dose.review),d=batchDraft(dose),issue=batchStockIssue(dose),selected=batchSelected.includes(key);
                        return <div key={key} className="space-y-2 border-t border-surface-border/60 pt-3">
                          <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" checked={selected} disabled={existeProcessamento||!!dose.review.blocked} onChange={e=>setBatchSelected(keys=>e.target.checked?[...keys,key]:keys.filter(k=>k!==key))}/><span>{dateLabel(dose)} · {dose.horario}</span></label>
                          <div className="flex items-end gap-2"><label className="min-w-0 flex-1 text-xs text-ink-secondary">Quantidade real<input inputMode="decimal" value={d.quantity} disabled={existeProcessamento} onChange={e=>patchDraft(dose,{quantity:e.target.value})} className="mt-1 block min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3 text-base"/></label>{dose.review.suggestedQuantity!==null&&<button type="button" disabled={existeProcessamento} onClick={()=>patchDraft(dose,{quantity:String(dose.review.suggestedQuantity)})} className="min-h-11 rounded-xl border border-surface-border px-3 text-xs text-ice">Usar prevista</button>}</div>
                          <button type="button" disabled={existeProcessamento} data-vault-dose-secondary-action="custom-time" onClick={()=>setBatchTimeEditor(k=>k===key?null:key)} className="min-h-10 text-xs text-ice">Horário real: {batchTimes[key]?.replace('T',' ')??dateLabel(dose)+' '+dose.horario} · ajustar</button>
                          {batchTimeEditor===key&&<HealthDateTimePicker value={batchTimes[key]??getDefaultCustomValue(dose)} onChange={value=>setBatchTimes(times=>({...times,[key]:value}))} disabled={existeProcessamento}/>}
                          {dose.diaLabel!=='Anterior'&&<label className="flex min-h-11 items-center gap-2 text-xs text-ink-secondary"><input type="checkbox" checked={d.noStock} disabled={existeProcessamento} onChange={e=>patchDraft(dose,{noStock:e.target.checked})}/>Registrar só no histórico (sem debitar estoque)</label>}
                          {selected&&issue&&<p role="status" className="text-xs text-amber-200">{issue}</p>}
                          {occurrenceErrors[key]&&<p role="alert" className="rounded-lg border border-coral/25 px-2 py-1.5 text-xs text-coral">{occurrenceErrors[key]}</p>}
                          {dose.diaLabel==='Anterior'&&<p className="text-xs text-ink-muted">Revisão histórica sem alterar o saldo atual.</p>}
                        </div>;
                      })}
                    </section>;
                  })}
                  {batchError&&<div role="status" aria-live="polite" className="rounded-xl border border-surface-border bg-surface-raised p-3 text-sm text-ink-primary">
                    <p>{batchError}</p>
                    {batchDetails.length>0&&<p className="mt-1 text-xs text-ink-muted">Os motivos estão junto às ocorrências não registradas. Ajuste apenas o que aconteceu de fato.</p>}
                  </div>}
                  <button type="button" data-vault-dose-primary-action="scheduled" disabled={existeProcessamento||!batchSelected.length} onClick={()=>void handleResolveAll({kind:'scheduled'})} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ice px-3 font-semibold text-void disabled:opacity-50">{isProcessingAll?<Loader2 size={18} className="animate-spin"/>:<CheckCircle2 size={18}/>} Confirmar selecionadas ({batchSelected.length})</button>

                  <button
                    type="button"
                    disabled={existeProcessamento}
                    onClick={() => {
                      trigger("vibrate");
                      setBulkResolutionOpen(false);
                    }}
                    className="min-h-11 w-full rounded-xl border border-surface-border bg-transparent px-3 py-2.5 text-xs font-semibold text-ink-secondary disabled:opacity-50"
                  >
                    Revisar individualmente
                  </button>
                </div>
              </div>
            )}
              </div>
            )}

            <button
              type="button"
              onClick={handleExpand}
              disabled={existeProcessamento}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-surface-raised p-3.5 text-xs font-semibold text-ink-primary active:scale-95 disabled:opacity-50"
            >
              Abrir cronograma completo
              <ChevronRight size={14} />
            </button>

            {doses.length >
              1 && (
              <p className="text-center text-[9px] leading-relaxed text-ink-faint">
                O lote preserva dia e horário programados. Use a revisão individual quando o horário real tiver sido diferente.
              </p>
            )}
          </>
        )}
      </motion.div>
    </div>
  );
}

export function PendingDosesModal(props:PendingDosesModalProps){
 const mode=useMacro02ModeR5(props.isOpen);
 const {user}=useAuth(),{activePersonId}=useActivePersonId();
 const scope=user?.id&&activePersonId?JSON.stringify([user.id,activePersonId]):null;
 const premiumOwner=useRef<string|null>(null);
 if(!props.isOpen){premiumOwner.current=null;return null;}
 if(mode==='premium')premiumOwner.current=scope;
 else if((mode!=='checking'&&mode!=='unavailable')||premiumOwner.current!==scope)premiumOwner.current=null;
 if(scope&&(mode==='premium'||((mode==='checking'||mode==='unavailable')&&premiumOwner.current===scope)))return <PremiumPendingDosesModal key={scope} {...props} authorityPending={props.authorityPending||mode==='checking'||mode==='unavailable'} authorityUnavailable={props.authorityUnavailable||mode==='unavailable'}/>;
 if(mode==='hold'||mode==='checking'||mode==='unavailable'||props.authorityPending)return <Macro02AuthorityHoldR5 checking={mode==='checking'||(props.authorityPending&&!props.authorityUnavailable&&mode!=='hold')} unavailable={mode==='unavailable'||props.authorityUnavailable} onClose={props.onClose}/>;
 return <DormantPendingDosesModal {...props} onResolveDose={async(dose,resolution)=>{
  const matches=props.doses.filter(x=>x.data===dose.data&&x.horario===dose.horario&&x.medicamentoId===dose.medicamentoId);
  if(matches.length!==1)throw Error('Ocorrência ambígua; confira novamente.');
  await props.onResolveDose(matches[0],resolution.kind==='ignored'&&resolution.motivo==='sem_estoque'?{...resolution,requireKnownEmptyStock:true}:resolution);
 }}/>;
}
