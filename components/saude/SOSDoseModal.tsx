// components/saude/SOSDoseModal.tsx
"use client";
import {administrationFeedback,operationFeedback} from "@/lib/user-operation-feedback";
import {administrationReview,rememberConfirmedAdministrationUnit,resolveRecognizedAdministrationUnit,preferredNewAdministrationDraft,compatibleNewDoseQuantity,previewNewAdministrationStock} from "@/lib/dose-premium/home-review";
import { RecognizedUnitCard } from "@/components/hoje/RecognizedUnitCard";
import {AdministrationStockSetup} from "@/components/hoje/AdministrationStockSetup";
import {DormantSOSDoseModal} from "@/components/saude/DormantSOSDoseModal";
import {useMacro02ModeR5} from "@/hooks/useMacro02ModeR5";
import {Macro02AuthorityHoldR5} from "@/components/saude/Macro02AuthorityHoldR5";
import { useAuth } from "@/hooks/useAuth";
import { DoseHistoricalUnitField, unitDraftSnapshot, type UnitDraft } from "@/components/hoje/DoseHistoricalUnitField";
import { quickAdministrationInstant } from "@/lib/dose-premium/review-intent";
import { assessDoseQuantitySafety } from "@/lib/health-intelligence/dose-quantity-safety";
import { cycleIdentity, explicitStockUnit } from "@/lib/dose-premium/stock-cycle";
import { ConfirmationModal } from "@/components/ConfirmationModal";
import { DOSE_UNITS, readDoseUnit } from "@/lib/dose-premium/historical-unit";
import { HealthTimePicker } from "@/components/saude/HealthTimePicker";
import { CustomDatePicker } from "@/components/DatePicker";
import { BottomSheet } from "@/components/ui/BottomSheet";

import { useState, useMemo, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { medicationStockCountHref, medicationStockReviewHref } from "@/lib/health-intelligence/medication-restock-navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  Plus,
  Minus,
  CalendarClock,
  PackageCheck,
  SlidersHorizontal,
  ChevronDown,
  Check,
  PhoneCall,
  ChevronRight,
} from "lucide-react";
import { useMedicamentos } from "@/hooks/useMedicamentos";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { useHapticFeedback } from "@/lib/haptics";
import { useToast } from "@/components/ToastProvider";
import {doseLogsRepository} from "@/lib/repositories/doseLogs";
import {getLocalTodayISO} from "@/lib/health-utils";
import type { Medicamento } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";

interface SOSDoseModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function PremiumSOSDoseModal({ isOpen, onClose }: SOSDoseModalProps) {
  const router = useRouter();
  const {user}=useAuth();
  const saveLock=useRef(false);
  const timeEdited=useRef(false);
  const { trigger } = useHapticFeedback();
  const { showToast } = useToast();
  const { medicamentos } = useMedicamentos();
  const { activePersonId } = useActivePersonId();
  const [isSubmitting,setIsSubmitting] = useState(false);
  const [quantityReview, setQuantityReview] = useState<string | null>(null);

  const [selectedMedId, setSelectedMedId] = useState<string | null>(null);
  const [isSelectOpen, setIsSelectOpen] = useState(false);
  const [hora, setHora] = useState<string>(
    new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false })
  );
  const [date,setDate]=useState(getLocalTodayISO);
  const [editingTime,setEditingTime]=useState(false);
  const [quantidade, setQuantidade] = useState("");
  const [unitDraft,setUnitDraft]=useState<UnitDraft>({code:null,customLabel:''});
  const [unitReviewed,setUnitReviewed]=useState(false);
  const [unitChoiceKey,setUnitChoiceKey]=useState('');
  const scopeKey=JSON.stringify([user?.id,activePersonId]);
  useEffect(()=>{setSelectedMedId(null);setIsSelectOpen(false);setUnitDraft({code:null,customLabel:''});setUnitReviewed(false);setAlertMessage(null);setQuantityReview(null);setObservacoes('');setQuantidade('');setUnitChoiceKey('');timeEdited.current=false;setEditingTime(false);setDate(getLocalTodayISO());},[scopeKey]);
  const [observacoes, setObservacoes] = useState("");
  const [alertMessage, setAlertMessage] = useState<string | null>(null);

  const sosMedicamentos = useMemo(() => {
    return (medicamentos || []).filter(
      (med: Medicamento) => Boolean(user?.id&&activePersonId&&med.user_id===user.id&&med.person_id===activePersonId&&(med.tipo_uso === "esporadico" || med.tipo_uso === "sos"))
    );
  }, [medicamentos,user?.id,activePersonId]);

  const selectedMed = sosMedicamentos.find((m) => m.id === selectedMedId) || null;
  const [setupBusy,setSetupBusy]=useState(false);
  const review=administrationReview(selectedMed,{user_id:user?.id??"",person_id:activePersonId??""});
  const preferred=preferredNewAdministrationDraft(review,typeof window==="undefined"?undefined:window.localStorage);
  const unitKey=JSON.stringify([scopeKey,selectedMedId,review.presentation]);
  const manualUnit=unitReviewed&&unitChoiceKey===unitKey;
  const effectiveUnit=manualUnit?unitDraft:preferred;
  const effectiveReviewed=manualUnit||preferred.unitReviewed;
  const recognizedUnit=selectedMed?resolveRecognizedAdministrationUnit(review,typeof window==="undefined"?undefined:window.localStorage):null;
  const unitDetailsRef=useRef<HTMLDetailsElement>(null);
  const previousContext=useRef("");
  useEffect(()=>{if(previousContext.current===unitKey)return;previousContext.current=unitKey;setUnitReviewed(false);setUnitChoiceKey("");const q=compatibleNewDoseQuantity(review,preferred.code);setQuantidade(q===null?"":String(q));},[unitKey]);
  const actualQuantity=Number(quantidade.trim().replace(",","."));
  const quantityStep=effectiveUnit.code==="ml"?0.1:effectiveUnit.code==="tablet"&&selectedMed?.estoque_unidade_por_dose!=null&&selectedMed.estoque_unidade_por_dose%1===0.5&&explicitStockUnit(selectedMed.estoque_unidade_medida)==="tablet"?0.5:1;
  const unitLabel=effectiveUnit.code==="custom"?effectiveUnit.customLabel:effectiveUnit.code?DOSE_UNITS[effectiveUnit.code][actualQuantity===1?0:1]:"Unidade a conferir";
  let previewUnit=null;try{if(effectiveReviewed)previewUnit=unitDraftSnapshot(effectiveUnit);}catch{/* incomplete voluntary unit */}
  const stockPreview=!timeEdited.current&&previewUnit?previewNewAdministrationStock(review,actualQuantity,previewUnit,new Date().toISOString()):null;
  const changeQuantity=(delta:number)=>{if(isSubmitting||setupBusy)return;trigger("vibrate");const n=Number((Math.max(0,actualQuantity||0)+delta).toFixed(6));setQuantidade(n>0?String(n):"");};

  const resetAndClose = () => {
    setSelectedMedId(null);
    setIsSelectOpen(false);
    timeEdited.current=false;
    setHora(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false }));
    setQuantidade("");
    setDate(getLocalTodayISO());setEditingTime(false);setUnitChoiceKey("");
    setUnitDraft({code:null,customLabel:""});setUnitReviewed(false);
    setObservacoes("");
    setAlertMessage(null);
    setQuantityReview(null);
    onClose();
  };

  const handleClose = () => { if (!saveLock.current&&!setupBusy) resetAndClose(); };

  const handleMedSelect = (medId: string) => {
    trigger("vibrate");
    setSelectedMedId(medId);
    const med=sosMedicamentos.find(m=>m.id===medId);
    const nextReview=administrationReview(med,{user_id:user?.id??"",person_id:activePersonId??""});
    const nextUnit=preferredNewAdministrationDraft(nextReview,typeof window==="undefined"?undefined:window.localStorage);
    const quantity=compatibleNewDoseQuantity(nextReview,nextUnit.code);
    setQuantidade(quantity===null?"":String(quantity));setUnitChoiceKey("");
    setUnitDraft({code:null,customLabel:""});setUnitReviewed(false);
    setIsSelectOpen(false);
    setAlertMessage(null);
    
  };

  const quantityContext = JSON.stringify([scopeKey, review.presentation, selectedMedId, quantidade, effectiveUnit.code, effectiveUnit.customLabel, date, hora, timeEdited.current]);
  const handleSubmit = async (confirmedContext?: string) => {
    if(saveLock.current||isSubmitting||setupBusy)return;
    if (!selectedMed) {
      trigger("error");
      showToast("Selecione um medicamento", "error");
      return;
    }

    const qtd = Number(quantidade.trim().replace(",","."));
    if(!Number.isFinite(qtd)||qtd<=0){showToast("Informe uma quantidade válida.","error");return;}
    if(!user?.id||!activePersonId||selectedMed.user_id!==user.id||selectedMed.person_id!==activePersonId){showToast("Confira a pessoa ativa.","error");return;}
    if(!effectiveReviewed){showToast("Confira a unidade realmente administrada.","error");return;}
    let unit, actualAt;
    const now = new Date();
    const actualDay = timeEdited.current ? date : [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    const writeHour = timeEdited.current ? hora : now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false });
    try {
      unit = unitDraftSnapshot(effectiveUnit);
      actualAt = quickAdministrationInstant(actualDay, writeHour, !timeEdited.current, now);
    } catch (error) {
      showToast(operationFeedback(error, "Confira a dose"), "error");
      return;
    }
    const code = unit.unidade_dose;
    const safety = assessDoseQuantitySafety({
      quantity: qtd,
      configuredQuantity: code && code === explicitStockUnit(selectedMed.estoque_unidade_medida) ? selectedMed.estoque_unidade_por_dose : null,
      unitLabel: code === "custom" ? unit.unidade_dose_rotulo ?? "unidade informada" : code ? DOSE_UNITS[code][1] : "unidade não informada",
    });
    if (safety.level !== "normal" && confirmedContext !== quantityContext) {
      setQuantityReview(quantityContext);
      trigger("vibrate");
      return;
    }

    saveLock.current=true;
    setIsSubmitting(true);
    try {
      const id=await doseLogsRepository.registrarTomadaAvulsa({
        personId:activePersonId,medicamentoId:selectedMed.id!,data:actualDay,horario:writeHour,
        quantidade:qtd,doseKind:"sos",motivo:observacoes.trim()||undefined,
        tomadoEm:actualAt,unit,adjustStock:true,automaticStock:true,
      });
      const saved=await doseLogsRepository.getById(id,activePersonId);
      if(!saved||saved.user_id!==user.id||saved.person_id!==activePersonId||
        saved.medicamento_id!==selectedMed.id||saved.data!==actualDay||saved.horario.slice(0,5)!==writeHour||
        saved.quantidade!==qtd||Date.parse(saved.tomado_em??"")!==Date.parse(actualAt)||
        JSON.stringify(readDoseUnit(saved).fields)!==JSON.stringify(readDoseUnit(unit).fields)){
        throw Error("Confira o histórico antes de repetir a tomada.");
      }
      try{rememberConfirmedAdministrationUnit(selectedMed,{user_id:user.id,person_id:activePersonId},unit,window.localStorage);}catch{/* optional memory */}
      const feedback=administrationFeedback(saved.estoque_movimento,saved.synced===true);
      trigger(feedback.tone==="success"?"success":"vibrate");
      showToast(feedback.message, feedback.tone, feedback.reviewStock ? 9000 : undefined, feedback.reviewStock ? {
        label: "Conciliar estoque",
        onClick: () => router.push(medicationStockReviewHref(selectedMed.id!, actualDay)),
      } : undefined,undefined,undefined,feedback.detailLines);
      resetAndClose();
    } catch(error){
      trigger("error");
      setAlertMessage(operationFeedback(error,"Não foi possível confirmar a dose",true));
    } finally {
      saveLock.current=false;
      setIsSubmitting(false);
    }
  };

  const handleEstoqueRedirect = () => {
    if (selectedMed) {
      router.push(`/saude/medicamentos/editar?id=${selectedMed.id}&intent=compra`);
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <BottomSheet isOpen={isOpen&&!isSelectOpen} compact hideFooterWhileTyping title="Dose SOS" onClose={handleClose} dismissible={!isSubmitting&&!setupBusy} footer={<Button variant="primary" fullWidth size="lg" onClick={()=>void handleSubmit()} disabled={isSubmitting||setupBusy||!selectedMed||!Number.isFinite(actualQuantity)||actualQuantity<=0}>{isSubmitting?"Salvando...":"Registrar dose SOS"}</Button>}>
            <div className="space-y-3">
              {/* Seleção de medicamento */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-primary">
                  Medicamento
                </label>
                <button
                  disabled={isSubmitting||setupBusy}
                  onClick={() => {
                    trigger("vibrate");
                    setIsSelectOpen(true);
                  }}
                  className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left"
                >
                  {selectedMed ? (
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-surface-border/60 bg-void/55">
                        <MedicationFormatIcon
                          formato={selectedMed.formato}
                          cores={selectedMed.cores}
                          size={22}
                        />
                      </span>
                      <span>
                        <span className="block font-medium text-ink-primary">
                          {selectedMed.nome}
                        </span>
                        <span className="block text-xs text-ink-muted">
                          {selectedMed.dosagem||"Dosagem não informada"}{selectedMed.forma_farmaceutica||selectedMed.formato?` · ${selectedMed.forma_farmaceutica||selectedMed.formato}`:""}
                        </span><span className="mt-1 flex flex-wrap items-center gap-1 text-xs text-emerald-300"><PackageCheck size={14}/>Estoque registrado · {typeof selectedMed.estoque_quantidade==="number"&&Number.isFinite(selectedMed.estoque_quantidade)?`${selectedMed.estoque_quantidade.toLocaleString("pt-BR")} ${selectedMed.estoque_unidade_medida||"unidade não informada"}`:"Não informado"}</span>
                      </span>
                    </span>
                  ) : (
                    <span className="text-ink-muted">Selecionar medicamento...</span>
                  )}
                  <ChevronRight size={16} className="text-ink-faint" />
                </button>
              </div>

              <section className="space-y-3 rounded-2xl border border-surface-border bg-surface-raised/40 p-3" aria-label="Quantidade e unidade da dose">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">Quantidade efetivamente administrada</p>
                <div className="flex items-center justify-between gap-2">
                  <button type="button" aria-label="Diminuir quantidade" disabled={isSubmitting||setupBusy||actualQuantity<=quantityStep} onClick={()=>changeQuantity(-quantityStep)} className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-surface-border bg-surface disabled:opacity-40"><Minus size={19}/></button>
                  <div className="min-w-0 flex-1 text-center"><input type="text" inputMode="decimal" aria-label="Quantidade realmente administrada" value={quantidade} disabled={isSubmitting||setupBusy} onChange={e=>{if(/^\d*(?:[.,]\d*)?$/.test(e.target.value))setQuantidade(e.target.value);}} placeholder="0" className="min-h-12 w-full min-w-0 rounded-lg bg-transparent px-1 text-center text-4xl font-bold tabular-nums text-ink-primary focus-visible:outline focus-visible:outline-ice"/><p className="break-words text-xs text-ink-muted">{unitLabel}</p></div>
                  <button type="button" aria-label="Aumentar quantidade" disabled={isSubmitting||setupBusy} onClick={()=>changeQuantity(quantityStep)} className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-surface-border bg-surface disabled:opacity-40"><Plus size={19}/></button>
                </div>
                <div className="border-t border-surface-border pt-3">
                  <button type="button" disabled={isSubmitting||setupBusy} onClick={()=>{trigger("vibrate");setEditingTime(v=>!v);}} aria-expanded={editingTime} className="flex min-h-11 w-full items-center gap-2 text-left"><CalendarClock size={19} className="shrink-0 text-ice"/><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink-primary">Data e horário</span><span className="block text-xs text-ink-muted">{timeEdited.current?date.split("-").reverse().join("/")+" · "+hora:"Agora · Editável"}</span></span><ChevronDown size={16} className="text-ink-muted"/></button>
                  {editingTime&&<div className="mt-2 grid gap-2 min-[360px]:grid-cols-2"><CustomDatePicker value={date} maxDate={getLocalTodayISO()} disabled={isSubmitting||setupBusy} onChange={v=>{timeEdited.current=true;setDate(v);}}/><HealthTimePicker ariaLabel="Horário da dose SOS" clearable={false} disabled={isSubmitting||setupBusy} value={hora} onChange={v=>{timeEdited.current=true;setHora(v);}}/><button type="button" className="min-h-11 text-xs font-semibold text-ice" onClick={()=>{timeEdited.current=false;setEditingTime(false);setDate(getLocalTodayISO());setHora(new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",hour12:false}));}}>Usar agora</button></div>}
                </div>
              </section>
              {recognizedUnit&&effectiveReviewed&&(
                <RecognizedUnitCard
                  unit={recognizedUnit.unit}
                  source={recognizedUnit.source}
                  disabled={isSubmitting||setupBusy}
                  onChangeRequest={()=>{
                    if(unitDetailsRef.current){
                      unitDetailsRef.current.open=true;
                      unitDetailsRef.current.scrollIntoView({behavior:"smooth",block:"nearest"});
                    }
                  }}
                />
              )}
              {selectedMed&&<details ref={unitDetailsRef} open={!effectiveReviewed||undefined} className="space-y-2 rounded-2xl border border-surface-border bg-surface-raised/40 p-3"><summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold text-ink-primary"><SlidersHorizontal size={17} className="shrink-0 text-ink-muted"/><span className="flex-1">Informações complementares<span className="block text-xs font-normal text-ink-muted">Unidade, motivo e estoque</span></span><ChevronDown size={16} className="text-ink-muted"/></summary>
                <DoseHistoricalUnitField compact reviewed={effectiveReviewed} value={effectiveUnit} onChange={v=>{if(effectiveUnit.code!==null&&(v.code!==effectiveUnit.code||v.customLabel!==effectiveUnit.customLabel))setQuantidade("");setUnitDraft(v);setUnitReviewed(true);setUnitChoiceKey(unitKey);setAlertMessage(null);}} disabled={isSubmitting||setupBusy}/>
                <AdministrationStockSetup key={unitKey} review={review} draft={effectiveUnit} reviewed={effectiveReviewed} disabled={isSubmitting} onBusy={setSetupBusy}/>
                <label className="block text-xs font-medium text-ink-muted">Motivo ou observações (opcional)<textarea rows={2} value={observacoes} onChange={e=>setObservacoes(e.target.value)} placeholder="Contexto deste registro" className="mt-1 w-full resize-none rounded-xl border border-surface-border bg-surface px-3 py-2 text-sm text-ink-primary"/></label>
              </details>}
              {selectedMed&&!stockPreview&&<p role="status" className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-3 py-2 text-xs text-ink-muted">{!cycleIdentity(selectedMed.estoque_ciclo_id)?"Sem previsão de baixa: contagem ainda não comprovada neste aparelho.":"Saldo após registro ainda não calculável com segurança. A confirmação verifica unidade, cronologia e saldo."} O fato pode ser registrado; a conferência fica em Informações complementares.</p>}
              {stockPreview&&<div role="status" className="flex items-center gap-3 rounded-2xl bg-emerald-400/10 p-3"><PackageCheck size={21} className="shrink-0 text-emerald-300"/><div><p className="text-xs text-ink-muted">Saldo previsto após registro</p><p className="font-bold text-emerald-300 tabular-nums">{Number(stockPreview.quantity.toFixed(6)).toLocaleString("pt-BR",{maximumFractionDigits:6})} {DOSE_UNITS[stockPreview.unit][stockPreview.quantity===1?0:1]}</p></div></div>}

              {/* Alerta de quantidade alta */}
              {alertMessage && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-coral/30 bg-coral/10 p-4 text-sm text-coral"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle size={18} className="shrink-0 mt-0.5" />
                    <p>{alertMessage}</p>
                  </div>
                  {alertMessage.includes("188") && (
                    <button
                      onClick={() => window.open("tel:188")}
                      className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-ice"
                    >
                      <PhoneCall size={14} /> Ligar CVV 188
                    </button>
                  )}
                </motion.div>
              )}

              {/* Estoque zerado */}
              {selectedMed&&typeof selectedMed.estoque_quantidade==='number'&&selectedMed.estoque_quantidade<=0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-coral/30 bg-coral/10 p-4 text-sm text-coral"
                >
                  <p>Saldo cadastrado zerado. Se você realmente tomou, confirme o fato; o estoque precisará de conferência.</p>
                  <button
                    onClick={handleEstoqueRedirect}
                    className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-ice"
                  >
                    <Plus size={14} /> Atualizar estoque
                  </button>
                </motion.div>
              )}

            </div>
          </BottomSheet>

          {/* Modal de seleção de medicamento */}
          <BottomSheet isOpen={isSelectOpen} compact title="Medicamentos SOS" onClose={()=>setIsSelectOpen(false)}>
                  <div className="max-h-[50vh] overflow-y-auto space-y-2">
                    {sosMedicamentos.length === 0 ? (
                      <div className="py-8 text-center text-sm text-ink-muted">
                        Nenhum medicamento SOS cadastrado.
                        <button
                          onClick={() => {
                            onClose();
                            router.push("/saude/medicamentos/novo?tipo=sos");
                          }}
                          className="mt-3 text-ice font-semibold"
                        >
                          Cadastrar agora
                        </button>
                      </div>
                    ) : (
                      sosMedicamentos.map((med) => {
                        const isSelected = med.id === selectedMedId;
                        return (
                          <button
                            key={med.id}
                            onClick={() => handleMedSelect(med.id!)}
                            className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.98] ${
                              isSelected
                                ? "border-ice bg-ice/10"
                                : "border-surface-border/50 bg-surface-raised hover:bg-surface-raised"
                            }`}
                          >
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-surface-border/60 bg-void/55">
                              <MedicationFormatIcon
                                formato={med.formato}
                                cores={med.cores}
                                size={24}
                              />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium text-ink-primary">
                                {med.nome}
                              </span>
                              <span className="block text-xs text-ink-muted">
                                {med.dosagem}
                              </span>
                            </span>
                            {isSelected && (
                              <Check size={16} className="text-ice shrink-0" />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
          </BottomSheet>
          <ConfirmationModal
            isOpen={quantityReview === quantityContext}
            onClose={() => setQuantityReview(null)}
            onConfirm={async () => {
              const confirmedContext = quantityReview;
              setQuantityReview(null);
              if (confirmedContext === quantityContext) await handleSubmit(confirmedContext);
            }}
            title="Conferir quantidade informada"
            message={`Você informou ${quantidade} na unidade selecionada, acima da referência cadastrada. Confira se essa foi a quantidade tomada.`}
            cancelLabel="Corrigir quantidade"
            confirmLabel="Confirmar que tomei"
            type="warning"
            aboveSheet
          />
        </>
      )}
    </AnimatePresence>
  );
}
export function SOSDoseModal(props:SOSDoseModalProps){const mode=useMacro02ModeR5(props.isOpen);if(!props.isOpen)return null;return mode==='premium'?<PremiumSOSDoseModal {...props}/>:mode==='legacy'?<DormantSOSDoseModal {...props}/>:<Macro02AuthorityHoldR5 checking={mode==='checking'} unavailable={mode==='unavailable'} onClose={props.onClose}/>;}
