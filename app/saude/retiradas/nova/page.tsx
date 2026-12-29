// app/saude/retiradas/nova/page.tsx
"use client";
import { useOptionalHealthIntelligence } from "@/contexts/HealthIntelligenceContext";
import { useRenovacoes } from "@/hooks/useRenovacoes";
import { useDocuments } from "@/hooks/useDocuments";
import { isFutureAcquisition, renewalEventDate } from "@/lib/health-supply/renewal-event";
import { buildPrescriptionLifecycle } from "@/lib/health-intelligence/prescription-lifecycle";
import { safeReturnTarget } from "@/lib/navigation/return-context";
import { HealthRelationPicker } from "@/components/saude/HealthRelationPicker";
import { CustomDatePicker } from "@/components/DatePicker";
import { HealthTimePicker } from "@/components/saude/HealthTimePicker";

import {
  Suspense,
  useEffect,
  useState,
} from "react";

import {
  useRouter,
  useSearchParams,
} from "next/navigation";

import {
  ArrowLeft,
  Calendar,
  Clock,
  Pill,
  Save,
} from "lucide-react";

import {
  useRetiradas,
} from "@/hooks/useRetiradas";

import {
  useMedicamentos,
} from "@/hooks/useMedicamentos";

import {
  useMedicos,
} from "@/hooks/useMedicos";

import {
  useFarmacias,
} from "@/hooks/useFarmacias";

import {
  useHospitais,
} from "@/hooks/useHospitais";

import {
  useLocais,
} from "@/hooks/useLocais";

import {
  useToast,
} from "@/components/ToastProvider";

import {
  useHapticFeedback,
} from "@/lib/haptics";

import {
  getLocalTodayISO,
  getDaysUntil,
} from "@/lib/health-utils";

import {
  PageTransition,
} from "@/components/PageTransition";

function NovaRetiradaContent() {
  const router =
    useRouter();

  const params =
    useSearchParams();

  const {
    showToast,
  } =
    useToast();

  const {
    trigger,
  } =
    useHapticFeedback();

  const {
    addRetirada,
    retiradas,
  } =
    useRetiradas();

  const {
    medicamentos,
  } =
    useMedicamentos();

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

  const [
    medicamentoId,
    setMedicamentoId,
  ] =
    useState("");

  const [
    medicoId,
    setMedicoId,
  ] =
    useState("");

  const [
    farmaciaId,
    setFarmaciaId,
  ] =
    useState("");

  const [
    hospitalId,
    setHospitalId,
  ] =
    useState("");

  const [
    localId,
    setLocalId,
  ] =
    useState("");

  const [
    data,
    setData,
  ] =
    useState(
      getLocalTodayISO()
    );

  const [
    horario,
    setHorario,
  ] =
    useState("");

  const [
    tipo,
    setTipo,
  ] =
    useState<
      "sus" |
      "farmacia" |
      "outro"
    >(params.get("tipo") === "farmacia" ? "farmacia" : "sus");

  const [
    quantidadePrevista,
    setQuantidadePrevista,
  ] =
    useState("");

  const [
    exigeNovaReceita,
    setExigeNovaReceita,
  ] =
    useState(false);

  const [
    observacoes,
    setObservacoes,
  ] =
    useState("");

  const [
    saving,
    setSaving,
  ] =
    useState(false);

  const autoMedicationId =
    params.get(
      "medicamento_id"
    );
  const prescriptionIdContinuity = params.get("prescription_id");
  const legacyPlanIdContinuity = params.get("legacy_plan_id");
  const {renovacoes: prescriptionRowsContinuity, isLoading: prescriptionLoadingContinuity} = useRenovacoes();
  const documentsContinuity = useDocuments();
  const prescriptionLinksContinuity=useOptionalHealthIntelligence()?.context?.prescriptionLinks;
  const rawReturnTo = params.get("return_to");
  const returnTo = safeReturnTarget(rawReturnTo, "/saude/retiradas");

  useEffect(() => {
    if (
      autoMedicationId &&
      medicamentos.some(
        (
          medicamento
        ) =>
          medicamento.id ===
          autoMedicationId
      )
    ) {
      setMedicamentoId(
        autoMedicationId
      );
    }
  }, [
    autoMedicationId,
    medicamentos,
  ]);

  const selected =
    medicamentos.find(
      (
        medicamento
      ) =>
        medicamento.id ===
        medicamentoId
    );

  const legacyPlanContinuity=selected&&legacyPlanIdContinuity?prescriptionRowsContinuity.find(r=>r.id===legacyPlanIdContinuity&&r.user_id===selected.user_id&&r.person_id===selected.person_id&&r.medicamento_id===selected.id&&isFutureAcquisition(r,getLocalTodayISO())):null;
  const [initializedLegacyPlan,setInitializedLegacyPlan]=useState("");
  useEffect(()=>{
    if(!legacyPlanContinuity?.id||initializedLegacyPlan===legacyPlanContinuity.id)return;
    const day=renewalEventDate(legacyPlanContinuity).slice(0,10);
    if(/^\d{4}-\d{2}-\d{2}$/.test(day))setData(day);
    setInitializedLegacyPlan(legacyPlanContinuity.id);
  },[legacyPlanContinuity,initializedLegacyPlan]);
  const selectedPrescriptionContinuity = selected && prescriptionIdContinuity ? buildPrescriptionLifecycle({medication:selected,renewals:prescriptionRowsContinuity,documents:documentsContinuity,withdrawals:retiradas,links:prescriptionLinksContinuity,today:getLocalTodayISO()}).find(r=>r.prescriptionId===prescriptionIdContinuity) : null;

  useEffect(() => {
    if (
      !selected
    ) {
      return;
    }

    if (
      !medicoId &&
      selected.medico_id
    ) {
      setMedicoId(
        selected.medico_id
      );
    }

    if (
      !farmaciaId &&
      selected.farmacia_id
    ) {
      setFarmaciaId(
        selected.farmacia_id
      );
    }

    if (
      !hospitalId &&
      selected.hospital_id
    ) {
      setHospitalId(
        selected.hospital_id
      );
    }

    if (
      !localId &&
      selected.local_id
    ) {
      setLocalId(
        selected.local_id
      );
    }
  }, [
    selected,
    medicoId,
    farmaciaId,
    hospitalId,
    localId,
  ]);

  // A distant plan is legitimate, but a mistyped year requires explicit review.
  const [reviewedDateKeyUX360, setReviewedDateKeyUX360] = useState("");
  const distantDateUX360 = (getDaysUntil(data) ?? 0) > 365;
  const dateReviewKeyUX360 = JSON.stringify([medicamentoId, data]);
  const save =
    async () => {
      if (
        !medicamentoId ||
        !data ||
        saving
      ) {
        showToast(
          "Informe medicamento e data",
          "error"
        );

        return;
      }

      if ((getDaysUntil(data) ?? 0) > 365 && reviewedDateKeyUX360 !== dateReviewKeyUX360) {
        showToast("Confira o ano e confirme a data distante antes de agendar.", "error");
        return;
      }
      if(legacyPlanIdContinuity && (!legacyPlanContinuity || prescriptionIdContinuity || prescriptionLoadingContinuity)){showToast("Confira o planejamento de origem antes de agendar.","error");return;}
      if(prescriptionIdContinuity && (!selectedPrescriptionContinuity?.planHref || prescriptionLoadingContinuity)) { showToast("Confira a receita vinculada antes de agendar.", "error"); return; }
      setSaving(
        true
      );

      try {
        const quantidade =
          quantidadePrevista
            ? Number(
                quantidadePrevista.replace(
                  ",",
                  "."
                )
              )
            : undefined;

        await addRetirada({
          medicamento_id:
            medicamentoId,

          medico_id:
            medicoId ||
            null,

          farmacia_id:
            farmaciaId ||
            null,

          hospital_id:
            hospitalId ||
            null,

          local_id:
            localId ||
            null,

          medicamento_nome:
            selected?.nome ||
            null,

          medicamento_dosagem:
            selected?.dosagem ||
            null,

          data,

          horario:
            horario ||
            null,

          tipo,

          status:
            "agendada",

          quantidade_prevista:
            Number.isFinite(
              quantidade
            )
              ? quantidade
              : null,

          quantidade_retirada:
            null,

          exige_nova_receita:
            exigeNovaReceita,

          observacoes:
            observacoes.trim() ||
            null,

          realizada_em:
            null,

          renovacao_origem_id:
            selectedPrescriptionContinuity?.prescriptionId ?? legacyPlanContinuity?.id ?? null,

          renovacao_realizada_id:
            null,
        });

        trigger(
          "success"
        );

        showToast(
          tipo === "farmacia" ? "Visita à farmácia agendada" : "Retirada agendada",
          "success"
        );

        router.replace(returnTo);
      } catch (
        error
      ) {
        console.error(
          "[NovaRetirada]",
          error
        );

        trigger(
          "error"
        );

        showToast(
          "Erro ao agendar retirada",
          "error"
        );
      } finally {
        setSaving(
          false
        );
      }
    };

  const selectClass =
    "mt-1.5 w-full rounded-2xl border border-surface-border bg-surface-raised px-3.5 py-3 text-sm text-ink-primary outline-none focus:border-ice/50";

  return (
    <PageTransition>
      <main className="min-h-screen bg-void vault-adaptive-tail">
        <header className="sticky top-0 z-20 border-b border-surface-border/30 bg-void/90 px-5 pb-4 pt-4 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                router.replace(returnTo)
              }
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-surface-border bg-surface-raised text-ink-primary"
            >
              <ArrowLeft
                size={17}
              />
            </button>

            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-primary">
                Compromisso de saúde
              </p>

              <h1 className="mt-0.5 font-display text-xl font-semibold text-ink-primary">
                {tipo === "farmacia" ? "Agendar ida à farmácia" : "Nova retirada"}
              </h1>
            </div>
          </div>
        </header>

        <section className="space-y-4 px-5 pt-5">
          <div className="rounded-[26px] border border-surface-border bg-gradient-to-br from-ice/10 to-surface p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-surface-raised text-ink-primary">
                <Pill
                  size={19}
                />
              </div>

              <div>
                <h2 className="text-sm font-bold text-ink-primary">
                  {tipo === "farmacia" ? "Planejamento de farmácia" : "Retirada como compromisso"}
                </h2>

                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  {tipo === "farmacia" ? "Agende a ida à farmácia. O compromisso não registra compra, gasto nem entrada no estoque." : "Vincule medicamento, profissional e estabelecimento. A retirada passa a aparecer na agenda do Vault sem alterar o estoque."}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-[26px] border border-surface-border/50 bg-surface p-4">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Medicamento *
              <HealthRelationPicker title="Selecionar medicamento" medications={medicamentos}
                value={
                  medicamentoId
                }
                onValueChange={(
                  event
                ) =>
                  setMedicamentoId(
                    event
                  )
                }
                className={
                  selectClass
                }
              >
                <option value="">
                  Selecione...
                </option>

                {medicamentos.map(
                  (
                    medicamento
                  ) => (
                    <option
                      key={
                        medicamento.id
                      }
                      value={
                        medicamento.id
                      }
                    >
                      {medicamento.nome}
                      {medicamento.dosagem
                        ? ` · ${medicamento.dosagem}`
                        : ""}
                    </option>
                  )
                )}
              </HealthRelationPicker>
            </label>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <Calendar
                    size={11}
                  />
                  Data *
                </span>

                <CustomDatePicker

                  value={
                    data
                  }
                  onChange={(event) => { setReviewedDateKeyUX360(""); setData(event); }}
                  className={
                    selectClass
                  }
                />
              </label>

              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                <span className="inline-flex items-center gap-1">
                  <Clock
                    size={11}
                  />
                  Horário
                </span>

                <HealthTimePicker

                  value={
                    horario
                  }
                  onChange={(
                    event
                  ) =>
                    setHorario(
                      event
                    )
                  }
                  className={
                    selectClass
                  }
                />
              </label>
            </div>

            {legacyPlanContinuity&&<p role="status" className="mt-3 rounded-xl border border-surface-border p-3 text-xs text-ink-secondary">O planejamento original será vinculado a este compromisso. Nenhum recebimento ou estoque será criado.</p>}
            {selectedPrescriptionContinuity && <p role="status" className="mt-3 rounded-xl border border-surface-border bg-surface-raised/40 p-3 text-xs text-ink-secondary">{selectedPrescriptionContinuity.expires ? "Validade informada: "+selectedPrescriptionContinuity.expires.split("-").reverse().join("/")+". " : "Validade não confirmada. "}{selectedPrescriptionContinuity.expires && data>selectedPrescriptionContinuity.expires ? "A data pretendida está após a validade informada; confira o documento com a farmácia. " : ""}Agendamento não confirma aquisição ou autorização.</p>}
            {distantDateUX360 && <label className="mt-3 flex min-h-11 items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-3 py-2 text-xs leading-relaxed text-amber-200"><input type="checkbox" className="size-5 shrink-0 accent-amber-400" checked={reviewedDateKeyUX360 === dateReviewKeyUX360} onChange={event => setReviewedDateKeyUX360(event.target.checked ? dateReviewKeyUX360 : "")}/>Conferi a data {data.split("-").reverse().join("/")} (mais de 365 dias à frente). Quero manter este planejamento.</label>}
            <label className="mt-4 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Tipo
              <HealthRelationPicker title="Tipo de retirada" kind="withdrawal_type"
                value={
                  tipo
                }
                onValueChange={(
                  event
                ) =>
                  setTipo(
                    event as
                      | "sus"
                      | "farmacia"
                      | "outro"
                  )
                }
                className={
                  selectClass
                }
              >
                <option value="sus">
                  SUS
                </option>
                <option value="farmacia">
                  Farmácia
                </option>
                <option value="outro">
                  Outro
                </option>
              </HealthRelationPicker>
            </label>
          </div>

          <div className="rounded-[26px] border border-surface-border/50 bg-surface p-4">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-ink-primary">
              Vínculos
            </p>

            <div className="space-y-3">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Médico
                <HealthRelationPicker title="Selecionar médico" kind="doctor"
                  value={
                    medicoId
                  }
                  onValueChange={(
                    event
                  ) =>
                    setMedicoId(
                      event
                    )
                  }
                  className={
                    selectClass
                  }
                >
                  <option value="">
                    Não informado
                  </option>
                  {medicos.map(
                    (
                      item
                    ) => (
                      <option
                        key={
                          item.id
                        }
                        value={
                          item.id
                        }
                      >
                        {
                          item.nome
                        }
                      </option>
                    )
                  )}
                </HealthRelationPicker>
              </label>

              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Farmácia
                <HealthRelationPicker title="Selecionar farmácia" kind="pharmacy"
                  value={
                    farmaciaId
                  }
                  onValueChange={(
                    event
                  ) =>
                    setFarmaciaId(
                      event
                    )
                  }
                  className={
                    selectClass
                  }
                >
                  <option value="">
                    Não informada
                  </option>
                  {farmacias.map(
                    (
                      item
                    ) => (
                      <option
                        key={
                          item.id
                        }
                        value={
                          item.id
                        }
                      >
                        {
                          item.nome
                        }
                      </option>
                    )
                  )}
                </HealthRelationPicker>
              </label>

              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Hospital
                <HealthRelationPicker title="Selecionar hospital" kind="hospital"
                  value={
                    hospitalId
                  }
                  onValueChange={(
                    event
                  ) =>
                    setHospitalId(
                      event
                    )
                  }
                  className={
                    selectClass
                  }
                >
                  <option value="">
                    Não informado
                  </option>
                  {hospitais.map(
                    (
                      item
                    ) => (
                      <option
                        key={
                          item.id
                        }
                        value={
                          item.id
                        }
                      >
                        {
                          item.nome
                        }
                      </option>
                    )
                  )}
                </HealthRelationPicker>
              </label>

              <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Local
                <HealthRelationPicker title="Selecionar local" kind="place"
                  value={
                    localId
                  }
                  onValueChange={(
                    event
                  ) =>
                    setLocalId(
                      event
                    )
                  }
                  className={
                    selectClass
                  }
                >
                  <option value="">
                    Não informado
                  </option>
                  {locais.map(
                    (
                      item
                    ) => (
                      <option
                        key={
                          item.id
                        }
                        value={
                          item.id
                        }
                      >
                        {
                          item.nome
                        }
                      </option>
                    )
                  )}
                </HealthRelationPicker>
              </label>
            </div>
          </div>

          <div className="rounded-[26px] border border-surface-border/50 bg-surface p-4">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Quantidade prevista
              <input
                type="number"
                min="0"
                step="any"
                value={
                  quantidadePrevista
                }
                onChange={(
                  event
                ) =>
                  setQuantidadePrevista(
                    event.target.value
                  )
                }
                className={
                  selectClass
                }
              />
            </label>

            <label className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-surface-border/50 bg-surface-raised px-3.5 py-3">
              <div>
                <p className="text-xs font-semibold text-ink-primary">
                  Exige nova receita
                </p>

                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Informação logística declarada pelo usuário.
                </p>
              </div>

              <input
                type="checkbox"
                checked={
                  exigeNovaReceita
                }
                onChange={(
                  event
                ) =>
                  setExigeNovaReceita(
                    event.target.checked
                  )
                }
                className="h-5 w-5 accent-ice"
              />
            </label>

            <label className="mt-4 block text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Observações
              <textarea
                value={
                  observacoes
                }
                onChange={(
                  event
                ) =>
                  setObservacoes(
                    event.target.value
                  )
                }
                rows={4}
                placeholder="Ex.: retirar na Farmácia Municipal, levar documento..."
                className={`${selectClass} resize-none`}
              />
            </label>
          </div>

          <button
            type="button"
            onClick={
              save
            }
            disabled={
              saving
            }
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ice px-4 py-3.5 text-sm font-bold text-void transition-all active:scale-[0.99] disabled:opacity-50"
          >
            <Save
              size={17}
            />

            {saving
              ? "Salvando..."
              : "Agendar retirada"}
          </button>
        </section>
      </main>
    </PageTransition>
  );
}

export default function NovaRetiradaPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-void" />
      }
    >
      <NovaRetiradaContent />
    </Suspense>
  );
}
