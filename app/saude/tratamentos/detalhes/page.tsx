// app/saude/tratamentos/detalhes/page.tsx
"use client";

import {useAuth} from "@/hooks/useAuth";
import {TreatmentIdentityIconR03,useTreatmentIdentityColorResolverR03} from "@/components/saude/TreatmentIdentityR03";
import {treatmentColorR03} from "@/lib/health-profile/treatment-preferences-r03";
import {distinctClinicalAlertMessages} from "@/lib/ui/distinct-clinical-alerts-ux360";
import {useRetiradas} from "@/hooks/useRetiradas";
import {useHealthSupply} from "@/hooks/useHealthSupply";
import {treatmentCareContext} from "@/lib/treatment-care-context";
import {TreatmentCareLinks} from "@/components/saude/TreatmentCareLinks";
import {TreatmentSymptomTimeline} from "@/components/saude/TreatmentSymptomTimeline";
import { TreatmentTimelineRow } from "@/components/saude/TreatmentTimelineRow";
import { TreatmentRegimenA4 } from "@/components/saude/TreatmentRegimenA4";
import {TreatmentVisitBrief} from "@/components/saude/TreatmentVisitBrief";
import {buildTreatmentCareDossier} from "@/lib/health-network/care-continuity";
import { ContextualHealthIntelligence } from "@/components/vault-intelligence/ContextualHealthIntelligence";
import { ClinicalSectionNav } from "@/components/saude/ClinicalSectionNav";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";

import { useRouter, useSearchParams } from "next/navigation";
import { useReturnContext } from "@/hooks/useReturnContext";

import { AnimatePresence, motion } from "framer-motion";

import {
  Activity,
  ArrowLeftRight,
  Building2,
  ChevronRight,
  Clock,
  Edit3,
  FileStack,
  FileText,
  FolderHeart,
  History,
  MapPin,
  Pill,
  Plus,
  Receipt,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from "lucide-react";

import { useHapticFeedback } from "@/lib/haptics";

import { PageTransition } from "@/components/PageTransition";

import { DetailSkeleton } from "@/components/loading/DetailSkeleton";

import { DocumentCard } from "@/components/DocumentCard";

import { useActivePersonId } from "@/hooks/useActivePersonId";
import { useMedicationRegulatoryProfiles } from "@/hooks/useMedicationRegulatoryProfiles";
import { getMedicationRegulatorySurface } from "@/lib/medication-regulatory-visual";
import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";

import { useDocumentActions } from "@/hooks/useDocuments";
import { loadTreatmentDetailRelations } from "@/lib/treatment-detail-relations";

import { useMounted } from "@/hooks/useMounted";

import type {
  Cid,
  Document,
  Hospital,
  LocalSaude,
  Medico,
  Medicamento,
  Renovacao,
  Tratamento,
} from "@/lib/types";

import {
  isReceitaAtualVencida,analisarTratamento,
  calcularEconomia,
  gerarLinhaDoTempoSaude,
  getCidInsights,
  isReceitaVencidaSegura,
  sugerirRenovacao,
} from "@/lib/health-insights";

import type { HealthTimelineEvent, PersonScoped } from "@/lib/health-insights";

import { formatCurrency, getClinicalTheme, getLocalTodayISO } from "@/lib/health-utils";

import {
  DetailInfoRow,
  SectionTitle,
  StatCard,
} from "@/components/detail/DetailComponents";

// ============================================================
// ANIMAÇÕES
// ============================================================

const listVariants = {
  hidden: {
    opacity: 0,
  },

  show: {
    opacity: 1,

    transition: {
      staggerChildren: 0.04,
    },
  },
};

const cardVariants = {
  hidden: {
    opacity: 0,
    y: 10,
  },

  show: {
    opacity: 1,
    y: 0,

    transition: {
      duration: 0.22,

      ease: [0.16, 1, 0.3, 1],
    },
  },
};

const fadeUp = {
  initial: {
    opacity: 0,
    y: 15,
  },

  animate: {
    opacity: 1,
    y: 0,
  },
};

// ============================================================
// TIPOS
// ============================================================

interface MedicamentoComAlertas extends Medicamento {
  receitaVencida: boolean;

  insight: ReturnType<typeof sugerirRenovacao>;
}

interface DocumentMetadata {
  tratamento_id?: string;

  cid_id?: string;

  [key: string]: unknown;
}

type DocumentPersonScoped = Document & {
  person_id?: string;
};

interface EconomiaMedicamento {
  medicamento: Medicamento;

  economia: NonNullable<ReturnType<typeof calcularEconomia>>;
}

// ============================================================
// HELPERS
// ============================================================

function formatDateDisplay(isoStr?: string | null): string {
  if (!isoStr) {
    return "";
  }

  const parts = isoStr.split("-");

  if (parts.length !== 3) {
    return isoStr;
  }

  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getPrecoSeguro(value: Renovacao["preco"]): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return 0;
  }

  return value;
}

function belongsToPerson<
  T extends {
    person_id?: string;
  },
>(item: T, personId: string): item is PersonScoped<T> {
  return item.person_id === personId;
}

function getTimelineHref(event: HealthTimelineEvent): string | null {
  if (!event.entidadeId) {
    return null;
  }

  const routes: Partial<Record<HealthTimelineEvent["tipo"], string>> = {
    renovacao: "/saude/renovacao/detalhes",

    registro_saude: "/saude/registros/detalhes",

    consulta: "/saude/consultas/detalhes",

    exame: "/saude/exames/detalhes",

    cirurgia: "/saude/cirurgias/detalhes",
  };

  const route = routes[event.tipo];

  return route ? `${route}?id=${encodeURIComponent(event.entidadeId)}` : null;
}

function TimelineEventIcon({ tipo }: { tipo: HealthTimelineEvent["tipo"] }) {
  const Icon =
    tipo === "consulta"
      ? Stethoscope
      : tipo === "exame"
        ? FileStack
        : tipo === "cirurgia"
          ? Activity
          : tipo === "registro_saude"
            ? TrendingUp
            : Receipt;

  return <Icon size={15} />;
}

function getStatusLabel(status: Tratamento["status"]): string {
  if (status === "ativo") {
    return "Em andamento";
  }

  if (status === "concluido") {
    return "Concluído";
  }

  return "Suspenso";
}

// ============================================================
// CONTENT
// ============================================================

function TratamentoContent() {
  const resolveTreatmentColor = useTreatmentIdentityColorResolverR03();
  const { trigger } = useHapticFeedback();

  const router = useRouter();
  const { goBack } = useReturnContext("/saude/tratamentos");

  const searchParams = useSearchParams();

  const id = searchParams.get("id") || "";

  const { activePersonId, loading: personLoading } = useActivePersonId();
  const {user, loading: authLoading}=useAuth();
  const {retiradas}=useRetiradas();
  const supply=useHealthSupply();

  const { favoriteDocument } = useDocumentActions();

  const mounted = useMounted();

  // ==========================================================
  // ESTADO
  // ==========================================================

  const relationSnapshot = useLiveQuery(
    () => id && activePersonId && user?.id
      ? loadTreatmentDetailRelations({ treatmentId: id, userId: user.id, personId: activePersonId })
      : undefined,
    [id, activePersonId, user?.id],
  );
  const isLoading = Boolean(id && (personLoading || authLoading || (activePersonId && user?.id && relationSnapshot === undefined)));
  const tratamento = relationSnapshot?.tratamento ?? null;
  const linkedMedicamentos = relationSnapshot?.medicamentos ?? [];
  const possibleMedications = relationSnapshot?.possibleMedications ?? [];
  const renovacoes = relationSnapshot?.renovacoes ?? [];
  const cids = relationSnapshot?.cids ?? [];
  const medicos = relationSnapshot?.medicos ?? [];
  const hospitais = relationSnapshot?.hospitais ?? [];
  const locais = relationSnapshot?.locais ?? [];
  const consultas = relationSnapshot?.consultas ?? [];
  const exames = relationSnapshot?.exames ?? [];
  const cirurgias = relationSnapshot?.cirurgias ?? [];
  const registros = relationSnapshot?.registros ?? [];
  const documentosDaPessoa = relationSnapshot?.documentos ?? [];

  const [isMenuFlutuanteOpen, setIsMenuFlutuanteOpen] = useState(false);

  const [dismissEconomia, setDismissEconomia] = useState(false);

  // ==========================================================
  // PREFERÊNCIA LOCAL DO CARD DE ECONOMIA
  // ==========================================================

  useEffect(() => {
    if (typeof window === "undefined" || !id) {
      return;
    }

    const stored = localStorage.getItem(`dismissEconomia_${id}`);

    setDismissEconomia(stored === "true");
  }, [id]);

  // ==========================================================
  // FECHAR MENU FLUTUANTE
  // ==========================================================

  useEffect(() => {
    if (!isMenuFlutuanteOpen) {
      return;
    }

    const handleClickOutside = () => {
      setIsMenuFlutuanteOpen(false);
    };

    document.addEventListener("click", handleClickOutside);

    return () => {
      document.removeEventListener("click", handleClickOutside);
    };
  }, [isMenuFlutuanteOpen]);

  // ==========================================================
  // MEDICAMENTOS VINCULADOS
  // ==========================================================


  // ==========================================================
  // RENOVAÇÕES DO TRATAMENTO
  // ==========================================================

  const careContext=useMemo(()=>treatmentCareContext(tratamento,linkedMedicamentos,documentosDaPessoa,renovacoes,retiradas,supply.data,user?.id||"",activePersonId||""),[tratamento,linkedMedicamentos,documentosDaPessoa,renovacoes,retiradas,supply.data,user?.id,activePersonId]);
  // V227 — account/person scoped clinical visit projection, never inferred by names.
  const careDossier=useMemo(()=>buildTreatmentCareDossier({
    personId:activePersonId||"",userId:user?.id||"",today:getLocalTodayISO(),treatment:tratamento,
    medications:linkedMedicamentos,records:registros,consultations:consultas,exams:exames,surgeries:cirurgias,documents:documentosDaPessoa,
  }),[activePersonId,user?.id,tratamento,linkedMedicamentos,registros,consultas,exames,cirurgias,documentosDaPessoa]);
  const linkedRenovacoes=careContext.renewals;
  const linkedMedicamentosById = useMemo(
    () => new Map(linkedMedicamentos.flatMap((medicamento) => medicamento.id ? [[medicamento.id, medicamento] as const] : [])),
    [linkedMedicamentos],
  );
  const linkedRenovacoesByMedication = useMemo(() => {
    const index = new Map<string, typeof linkedRenovacoes>();
    for (const renovacao of linkedRenovacoes) {
      if (!renovacao.medicamento_id) continue;
      const rows = index.get(renovacao.medicamento_id);
      if (rows) rows.push(renovacao);
      else index.set(renovacao.medicamento_id, [renovacao]);
    }
    return index;
  }, [linkedRenovacoes]);

  // ==========================================================
  // INTELIGÊNCIA DO TRATAMENTO
  // ==========================================================

  const tratamentoInsight = useMemo(() => {
    if (!tratamento) {
      return null;
    }

    return analisarTratamento({
      tratamento,
      medicamentos: linkedMedicamentos,
      renovacoes: linkedRenovacoes,
    });
  }, [tratamento, linkedMedicamentos, linkedRenovacoes]);

  // ==========================================================
  // DOCUMENTOS DO TRATAMENTO
  // ==========================================================

  const linkedDocuments=careContext.documents;

  // ==========================================================
  // HISTÓRICO CLÍNICO RELACIONAL
  // ==========================================================

  const linkedConsultas = useMemo(
    () =>
      consultas.filter(
        (consulta) => consulta.tratamento_ids?.includes(id) === true,
      ),
    [consultas, id],
  );

  const linkedExames = useMemo(
    () => exames.filter((exame) => exame.tratamento_ids?.includes(id) === true),
    [exames, id],
  );

  const linkedCirurgias = useMemo(
    () =>
      cirurgias.filter(
        (cirurgia) => cirurgia.tratamento_ids?.includes(id) === true,
      ),
    [cirurgias, id],
  );

  const linkedRegistros = useMemo(
    () =>
      registros.filter(
        (registro) => registro.tratamento_ids?.includes(id) === true,
      ),
    [registros, id],
  );

  // ==========================================================
  // CIDS
  // ==========================================================

  const cidsVinculados = useMemo(() => {
    const ids = new Set(tratamento?.cid_ids || []);

    if (ids.size === 0) {
      return [];
    }

    return cids.filter((cid) => Boolean(cid.id && ids.has(cid.id)));
  }, [cids, tratamento?.cid_ids]);

  const cidsInsights = useMemo(() => {
    return cidsVinculados.map((cid: Cid) => ({
      ...cid,

      insight: getCidInsights(cid.codigo),
    }));
  }, [cidsVinculados]);

  // ==========================================================
  // REDE DE APOIO
  // ==========================================================

  const linkedMedicos = useMemo(() => {
    const ids = new Set<string>();

    for (const medicoId of tratamento?.medico_ids || []) {
      ids.add(medicoId);
    }

    for (const medicamento of linkedMedicamentos) {
      if (medicamento.medico_id) {
        ids.add(medicamento.medico_id);
      }
    }

    return medicos.filter((medico: Medico) =>
      Boolean(medico.id && ids.has(medico.id)),
    );
  }, [medicos, linkedMedicamentos, tratamento?.medico_ids]);

  const linkedHospitais = useMemo(() => {
    const ids = new Set(tratamento?.hospital_ids || []);

    return hospitais.filter((hospital: Hospital) =>
      Boolean(hospital.id && ids.has(hospital.id)),
    );
  }, [hospitais, tratamento?.hospital_ids]);

  const linkedLocais = useMemo(() => {
    const ids = new Set(tratamento?.local_ids || []);

    return locais.filter((local: LocalSaude) =>
      Boolean(local.id && ids.has(local.id)),
    );
  }, [locais, tratamento?.local_ids]);

  // ==========================================================
  // INTELIGÊNCIA DOS MEDICAMENTOS
  // ==========================================================

  const medicamentosComAlertas = useMemo(() => {
    return linkedMedicamentos.map(
      (medicamento): MedicamentoComAlertas => ({
        ...medicamento,

        receitaVencida: isReceitaAtualVencida(medicamento),

        insight: sugerirRenovacao(medicamento),
      }),
    );
  }, [linkedMedicamentos]);

  const regulatoryProfiles =
    useMedicationRegulatoryProfiles(linkedMedicamentos);

  const medicamentosAtivos = useMemo(
    () =>
      medicamentosComAlertas.filter(
        (medicamento) => medicamento.status !== "descontinuado",
      ),
    [medicamentosComAlertas],
  );

  const medicamentosDescontinuados = useMemo(
    () =>
      medicamentosComAlertas.filter(
        (medicamento) => medicamento.status === "descontinuado",
      ),
    [medicamentosComAlertas],
  );

  const medicamentosPrecisandoAtencao = useMemo(
    () =>
      medicamentosAtivos.filter(
        (medicamento) =>
          medicamento.receitaVencida || medicamento.insight?.deveRenovar,
      ),
    [medicamentosAtivos],
  );

  // ==========================================================
  // HISTÓRICO FINANCEIRO
  // ==========================================================

  const custoHistorico = useMemo(
    () =>
      linkedRenovacoes.reduce(
        (total, renovacao) => total + getPrecoSeguro(renovacao.preco),
        0,
      ),
    [linkedRenovacoes],
  );

  const aquisicoesComPreco = useMemo(
    () =>
      linkedRenovacoes.filter(
        (renovacao) => getPrecoSeguro(renovacao.preco) > 0,
      ).length,
    [linkedRenovacoes],
  );

  // ==========================================================
  // ECONOMIA
  // ==========================================================

  const economiasPorMedicamento = useMemo<EconomiaMedicamento[]>(() => {
    const result: EconomiaMedicamento[] = [];

    for (const medicamento of linkedMedicamentos) {
      if (!medicamento.id) {
        continue;
      }

      const historico = linkedRenovacoesByMedication.get(medicamento.id) || [];

      const economia = calcularEconomia(historico);

      if (
        !economia ||
        !Number.isFinite(economia.percentual) ||
        !Number.isFinite(economia.economia)
      ) {
        continue;
      }

      result.push({
        medicamento,
        economia,
      });
    }

    return result;
  }, [linkedMedicamentos, linkedRenovacoesByMedication]);

  // ==========================================================
  // SUS
  // ==========================================================

  const statsSus = useMemo(() => {
    const total = linkedMedicamentos.length;

    const totalSus = linkedMedicamentos.filter(
      (medicamento) => medicamento.tipo_aquisicao === "sus",
    ).length;

    return {
      total,

      totalSus,

      hasSus: totalSus > 0,

      isAllSus: total > 0 && totalSus === total,
    };
  }, [linkedMedicamentos]);

  // ==========================================================
  // PANORAMA LONGITUDINAL
  // ==========================================================

  const panorama = useMemo(() => {
    const primeiraAquisicao =
      linkedRenovacoes.length > 0
        ? linkedRenovacoes[linkedRenovacoes.length - 1]?.data_aquisicao ||
          linkedRenovacoes[linkedRenovacoes.length - 1]?.data
        : undefined;

    const ultimaAquisicao =
      linkedRenovacoes[0]?.data_aquisicao || linkedRenovacoes[0]?.data;

    return {
      renovacoes: linkedRenovacoes.length,

      primeiraAquisicao,

      ultimaAquisicao,

      medicamentosAtivos: medicamentosAtivos.length,

      medicamentosDescontinuados: medicamentosDescontinuados.length,

      medicamentosPrecisandoAtencao: medicamentosPrecisandoAtencao.length,
    };
  }, [
    linkedRenovacoes,
    medicamentosAtivos.length,
    medicamentosDescontinuados.length,
    medicamentosPrecisandoAtencao.length,
  ]);

  // ==========================================================
  // LINHA DO TEMPO DO TRATAMENTO
  //
  // A página resolve o grafo relacional. O cérebro recebe
  // somente registros da pessoa ativa e já limitados a este
  // tratamento, mantendo sua independência de React e Dexie.
  // ==========================================================

  const timeline = useMemo<HealthTimelineEvent[]>(() => {
    if (
      !activePersonId ||
      !tratamento ||
      !belongsToPerson(tratamento, activePersonId)
    ) {
      return [];
    }

    return gerarLinhaDoTempoSaude(
      {
        personId: activePersonId,

        medicamentos: linkedMedicamentos.filter((medicamento) =>
          belongsToPerson(medicamento, activePersonId),
        ),

        doseLogs: [],

        renovacoes: linkedRenovacoes.filter((renovacao) =>
          belongsToPerson(renovacao, activePersonId),
        ),

        tratamentos: [tratamento],

        registrosSaude: linkedRegistros.filter((registro) =>
          belongsToPerson(registro, activePersonId),
        ),

        consultas: linkedConsultas.filter((consulta) =>
          belongsToPerson(consulta, activePersonId),
        ),

        exames: linkedExames.filter((exame) =>
          belongsToPerson(exame, activePersonId),
        ),

        cirurgias: linkedCirurgias.filter((cirurgia) =>
          belongsToPerson(cirurgia, activePersonId),
        ),

        cids: cidsVinculados.filter((cid) =>
          belongsToPerson(cid, activePersonId),
        ),

        documentos: linkedDocuments.filter((documento) =>
          belongsToPerson(documento, activePersonId),
        ),

        retiradas: careContext.withdrawals,
      },
      12,
    );
  }, [
    activePersonId,
    tratamento,
    linkedMedicamentos,
    linkedRenovacoes,
    linkedRegistros,
    linkedConsultas,
    linkedExames,
    linkedCirurgias,
    cidsVinculados,
    linkedDocuments,
    careContext.withdrawals,
  ]);

  // ==========================================================
  // LOADING
  // ==========================================================

  if (!mounted || isLoading) {
    return <DetailSkeleton />;
  }

  if (!tratamento) {
    return (
      <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-void px-6 text-center">
        <FolderHeart size={36} className="text-ink-muted" />

        <p className="mt-4 font-semibold text-ink-primary">
          Tratamento não encontrado
        </p>

        <p className="mt-1 max-w-sm text-sm text-ink-muted">
          O registro não existe ou não pertence à pessoa ativa.
        </p>

        <button
          type="button"
          onClick={() => goBack()}
          className="mt-5 rounded-full bg-ice px-5 py-2.5 text-sm font-semibold text-void"
        >
          Voltar
        </button>
      </main>
    );
  }

  // ==========================================================
  // HANDLERS
  // ==========================================================

  const handleFavoriteToggle = async (docId: string) => {
    await favoriteDocument(docId);

    trigger("vibrate");
  };

  const handleDismissEconomia = () => {
    if (typeof window !== "undefined" && id) {
      localStorage.setItem(`dismissEconomia_${id}`, "true");
    }

    setDismissEconomia(true);

    trigger("vibrate");
  };

  // ==========================================================
  // MENU
  // ==========================================================

  const menuOptions = [
    {
      id: "adicionar-cid",

      label: "Adicionar CID",

      icon: FolderHeart,

      path: `/saude/cids?tratamento_id=${id}`,
    },

    {
      id: "novo-medicamento",

      label: "Novo Medicamento",

      icon: Pill,

      path: `/saude/medicamentos/novo?tratamento_id=${id}`,
    },

    {
      id: "adicionar-documento",

      label: "Adicionar Documento",

      icon: FileText,

      path: `/saude/documentos/novo?tratamento_id=${id}`,
    },

    {
      id: "editar-tratamento",

      label: "Editar Tratamento",

      icon: Edit3,

      path: `/saude/tratamentos/editar?id=${id}`,
    },
  ];

  const handleMenuOptionClick = (path: string) => {
    trigger("vibrate");

    setIsMenuFlutuanteOpen(false);

    router.push(path);
  };

  // ==========================================================
  // TEMA
  // ==========================================================

  const treatmentColor = treatmentColorR03(resolveTreatmentColor(tratamento));

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <PageTransition>
      <main className="relative min-h-screen bg-void pb-[calc(8rem+env(safe-area-inset-bottom))] vault-adaptive-tail">
        <header className="sticky top-0 z-30 border-b border-surface-border/30 px-5 pb-4 header-safe-top before:absolute before:inset-0 before:-z-10 before:pointer-events-none before:bg-void/85 before:backdrop-blur-xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  trigger("vibrate");

                  goBack();
                }}
                aria-label="Voltar"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-surface-border/50 bg-surface-raised text-ink-primary transition-transform active:scale-95"
              >
                <ChevronRight size={18} className="rotate-180" />
              </button>

              <div className="min-w-0">
                <p
                  className="font-mono text-[11px] uppercase tracking-[0.28em]" style={{color:treatmentColor}}
                >
                  Painel Clínico
                </p>

                <h1 className="mt-1 min-w-0 break-words font-display text-lg font-semibold leading-snug text-ink-primary">
                  Visão Geral
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();

                    trigger("vibrate");

                    setIsMenuFlutuanteOpen((current) => !current);
                  }}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-ice/20 bg-ice/10 text-ice transition-all hover:bg-ice/20 active:scale-95"
                  aria-label="Adicionar ao tratamento"
                >
                  <Plus size={18} />
                </button>

                <AnimatePresence>
                  {isMenuFlutuanteOpen && (
                    <>
                      <motion.div
                        initial={{
                          opacity: 0,
                        }}
                        animate={{
                          opacity: 1,
                        }}
                        exit={{
                          opacity: 0,
                        }}
                        transition={{
                          duration: 0.16,
                        }}
                        onClick={() => setIsMenuFlutuanteOpen(false)}
                        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
                      />

                      <motion.div
                        initial={{
                          opacity: 0,
                          y: 10,
                          scale: 0.95,
                        }}
                        animate={{
                          opacity: 1,
                          y: 0,
                          scale: 1,
                        }}
                        exit={{
                          opacity: 0,
                          y: 10,
                          scale: 0.95,
                        }}
                        transition={{
                          duration: 0.18,

                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-[18px] border border-surface-border/60 bg-surface shadow-2xl"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <div className="px-3 pb-2 pt-3.5">
                          <p className="text-xs font-medium uppercase tracking-[0.18em] text-ink-faint">
                            Ações
                          </p>
                        </div>

                        <div className="space-y-0.5 px-1.5 pb-2">
                          {menuOptions.map((option) => {
                            const MenuIcon = option.icon;

                            return (
                              <button
                                key={option.id}
                                type="button"
                                onClick={() =>
                                  handleMenuOptionClick(option.path)
                                }
                                className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-ice/8 active:scale-[0.98]"
                              >
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ice/10 text-ice">
                                  <MenuIcon size={15} />
                                </div>

                                <span className="text-sm font-medium text-ink-primary">
                                  {option.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    </>
                  )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                onClick={() => {
                  trigger("vibrate");

                  router.push(`/saude/tratamentos/editar?id=${tratamento.id}`);
                }}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-surface-border/50 bg-surface-raised text-ink-primary transition-all active:scale-95"
                aria-label="Editar tratamento"
              >
                <Edit3 size={16} />
              </button>
            </div>
          </div>
        </header>
        <ContextualHealthIntelligence
          entityType="tratamento"
          entityId={tratamento.id}
          className="pt-4"
        />


        <section className="space-y-4 px-5 pt-5">
          <ClinicalSectionNav label="Áreas do tratamento" layout="grid" density="compact" priorityCount={5} alignTreatmentTabs items={[{id:"tratamento-visao",label:"Visão geral",icon:<Activity size={14}/>},{id:"tratamento-medicamentos",label:"Medicamentos",icon:<Pill size={14}/>,badge:medicamentosAtivos.length},{id:"tratamento-rede",label:"Rede",icon:<Users size={14}/>},{id:"tratamento-linha",label:"Linha clínica",icon:<History size={14}/>,badge:timeline.length},{id:"tratamento-financeiro",label:"Aquisições",icon:<Receipt size={14}/>,badge:panorama.renovacoes}]}/>
          <span id="tratamento-visao" className="block scroll-mt-24" aria-hidden="true"/>
          <motion.div
            variants={fadeUp}
            initial="initial"
            animate="animate"
            className="relative overflow-hidden rounded-[20px] border bg-surface p-4 shadow-sm"
            style={{
              borderLeft: `6px solid ${treatmentColor}`,
              borderColor: `${treatmentColor}55`,
              borderLeftColor: treatmentColor,
            }}
          >
            <div
              className="pointer-events-none absolute -bottom-8 -right-8 z-0 opacity-[0.03]"
            >
              <TreatmentIdentityIconR03 entity={tratamento} size={180}/>
            </div>

            <div className="relative z-10 flex items-start gap-3">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border shadow-sm" style={{borderColor:`${treatmentColor}55`,backgroundColor:`${treatmentColor}15`}}
              >
                <TreatmentIdentityIconR03 entity={tratamento} size={22}/>
              </div>

              <div className="min-w-0 pt-1">
                <h2 className="font-display text-xl font-bold leading-tight text-ink-primary">
                  {tratamento.nome}
                </h2>

                <div className="mt-2 flex items-center gap-2">
                  <span
                    className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                      tratamento.status === "ativo"
                        ? "border border-emerald-400/20 bg-emerald-400/10 text-emerald-400"
                        : tratamento.status === "concluido"
                          ? "border border-ice/20 bg-ice/10 text-ice"
                          : "border border-coral/20 bg-coral/10 text-coral"
                    }`}
                  >
                    {tratamento.status === "ativo" && (
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    )}

                    {getStatusLabel(tratamento.status)}
                  </span>
                </div>
              </div>
            </div>

            {cidsVinculados.length > 0 && (
              <div className="relative z-10 mt-4 rounded-xl border border-surface-border/40 bg-surface-raised/50 p-3">
                <p className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
                  <FolderHeart size={14} className="text-violet-400" />
                  Diagnósticos vinculados
                </p>

                <div className="mt-2 flex flex-wrap gap-2">
                  {cidsInsights.map((cid) => {
                    const cidTheme = getClinicalTheme(
                      cid.descricao || cid.codigo,
                    );

                    const CidIcon = cidTheme.icon;

                    return (
                      <button
                        key={cid.id}
                        type="button"
                        onClick={() => {
                          if (!cid.id) {
                            return;
                          }

                          trigger("vibrate");

                          router.push(`/saude/cids/detalhes?id=${cid.id}`);
                        }}
                        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-left transition-all active:scale-95 ${cidTheme.tagClass}`}
                      >
                        <CidIcon size={12} />

                        {cid.codigo && cid.codigo !== "N/A" && (
                          <span className="text-[10px] font-semibold">
                            {cid.codigo}
                          </span>
                        )}

                        <span className="min-w-0 break-words text-[10px] leading-snug opacity-80">
                          {cid.descricao}
                        </span>

                        {cid.insight && (
                          <Sparkles size={12} className="opacity-80" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {cidsInsights.some((cid) =>
                  Boolean(cid.insight?.alertaClinico),
                ) && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/5 p-2.5">
                    <Sparkles
                      size={16}
                      className="mt-0.5 shrink-0 text-amber-400"
                    />

                    <p className="text-xs leading-relaxed text-ink-muted">
                      <span className="font-medium text-amber-400">
                        Contexto do histórico:
                      </span>{" "}
                      {distinctClinicalAlertMessages(cidsInsights.map((cid) => cid.insight?.alertaClinico)).join(" • ")}
                    </p>
                  </div>
                )}
              </div>
            )}

            {statsSus.hasSus && (
              <div className="relative z-10 mt-3 flex items-start gap-2 rounded-xl border border-emerald-400/15 bg-emerald-400/[0.055] p-2.5">
                <Building2
                  size={16}
                  className="mt-0.5 shrink-0 text-emerald-300"
                />

                <p className="text-xs leading-relaxed text-ink-muted">
                  <span className="font-semibold text-emerald-300">
                    Aquisição registrada via SUS:
                  </span>{" "}
                  {statsSus.isAllSus
                    ? "Todos os medicamentos atualmente vinculados a este tratamento estão cadastrados no Vault com aquisição via SUS."
                    : `${statsSus.totalSus} de ${statsSus.total} medicamentos atualmente vinculados estão cadastrados com aquisição via SUS.`}
                </p>
              </div>
            )}

            {(medicamentosAtivos.length>0 || linkedDocuments.length>0 || panorama.renovacoes>0) && (
            <div data-vault-h05-stats className="relative z-10 mt-4 grid grid-cols-3 gap-1.5 border-t border-surface-border/50 pt-4">
              <StatCard
                icon={<Pill size={14} />}
                label="Em uso"
                value={`${medicamentosAtivos.length}`}
                description="Medicamentos"
              />

              <StatCard
                icon={<FileStack size={14} />}
                label="Documentos"
                value={`${linkedDocuments.length}`}
                description="Vinculados"
              />

              <StatCard
                icon={<Receipt size={14} />}
                label="Aquisições"
                value={`${panorama.renovacoes}`}
                description="Registradas"
              />
            </div>
            )}
          </motion.div>

          <TreatmentCareLinks context={careContext} color={treatmentColor} onNavigate={href=>router.push(href)} loading={supply.loading}/>

          <TreatmentVisitBrief dossier={careDossier} color={treatmentColor} onNavigate={href=>router.push(href)}/>
          <TreatmentSymptomTimeline dossier={careDossier} onNavigate={href=>router.push(href)}/>

          {tratamentoInsight && tratamentoInsight.alertas.length > 0 && (
            <motion.div
              variants={fadeUp}
              initial="initial"
              animate="animate"
              transition={{
                delay: 0.02,
              }}
              className="vault-deferred space-y-2 rounded-[20px] border border-amber-400/20 bg-amber-400/5 p-3.5"
            >
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/20 bg-amber-400/10 text-amber-400">
                  <Sparkles size={17} />
                </span>

                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-400">
                    Inteligência do tratamento
                  </p>

                  <p className="mt-0.5 text-xs text-ink-muted">
                    Análise baseada nos vínculos e status registrados no Vault.
                  </p>
                </div>
              </div>

              {tratamentoInsight.alertas.map((alerta) => (
                <div
                  key={alerta.id}
                  className="rounded-2xl border border-surface-border/50 bg-surface/80 p-3"
                >
                  <p className="text-sm font-semibold text-ink-primary">
                    {alerta.titulo}
                  </p>

                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {alerta.mensagem}
                  </p>

                  {alerta.evidencias.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {alerta.evidencias.map((evidencia) => (
                        <span
                          key={evidencia}
                          className="rounded-full border border-amber-400/15 bg-amber-400/5 px-2 py-1 text-[9px] text-amber-300"
                        >
                          {evidencia}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </motion.div>
          )}

          <TreatmentRegimenA4 treatmentId={tratamento.id!} userId={user?.id || ""} personId={activePersonId || ""} medications={linkedMedicamentos} doctors={medicos} consultations={consultas} documents={documentosDaPessoa} />

          <motion.div id="tratamento-linha"
            variants={fadeUp}
            initial="initial"
            animate="animate"
            transition={{
              delay: 0.03,
            }}
            className="vault-deferred scroll-mt-24 space-y-3"
          >
            <SectionTitle
              icon={<History size={15} />}
              title="Linha do Tempo Clínica"
              action={
                timeline.length > 0 ? (
                  <span className="text-[10px] font-medium text-ink-faint">
                    {timeline.length} evento
                    {timeline.length !== 1 ? "s" : ""}
                  </span>
                ) : undefined
              }
            />

            {timeline.length === 0 ? (
              <p className="rounded-xl border border-surface-border/40 bg-surface/40 px-3 py-2.5 text-xs leading-relaxed text-ink-muted">Nenhum evento clínico vinculado a este tratamento.</p>
            ) : (
              <div className="ml-3 space-y-1.5 border-l-2 border-surface-border/50 pl-4">
                {timeline.map((event) => {
                  const href = getTimelineHref(event);

                  return (
                    <TreatmentTimelineRow
                      key={event.id}
                      title={event.titulo}
                      description={event.descricao}
                      date={formatDateDisplay(event.data)}
                      icon={<TimelineEventIcon tipo={event.tipo} />}
                      disabled={!href}
                      onOpen={() => {
                        if (!href) return;
                        trigger("vibrate");
                        router.push(href);
                      }}
                    />
                  );
                })}
              </div>
            )}
          </motion.div>

          <motion.div
            variants={fadeUp}
            initial="initial"
            animate="animate"
            transition={{
              delay: 0.02,
            }}
            className="vault-deferred scroll-mt-24 space-y-3"
          >
            <SectionTitle
              icon={<Activity size={15} />}
              title="Panorama do Tratamento"
            />

            {(panorama.renovacoes>0 || panorama.medicamentosPrecisandoAtencao>0) ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-[20px] border border-surface-border/50 bg-surface p-3.5">
                <p className="text-xs font-medium uppercase tracking-wider text-ink-faint">
                  Histórico de aquisições
                </p>

                <p className="mt-1 font-display text-lg font-semibold text-ink-primary">
                  {panorama.renovacoes}
                </p>

                <p className="mt-0.5 text-xs text-ink-muted">
                  {panorama.ultimaAquisicao
                    ? `Última em ${formatDateDisplay(panorama.ultimaAquisicao)}`
                    : "Nenhuma aquisição registrada"}
                </p>
              </div>

              <div className="rounded-[20px] border border-surface-border/50 bg-surface p-3.5">
                <p className="text-xs font-medium uppercase tracking-wider text-ink-faint">
                  Atenção atual
                </p>

                <p className="mt-1 font-display text-lg font-semibold text-ink-primary">
                  {panorama.medicamentosPrecisandoAtencao}
                </p>

                <p className="mt-0.5 text-xs text-ink-muted">
                  Receita ou renovação sinalizada
                </p>
              </div>
            </div>
            ) : <p className="rounded-xl border border-surface-border/40 bg-surface/40 px-3 py-2.5 text-xs text-ink-muted">Sem aquisições ou pendências registradas para este tratamento.</p>}

            {panorama.primeiraAquisicao &&
              panorama.ultimaAquisicao &&
              panorama.primeiraAquisicao !== panorama.ultimaAquisicao && (
                <p className="px-1 text-xs leading-relaxed text-ink-muted">
                  O histórico de aquisições associado a este tratamento vai de{" "}
                  <span className="font-medium text-ink-primary">
                    {formatDateDisplay(panorama.primeiraAquisicao)}
                  </span>{" "}
                  até{" "}
                  <span className="font-medium text-ink-primary">
                    {formatDateDisplay(panorama.ultimaAquisicao)}
                  </span>
                  .
                </p>
              )}
          </motion.div>

          <motion.div id="tratamento-financeiro"
            variants={fadeUp}
            initial="initial"
            animate="animate"
            transition={{
              delay: 0.04,
            }}
            className="vault-deferred scroll-mt-24 space-y-3"
          >
            <SectionTitle
              icon={<Receipt size={15} />}
              title="Histórico de Aquisições"
            />

            <div className="rounded-[20px] border border-surface-border/50 bg-surface p-3.5">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-ink-faint">
                    Valor registrado
                  </p>

                  <p className="mt-1 font-display text-xl font-semibold text-ink-primary">
                    {aquisicoesComPreco > 0
                      ? formatCurrency(custoHistorico)
                      : "Sem valores"}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs font-medium text-ink-primary">
                    {aquisicoesComPreco} compra
                    {aquisicoesComPreco !== 1 ? "s" : ""} com preço
                  </p>

                  <p className="mt-0.5 text-xs text-ink-muted">
                    Soma apenas eventos de aquisição
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {economiasPorMedicamento.length > 0 && !dismissEconomia && (
            <motion.div
              initial={{
                opacity: 0,
                y: 10,
              }}
              animate={{
                opacity: 1,
                y: 0,
              }}
              className="vault-deferred space-y-2 rounded-[20px] border border-surface-border/50 bg-surface p-3.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink-primary">
                    Variação recente de preço
                  </p>

                  <p className="mt-0.5 text-xs text-ink-muted">
                    Comparação feita separadamente por medicamento.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDismissEconomia}
                  className="shrink-0 rounded-full p-1.5 transition-colors hover:bg-surface-raised"
                  aria-label="Ocultar análise de preço"
                >
                  <X size={16} className="text-ink-muted" />
                </button>
              </div>

              <div className="space-y-2 pt-1">
                {economiasPorMedicamento.slice(0, 3).map((item) => {
                  const melhorou = item.economia.economia > 0;

                  return (
                    <div
                      key={item.medicamento.id}
                      className={`flex items-start gap-3 rounded-2xl border p-3 ${
                        melhorou
                          ? "border-emerald-500/20 bg-emerald-500/5"
                          : "border-coral/20 bg-coral/5"
                      }`}
                    >
                      <div
                        className={`mt-0.5 rounded-full p-1.5 ${
                          melhorou
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-coral/15 text-coral"
                        }`}
                      >
                        {melhorou ? (
                          <TrendingDown size={15} />
                        ) : (
                          <TrendingUp size={15} />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-ink-primary">
                          {item.medicamento.nome}
                        </p>

                        <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                          {melhorou
                            ? `Última aquisição ficou ${formatCurrency(
                                Math.abs(item.economia.economia),
                              )} abaixo da média anterior (${Math.abs(
                                item.economia.percentual,
                              ).toFixed(1)}%).`
                            : `Última aquisição ficou ${formatCurrency(
                                Math.abs(item.economia.economia),
                              )} acima da média anterior (${Math.abs(
                                item.economia.percentual,
                              ).toFixed(1)}%).`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}

          <motion.div id="tratamento-rede"
            variants={fadeUp}
            initial="initial"
            animate="animate"
            transition={{
              delay: 0.04,
            }}
            className="vault-deferred scroll-mt-24 space-y-3"
          >
            <SectionTitle icon={<Users size={15} />} title="Rede de Apoio" />

            {linkedMedicos.length === 0 &&
            linkedHospitais.length === 0 &&
            linkedLocais.length === 0 ? (
              <div className="rounded-[20px] border border-surface-border/50 bg-surface-raised/40 p-4 text-center">
                <p className="text-xs text-ink-muted">
                  Nenhum profissional ou local de saúde vinculado.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {linkedMedicos.map((medico) => (
                  <DetailInfoRow
                    key={medico.id}
                    icon={<Stethoscope size={18} />}
                    iconClassName="bg-sky-400/10 text-sky-300"
                    label="Profissional"
                    action={
                      <ChevronRight size={17} className="text-ink-faint" />
                    }
                  >
                    <button
                      type="button"
                      onClick={() => {
                        trigger("vibrate");

                        router.push(`/saude/medicos/detalhes?id=${medico.id}`);
                      }}
                      className="max-w-full truncate text-left text-sm font-semibold text-ink-primary transition-colors hover:text-sky-300"
                    >
                      Dr(a). {medico.nome}
                    </button>
                  </DetailInfoRow>
                ))}

                {linkedHospitais.map((hospital) => (
                  <DetailInfoRow
                    key={hospital.id}
                    icon={<Building2 size={18} />}
                    iconClassName="bg-rose-400/10 text-rose-300"
                    label="Hospital / Clínica"
                    action={
                      <ChevronRight size={17} className="text-ink-faint" />
                    }
                  >
                    <button
                      type="button"
                      onClick={() => {
                        trigger("vibrate");

                        router.push(
                          `/saude/hospitais/detalhes?id=${hospital.id}`,
                        );
                      }}
                      className="max-w-full truncate text-left text-sm font-semibold text-ink-primary transition-colors hover:text-rose-300"
                    >
                      {hospital.nome}
                    </button>
                  </DetailInfoRow>
                ))}

                {linkedLocais.map((local) => (
                  <DetailInfoRow
                    key={local.id}
                    icon={<MapPin size={18} />}
                    iconClassName="bg-emerald-400/10 text-emerald-400"
                    label="Local de Saúde"
                    action={
                      <ChevronRight size={17} className="text-ink-faint" />
                    }
                  >
                    <button
                      type="button"
                      onClick={() => {
                        trigger("vibrate");

                        router.push(`/saude/locais/detalhes?id=${local.id}`);
                      }}
                      className="max-w-full truncate text-left text-sm font-semibold text-ink-primary transition-colors hover:text-emerald-400"
                    >
                      {local.nome}
                    </button>
                  </DetailInfoRow>
                ))}
              </div>
            )}
          </motion.div>

          {linkedRenovacoes.length > 0 && (
            <motion.div
              variants={fadeUp}
              initial="initial"
              animate="animate"
              transition={{
                delay: 0.05,
              }}
              className="vault-deferred space-y-3"
            >
              <SectionTitle
                icon={<Clock size={15} />}
                title="Últimas Aquisições"
                action={
                  linkedRenovacoes.length > 5 ? (
                    <span className="text-[10px] font-medium text-ink-faint">
                      {linkedRenovacoes.length} registros
                    </span>
                  ) : undefined
                }
              />

              <div className="space-y-2">
                {linkedRenovacoes.slice(0, 5).map((renovacao) => {
                  const medicamento = renovacao.medicamento_id
                    ? linkedMedicamentosById.get(renovacao.medicamento_id)
                    : undefined;

                  return (
                    <button
                      key={renovacao.id}
                      type="button"
                      onClick={() => {
                        if (!renovacao.id) {
                          return;
                        }

                        trigger("vibrate");

                        router.push(
                          `/saude/renovacao/detalhes?id=${renovacao.id}`,
                        );
                      }}
                      className="w-full text-left transition-transform active:scale-[0.99]"
                    >
                      <DetailInfoRow
                        icon={<ShoppingCart size={17} />}
                        iconClassName="bg-emerald-400/10 text-emerald-400"
                        label={formatDateDisplay(
                          renovacao.data_aquisicao || renovacao.data,
                        )}
                        action={
                          <ChevronRight size={16} className="text-ink-faint" />
                        }
                      >
                        <div className="flex min-w-0 items-center justify-between gap-3">
                          <p className="min-w-0 truncate text-sm font-semibold text-ink-primary">
                            {medicamento?.nome || "Medicamento"}
                          </p>

                          {getPrecoSeguro(renovacao.preco) > 0 && (
                            <span className="shrink-0 text-sm font-semibold text-emerald-400">
                              {formatCurrency(renovacao.preco as number)}
                            </span>
                          )}
                        </div>
                      </DetailInfoRow>
                    </button>
                  );
                })}
              </div>

              {linkedRenovacoes.length > 5 && (
                <p className="pt-1 text-center text-xs text-ink-muted">
                  E mais {linkedRenovacoes.length - 5} aquisição(ões).
                </p>
              )}
            </motion.div>
          )}

          <motion.div id="tratamento-medicamentos"
            variants={fadeUp}
            initial="initial"
            animate="animate"
            transition={{
              delay: 0.06,
            }}
            className="vault-deferred scroll-mt-24 space-y-3"
          >
            {/* V130: fornecimento relacional — navigation is filtered by this treatment's medications. */}
            <button type="button" onClick={() => {
              trigger("vibrate");
              router.push(`/saude/fornecimento${medicamentosAtivos.length === 1 && medicamentosAtivos[0].id ? `?medicamento_id=${encodeURIComponent(medicamentosAtivos[0].id)}` : ""}`);
            }} className="flex w-full items-center justify-between gap-3 rounded-[22px] border border-emerald-400/25 bg-emerald-400/5 p-4 text-left">
              <span className="flex items-center gap-3"><FolderHeart size={20} className="text-emerald-300"/><span><span className="block text-sm font-bold text-ink-primary">Fornecimento e documentos</span><span className="block text-[11px] text-ink-muted">SUS, compras e processos relacionados</span></span></span><ChevronRight size={17} className="text-emerald-300"/>
            </button>
            <SectionTitle
              icon={<Pill size={15} />}
              title="Medicamentos em Uso"
              action={
                medicamentosAtivos.length > 0 ? (
                  <span className="text-[10px] font-medium text-ink-faint">
                    {medicamentosAtivos.length} ativo
                    {medicamentosAtivos.length !== 1 ? "s" : ""}
                  </span>
                ) : undefined
              }
            />

            {medicamentosAtivos.length === 0 ? (
              <div className="rounded-[20px] border border-surface-border/50 bg-surface-raised/50 p-4 text-center">
                <p className="text-sm text-ink-muted">
                  Nenhum medicamento ativo com vínculo explícito neste tratamento. Confira os possíveis vínculos ou adicione um medicamento com este tratamento selecionado.
                </p>
                <button type="button" onClick={() => router.push(`/saude/medicamentos/novo?tratamento_id=${encodeURIComponent(id)}`)} className="mt-3 min-h-11 w-full rounded-xl border border-emerald-400/25 bg-emerald-400/[.06] px-3 text-xs font-semibold text-emerald-200">Adicionar medicamento a este tratamento</button>
                <button type="button" onClick={() => router.push("/saude/medicamentos")} className="mt-2 min-h-11 w-full rounded-xl border border-surface-border/60 bg-surface/60 px-3 text-xs font-semibold text-ink-primary">Já está cadastrado? Revisar medicamento existente</button>
                {possibleMedications.length > 0 && <details className="group mt-3 rounded-xl border border-amber-300/20 bg-amber-300/[.05] p-3 text-left"><summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-xs font-semibold text-amber-200">Possíveis vínculos para conferência · {possibleMedications.length}<ChevronRight size={14} className="shrink-0 transition-transform group-open:rotate-90"/></summary><p className="mt-1 text-xs leading-relaxed text-ink-muted">CID em comum não cria associação automaticamente. Abra o cadastro para confirmar o tratamento correto.</p><div className="mt-2 grid gap-2">{possibleMedications.map(candidate => <button type="button" key={candidate.id} onClick={() => {if(candidate.id) router.push(`/saude/medicamentos/editar?id=${encodeURIComponent(candidate.id)}`);}} className="min-h-11 rounded-lg border border-surface-border/60 p-2 text-left text-xs text-ink-primary">{candidate.name} · {candidate.reason} · Revisar cadastro</button>)}</div></details>}
              </div>
            ) : (
              <div className="space-y-3">
                {medicamentosAtivos.map((medicamento) => (
                  <button
                    key={medicamento.id}
                    type="button"
                    onClick={() => {
                      trigger("vibrate");

                      router.push(
                        `/saude/medicamentos/detalhes?id=${medicamento.id}`,
                      );
                    }}
                    className="group relative w-full cursor-pointer rounded-[20px] border border-surface-border/50 bg-surface p-3.5 text-left shadow-sm transition-all hover:border-ice/30 active:scale-[0.98]"
                    style={{
                      borderLeft: `4px solid ${getMedicationRegulatorySurface(medicamento.id ? regulatoryProfiles[medicamento.id] : undefined).rail}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${getMedicationRegulatorySurface(medicamento.id ? regulatoryProfiles[medicamento.id] : undefined).iconClass}`}
                          title={medicamento.id ? regulatoryProfiles[medicamento.id]?.detail : "Classificação regulatória não confirmada"}
                        >
                          <MedicationFormatIcon
                            formato={medicamento.formato}
                            cores={medicamento.cores}
                            size={18}
                          />
                        </div>

                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-2">
                            <p className="truncate text-[15px] font-semibold text-ink-primary">
                              {medicamento.nome}
                            </p>

                            {medicamento.receitaVencida && (
                              <span className="shrink-0 rounded-full bg-coral/20 px-1.5 py-0.5 text-[8px] font-bold uppercase text-coral">
                                Receita vencida
                              </span>
                            )}

                            {!medicamento.receitaVencida &&
                              medicamento.insight?.deveRenovar && (
                                <span className="shrink-0 rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[8px] font-bold uppercase text-amber-400">
                                  Renovar
                                </span>
                              )}
                          </div>

                          <p className="mt-0.5 truncate text-xs text-ink-muted">
                            {medicamento.dosagem}

                            {medicamento.medico
                              ? ` • Dr(a). ${medicamento.medico}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <ChevronRight
                        size={18}
                        className="shrink-0 text-ink-faint transition-colors group-hover:text-ice"
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </motion.div>

          {medicamentosDescontinuados.length > 0 && (
            <motion.div
              variants={fadeUp}
              initial="initial"
              animate="animate"
              transition={{
                delay: 0.08,
              }}
              className="vault-deferred space-y-3"
            >
              <SectionTitle
                icon={<History size={15} />}
                title="Histórico de Medicamentos"
                action={
                  <span className="text-[10px] font-medium text-coral">
                    {medicamentosDescontinuados.length} descontinuado
                    {medicamentosDescontinuados.length !== 1 ? "s" : ""}
                  </span>
                }
              />

              <div className="ml-3 space-y-3 border-l-2 border-surface-border/50 pl-4">
                {medicamentosDescontinuados.map((medicamento) => (
                  <button
                    key={medicamento.id}
                    type="button"
                    onClick={() => {
                      trigger("vibrate");

                      router.push(
                        `/saude/medicamentos/detalhes?id=${medicamento.id}`,
                      );
                    }}
                    className="relative w-full cursor-pointer rounded-2xl border border-coral/10 bg-surface-raised/60 p-3.5 text-left transition-all active:scale-[0.98]"
                  >
                    <div className="absolute -left-[23px] top-4 h-2.5 w-2.5 rounded-full border-2 border-void bg-coral ring-1 ring-surface-border/50" />

                    <div className="mb-1 flex items-start justify-between gap-3">
                      <p className="min-w-0 text-sm font-semibold text-ink-primary opacity-70">
                        {medicamento.nome} {medicamento.dosagem}
                      </p>

                      <span className="shrink-0 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold text-coral">
                        DESCONTINUADO
                      </span>
                    </div>

                    {medicamento.motivo_descontinuacao && (
                      <p className="mb-2 text-xs italic text-ink-muted">
                        {medicamento.motivo_descontinuacao}
                      </p>
                    )}

                    {medicamento.substituido_por_id && (
                      <div className="mt-2 flex w-fit items-center gap-1.5 rounded-md border border-ice/10 bg-ice/10 px-2 py-1 text-[11px] font-medium text-ice">
                        <ArrowLeftRight size={10} />
                        Possui medicamento substituto registrado
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </motion.div>
          )}

          <motion.div
            variants={fadeUp}
            initial="initial"
            animate="animate"
            transition={{
              delay: 0.1,
            }}
            className="vault-deferred space-y-3"
          >
            <SectionTitle
              icon={<FileText size={15} />}
              title="Receitas e Laudos"
              action={
                linkedDocuments.length > 0 ? (
                  <span className="text-[10px] font-medium text-ink-faint">
                    {linkedDocuments.length} documento
                    {linkedDocuments.length !== 1 ? "s" : ""}
                  </span>
                ) : undefined
              }
            />

            {linkedDocuments.length === 0 ? (
              <div className="rounded-[20px] border border-surface-border/50 bg-surface-raised/50 p-4 text-center">
                <p className="text-sm text-ink-muted">
                  Nenhum documento ou laudo vinculado a este tratamento.
                </p>
              </div>
            ) : (
              <motion.div
                variants={listVariants}
                initial="hidden"
                animate="show"
                className="space-y-4"
              >
                {linkedDocuments.map((document) => (
                  <motion.div key={document.id} variants={cardVariants}>
                    <DocumentCard
                      document={document}
                      href={
                        document.id
                          ? `/saude/documentos/detalhes?id=${encodeURIComponent(
                              document.id,
                            )}`
                          : "/saude/documentos"
                      }
                      onFavoriteToggle={handleFavoriteToggle}
                    />
                  </motion.div>
                ))}
              </motion.div>
            )}
          </motion.div>
        </section>
      </main>
    </PageTransition>
  );
}

// ============================================================
// PAGE
// ============================================================

export default function TratamentoPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <TratamentoContent />
    </Suspense>
  );
}
