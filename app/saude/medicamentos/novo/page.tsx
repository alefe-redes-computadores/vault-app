// app/saude/medicamentos/novo/page.tsx
"use client";
import {useSimilarDocumentReview} from "@/hooks/useSimilarDocumentReview";
import {SimilarDocumentReviewSheet} from "@/components/documents/SimilarDocumentReviewSheet";
import {DocumentReviewCancelled} from "@/lib/health-documents/similar-document-review";
import { MedicationPackageConversionSS7 } from "@/components/saude/MedicationPackageConversionSS7";
import { PharmacySelectionCard } from "@/components/saude/PharmacyIdentity";
import { pharmacySearchText } from "@/lib/medications/pharmacy-identity";
import { farmaciasRepository } from "@/lib/repositories/farmacias";
import { formatRegulatoryVerificationDate } from "@/lib/medication-catalog/verification-date";
import { projectMedicationCatalogChoices, uniqueCatalogDraftStrengthV26 } from "@/lib/medications/catalog-review-projection";
import { toggleMedicationIdentityColor } from "@/lib/medications/identity-color-selection";
import { MedicationStableTimeInputM4P2 } from "@/components/saude/MedicationStableTimeInputM4P2";
import { MedicationAppearanceColors, MedicationAppearancePanel } from "@/components/saude/MedicationAppearancePanel";
import { MedicationFormatPicker } from "@/components/saude/MedicationFormatPicker";
import { MedicationIdentityColorPicker } from "@/components/saude/MedicationIdentityColorPicker";
import { MedicationCustomColorEditorM138 } from "@/components/saude/MedicationCustomColorEditorM138";
import { MedicationAdditionalFormatsSheet } from "@/components/saude/MedicationAdditionalFormatsSheet";
import { MedicationCatalogFormatNotice } from "@/components/saude/MedicationCatalogFormatNotice";
import { MedicationCatalogQuickOption } from "@/components/saude/MedicationCatalogQuickOption";
import { resolveMedicationRegulatoryVisual } from "@/lib/medication-regulatory-visual";
import { MedicationCatalogIdentitySummary } from "@/components/saude/MedicationCatalogIdentitySummary";
import { catalogUniquelyInferredFormats } from "@/lib/medications/catalog-unique-formats";
import { useMedicationCatalogDismiss } from "@/hooks/useMedicationCatalogDismiss";
import { selectedMedicationCatalogSnapshot } from "@/lib/medication-catalog/selected-reference";
import { sameMacro02JsonbWire } from "@/lib/dose-premium/cutover-storage-codec";
import { useToast } from "@/components/ToastProvider";
import { readMedicationCreationPointer, reserveMedicationCreationPointer, clearMedicationCreationPointer } from "@/lib/medications/creation-recovery";
import { captureStockCount } from "@/lib/dose-premium/stock-cycle";
import { db } from "@/lib/db";
import { useSyncQueue } from "@/hooks/useSyncQueue";


import {
  buildMedicationRegulatoryContext,
} from "@/lib/medication-catalog/regulatory-context";


import { validateMedication } from "@/lib/medication-intelligence/validate";
import { assessMedicationCatalogQuality } from "@/lib/medication-catalog/data-quality";
import { getMedicationCatalogAuthority } from "@/lib/medication-catalog/authority";
import { Info as InfoIcon } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useRouter,
} from "next/navigation";
import { safeClinicalReturnM150 } from "@/lib/navigation/clinical-return-m150";

import {
  AnimatePresence,
  motion,
} from "framer-motion";

import {
  Activity,
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  Droplet,
  Eraser,
  FileSearch,
  FileText,
  Loader2,
  MapPin,
  Package,
  RefreshCw,
  Store,
  Stethoscope,
  StickyNote,
  Syringe,
  Upload,
  X,
} from "lucide-react";

import {
  useAuth,
} from "@/hooks/useAuth";

import { useMedicationFormDossier } from "@/hooks/useMedicationFormDossier";

import {
  useActivePersonId,
} from "@/hooks/useActivePersonId";

import {
  useHapticFeedback,
} from "@/lib/haptics";

import {
  useSubmitAction,
} from "@/hooks/useSubmitAction";

import {
  deleteFile,
  uploadFile,
} from "@/lib/supabase/storage";

import {
  analisarEstoqueRetroativo,
  getLocalTodayISO,
  suggestRenewalDate,
  VALIDADE_RECEITA_DIAS,
} from "@/lib/health-utils";

import {
  scheduleDoseNotifications,
  requestNotificationPermission,
} from "@/lib/dose-notifications";

import {
  sugerirHorarios,
} from "@/lib/health-insights";

import {
  medicamentosRepository,
} from "@/lib/repositories/medicamentos";
import { doseLogsRepository } from "@/lib/repositories/doseLogs";
import { consultasRepository } from "@/lib/repositories/consultas";
import { TemporaryCourseFields, emptyTemporaryCourseDraft, readTemporaryCourseDraft, type TemporaryCourseDraft } from "@/components/saude/TemporaryCourseFields";
import { ManufacturerFieldM129 } from "@/components/saude/ManufacturerFieldM129";
import { attachManufacturerMetadata } from "@/lib/medications/manufacturer-experience";

import {
  supabaseMedicationCatalogProvider,
} from "@/lib/medication-catalog";

import type {
  MedicationCatalogSearchResult,
} from "@/lib/medication-catalog";

import type {
  MedicationCatalogQuickSearchResult,
} from "@/lib/medication-catalog/supabase-provider";

import {
  documentsRepository,
} from "@/lib/repositories/documents";

import {
  renovacoesRepository,
} from "@/lib/repositories/renovacoes";

import {
  Button,
} from "@/components/ui/Button";

import {
  Input,
} from "@/components/ui/Input";

import {
  TextArea,
} from "@/components/ui/TextArea";

import {
  ConfirmationModal,
} from "@/components/ConfirmationModal";

import {
  PageTransition,
} from "@/components/PageTransition";

import {
  SelectionModal,
} from "@/components/SelectionModal";

import {
  SeletorReceita,
} from "@/components/saude/SeletorReceita";

import {
  CalculadoraGotas,
} from "@/components/saude/CalculadoraGotas";

import {
  SeletorTratamentoModal,
} from "@/components/saude/SeletorTratamentoModal";

import {
  FloatingSpinner,
} from "@/components/loading/FloatingSpinner";

import type {
  Attachment,
  Farmacia,
  Hospital,
  LocalSaude,
  Medico,
  Medicamento,
  TipoReceita,
} from "@/lib/types";
import { brParaIso, handleCurrencyMask, handleTimeMask, isoParaBr, isValidTime, mascaraData, parseCurrency, parsePositiveOptionalNumber } from "@/lib/medications/form-utils";
import { extractCatalogPresentationDosage, formatMatchesCatalog, getCatalogFormatLabel, getEstoqueUnidadePorFormato, inferVaultFormatFromOfficialPresentation, normalizeCatalogComparisonText, normalizeCatalogPresentationText } from "@/lib/medications/catalog-presentation";
import {
  type CatalogPresentationSuggestion,
} from "@/lib/medications/form-presentation";
import { MedicationIdentityPreview } from "@/components/saude/MedicationIdentityPreview";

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

  exit: {
    opacity: 0,
    y: -12,
  },
};

// ============================================================
// PAGE
// ============================================================

export default function NovoMedicamentoPage() {
  const {
    trigger,
  } =
    useHapticFeedback();

  const router =
    useRouter();
  const [showDraftExitR04,setShowDraftExitR04]=useState(false);
  const returnFromCreateR04=()=>safeClinicalReturnM150(new URLSearchParams(window.location.search).get("return_to"),"/saude/medicamentos/novo","/saude/medicamentos");

  const {
    user,
  } =
    useAuth();

  const {
    activePersonId,
  } =
    useActivePersonId();
  const similarity=useSimilarDocumentReview(user?.id,activePersonId);

  const {
    medicos,
    addMedico,
    farmacias,
    addFarmacia,
    hospitais,
    addHospital,
    locais,
    addLocal,
    cids,
  } = useMedicationFormDossier();

  const {
    run,
    isSubmitting,
  } =
    useSubmitAction();

  const isSubmitLocked =
    useRef(
      false
    );

  const { processQueue } = useSyncQueue();
  const {showToast}=useToast();
  const [partialSaveP0,setPartialSaveP0]=useState<{id:string;scope:string;stage:string;localConfirmed?:boolean}|null>(null);
  const [initialReceiptCountP0,setInitialReceiptCountP0]=useState<string|null>(null);
  const dosageAcknowledgementRef =
    useRef<string | null>(null);

  // P6 P3-D2: o ID da consulta é somente uma solicitação de contexto.
  // A autoridade é relida no repositório por conta + pessoa antes de qualquer gravação.
  const [consultationStageD2, setConsultationStageD2] = useState<"none" | "loading" | "valid" | "invalid">("none");
  const [consultationContextD2, setConsultationContextD2] = useState<{
    id: string; user_id: string; person_id: string; medico_id?: string;
    especialidade: string; data: string;
  } | null>(null);
  const [consultationErrorD2, setConsultationErrorD2] = useState("");
  const [postSaveD2, setPostSaveD2] = useState<{
    medicamentoId: string; consultationId: string; pending: boolean;
  } | null>(null);
  const [linkedConsultationD2, setLinkedConsultationD2] = useState<string | null>(null);



  const fileInputRef =
    useRef<HTMLInputElement>(
      null
    );

  // ==========================================================
  // NAVEGAÇÃO
  // ==========================================================

  const [
    currentStep,
    setCurrentStep,
  ] =
    useState(
      1
    );

  const totalSteps =
    3;
  const stepLabels = ["Identidade", "Rotina", "Revisão"] as const;

  // ==========================================================
  // DADOS PRINCIPAIS
  // ==========================================================

  const [
    nome,
    setNome,
  ] =
    useState(
      ""
    );

  const [
    dosagem,
    setDosagem,
  ] =
    useState(
      ""
    );

  const [
    formato,
    setFormato,
  ] =
    useState(
      "comprimido"
    );


  // ==========================================================
  // MEDICATION INTELLIGENCE / CATÁLOGO
  // ==========================================================

  const catalogScopeKey = user?.id && activePersonId ? JSON.stringify([user.id, activePersonId]) : null;
  const catalogScopeRef = useRef(catalogScopeKey);
  catalogScopeRef.current = catalogScopeKey;
  useEffect(()=>{
    setPartialSaveP0(null);
    if(!catalogScopeKey)return;
    try{const pointer=readMedicationCreationPointer(catalogScopeKey);if(pointer)setPartialSaveP0({id:pointer.id,scope:catalogScopeKey,stage:"Cadastro anterior a conferir"});}catch{/* A corrupted or unavailable pointer is checked before submission; never discard it silently. */}
  },[catalogScopeKey]);
  const catalogSelectionEpoch = useRef(0);
  const catalogSelectionScope = useRef<string | null>(null);

  const [
    catalogResults,
    setCatalogResults,
  ] =
    useState<
      MedicationCatalogQuickSearchResult[]
    >(
      []
    );

  const [
    selectedCatalogReferenceId,
    setSelectedCatalogReferenceId,
  ] =
    useState<
      string | null
    >(
      null
    );

  const [
    hydratedCatalogResult,
    setHydratedCatalogResult,
  ] =
    useState<
      MedicationCatalogSearchResult | null
    >(
      null
    );

  const [
    isCatalogSearching,
    setIsCatalogSearching,
  ] =
    useState(
      false
    );

  const [
    isCatalogHydrating,
    setIsCatalogHydrating,
  ] =
    useState(
      false
    );

  const [
    isCatalogOpen,
    setIsCatalogOpen,
  ] =
    useState(
      false
    );

  const [
    isCatalogPresentationOpen,
    setIsCatalogPresentationOpen,
  ] =
    useState(
      true
    );

  const [
    isRegulatoryReviewOpen,
    setIsRegulatoryReviewOpen,
  ] =
    useState(
      true
    );

  const [
    catalogSearchError,
    setCatalogSearchError,
  ] =
    useState(
      false
    );

  const catalogPopoverRef =
    useRef<HTMLDivElement>(
      null
    );


  const [
    isFormatoModalOpen,
    setIsFormatoModalOpen,
  ] =
    useState(
      false
    );

  const [laboratorioEtiqueta, setLaboratorioEtiqueta] = useState("");

  const [
    cores,
    setCores,
  ] =
    useState<string[]>(
      [
        "#FFFFFF",
      ]
    );

  const [
    tipoUso,
    setTipoUso,
  ] =
    useState<
      | "continuo"
      | "temporario"
      | "esporadico"
      | "sos"
    >(
      "continuo"
    );
  const [temporaryCourse, setTemporaryCourse] = useState<TemporaryCourseDraft>(emptyTemporaryCourseDraft);
  const [frascosAdquiridos, setFrascosAdquiridos] = useState("1");
  const [fabricanteAquisicao, setFabricanteAquisicao] = useState("");

  const [
    vezesAoDia,
    setVezesAoDia,
  ] =
    useState(
      "1"
    );

  const [
    primeiroHorario,
    setPrimeiroHorario,
  ] =
    useState(
      "08:00"
    );

  const [
    horarios,
    setHorarios,
  ] =
    useState<string[]>(
      [
        "08:00",
      ]
    );

  /*
   * Quantidade consumida por dose é informação opcional.
   * O Vault nunca assume "1" automaticamente.
   */
  const [
    estoqueUnidadePorDose,
    setEstoqueUnidadePorDose,
  ] =
    useState(
      ""
    );

  // ==========================================================
  // GOTAS
  // ==========================================================

  const isGotas =
    formato ===
    "gota";

  const [
    mlTotal,
    setMlTotal,
  ] =
    useState(
      ""
    );

  /*
   * Não assumimos 20 gotas/ml.
   * Esse valor varia conforme medicamento/dispositivo.
   */
  const [
    gotasPorMl,
    setGotasPorMl,
  ] =
    useState(
      ""
    );

  const [
    estoqueGotasCalculado,
    setEstoqueGotasCalculado,
  ] =
    useState(
      0
    );

  // ==========================================================
  // AQUISIÇÃO
  // ==========================================================

  const [
    tipoAquisicao,
    setTipoAquisicao,
  ] =
    useState<
      | "comprado"
      | "sus"
    >(
      "comprado"
    );

  const [
    dataRetornoSusTexto,
    setDataRetornoSusTexto,
  ] =
    useState(
      ""
    );

  const [
    medicoId,
    setMedicoId,
  ] =
    useState(
      ""
    );

  const [
    medicoNome,
    setMedicoNome,
  ] =
    useState(
      ""
    );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get("consulta");
    const requestedPerson = params.get("pessoa");
    if (!requested) { setConsultationContextD2(null); setConsultationStageD2("none"); setConsultationErrorD2(""); return; }
    setConsultationContextD2(null);
    setConsultationStageD2("loading");
    if (!user?.id || !activePersonId) return;
    if (requestedPerson && requestedPerson !== activePersonId) {
      setConsultationErrorD2("Pessoa ativa diferente da consulta de origem. Volte à consulta para continuar.");
      setConsultationStageD2("invalid");
      return;
    }
    let cancelled = false;
    consultasRepository.getById(requested, activePersonId).then((consultation) => {
      if (cancelled) return;
      if (!consultation?.id || consultation.user_id !== user.id || consultation.person_id !== activePersonId || consultation.status === "cancelada") {
        setConsultationErrorD2("Consulta não encontrada, cancelada ou de outra pessoa. Nenhum medicamento será criado por este atalho.");
        setConsultationStageD2("invalid");
        return;
      }
      setConsultationContextD2({ id: consultation.id, user_id: consultation.user_id, person_id: activePersonId,
        medico_id: consultation.medico_id, especialidade: consultation.especialidade, data: consultation.data });
      setConsultationErrorD2("");
      setConsultationStageD2("valid");
    }).catch(() => {
      if (cancelled) return;
      setConsultationErrorD2("Não foi possível conferir a consulta no banco local. Tente novamente pela consulta.");
      setConsultationStageD2("invalid");
    });
    return () => { cancelled = true; };
  }, [user?.id, activePersonId]);

  // O médico só é sugerido se existir como entidade da mesma conta;
  // uma escolha manual anterior jamais é sobrescrita.
  useEffect(() => {
    if (!consultationContextD2?.medico_id || consultationStageD2 !== "valid" || medicoId) return;
    const candidate = medicos.find(doctor => doctor.id === consultationContextD2.medico_id && doctor.user_id === user?.id);
    if (candidate?.id) { setMedicoId(candidate.id); setMedicoNome(candidate.nome); }
  }, [consultationContextD2, consultationStageD2, medicos, medicoId, user?.id]);



  const [
    hospitalId,
    setHospitalId,
  ] =
    useState(
      ""
    );

  const [
    hospitalNome,
    setHospitalNome,
  ] =
    useState(
      ""
    );

  const [
    localId,
    setLocalId,
  ] =
    useState(
      ""
    );

  const [
    localNome,
    setLocalNome,
  ] =
    useState(
      ""
    );

  const [
    farmaciaId,
    setFarmaciaId,
  ] =
    useState(
      ""
    );

  const [
    farmaciaNome,
    setFarmaciaNome,
  ] =
    useState(
      ""
    );

  const [
    preco,
    setPreco,
  ] =
    useState(
      ""
    );

  // ==========================================================
  // ESTOQUE
  // ==========================================================

  const [
    estoqueAtivo,
    setEstoqueAtivo,
  ] =
    useState(
      false
    );

  const [
    estoqueQuantidade,
    setEstoqueQuantidade,
  ] =
    useState(
      ""
    );

  const [
    estoqueDataReferenciaTexto,
    setEstoqueDataReferenciaTexto,
  ] =
    useState(
      isoParaBr(
        getLocalTodayISO()
      )
    );

  const [
    estoqueUnidade,
    setEstoqueUnidade,
  ] =
    useState(
      "comprimido(s)"
    );

  // ==========================================================
  // RECEITA / RENOVAÇÃO
  // ==========================================================

  const [
    registrarAquisicaoInicial,
    setRegistrarAquisicaoInicial,
  ] =
    useState(
      false
    );

  const [
    tipoReceita,
    setTipoReceita,
  ] =
    useState<TipoReceita>(
      "comum"
    );

  const [
    dataReceitaTexto,
    setDataReceitaTexto,
  ] =
    useState(
      ""
    );

  const [
    proximaRenovacaoTexto,
    setProximaRenovacaoTexto,
  ] =
    useState(
      ""
    );

  const [
    tratamentosSelecionados,
    setTratamentosSelecionados,
  ] =
    useState<string[]>(
      []
    );

  const [
    observacoes,
    setObservacoes,
  ] =
    useState(
      ""
    );

  // ==========================================================
  // CID
  // ==========================================================

  const [
    cidIds,
    setCidIds,
  ] =
    useState<string[]>(
      []
    );

  const [
    isCidModalOpen,
    setIsCidModalOpen,
  ] =
    useState(
      false
    );

  // ==========================================================
  // ANEXO
  // ==========================================================

  const [
    attachment,
    setAttachment,
  ] =
    useState<Attachment | null>(
      null
    );

  const [
    localFile,
    setLocalFile,
  ] =
    useState<File | null>(
      null
    );

  const [
    uploadProgress,
    setUploadProgress,
  ] =
    useState(
      0
    );

  // ==========================================================
  // MODAIS
  // ==========================================================

  const [
    isDoctorModalOpen,
    setIsDoctorModalOpen,
  ] =
    useState(
      false
    );

  const [
    isPharmacyModalOpen,
    setIsPharmacyModalOpen,
  ] =
    useState(
      false
    );

  const [
    isHospitalModalOpen,
    setIsHospitalModalOpen,
  ] =
    useState(
      false
    );

  const [
    isLocalModalOpen,
    setIsLocalModalOpen,
  ] =
    useState(
      false
    );

  const [
    isTratamentoModalOpen,
    setIsTratamentoModalOpen,
  ] =
    useState(
      false
    );

  const [
    showDesativarEstoqueModal,
    setShowDesativarEstoqueModal,
  ] =
    useState(
      false
    );

  const [
    showDosageConfirmation,
    setShowDosageConfirmation,
  ] = useState(false);

  const [
    retroactivePreview,
    setRetroactivePreview,
  ] =
    useState<{
      signature:
        string;

      dataReferencia:
        string;

      unidadeLabel:
        string;

      analise:
        ReturnType<
          typeof analisarEstoqueRetroativo
        >;
    } | null>(
      null
    );

  const [
    retroactivePostCreate,
    setRetroactivePostCreate,
  ] =
    useState<{
      medicamentoId:
        string;

      medicamentoNome:
        string;

      startDate:
        string;

      totalSlots:
        number;
    } | null>(
      null
    );

  const retroactiveDecisionRef =
    useRef<{
      signature:
        string;

      mode:
        | "adjust"
        | "keep";
    } | null>(
      null
    );

  // ==========================================================
  // VALIDAÇÃO
  // ==========================================================

  const [
    errors,
    setErrors,
  ] =
    useState<
      Record<
        string,
        string
      >
    >(
      {}
    );

  const [
    shakeFields,
    setShakeFields,
  ] =
    useState<string[]>(
      []
    );

  // ==========================================================
  // HORÁRIOS AUTOMÁTICOS
  // ==========================================================

  useEffect(
    () => {
      if (
        tipoUso ===
          "continuo" &&
        vezesAoDia &&
        primeiroHorario &&
        isValidTime(
          primeiroHorario
        )
      ) {
        const novosHorarios =
          sugerirHorarios(
            primeiroHorario,
            Number(
              vezesAoDia
            )
          );

        setHorarios(
          novosHorarios.length >
            0
            ? novosHorarios
            : [
                primeiroHorario,
              ]
        );

        return;
      }

      if (
        tipoUso !==
        "continuo"
      ) {
        setHorarios(
          []
        );
      }
    },
    [
      vezesAoDia,
      primeiroHorario,
      tipoUso,
    ]
  );

  // ==========================================================
  // LIMPEZA DO BLOB LOCAL
  // ==========================================================

  useEffect(
    () => {
      return () => {
        if (
          attachment?.url?.startsWith(
            "blob:"
          )
        ) {
          URL.revokeObjectURL(
            attachment.url
          );
        }
      };
    },
    [
      attachment,
    ]
  );

  // ==========================================================
  // CATÁLOGO DE MEDICAMENTOS
  // ==========================================================

  useEffect(() => {
    ++catalogSelectionEpoch.current;
    catalogSelectionScope.current = null;
    setSelectedCatalogReferenceId(null);
    setHydratedCatalogResult(null);
    setIsCatalogHydrating(false);
    setCatalogResults([]);
    setIsCatalogOpen(false);
    setIsCatalogSearching(false);
    setCatalogSearchError(false);
    return () => { ++catalogSelectionEpoch.current; };
  }, [catalogScopeKey]);

  useEffect(
    () => {
      const query =
        nome.trim();

      if (!catalogScopeKey || query.length < 4) {
        ++catalogSelectionEpoch.current;
        catalogSelectionScope.current = null;
        setIsCatalogHydrating(false);
        setCatalogResults(
          []
        );

        setSelectedCatalogReferenceId(
          null
        );

        setHydratedCatalogResult(
          null
        );

        setIsRegulatoryReviewOpen(
          true
        );

        setIsCatalogPresentationOpen(
          true
        );

        setIsCatalogOpen(
          false
        );

        setIsCatalogSearching(
          false
        );

        setCatalogSearchError(
          false
        );

        return;
      }

      let cancelled =
        false;
      setCatalogResults([]);
      setIsCatalogOpen(false);

      const timer =
        window.setTimeout(
          async () => {
            setIsCatalogSearching(
              true
            );

            setCatalogSearchError(
              false
            );

            try {
              const results =
                await supabaseMedicationCatalogProvider.searchLight(
                  query,
                  {
                    limit:
                      5,
                  }
                );

              if (
                cancelled
              ) {
                return;
              }

              setCatalogResults(
                results
              );

              setIsCatalogOpen(
                results.length >
                  0
              );

                void supabaseMedicationCatalogProvider.enrichQuickResults(results).then(enriched=>{
                  if(cancelled)return;
                  setCatalogResults(current=>current.map(row=>enriched.find(x=>x.referenceId===row.referenceId&&x.referenceType===row.referenceType)??row));
                }).catch(()=>{/* Keep the original search result and exact selection identity. */});
                void supabaseMedicationCatalogProvider.prefetchQuickResults(
                  results,
                  1
                );
            } catch (
              error
            ) {
              console.warn(
                "[Medication Intelligence] Catálogo indisponível:",
                error
              );

              if (
                cancelled
              ) {
                return;
              }

              /*
               * Falha do catálogo nunca pode impedir
               * o cadastro manual.
               */
              setCatalogResults(
                []
              );

              setCatalogSearchError(
                true
              );

              setIsCatalogOpen(
                true
              );
            } finally {
              if (
                !cancelled
              ) {
                setIsCatalogSearching(
                  false
                );
              }
            }
          },
          220
        );

      return () => {
        cancelled =
          true;

        window.clearTimeout(
          timer
        );
      };
    },
    [
      nome,
      catalogScopeKey,
    ]
  );

  // ==========================================================
  // HANDLERS
  // ==========================================================

  const toggleCor = (hex: string) => {
    trigger("vibrate");
    setCores(previous => toggleMedicationIdentityColor(previous, hex, formato));
  };

  const handleFormatoChange =
    (
      novoFormato: string
    ) => {
      trigger(
        "vibrate"
      );

      setFormato(
        novoFormato
      );

      /*
       * O formato pode sugerir apenas a unidade visual
       * do estoque. O Vault continua sem assumir quanto
       * é consumido em cada dose.
       */
      setEstoqueUnidade(
        getEstoqueUnidadePorFormato(
          novoFormato
        )
      );

      if (
        novoFormato !==
        "gota"
      ) {
        setEstoqueGotasCalculado(
          0
        );

        setMlTotal(
          ""
        );

        setGotasPorMl(
          ""
        );
      }
    };

  const handleFileSelect =
    (
      event:
        React.ChangeEvent<HTMLInputElement>
    ) => {
      const file =
        event.target.files?.[0];

      if (!file) {
        return;
      }

      trigger(
        "vibrate"
      );

      if (
        attachment?.url?.startsWith(
          "blob:"
        )
      ) {
        URL.revokeObjectURL(
          attachment.url
        );
      }

      const blobUrl =
        URL.createObjectURL(
          file
        );

      setLocalFile(
        file
      );

      setAttachment({
        id:
          crypto.randomUUID(),

        url:
          blobUrl,

        name:
          file.name,

        type:
          file.type.startsWith(
            "image"
          )
            ? "image"
            : "pdf",

        uploaded_at:
          new Date().toISOString(),
      });

      event.target.value =
        "";
    };

  const removeAttachment =
    () => {
      if (
        attachment?.url?.startsWith(
          "blob:"
        )
      ) {
        URL.revokeObjectURL(
          attachment.url
        );
      }

      setAttachment(
        null
      );

      setLocalFile(
        null
      );

      setUploadProgress(
        0
      );

      trigger(
        "vibrate"
      );
    };

  const handleDataReceitaChange =
    (
      value: string
    ) => {
      const masked =
        mascaraData(
          value
        );

      setDataReceitaTexto(
        masked
      );

      if (
        masked.length !==
        10
      ) {
        return;
      }

      const isoData =
        brParaIso(
          masked
        );

      const validade =
        VALIDADE_RECEITA_DIAS[
          tipoReceita
        ];

      if (
        isoData &&
        typeof validade ===
          "number" &&
        Number.isFinite(
          validade
        ) &&
        validade > 0
      ) {
        setProximaRenovacaoTexto(
          isoParaBr(
            suggestRenewalDate(
              isoData,
              tipoReceita
            )
          )
        );
      }
    };

  const triggerShake =
    (
      fieldNames:
        string[]
    ) => {
      trigger(
        "error"
      );

      setShakeFields(
        fieldNames
      );

      setTimeout(
        () =>
          setShakeFields(
            []
          ),
        600
      );
    };

  const validateStep =
    (
      step: number
    ): boolean => {
      const newErrors:
        Record<
          string,
          string
        > =
        {};

      const shakeList:
        string[] = [];

      if (
        step ===
        1
      ) {
        if (
          !nome.trim()
        ) {
          newErrors.nome =
            "Obrigatório";

          shakeList.push(
            "nome"
          );
        }

        if (
          !dosagem.trim()
        ) {
          newErrors.dosagem =
            "Obrigatório";

          shakeList.push(
            "dosagem"
          );
        }

        if (
          tipoUso ===
          "continuo"
        ) {
          const doses =
            Number(
              vezesAoDia
            );

          if (
            !Number.isInteger(
              doses
            ) ||
            doses <=
              0
          ) {
            newErrors.vezesAoDia =
              "Informe uma frequência válida";

            shakeList.push(
              "vezesAoDia"
            );
          }

          if (
            !isValidTime(
              primeiroHorario
            )
          ) {
            newErrors.primeiroHorario =
              "Horário inválido";

            shakeList.push(
              "primeiroHorario"
            );
          }
        }
      }

      if (
        step ===
        2 &&
        tipoAquisicao ===
          "sus" &&
        dataRetornoSusTexto
      ) {
        if (
          !brParaIso(
            dataRetornoSusTexto
          )
        ) {
          newErrors.dataRetornoSusTexto =
            "Data inválida";

          shakeList.push(
            "dataRetornoSusTexto"
          );
        }
      }

      if (
        step ===
        3
      ) {
        if (
          dataReceitaTexto &&
          !brParaIso(
            dataReceitaTexto
          )
        ) {
          newErrors.dataReceitaTexto =
            "Data inválida";

          shakeList.push(
            "dataReceitaTexto"
          );
        }

        if (
          proximaRenovacaoTexto &&
          !brParaIso(
            proximaRenovacaoTexto
          )
        ) {
          newErrors.proximaRenovacaoTexto =
            "Data inválida";

          shakeList.push(
            "proximaRenovacaoTexto"
          );
        }

        if(registrarAquisicaoInicial && (!brParaIso(estoqueDataReferenciaTexto) || brParaIso(estoqueDataReferenciaTexto)!>getLocalTodayISO())){
          newErrors.estoqueDataReferenciaTexto="Informe a data real da aquisição (não futura).";shakeList.push("estoqueDataReferenciaTexto");
        }
        if (
          estoqueAtivo
        ) {
          const quantidade =
            Number(
              estoqueQuantidade
            );

          if (
            !Number.isFinite(
              quantidade
            ) ||
            quantidade <=
              0
          ) {
            newErrors.estoqueQuantidade =
              "Faltou quantidade";

            shakeList.push(
              "estoqueQuantidade"
            );
          }

          /*
           * Consumo por dose é opcional.
           *
           * Só validamos quando o usuário realmente informou
           * algum valor.
           */
          if (
            estoqueUnidadePorDose.trim()
          ) {
            const unidadeDose =
              Number(
                estoqueUnidadePorDose.replace(
                  ",",
                  "."
                )
              );

            if (
              !Number.isFinite(
                unidadeDose
              ) ||
              unidadeDose <=
                0
            ) {
              newErrors.estoqueUnidadePorDose =
                "Dose inválida";

              shakeList.push(
                "estoqueUnidadePorDose"
              );
            }
          }

          if (
            estoqueDataReferenciaTexto &&
            !brParaIso(
              estoqueDataReferenciaTexto
            )
          ) {
            newErrors.estoqueDataReferenciaTexto =
              "Data inválida";

            shakeList.push(
              "estoqueDataReferenciaTexto"
            );
          }
        }
      }

      setErrors(
        newErrors
      );

      if (
        shakeList.length >
        0
      ) {
        triggerShake(
          shakeList
        );
      }

      return (
        Object.keys(
          newErrors
        ).length ===
        0
      );
    };

  const nextStep =
    () => {
      if (
        !validateStep(
          currentStep
        )
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      setCurrentStep(
        (
          previous
        ) =>
          Math.min(
            previous +
              1,
            totalSteps
          )
      );

      window.scrollTo({
        top:
          0,

        behavior:
          "smooth",
      });
    };

  const prevStep =
    () => {
      trigger(
        "vibrate"
      );

      setCurrentStep(
        (
          previous
        ) =>
          Math.max(
            previous -
              1,
            1
          )
      );

      window.scrollTo({
        top:
          0,

        behavior:
          "smooth",
      });
    };

  const toggleEstoque =
    () => {
      trigger(
        "vibrate"
      );

      if (
        estoqueAtivo &&
        Number(
          estoqueQuantidade
        ) >
          0
      ) {
        setShowDesativarEstoqueModal(
          true
        );

        return;
      }

      setEstoqueAtivo(
        !estoqueAtivo
      );
    };

  // ==========================================================
  // CADASTRO RETROATIVO
  // ==========================================================

  const buildRetroactivePreview =
    () => {
      if (
        !estoqueAtivo ||
        tipoUso !==
          "continuo"
      ) {
        return null;
      }

      const today =
        getLocalTodayISO();

      const dataReferencia =
        brParaIso(
          estoqueDataReferenciaTexto
        );

      if (
        !dataReferencia ||
        dataReferencia >=
          today
      ) {
        return null;
      }

      const horariosValidos =
        Array.from(
          new Set(
            horarios.filter(
              (
                horario
              ) =>
                Boolean(
                  horario
                ) &&
                isValidTime(
                  horario
                )
            )
          )
        );

      if (
        horariosValidos.length ===
        0
      ) {
        return null;
      }

      const unidadePorDose =
        parsePositiveOptionalNumber(
          estoqueUnidadePorDose
        );

      if (
        unidadePorDose ===
        undefined
      ) {
        return null;
      }

      const quantidadeInformada =
        Number(
          estoqueQuantidade
        );

      const quantidadeBase =
        isGotas &&
        estoqueGotasCalculado >
          0
          ? estoqueGotasCalculado
          : quantidadeInformada;

      if (
        !Number.isFinite(
          quantidadeBase
        ) ||
        quantidadeBase <=
          0
      ) {
        return null;
      }

      const analise =
        analisarEstoqueRetroativo(
          quantidadeBase,
          dataReferencia,
          horariosValidos,
          unidadePorDose
        );

      if (
        !analise.aplicavel
      ) {
        return null;
      }

      const signature =
        JSON.stringify({
          dataReferencia,

          quantidadeBase,

          horarios:
            horariosValidos,

          unidadePorDose,
        });

      return {
        signature,

        dataReferencia,

        unidadeLabel:
          isGotas
            ? "gotas"
            : estoqueUnidade,

        analise,
      };
    };

  // ==========================================================
  // SUBMIT
  // ==========================================================

  const handleSubmit =
    () => {
      const dosageSignature = [
        catalogReference?.id ?? "no-reference",
        dosagem.trim(),
      ].join("|");

      if (
        catalogPresentationIssue &&
        dosageAcknowledgementRef.current !== dosageSignature
      ) {
        trigger("error");
        setShowDosageConfirmation(true);
        return;
      }

      const preview =
        buildRetroactivePreview();

      const decision =
        retroactiveDecisionRef.current;

      const hasCurrentDecision =
        Boolean(
          preview &&
          decision &&
          decision.signature ===
            preview.signature
        );

      if (
        preview &&
        !hasCurrentDecision
      ) {
        trigger(
          "vibrate"
        );

        setRetroactivePreview(
          preview
        );

        return;
      }
      if (postSaveD2 || (partialSaveP0?.scope===catalogScopeKey)) return; // Não repetir cadastro persistido após falha de uma etapa posterior.
      if (
        isSubmitLocked.current ||
        isSubmitting
      ) {
        return;
      }

      isSubmitLocked.current =
        true;

      if (
        !validateStep(
          3
        )
      ) {
        isSubmitLocked.current =
          false;

        return;
      }

      let linkedConsultationOnSaveD2: string | null = null;
      let pendingConsultationOnSaveD2: string | null = null;
      let createdMedicationOnSaveD2: string | null = null;
      let reviewCancelled=false;
      let didCompleteSave =
        false;

      let retroactivePostCreatePayload:
        {
          medicamentoId:
            string;

          medicamentoNome:
            string;

          startDate:
            string;

          totalSlots:
            number;
        } | null =
        null;

      run(
        async () => {
          setUploadProgress(
            0
          );

          if (
            !activePersonId
          ) {
            throw new Error(
              "Pessoa ativa não identificada."
            );
          }

          if (!user) {
            throw new Error(
              "Usuário não autenticado."
            );
          }

          const personId =
            activePersonId;
          if (!catalogScopeKey || catalogScopeRef.current !== catalogScopeKey) throw Error("Pessoa ou conta alterada. Confira o cadastro.");
          if (isCatalogHydrating || (selectedCatalogReferenceId && (!hydratedCatalogResult || catalogSelectionScope.current !== catalogScopeKey || catalogScopeRef.current !== catalogScopeKey))) {
            throw Error("Aguarde e confira a referência selecionada antes de salvar.");
          }
          const selectedSnapshot = selectedCatalogReferenceId && hydratedCatalogResult
            ? selectedMedicationCatalogSnapshot({user_id: user.id, person_id: personId, nome: nome.trim(), dosagem: dosagem.trim(), formato, tipo_receita: tipoReceita, medico: medicoNome.trim(), data_receita: "", proxima_renovacao: ""}, hydratedCatalogResult, selectedCatalogReferenceId)
            : undefined;
          const chosenSnapshot = selectedSnapshot ? JSON.parse(JSON.stringify(selectedSnapshot)) as typeof selectedSnapshot : undefined;
          if (selectedSnapshot && !sameMacro02JsonbWire(selectedSnapshot, chosenSnapshot)) throw Error("A referência contém dados incompatíveis com a gravação clínica. Confira antes de salvar.");
          const requestedConsultationD2 = new URLSearchParams(window.location.search).get("consulta");
          if (requestedConsultationD2 &&
            (consultationStageD2 !== "valid" || !consultationContextD2 ||
             consultationContextD2.id !== requestedConsultationD2 ||
             consultationContextD2.person_id !== personId || consultationContextD2.user_id !== user.id))
            throw new Error("Revise a consulta de origem antes de cadastrar o medicamento.");
          const course = tipoUso === "temporario" ? readTemporaryCourseDraft({ ...temporaryCourse, enabled: true }) : null;
          if (tipoUso === "temporario" && !course) throw new Error("Informe o período e os horários do tratamento temporário.");

          const today =
            getLocalTodayISO();

          const dataReceitaISO =
            brParaIso(
              dataReceitaTexto
            ) ||
            undefined;

          const proximaRenovacaoISO =
            brParaIso(
              proximaRenovacaoTexto
            ) ||
            undefined;

          const dataRetornoSusISO =
            tipoAquisicao ===
              "sus"
              ? brParaIso(
                  dataRetornoSusTexto
                ) ||
                undefined
              : undefined;

          const estoqueDataReferenciaISO =
            estoqueAtivo
              ? brParaIso(
                  estoqueDataReferenciaTexto
                ) ||
                today
              : undefined;

          const horariosFiltrados =
            tipoUso ===
            "continuo"
              ? Array.from(
                  new Set(
                    horarios.filter(
                      (
                        horario
                      ) =>
                        Boolean(
                          horario
                        ) &&
                        isValidTime(
                          horario
                        )
                    )
                  )
                )
              : [];

          const qtdInformada =
            estoqueAtivo
              ? Number(
                  estoqueQuantidade
                )
              : 0;

          /*
           * Pode ser undefined.
           * Nunca assumimos que uma dose consome 1 unidade.
           */
          const unidadePorDose =
            estoqueAtivo
              ? parsePositiveOptionalNumber(
                  estoqueUnidadePorDose
                )
              : undefined;

          /*
           * Para medicamentos em gotas, a CalculadoraGotas
           * devolve o total conhecido de gotas.
           *
           * Se não houver cálculo válido, usamos a quantidade
           * explicitamente informada pelo usuário.
           */
          const quantidadeBase =
            estoqueAtivo
              ? isGotas &&
                estoqueGotasCalculado >
                  0
                ? estoqueGotasCalculado
                : qtdInformada
              : 0;

          /*
           * Cadastro retroativo agora é uma decisão explícita.
           *
           * O Vault pode estimar o saldo atual a partir da
           * aquisição passada, mas nunca assume silenciosamente
           * que o usuário tomou todas as doses.
           *
           * Nenhum DoseLog passado é criado aqui.
           */
          const retroactivePreviewAtual =
            buildRetroactivePreview();

          const retroactiveDecision =
            retroactiveDecisionRef.current;

          const aplicarRetroativo =
            Boolean(
              retroactivePreviewAtual &&
              retroactiveDecision &&
              retroactiveDecision.signature ===
                retroactivePreviewAtual.signature &&
              retroactiveDecision.mode ===
                "adjust"
            );

          const quantidadeEstoqueFinal =
            estoqueAtivo
              ? aplicarRetroativo &&
                retroactivePreviewAtual
                ? retroactivePreviewAtual
                    .analise
                    .estoqueEstimadoAtual
                : quantidadeBase
              : 0;

          // A aquisição inicial não pode creditar novamente o saldo já contado.
          // Uma projeção retroativa não equivale a uma contagem física atual.
          if (registrarAquisicaoInicial && estoqueAtivo && quantidadeBase > 0 && aplicarRetroativo) {
            throw Error("Para vincular a aquisição inicial, informe o saldo atual contado, sem estimativa retroativa. Ou registre a aquisição separadamente.");
          }
          if (registrarAquisicaoInicial && estoqueAtivo && quantidadeBase > 0 &&
              initialReceiptCountP0 !== JSON.stringify([catalogScopeKey,estoqueUnidade,estoqueQuantidade,estoqueDataReferenciaTexto,estoqueGotasCalculado,mlTotal,gotasPorMl])) {
            throw Error("Confirme que o saldo atual foi conferido e já inclui esta aquisição inicial.");
          }
          const precoNumerico =
            tipoAquisicao ===
              "comprado"
              ? parseCurrency(
                  preco
                )
              : undefined;

          const mlTotalNumerico =
            estoqueAtivo &&
            isGotas
              ? parsePositiveOptionalNumber(
                  mlTotal
                )
              : undefined;

          const gotasPorMlNumerico =
            estoqueAtivo &&
            isGotas
              ? parsePositiveOptionalNumber(
                  gotasPorMl
                )
              : undefined;

          let uploadedStorageUrl:
            string | null =
            null;

          let docId:
            string | undefined;

          let medicamentoId:
            string | undefined;
          let reservedId:string|undefined;
          let temporaryScheduled = false;
          let pendingStageP0 = "Planejamento e aquisição";
          // Never bypass the predecessor fence. A completed queue attempt is not itself an ACK.
          const confirmedMedicationP0=async(id:string)=>{
            if (catalogScopeRef.current !== catalogScopeKey) throw Error("Pessoa ou conta alterada.");
            const read=async()=>{
              const row=await db.medicamentos.get(id);
              if(!row || row.user_id!==user.id || row.person_id!==personId)throw Error("Medicamento fora da pessoa ativa.");
              return row;
            };
            let row=await read();
            if(row.synced!==true){await processQueue();row=await read();}
            if(catalogScopeRef.current!==catalogScopeKey || row.synced!==true)throw Error("Cadastro salvo neste aparelho. Aguarde a confirmação antes de concluir a etapa seguinte.");
            return row;
          };

          const previousPointer=readMedicationCreationPointer(catalogScopeKey);
          if(previousPointer){
            setPartialSaveP0({id:previousPointer.id,scope:catalogScopeKey,stage:"Cadastro anterior a conferir"});
            throw Error("Confira o cadastro anterior antes de iniciar outro.");
          }
          let reviewed:Awaited<ReturnType<typeof similarity.review>>|null=null;
          if(attachment){
            try{reviewed=await similarity.review({category_id:"saude",type:"receita",title:`Receita — ${nome.trim()}`,metadata:{prescription_date:dataReceitaISO}});}
            catch(error){if(error instanceof DocumentReviewCancelled)reviewCancelled=true;throw error;}
            reviewed.assertCurrent();
          }
          if(catalogScopeRef.current!==catalogScopeKey)throw Error("Pessoa ou conta alterada. Confira o cadastro.");
          try {
            const nextId=crypto.randomUUID();
            reserveMedicationCreationPointer(catalogScopeKey,nextId);
            reservedId=nextId;
            // ==================================================
            // 1. UPLOAD DO ANEXO
            // ==================================================

            let finalAttachment:
              Attachment | null =
              null;

            if (
              attachment
            ) {
              if (
                localFile
              ) {
                setUploadProgress(
                  10
                );

                const {
                  url,
                  error,
                } =
                  await uploadFile(
                    user.id,
                    localFile,
                    "saude"
                  );

                if (
                  error ||
                  !url
                ) {
                  throw new Error(
                    "Não foi possível enviar o anexo da receita."
                  );
                }

                uploadedStorageUrl =
                  url;

                finalAttachment = {
                  ...attachment,

                  url,
                };

                setUploadProgress(
                  100
                );
              } else {
                if (
                  attachment.url.startsWith(
                    "blob:"
                  )
                ) {
                  throw new Error(
                    "O arquivo selecionado não está mais disponível. Selecione-o novamente."
                  );
                }

                finalAttachment =
                  attachment;
              }
            }

            // ==================================================
            // 2. DOCUMENTO
            // ==================================================

            if (
              finalAttachment
            ) {
              if(!reviewed)throw Error("Confira a revisão do documento.");
              reviewed.assertCurrent();
              if(catalogScopeRef.current!==catalogScopeKey)throw Error("Pessoa ou conta alterada. Confira o cadastro.");
              docId =
                await documentsRepository.create({
                  person_id:
                    personId,

                  category_id:
                    "saude",

                  type:
                    "receita",

                  title:
                    `Receita — ${nome.trim()}`,

                  description:
                    observacoes.trim() ||
                    undefined,

                  metadata: {
                    medication:
                      nome.trim(),

                    dosage:
                      dosagem.trim(),

                    prescription_date:
                      dataReceitaISO,

                    renewal_date:
                      proximaRenovacaoISO,

                    tratamento_ids:
                      tratamentosSelecionados,

                    tipo_receita:
                      tipoReceita,

                    formato,

                    status:
                      "ativo",
                  },

                  attachments: [
                    finalAttachment,
                  ],

                  is_favorite:
                    false,
                },{similarityApproval:reviewed.approval});
            }

            // ==================================================
            // 3. MEDICAMENTO
            // ==================================================

            if (catalogScopeRef.current !== catalogScopeKey) throw Error("Pessoa ou conta alterada. Confira o cadastro antes de salvar.");
            medicamentoId =
              await medicamentosRepository.create({
                id:reservedId,
                ...(chosenSnapshot ? {catalog_snapshot: chosenSnapshot} : {}),
                person_id:
                  personId,

                document_id:
                  docId ||
                  undefined,

                nome:
                  nome.trim(),

                dosagem:
                  dosagem.trim(),

                cid_ids:
                  cidIds,

                formato,

                cores,
                laboratorio_etiqueta: laboratorioEtiqueta.trim() || undefined,

                tipo_uso:
                  tipoUso,

                tipo_aquisicao:
                  tipoAquisicao,

                data_retorno_sus:
                  dataRetornoSusISO,

                medico:
                  medicoNome.trim(),

                medico_id:
                  medicoId ||
                  undefined,

                hospital_id:
                  hospitalId ||
                  undefined,

                local_id:
                  localId ||
                  undefined,

                farmacia:
                  farmaciaNome.trim(),

                farmacia_id:
                  farmaciaId ||
                  undefined,

                preco:
                  precoNumerico,

                data_receita:
                  dataReceitaISO,

                proxima_renovacao:
                  proximaRenovacaoISO,

                observacoes:
                  observacoes.trim() ||
                  undefined,

                tipo_receita:
                  tipoReceita,

                tratamento_ids:
                  tratamentosSelecionados,

                status:
                  "ativo",

                estoque_quantidade:
                  estoqueAtivo
                    ? quantidadeEstoqueFinal
                    : undefined,

                estoque_data_referencia:
                  estoqueAtivo
                    ? today
                    : undefined,

                /*
                 * Horários são parte da rotina clínica,
                 * não do controle de estoque.
                 */
                estoque_horarios:
                  tipoUso ===
                    "continuo" &&
                  horariosFiltrados.length >
                    0
                    ? horariosFiltrados
                    : undefined,

                estoque_unidade_por_dose:
                  estoqueAtivo
                    ? unidadePorDose
                    : undefined,

                estoque_unidade_medida:
                  estoqueAtivo
                    ? isGotas
                      ? "gota(s)"
                      : estoqueUnidade
                    : undefined,

                estoque_ml_total:
                  mlTotalNumerico,

                estoque_gotas_por_ml:
                  gotasPorMlNumerico,
              });

            if (course && medicamentoId) {
              pendingStageP0="Planejamento temporário";
              await confirmedMedicationP0(medicamentoId);
              await doseLogsRepository.replaceTemporaryCourse({ personId, medicamentoId, course });
              temporaryScheduled = true;
            }

            // ==================================================
            // 4. RENOVAÇÃO / AQUISIÇÃO INICIAL
            // ==================================================

            if (
              registrarAquisicaoInicial
            ) {
              pendingStageP0="Aquisição inicial";
              const confirmed=await confirmedMedicationP0(medicamentoId);
              if(temporaryScheduled)await processQueue();
              if(catalogScopeRef.current!==catalogScopeKey)throw Error("Pessoa ou conta alterada.");
              const quantified=estoqueAtivo && quantidadeBase>0;
              if(quantified && confirmed.estoque_quantidade!==quantidadeEstoqueFinal)throw Error("Saldo alterado após cadastro. Confira a contagem antes de registrar a aquisição.");
              await renovacoesRepository.create({
                person_id:
                  personId,

                medicamento_id:
                  medicamentoId,

                document_id:
                  docId ||
                  undefined,

                medico_id:
                  medicoId ||
                  undefined,

                farmacia_id:
                  farmaciaId ||
                  undefined,

                hospital_id:
                  hospitalId ||
                  undefined,

                local_id:
                  localId ||
                  undefined,

                tipo_aquisicao:
                  tipoAquisicao,

                observacoes: fabricanteAquisicao.trim() ? attachManufacturerMetadata("", { manufacturer: fabricanteAquisicao }) : undefined,

                data_proxima_retirada:
                  dataRetornoSusISO,

                data_retorno_sus:
                  dataRetornoSusISO ||
                  null,

                quantidade:
                  estoqueAtivo &&
                  quantidadeBase >
                    0
                    ? quantidadeBase
                    : undefined,

                preco:
                  precoNumerico,

                /*
                 * A prescrição e a aquisição são eventos
                 * diferentes.
                 *
                 * data = data clínica da receita.
                 * data_aquisicao = compra / retirada real.
                 */
                data:
                  dataReceitaISO ||
                  estoqueDataReferenciaISO ||
                  today,

                data_aquisicao:
                  estoqueDataReferenciaISO ||
                  today,
              }, {
                somenteAquisicao:true,
                ...(quantified?{
                countedCurrentStock:quantidadeEstoqueFinal,
                expectedCurrentStock:confirmed.estoque_quantidade ?? null,
                expectedStockCycleSnapshot:captureStockCount(confirmed),
                }:{}),
              });
            }
          } catch (
            error
          ) {
            // The committed medication is a factual local record. A later failure
            // must not deactivate it or delete its attached prescription.
            if (reservedId) {
              let uncertain=false;
              let existing:Medicamento|undefined;
              try{
                existing=await db.medicamentos.get(reservedId);
                if(existing && (existing.user_id!==user.id||existing.person_id!==personId))uncertain=true;
                if(!existing && (await db.syncQueue.toArray()).some(q=>q.payload.id===reservedId))uncertain=true;
              }catch{uncertain=true;}
              if(medicamentoId||existing||uncertain){
                const localConfirmed=!!existing&&!uncertain;
                if(catalogScopeRef.current===catalogScopeKey)setPartialSaveP0({id:reservedId,scope:catalogScopeKey,stage:pendingStageP0,localConfirmed});
                throw Error(localConfirmed?"Medicamento salvo neste aparelho; etapa adicional não confirmada. Abra o cadastro existente para conferir e concluir.":"Resultado do cadastro não confirmado. Confira o registro anterior antes de repetir.");
              }
              // The creation repository has a single local transaction. If the
              // row and queue do not exist after rejection, the attempted ID
              // did not commit locally. A later retry may start a fresh intent.
              clearMedicationCreationPointer(catalogScopeKey,reservedId);
            }

            if (
              docId
            ) {
              try {
                await documentsRepository.delete(
                  docId,
                  personId
                );

                uploadedStorageUrl =
                  null;
              } catch (
                rollbackError
              ) {
                console.error(
                  "[NovoMedicamento] Falha ao desfazer documento:",
                  rollbackError
                );
              }
            }

            if (
              uploadedStorageUrl &&
              !docId
            ) {
              try {
                await deleteFile(
                  uploadedStorageUrl
                );
              } catch (
                cleanupError
              ) {
                console.error(
                  "[NovoMedicamento] Falha ao limpar upload órfão:",
                  cleanupError
                );
              }
            }

            throw error;
          }

          // P6 P3-D2: o medicamento já foi criado pelo fluxo original.
          // Falha no vínculo é PENDÊNCIA, jamais motivo para recriá-lo.
          if (consultationContextD2?.id && medicamentoId) {
            createdMedicationOnSaveD2 = medicamentoId;
            try {
              await consultasRepository.linkMedicationFromCreationD2(
                consultationContextD2.id, personId, medicamentoId
              );
              linkedConsultationOnSaveD2 = consultationContextD2.id;
            } catch (error) {
              pendingConsultationOnSaveD2 = consultationContextD2.id;
              console.error("[P3-D2] Medicamento salvo; vínculo da consulta pendente:", error);
            }
          }

          // ====================================================
          // 5. NOTIFICAÇÕES
          // ====================================================

          if (
            medicamentoId &&
            tipoUso ===
              "continuo" &&
            horariosFiltrados.length >
              0
          ) {
            try {
              const granted =
                await requestNotificationPermission();

              if (
                granted
              ) {
                await scheduleDoseNotifications({
                  id:
                    medicamentoId,

                  person_id:
                    personId,

                  nome:
                    nome.trim(),

                  dosagem:
                    dosagem.trim(),

                  estoque_horarios:
                    horariosFiltrados,
                });
              }
            } catch (
              notificationError
            ) {
              console.error(
                "[NovoMedicamento] Medicamento salvo, mas não foi possível agendar notificações:",
                notificationError
              );
            }
          }

          if (
            attachment?.url?.startsWith(
              "blob:"
            )
          ) {
            URL.revokeObjectURL(
              attachment.url
            );
          }

          /*
           * O save chegou ao fim de verdade.
           *
           * Essa flag é importante porque useSubmitAction()
           * captura erros internamente e não os relança.
           */
          if(reservedId){try{clearMedicationCreationPointer(catalogScopeKey,reservedId);}catch{/* Keep recovery pointer if storage cannot confirm removal. */}}
          didCompleteSave =
            true;

          /*
           * O convite só existe quando:
           *
           * - o medicamento foi criado;
           * - o usuário escolheu AJUSTAR retroativamente;
           * - existe período passado programado.
           *
           * Nenhum DoseLog é criado aqui.
           */
          if (
            medicamentoId &&
            aplicarRetroativo &&
            retroactivePreviewAtual &&
            retroactivePreviewAtual
              .analise
              .dosesProgramadas >
              0
          ) {
            retroactivePostCreatePayload =
              {
                medicamentoId,

                medicamentoNome:
                  nome.trim(),

                startDate:
                  retroactivePreviewAtual
                    .dataReferencia,

                totalSlots:
                  retroactivePreviewAtual
                    .analise
                    .dosesProgramadas,
              };
          }
        },
        {
          shouldPresentOutcome:()=>!reviewCancelled&&catalogScopeRef.current===catalogScopeKey,
          successMessage:
            "Medicamento cadastrado neste aparelho",

          errorMessage:
            "Erro ao cadastrar medicamento",

          goBackOnSuccess:
            false,
        }
      ).then(
        () => {
          /*
           * Em caso de erro useSubmitAction já mostrou o toast,
           * mas a Promise resolve normalmente.
           *
           * Não navegamos nem abrimos modal sem save completo.
           */
          if (
            !didCompleteSave
          ) {
            return;
          }

          if (pendingConsultationOnSaveD2 && createdMedicationOnSaveD2) {
            setPostSaveD2({ medicamentoId: createdMedicationOnSaveD2,
              consultationId: pendingConsultationOnSaveD2, pending: true });
            return;
          }
          if (linkedConsultationOnSaveD2) {
            setLinkedConsultationD2(linkedConsultationOnSaveD2);
          }
          if (
            retroactivePostCreatePayload
          ) {
            setRetroactivePostCreate(
              retroactivePostCreatePayload
            );

            return;
          }

          /*
           * Cadastro comum preserva exatamente o efeito antigo
           * de goBackOnSuccess: true.
           */
          router.replace(linkedConsultationOnSaveD2
            ? `/saude/consultas/detalhes?id=${encodeURIComponent(linkedConsultationOnSaveD2)}`
            : returnFromCreateR04());
        }
      ).finally(
        () => {
          isSubmitLocked.current =
            false;

          setUploadProgress(
            0
          );
        }
      );
    };

  const revisarRetroativoAgora =
    () => {
      if (
        !retroactivePostCreate
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      router.push(
        `/hoje?retro=1&medicamento=${encodeURIComponent(
          retroactivePostCreate.medicamentoId
        )}&data=${encodeURIComponent(
          retroactivePostCreate.startDate
        )}`
      );
    };

  const revisarRetroativoDepois =
    () => {
      trigger(
        "vibrate"
      );

      setRetroactivePostCreate(
        null
      );

      /*
       * Equivalente ao antigo goBackOnSuccess.
       */
      router.replace(linkedConsultationD2
        ? `/saude/consultas/detalhes?id=${encodeURIComponent(linkedConsultationD2)}`
        : returnFromCreateR04());
    };

  // ==========================================================
  // VISUAL
  // ==========================================================

  // M3: mesma política de fechar autocomplete ao tocar fora ou Escape.
  useMedicationCatalogDismiss(isCatalogOpen, catalogPopoverRef, setIsCatalogOpen);

  // ==========================================================
  // RENDER
  // ==========================================================

  const catalogReference =
    catalogScopeKey && catalogSelectionScope.current === catalogScopeKey && hydratedCatalogResult?.reference.id === selectedCatalogReferenceId
      ? hydratedCatalogResult.reference
      : null;

  const catalogAuthority =
    getMedicationCatalogAuthority(
      nome,
      catalogReference
    );

  const regulatoryContext =
    catalogReference
      ? buildMedicationRegulatoryContext(
          {
            reference:
              catalogReference,

            selectedFormat:
              formato,
          }
        )
      : undefined;

  /*
   * Medication Intelligence usa exclusivamente a referência
   * que a pessoa já selecionou/hidratou.
   *
   * Não existe nova busca pesada aqui.
   */
  const catalogValidation =
    catalogReference
      ? validateMedication(
          {
            nome,

            dosagem:
              dosagem.trim() ||
              undefined,

            tipoReceita,

            formato,

            regulatoryContext,

            prescriptionDate:
              brParaIso(
                dataReceitaTexto
              ) ||
              undefined,
          },
          [
            catalogReference,
          ]
        )
      : null;

  /*
   * Nome, dosagem e formato já possuem UX própria nesta tela.
   * Por enquanto o painel do cérebro mostra apenas a camada
   * regulatória para não duplicar alertas.
   */
  const extractedRegulatoryEvidenceV14 = catalogReference ? resolveMedicationRegulatoryVisual({user_id:user?.id||"",nome,dosagem,formato,tipo_receita:tipoReceita,medico:"",data_receita:"",proxima_renovacao:""},catalogReference) : null;
  const catalogRegulatoryIssues =
    catalogValidation
      ?.issues
      .filter(
        (
          issue
        ) =>
          issue.code ===
          "prescription_type_mismatch"
      ) ??
    [];

  const catalogNameIsDifferent =
    Boolean(
      catalogReference &&
      normalizeCatalogComparisonText(
        catalogReference.canonicalName
      ) !==
        normalizeCatalogComparisonText(
          nome
        )
    );

  const catalogPresentations =
    catalogReference
      ?.presentations ??
    [];

  const { catalogForms, catalogPresentationSuggestions } = projectMedicationCatalogChoices(catalogReference, normalizeCatalogComparisonText);

  const dosageCanBeChecked =
    dosagem.trim().length >
      0 &&
    catalogPresentations.length >
      0;

  const catalogDosageQuality = assessMedicationCatalogQuality(
    dosagem,
    catalogPresentations,
    Boolean(catalogReference)
  );

  const dosageMatchesCatalog = catalogDosageQuality.matches;

  const catalogPresentationIssue =
    catalogValidation?.issues.find(
      (issue) => issue.code === "presentation_not_found" && issue.confidence === "high"
    ) ?? null;

  const selectedCatalogPresentation =
    catalogPresentationSuggestions.find(
      (
        suggestion
      ) =>
        normalizeCatalogComparisonText(
          dosagem
        ) ===
          normalizeCatalogComparisonText(
            suggestion.dosage
          ) &&
        (
          !suggestion.format ||
          formato ===
            suggestion.format
        )
    ) ??
    null;

  const formatCanBeChecked =
    Boolean(
      catalogReference
    ) &&
    catalogForms.length >
      0;

  const formatMatches =
    !formatCanBeChecked ||
    formatMatchesCatalog(
      formato,
      catalogForms
    );

  const applyCatalogName =
    () => {
      if (
        !catalogReference
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      setNome(
        catalogReference.canonicalName
      );

      setSelectedCatalogReferenceId(
        catalogReference.id
      );
    };

  return (
    <PageTransition>
      <main className="min-h-[100dvh] bg-void pb-[calc(8rem+env(safe-area-inset-bottom))] vault-form-tail-r03">
        <input
          ref={
            fileInputRef
          }
          type="file"
          accept="image/*,application/pdf"
          className="hidden"
          onChange={
            handleFileSelect
          }
        />

        <header className="sticky top-0 z-20 border-b border-surface-border/30 bg-void/90 px-5 pb-3 pt-4 backdrop-blur-xl">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={
                  () => setShowDraftExitR04(true)
                }
                className="flex h-10 w-10 items-center justify-center rounded-full border border-surface-border/50 bg-surface-raised active:scale-95"
                aria-label="Voltar"
                disabled={isSubmitting}
              >
                <X
                  size={
                    18
                  }
                  className="text-ink-primary"
                />
              </button>

              <h1 className="font-display text-lg font-semibold text-ink-primary">
                Novo medicamento
              </h1>
            </div>

            <span className="rounded-full bg-ice/10 px-3 py-1 text-xs font-bold text-ice">
              Etapa{" "}
              {
                currentStep
              }{" "}
              de{" "}
              {
                totalSteps
              }
            </span>
          </div>

          <div role="progressbar" aria-label="Progresso do cadastro do medicamento" aria-valuemin={1} aria-valuemax={totalSteps} aria-valuenow={currentStep} aria-valuetext={`Etapa ${currentStep} de ${totalSteps}: ${stepLabels[currentStep-1]}`} className="flex h-1.5 w-full gap-2 overflow-hidden rounded-full bg-surface-raised">
            {[
              1,
              2,
              3,
            ].map(
              (
                step
              ) => (
                <div
                  key={
                    step
                  }
                  className={`h-full flex-1 transition-colors duration-300 ${
                    step <=
                    currentStep
                      ? "bg-ice"
                      : "bg-surface-border/30"
                  }`}
                />
              )
            )}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2" aria-label={`Etapa atual: ${stepLabels[currentStep-1]}`}>
            {stepLabels.map((label,index)=><span key={label} aria-current={index+1===currentStep?"step":undefined} className={`min-w-0 break-words text-center text-[10px] font-bold uppercase leading-snug tracking-wide ${index+1===currentStep?"text-ice":index+1<currentStep?"text-emerald-300":"text-ink-faint"}`}>{label}</span>)}
          </div>
        </header>

        {partialSaveP0 && partialSaveP0.scope===catalogScopeKey && <aside role="alert" className="mx-4 mt-4 rounded-2xl border border-amber-300/25 bg-amber-300/[.05] p-4">
          <h2 className="text-sm font-bold text-amber-200">{partialSaveP0.localConfirmed?"Cadastro salvo":"Cadastro anterior a conferir"} · {partialSaveP0.stage}</h2>
          <p className="mt-1 text-xs text-ink-secondary">Confira o medicamento e seu histórico antes de repetir qualquer registro. Se o saldo já inclui a aquisição, use a contagem atual, não uma nova soma.</p>
          <button type="button" className="mt-3 min-h-11 rounded-xl border border-amber-300/30 px-4 text-xs font-bold text-amber-200" onClick={()=>router.replace(`/saude/medicamentos/detalhes?id=${encodeURIComponent(partialSaveP0.id)}`)}>Conferir medicamento anterior</button>
          <button type="button" className="mt-3 min-h-11 w-full rounded-xl border border-surface-border px-3 text-xs text-ink-secondary" onClick={()=>{try{clearMedicationCreationPointer(partialSaveP0.scope,partialSaveP0.id);router.replace("/saude/medicamentos");}catch{showToast("Não foi possível encerrar a conferência neste aparelho.","error");}}}>Conferi o histórico · voltar à lista</button>
        </aside>}
        {(consultationStageD2 !== "none" || postSaveD2) && (
          <aside aria-live="polite" className="mx-4 mt-4 rounded-2xl border border-sky-300/25 bg-sky-300/[0.05] p-3">
            {postSaveD2 ? <>
              <h2 className="text-sm font-bold text-sky-200">Medicamento salvo · vínculo pendente</h2>
              <p className="mt-1 text-xs text-ink-secondary">Não cadastre novamente. Abra a consulta e selecione o medicamento já criado para concluir o vínculo.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="min-h-11 rounded-xl border border-sky-300/30 px-3 text-xs font-bold text-sky-200" onClick={() => router.replace(`/saude/consultas/editar?id=${encodeURIComponent(postSaveD2.consultationId)}`)}>Abrir consulta</button>
                <button type="button" className="min-h-11 rounded-xl border border-surface-border px-3 text-xs font-bold text-ink-primary" onClick={() => router.replace(`/saude/medicamentos/detalhes?id=${encodeURIComponent(postSaveD2.medicamentoId)}`)}>Ver medicamento salvo</button>
              </div>
            </> : consultationStageD2 === "valid" && consultationContextD2 ? <>
              <h2 className="text-sm font-bold text-sky-200">Medicamento desta consulta</h2>
              <p className="mt-1 text-xs text-ink-secondary">{consultationContextD2.especialidade || "Consulta"} · {consultationContextD2.data || "Data não informada"}. O médico é sugestão; confira a prescrição, a duração e a data de início antes de salvar.</p>
            </> : <>
              <h2 className="text-sm font-bold text-amber-200">{consultationStageD2 === "loading" ? "Conferindo consulta de origem..." : "Consulta de origem indisponível"}</h2>
              <p className="mt-1 text-xs text-ink-secondary">{consultationErrorD2 || "O vínculo será validado antes de qualquer gravação."}</p>
            </>}
          </aside>
        )}

        <section className="space-y-6 px-5 pt-6">
          <AnimatePresence mode="wait">
            {currentStep ===
              1 && (
              <motion.div
                key="step1"
                variants={
                  fadeUp
                }
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                <div className="space-y-4 rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div
                    className={`transition-all ${
                      shakeFields.includes(
                        "nome"
                      )
                        ? "animate-shake"
                        : ""
                    }`}
                  >
                    <div className="mb-3 rounded-2xl border border-ice/20 bg-ice/[0.055] px-3.5 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-ice/25 bg-ice/10 px-2 py-0.5 text-[8px] font-black uppercase tracking-[0.14em] text-ice">
                          Busca inteligente
                        </span>

                        <span className="text-[9px] font-semibold text-ink-faint">
                          Catálogo ANVISA
                        </span>
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                        Pesquise pelo nome comercial, princípio ativo ou registro de nove dígitos. Ao escolher uma referência, o Vault pode identificar apresentações, formato e validações regulatórias disponíveis.
                      </p>
                    </div>

                    <Input
                      label="Medicamento"
                      placeholder="Nome, princípio ativo ou registro"
                      value={
                        nome
                      }
                      onChange={
                        (
                          event
                        ) =>
                          {
                            ++catalogSelectionEpoch.current;
                            catalogSelectionScope.current = null;
                            setIsCatalogHydrating(false);
                            setCatalogResults([]);
                            setIsCatalogOpen(false);
                            setNome(
                              event
                                .target
                                .value
                            );

                            setSelectedCatalogReferenceId(
                              null
                            );

                            setHydratedCatalogResult(
                              null
                            );
                          }
                      }
                      error={
                        errors.nome
                      }
                    />

                    <AnimatePresence>
                      {isCatalogSearching && (
                        <motion.div
                          initial={{
                            opacity:
                              0,
                            y:
                              -2,
                          }}
                          animate={{
                            opacity:
                              1,
                            y:
                              0,
                          }}
                          exit={{
                            opacity:
                              0,
                          }}
                          className="mt-2 flex items-center gap-2 text-[9px] font-semibold text-ice"
                        >
                          <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-ice" />

                          Consultando catálogo ANVISA…
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <AnimatePresence>
                      {nome.trim().length >=
                        4 &&
                        isCatalogOpen &&
                        (
                          isCatalogSearching ||
                          catalogResults.length >
                            0 ||
                          catalogSearchError
                        ) && (
                          <motion.div
                            ref={
                              catalogPopoverRef
                            }
                            initial={{
                              opacity:
                                0,

                              y:
                                -4,
                            }}
                            animate={{
                              opacity:
                                1,

                              y:
                                0,
                            }}
                            exit={{
                              opacity:
                                0,

                              y:
                                -4,
                            }}
                            className="mt-2 overflow-hidden rounded-2xl border border-surface-border/50 bg-surface-raised shadow-lg"
                          >
                            {isCatalogSearching ? (
                              <div className="flex items-center gap-2 px-3.5 py-3 text-xs text-ink-muted">
                                <Loader2
                                  size={
                                    14
                                  }
                                  className="animate-spin text-ice"
                                />

                                Consultando catálogo oficial...
                              </div>
                            ) : catalogSearchError ? (
                              <div className="px-3.5 py-3 text-xs leading-relaxed text-ink-muted">
                                Catálogo temporariamente indisponível. Você pode continuar o cadastro normalmente.
                              </div>
                            ) : (
                              <div>
                                {catalogResults.map(
                                  (
                                    result
                                  ) => {
                                    const isSelected =
                                      selectedCatalogReferenceId ===
                                      result.referenceId;

                                    return (
                                      <MedicationCatalogQuickOption result={result} selected={isSelected} onSelect={
                                          async () => {
                                            trigger(
                                              "vibrate"
                                            );

                                            if (!catalogScopeKey || catalogScopeRef.current !== catalogScopeKey) return;
                                            const selectionEpoch = ++catalogSelectionEpoch.current;
                                            const selectionCurrent = () => selectionEpoch === catalogSelectionEpoch.current && catalogScopeRef.current === catalogScopeKey;
                                            catalogSelectionScope.current = catalogScopeKey;
                                            setSelectedCatalogReferenceId(result.referenceId);
                                            setHydratedCatalogResult(null);

                                            /*
                                             * Fecha imediatamente.
                                             * O conteúdo rico é hidratado
                                             * somente para a escolha feita.
                                             */
                                            setIsCatalogOpen(
                                              false
                                            );

                                            setIsCatalogHydrating(
                                              true
                                            );

                                            setCatalogSearchError(
                                              false
                                            );

                                            try {
                                              const hydrated =
                                                await supabaseMedicationCatalogProvider.hydrateQuickResult(
                                                  result
                                                );

                                              if (!selectionCurrent()) return;
                                              if (!hydrated || hydrated.reference.id !== result.referenceId) throw Error("Referência indisponível.");
                                              setHydratedCatalogResult(hydrated);
                                              const uniqueStrength=uniqueCatalogDraftStrengthV26(hydrated.reference);
                                              if(uniqueStrength)setDosagem(previous=>previous.trim()?previous:uniqueStrength);
                                              if (result.registrationLocator) setNome(hydrated.reference.canonicalName);

                                              setIsRegulatoryReviewOpen(
                                                true
                                              );

                                              setIsCatalogPresentationOpen(
                                                true
                                              );

                                              /*
                                               * catalog-auto-format-v3
                                               *
                                               * Só preenche formato quando
                                               * todas as evidências reconhecidas
                                               * convergem para um único valor.
                                               */
                                              if (
                                                hydrated
                                                  ?.reference
                                              ) {
                                                const inferredFormats = catalogUniquelyInferredFormats(hydrated.reference);

                                                if (
                                                  inferredFormats.length ===
                                                  1
                                                ) {
                                                  setFormato(
                                                    inferredFormats[
                                                      0
                                                    ]
                                                  );
                                                }
                                              }
                                            } catch (
                                              error
                                            ) {
                                              if (!selectionCurrent()) return;
                                              console.warn(
                                                "[Medication Intelligence] falha ao hidratar referência:",
                                                error
                                              );

                                              setHydratedCatalogResult(
                                                null
                                              );

                                              setSelectedCatalogReferenceId(
                                                null
                                              );
                                            } finally {
                                              if (selectionCurrent()) setIsCatalogHydrating(false);
                                            }
                                          }
                                        } />
                                    );
                                  }
                                )}
                              </div>
                            )}
                          </motion.div>
                        )}
                    </AnimatePresence>

                    {isCatalogHydrating && (
                      <div className="mt-2 flex items-center gap-2 rounded-2xl border border-ice/15 bg-ice/5 px-3.5 py-3 text-xs text-ink-muted">
                        <Loader2
                          size={
                            14
                          }
                          className="animate-spin text-ice"
                        />

                        Carregando apresentações oficiais...
                      </div>
                    )}

                    {!isCatalogHydrating &&
                      catalogReference && (
                        <div className="mt-2 rounded-2xl border border-ice/20 bg-ice/5 p-3.5">
                          <div className="flex items-start gap-3">
                            <FileSearch
                              size={
                                17
                              }
                              className="mt-0.5 shrink-0 text-ice"
                            />

                            <div className="min-w-0 flex-1">
                              <MedicationCatalogIdentitySummary
                                canonicalName={catalogReference.canonicalName}
                                referenceType={catalogReference.regulatoryIdentity?.referenceType}
                                manufacturer={catalogReference.registeredManufacturer}
                                registrationNumber={catalogReference.regulatoryIdentity?.referenceType === 'product' ? catalogReference.regulatoryIdentity.registrationNumber : undefined}
                                activeIngredients={catalogReference.activeIngredients}
                                activeIngredient={catalogReference.activeIngredient}
                                presentations={Array.from(new Set((catalogReference.presentations??[]).map(p=>p.label)))}
                                officialForm={regulatoryContext?.pharmaceuticalForm}
                                regulatoryEvidence={extractedRegulatoryEvidenceV14 ? {label:extractedRegulatoryEvidenceV14.label,classification:extractedRegulatoryEvidenceV14.classEvidence?.regulatoryClass,source:extractedRegulatoryEvidenceV14.sourceLabel,verified:extractedRegulatoryEvidenceV14.verified} : undefined}
                                authorityLabel={catalogAuthority.label}
                                divergent={catalogAuthority.state === "possible_divergence"}
                              />

                    {catalogRegulatoryIssues.length >
                      0 &&
                      isRegulatoryReviewOpen && (
                      <div className="mt-3 space-y-2">
                        {catalogRegulatoryIssues.map(
                          (
                            issue
                          ) => (
                            <div
                              key={
                                issue.id
                              }
                              className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-3.5"
                            >
                              <div className="flex items-start gap-2.5">
                                <AlertTriangle
                                  size={
                                    16
                                  }
                                  className="mt-0.5 shrink-0 text-amber-400"
                                />

                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-3">
                                    <p className="text-xs font-semibold text-ink-primary">
                                      {
                                        issue.title
                                      }
                                    </p>

                                    <button
                                      type="button"
                                      aria-label="Fechar revisão regulatória"
                                      onClick={
                                        () => {
                                          setIsRegulatoryReviewOpen(
                                            false
                                          );

                                          trigger(
                                            "vibrate"
                                          );
                                        }
                                      }
                                      className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-400/15 bg-black/10 text-lg leading-none text-ink-muted transition-colors hover:text-ink-primary"
                                    >
                                      ×
                                    </button>
                                  </div>

                                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                                    {
                                      issue.message
                                    }
                                  </p>

                                  {issue.evidence.length >
                                    0 && (
                                    <div className="mt-3 rounded-xl border border-amber-400/15 bg-black/10 p-2.5">
                                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-amber-300">
                                        Evidências
                                      </p>

                                      <div className="mt-1.5 space-y-1">
                                        {issue.evidence.map(
                                          (
                                            evidence
                                          ) => (
                                            <p
                                              key={
                                                evidence
                                              }
                                              className="text-xs leading-relaxed text-ink-muted"
                                            >
                                              •{" "}
                                              {
                                                evidence
                                              }
                                            </p>
                                          )
                                        )}
                                      </div>
                                    </div>
                                  )}

                                  {issue.sources.length >
                                    0 && (
                                    <div className="mt-3 border-t border-amber-400/15 pt-2.5">
                                      <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink-faint">
                                        Fonte regulatória
                                      </p>

                                      <div className="mt-1 space-y-1">
                                        {issue.sources.map(
                                          (
                                            source
                                          ) => (
                                            <p
                                              key={
                                                source.id
                                              }
                                              className="text-xs leading-relaxed text-ink-muted"
                                            >
                                              {
                                                source.label
                                              }
                                              {source.version
                                                ? ` · ${source.version}`
                                                : ""}
                                              {source.verifiedAt
                                                ? ` · verificado em ${formatRegulatoryVerificationDate(source.verifiedAt)}`
                                                : ""}
                                            </p>
                                          )
                                        )}
                                      </div>
                                    </div>
                                  )}

                                  <p className="mt-3 text-xs leading-relaxed text-ink-faint">
                                    O Vault não altera o tipo de receita automaticamente. Confira o documento original antes de modificar o cadastro.
                                  </p>
                                </div>
                              </div>
                            </div>
                          )
                        )}
                      </div>
                    )}

                    {catalogRegulatoryIssues.length >
                      0 &&
                      !isRegulatoryReviewOpen && (
                        <button
                          type="button"
                          onClick={
                            () => {
                              setIsRegulatoryReviewOpen(
                                true
                              );

                              trigger(
                                "vibrate"
                              );
                            }
                          }
                          className="mt-3 flex w-full items-center gap-3 rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] px-3.5 py-3 text-left transition-colors hover:bg-amber-400/10"
                        >
                          <AlertTriangle
                            size={
                              16
                            }
                            className="shrink-0 text-amber-400"
                          />

                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-ink-primary">
                              Receita merece revisão
                            </p>

                            <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                              {catalogRegulatoryIssues[
                                0
                              ]?.suggestedValue
                                ? `Esperado pelo catálogo: ${catalogRegulatoryIssues[0].suggestedValue}`
                                : "Toque para rever a regra e as evidências regulatórias."}
                            </p>
                          </div>

                          <span className="shrink-0 text-sm text-amber-300">
                            ›
                          </span>
                        </button>
                      )}

                              {catalogNameIsDifferent && (
                                <div className="mt-3 rounded-xl border border-ice/15 bg-ice/[0.04] p-3">
                                  <div className="flex items-start gap-2">
                                    <AlertTriangle
                                      size={
                                        14
                                      }
                                      className="mt-0.5 shrink-0 text-amber-400"
                                    />

                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-semibold text-ink-primary">
                                        Referência do catálogo{" "}
                                        {
                                          catalogReference.canonicalName
                                        }
                                      </p>

                                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                                        O catálogo pode usar nome comercial, substância ou denominação canônica diferente. Seu nome atual continua válido até você decidir alterá-lo.
                                      </p>

                                      <div className="mt-2 flex flex-wrap gap-2">
                                        <button
                                          type="button"
                                          onClick={
                                            applyCatalogName
                                          }
                                          className="rounded-xl bg-ice px-3 py-1.5 text-[11px] font-semibold text-void"
                                        >
                                          Usar nome da referência
                                        </button>

                                        <button
                                          type="button"
                                          onClick={
                                            () => {
                                              ++catalogSelectionEpoch.current;
                                              catalogSelectionScope.current = null;
                                              setIsCatalogHydrating(false);
                                              setHydratedCatalogResult(
                                                null
                                              );

                                              setSelectedCatalogReferenceId(
                                                null
                                              );

                                              trigger(
                                                "vibrate"
                                              );
                                            }
                                          }
                                          className="rounded-xl border border-surface-border px-3 py-1.5 text-[11px] font-medium text-ink-muted"
                                        >
                                          Manter meu nome
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              )}

                              {catalogPresentationSuggestions.length >
                                0 &&
                                isCatalogPresentationOpen && (
                                <div className="mt-4 border-t border-ice/10 pt-4">
                                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink-faint">
                                    Apresentações encontradas
                                  </p>

                                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                                    Escolha uma apresentação para preencher a dosagem. O formato só será alterado quando puder ser identificado com segurança.
                                  </p>

                                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    {catalogPresentationSuggestions.map(
                                      (
                                        suggestion
                                      ) => {
                                        const selected =
                                          normalizeCatalogComparisonText(
                                            dosagem
                                          ) ===
                                            normalizeCatalogComparisonText(
                                              suggestion.dosage
                                            ) &&
                                          (
                                            !suggestion.format ||
                                            formato ===
                                              suggestion.format
                                          );

                                        return (
                                          <button
                                            key={
                                              suggestion.key
                                            }
                                            type="button"
                                            title={
                                              suggestion.officialLabel
                                            }
                                            onClick={
                                              () => {
                                                setDosagem(
                                                  suggestion.dosage
                                                );

                                                if (
                                                  suggestion.format
                                                ) {
                                                  setFormato(
                                                    suggestion.format
                                                  );

                                                  setEstoqueUnidade(
                                                    getEstoqueUnidadePorFormato(
                                                      suggestion.format
                                                    )
                                                  );
                                                }

                                                setIsCatalogPresentationOpen(
                                                  false
                                                );

                                                trigger(
                                                  "vibrate"
                                                );
                                              }
                                            }
                                            className={`rounded-2xl border px-3.5 py-3 text-left transition-all active:scale-[0.99] ${
                                              selected
                                                ? "border-ice/50 bg-ice/15"
                                                : "border-surface-border/60 bg-surface-raised hover:border-ice/25 hover:bg-ice/5"
                                            }`}
                                          >
                                            <div className="flex items-start justify-between gap-3">
                                              <div className="min-w-0">
                                                <p className="text-sm font-semibold text-ink-primary">
                                                  {
                                                    suggestion.dosage
                                                  }
                                                </p>

                                                <p className="mt-0.5 text-xs font-medium text-ice">
                                                  {
                                                    suggestion.formatLabel
                                                      ? `${suggestion.formatLabel} identificado`
                                                      : "Formato não confirmado"
                                                  }
                                                </p>
                                              </div>

                                              {selected && (
                                                <Check
                                                  size={
                                                    15
                                                  }
                                                  className="shrink-0 text-ice"
                                                />
                                              )}
                                            </div>

                                            <p className="mt-2 break-words text-xs leading-relaxed text-ink-faint">
                                              {
                                                suggestion.officialLabel
                                              }
                                            </p>

                                            {suggestion.packageDescription && (
                                              <p className="mt-1 break-words text-xs leading-relaxed text-ink-muted">
                                                Embalagem: {suggestion.packageDescription}
                                              </p>
                                            )}
                                          </button>
                                        );
                                      }
                                    )}
                                  </div>

                                  <p className="mt-3 text-xs leading-relaxed text-ink-faint">
                                    Fonte: apresentações atuais do catálogo regulatório. Se o formato não puder ser reconhecido com segurança, apenas a dosagem é preenchida.
                                  </p>
                                </div>
                              )}

                              {catalogPresentationSuggestions.length >
                                0 &&
                                !isCatalogPresentationOpen &&
                                selectedCatalogPresentation && (
                                  <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.055] px-3.5 py-3">
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2">
                                        <CheckCircle2
                                          size={
                                            14
                                          }
                                          className="shrink-0 text-emerald-400"
                                        />

                                        <p className="text-xs font-semibold text-ink-primary">
                                          {
                                            selectedCatalogPresentation.dosage
                                          }
                                          {selectedCatalogPresentation.formatLabel
                                            ? ` · ${selectedCatalogPresentation.formatLabel}`
                                            : ""}
                                        </p>
                                      </div>

                                      <p className="mt-1 text-xs leading-relaxed text-ink-faint">
                                        Apresentação selecionada no catálogo ANVISA
                                      </p>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={
                                        () => {
                                          setIsCatalogPresentationOpen(
                                            true
                                          );

                                          trigger(
                                            "vibrate"
                                          );
                                        }
                                      }
                                      className="shrink-0 rounded-xl border border-ice/20 bg-ice/[0.07] px-3 py-1.5 text-[10px] font-semibold text-ice"
                                    >
                                      Alterar apresentação
                                    </button>
                                  </div>
                                )}
                            </div>
                          </div>
                        </div>
                      )}
                  </div>

                  <div
                    className={`transition-all ${
                      shakeFields.includes(
                        "dosagem"
                      )
                        ? "animate-shake"
                        : ""
                    }`}
                  >
                    <Input
                      label={
                        isGotas
                          ? "Dosagem (ex: 20 gotas/ml)"
                          : "Dosagem (ex: 50mg)"
                      }
                      value={
                        dosagem
                      }
                      onChange={
                        (
                          event
                        ) =>
                          setDosagem(
                            event
                              .target
                              .value
                          )
                      }
                      error={
                        errors.dosagem
                      }
                    />

                    {catalogReference &&
                      dosageCanBeChecked &&
                      !dosageMatchesCatalog && (
                        <div className="mt-2 flex items-start gap-2 rounded-2xl border border-amber-400/25 bg-amber-400/10 px-3.5 py-3">
                          <AlertTriangle
                            size={
                              15
                            }
                            className="mt-0.5 shrink-0 text-amber-400"
                          />

                          <div>
                            <p className="text-xs font-semibold text-ink-primary">
                              Dosagem não encontrada nas apresentações atuais consultadas
                            </p>

                            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                              O Vault não encontrou{" "}
                              <strong>
                                {
                                  dosagem
                                }
                              </strong>{" "}
                              nas apresentações disponíveis para{" "}
                              <strong>
                                {
                                  catalogReference.canonicalName
                                }
                              </strong>
                              . Isso é um aviso de qualidade dos dados, não um bloqueio. Você pode manter a informação.
                            </p>
                          </div>
                        </div>
                      )}

                    {catalogReference &&
                      dosagem.trim() &&
                      catalogPresentations.length ===
                        0 && (
                        <p className="mt-2 text-xs leading-relaxed text-ink-faint">
                          O catálogo não possui apresentações atuais suficientes para validar esta dosagem com segurança.
                        </p>
                      )}
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-ink-primary">
                      Diagnóstico / CID Relacionado
                    </label>

                    <button
                      type="button"
                      onClick={
                        () => {
                          trigger(
                            "vibrate"
                          );

                          setIsCidModalOpen(
                            true
                          );
                        }
                      }
                      className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left transition-colors hover:border-ice/50"
                    >
                      <span className="flex min-w-0 items-center gap-2 truncate font-medium text-ink-primary">
                        <FileSearch
                          size={
                            16
                          }
                          className="shrink-0 text-ice"
                        />

                        {cidIds.length >
                        0
                          ? `${cidIds.length} CID(s) vinculado(s)`
                          : "Vincular CID..."}
                      </span>

                      <span className="ml-2 shrink-0 text-xs font-bold text-ice">
                        Gerenciar
                      </span>
                    </button>
                  </div>
                </div>

                <MedicationAppearancePanel title="Identidade Visual">
                  <MedicationIdentityPreview name={nome} format={formato} colors={cores} laboratorio={laboratorioEtiqueta} />
                  <div className="mb-4 rounded-2xl border border-violet-300/15 bg-violet-300/[.035] p-3">
                    <ManufacturerFieldM129 label="Laboratório na etiqueta (opcional)" value={laboratorioEtiqueta} onChange={setLaboratorioEtiqueta} />
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">Identificação visual da embalagem. Não registra uma compra nem modifica fabricantes de aquisições anteriores.</p>
                  </div>

                  <MedicationFormatPicker
                    selectedFormat={formato}
                    onSelect={handleFormatoChange}
                    columns={4}
                    onMore={() => { trigger("vibrate"); setIsFormatoModalOpen(true); }}
                  />

                  {catalogReference && <MedicationCatalogFormatNotice
                    canonicalName={catalogReference.canonicalName}
                    formatCanBeChecked={formatCanBeChecked}
                    formatMatches={formatMatches}
                    mode="create"
                  />}

                  <MedicationAppearanceColors maxColors={formato === "capsula" ? 2 : 1}>
                    <MedicationIdentityColorPicker colors={cores} maxColors={formato === "capsula" ? 2 : 1} onToggleColor={toggleCor} density="regular" ownerId={user?.id}>
                      <MedicationCustomColorEditorM138 colors={cores} onChoose={toggleCor} format={formato} ownerId={user?.id} />
                    </MedicationIdentityColorPicker>
                  </MedicationAppearanceColors>
                </MedicationAppearancePanel>

                <div className="rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2">
                    <Clock
                      size={
                        16
                      }
                      className="text-ice"
                    />

                    <h3 className="text-sm font-semibold text-ink-primary">
                      Posologia & Uso
                    </h3>
                  </div>

                  <div className="mb-5 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={
                        () => {
                          trigger(
                            "vibrate"
                          );

                          setTipoUso(
                            "continuo"
                          );
                        }
                      }
                      className={`rounded-xl border py-3 text-sm font-bold transition-all ${
                        tipoUso ===
                        "continuo"
                          ? "border-ice bg-ice/10 text-ice"
                          : "border-surface-border/50 bg-surface-raised text-ink-muted"
                      }`}
                    >
                      Contínuo
                    </button>

                    <button
                      type="button"
                      onClick={() => { trigger("vibrate"); setTipoUso("temporario"); setTemporaryCourse(current => ({ ...current, enabled: true })); }}
                      className={`rounded-xl border px-1 py-3 text-xs font-bold transition-all ${tipoUso === "temporario" ? "border-violet-400 bg-violet-400/10 text-violet-300" : "border-surface-border/50 bg-surface-raised text-ink-muted"}`}
                    >
                      Por período
                    </button>

                    <button
                      type="button"
                      onClick={
                        () => {
                          trigger(
                            "vibrate"
                          );

                          setTipoUso(
                            "esporadico"
                          );
                        }
                      }
                      className={`rounded-xl border py-3 text-sm font-bold transition-all ${
                        tipoUso ===
                        "esporadico" || tipoUso === "sos"
                          ? "border-amber-400 bg-amber-400/10 text-amber-400"
                          : "border-surface-border/50 bg-surface-raised text-ink-muted"
                      }`}
                    >
                      SOS
                    </button>
                  </div>

                  {tipoUso ===
                    "continuo" && (
                    <div className="space-y-4 border-t border-surface-border/40 pt-4">
                      <div className="grid grid-cols-2 items-end gap-3">
                        <div
                          className={`transition-all ${
                            shakeFields.includes(
                              "vezesAoDia"
                            )
                              ? "animate-shake"
                              : ""
                          }`}
                        >
                          <Input
                            label="Doses por dia"
                            type="number"
                            inputMode="numeric"
                            min="1"
                            step="1"
                            placeholder="Ex: 2"
                            value={
                              vezesAoDia
                            }
                            onChange={
                              (
                                event
                              ) =>
                                setVezesAoDia(
                                  event
                                    .target
                                    .value
                                )
                            }
                            error={
                              errors.vezesAoDia
                            }
                          />
                        </div>

                        <div
                          className={`transition-all ${
                            shakeFields.includes(
                              "primeiroHorario"
                            )
                              ? "animate-shake"
                              : ""
                          }`}
                        >
                          <MedicationStableTimeInputM4P2
                            label="Horário inicial"
                            value={primeiroHorario}
                            onChange={setPrimeiroHorario}
                            error={errors.primeiroHorario}
                          />
                        </div>
                      </div>

                      <div className="rounded-xl border border-surface-border bg-surface-raised p-4">
                        <p className="mb-2 text-xs font-medium uppercase tracking-wide text-ink-muted">
                          Horários Sugeridos
                        </p>

                        <div className="flex flex-wrap gap-2">
                          {horarios.map(
                            (
                              horario,
                              index
                            ) => (
                              <span
                                key={`${horario}-${index}`}
                                className="rounded-lg border border-surface-border bg-void px-3 py-1.5 font-mono text-sm font-bold text-ice"
                              >
                                {
                                  horario
                                }
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {tipoUso === "temporario" && (
                    <div className="space-y-3">
                      <TemporaryCourseFields value={{ ...temporaryCourse, enabled: true }} onChange={setTemporaryCourse} />
                      <p className="rounded-xl bg-surface-raised p-3 text-center text-xs text-ink-muted">O Vault calcula o plano a partir da prescrição informada; ele não sugere posologia. Estoque só muda ao confirmar cada tomada.</p>
                    </div>
                  )}
                  {(tipoUso === "esporadico" || tipoUso === "sos") && <p className="rounded-xl bg-surface-raised p-3 text-center text-xs text-ink-muted">Sem rotina automática. Registre somente quando houver uso conforme necessidade.</p>}
                </div>
              </motion.div>
            )}

            {currentStep ===
              2 && (
              <motion.div
                key="step2"
                variants={
                  fadeUp
                }
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                <div className="space-y-4 rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div className="mb-2 flex items-center gap-2">
                    <Store
                      size={
                        16
                      }
                      className="text-ice"
                    />

                    <h3 className="text-sm font-semibold text-ink-primary">
                      Origem / Aquisição
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={
                        () => {
                          trigger(
                            "vibrate"
                          );

                          setTipoAquisicao(
                            "comprado"
                          );
                        }
                      }
                      className={`rounded-xl border py-3 text-xs font-bold transition-all ${
                        tipoAquisicao ===
                        "comprado"
                          ? "border-ice bg-ice/10 text-ice"
                          : "border-surface-border/50 bg-surface-raised text-ink-muted"
                      }`}
                    >
                      Particular (Comprado)
                    </button>

                    <button
                      type="button"
                      onClick={
                        () => {
                          trigger(
                            "vibrate"
                          );

                          setTipoAquisicao(
                            "sus"
                          );
                        }
                      }
                      className={`rounded-xl border py-3 text-xs font-bold transition-all ${
                        tipoAquisicao ===
                        "sus"
                          ? "border-emerald-400 bg-emerald-400/10 text-emerald-400"
                          : "border-surface-border/50 bg-surface-raised text-ink-muted"
                      }`}
                    >
                      Retirada SUS / Governo
                    </button>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-sm font-medium text-ink-primary">
                        {tipoAquisicao ===
                        "sus"
                          ? "Posto de Saúde / Farmácia Pública"
                          : "Em qual farmácia comprou?"}
                      </label>

                      {farmaciaId && (
                        <button
                          type="button"
                          onClick={
                            () => {
                              setFarmaciaId(
                                ""
                              );

                              setFarmaciaNome(
                                ""
                              );
                            }
                          }
                          className="flex items-center gap-1 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold uppercase text-coral"
                        >
                          <Eraser
                            size={
                              12
                            }
                          />

                          Limpar
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={
                        () =>
                          setIsPharmacyModalOpen(
                            true
                          )
                      }
                      className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left transition-all hover:border-ice/50"
                    >
                      <span className="truncate font-medium text-ink-primary">
                        {farmaciaNome ||
                          (
                            tipoAquisicao ===
                            "sus"
                              ? "Selecionar posto/farmácia pública..."
                              : "Selecionar farmácia..."
                          )}
                      </span>

                      <span className="text-xs font-bold text-ice">
                        Selecionar
                      </span>
                    </button>
                  </div>

                  {tipoAquisicao ===
                  "comprado" ? (
                    <Input
                      label="Valor pago (R$)"
                      type="text"
                      inputMode="numeric"
                      placeholder="0,00"
                      value={
                        preco
                      }
                      onChange={
                        (
                          event
                        ) =>
                          setPreco(
                            handleCurrencyMask(
                              event
                                .target
                                .value
                            )
                          )
                      }
                      icon={
                        <DollarSign
                          size={
                            16
                          }
                          className="text-emerald-400"
                        />
                      }
                    />
                  ) : (
                    <div className="space-y-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                      <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                        <RefreshCw
                          size={
                            14
                          }
                        />

                        Controle de Dispensação SUS
                      </div>

                      <div
                        className={
                          shakeFields.includes(
                            "dataRetornoSusTexto"
                          )
                            ? "animate-shake"
                            : ""
                        }
                      >
                        <Input
                          label="Próxima data de retorno ao posto"
                          placeholder="DD/MM/AAAA"
                          value={
                            dataRetornoSusTexto
                          }
                          onChange={
                            (
                              event
                            ) =>
                              setDataRetornoSusTexto(
                                mascaraData(
                                  event
                                    .target
                                    .value
                                )
                              )
                          }
                          error={
                            errors.dataRetornoSusTexto
                          }
                          maxLength={
                            10
                          }
                          inputMode="numeric"
                        />
                      </div>

                      <p className="text-xs text-ink-muted">
                        O Vault pode usar essa data para lembrar quando chegar o período informado para uma nova retirada.
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-4 rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div className="mb-2 flex items-center gap-2">
                    <Stethoscope
                      size={
                        16
                      }
                      className="text-ice"
                    />

                    <h3 className="text-sm font-semibold text-ink-primary">
                      Rede de Apoio (Opcional)
                    </h3>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-xs font-medium text-ink-muted">
                        Médico Prescritor
                      </label>

                      {medicoId && (
                        <button
                          type="button"
                          onClick={
                            () => {
                              setMedicoId(
                                ""
                              );

                              setMedicoNome(
                                ""
                              );
                            }
                          }
                          className="flex items-center gap-1 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold uppercase text-coral"
                        >
                          <Eraser
                            size={
                              12
                            }
                          />

                          Limpar
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={
                        () =>
                          setIsDoctorModalOpen(
                            true
                          )
                      }
                      className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-left"
                    >
                      <span className="block truncate font-medium text-ink-primary">
                        {medicoNome ||
                          "Vincular médico..."}
                      </span>

                      <span className="text-xs font-bold text-ice">
                        Alterar
                      </span>
                    </button>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-xs font-medium text-ink-muted">
                        Hospital
                      </label>

                      {hospitalId && (
                        <button
                          type="button"
                          onClick={
                            () => {
                              setHospitalId(
                                ""
                              );

                              setHospitalNome(
                                ""
                              );
                            }
                          }
                          className="flex items-center gap-1 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold uppercase text-coral"
                        >
                          <Eraser
                            size={
                              12
                            }
                          />

                          Limpar
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={
                        () =>
                          setIsHospitalModalOpen(
                            true
                          )
                      }
                      className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-left"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Building2
                          size={
                            16
                          }
                          className="shrink-0 text-violet-400"
                        />

                        <span className="truncate font-medium text-ink-primary">
                          {hospitalNome ||
                            "Vincular hospital..."}
                        </span>
                      </span>

                      <span className="text-xs font-bold text-ice">
                        Alterar
                      </span>
                    </button>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-xs font-medium text-ink-muted">
                        Local / Posto
                      </label>

                      {localId && (
                        <button
                          type="button"
                          onClick={
                            () => {
                              setLocalId(
                                ""
                              );

                              setLocalNome(
                                ""
                              );
                            }
                          }
                          className="flex items-center gap-1 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold uppercase text-coral"
                        >
                          <Eraser
                            size={
                              12
                            }
                          />

                          Limpar
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={
                        () =>
                          setIsLocalModalOpen(
                            true
                          )
                      }
                      className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-left"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <MapPin
                          size={
                            16
                          }
                          className="shrink-0 text-emerald-400"
                        />

                        <span className="truncate font-medium text-ink-primary">
                          {localNome ||
                            "Vincular local..."}
                        </span>
                      </span>

                      <span className="text-xs font-bold text-ice">
                        Alterar
                      </span>
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {currentStep ===
              3 && (
              <motion.div
                key="step3"
                variants={
                  fadeUp
                }
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                <div className="mb-4 rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ice/10 text-ice">
                        <RefreshCw
                          size={
                            20
                          }
                        />
                      </div>

                      <div>
                        <h3 className="text-sm font-semibold text-ink-primary">
                          Registrar aquisição inicial
                        </h3>

                        <p className="text-xs text-ink-muted">
                          Registrar esta aquisição no histórico, sem somar novamente o saldo inicial contado.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={
                        () => {
                          trigger(
                            "vibrate"
                          );

                          setRegistrarAquisicaoInicial(
                            (
                              previous
                            ) =>
                              !previous
                          );
                        }
                      }
                      className={`h-6 w-11 rounded-full p-0.5 transition-colors ${
                        registrarAquisicaoInicial
                          ? "bg-ice"
                          : "border border-surface-border bg-surface-raised"
                      }`}
                      aria-label="Registrar aquisição inicial"
                    >
                      <div
                        className={`h-5 w-5 rounded-full bg-void shadow-sm transition-transform ${
                          registrarAquisicaoInicial
                            ? "translate-x-5"
                            : ""
                        }`}
                      />
                    </button>
                  </div>
                </div>                  <CalculadoraGotas
                    frascos={frascosAdquiridos}
                    setFrascos={setFrascosAdquiridos}
isAtivo={
                    isGotas
                  }
                  onToggle={
                    (
                      ativo
                    ) =>
                      handleFormatoChange(
                        ativo
                          ? "gota"
                          : "comprimido"
                      )
                  }
                  mlTotal={
                    mlTotal
                  }
                  setMlTotal={
                    setMlTotal
                  }
                  gotasPorMl={
                    gotasPorMl
                  }
                  setGotasPorMl={
                    setGotasPorMl
                  }
                  onEstoqueCalculado={
                    (
                      value
                    ) => {
                      setEstoqueGotasCalculado(
                        value
                      );

                      if (
                        estoqueAtivo &&
                        value > 0
                      ) {
                        setEstoqueQuantidade(
                          String(
                            value
                          )
                        );
                      }
                    }
                  }
                />

                {registrarAquisicaoInicial && !estoqueAtivo && <div className="rounded-2xl border border-surface-border bg-surface p-3"><Input label="Data da aquisição" value={estoqueDataReferenciaTexto} onChange={e=>setEstoqueDataReferenciaTexto(mascaraData(e.target.value))} maxLength={10} inputMode="numeric" error={errors.estoqueDataReferenciaTexto}/><p className="mt-2 text-xs text-ink-muted">O histórico não alterará o saldo sem quantidade informada.</p></div>}
                {registrarAquisicaoInicial && estoqueAtivo && <label className="flex min-h-12 items-start gap-3 rounded-2xl border border-ice/20 bg-ice/[.035] p-3.5">
                  <input type="checkbox" className="mt-1 size-5 shrink-0 accent-[var(--color-ice)]"
                    checked={initialReceiptCountP0===JSON.stringify([catalogScopeKey,estoqueUnidade,estoqueQuantidade,estoqueDataReferenciaTexto,estoqueGotasCalculado,mlTotal,gotasPorMl])}
                    onChange={e=>setInitialReceiptCountP0(e.currentTarget.checked?JSON.stringify([catalogScopeKey,estoqueUnidade,estoqueQuantidade,estoqueDataReferenciaTexto,estoqueGotasCalculado,mlTotal,gotasPorMl]):null)}/>
                  <span className="min-w-0 text-xs leading-relaxed text-ink-secondary"><strong className="block text-sm text-ink-primary">Saldo atual conferido</strong>O total informado já inclui esta compra ou retirada inicial. O VAULT não somará a aquisição novamente. Para uma aquisição com quantidade diferente do saldo atual, registre o recebimento separadamente.</span>
                </label>}
                {registrarAquisicaoInicial && <div className="rounded-[22px] border border-violet-400/20 bg-violet-400/[0.035] p-3.5">
                  <ManufacturerFieldM129 label="Laboratório deste frasco ou caixa" value={fabricanteAquisicao} onChange={setFabricanteAquisicao}/>
                  <p className="mt-2 text-[11px] text-ink-muted">Opcional. Pertence somente a esta aquisição inicial e não altera fabricantes de lotes anteriores.</p>
                </div>}
                <div className="rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Package
                        size={
                          16
                        }
                        className="text-ice"
                      />

                      <h3 className="text-sm font-semibold text-ink-primary">
                        Controle de Estoque
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={
                        toggleEstoque
                      }
                      className={`h-6 w-11 rounded-full p-0.5 transition-colors ${
                        estoqueAtivo
                          ? "bg-ice"
                          : "border border-surface-border bg-surface-raised"
                      }`}
                      aria-label="Ativar controle de estoque"
                    >
                      <div
                        className={`h-5 w-5 rounded-full bg-void shadow-sm transition-transform ${
                          estoqueAtivo
                            ? "translate-x-5"
                            : ""
                        }`}
                      />
                    </button>
                  </div>

                  <AnimatePresence>
                    {estoqueAtivo && (
                      <motion.div
                        initial={{
                          opacity: 0,
                          height: 0,
                        }}
                        animate={{
                          opacity: 1,
                          height:
                            "auto",
                        }}
                        exit={{
                          opacity: 0,
                          height: 0,
                        }}
                      >
                        {!isGotas && <MedicationPackageConversionSS7 key={estoqueUnidade} medication={{estoque_unidade_medida:estoqueUnidade}} draftBalance onDraftApply={evidence=>{setEstoqueQuantidade(String(evidence.totalUnits));}}/>}
                        <div className="mb-4 grid grid-cols-2 gap-3">
                          <div
                            className={`transition-all ${
                              shakeFields.includes(
                                "estoqueQuantidade"
                              )
                                ? "animate-shake"
                                : ""
                            }`}
                          >
                            <Input
                              label={isGotas && estoqueGotasCalculado > 0 ? "Saldo calculado em gotas" : (registrarAquisicaoInicial ? "Saldo atual contado (igual ao recebido)" : "Quantidade inicial")}
                              type="number"
                              inputMode="decimal"
                              min="0"
                              placeholder="Ex: 30"
                              value={
                                estoqueQuantidade
                              }
                              onChange={
                                (
                                  event
                                ) =>
                                  setEstoqueQuantidade(
                                    event
                                      .target
                                      .value
                                  )
                              }
                              error={
                                errors.estoqueQuantidade
                              }
                            />
                          </div>

                          <div
                            className={
                              shakeFields.includes(
                                "estoqueUnidadePorDose"
                              )
                                ? "animate-shake"
                                : ""
                            }
                          >
                            <Input
                              label="Consumo por dose"
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.5"
                              placeholder="Opcional"
                              value={
                                estoqueUnidadePorDose
                              }
                              onChange={
                                (
                                  event
                                ) =>
                                  setEstoqueUnidadePorDose(
                                    event
                                      .target
                                      .value
                                  )
                              }
                              error={
                                errors.estoqueUnidadePorDose
                              }
                            />
                          </div>
                        </div>

                        <p className="mb-4 text-xs leading-relaxed text-ink-muted">
                          Informe o consumo por dose somente se souber o valor. Sem essa informação, o Vault registra as tomadas normalmente, mas não calcula consumo automático do estoque.
                        </p>

                        <div
                          className={
                            shakeFields.includes(
                              "estoqueDataReferenciaTexto"
                            )
                              ? "animate-shake"
                              : ""
                          }
                        >
                          <Input
                            label="Data da Aquisição / Retirada"
                            value={
                              estoqueDataReferenciaTexto
                            }
                            onChange={
                              (
                                event
                              ) =>
                                setEstoqueDataReferenciaTexto(
                                  mascaraData(
                                    event
                                      .target
                                      .value
                                  )
                                )
                            }
                            error={
                              errors.estoqueDataReferenciaTexto
                            }
                            maxLength={
                              10
                            }
                            inputMode="numeric"
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2">
                    <FileText
                      size={
                        16
                      }
                      className="text-ice"
                    />

                    <h3 className="text-sm font-semibold text-ink-primary">
                      Receita & Vínculos
                    </h3>
                  </div>

                  <div
                    className={`mb-4 rounded-2xl border px-3.5 py-3 ${
                      !catalogReference
                        ? "border-surface-border/40 bg-surface-raised/45"
                        : catalogRegulatoryIssues.length > 0
                          ? "border-amber-400/30 bg-amber-400/[0.07]"
                          : (catalogReference.regulatoryRules?.length ?? 0) > 0
                            ? "border-emerald-400/20 bg-emerald-400/[0.05]"
                            : "border-ice/20 bg-ice/[0.045]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-black uppercase tracking-[0.14em] text-ink-faint">
                        Verificação regulatória
                      </p>

                      {catalogReference && (
                        <span className="rounded-full border border-ice/15 bg-ice/[0.06] px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-ice">
                          ANVISA
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-1.5 text-[10px] font-semibold leading-relaxed ${
                        catalogRegulatoryIssues.length > 0
                          ? "text-amber-300"
                          : "text-ink-muted"
                      }`}
                    >
                      {!catalogReference
                        ? "Escolha uma referência do catálogo para verificar o tipo de receita."
                        : catalogRegulatoryIssues.length > 0
                          ? "Revisar tipo de receita: existe uma divergência regulatória conclusiva com a referência selecionada."
                          : (catalogReference.regulatoryRules?.length ?? 0) > 0
                            ? "Nenhuma divergência conclusiva foi encontrada com as regras e o contexto disponíveis."
                            : "A referência está identificada, mas a base ainda não possui classificação regulatória conclusiva suficiente para sugerir correção de receita."}
                    </p>
                  </div>

                  <SeletorReceita
                    selected={
                      tipoReceita
                    }
                    onChange={
                      setTipoReceita
                    }
                  />

                  <div className="mb-5 mt-4 grid grid-cols-2 gap-3">
                    <div
                      className={
                        shakeFields.includes(
                          "dataReceitaTexto"
                        )
                          ? "animate-shake"
                          : ""
                      }
                    >
                      <Input
                        label="Data da receita"
                        placeholder="DD/MM/AAAA"
                        value={
                          dataReceitaTexto
                        }
                        onChange={
                          (
                            event
                          ) =>
                            handleDataReceitaChange(
                              event
                                .target
                                .value
                            )
                        }
                        error={
                          errors.dataReceitaTexto
                        }
                        maxLength={
                          10
                        }
                        inputMode="numeric"
                      />
                    </div>

                    <div
                      className={
                        shakeFields.includes(
                          "proximaRenovacaoTexto"
                        )
                          ? "animate-shake"
                          : ""
                      }
                    >
                      <Input
                        label="Próxima renovação"
                        placeholder="DD/MM/AAAA"
                        value={
                          proximaRenovacaoTexto
                        }
                        onChange={
                          (
                            event
                          ) =>
                            setProximaRenovacaoTexto(
                              mascaraData(
                                event
                                  .target
                                  .value
                              )
                            )
                        }
                        error={
                          errors.proximaRenovacaoTexto
                        }
                        maxLength={
                          10
                        }
                        inputMode="numeric"
                      />
                    </div>
                  </div>

                  {!attachment ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-surface-border/60 bg-surface-raised p-6">
                      <FileText
                        size={
                          32
                        }
                        className="mb-2 text-ink-muted"
                      />

                      <p className="text-sm font-semibold text-ink-primary">
                        Nenhuma receita anexada
                      </p>

                      <p className="mb-4 mt-1 text-center text-xs text-ink-muted">
                        Você ainda não vinculou a foto ou PDF da prescrição.
                      </p>

                      <button
                        type="button"
                        onClick={
                          () =>
                            fileInputRef.current?.click()
                        }
                        className="flex items-center gap-2 rounded-xl bg-ice/10 px-4 py-2 text-xs font-bold text-ice active:scale-95"
                      >
                        <Upload
                          size={
                            14
                          }
                        />

                        Arquivo
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 rounded-2xl border border-surface-border/50 bg-surface-raised p-3">
                      <div className="flex h-11 w-11 overflow-hidden rounded-xl bg-surface">
                        {attachment.type ===
                        "image" ? (
                          <img
                            src={
                              attachment.url
                            }
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <FileText
                            size={
                              20
                            }
                            className="m-auto text-coral"
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-ink-primary">
                          {
                            attachment.name
                          }
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={
                          removeAttachment
                        }
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-coral/10 text-coral"
                        aria-label="Remover anexo"
                      >
                        <X
                          size={
                            16
                          }
                        />
                      </button>
                    </div>
                  )}

                  <div className="mt-6 border-t border-surface-border/40 pt-5">
                    <button
                      type="button"
                      onClick={
                        () =>
                          setIsTratamentoModalOpen(
                            true
                          )
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-2xl border border-surface-border bg-surface-raised py-3 text-sm font-bold text-ink-primary transition-colors hover:border-ice/50"
                    >
                      <Activity
                        size={
                          16
                        }
                        className="text-violet-400"
                      />

                      {tratamentosSelecionados.length >
                      0
                        ? `${tratamentosSelecionados.length} Quadro(s) vinculado(s)`
                        : "Vincular Tratamento/CID"}
                    </button>
                  </div>

                  <div className="mt-4">
                    <TextArea
                      label="Anotações"
                      placeholder="Posologia complexa, dicas..."
                      value={
                        observacoes
                      }
                      onChange={
                        (
                          event
                        ) =>
                          setObservacoes(
                            event
                              .target
                              .value
                          )
                      }
                    />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-surface-border/40 bg-void/90 p-5 pb-[calc(1rem+env(safe-area-inset-bottom))] backdrop-blur-xl vault-form-footer-r03">
          <div className="mx-auto flex max-w-2xl gap-3">
            {currentStep >
              1 && (
              <Button
                type="button"
                variant="secondary"
                onClick={
                  prevStep
                }
                className="flex max-w-[100px] flex-1 items-center justify-center"
              >
                <ChevronLeft aria-hidden="true" size={20} />
                <span className="sr-only">Voltar à etapa {currentStep - 1}: {stepLabels[currentStep-2]}</span>
              </Button>
            )}

            {currentStep <
            totalSteps ? (
              <Button
                type="button"
                onClick={
                  nextStep
                }
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl text-base font-bold shadow-lg shadow-ice/20"
              >
                Avançar
                <span className="sr-only"> para {stepLabels[currentStep]}</span>

                <ChevronRight
                  size={
                    20
                  }
                />
              </Button>
            ) : (
              <Button
                type="button"
                onClick={
                  handleSubmit
                }
                disabled={
                  isSubmitting ||
                  isCatalogHydrating ||
                  partialSaveP0?.scope===catalogScopeKey ||
                  !activePersonId
                }
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-base font-bold text-white shadow-lg shadow-emerald-500/20 hover:bg-emerald-600"
              >
                {isSubmitting ? (
                  <>
                    <Loader2
                      size={
                        20
                      }
                      className="animate-spin"
                    />

                    Salvando...
                  </>
                ) : (
                  <>
                    <CheckCircle2
                      size={
                        20
                      }
                    />

                    Concluir Cadastro
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        <MedicationAdditionalFormatsSheet
          open={isFormatoModalOpen}
          selectedFormat={formato}
          onSelect={handleFormatoChange}
          onClose={() => setIsFormatoModalOpen(false)}
        />

        <AnimatePresence>
          {retroactivePostCreate && (
            <>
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
                className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-sm"
              />

              <motion.div
                initial={{
                  opacity:
                    0,

                  y:
                    30,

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
                    30,

                  scale:
                    0.98,
                }}
                transition={{
                  duration:
                    0.18,
                }}
                className="fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[140] mx-auto max-w-lg rounded-[30px] border border-ice/25 bg-surface p-5 shadow-2xl"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-400">
                    <CheckCircle2
                      size={
                        20
                      }
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-emerald-400">
                      Medicamento cadastrado
                    </p>

                    <h3 className="mt-1 truncate text-base font-bold text-ink-primary">
                      {
                        retroactivePostCreate
                          .medicamentoNome
                      }
                    </h3>

                    <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                      O estoque foi reconstruído até hoje. Existem{" "}
                      <strong className="text-ink-primary">
                        {
                          retroactivePostCreate
                            .totalSlots
                        }{" "}
                        dose(s) anteriores
                      </strong>{" "}
                      disponíveis para revisão.
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-start gap-2 rounded-2xl border border-ice/15 bg-ice/5 p-3">
                  <InfoIcon
                    size={
                      14
                    }
                    className="mt-0.5 shrink-0 text-ice"
                  />

                  <p className="text-xs leading-relaxed text-ink-muted">
                    A revisão histórica não movimenta o estoque atual e nenhuma dose será confirmada automaticamente.
                  </p>
                </div>

                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    onClick={
                      revisarRetroativoAgora
                    }
                    className="flex w-full items-center justify-between rounded-2xl bg-ice px-4 py-3.5 text-left text-void transition-all active:scale-[0.99]"
                  >
                    <div>
                      <p className="text-xs font-bold">
                        Revisar histórico agora
                      </p>

                      <p className="mt-0.5 text-xs opacity-70">
                        Abrir a revisão retroativa assistida
                      </p>
                    </div>

                    <ChevronRight
                      size={
                        18
                      }
                    />
                  </button>

                  <button
                    type="button"
                    onClick={
                      revisarRetroativoDepois
                    }
                    className="w-full rounded-2xl border border-surface-border bg-surface-raised px-4 py-3.5 text-xs font-semibold text-ink-muted transition-all active:scale-[0.99]"
                  >
                    Fazer depois
                  </button>
                </div>

                <p className="mt-3 text-center text-xs leading-relaxed text-ink-faint">
                  Você poderá revisar o período depois pela Linha do Tempo.
                </p>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {retroactivePreview && (
            <>
              <motion.button
                type="button"
                aria-label="Fechar revisão do cadastro retroativo"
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
                onClick={
                  () =>
                    setRetroactivePreview(
                      null
                    )
                }
                className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-sm"
              />

              <motion.div
                initial={{
                  opacity:
                    0,

                  y:
                    28,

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
                    28,

                  scale:
                    0.98,
                }}
                transition={{
                  duration:
                    0.18,
                }}
                className="fixed inset-x-3 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-[120] mx-auto max-w-lg rounded-[30px] border border-ice/25 bg-surface p-5 shadow-2xl"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-ice/10 text-ice">
                    <Clock
                      size={
                        20
                      }
                    />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-xs font-bold uppercase tracking-[0.16em] text-ice">
                      Cadastro retroativo
                    </p>

                    <h3 className="mt-1 text-base font-bold text-ink-primary">
                      Este estoque começou antes de hoje
                    </h3>

                    <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                      A aquisição/retirada informada foi em{" "}
                      <strong className="text-ink-primary">
                        {
                          estoqueDataReferenciaTexto
                        }
                      </strong>
                      . O Vault encontrou{" "}
                      <strong className="text-ink-primary">
                        {
                          retroactivePreview
                            .analise
                            .dosesProgramadas
                        }{" "}
                        dose(s) programada(s)
                      </strong>{" "}
                      em{" "}
                      {
                        retroactivePreview
                          .analise
                          .diasDecorridos
                      }{" "}
                      dia(s) completos anteriores a hoje.
                    </p>
                  </div>
                </div>

                <div className="mt-4 rounded-2xl border border-surface-border bg-surface-raised p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-faint">
                        Estoque na aquisição
                      </p>

                      <p className="mt-1 text-sm font-bold text-ink-primary">
                        {new Intl.NumberFormat(
                          "pt-BR",
                          {
                            maximumFractionDigits:
                              2,
                          }
                        ).format(
                          retroactivePreview
                            .analise
                            .estoqueInicial
                        )}{" "}
                        {
                          retroactivePreview
                            .unidadeLabel
                        }
                      </p>
                    </div>

                    <ChevronRight
                      size={
                        18
                      }
                      className="text-ink-faint"
                    />

                    <div className="text-right">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ice">
                        Estimativa hoje
                      </p>

                      <p className="mt-1 text-sm font-bold text-ice">
                        {new Intl.NumberFormat(
                          "pt-BR",
                          {
                            maximumFractionDigits:
                              2,
                          }
                        ).format(
                          retroactivePreview
                            .analise
                            .estoqueEstimadoAtual
                        )}{" "}
                        {
                          retroactivePreview
                            .unidadeLabel
                        }
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 border-t border-surface-border/60 pt-3">
                    <p className="text-xs leading-relaxed text-ink-muted">
                      Consumo estimado:{" "}
                      <strong className="text-ink-primary">
                        {new Intl.NumberFormat(
                          "pt-BR",
                          {
                            maximumFractionDigits:
                              2,
                          }
                        ).format(
                          retroactivePreview
                            .analise
                            .quantidadeEstimadaConsumida
                        )}{" "}
                        {
                          retroactivePreview
                            .unidadeLabel
                        }
                      </strong>
                      .
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex gap-2 rounded-2xl border border-amber-400/20 bg-amber-400/5 p-3">
                  <AlertTriangle
                    size={
                      15
                    }
                    className="mt-0.5 shrink-0 text-amber-400"
                  />

                  <p className="text-xs leading-relaxed text-ink-muted">
                    Isso é uma estimativa de estoque, não um histórico de adesão. O Vault{" "}
                    <strong className="text-ink-primary">
                      não marcará doses passadas como tomadas
                    </strong>
                    .
                  </p>
                </div>

                <div className="mt-4 space-y-2">
                  <button
                    type="button"
                    onClick={
                      () => {
                        retroactiveDecisionRef.current =
                          {
                            signature:
                              retroactivePreview.signature,

                            mode:
                              "adjust",
                          };

                        setRetroactivePreview(
                          null
                        );

                        trigger(
                          "success"
                        );

                        handleSubmit();
                      }
                    }
                    className="flex w-full items-center justify-between rounded-2xl bg-ice px-4 py-3.5 text-left text-void transition-all active:scale-[0.99]"
                  >
                    <div>
                      <p className="text-xs font-bold">
                        Ajustar estoque retroativamente
                      </p>

                      <p className="mt-0.5 text-xs opacity-70">
                        Usar o saldo estimado para hoje
                      </p>
                    </div>

                    <CheckCircle2
                      size={
                        18
                      }
                    />
                  </button>

                  <button
                    type="button"
                    onClick={
                      () => {
                        retroactiveDecisionRef.current =
                          {
                            signature:
                              retroactivePreview.signature,

                            mode:
                              "keep",
                          };

                        setRetroactivePreview(
                          null
                        );

                        trigger(
                          "vibrate"
                        );

                        handleSubmit();
                      }
                    }
                    className="flex w-full items-center justify-between rounded-2xl border border-surface-border bg-surface-raised px-4 py-3.5 text-left text-ink-primary transition-all active:scale-[0.99]"
                  >
                    <div>
                      <p className="text-xs font-bold">
                        Manter quantidade informada
                      </p>

                      <p className="mt-0.5 text-xs text-ink-muted">
                        A quantidade digitada representa meu saldo atual
                      </p>
                    </div>

                    <Package
                      size={
                        18
                      }
                      className="text-ink-muted"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={
                      () => {
                        trigger(
                          "vibrate"
                        );

                        setRetroactivePreview(
                          null
                        );

                        window.setTimeout(
                          () => {
                            document
                              .querySelector(
                                '[name="estoqueDataReferenciaTexto"]'
                              )
                              ?.scrollIntoView({
                                behavior:
                                  "smooth",

                                block:
                                  "center",
                              });
                          },
                          80
                        );
                      }
                    }
                    className="w-full rounded-2xl px-4 py-3 text-xs font-semibold text-ink-muted transition-colors hover:text-ink-primary"
                  >
                    Revisar data ou estoque
                  </button>
                </div>

                <p className="mt-3 text-center text-xs leading-relaxed text-ink-faint">
                  Dias anteriores ficarão disponíveis na Linha do Tempo, mas só entrarão como tomada ou ignorada quando houver confirmação real.
                </p>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        <ConfirmationModal
          isOpen={showDraftExitR04}
          onClose={()=>setShowDraftExitR04(false)}
          onConfirm={()=>{setShowDraftExitR04(false);router.replace(returnFromCreateR04());}}
          title="Sair do cadastro?"
          message="As informações ainda não salvas deste cadastro serão descartadas."
          confirmLabel="Descartar e sair"
          cancelLabel="Continuar cadastro"
          type="warning"
        />
        <ConfirmationModal
          isOpen={showDosageConfirmation}
          onClose={() => setShowDosageConfirmation(false)}
          onConfirm={() => {
            dosageAcknowledgementRef.current = [
              catalogReference?.id ?? "no-reference",
              dosagem.trim(),
            ].join("|");
            setShowDosageConfirmation(false);
            window.setTimeout(handleSubmit, 0);
          }}
          title="Conferir concentração"
          message={`A concentração "${dosagem}" não foi encontrada nas apresentações consultadas para ${catalogReference?.canonicalName ?? nome}. Confira a receita ou a embalagem. Se a informação estiver correta, você pode mantê-la como dado manual.`}
          confirmLabel="Manter como informado"
          cancelLabel="Revisar cadastro"
          type="warning"
        />

        <ConfirmationModal
          isOpen={
            showDesativarEstoqueModal
          }
          onClose={
            () =>
              setShowDesativarEstoqueModal(
                false
              )
          }
          onConfirm={
            () => {
              setEstoqueAtivo(
                false
              );

              setShowDesativarEstoqueModal(
                false
              );
            }
          }
          title="Desativar controle de estoque?"
          message="Você está prestes a desativar o controle de estoque para este medicamento. A posologia e os horários continuam vinculados ao medicamento."
          confirmLabel="Desativar"
          cancelLabel="Cancelar"
          type="warning"
        />

        {(isSubmitting ||
          uploadProgress >
            0) && (
          <FloatingSpinner
            label={
              uploadProgress >
              0
                ? `Enviando anexo... ${uploadProgress}%`
                : "Salvando medicamento..."
            }
          />
        )}

        <SelectionModal<any>
          isOpen={
            isCidModalOpen
          }
          onClose={
            () =>
              setIsCidModalOpen(
                false
              )
          }
          title="Selecionar CID"
          items={
            cids ||
            []
          }
          getItemId={
            (
              item
            ) =>
              item.id!
          }
          getItemLabel={
            (
              item
            ) =>
              `${item.codigo} - ${item.descricao}`
          }
          onCreateNew={
            () => {
              setIsCidModalOpen(
                false
              );

              router.push(
                "/saude/cids/novo"
              );
            }
          }
          createNewLabel="Cadastrar Novo CID"
          onSelect={
            (
              item
            ) => {
              trigger(
                "vibrate"
              );

              setCidIds(
                (
                  previous
                ) => {
                  if (
                    previous.includes(
                      item.id!
                    )
                  ) {
                    return previous.filter(
                      (
                        id
                      ) =>
                        id !==
                        item.id!
                    );
                  }

                  return [
                    ...previous,
                    item.id!,
                  ];
                }
              );
            }
          }
          renderItem={
            (
              item
            ) => {
              const isSelected =
                cidIds.includes(
                  item.id!
                );

              return (
                <div className="flex w-full items-center gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                      isSelected
                        ? "bg-emerald-400 text-void"
                        : "bg-ice/10 text-ice"
                    }`}
                  >
                    {isSelected ? (
                      <Check
                        size={
                          18
                        }
                      />
                    ) : (
                      <FileText
                        size={
                          18
                        }
                      />
                    )}
                  </div>

                  <div className="min-w-0 text-left">
                    <p
                      className={`font-semibold ${
                        isSelected
                          ? "text-emerald-400"
                          : "text-ink-primary"
                      }`}
                    >
                      {
                        item.codigo
                      }
                    </p>

                    <p className="truncate text-xs text-ink-muted">
                      {
                        item.descricao
                      }
                    </p>
                  </div>
                </div>
              );
            }
          }
        />

        <SelectionModal<Farmacia>
          isOpen={
            isPharmacyModalOpen
          }
          onClose={
            () =>
              setIsPharmacyModalOpen(
                false
              )
          }
          title="Selecionar Farmácia"
          placeholder="Buscar farmácia..."
          items={
            farmacias
          }
          getItemId={
            (
              item
            ) =>
              item.id!
          }
          getItemLabel={pharmacySearchText}
          scopeKey={catalogScopeKey??"unavailable"}
          enableQuickCreate
          onQuickCreate={name=>farmaciasRepository.selectOrCreateByName(name)}
          createNewLabel="Cadastrar farmácia"
          onSelect={
            (
              item
            ) => {
              setFarmaciaId(
                item.id!
              );

              setFarmaciaNome(
                item.nome
              );

              setIsPharmacyModalOpen(
                false
              );
            }
          }
          renderItem={item=><PharmacySelectionCard pharmacy={item} />}
        />

        <SelectionModal<Medico>
          isOpen={
            isDoctorModalOpen
          }
          onClose={
            () =>
              setIsDoctorModalOpen(
                false
              )
          }
          title="Médico Prescritor"
          items={
            medicos
          }
          getItemId={
            (
              item
            ) =>
              item.id!
          }
          getItemLabel={
            (
              item
            ) =>
              item.nome
          }
          scopeKey={catalogScopeKey??"unavailable"}
          enableQuickCreate
          onQuickCreate={
            async (
              name
            ) => {
              const id =
                await addMedico({
                  nome:
                    name,
                });

              return {
                id,
                nome:
                  name,
              } as Medico;
            }
          }
          onSelect={
            (
              item
            ) => {
              setMedicoId(
                item.id!
              );

              setMedicoNome(
                item.nome
              );

              setIsDoctorModalOpen(
                false
              );
            }
          }
          renderItem={
            (
              item
            ) => (
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ice/10 text-ice">
                  <Stethoscope
                    size={
                      18
                    }
                  />
                </div>

                <div className="text-left">
                  <p className="font-semibold text-ink-primary">
                    {
                      item.nome
                    }
                  </p>
                </div>
              </div>
            )
          }
        />

        <SelectionModal<Hospital>
          isOpen={
            isHospitalModalOpen
          }
          onClose={
            () =>
              setIsHospitalModalOpen(
                false
              )
          }
          title="Selecionar Hospital"
          items={
            hospitais
          }
          getItemId={
            (
              item
            ) =>
              item.id!
          }
          getItemLabel={
            (
              item
            ) =>
              item.nome
          }
          scopeKey={catalogScopeKey??"unavailable"}
          enableQuickCreate
          onQuickCreate={
            async (
              name
            ) => {
              const id =
                await addHospital({
                  nome:
                    name,

                  tipo:
                    "hospital",
                });

              return {
                id,
                nome:
                  name,

                tipo:
                  "hospital",
              } as Hospital;
            }
          }
          onSelect={
            (
              item
            ) => {
              setHospitalId(
                item.id!
              );

              setHospitalNome(
                item.nome
              );

              setIsHospitalModalOpen(
                false
              );
            }
          }
          renderItem={
            (
              item
            ) => (
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-coral/10 text-coral">
                  <Building2
                    size={
                      18
                    }
                  />
                </div>

                <div className="text-left">
                  <p className="font-semibold text-ink-primary">
                    {
                      item.nome
                    }
                  </p>

                  <p className="text-xs text-ink-muted">
                    Hospital
                  </p>
                </div>
              </div>
            )
          }
        />

        <SelectionModal<LocalSaude>
          isOpen={
            isLocalModalOpen
          }
          onClose={
            () =>
              setIsLocalModalOpen(
                false
              )
          }
          title="Selecionar Local / Posto"
          items={
            locais
          }
          getItemId={
            (
              item
            ) =>
              item.id!
          }
          getItemLabel={
            (
              item
            ) =>
              item.nome
          }
          scopeKey={catalogScopeKey??"unavailable"}
          enableQuickCreate
          onQuickCreate={
            async (
              name
            ) => {
              const id =
                await addLocal({
                  nome:
                    name,

                  tipo:
                    "outro",
                });

              return {
                id,
                nome:
                  name,

                tipo:
                  "outro",
              } as LocalSaude;
            }
          }
          onSelect={
            (
              item
            ) => {
              setLocalId(
                item.id!
              );

              setLocalNome(
                item.nome
              );

              setIsLocalModalOpen(
                false
              );
            }
          }
          renderItem={
            (
              item
            ) => (
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-400">
                  <MapPin
                    size={
                      18
                    }
                  />
                </div>

                <div className="text-left">
                  <p className="font-semibold text-ink-primary">
                    {
                      item.nome
                    }
                  </p>

                  <p className="text-xs text-ink-muted">
                    {item.tipo ||
                      "Local"}
                  </p>
                </div>
              </div>
            )
          }
        />

        <SeletorTratamentoModal
          isOpen={
            isTratamentoModalOpen
          }
          onClose={
            () =>
              setIsTratamentoModalOpen(
                false
              )
          }
          selectedIds={
            tratamentosSelecionados
          }
          onChange={
            setTratamentosSelecionados
          }
          personId={
            activePersonId ||
            ""
          }
        />
        <SimilarDocumentReviewSheet candidates={similarity.candidates} onDecision={similarity.decide}/>
      </main>
    </PageTransition>
  );
}
