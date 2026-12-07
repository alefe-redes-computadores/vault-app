// components/saude/SOSDoseModal.tsx
"use client";
import {administrationFeedback,operationFeedback} from "@/lib/user-operation-feedback";
import {administrationReview,preferredAdministrationDraft} from "@/lib/dose-premium/home-review";
import {AdministrationStockSetup} from "@/components/hoje/AdministrationStockSetup";
import {DormantSOSDoseModal} from "@/components/saude/DormantSOSDoseModal";
import {useMacro02ModeR5} from "@/hooks/useMacro02ModeR5";
import {Macro02AuthorityHoldR5} from "@/components/saude/Macro02AuthorityHoldR5";
import { useAuth } from "@/hooks/useAuth";
import { DoseHistoricalUnitField, unitDraftSnapshot, type UnitDraft } from "@/components/hoje/DoseHistoricalUnitField";
import { quickAdministrationInstant } from "@/lib/dose-premium/review-intent";
import { assessDoseQuantitySafety } from "@/lib/health-intelligence/dose-quantity-safety";
import { explicitStockUnit } from "@/lib/dose-premium/stock-cycle";
import { ConfirmationModal } from "@/components/ConfirmationModal";
import { DOSE_UNITS, readDoseUnit } from "@/lib/dose-premium/historical-unit";
import { HealthTimePicker } from "@/components/saude/HealthTimePicker";

import { useState, useMemo, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { medicationStockCountHref } from "@/lib/health-intelligence/medication-restock-navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  AlertTriangle,
  Clock,
  Plus,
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
  const [quantidade, setQuantidade] = useState("1");
  const [unitDraft,setUnitDraft]=useState<UnitDraft>({code:null,customLabel:''});
  const [unitReviewed,setUnitReviewed]=useState(false);
  const scopeKey=JSON.stringify([user?.id,activePersonId]);
  useEffect(()=>{setSelectedMedId(null);setIsSelectOpen(false);setUnitDraft({code:null,customLabel:''});setUnitReviewed(false);setAlertMessage(null);setObservacoes('');setQuantidade('1');},[scopeKey]);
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
  const preferred=preferredAdministrationDraft(review,typeof window==="undefined"?undefined:window.localStorage);
  const effectiveUnit=unitReviewed?unitDraft:preferred;
  const effectiveReviewed=unitReviewed||preferred.unitReviewed;

  const resetAndClose = () => {
    setSelectedMedId(null);
    setIsSelectOpen(false);
    timeEdited.current=false;
    setHora(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false }));
    setQuantidade("1");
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
    const quantity=med?.estoque_unidade_por_dose;
    setQuantidade(typeof quantity==="number"&&Number.isFinite(quantity)&&quantity>0?String(quantity):"");
    setUnitDraft({code:null,customLabel:""});setUnitReviewed(false);
    setIsSelectOpen(false);
    setAlertMessage(null);
    
  };

  const quantityContext = JSON.stringify([scopeKey, review.presentation, selectedMedId, quantidade, effectiveUnit.code, effectiveUnit.customLabel, hora, timeEdited.current]);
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
    const date = getLocalTodayISO();
    const writeHour = timeEdited.current ? hora : now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false });
    try {
      unit = unitDraftSnapshot(effectiveUnit);
      actualAt = quickAdministrationInstant(date, writeHour, !timeEdited.current, now);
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
        personId:activePersonId,medicamentoId:selectedMed.id!,data:date,horario:writeHour,
        quantidade:qtd,doseKind:"sos",motivo:observacoes.trim()||undefined,
        tomadoEm:actualAt,unit,adjustStock:true,automaticStock:true,
      });
      const saved=await doseLogsRepository.getById(id,activePersonId);
      if(!saved||saved.user_id!==user.id||saved.person_id!==activePersonId||
        saved.medicamento_id!==selectedMed.id||saved.data!==date||saved.horario.slice(0,5)!==writeHour||
        saved.quantidade!==qtd||Date.parse(saved.tomado_em??"")!==Date.parse(actualAt)||
        JSON.stringify(readDoseUnit(saved).fields)!==JSON.stringify(readDoseUnit(unit).fields)){
        throw Error("Confira o histórico antes de repetir a tomada.");
      }
      const feedback=administrationFeedback(saved.estoque_movimento,saved.synced===true);
      trigger(feedback.tone==="success"?"success":"vibrate");
      showToast(feedback.message, feedback.tone, feedback.reviewStock ? 9000 : undefined, feedback.reviewStock ? {
        label: "Conferir estoque",
        onClick: () => router.push(medicationStockCountHref(selectedMed.id!, `/saude/medicamentos/detalhes?id=${encodeURIComponent(selectedMed.id!)}#medicamento-estoque`)),
      } : undefined);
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
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
            onClick={handleClose}
          />
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.95 }}
            transition={{ type: "spring", damping: 20, stiffness: 250 }}
            className="fixed bottom-0 left-0 right-0 z-50 mx-auto w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-[32px] bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
          >
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="font-display text-xl font-bold text-ink-primary">
                  Registrar Dose SOS
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Selecione o medicamento usado
                </p>
              </div>
              <button
                onClick={handleClose}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-raised text-ink-muted active:scale-95"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4">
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
                    <span className="flex items-center gap-3">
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
                          {selectedMed.dosagem}
                        </span>
                      </span>
                    </span>
                  ) : (
                    <span className="text-ink-muted">Selecionar medicamento...</span>
                  )}
                  <ChevronRight size={16} className="text-ink-faint" />
                </button>
              </div>

              {/* Hora */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-primary">
                  Hora
                </label>
                <div className="relative">
                  <HealthTimePicker value={hora} onChange={value=>{timeEdited.current=true;setHora(value);}} />
                </div>
              </div>

              {/* Quantidade */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-primary">
                  Quantidade realmente administrada
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0.000001"
                  value={quantidade}
                  onChange={(e) => setQuantidade(e.target.value)}
                  className="w-full rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-ink-primary font-mono text-sm outline-none focus:border-ice"
                />
              </div>

              <DoseHistoricalUnitField compact reviewed={effectiveReviewed} value={effectiveUnit} onChange={v=>{setUnitDraft(v);setUnitReviewed(true);setAlertMessage(null);}} disabled={isSubmitting||setupBusy}/>
              {selectedMed&&<AdministrationStockSetup key={scopeKey+selectedMed.id} review={review} draft={effectiveUnit} reviewed={effectiveReviewed} disabled={isSubmitting} onBusy={setSetupBusy}/>}
              {/* Observações */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-primary">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Por que tomou? (opcional)"
                  className="w-full rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-sm text-ink-primary outline-none focus:border-ice resize-none"
                />
              </div>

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

              <Button
                variant="primary"
                fullWidth
                size="lg"
                onClick={() => void handleSubmit()}
                disabled={isSubmitting||setupBusy}
                className="mt-2"
              >
                {isSubmitting ? "Salvando..." : "Registrar Dose"}
              </Button>
            </div>
          </motion.div>

          {/* Modal de seleção de medicamento */}
          <AnimatePresence>
            {isSelectOpen && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm"
                  onClick={() => setIsSelectOpen(false)}
                />
                <motion.div
                  initial={{ opacity: 0, y: 40 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 40 }}
                  className="fixed bottom-0 left-0 right-0 z-[70] mx-auto w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-[32px] bg-surface p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-2xl"
                >
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-display text-lg font-bold text-ink-primary">
                      Medicamentos SOS
                    </h3>
                    <button
                      onClick={() => setIsSelectOpen(false)}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-raised text-ink-muted"
                    >
                      <X size={16} />
                    </button>
                  </div>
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
                </motion.div>
              </>
            )}
          </AnimatePresence>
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
