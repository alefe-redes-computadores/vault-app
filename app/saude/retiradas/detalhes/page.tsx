// app/saude/retiradas/detalhes/page.tsx
"use client";
import { readManufacturerMetadata, stripManufacturerMetadata } from "@/lib/medications/manufacturer-experience";
import Link from "next/link";
import { CustomDatePicker } from "@/components/DatePicker";
import { getDaysUntil } from "@/lib/health-utils";
import { parseWithdrawalTimeM127, maskWithdrawalTimeM127 } from "@/lib/health-intelligence/withdrawal-time-m127";
import { HealthRelationPicker } from "@/components/saude/HealthRelationPicker";
import {useRenovacoes} from "@/hooks/useRenovacoes";
import {WithdrawalPreparationSummary} from "@/components/saude/WithdrawalPreparationSummary";

import { ContextualHealthIntelligence } from "@/components/vault-intelligence/ContextualHealthIntelligence";
import { safeReturnTarget, withReturnTarget } from "@/lib/navigation/return-context";
import { safeClinicalReturnM150 } from "@/lib/navigation/clinical-return-m150";
import { operationFeedback } from "@/lib/user-operation-feedback";
import { recordedPrivateAcquisitionSinceWithdrawal } from "@/lib/health-supply/renewal-event";
import { getLocalTodayISO } from "@/lib/health-utils";

import {
  Suspense,
  useMemo,
  useState,
} from "react";

import {
  useRouter,
  useSearchParams,
} from "next/navigation";

import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Edit3,
  MapPin,
  Pill,
  Store,
  Stethoscope,
  Trash2,
  XCircle,
} from "lucide-react";

import {
  useRetiradas,
} from "@/hooks/useRetiradas";

import {
  useMedicamentos,
} from "@/hooks/useMedicamentos";

import {
  MedicationFormatIcon,
} from "@/components/saude/MedicationFormatIcon";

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
  PageTransition,
} from "@/components/PageTransition";

import {
  ConfirmationModal,
} from "@/components/ConfirmationModal";

function formatDate(
  value: string
): string {
  const [
    year,
    month,
    day,
  ] =
    value
      .slice(0, 10)
      .split("-");

  return year &&
    month &&
    day
    ? `${day}/${month}/${year}`
    : value;
}

function DetalhesRetiradaContent() {
  const router =
    useRouter();

  const params =
    useSearchParams();

  const id =
    params.get(
      "id"
    );
  const backTarget = safeClinicalReturnM150(safeReturnTarget(params.get("return_to"), "/saude/retiradas"), "/saude/retiradas/detalhes", "/saude/retiradas");

  const {
    retiradas,
    updateRetirada,
    deleteRetirada,
    linkReceipt,
  } =
    useRetiradas();
  const {renovacoes}=useRenovacoes();

  const {
    medicamentos = [],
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

  const {
    showToast,
  } =
    useToast();

  const {
    trigger,
  } =
    useHapticFeedback();

  const [
    deleting,
    setDeleting,
  ] =
    useState(false);

  const [
    showDelete,
    setShowDelete,
  ] =
    useState(false);

  const [
    processing,
    setProcessing,
  ] =
    useState(false);

  const [
    showReschedule,
    setShowReschedule,
  ] =
    useState(false);

  const [
    rescheduleDate,
    setRescheduleDate,
  ] =
    useState("");

  const [reviewedRescheduleDateUX360, setReviewedRescheduleDateUX360] = useState("");

  const [
    rescheduleTime,
    setRescheduleTime,
  ] =
    useState("");

  const [
    rescheduleReason,
    setRescheduleReason,
  ] =
    useState("");

  const retirada =
    useMemo(
      () =>
        retiradas.find(
          (
            item
          ) =>
            item.id ===
            id
        ),
      [
        retiradas,
        id,
      ]
    );

  if (
    !retirada
  ) {
    return (
      <main className="min-h-screen bg-void px-5 pt-20 text-center">
        <p className="text-sm font-semibold text-ink-primary">
          Retirada não encontrada.
        </p>

        <button
          type="button"
          onClick={() =>
            router.replace(
              "/saude/retiradas"
            )
          }
          className="mt-4 text-sm font-semibold text-ink-primary"
        >
          Voltar às retiradas
        </button>
      </main>
    );
  }

  const medicamento =
    medicamentos.find(
      (
        item
      ) =>
        item.id ===
        retirada.medicamento_id
    );

  const medico =
    medicos.find(
      (
        item
      ) =>
        item.id ===
        retirada.medico_id
    );

  const farmacia =
    farmacias.find(
      (
        item
      ) =>
        item.id ===
        retirada.farmacia_id
    );

  const hospital =
    hospitais.find(
      (
        item
      ) =>
        item.id ===
        retirada.hospital_id
    );

  const local =
    locais.find(
      (
        item
      ) =>
        item.id ===
        retirada.local_id
    );

  const distantRescheduleDateUX360 = (getDaysUntil(rescheduleDate) ?? 0) > 365;
  const rescheduleReviewKeyUX360 = JSON.stringify([retirada.id, rescheduleDate]);
  const openReschedule =
    () => {
      setReviewedRescheduleDateUX360("");
      setRescheduleDate(
        retirada.data
      );

      setRescheduleTime(
        retirada.horario ||
        ""
      );

      setRescheduleReason(
        ""
      );

      setShowReschedule(
        true
      );
    };

  const handleReschedule =
    async () => {
      if (
        processing ||
        !rescheduleDate
      ) {
        return;
      }

      if ((getDaysUntil(rescheduleDate) ?? 0) > 365 && reviewedRescheduleDateUX360 !== rescheduleReviewKeyUX360) {
        showToast("Confira o ano e confirme a data distante antes de reagendar.", "error");
        return;
      }
      // M127: um horário inválido nunca vira null silenciosamente.
      const confirmedTime = parseWithdrawalTimeM127(rescheduleTime);
      if (confirmedTime === null) {
        showToast("Horário inválido. Informe HH:MM entre 00:00 e 23:59.", "error");
        return;
      }
      setProcessing(
        true
      );

      try {
        const timestamp =
          new Date()
            .toISOString();

        const history = [
          ...(
            retirada.reagendamentos ||
            []
          ),

          {
            data_anterior:
              retirada.data,

            horario_anterior:
              retirada.horario ||
              null,

            nova_data:
              rescheduleDate,

            novo_horario:
              confirmedTime ||
              null,

            motivo:
              rescheduleReason.trim() ||
              null,

            reagendada_em:
              timestamp,
          },
        ];

        await updateRetirada(
          retirada.id!,
          {
            data:
              rescheduleDate,

            horario:
              confirmedTime ||
              null,

            status:
              "agendada",

            reagendamentos:
              history,
          }
        );

        trigger(
          "success"
        );

        showToast(
          "Retirada reagendada",
          "success"
        );

        setShowReschedule(
          false
        );
      } catch (
        error
      ) {
        trigger(
          "error"
        );

        showToast(
          operationFeedback(error,"Não foi possível reagendar a retirada",true),
          "error"
        );
      } finally {
        setProcessing(
          false
        );
      }
    };

  const updateStatus =
    async (
      status:
        "realizada" |
        "cancelada" |
        "nao_realizada"
    ) => {
      if (
        processing
      ) {
        return;
      }

      setProcessing(
        true
      );

      try {
        await updateRetirada(
          retirada.id!,
          {
            status,

            realizada_em:
              status ===
              "realizada"
                ? new Date()
                    .toISOString()
                : null,
          }
        );

        trigger(
          status ===
          "realizada"
            ? "success"
            : "vibrate"
        );

        showToast(
          status ===
          "realizada"
            ? "Retirada marcada como realizada"
            : status ===
                "cancelada"
              ? "Retirada cancelada"
              : "Retirada marcada como não realizada",
          status ===
          "realizada"
            ? "success"
            : "info"
        );
      } catch (
        error
      ) {
        trigger(
          "error"
        );

        showToast(
          operationFeedback(error,"Não foi possível encerrar a retirada"),
          "error"
        );
      } finally {
        setProcessing(
          false
        );
      }
    };

  const handleDelete =
    async () => {
      if (
        deleting
      ) {
        return;
      }

      setDeleting(
        true
      );

      try {
        await deleteRetirada(
          retirada.id!
        );

        trigger(
          "success"
        );

        showToast(
          "Retirada excluída",
          "success"
        );

        router.replace(
          backTarget || "/saude/retiradas"
        );
      } catch (
        error
      ) {
        trigger(
          "error"
        );

        showToast(
          operationFeedback(error,"Não foi possível excluir a retirada"),
          "error"
        );
      } finally {
        setDeleting(
          false
        );
      }
    };

  const receipt = renovacoes.find(row => row.id === retirada.renovacao_realizada_id && row.user_id === retirada.user_id && row.person_id === retirada.person_id && row.medicamento_id === retirada.medicamento_id);
  const privateRecord=medicamento?recordedPrivateAcquisitionSinceWithdrawal(medicamento,retirada,renovacoes,getLocalTodayISO()):null;
  const actualDate = receipt?.data_aquisicao && /^\d{4}-\d{2}-\d{2}$/.test(receipt.data_aquisicao) ? receipt.data_aquisicao : null;
  const currentDetail = `/saude/retiradas/detalhes?id=${encodeURIComponent(retirada.id!)}&return_to=${encodeURIComponent(backTarget)}`;
  const info = [
    medicamento?.id && medicamento.user_id===retirada.user_id && medicamento.person_id===retirada.person_id ? {icon:Pill,label:"Medicamento",value:medicamento.nome,href:`/saude/medicamentos/detalhes?id=${encodeURIComponent(medicamento.id)}`} : null,
    medico
      ? {
          icon:
            Stethoscope,
          label:
            "Médico",
          value:
            medico.nome,
          href: `/saude/medicos/detalhes?id=${medico.id}`,
        }
      : null,

    farmacia
      ? {
          icon:
            Store,
          label:
            "Farmácia",
          value:
            farmacia.nome,
          href: `/saude/farmacias/detalhes?id=${farmacia.id}`,
        }
      : null,

    hospital
      ? {
          icon:
            Building2,
          label:
            "Hospital",
          value:
            hospital.nome,
          href: `/saude/hospitais/detalhes?id=${hospital.id}`,
        }
      : null,

    local
      ? {
          icon:
            MapPin,
          label:
            "Local",
          value:
            local.nome,
          href: `/saude/locais/detalhes?id=${local.id}`,
        }
      : null,
  ].filter(
    Boolean
  ) as Array<{
    icon: typeof Store;
    label: string;
    value: string;
    href: string;
  }>;

  return (
    <PageTransition>
      <main className="min-h-screen bg-void vault-adaptive-tail">
        {/* V135 WITHDRAWAL: reverse link only when the real process id exists. */}
        {retirada.fornecimento_id && retirada.tipo !== "sus" && <div className="px-5 pt-3"><button type="button" onClick={() => router.push(withReturnTarget(`/saude/fornecimento?id=${encodeURIComponent(retirada.fornecimento_id!)}`, `/saude/retiradas/detalhes?id=${encodeURIComponent(retirada.id!)}&return_to=${encodeURIComponent(backTarget)}`))} className="flex min-h-12 w-full items-center justify-between rounded-2xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-left text-xs font-bold text-emerald-300"><span>Ver fornecimento vinculado</span><span aria-hidden="true">›</span></button></div>}
        <header className="sticky top-0 z-20 border-b border-surface-border/30 bg-void/90 px-5 pb-4 pt-4 backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() =>
                router.replace(
                  backTarget
                )
              }
              aria-label="Voltar à origem da retirada"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-surface-border bg-surface-raised text-ink-primary"
            >
              <ArrowLeft
                size={17}
              />
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  router.push(
                    withReturnTarget(`/saude/retiradas/editar?id=${retirada.id}`, `/saude/retiradas/detalhes?id=${encodeURIComponent(retirada.id!)}&return_to=${encodeURIComponent(backTarget)}`)
                  )
                }
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-surface-border bg-surface-raised text-ink-primary"
              >
                <Edit3
                  size={16}
                />
              </button>

              <button
                type="button"
                onClick={() =>
                  setShowDelete(
                    true
                  )
                }
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-coral/25 bg-coral/10 text-coral"
              >
                <Trash2
                  size={16}
                />
              </button>
            </div>
          </div>
        </header>
        <ContextualHealthIntelligence
          entityType="retirada"
          entityId={retirada.id}
          className="pt-4"
        />


        <section className="space-y-4 px-5 pt-5">
          <WithdrawalPreparationSummary withdrawalId={retirada.id!}/>
          <div className="rounded-[28px] border border-surface-border bg-gradient-to-br from-surface-raised via-surface to-surface p-5">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface-raised text-ink-primary">
                <MedicationFormatIcon
                  formato={medicamento?.formato}
                  cores={medicamento?.cores}
                  size={21}
                />
              </div>

              <div className="min-w-0 flex-1">
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-primary">
                  Retirada de medicamento
                </p>

                <h1 className="mt-1 min-w-0 break-words font-display text-xl font-bold leading-tight text-ink-primary">
                  {
                    retirada.medicamento_nome ||
                    "Medicamento"
                  }
                </h1>

                {retirada.medicamento_dosagem && (
                  <p className="mt-1 text-xs text-ink-muted">
                    {
                      retirada.medicamento_dosagem
                    }
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-surface-border/40 bg-surface-raised p-3">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-ink-muted">
                  <Calendar
                    size={12}
                    className="text-ink-primary"
                  />
                  Data planejada
                </div>

                <p className="mt-1 font-mono text-sm font-bold text-ink-primary">
                  {
                    formatDate(
                      retirada.data
                    )
                  }
                </p>
              </div>

              <div className="rounded-2xl border border-surface-border/40 bg-surface-raised p-3">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-ink-muted">
                  <Clock
                    size={12}
                    className="text-ink-primary"
                  />
                  Horário planejado
                </div>

                <p className="mt-1 font-mono text-sm font-bold text-ink-primary">
                  {
                    retirada.horario ||
                    "Não informado"
                  }
                </p>
              </div>
            </div>
            {retirada.status === "realizada" && <div className="mt-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/[.06] px-3 py-2.5"><p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-300">Recebimento efetivo</p><p className="mt-1 text-xs font-semibold text-ink-primary">{actualDate ? formatDate(actualDate) : "Data do recebimento não comprovada no vínculo"}</p>{actualDate && actualDate < retirada.data && <p className="mt-1 text-[11px] text-ink-muted">Recebimento anterior à data planejada.</p>}</div>}
          </div>

          <div className="rounded-[24px] border border-surface-border/50 bg-surface p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Status
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <span className={`rounded-full border px-3 py-1.5 text-[11px] font-bold uppercase ${retirada.status === "realizada" ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-400" : retirada.status === "cancelada" ? "border-coral/20 bg-coral/10 text-coral" : "border-amber-300/20 bg-amber-300/10 text-amber-300"}`}>
                {
                  retirada.status.replace(
                    "_",
                    " "
                  )
                }
              </span>

              <span className="rounded-full border border-surface-border/50 bg-surface-raised px-3 py-1.5 text-[11px] font-bold uppercase text-ink-muted">
                {
                  retirada.tipo
                }
              </span>
            </div>
          </div>

          {info.length >
            0 && (
            <div className="rounded-[24px] border border-surface-border/50 bg-surface p-4">
              <p className="mb-3 text-[11px] font-bold uppercase tracking-wider text-ink-primary">
                Vínculos
              </p>

              <div className="space-y-2">
                {info.map(
                  (
                    item
                  ) => {
                    const Icon =
                      item.icon;

                    return (
                      <Link
                        href={withReturnTarget(item.href,currentDetail)}
                        key={
                          item.label
                        }
                        className="flex min-h-11 items-center gap-3 rounded-2xl bg-surface-raised px-3.5 py-3"
                      >
                        <Icon
                          size={15}
                          className={item.label === "Médico" ? "text-lavender" : item.label === "Local" || item.label === "Hospital" ? "text-amber-300" : "text-emerald-400"}
                        />

                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] uppercase tracking-wide text-ink-faint">
                            {
                              item.label
                            }
                          </p>

                          <p className="mt-0.5 text-xs font-semibold text-ink-primary">
                            {
                              item.value
                            }
                          </p>
                        </div>
                        <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-ink-muted"/>
                      </Link>
                    );
                  }
                )}
              </div>
            </div>
          )}

          {(retirada.quantidade_prevista !==
            null &&
            retirada.quantidade_prevista !==
              undefined) ||
          retirada.exige_nova_receita ||
          stripManufacturerMetadata(retirada.observacoes) ? (
            <div className="rounded-[24px] border border-surface-border/50 bg-surface p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-primary">
                Planejamento
              </p>

              {retirada.quantidade_prevista !==
                null &&
                retirada.quantidade_prevista !==
                  undefined && (
                <p className="mt-3 text-xs text-ink-muted">
                  Quantidade prevista:{" "}
                  <strong className="text-ink-primary">
                    {
                      retirada.quantidade_prevista
                    }
                  </strong>
                </p>
              )}

              {retirada.exige_nova_receita && (
                <p className="mt-2 text-xs text-amber-300">
                  Marcada como exigindo nova receita.
                </p>
              )}

              {stripManufacturerMetadata(retirada.observacoes) && (
                <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-ink-muted">
                  {
                    stripManufacturerMetadata(retirada.observacoes)
                  }
                </p>
              )}
            </div>
          ) : null}

          {retirada.status ===
            "agendada" && (
            <div className="space-y-2">
              {privateRecord && <div className="rounded-xl border border-surface-border bg-surface p-3 text-xs text-ink-muted"><p className="font-semibold text-ink-primary">Aquisição particular registrada</p><p className="mt-1">Registro de {formatDate(privateRecord.data_aquisicao!)}. Este compromisso público permanece independente. Confira o histórico antes de decidir seu encerramento.</p><Link href={withReturnTarget(`/saude/renovacao/detalhes?id=${encodeURIComponent(privateRecord.id!)}`,currentDetail)} className="flex min-h-11 items-center gap-2 font-semibold text-ice">Ver aquisição <ChevronRight size={15}/></Link></div>}
              <button
                type="button"
                disabled={
                  processing
                }
                onClick={
                  openReschedule
                }
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-surface-border bg-surface-raised px-4 py-3.5 text-sm font-bold text-ink-primary disabled:opacity-50"
              >
                <Clock
                  size={17}
                />
                Reagendar
              </button>

              <button
                type="button"
                disabled={
                  processing
                }
                onClick={() => router.push(`/saude/renovacao/nova?medicamento_id=${encodeURIComponent(retirada.medicamento_id)}&retirada_id=${encodeURIComponent(retirada.id!)}&return_to=${encodeURIComponent(`/saude/retiradas/detalhes?id=${retirada.id}`)}`)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-400 px-4 py-3.5 text-sm font-bold text-void disabled:opacity-50"
              >
                <CheckCircle2
                  size={17}
                />
                Registrar recebimento e estoque
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={
                    processing
                  }
                  onClick={() =>
                    updateStatus(
                      "nao_realizada"
                    )
                  }
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-coral/25 bg-coral/10 px-3 py-3 text-[11px] font-bold text-coral disabled:opacity-50"
                >
                  <XCircle
                    size={14}
                  />
                  Não realizada
                </button>

                <button
                  type="button"
                  disabled={
                    processing
                  }
                  onClick={() =>
                    updateStatus(
                      "cancelada"
                    )
                  }
                  className="rounded-2xl border border-surface-border bg-surface-raised px-3 py-3 text-[11px] font-bold text-ink-muted disabled:opacity-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          {retirada.reagendamentos &&
            retirada.reagendamentos.length >
              0 && (
            <div className="rounded-[24px] border border-surface-border/50 bg-surface p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-primary">
                Histórico de reagendamentos
              </p>

              <div className="mt-3 space-y-2">
                {retirada.reagendamentos
                  .slice()
                  .reverse()
                  .map(
                    (
                      item,
                      index
                    ) => (
                      <div
                        key={
                          item.reagendada_em +
                          "-" +
                          index
                        }
                        className="rounded-2xl border border-surface-border/40 bg-surface-raised px-3.5 py-3"
                      >
                        <p className="text-[11px] font-semibold text-ink-primary">
                          {formatDate(
                            item.data_anterior
                          )}
                          {item.horario_anterior
                            ? ` · ${item.horario_anterior}`
                            : ""}
                          {" → "}
                          {formatDate(
                            item.nova_data
                          )}
                          {item.novo_horario
                            ? ` · ${item.novo_horario}`
                            : ""}
                        </p>

                        {item.motivo && (
                          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                            {
                              item.motivo
                            }
                          </p>
                        )}
                      </div>
                    )
                  )}
              </div>
            </div>
          )}

          {(() => {
            const manufacturer = receipt && readManufacturerMetadata(receipt.observacoes).manufacturer;
            return manufacturer ? <p className="text-xs text-ink-secondary">Fabricante nesta retirada · {manufacturer}</p> : null;
          })()}
          {retirada.renovacao_realizada_id ? <button type="button" onClick={()=>router.push(withReturnTarget(`/saude/renovacao/detalhes?id=${encodeURIComponent(retirada.renovacao_realizada_id!)}`, `/saude/retiradas/detalhes?id=${encodeURIComponent(retirada.id!)}&return_to=${encodeURIComponent(backTarget)}`))} className="min-h-[44px] w-full rounded-2xl border border-emerald-400/25 bg-emerald-400/10 p-4 text-xs font-bold text-emerald-400">Recebimento registrado · ver aquisição</button> : retirada.status === "realizada" && (
            <button
              type="button"
              onClick={() =>
                router.push(
                  `/saude/renovacao/nova?medicamento_id=${retirada.medicamento_id}&retirada_id=${retirada.id}&return_to=${encodeURIComponent(`/saude/retiradas/detalhes?id=${retirada.id}`)}`
                )
              }
              className="w-full rounded-2xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3.5 text-sm font-bold text-emerald-400"
            >
              Registrar aquisição / estoque
            </button>
          )}
          {!retirada.renovacao_realizada_id && ["agendada","realizada"].includes(retirada.status) ? <div className="rounded-2xl border border-surface-border bg-surface p-4"><label htmlFor="existing-receipt" className="block text-xs font-bold text-ink-primary">Já registrou o estoque? Vincule a aquisição</label><p className="mt-1 text-[11px] text-ink-muted">Este vínculo conclui a retirada sem adicionar estoque novamente.</p><HealthRelationPicker title="Vincular aquisição já registrada" medication={medicamento} id="existing-receipt" disabled={processing} defaultValue="" className="mt-3 min-h-[44px] w-full rounded-xl bg-surface-raised p-3 text-xs" onValueChange={async id=>{if(!id)return;setProcessing(true);try{await linkReceipt(retirada.id!,id);showToast("Aquisição vinculada sem alterar estoque","success");}catch(error){showToast(operationFeedback(error,"Não foi possível vincular a aquisição"),"error");}finally{setProcessing(false);}}}><option value="">Selecionar aquisição já registrada</option>{renovacoes.filter(a=>a.medicamento_id===retirada.medicamento_id&&a.data_aquisicao&&a.quantidade&&a.quantidade>0&&(retirada.tipo!=="sus"||a.tipo_aquisicao==="sus")).map(a=><option key={a.id} value={a.id}>{formatDate(a.data_aquisicao!)} · {a.quantidade} unidades · {stripManufacturerMetadata(a.observacoes)||"Aquisição"}</option>)}</HealthRelationPicker></div> : null}

        </section>

        {showReschedule && (
          <div
            className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center"
            onClick={() => {
              if (
                !processing
              ) {
                setShowReschedule(
                  false
                );
              }
            }}
          >
            <div
              onClick={(
                event
              ) =>
                event.stopPropagation()
              }
              className="w-full max-w-md rounded-[28px] border border-surface-border bg-surface p-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-ink-primary">
                    Reagendar retirada
                  </p>

                  <h3 className="mt-1 text-base font-bold text-ink-primary">
                    {
                      retirada.medicamento_nome ||
                      "Medicamento"
                    }
                  </h3>
                </div>

                <button
                  type="button"
                  disabled={
                    processing
                  }
                  onClick={() =>
                    setShowReschedule(
                      false
                    )
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-surface-raised text-ink-muted disabled:opacity-40"
                >
                  <XCircle
                    size={16}
                  />
                </button>
              </div>

              <div className="mt-4 rounded-2xl border border-amber-400/20 bg-amber-400/5 p-3">
                <p className="text-[11px] leading-relaxed text-ink-muted">
                  O compromisso atual será movido para a nova data. O Vault preservará a data anterior no histórico.
                </p>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Nova data
                  </span>

                  <CustomDatePicker

                    value={
                      rescheduleDate
                    }
                    onChange={(event) => { setReviewedRescheduleDateUX360(""); setRescheduleDate(event); }}
                    className="mt-1.5 w-full rounded-2xl border border-surface-border bg-surface-raised px-3.5 py-3 text-sm text-ink-primary outline-none focus:border-ice/50"
                  />
                </label>

                <label className="block">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    Horário
                  </span>

                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    aria-label="Horário da retirada no formato HH:MM"
                    placeholder="HH:MM"
                    maxLength={5}
                    value={rescheduleTime}
                    onChange={event => setRescheduleTime(maskWithdrawalTimeM127(event.target.value))}
                    className="mt-1.5 min-h-12 w-full rounded-2xl border border-surface-border bg-surface-raised px-3.5 py-3 text-sm text-ink-primary outline-none focus:border-ice/50"
                  />
                  <span className="mt-1 block text-[11px] leading-relaxed text-ink-muted">Opcional. Toque e digite HH:MM; deixe vazio somente quando não houver horário informado.</span>
                </label>
              </div>

              {distantRescheduleDateUX360 && <label className="mt-3 flex min-h-11 items-center gap-3 rounded-xl border border-amber-400/30 bg-amber-400/[0.06] px-3 py-2 text-xs leading-relaxed text-amber-200"><input type="checkbox" className="size-5 shrink-0 accent-amber-400" checked={reviewedRescheduleDateUX360 === rescheduleReviewKeyUX360} onChange={event => setReviewedRescheduleDateUX360(event.target.checked ? rescheduleReviewKeyUX360 : "")}/>Conferi a data {rescheduleDate.split("-").reverse().join("/")} (mais de 365 dias à frente). Quero manter este planejamento.</label>}
              <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Motivos frequentes de reagendamento">
                {["Ainda tenho estoque", "Aguardando receita", "Indisponível no serviço"].map((reason) => (
                  <button key={reason} type="button" disabled={processing} aria-pressed={rescheduleReason === reason}
                    onClick={() => setRescheduleReason(reason)}
                    className={`min-h-11 rounded-xl border px-3 text-xs ${rescheduleReason === reason ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : "border-surface-border text-ink-muted"}`}>{reason}</button>
                ))}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">Escolha a data em que pretende retirar. Solicitar a receita é uma etapa separada; reagendar não registra recebimento nem altera o estoque.</p>

              <label className="mt-4 block">
                <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Motivo
                </span>

                <textarea
                  value={
                    rescheduleReason
                  }
                  onChange={(
                    event
                  ) =>
                    setRescheduleReason(
                      event.target.value
                    )
                  }
                  rows={3}
                  placeholder="Ex.: medicamento ainda não chegou; pediram para voltar em 2 dias."
                  className="mt-1.5 w-full resize-none rounded-2xl border border-surface-border bg-surface-raised px-3.5 py-3 text-sm text-ink-primary outline-none focus:border-ice/50"
                />
              </label>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={
                    processing
                  }
                  onClick={() =>
                    setShowReschedule(
                      false
                    )
                  }
                  className="rounded-2xl border border-surface-border bg-surface-raised px-4 py-3 text-xs font-semibold text-ink-muted disabled:opacity-40"
                >
                  Cancelar
                </button>

                <button
                  type="button"
                  disabled={
                    processing ||
                    !rescheduleDate
                  }
                  onClick={
                    handleReschedule
                  }
                  className="rounded-2xl bg-emerald-400 px-4 py-3 text-xs font-bold text-void disabled:opacity-40"
                >
                  {processing
                    ? "Salvando..."
                    : "Confirmar"}
                </button>
              </div>
            </div>
          </div>
        )}

        <ConfirmationModal
          isOpen={
            showDelete
          }
          onClose={() =>
            setShowDelete(
              false
            )
          }
          onConfirm={
            handleDelete
          }
          title="Excluir retirada"
          message="Excluir este compromisso de retirada?"
          confirmLabel="Excluir"
          cancelLabel="Cancelar"
          isLoading={
            deleting
          }
          type="danger"
        />
      </main>
    </PageTransition>
  );
}

export default function DetalhesRetiradaPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-void" />
      }
    >
      <DetalhesRetiradaContent />
    </Suspense>
  );
}
