// app/saude/renovacao/detalhes/page.tsx
"use client";
import { VaultAttachmentViewer } from "@/components/documents/VaultAttachmentViewer";
import { prescriptionDay } from "@/lib/health-intelligence/prescription-lifecycle";
import { safeReturnTarget, withReturnTarget } from "@/lib/navigation/return-context";
import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";
import {HealthSupplyEntry} from "@/components/saude/HealthSupplyEntry";
import {acquisitionAppearanceHref,acquisitionResultHref} from "@/lib/medications/acquisition-continuation";
import {isRecordedManufacturerAcquisition,projectManufacturerContinuity} from "@/lib/medications/manufacturer-continuity";
import {findPreviousManufacturerM129,describeManufacturerChangeM129,isManufacturerAppearanceRelevantM129} from "@/lib/medications/manufacturer-transition-m129";
import {retroReviewHref} from "@/lib/today/retro-batch-review";
import { isPrescriptionOnly, linkedAcquisitionCommitment } from "@/lib/health-supply/renewal-event";
import { presentRenewalEvent } from "@/lib/health-supply/renewal-event-presentation";
import { useLocalDay } from "@/hooks/useLocalDay";
import { ManufacturerBadge } from "@/components/saude/ManufacturerBadge";
import { ManufacturerExperiencePanelM127 } from "@/components/saude/ManufacturerExperiencePanelM127";
import { ManufacturerTransitionPanelM129 } from "@/components/saude/ManufacturerTransitionPanelM129";
import { describePackageEvidenceSS7, readPackageEvidenceSS7 } from "@/lib/health-supply/package-evidence-ss7";
import { readManufacturerMetadata, stripManufacturerMetadata } from "@/lib/medications/manufacturer-experience";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLiveQuery } from "dexie-react-hooks";

import {
  useRouter,
  useSearchParams,
} from "next/navigation";

import {
  AnimatePresence,
  motion,
} from "framer-motion";

import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  DollarSign,
  Edit3,
  ExternalLink,
  FileText,
  FileWarning,
  History,
  MapPin,
  Package,
  Pill,
  Plus,
  Receipt,
  Store,
  Stethoscope,
  Trash2,
} from "lucide-react";

import {
  useHapticFeedback,
} from "@/lib/haptics";

import { useRenovacaoActions } from "@/hooks/useRenovacaoActions";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { useAuth } from "@/hooks/useAuth";
import { Macro02HistoricalReferenceNotice } from "@/components/saude/Macro02HistoricalReferenceNotice";
import { loadRenewalDetailRelations } from "@/lib/renewal-detail-relations";

import {
  analisarValidadeReceita,
  RECEITA_VALIDADE_PADRAO_DIAS,
} from "@/lib/health-insights";

import {
  formatCurrency,
  getClinicalTheme,
} from "@/lib/health-utils";

import {
  PageTransition,
} from "@/components/PageTransition";

import { ContextualHealthIntelligence } from "@/components/vault-intelligence/ContextualHealthIntelligence";
import { ClinicalDisclosure } from "@/components/saude/ClinicalDisclosure";
import { ClinicalSectionNav } from "@/components/saude/ClinicalSectionNav";

import {
  DetailSkeleton,
} from "@/components/loading/DetailSkeleton";

import {
  ConfirmationModal,
} from "@/components/ConfirmationModal";

import {
  DetailInfoRow,
  SectionTitle,
  StatCard,
} from "@/components/detail/DetailComponents";

import type {
  Renovacao,
} from "@/lib/types";

// ============================================================
// ANIMAÇÃO
// ============================================================

const fadeUp = {
  initial: {
    opacity: 0,
    y: 12,
  },

  animate: {
    opacity: 1,
    y: 0,
  },
};

// ============================================================
// HELPERS
// ============================================================

function formatDateDisplay(
  isoStr?: string | null
): string {
  if (!isoStr) {
    return "";
  }

  const clean =
    isoStr.split("T")[0];

  const parts =
    clean.split("-");

  if (
    parts.length !==
    3
  ) {
    return isoStr;
  }

  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getPriceLabel(
  renovacao: Renovacao
): string {
  if (
    isPrescriptionOnly(
      renovacao
    )
  ) {
    return "Sem aquisição";
  }
  if (
    renovacao.tipo_aquisicao ===
    "sus"
  ) {
    return "SUS / Gratuito";
  }

  if (
    typeof renovacao.preco ===
      "number" &&
    Number.isFinite(
      renovacao.preco
    ) &&
    renovacao.preco >=
      0
  ) {
    return formatCurrency(
      renovacao.preco
    );
  }

  return "Não informado";
}

// ============================================================
// CONTENT
// ============================================================

function DetalhesRenovacaoContent() {
  const hojeISO=useLocalDay();
  const router =
    useRouter();

  const searchParams =
    useSearchParams();

  const rawReturnTo = searchParams.get("return_to")||searchParams.get("receipt_origin");
  const returnTo = safeReturnTarget(rawReturnTo, "/saude/renovacao");

  const id =
    searchParams.get(
      "id"
    ) ||
    "";

  const {
    trigger,
  } =
    useHapticFeedback();

  const { deleteRenovacao, updateRenovacao } = useRenovacaoActions();
  const { activePersonId } = useActivePersonId();
  const { user } = useAuth();

  // ==========================================================
  // STATE
  // ==========================================================

  const relationSnapshot = useLiveQuery(
    () => id && activePersonId && user?.id
      ? loadRenewalDetailRelations({ renewalId: id, userId: user.id, personId: activePersonId })
      : undefined,
    [id, activePersonId, user?.id],
  );
  const isLoading = Boolean(id && activePersonId && user?.id && relationSnapshot === undefined);
  const renovacao = relationSnapshot?.renovacao ?? null;

  const [
    showDeleteModal,
    setShowDeleteModal,
  ] =
    useState(
      false
    );

  const [
    deleting,
    setDeleting,
  ] =
    useState(
      false
    );
  const [attachmentViewerOpen, setAttachmentViewerOpen] =
    useState(false);

  const [
    isMenuFlutuanteOpen,
    setIsMenuFlutuanteOpen,
  ] =
    useState(
      false
    );

  useEffect(() => {
    if (!id) router.replace("/saude/renovacao");
  }, [id, router]);

  // ==========================================================
  // MENU
  // ==========================================================

  useEffect(
    () => {
      if (
        !isMenuFlutuanteOpen
      ) {
        return;
      }

      const handleEscape =
        (
          event: KeyboardEvent
        ) => {
          if (
            event.key ===
            "Escape"
          ) {
            setIsMenuFlutuanteOpen(
              false
            );
          }
        };

      window.addEventListener(
        "keydown",
        handleEscape
      );

      return () => {
        window.removeEventListener(
          "keydown",
          handleEscape
        );
      };
    },
    [
      isMenuFlutuanteOpen,
    ]
  );

  // ==========================================================
  // DERIVADOS
  // ==========================================================

  const medicamento = relationSnapshot?.medicamento;
  const medico = relationSnapshot?.medico;
  const farmacia = relationSnapshot?.farmacia;
  const hospital = relationSnapshot?.hospital;
  const local = relationSnapshot?.local;
  const historicoRenovacoes = relationSnapshot?.historico ?? [];
  const receiptVerified=!!(renovacao?.id===id&&medicamento?.id===renovacao.medicamento_id&&renovacao.user_id===user?.id&&renovacao.person_id===activePersonId&&isRecordedManufacturerAcquisition(renovacao,hojeISO));
  const showReceiptResult=searchParams.get("receipt_result")==="1"&&receiptVerified;
  const reviewReceiptManufacturer=showReceiptResult&&searchParams.get("manufacturer_review")==="1";
  const receiptMode=searchParams.get("stock_review")==="counted"?"counted":searchParams.get("stock_review")==="added"?"added":undefined;
  const receiptContinuation={acquisitionId:id,medicationId:renovacao?.medicamento_id??"",origin:returnTo,stockMode:receiptMode as "added"|"counted"|undefined};
  const receiptPrior=renovacao&&showReceiptResult?findPreviousManufacturerM129(renovacao,relationSnapshot?.manufacturerHistory??[]):null;
  const receiptManufacturer=readManufacturerMetadata(renovacao?.observacoes).manufacturer;
  const receiptChanged=describeManufacturerChangeM129(receiptManufacturer??"",receiptPrior).changed;
  const latestReceipt=medicamento&&showReceiptResult?projectManufacturerContinuity(medicamento,relationSnapshot?.manufacturerHistory??[],hojeISO).latestAcquisition?.id===id:false;
  const canReviewReceiptAppearance=receiptChanged&&latestReceipt&&isManufacturerAppearanceRelevantM129(medicamento)&&!reviewReceiptManufacturer;

  /*
   * A validade histórica não é mais calculada nesta página.
   *
   * health-insights.ts é a fonte canônica da regra atual
   * de validade da receita.
   */
  const validadeInsight =
    renovacao
      ? analisarValidadeReceita(
          renovacao.data
        )
      : null;

  const validadeHistorica =
    validadeInsight
      ?.dataValidade ||
    "";

  const vencida =
    validadeInsight
      ?.vencida ??
    false;

  const diasRestantes =
    validadeInsight
      ?.diasRestantes ??
    null;

  const validadeConhecida =
    validadeInsight !==
      null &&
    validadeInsight.status !==
      "sem_data" &&
    Boolean(
      validadeInsight.dataValidade
    );

  const precoFormatado =
    renovacao
      ? getPriceLabel(
          renovacao
        )
      : "";

  const theme =
    getClinicalTheme(
      medicamento?.nome ||
        "Renovação"
    );

  const somenteReceita =
    Boolean(
      renovacao &&
      isPrescriptionOnly(
        renovacao
      )
    );

  const eventPresentation = renovacao ? presentRenewalEvent(renovacao, hojeISO) : null;
  const linkedWithdrawals = relationSnapshot?.retiradas ?? [];
  const legacyCommitment=renovacao?linkedAcquisitionCommitment(renovacao,linkedWithdrawals):null;

  const tipoAquisicaoLabel =
    eventPresentation?.title || "Evento de medicamento";

  // ==========================================================
  // DELETE
  // ==========================================================

  const handleDelete =
    async () => {
      if (
        !id ||
        deleting
      ) {
        return;
      }

      setDeleting(
        true
      );

      trigger(
        "vibrate"
      );

      try {
        await deleteRenovacao(
          id
        );

        trigger(
          "success"
        );

        router.replace(
          "/saude/renovacao"
        );
      } catch (
        error
      ) {
        console.error(
          "[DetalhesRenovacao] Falha ao excluir renovação:",
          error
        );

        trigger(
          "error"
        );
      } finally {
        setDeleting(
          false
        );

        setShowDeleteModal(
          false
        );
      }
    };

  // ==========================================================
  // STATES
  // ==========================================================

  if (
    isLoading
  ) {
    return (
      <DetailSkeleton />
    );
  }

  if (
    !renovacao
  ) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-void px-6 text-center">
        <FileWarning
          size={
            32
          }
          className="text-ink-muted"
        />

        <p className="mt-4 font-semibold text-ink-primary">
          Renovação não encontrada
        </p>

        <p className="mt-1 max-w-sm text-sm text-ink-muted">
          O registro não existe ou não pertence à pessoa ativa.
        </p>

        <button
          type="button"
          onClick={
            () =>
              router.replace(returnTo)
          }
          className="mt-5 rounded-full bg-ice px-5 py-2.5 text-sm font-semibold text-void"
        >
          Voltar
        </button>
      </main>
    );
  }

  // ==========================================================
  // MENU OPTIONS
  // ==========================================================

  const menuOptions = [
    {
      id:
        "nova-renovacao",

      label:
        "Registrar aquisição",

      icon:
        FileWarning,

      path:
        `/saude/renovacao/nova?medicamento_id=${renovacao.medicamento_id}&return_to=${encodeURIComponent(`/saude/renovacao/detalhes?id=${renovacao.id}`)}`,
    },

    {
      id:
        "editar-renovacao",

      label:
        isPrescriptionOnly(renovacao) ? "Editar receita" : "Editar aquisição",

      icon:
        Edit3,

      path:
        `/saude/renovacao/editar?id=${renovacao.id}`,
    },
  ];

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <PageTransition>
      <main className="relative min-h-screen bg-void vault-adaptive-tail">
        {/* ====================================================
            HEADER
            ==================================================== */}

        <header className="sticky top-0 z-30 border-b border-surface-border/30 bg-void/85 px-5 pb-4 header-safe-top backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={
                  () => {
                    trigger(
                      "vibrate"
                    );

                    router.replace(returnTo);
                  }
                }
                aria-label="Voltar"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-surface-border/50 bg-surface-raised text-ink-primary transition-transform active:scale-95"
              >
                <ArrowLeft
                  size={
                    18
                  }
                />
              </button>

              <div className="min-w-0">
                <p
                  className={`font-mono text-[11px] uppercase tracking-[0.28em] ${theme.textClass}`}
                >
                  ONE VAULT
                </p>

                <h1 className="mt-0.5 min-w-0 break-words font-display text-lg font-semibold leading-snug text-ink-primary">
                  Detalhes da Renovação
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* MENU */}

              <div className="relative">
                <button
                  type="button"
                  onClick={
                    (
                      event
                    ) => {
                      event.stopPropagation();

                      trigger(
                        "vibrate"
                      );

                      setIsMenuFlutuanteOpen(
                        (
                          previous
                        ) =>
                          !previous
                      );
                    }
                  }
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-ice/20 bg-ice/10 text-ice transition-all active:scale-95"
                  aria-label="Mais ações"
                >
                  <Plus
                    size={
                      18
                    }
                  />
                </button>

                <AnimatePresence>
                  {isMenuFlutuanteOpen && (
                    <>
                      <motion.button
                        type="button"
                        aria-label="Fechar menu"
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
                        transition={{
                          duration:
                            0.16,
                        }}
                        onClick={
                          () =>
                            setIsMenuFlutuanteOpen(
                              false
                            )
                        }
                        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
                      />

                      <motion.div
                        initial={{
                          opacity:
                            0,
                          y:
                            10,
                          scale:
                            0.95,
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
                            10,
                          scale:
                            0.95,
                        }}
                        transition={{
                          duration:
                            0.18,

                          ease: [
                            0.16,
                            1,
                            0.3,
                            1,
                          ],
                        }}
                        className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-[24px] border border-surface-border/60 bg-surface shadow-2xl"
                      >
                        <div className="px-3 pb-2 pt-3.5">
                          <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-ink-faint">
                            Ações
                          </p>
                        </div>

                        <div className="space-y-0.5 px-1.5 pb-2">
                          {menuOptions.map(
                            (
                              option
                            ) => {
                              const Icon =
                                option.icon;

                              return (
                                <button
                                  key={
                                    option.id
                                  }
                                  type="button"
                                  onClick={
                                    () => {
                                      trigger(
                                        "vibrate"
                                      );

                                      setIsMenuFlutuanteOpen(
                                        false
                                      );

                                      router.push(
                                        option.path
                                      );
                                    }
                                  }
                                  className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors active:scale-[0.98] hover:bg-ice/8"
                                >
                                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ice/10 text-ice">
                                    <Icon
                                      size={
                                        15
                                      }
                                    />
                                  </div>

                                  <span className="text-sm font-medium text-ink-primary">
                                    {
                                      option.label
                                    }
                                  </span>
                                </button>
                              );
                            }
                          )}
                        </div>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>

              {/* EDIT */}

              <button
                type="button"
                onClick={
                  () => {
                    trigger(
                      "vibrate"
                    );

                    router.push(
                      `/saude/renovacao/editar?id=${renovacao.id}`
                    );
                  }
                }
                className="flex h-10 w-10 items-center justify-center rounded-full border border-surface-border/50 bg-surface-raised text-ice transition-all active:scale-95"
                aria-label="Editar renovação"
              >
                <Edit3
                  size={
                    16
                  }
                />
              </button>

              {/* DELETE */}

              <button
                type="button"
                onClick={
                  () => {
                    trigger(
                      "vibrate"
                    );

                    setShowDeleteModal(
                      true
                    );
                  }
                }
                className="flex h-10 w-10 items-center justify-center rounded-full border border-coral/20 bg-coral/10 text-coral transition-all active:scale-95"
                aria-label="Excluir renovação"
              >
                <Trash2
                  size={
                    16
                  }
                />
              </button>
            </div>
          </div>
        </header>

        {/* ====================================================
            CONTENT
            ==================================================== */}

        {showReceiptResult&&<section aria-label="Resultado da aquisição" className="mx-5 mt-3 space-y-2"><div className="flex items-center gap-3 rounded-xl border border-emerald-400/25 bg-emerald-400/[.06] p-3"><CheckCircle2 size={22} className="shrink-0 text-emerald-300"/><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">Aquisição registrada</h2><p className="break-words text-xs text-ink-secondary">{medicamento?.nome||"Medicamento"}</p><details className="mt-1 text-[11px] text-ink-muted"><summary className="min-h-11 cursor-pointer py-3">Detalhes da gravação</summary><p>Registro localizado neste aparelho. A confirmação remota é independente.</p></details></div></div>{receiptChanged&&<div className="space-y-3 rounded-[22px] border border-surface-border bg-surface p-4"><h3 className="text-sm font-semibold">Mudança de fabricante</h3><div className="flex flex-wrap items-center justify-between gap-2"><ManufacturerBadge manufacturer={receiptPrior}/><span aria-hidden="true">→</span><ManufacturerBadge manufacturer={receiptManufacturer}/></div><p className="text-xs text-ink-muted">{latestReceipt?"Última aquisição registrada.":"Aquisição histórica selecionada."} O histórico anterior permanece preservado.</p></div>}{reviewReceiptManufacturer&&<p role="status" className="rounded-xl border border-amber-400/25 bg-amber-400/5 p-3 text-xs text-ink-secondary">Confira o fabricante registrado nesta aquisição. Nenhuma aquisição adicional foi criada para abrir esta tela.</p>}{canReviewReceiptAppearance&&<div className="space-y-2 rounded-xl border border-surface-border p-3"><p className="text-xs text-ink-muted">Se a nova apresentação tiver outra cor ou formato, você pode atualizar o ícone. Nenhuma alteração é automática.</p><button type="button" onClick={()=>router.push(acquisitionAppearanceHref(receiptContinuation))} className="min-h-11 w-full rounded-xl border border-ice/30 px-3 text-sm font-semibold text-ice">Revisar aparência</button></div>}{receiptMode&&renovacao.data_aquisicao&&renovacao.data_aquisicao<hojeISO&&<button type="button" onClick={()=>router.replace(withReturnTarget(retroReviewHref(renovacao.medicamento_id,renovacao.data_aquisicao??undefined,receiptMode),acquisitionResultHref(receiptContinuation)))} className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-surface-border bg-surface p-3 text-left text-sm"><History size={18} className="text-ice"/>Revisar registros anteriores<ChevronRight size={17}/></button>}<button type="button" onClick={()=>router.replace(returnTo)} className="min-h-11 w-full text-xs text-ink-muted">Concluir e voltar</button></section>}
        <section className="space-y-5 px-5 pt-6">
          <ClinicalSectionNav label="Áreas da receita ou aquisição" density="compact" priorityCount={4} items={[{id:"renovacao-visao",label:"Visão geral",icon:<Receipt size={14}/>},...((relationSnapshot?.documento||linkedWithdrawals.length>0)?[{id:"renovacao-relacoes",label:"Relações",icon:<FileText size={14}/>}]:[]),...(renovacao.tipo_aquisicao==="sus"?[{id:"renovacao-sus",label:"SUS",icon:<Building2 size={14}/>}]:[]),...((renovacao.lote||renovacao.validade_produto)?[{id:"renovacao-produto",label:"Produto",icon:<Package size={14}/>}]:[]),...((medico||farmacia||hospital||local)?[{id:"renovacao-rede",label:"Rede",icon:<Stethoscope size={14}/>}]:[]),...(historicoRenovacoes.length?[{id:"renovacao-historico",label:"Histórico",icon:<History size={14}/>,badge:historicoRenovacoes.length}]:[])]}/>
          <span id="renovacao-visao" className="block scroll-mt-24" aria-hidden="true"/>
          {/* ==================================================
              CARD PRINCIPAL
              ================================================== */}

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            className="relative overflow-hidden rounded-[32px] border border-surface-border/50 bg-surface p-6 shadow-sm"
            style={{
              borderLeft:
                `6px solid ${
                  vencida
                    ? "#EF4444"
                    : theme.hex
                }`,
            }}
          >
            <div className="flex items-start gap-4">
              <div
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${theme.bgClass} ${theme.textClass} ${theme.borderClass}`}
              >
                <MedicationFormatIcon formato={medicamento?.formato} cores={medicamento?.cores} size={28} />
              </div>

              <div className="min-w-0 flex-1 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="min-w-0 break-words font-display text-xl font-bold leading-tight text-ink-primary">
                    {medicamento
                      ?.nome ||
                      "Medicamento"}
                  </h2>

                  {validadeConhecida && (
                    vencida ? (
                      <span className="flex items-center gap-1 rounded-full border border-coral/30 bg-coral/20 px-2 py-0.5 text-[10px] font-bold uppercase text-coral">
                        <AlertCircle
                          size={
                            10
                          }
                        />

                        Expirada
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/20 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-400">
                        <CheckCircle2
                          size={
                            10
                          }
                        />

                        Dentro da validade
                      </span>
                    )
                  )}
                </div>

                {medicamento
                  ?.dosagem && (
                  <p
                    className={`mt-0.5 text-sm font-medium ${theme.textClass}`}
                  >
                    {
                      medicamento.dosagem
                    }
                  </p>
                )}

                <div className="mt-2 flex flex-wrap gap-2">
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                      renovacao.tipo_aquisicao ===
                      "sus"
                        ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-400"
                        : "border-ice/30 bg-ice/10 text-ice"
                    }`}
                  >
                    {
                      tipoAquisicaoLabel
                    }
                  </span>
                </div>
              </div>
            </div>

            {/* VALIDADE HISTÓRICA */}

            {validadeConhecida &&
              validadeHistorica && (
              <div className="mt-4 border-t border-surface-border/40 pt-4">
                <div
                  className={`flex items-start gap-2 text-xs ${
                    vencida
                      ? "text-coral"
                      : diasRestantes !==
                            null &&
                          diasRestantes <=
                            7
                        ? "text-amber-400"
                        : "text-ink-muted"
                  }`}
                >
                  <Clock
                    size={
                      14
                    }
                    className="mt-0.5 shrink-0"
                  />

                  <div>
                    <p>
                      Referência de validade deste registro:{" "}
                      <span className="font-semibold">
                        {formatDateDisplay(
                          validadeHistorica
                        )}
                      </span>
                    </p>

                    <p className="mt-0.5">
                      {
                        validadeInsight?.mensagem
                      }
                    </p>

                    <p className="mt-1 text-[10px] font-normal opacity-80">
                      Regra atual do Vault:{" "}
                      {
                        RECEITA_VALIDADE_PADRAO_DIAS
                      }{" "}
                      dias após a data registrada.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* MÉTRICAS */}

            <div className="mt-5 grid grid-cols-2 gap-3 border-t border-surface-border/40 pt-5">
              <StatCard
                icon={
                  <Calendar
                    size={
                      14
                    }
                  />
                }
                label="Data da Receita"
                value={
                  formatDateDisplay(
                    renovacao.data
                  )
                }
              />

              <StatCard
                icon={
                  <DollarSign
                    size={
                      14
                    }
                  />
                }
                label={
                  somenteReceita
                    ? "Evento"
                    : renovacao.tipo_aquisicao ===
                        "sus"
                      ? "Aquisição"
                      : "Custo Registrado"
                }
                value={
                  precoFormatado
                }
              />
            </div>

            {/* QUANTIDADE */}

            {renovacao.quantidade !==
              undefined &&
              renovacao.quantidade !==
                null && (
                <div className="mt-4">
                  <DetailInfoRow
                    icon={
                      <Package
                        size={
                          15
                        }
                      />
                    }
                    iconClassName="bg-ice/10 text-ice"
                    label={
                      renovacao.tipo_aquisicao ===
                      "sus"
                        ? "Quantidade retirada"
                        : "Quantidade adquirida"
                    }
                  >
                    <p className="font-mono text-sm font-semibold text-ink-primary">
                      {
                        renovacao.quantidade
                      }
                    </p>
                  </DetailInfoRow>
                </div>
              )}

            {/* OBS */}

            {stripManufacturerMetadata(renovacao.observacoes) && (
              <div className="mt-4">
                <DetailInfoRow
                  icon={
                    <FileText
                      size={
                        15
                      }
                    />
                  }
                  iconClassName="bg-ice/10 text-ice"
                  label="Notas / Observações"
                >
                  <p className="text-sm leading-relaxed text-ink-primary">
                    {
                      stripManufacturerMetadata(renovacao.observacoes)
                    }
                  </p>
                </DetailInfoRow>
              </div>
            )}

            {/* ANEXO */}

            {renovacao.anexo_url && (
              <>
                <button
                  type="button"
                  onClick={() => setAttachmentViewerOpen(true)}
                  className="mt-4 flex w-full items-center justify-between rounded-2xl border border-ice/20 bg-ice/10 p-3.5 text-left text-ice transition-colors hover:bg-ice/20"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <FileText
                      size={
                        16
                      }
                    />

                    {eventPresentation?.attachmentLabel || "Ver anexo"}
                  </div>

                  <ExternalLink
                    size={
                      14
                    }
                  />
                </button>
                <VaultAttachmentViewer
                  open={attachmentViewerOpen}
                  onClose={() => setAttachmentViewerOpen(false)}
                  items={[{
                    id: renovacao.id || "renovacao-anexo",
                    label: eventPresentation?.attachmentLabel || "Receita anexada",
                    filename: `Receita — ${eventPresentation?.attachmentLabel || "Anexo"}.pdf`,
                    url: renovacao.anexo_url,
                  }]}
                />
              </>
            )}
          </motion.div>
        {(relationSnapshot?.documento || linkedWithdrawals.length > 0) && <section id="renovacao-relacoes" aria-label="Relações deste evento" className="scroll-mt-24 space-y-2 rounded-[24px] border border-surface-border/50 bg-surface p-4"><div><p className="font-mono text-[8px] font-bold uppercase tracking-[0.18em] text-ink-muted">Relações comprovadas</p><h2 className="mt-1 text-sm font-semibold text-ink-primary">Documento e retiradas</h2></div>{relationSnapshot?.documento?.type==="receita" && <div className="rounded-xl bg-surface-raised p-3 text-xs text-ink-muted"><p>Emissão registrada: {prescriptionDay(relationSnapshot.documento.metadata?.prescription_date) ? formatDateDisplay(prescriptionDay(relationSnapshot.documento.metadata?.prescription_date)!) : "Não informada"}</p><p className="mt-1">Vencimento registrado no documento: {prescriptionDay(relationSnapshot.documento.metadata?.expiry_date) ? formatDateDisplay(prescriptionDay(relationSnapshot.documento.metadata?.expiry_date)!) : "Não informado"}</p><p className="mt-1 text-[10px]">Datas documentais não confirmam, por si só, validade legal ou disponibilidade para nova dispensação.</p></div>}{relationSnapshot?.documento?.id && <button type="button" onClick={()=>router.push(withReturnTarget(`/saude/documentos/detalhes?id=${encodeURIComponent(relationSnapshot.documento!.id!)}`,`/saude/renovacao/detalhes?id=${encodeURIComponent(renovacao.id!)}`))} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-violet-400/20 bg-violet-400/[0.06] px-3 text-left text-xs font-semibold text-violet-200"><FileText size={14}/><span className="flex-1">{relationSnapshot.documento.title||"Documento de saúde vinculado"}</span><ChevronRight size={14}/></button>}{linkedWithdrawals.map(item=><button type="button" key={item.id} onClick={()=>router.push(withReturnTarget(`/saude/retiradas/detalhes?id=${encodeURIComponent(item.id!)}`,`/saude/renovacao/detalhes?id=${encodeURIComponent(renovacao.id!)}`))} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-3 text-left text-xs font-semibold text-emerald-300"><Receipt size={14}/><span className="flex-1">{item.renovacao_realizada_id===renovacao.id?"Recebimento":"Origem"} · retirada de {formatDateDisplay(item.data)}</span><ChevronRight size={14}/></button>)}</section>}

          {/* ==================================================
              SUS
              ================================================== */}

          {renovacao.tipo_aquisicao ===
            "sus" && (
            <motion.div id="renovacao-sus"
              variants={
                fadeUp
              }
              initial="initial"
              animate="animate"
              transition={{
                delay:
                  0.04,
              }}
              className="scroll-mt-24 space-y-3 [content-visibility:auto] [contain-intrinsic-size:260px]"
            >
              <SectionTitle
                icon={
                  <Receipt
                    size={
                      15
                    }
                  />
                }
                title="Retirada SUS"
              />

              <div className="space-y-3">
                {renovacao.data_proxima_retirada && (
                  <DetailInfoRow
                    icon={
                      <Calendar
                        size={
                          14
                        }
                      />
                    }
                    iconClassName="bg-emerald-400/10 text-emerald-400"
                    label="Próxima data informada para retorno"
                  >
                    <p className="font-mono text-sm font-semibold text-ink-primary">
                      {formatDateDisplay(
                        renovacao.data_proxima_retirada
                      )}
                    </p>
                  </DetailInfoRow>
                )}

                {renovacao.exige_nova_receita !==
                  undefined && (
                  <DetailInfoRow
                    icon={
                      renovacao.exige_nova_receita ? (
                        <FileWarning
                          size={
                            14
                          }
                        />
                      ) : (
                        <CheckCircle2
                          size={
                            14
                          }
                        />
                      )
                    }
                    iconClassName={
                      renovacao.exige_nova_receita
                        ? "bg-amber-400/10 text-amber-400"
                        : "bg-emerald-400/10 text-emerald-400"
                    }
                    label="Nova receita no próximo retorno"
                  >
                    <p className="text-sm font-semibold text-ink-primary">
                      {renovacao.exige_nova_receita
                        ? "Informada como necessária"
                        : "Não informada como necessária"}
                    </p>
                  </DetailInfoRow>
                )}
              </div>
            </motion.div>
          )}

          {/* ==================================================
              DADOS DO PRODUTO
              ================================================== */}

          {(renovacao.lote ||
            readPackageEvidenceSS7(renovacao.observacoes) ||
            readManufacturerMetadata(renovacao.observacoes).manufacturer ||
            renovacao.validade_produto) && (
            <motion.div id="renovacao-produto"
              variants={
                fadeUp
              }
              initial="initial"
              animate="animate"
              transition={{
                delay:
                  0.06,
              }}
              className="scroll-mt-24 space-y-3 [content-visibility:auto] [contain-intrinsic-size:220px]"
            >
              <SectionTitle
                icon={
                  <Package
                    size={
                      15
                    }
                  />
                }
                title="Dados do Produto"
              />

              <div className="space-y-3">
                {(() => {
                  const evidence = readPackageEvidenceSS7(renovacao.observacoes);
                  return evidence?.medicationId === renovacao.medicamento_id && (
                    <DetailInfoRow icon={<Package size={14}/>} iconClassName="bg-ice/10 text-ice" label="Conferência da embalagem">
                      {describePackageEvidenceSS7(evidence, renovacao.tipo_aquisicao === "sus")}
                    </DetailInfoRow>
                  );
                })()}
                {readManufacturerMetadata(renovacao.observacoes).manufacturer && (
                  <DetailInfoRow icon={<Pill size={14}/>} iconClassName="bg-sky-400/10 text-sky-300" label="Laboratório / fabricante">
                    <ManufacturerBadge manufacturer={readManufacturerMetadata(renovacao.observacoes).manufacturer}/>
                  </DetailInfoRow>
                )}
                {renovacao.lote && (
                  <DetailInfoRow
                    icon={
                      <Package
                        size={
                          14
                        }
                      />
                    }
                    iconClassName="bg-ice/10 text-ice"
                    label="Lote"
                  >
                    <p className="text-sm font-semibold text-ink-primary">
                      {
                        renovacao.lote
                      }
                    </p>
                  </DetailInfoRow>
                )}

                {renovacao.validade_produto && (
                  <DetailInfoRow
                    icon={
                      <Calendar
                        size={
                          14
                        }
                      />
                    }
                    iconClassName="bg-amber-400/10 text-amber-400"
                    label="Validade do produto"
                  >
                    <p className="font-mono text-sm font-semibold text-ink-primary">
                      {formatDateDisplay(
                        renovacao.validade_produto
                      )}
                    </p>
                  </DetailInfoRow>
                )}
              </div>
            </motion.div>
          )}

          {/* ==================================================
              REDE DE APOIO
              ================================================== */}

          {(medico ||
            farmacia ||
            hospital ||
            local) && (
            <motion.div id="renovacao-rede"
              variants={
                fadeUp
              }
              initial="initial"
              animate="animate"
              transition={{
                delay:
                  0.08,
              }}
              className="scroll-mt-24 space-y-3 [content-visibility:auto] [contain-intrinsic-size:260px]"
            >
              <SectionTitle
                icon={
                  <Stethoscope
                    size={
                      15
                    }
                  />
                }
                title="Rede de Apoio"
              />

              <div className="space-y-3">
                {medico && (
                  <DetailInfoRow
                    icon={
                      <Stethoscope
                        size={
                          14
                        }
                      />
                    }
                    iconClassName="bg-ice/10 text-ice"
                    label="Médico"
                  >
                    <button type="button" onClick={()=>router.push(withReturnTarget(`/saude/medicos/detalhes?id=${encodeURIComponent(medico.id!)}`,`/saude/renovacao/detalhes?id=${encodeURIComponent(id)}#renovacao-rede`))} className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-semibold text-ink-primary"><span className="min-w-0 flex-1 break-words">{medico.nome}</span><ChevronRight size={15} className="shrink-0 text-ink-muted"/></button>
                  </DetailInfoRow>
                )}

                {farmacia && (
                  <DetailInfoRow
                    icon={
                      <Store
                        size={
                          14
                        }
                      />
                    }
                    iconClassName="bg-emerald-400/10 text-emerald-400"
                    label={
                      renovacao.tipo_aquisicao ===
                      "sus"
                        ? "Farmácia / Unidade de retirada"
                        : "Farmácia"
                    }
                  >
                    <button type="button" onClick={()=>router.push(withReturnTarget(`/saude/farmacias/detalhes?id=${encodeURIComponent(farmacia.id!)}`,`/saude/renovacao/detalhes?id=${encodeURIComponent(id)}#renovacao-rede`))} className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-semibold text-ink-primary"><span className="min-w-0 flex-1 break-words">{farmacia.nome}</span><ChevronRight size={15} className="shrink-0 text-ink-muted"/></button>
                  </DetailInfoRow>
                )}

                {hospital && (
                  <DetailInfoRow
                    icon={
                      <Building2
                        size={
                          14
                        }
                      />
                    }
                    iconClassName="bg-violet-400/10 text-violet-400"
                    label="Hospital"
                  >
                    <button type="button" onClick={()=>router.push(withReturnTarget(`/saude/hospitais/detalhes?id=${encodeURIComponent(hospital.id!)}`,`/saude/renovacao/detalhes?id=${encodeURIComponent(id)}#renovacao-rede`))} className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-semibold text-ink-primary"><span className="min-w-0 flex-1 break-words">{hospital.nome}</span><ChevronRight size={15} className="shrink-0 text-ink-muted"/></button>
                  </DetailInfoRow>
                )}

                {local && (
                  <DetailInfoRow
                    icon={
                      <MapPin
                        size={
                          14
                        }
                      />
                    }
                    iconClassName="bg-emerald-400/10 text-emerald-400"
                    label="Local / Posto"
                  >
                    <button type="button" onClick={()=>router.push(withReturnTarget(`/saude/locais/detalhes?id=${encodeURIComponent(local.id!)}`,`/saude/renovacao/detalhes?id=${encodeURIComponent(id)}#renovacao-rede`))} className="flex min-h-11 w-full items-center gap-2 text-left text-sm font-semibold text-ink-primary"><span className="min-w-0 flex-1 break-words">{local.nome}</span><ChevronRight size={15} className="shrink-0 text-ink-muted"/></button>
                  </DetailInfoRow>
                )}
              </div>
            </motion.div>
          )}

          {/* ==================================================
              HISTÓRICO
              ================================================== */}

          {historicoRenovacoes.length >
            0 && (
            <ClinicalDisclosure id="renovacao-historico" title="Histórico de renovações" description={`${historicoRenovacoes.length} registros · consultar datas e situações documentadas`} icon={<History size={16}/> }>
              <div className="space-y-2">
                {historicoRenovacoes.map(
                  (
                    item
                  ) => {
                    const validadeItem =
                      analisarValidadeReceita(
                        item.data
                      );

                    const itemVencido =
                      validadeItem.vencida;

                    const itemTemValidade =
                      validadeItem.status !==
                        "sem_data" &&
                      Boolean(
                        validadeItem.dataValidade
                      );

                    return (
                      <button
                        key={
                          item.id
                        }
                        type="button"
                        onClick={
                          () => {
                            trigger(
                              "vibrate"
                            );

                            router.push(
                              withReturnTarget(`/saude/renovacao/detalhes?id=${encodeURIComponent(item.id!)}`,`/saude/renovacao/detalhes?id=${encodeURIComponent(id)}#renovacao-historico`)
                            );
                          }
                        }
                        className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface p-3.5 text-left transition-all active:scale-[0.98]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-ink-primary">
                              {formatDateDisplay(
                                item.data
                              )}
                            </p>

                            {itemTemValidade && (
                              <span
                                className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                                  itemVencido
                                    ? "border-coral/20 bg-coral/10 text-coral"
                                    : "border-emerald-400/20 bg-emerald-400/10 text-emerald-400"
                                }`}
                              >
                                {itemVencido
                                  ? "Expirada"
                                  : "Válida"}
                              </span>
                            )}
                          </div>

                          <p className="mt-0.5 text-xs text-ink-muted">
                            {item.tipo_aquisicao ===
                            "sus"
                              ? "SUS / Governo"
                              : typeof item.preco ===
                                    "number" &&
                                  Number.isFinite(
                                    item.preco
                                  ) &&
                                  item.preco >=
                                    0
                                ? formatCurrency(
                                    item.preco
                                  )
                                : "Valor não informado"}
                          </p>
                        </div>

                        <ChevronRight
                          size={
                            14
                          }
                          className="shrink-0 text-ink-faint"
                        />
                      </button>
                    );
                  }
                )}
              </div>
            </ClinicalDisclosure>
          )}

          {/* ==================================================
              CONTEXTO
              ================================================== */}

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            transition={{
              delay:
                0.12,
            }}
            className="rounded-[24px] border border-surface-border/40 bg-surface/60 p-4"
          >
            <div className="flex items-start gap-3">
              <Pill
                size={
                  16
                }
                className={`mt-0.5 shrink-0 ${theme.textClass}`}
              />

              <div>
                <p className="text-xs font-semibold text-ink-primary">
                  Registro histórico
                </p>

                <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                  {eventPresentation?.effect}
                  {eventPresentation?.planned&&legacyCommitment&&<span className="mt-1 block">O compromisso vinculado preserva a situação atual; este planejamento não é um recebimento.</span>}
                </p>
              </div>
            </div>
          </motion.div>
        </section>

        {eventPresentation?.planned&&!legacyCommitment&&renovacao.id&&<div className="mx-5 mt-4"><button type="button" onClick={()=>router.push("/saude/retiradas/nova?"+new URLSearchParams({medicamento_id:renovacao.medicamento_id,legacy_plan_id:renovacao.id!,tipo:renovacao.tipo_aquisicao==="sus"?"sus":"farmacia",return_to:`/saude/renovacao/detalhes?id=${encodeURIComponent(renovacao.id!)}`}).toString())} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-ice/25 bg-ice/10 px-3 text-left text-sm font-semibold text-ice"><Calendar size={17}/><span className="flex-1">Organizar compromisso de aquisição</span><ChevronRight size={16}/></button></div>}

        {!relationSnapshot?.documento && renovacao.id && user?.id && activePersonId && <Macro02HistoricalReferenceNotice key={user.id+":"+activePersonId+":"+renovacao.id} uid={user.id} personId={activePersonId} renewalId={renovacao.id} medicationId={renovacao.medicamento_id} localMissing={Boolean(renovacao.document_id)}/>}
        {renovacao.id && renovacao.data_aquisicao && readManufacturerMetadata(renovacao.observacoes).manufacturer && (
          <div className="px-5">
            <ManufacturerExperiencePanelM127
              key={renovacao.id}
              acquisitionId={renovacao.id}
              manufacturer={readManufacturerMetadata(renovacao.observacoes).manufacturer!}
              observations={renovacao.observacoes}
              onSave={(notes) => updateRenovacao(renovacao.id!, { observacoes: notes })}
            />
          </div>
        )}
        {renovacao.id && renovacao.data_aquisicao && readManufacturerMetadata(renovacao.observacoes).manufacturer && (
          <div className="px-5">
            <ManufacturerTransitionPanelM129
              key={`transition-${renovacao.id}`}
              acquisition={renovacao}
              history={relationSnapshot?.manufacturerHistory??historicoRenovacoes}
              medication={medicamento}
              onSave={(nextObservations) => updateRenovacao(renovacao.id!, { observacoes: nextObservations })}
            />
          </div>
        )}
        <div className="px-5 pt-4"><HealthSupplyEntry medicamentoId={renovacao.medicamento_id}/></div>

        <ContextualHealthIntelligence
          entityType="renovacao"
          entityId={renovacao.id}
          relatedEntityType="medicamento"
          relatedEntityId={renovacao.medicamento_id}
          className="mt-5"
        />

        {/* ====================================================
            DELETE MODAL
            ==================================================== */}

        <ConfirmationModal
          isOpen={
            showDeleteModal
          }
          onClose={
            () =>
              setShowDeleteModal(
                false
              )
          }
          onConfirm={
            handleDelete
          }
          title="Excluir Registro"
          message="Excluir esta renovação do histórico? O estoque atual do medicamento não será recalculado automaticamente."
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

// ============================================================
// PAGE
// ============================================================

export default function DetalhesRenovacaoPage() {
  return (
    <Suspense
      fallback={
        <DetailSkeleton />
      }
    >
      <DetalhesRenovacaoContent />
    </Suspense>
  );
}
