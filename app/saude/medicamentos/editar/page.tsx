// app/saude/medicamentos/editar/page.tsx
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
import { safeReturnTarget, withReturnTarget } from "@/lib/navigation/return-context";
import {renovacoesRepository} from "@/lib/repositories/renovacoes";
import {isRecordedManufacturerAcquisition} from "@/lib/medications/manufacturer-continuity";
import {acquisitionResultHref,acquisitionAppearanceDraft,acquisitionAppearancePatch,acquisitionAppearanceReadback,type AcquisitionAppearanceDraft} from "@/lib/medications/acquisition-continuation";
import {medicamentosRepository} from "@/lib/repositories/medicamentos";
import {declaredMedicationManufacturerV26} from "@/lib/clinical/episode-m1";
import { toggleMedicationIdentityColor } from "@/lib/medications/identity-color-selection";
import { MedicationStableTimeInputM4P2 } from "@/components/saude/MedicationStableTimeInputM4P2";
import { MedicationAppearanceColors, MedicationAppearancePanel } from "@/components/saude/MedicationAppearancePanel";
import { MedicationFormatPicker } from "@/components/saude/MedicationFormatPicker";
import { PillStudioV8 } from "@/components/saude/visual-studio/PillStudioV8";
import { MedicationManufacturerOverviewM128 } from "@/components/saude/MedicationManufacturerOverviewM128";
import { MedicationIdentityColorPicker } from "@/components/saude/MedicationIdentityColorPicker";
import { MedicationCustomColorEditorM138 } from "@/components/saude/MedicationCustomColorEditorM138";
import { ManufacturerFieldM129 } from "@/components/saude/ManufacturerFieldM129";
import { MedicationAdditionalFormatsSheet } from "@/components/saude/MedicationAdditionalFormatsSheet";
import { MedicationCatalogFormatNotice } from "@/components/saude/MedicationCatalogFormatNotice";
import { MedicationCatalogQuickOption } from "@/components/saude/MedicationCatalogQuickOption";
import { resolveMedicationRegulatoryVisual } from "@/lib/medication-regulatory-visual";
import { MedicationCatalogIdentitySummary } from "@/components/saude/MedicationCatalogIdentitySummary";
import { MedicationCatalogDocumentaryReview } from "@/components/saude/MedicationCatalogDocumentaryReview";
import { catalogUniquelyInferredFormats } from "@/lib/medications/catalog-unique-formats";
import { useMedicationCatalogDismiss } from "@/hooks/useMedicationCatalogDismiss";

import { doseLogsRepository } from "@/lib/repositories/doseLogs";
import { TEMPORARY_COURSE_PREFIX, parseTemporaryCourseNote } from "@/lib/health-supply/temporary-course";
import { TemporaryCourseFields, emptyTemporaryCourseDraft, readTemporaryCourseDraft, type TemporaryCourseDraft } from "@/components/saude/TemporaryCourseFields";
import { previewTemporaryCourseRevisionD4P5, type TemporaryCourseRevisionLog } from "@/lib/clinical/temporary-course-revision-p5";
import { TemporaryCourseRevisionPreviewP5 } from "@/components/saude/TemporaryCourseRevisionPreviewP5";

import {
  buildMedicationRegulatoryContext,
} from "@/lib/medication-catalog/regulatory-context";


import { validateMedication } from "@/lib/medication-intelligence/validate";
import { getMedicationCatalogAuthority } from "@/lib/medication-catalog/authority";
import { selectedMedicationCatalogSnapshot } from "@/lib/medication-catalog/selected-reference";
import { sameMacro02JsonbWire } from "@/lib/dose-premium/cutover-storage-codec";
import { catalogReferenceUsableSTB } from "@/lib/health/medication-reference-fit-stb";
import { medicationReference360 } from "@/lib/medications/medication-experience-360";
import { invalidateEditedCatalogReference } from "@/hooks/useMedicationRegulatoryProfiles";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  } from "react";

import {
  useRouter,
  useSearchParams,
  } from "next/navigation";

import {
  AnimatePresence,
  motion,
  } from "framer-motion";

import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  ArrowRightLeft,
  Ban,
  Building2,
  CalendarClock,
  Check,
  ChevronRight,
  Circle,
  Clock,
  DollarSign,
  Droplet,
  Eraser,
  FileSearch,
  FileText,
  HeartPulse,
  Info,
  Loader2,
  MapPin,
  Package,
  Plus,
  Save,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  StickyNote,
  Store,
  Stethoscope,
  Syringe,
  Trash2,
  TrendingUp,
  Upload,
  X,

} from "lucide-react";

import {MedicationHabitualUnitEditor} from "@/components/hoje/AdministrationStockSetup";
import {useMacro02ModeR5} from "@/hooks/useMacro02ModeR5";
import { useMedicationFormDossier } from "@/hooks/useMedicationFormDossier";


import {
  useAuth,
} from "@/hooks/useAuth";

import {
  useActivePersonId,
} from "@/hooks/useActivePersonId";

import {
  useHapticFeedback,
} from "@/lib/haptics";

import {
  useToast,
} from "@/components/ToastProvider";

import {
  useSubmitAction,
} from "@/hooks/useSubmitAction";

import {
  deleteFile,
  uploadFile,
} from "@/lib/supabase/storage";

import {
  getLocalTodayISO,
  suggestRenewalDate,
  VALIDADE_RECEITA_DIAS,
} from "@/lib/health-utils";

import {
  cancelDoseNotifications,
  requestNotificationPermission,
  scheduleDoseNotifications,
} from "@/lib/dose-notifications";

import {
  sugerirHorarios,
} from "@/lib/health-insights";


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
  hospitaisRepository,
} from "@/lib/repositories/hospitais";

import {
  locaisRepository,
} from "@/lib/repositories/locais";

import {
  documentsRepository,
} from "@/lib/repositories/documents";

import type {
  Attachment,
  Farmacia,
  Hospital,
  LocalSaude,
  ModoLembreteReceita,
  Medico,
  Medicamento,
  TipoReceita,
  UpdateMedicamentoInput,
} from "@/lib/types";

import {
  Button,
} from "@/components/ui/Button";

import {
  Input,
} from "@/components/ui/Input";

import {
  TextArea,
} from "@/components/ui/TextArea";

import { AvatarMedicamento } from "@/components/ui/AvatarMedicamento";
import { MedicationIdentityPreview } from "@/components/saude/MedicationIdentityPreview";

import {
  PageTransition,
} from "@/components/PageTransition";

import {
  DetailSkeleton,
} from "@/components/loading/DetailSkeleton";

import {
  ConfirmationModal,
} from "@/components/ConfirmationModal";

import {
  SelectionModal,
} from "@/components/SelectionModal";

import {
  CalculadoraGotas,
} from "@/components/saude/CalculadoraGotas";

import {
  SeletorTratamentoModal,
} from "@/components/saude/SeletorTratamentoModal";

import {
  SeletorReceita,
} from "@/components/saude/SeletorReceita";

import {
  QuickDoseModal,
} from "@/components/saude/QuickDoseModal";
import { arraysEqual, brParaIso, getPositiveNumberOrNull, handleCurrencyMask, handleTimeMask, isoParaBr, isValidTime, isVaultStorageUrl, mascaraData, normalizeHorarios, parseCurrency } from "@/lib/medications/form-utils";
import { extractCatalogPresentationDosage, formatMatchesCatalog, getCatalogFormatLabel, getEstoqueUnidadePorFormato, inferVaultFormatFromOfficialPresentation, normalizeCatalogText } from "@/lib/medications/catalog-presentation";
import {
  CirclePillIcon,
  MEDICATION_FORMATS as FORMATOS,
  type CatalogPresentationSuggestion,
} from "@/lib/medications/form-presentation";

// ============================================================
// ANIMAÇÃO
// ============================================================

const fadeUp = {
  initial: {
    opacity: 0,
    y: 15,
  },

  animate: {
    opacity: 1,
    y: 0,
  },

  exit: {
    opacity: 0,
    y: -15,
  },
};

// ============================================================
// TIPOS
// ============================================================

type EditIntent =
  | "menu"
  | "compra"
  | "posologia"
  | "rede"
  | "suspensao"
  | "basico"
  | "evolucao";

// ============================================================
// HELPERS
// ============================================================

// ============================================================
// CONTENT
// ============================================================

function EditarMedicamentoContent() {
  const {
    trigger,
  } =
    useHapticFeedback();

  const {
    showToast,
  } =
    useToast();

  const router =
    useRouter();

  const searchParams =
    useSearchParams();

  const id =
    searchParams.get(
      "id"
    ) ||
    "";

  const intentParam =
    searchParams.get(
      "intent"
    ) as EditIntent | null;

  const [
    editIntent,
    setEditIntent,
  ] =
    useState<EditIntent>(
      searchParams.has("acquisition_id") ? "posologia" : (intentParam || "menu")
    );

  const {
    user,
  } =
    useAuth();

  const {
    activePersonId,
  } =
    useActivePersonId();
  const similarity=useSimilarDocumentReview(user?.id,activePersonId);

  const acquisitionId=searchParams.get("acquisition_id");
  const appearanceOnly=searchParams.has("acquisition_id");
  const acquisitionScope=JSON.stringify([user?.id,activePersonId,id,acquisitionId]);
  const [receiptVerification,setReceiptVerification]=useState<{scope:string;valid:boolean}|null>(null);
  const appearanceBaseRef=useRef<{scope:string;value:AcquisitionAppearanceDraft}|null>(null);
  const validAppearanceReceipt=(row:Awaited<ReturnType<typeof renovacoesRepository.getById>>)=>!!(acquisitionId&&row?.id===acquisitionId&&row.medicamento_id===id&&row.user_id===user?.id&&row.person_id===activePersonId&&isRecordedManufacturerAcquisition(row,getLocalTodayISO()));
  useEffect(()=>{let cancelled=false;if(!appearanceOnly||!user?.id||!activePersonId)return;setReceiptVerification(null);if(!acquisitionId){setReceiptVerification({scope:acquisitionScope,valid:false});return;}void renovacoesRepository.getById(acquisitionId,activePersonId).then(row=>{if(!cancelled)setReceiptVerification({scope:acquisitionScope,valid:validAppearanceReceipt(row)});}).catch(()=>{if(!cancelled)setReceiptVerification({scope:acquisitionScope,valid:false});});return()=>{cancelled=true;};},[appearanceOnly,acquisitionScope,acquisitionId,user?.id,activePersonId,id]);
  const receiptReturn=receiptVerification?.scope===acquisitionScope&&receiptVerification.valid&&acquisitionId?(()=>{const safe=safeReturnTarget(searchParams.get("return_to"),"");const url=new URL(safe||"/","https://vault.local");if(url.pathname==="/saude/renovacao/detalhes"&&url.searchParams.get("id")===acquisitionId)return safe;return acquisitionResultHref({acquisitionId,origin:"/saude/renovacao"});})():null;
  const {
    run: runSave,
    isSubmitting:
      isSaving,
  } =
    useSubmitAction();

  const {
    run: runDelete,
    isSubmitting:
      isDeleting,
  } =
    useSubmitAction();

  const {
    getMedicamento,
    updateMedicamento,
    deleteMedicamento,
    medicos,
    farmacias,
    hospitais:
      hospitaisLocais,
    addHospital,
    locais,
    addLocal,
    cids,
    medicamentosAtivos,
    currentMedication,
  } = useMedicationFormDossier(id);
  const medicationUnitMode=useMacro02ModeR5();

  const fileInputRef =
    useRef<HTMLInputElement>(
      null
    );

  const isSubmitLocked =
    useRef(
      false
    );

  const dosageAcknowledgementRef =
    useRef<string | null>(null);

  // ==========================================================
  // ESTADO GERAL
  // ==========================================================

  const [
    reloadVersion,
    setReloadVersion,
  ] =
    useState(
      0
    );

  const [
    isLoading,
    setIsLoading,
  ] =
    useState(
      true
    );

  const [
    notFound,
    setNotFound,
  ] =
    useState(
      false
    );

  const [
    hasChanges,
    setHasChanges,
  ] =
    useState(
      false
    );

  const [
    showConfirmExitModal,
    setShowConfirmExitModal,
  ] =
    useState(
      false
    );

  const [
    showDosageConfirmation,
    setShowDosageConfirmation,
  ] = useState(false);

  const [
    quickDoseOpen,
    setQuickDoseOpen,
  ] =
    useState(
      false
    );

  // ==========================================================
  // IDENTIDADE / OWNERSHIP
  // ==========================================================

  const [
    personId,
    setPersonId,
  ] =
    useState(
      ""
    );

  const [
    documentId,
    setDocumentId,
  ] =
    useState(
      ""
    );

  // ==========================================================
  // BÁSICO
  // ==========================================================

  const [
    nome,
    setNome,
  ] =
    useState(
      ""
    );

  const [
    nomeOriginal,
    setNomeOriginal,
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


  const [
    isFormatoModalOpen,
    setIsFormatoModalOpen,
  ] =
    useState(
      false
    );

  const [
    catalogResults,
    setCatalogResults,
  ] =
    useState<
      MedicationCatalogQuickSearchResult[]
    >(
      []
    );

  const catalogSelectionEpoch=useRef(0);
  const catalogEditScope = user?.id && activePersonId && id ? JSON.stringify([user.id, activePersonId, id]) : null;
  const catalogEditScopeRef = useRef(catalogEditScope);
  catalogEditScopeRef.current = catalogEditScope;
  const loadedCatalogScope = useRef<string | null>(null);
  const [
    selectedCatalogReferenceId,
    setSelectedCatalogReferenceId,
  ] =
    useState<string | null>(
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

  const [laboratorioEtiqueta, setLaboratorioEtiqueta] = useState("");

  const [
    cores,
    setCores,
  ] =
    useState<string[]>(
      []
    );

  const isGotas =
    formato ===
    "gota";

  // ==========================================================
  // POSOLOGIA
  // ==========================================================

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
  const [frascosEdicao, setFrascosEdicao] = useState("");
  const [hasExistingTemporaryCourse, setHasExistingTemporaryCourse] = useState(false);
  // D4 P5: cópia somente para prévia; o repositório permanece a autoridade de escrita.
  const [temporaryCourseExistingLogs, setTemporaryCourseExistingLogs] = useState<TemporaryCourseRevisionLog[]>([]);
  const temporaryCourseRevisionPreview = useMemo(() => {
    if (tipoUso !== "temporario" || !user?.id || !activePersonId || !id) return null;
    try {
      const course = readTemporaryCourseDraft({ ...temporaryCourse, enabled: true });
      return course ? previewTemporaryCourseRevisionD4P5({ userId: user.id, personId: activePersonId, medicationId: id, course, logs: temporaryCourseExistingLogs }) : null;
    } catch { return null; }
  }, [tipoUso, user?.id, activePersonId, id, temporaryCourse, temporaryCourseExistingLogs]);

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
      []
    );

  const [
    horariosOriginais,
    setHorariosOriginais,
  ] =
    useState<string[]>(
      []
    );

  // ==========================================================
  // REDE
  // ==========================================================

  const [
    medicoNome,
    setMedicoNome,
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
    farmaciaNome,
    setFarmaciaNome,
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
    preco,
    setPreco,
  ] =
    useState(
      ""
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

  // ==========================================================
  // RECEITA
  // ==========================================================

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
    modoLembreteReceita,
    setModoLembreteReceita,
  ] =
    useState<ModoLembreteReceita>(
      "automatico"
    );

  const [
    dataLembreteReceitaTexto,
    setDataLembreteReceitaTexto,
  ] =
    useState(
      ""
    );

  const [
    renovacaoEditadaManualmente,
    setRenovacaoEditadaManualmente,
  ] =
    useState(
      false
    );

  const [
    observacoes,
    setObservacoes,
  ] =
    useState(
      ""
    );

  // ==========================================================
  // CID / TRATAMENTOS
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

  const [
    tratamentosSelecionados,
    setTratamentosSelecionados,
  ] =
    useState<string[]>(
      []
    );

  const [
    isTratamentoModalOpen,
    setIsTratamentoModalOpen,
  ] =
    useState(
      false
    );

  // ==========================================================
  // EVOLUÇÃO
  // ==========================================================

  const [
    dosagemOriginal,
    setDosagemOriginal,
  ] =
    useState(
      ""
    );

  const [
    novaDosagem,
    setNovaDosagem,
  ] =
    useState(
      ""
    );

  const [
    medicoEvolucaoNome,
    setMedicoEvolucaoNome,
  ] =
    useState(
      ""
    );

  const [
    medicoEvolucaoId,
    setMedicoEvolucaoId,
  ] =
    useState(
      ""
    );

  const [
    historicoDosagens,
    setHistoricoDosagens,
  ] =
    useState<
      Array<{
        dosagem_antiga: string;
        data_mudanca: string;
        medico_responsavel: string;
      }>
    >(
      []
    );

  // ==========================================================
  // SUSPENSÃO
  // ==========================================================

  const [
    statusAtivo,
    setStatusAtivo,
  ] =
    useState(
      true
    );

  const [
    statusOriginalAtivo,
    setStatusOriginalAtivo,
  ] =
    useState(
      true
    );

  const [
    dataDescontinuacaoOriginal,
    setDataDescontinuacaoOriginal,
  ] =
    useState(
      ""
    );

  const [
    motivoDescontinuacao,
    setMotivoDescontinuacao,
  ] =
    useState(
      ""
    );

  const [
    medicoDescontinuacaoId,
    setMedicoDescontinuacaoId,
  ] =
    useState(
      ""
    );

  const [
    medicoDescontinuacaoNome,
    setMedicoDescontinuacaoNome,
  ] =
    useState(
      ""
    );

  const [
    substituidoPorId,
    setSubstituidoPorId,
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
      ""
    );

  const [
    estoqueUnidade,
    setEstoqueUnidade,
  ] =
    useState(
      "comprimido(s)"
    );

  const [
    estoqueUnidadePorDose,
    setEstoqueUnidadePorDose,
  ] =
    useState(
      ""
    );

  const [
    isGotasCalcAtivo,
    setIsGotasCalcAtivo,
  ] =
    useState(
      false
    );

  const [
    mlTotal,
    setMlTotal,
  ] =
    useState(
      ""
    );

  const [
    gotasPorMl,
    setGotasPorMl,
  ] =
    useState(
      ""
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
    originalAttachmentUrl,
    setOriginalAttachmentUrl,
  ] =
    useState(
      ""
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
    isDoctorDescontinuacaoModalOpen,
    setIsDoctorDescontinuacaoModalOpen,
  ] =
    useState(
      false
    );

  const [
    isDoctorEvolucaoModalOpen,
    setIsDoctorEvolucaoModalOpen,
  ] =
    useState(
      false
    );

  const [
    isSubstitutoModalOpen,
    setIsSubstitutoModalOpen,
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
    showDeleteModal,
    setShowDeleteModal,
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
  // DERIVADOS
  // ==========================================================

  const selectedMedico =
    medicos.find(
      (
        item
      ) =>
        item.id ===
        medicoId
    ) ||
    medicos.find(
      (
        item
      ) =>
        item.nome ===
        medicoNome
    );

  const selectedMedicoDescontinuacao =
    medicos.find(
      (
        item
      ) =>
        item.id ===
        medicoDescontinuacaoId
    ) ||
    medicos.find(
      (
        item
      ) =>
        item.nome ===
        medicoDescontinuacaoNome
    );

  const selectedMedicoEvolucao =
    medicos.find(
      (
        item
      ) =>
        item.id ===
        medicoEvolucaoId
    ) ||
    medicos.find(
      (
        item
      ) =>
        item.nome ===
        medicoEvolucaoNome
    );

  const selectedFarmacia =
    farmacias.find(
      (
        item
      ) =>
        item.id ===
        farmaciaId
    ) ||
    farmacias.find(
      (
        item
      ) =>
        item.nome ===
        farmaciaNome
    );

  const selectedSubstituto =
    medicamentosAtivos.find(
      (
        item
      ) =>
        item.id ===
        substituidoPorId
    );

  const markChanged =
    () => {
      setHasChanges(
        true
      );
    };

  // ==========================================================
  // LOAD
  // ==========================================================

  useEffect(
    () => {
      ++catalogSelectionEpoch.current;
      loadedCatalogScope.current = null;
      setSelectedCatalogReferenceId(null);
      setHydratedCatalogResult(null);
      setIsCatalogHydrating(false);
      setCatalogResults([]);
      setIsCatalogOpen(false);
      let cancelled =
        false;

      const load =
        async () => {
          setIsLoading(
            true
          );

          setNotFound(
            false
          );

          if (!id || !catalogEditScope) {
            setNotFound(
              true
            );

            setIsLoading(
              false
            );

            return;
          }

          try {
            const item =
              await getMedicamento(
                id
              );

            if (
              cancelled
            ) {
              return;
            }

            if (
              !item ||
              item.user_id !== user?.id ||
              !item.person_id ||
              (
                activePersonId &&
                item.person_id !==
                  activePersonId
              )
            ) {
              setNotFound(
                true
              );

              setIsLoading(
                false
              );

              return;
            }

            const safePersonId =
              item.person_id;
            // Show the actual persisted reference, never a stale autocomplete from a prior edit.
            ++catalogSelectionEpoch.current;setSelectedCatalogReferenceId(null);setIsCatalogHydrating(false);
            loadedCatalogScope.current=catalogEditScope;
            const persistedReference=medicationReference360(item);
            setHydratedCatalogResult(persistedReference&&catalogReferenceUsableSTB(item,persistedReference)?{reference:persistedReference,matchedText:item.nome,score:0}:null);

            setPersonId(
              safePersonId
            );

            setNome(
              item.nome ||
                ""
            );

            setNomeOriginal(
              item.nome ||
                ""
            );

            setDosagem(
              item.dosagem ||
                ""
            );

            setDosagemOriginal(
              item.dosagem ||
                ""
            );

            setNovaDosagem(
              item.dosagem ||
                ""
            );

            setHistoricoDosagens(
              item.historico_dosagens ||
                []
            );

            setMedicoEvolucaoId(
              ""
            );

            setMedicoEvolucaoNome(
              ""
            );

            setFormato(
              item.formato ||
                "comprimido"
            );

            setCores(
              item.cores &&
                item.cores.length >
                  0
                ? item.cores
                : [
                    "#FFFFFF",
                  ]
            );

            setLaboratorioEtiqueta(declaredMedicationManufacturerV26(item) || "");
            appearanceBaseRef.current={scope:catalogEditScope,value:acquisitionAppearanceDraft(item)};

            setTipoUso(
              item.tipo_uso ||
                "continuo"
            );
            if (activePersonId) {
              const medicationLogs = (await doseLogsRepository.getAll(activePersonId)).filter(log =>
                log.medicamento_id === id && log.user_id === user?.id && log.person_id === activePersonId);
              const courseLogs = medicationLogs.filter(log => log.motivo?.startsWith(TEMPORARY_COURSE_PREFIX));
              if (cancelled) return;
              setTemporaryCourseExistingLogs(medicationLogs);
              const todayISO = getLocalTodayISO();
              const futureLogs = courseLogs.filter(log => !log.tomado_em && !log.ignorado_em &&
                `${log.data}T${log.horario}` > `${todayISO}T${new Date().toTimeString().slice(0,5)}`);
              const note = futureLogs.at(-1)?.motivo || courseLogs.at(-1)?.motivo || "";
              const currentCourseLogs = courseLogs.filter(log => log.motivo === note);
              const parsedCourse = parseTemporaryCourseNote(note);
              if (parsedCourse && (item.tipo_uso === "esporadico" || item.tipo_uso === "sos")) setTipoUso("temporario");
              setHasExistingTemporaryCourse(futureLogs.length > 0);
              const usesInterval = Boolean(parsedCourse?.intervalHours && parsedCourse.firstDoseAt);
              setTemporaryCourse(parsedCourse ? {
                enabled: futureLogs.length > 0,
                mode: usesInterval ? "interval" : "times",
                start: parsedCourse.start,
                days: String(parsedCourse.days),
                times: usesInterval ? [] : [...new Set(currentCourseLogs.map(log => log.horario))].sort(),
                firstTime: usesInterval ? parsedCourse.firstDoseAt!.slice(11, 16) : "",
                firstFixedTime: usesInterval ? "" : (parsedCourse.firstPlannedAt?.slice(11, 16) || [...new Set(currentCourseLogs.map(log => log.horario))].sort()[0] || ""),
                confirmedReview: false,
                intervalHours: usesInterval ? String(parsedCourse.intervalHours) : "",
                quantityPerDose: String(currentCourseLogs.find(log => log.quantidade)?.quantidade ?? item.estoque_unidade_por_dose ?? ""),
              } : emptyTemporaryCourseDraft);
            }

            setMedicoNome(
              item.medico ||
                ""
            );

            setMedicoId(
              item.medico_id ||
                ""
            );

            setHospitalId(
              item.hospital_id ||
                ""
            );

            setLocalId(
              item.local_id ||
                ""
            );

            setFarmaciaNome(
              item.farmacia ||
                ""
            );

            setFarmaciaId(
              item.farmacia_id ||
                ""
            );

            setTipoAquisicao(
              item.tipo_aquisicao ===
                "sus"
                ? "sus"
                : "comprado"
            );

            setDataRetornoSusTexto(
              isoParaBr(
                item.data_retorno_sus ||
                  ""
              )
            );

            setCidIds(
              item.cid_ids ||
                (
                  item.cid_id
                    ? [
                        item.cid_id,
                      ]
                    : []
                )
            );

            if (
              item.preco !==
                undefined &&
              item.preco !==
                null
            ) {
              const cents =
                Math.round(
                  item.preco *
                    100
                ).toString();

              setPreco(
                handleCurrencyMask(
                  cents
                )
              );
            } else {
              setPreco(
                ""
              );
            }

            setTipoReceita(
              (
                item.tipo_receita as TipoReceita
              ) ||
                "comum"
            );

            setDataReceitaTexto(
              isoParaBr(
                item.data_receita ||
                  ""
              )
            );

            setProximaRenovacaoTexto(
              isoParaBr(
                item.proxima_renovacao ||
                  ""
              )
            );

            setModoLembreteReceita(
              item.lembrete_receita_modo ||
                "automatico"
            );

            setDataLembreteReceitaTexto(
              isoParaBr(
                item.lembrete_receita_data ||
                  ""
              )
            );

            setRenovacaoEditadaManualmente(
              false
            );

            setObservacoes(
              item.observacoes ||
                ""
            );

            const isActive =
              item.status !==
              "descontinuado";

            setStatusAtivo(
              isActive
            );

            setStatusOriginalAtivo(
              isActive
            );

            setDataDescontinuacaoOriginal(
              item.data_descontinuacao ||
                ""
            );

            setMotivoDescontinuacao(
              item.motivo_descontinuacao ||
                ""
            );

            setMedicoDescontinuacaoId(
              item.medico_descontinuacao_id ||
                ""
            );

            setMedicoDescontinuacaoNome(
              item.medico_descontinuacao_nome ||
                ""
            );

            setSubstituidoPorId(
              item.substituido_por_id ||
                ""
            );

            setTratamentosSelecionados(
              item.tratamento_ids ||
                []
            );

            const loadedHorarios =
              Array.isArray(
                item.estoque_horarios
              )
                ? normalizeHorarios(
                    item.estoque_horarios
                  )
                : [];

            setHorarios(
              loadedHorarios
            );

            setHorariosOriginais(
              loadedHorarios
            );

            setVezesAoDia(
              String(
                loadedHorarios.length >
                  0
                  ? loadedHorarios.length
                  : 1
              )
            );

            setPrimeiroHorario(
              loadedHorarios[
                0
              ] ||
                "08:00"
            );

            if (
              typeof item.estoque_quantidade ===
                "number" &&
              Number.isFinite(
                item.estoque_quantidade
              )
            ) {
              setEstoqueAtivo(
                true
              );

              setEstoqueQuantidade(
                String(
                  item.estoque_quantidade
                )
              );

              setEstoqueDataReferenciaTexto(
                isoParaBr(
                  item.estoque_data_referencia ||
                    getLocalTodayISO()
                )
              );
            } else {
              setEstoqueAtivo(
                false
              );

              setEstoqueQuantidade(
                ""
              );

              setEstoqueDataReferenciaTexto(
                isoParaBr(
                  getLocalTodayISO()
                )
              );
            }

            setEstoqueUnidade(
              item.estoque_unidade_medida ?? ""
            );

            setEstoqueUnidadePorDose(
              typeof item.estoque_unidade_por_dose ===
                  "number" &&
                Number.isFinite(
                  item.estoque_unidade_por_dose
                ) &&
                item.estoque_unidade_por_dose >
                  0
                ? String(
                    item.estoque_unidade_por_dose
                  )
                : ""
            );

            if (
              item.estoque_ml_total !==
                undefined &&
              item.estoque_ml_total !==
                null
            ) {
              setIsGotasCalcAtivo(
                true
              );

              setMlTotal(
                String(
                  item.estoque_ml_total
                )
              );
            } else {
              setIsGotasCalcAtivo(
                false
              );

              setMlTotal(
                ""
              );
            }

            setGotasPorMl(
              item.estoque_gotas_por_ml !==
                  undefined &&
                item.estoque_gotas_por_ml !==
                  null
                ? String(
                    item.estoque_gotas_por_ml
                  )
                : ""
            );

            setDocumentId(
              item.document_id ||
                ""
            );

            setAttachment(
              null
            );

            setLocalFile(
              null
            );

            setOriginalAttachmentUrl(
              ""
            );

            if (
              item.document_id
            ) {
              const doc =
                await documentsRepository.getById(
                  item.document_id,
                  safePersonId
                );

              if (
                !cancelled &&
                doc
                  ?.attachments &&
                doc.attachments.length >
                  0
              ) {
                const firstAttachment =
                  doc.attachments[
                    0
                  ];

                setAttachment(
                  firstAttachment
                );

                setOriginalAttachmentUrl(
                  firstAttachment.url ||
                    ""
                );
              }
            }

            if (
              item.hospital_id
            ) {
              const hospital =
                await hospitaisRepository.getById(
                  item.hospital_id
                );

              if (
                !cancelled &&
                hospital
              ) {
                setHospitalNome(
                  hospital.nome
                );
              }
            } else {
              setHospitalNome(
                ""
              );
            }

            if (
              item.local_id
            ) {
              const local =
                await locaisRepository.getById(
                  item.local_id
                );

              if (
                !cancelled &&
                local
              ) {
                setLocalNome(
                  local.nome
                );
              }
            } else {
              setLocalNome(
                ""
              );
            }

            setErrors(
              {}
            );

            setShakeFields(
              []
            );

            setHasChanges(
              false
            );

            setIsLoading(
              false
            );
          } catch {
            if (
              !cancelled
            ) {
              setNotFound(
                true
              );

              setIsLoading(
                false
              );
            }
          }
        };

      void load();

      return () => {
        cancelled =
          true;
      };
    },
    [
      id,
      getMedicamento,
      activePersonId,
      catalogEditScope,
      reloadVersion,
    ]
  );

  // ==========================================================
  // BLOB CLEANUP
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
  // MEDICATION INTELLIGENCE
  // ==========================================================

  useEffect(
    () => {
      const query =
        nome.trim();

      if (
        query.length < 4
      ) {
        setCatalogResults([]);
        setSelectedCatalogReferenceId(null);
        setHydratedCatalogResult(null);
        setIsCatalogOpen(false);
        setIsCatalogSearching(false);
        setCatalogSearchError(false);

        return;
      }

      let cancelled =
        false;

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
                    limit: 5,
                  }
                );

              if (!cancelled) {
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
              }
            } catch (error) {
              console.warn(
                "[Medication Intelligence] catálogo indisponível:",
                error
              );

              if (!cancelled) {
                setCatalogResults(
                  []
                );

                setCatalogSearchError(
                  true
                );

                setIsCatalogOpen(
                  true
                );
              }
            } finally {
              if (!cancelled) {
                setIsCatalogSearching(
                  false
                );
              }
            }
          },
          220
        );

      return () => {
        cancelled = true;

        window.clearTimeout(
          timer
        );
      };
    },
    [
      nome,
    ]
  );

  // ==========================================================
  // HANDLERS
  // ==========================================================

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

  const toggleFormato =
    (
      novoFormato:
        string
    ) => {
      trigger(
        "vibrate"
      );

      setFormato(
        novoFormato
      );

      // A presentation edit must not relabel the previously counted stock.
      // The visible stock-unit field remains the explicit confirmation path.

      if (
        novoFormato ===
        "gota" &&
        !isGotasCalcAtivo
      ) {
        setIsGotasCalcAtivo(
          true
        );
      }

      markChanged();
    };

  const toggleCor = (hex: string) => {
    trigger("vibrate");
    setCores(previous => toggleMedicationIdentityColor(previous, hex, formato));
    markChanged();
  };

  const handleGerarHorarios =
    () => {
      if (
        tipoUso !==
        "continuo"
      ) {
        return;
      }

      const qtd =
        Number(
          vezesAoDia
        );

      if (
        !Number.isInteger(
          qtd
        ) ||
        qtd <=
          0
      ) {
        setErrors(
          (
            previous
          ) => ({
            ...previous,

            vezesAoDia:
              "Informe uma frequência válida",
          })
        );

        triggerShake(
          [
            "vezesAoDia",
          ]
        );

        return;
      }

      if (
        !isValidTime(
          primeiroHorario
        )
      ) {
        setErrors(
          (
            previous
          ) => ({
            ...previous,

            primeiroHorario:
              "Horário inválido",
          })
        );

        triggerShake(
          [
            "primeiroHorario",
          ]
        );

        return;
      }

      const novosHorarios =
        sugerirHorarios(
          primeiroHorario,
          qtd
        );

      setHorarios(
        novosHorarios.length >
          0
          ? normalizeHorarios(
              novosHorarios
            )
          : [
              primeiroHorario,
            ]
      );

      setErrors(
        (
          previous
        ) => {
          const next = {
            ...previous,
          };

          delete next.vezesAoDia;
          delete next.primeiroHorario;

          return next;
        }
      );

      markChanged();

      trigger(
        "success"
      );
    };

  const handleDataReceitaBlur =
    () => {
      const isoData =
        brParaIso(
          dataReceitaTexto
        );

      if (
        !isoData
      ) {
        return;
      }

      const dias =
        VALIDADE_RECEITA_DIAS[
          tipoReceita
        ];

      if (
        dias &&
        !renovacaoEditadaManualmente
      ) {
        setProximaRenovacaoTexto(
          isoParaBr(
            suggestRenewalDate(
              isoData,
              tipoReceita
            )
          )
        );

        markChanged();
      }
    };

  const handleTipoReceitaChange =
    (
      tipo:
        TipoReceita
    ) => {
      trigger(
        "vibrate"
      );

      setTipoReceita(
        tipo
      );

      markChanged();

      const isoData =
        brParaIso(
          dataReceitaTexto
        );

      if (
        isoData &&
        VALIDADE_RECEITA_DIAS[
          tipo
        ] &&
        !renovacaoEditadaManualmente
      ) {
        setProximaRenovacaoTexto(
          isoParaBr(
            suggestRenewalDate(
              isoData,
              tipo
            )
          )
        );
      }
    };

  const handleDateChange =
    (
      setter:
        (
          value:
            string
        ) => void,

      isRenovacao =
        false
    ) =>
    (
      event:
        React.ChangeEvent<HTMLInputElement>
    ) => {
      setter(
        mascaraData(
          event.target.value
        )
      );

      if (
        isRenovacao
      ) {
        setRenovacaoEditadaManualmente(
          true
        );
      }

      markChanged();
    };

  const toggleEstoque =
    () => {
      trigger(
        "vibrate"
      );

      if (
        estoqueAtivo
      ) {
        setShowDesativarEstoqueModal(
          true
        );

        return;
      }

      setEstoqueAtivo(
        true
      );

      if (
        !estoqueDataReferenciaTexto
      ) {
        setEstoqueDataReferenciaTexto(
          isoParaBr(
            getLocalTodayISO()
          )
        );
      }

      markChanged();
    };

  const updateHorario =
    (
      index:
        number,
      value:
        string
    ) => {
      setHorarios(
        (
          previous
        ) =>
          previous.map(
            (
              horario,
              currentIndex
            ) =>
              currentIndex ===
              index
                ? value
                : horario
          )
      );

      markChanged();
    };

  const addHorario =
    () => {
      trigger(
        "vibrate"
      );

      setHorarios(
        (
          previous
        ) => [
          ...previous,
          "",
        ]
      );

      markChanged();
    };

  const removeHorario =
    (
      index:
        number
    ) => {
      trigger(
        "vibrate"
      );

      setHorarios(
        (
          previous
        ) =>
          previous.filter(
            (
              _,
              currentIndex
            ) =>
              currentIndex !==
              index
          )
      );

      markChanged();
    };

  const handleFileSelect =
    (
      event:
        React.ChangeEvent<HTMLInputElement>
    ) => {
      const file =
        event.target.files?.[
          0
        ];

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

      const previewUrl =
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
          previewUrl,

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

      markChanged();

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

      markChanged();

      trigger(
        "vibrate"
      );
    };

  // ==========================================================
  // VALIDATION
  // ==========================================================

  const validate =
    (): boolean => {
      const newErrors:
        Record<
          string,
          string
        > = {};

      const shakeList:
        string[] = [];

      if (
        (
          editIntent ===
            "basico" ||
          editIntent ===
            "menu"
        ) &&
        !nome.trim()
      ) {
        newErrors.nome =
          "Obrigatório";

        shakeList.push(
          "nome"
        );
      }

      if (
        editIntent ===
          "evolucao" &&
        !novaDosagem.trim()
      ) {
        newErrors.novaDosagem =
          "Obrigatória";

        shakeList.push(
          "novaDosagem"
        );
      }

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

      if (
        modoLembreteReceita ===
          "data_personalizada" &&
        !brParaIso(
          dataLembreteReceitaTexto
        )
      ) {
        newErrors.dataLembreteReceitaTexto =
          "Informe uma data válida";

        shakeList.push(
          "dataLembreteReceitaTexto"
        );
      }

      if (
        tipoAquisicao ===
          "sus" &&
        dataRetornoSusTexto &&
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

      if (
        !statusAtivo &&
        !motivoDescontinuacao.trim()
      ) {
        newErrors.motivoDescontinuacao =
          "Informe o motivo";

        shakeList.push(
          "motivoDescontinuacao"
        );
      }

      if (
        estoqueAtivo &&
        editIntent ===
          "compra"
      ) {
        const quantidade =
          Number(
            estoqueQuantidade
          );

        if (
          estoqueQuantidade ===
            "" ||
          !Number.isFinite(
            quantidade
          ) ||
          quantidade <
            0
        ) {
          newErrors.estoqueQuantidade =
            "Informe uma quantidade válida";

          shakeList.push(
            "estoqueQuantidade"
          );
        }

        if (
          estoqueUnidadePorDose.trim()
        ) {
          const unidadeDose =
            Number(
              estoqueUnidadePorDose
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
          !estoqueDataReferenciaTexto ||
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

        if (
          isGotas &&
          isGotasCalcAtivo
        ) {
          const ml =
            Number(
              mlTotal
            );

          const gotas =
            Number(
              gotasPorMl
            );

          if (
            !Number.isFinite(
              ml
            ) ||
            ml <=
              0
          ) {
            newErrors.mlTotal =
              "Informe o volume do frasco";

            shakeList.push(
              "mlTotal"
            );
          }

          if (
            !Number.isFinite(
              gotas
            ) ||
            gotas <=
              0
          ) {
            newErrors.gotasPorMl =
              "Informe quantas gotas equivalem a 1 ml";

            shakeList.push(
              "gotasPorMl"
            );
          }
        }
      }

      if (
        editIntent ===
          "posologia" &&
        tipoUso ===
          "continuo"
      ) {
        const qtd =
          Number(
            vezesAoDia
          );

        if (
          !Number.isInteger(
            qtd
          ) ||
          qtd <=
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

        const horariosInvalidos =
          horarios.some(
            (
              horario
            ) =>
              !isValidTime(
                horario
              )
          );

        if (
          horarios.length ===
            0 ||
          horariosInvalidos
        ) {
          newErrors.horarios =
            "Revise os horários configurados.";

          shakeList.push(
            "horarios"
          );
        }

        const horariosNormalizados =
          normalizeHorarios(
            horarios
          );

        if (
          horariosNormalizados.length !==
          horarios.length
        ) {
          newErrors.horarios =
            "Não repita o mesmo horário na rotina.";

          if (
            !shakeList.includes(
              "horarios"
            )
          ) {
            shakeList.push(
              "horarios"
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

        window.scrollTo({
          top:
            0,

          behavior:
            "smooth",
        });
      }

      return (
        Object.keys(
          newErrors
        ).length ===
        0
      );
    };

  // ==========================================================
  // SAVE
  // ==========================================================

  const handleSubmit =
    async () => {
      if(isCatalogHydrating || !catalogEditScope || loadedCatalogScope.current !== catalogEditScope || catalogEditScopeRef.current !== catalogEditScope)return;
      if(appearanceOnly){
        if(!receiptReturn||!acquisitionId||!activePersonId||!user?.id||isSubmitLocked.current||isSaving)return;
        const base=appearanceBaseRef.current;
        if(!base||base.scope!==catalogEditScope)return;
        const draft={format:formato,colors:cores,label:laboratorioEtiqueta};
        isSubmitLocked.current=true;
        await runSave(async()=>{
          const receipt=await renovacoesRepository.getById(acquisitionId,activePersonId);
          if(!validAppearanceReceipt(receipt)||catalogEditScopeRef.current!==catalogEditScope)throw Error("Aquisição indisponível para a conta e pessoa ativas.");
          const latest=await getMedicamento(id);
          if(!latest||latest.user_id!==user.id||latest.person_id!==activePersonId||catalogEditScopeRef.current!==catalogEditScope)throw Error("Medicamento não pertence à conta e pessoa ativas.");
          const patch=acquisitionAppearancePatch(base.value,draft,latest);
          if(Object.keys(patch).length){
            await medicamentosRepository.update(id,activePersonId,patch,{expectedRevision:latest.updated_at??null});
            const saved=await getMedicamento(id);
            if(!saved||saved.user_id!==user.id||saved.person_id!==activePersonId||!acquisitionAppearanceReadback(saved,patch))throw Error("A aparência não foi confirmada. Confira o cadastro antes de repetir.");
          }
          if(catalogEditScopeRef.current!==catalogEditScope)throw Error("Pessoa ou conta alterada. Reabra o cadastro.");
          setHasChanges(false);
        },{successMessage:"Aparência conferida neste aparelho.",errorMessage:"Não foi possível salvar a aparência",successUrl:receiptReturn,shouldPresentOutcome:()=>catalogEditScopeRef.current===catalogEditScope}).finally(()=>{isSubmitLocked.current=false;});
        return;
      }
      if (
        !validate()
      ) {
        return;
      }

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

      trigger(
        "vibrate"
      );

      if (
        isSubmitLocked.current ||
        isSaving
      ) {
        return;
      }

      isSubmitLocked.current =
        true;

      let reviewCancelled=false;
      runSave(
        async () => {
          if (
            !activePersonId ||
            !personId ||
            activePersonId !==
              personId
          ) {
            throw new Error(
              "Medicamento não pertence à pessoa ativa."
            );
          }

          const safePersonId =
            activePersonId;
          const course = tipoUso === "temporario" ? readTemporaryCourseDraft({ ...temporaryCourse, enabled: true }) : null;
          if (tipoUso === "temporario" && !course) throw new Error("Informe o período e os horários do tratamento temporário.");
          // D4 P5: nenhuma remoção de agendamento em aberto sem revisão explícita.
          if (course && !temporaryCourseRevisionPreview) throw new Error("A conferência do planejamento não está pronta. Revise os horários antes de salvar.");
          if (course && temporaryCourseRevisionPreview?.conflicts.length) throw new Error("Há conflitos nos horários do período. Revise o histórico antes de salvar.");
          if (course && temporaryCourseRevisionPreview && temporaryCourseRevisionPreview.cancelled > 0 && !temporaryCourse.confirmedReview)
            throw new Error("Confirme quais agendamentos em aberto sairão do planejamento antes de salvar.");

          const horariosFiltrados =
            tipoUso ===
            "continuo"
              ? normalizeHorarios(
                  horarios
                )
              : [];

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

          const dataLembreteReceitaISO =
            modoLembreteReceita ===
              "data_personalizada"
              ? brParaIso(
                  dataLembreteReceitaTexto
                ) ||
                undefined
              : undefined;

          const dataRetornoSusISO =
            tipoAquisicao ===
              "sus"
              ? brParaIso(
                  dataRetornoSusTexto
                ) ||
                undefined
              : undefined;

          const quantidadeEstoqueFinal =
            estoqueAtivo
              ? (estoqueQuantidade.trim() !== "" && Number.isFinite(Number(estoqueQuantidade)) ? Number(estoqueQuantidade) : null)
              : null;

          const estoqueDataReferenciaISO =
            estoqueAtivo
              ? brParaIso(
                  estoqueDataReferenciaTexto
                ) ||
                getLocalTodayISO()
              : undefined;

          const unidadePorDoseFinal =
            estoqueAtivo
              ? getPositiveNumberOrNull(
                  estoqueUnidadePorDose
                )
              : null;

          let dosagemFinal =
            dosagem;

          let historicoFinal =
            [
              ...historicoDosagens,
            ];

          if (
            editIntent ===
              "evolucao" &&
            novaDosagem.trim() !==
              dosagemOriginal
          ) {
            historicoFinal.push({
              dosagem_antiga:
                dosagemOriginal,

              data_mudanca:
                getLocalTodayISO(),

              medico_responsavel:
                selectedMedicoEvolucao
                  ?.nome ||
                medicoEvolucaoNome ||
                "Não informado",
            });

            dosagemFinal =
              novaDosagem.trim();
          }

          const precoNumerico =
            tipoAquisicao ===
              "comprado"
              ? parseCurrency(
                  preco
                )
              : undefined;

          let effectiveDocumentId =
            documentId ||
            undefined;

          let createdDocumentId:
            string | undefined;

          let uploadedNewUrl:
            string | undefined;

          let previousDocument:
            Awaited<
              ReturnType<
                typeof documentsRepository.getById
              >
            >;

          let reviewed:Awaited<ReturnType<typeof similarity.review>>|null=null;
          if(!effectiveDocumentId&&(dataReceitaISO||proximaRenovacaoISO||attachment)){
            try{reviewed=await similarity.review({category_id:"saude",type:"receita",title:`Receita — ${nome.trim()}`,metadata:{prescription_date:dataReceitaISO||null}});}
            catch(error){if(error instanceof DocumentReviewCancelled)reviewCancelled=true;throw error;}
            reviewed.assertCurrent();
          }
          if(catalogEditScopeRef.current!==catalogEditScope||loadedCatalogScope.current!==catalogEditScope)throw Error("Pessoa ou conta alterada. Reabra o cadastro.");
          try {
            if (
              effectiveDocumentId
            ) {
              previousDocument =
                await documentsRepository.getById(
                  effectiveDocumentId,
                  safePersonId
                );
            }

            let finalAttachment =
              attachment;

            if (
              localFile &&
              attachment
            ) {
              if (
                !user
              ) {
                throw new Error(
                  "É necessário estar autenticado para enviar um novo anexo."
                );
              }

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
                  "Não foi possível enviar o novo anexo da receita."
                );
              }

              uploadedNewUrl =
                url;

              finalAttachment = {
                ...attachment,

                url,
              };
            }

            if (
              finalAttachment
                ?.url
                ?.startsWith(
                  "blob:"
                )
            ) {
              throw new Error(
                "O arquivo selecionado não está mais disponível. Selecione-o novamente."
              );
            }

            const previousAdditionalAttachments =
              previousDocument
                ?.attachments
                ?.slice(
                  1
                ) ||
              [];

            const finalAttachments =
              finalAttachment
                ? [
                    finalAttachment,
                    ...previousAdditionalAttachments,
                  ]
                : previousAdditionalAttachments;

            const shouldHaveDocument =
              Boolean(
                effectiveDocumentId ||
                  dataReceitaISO ||
                  proximaRenovacaoISO ||
                  finalAttachment
              );

            if (
              effectiveDocumentId
            ) {
              const doc =
                previousDocument;

              if (!doc) {
                throw new Error(
                  "Documento da receita não encontrado para a pessoa ativa."
                );
              }

              await documentsRepository.update(
                effectiveDocumentId,
                safePersonId,
                {
                  title:
                    `Receita — ${nome.trim()}`,

                  description:
                    observacoes.trim() ||
                    undefined,

                  metadata: {
                    ...doc.metadata,

                    medication:
                      nome.trim(),

                    dosage:
                      dosagemFinal,

                    prescription_date:
                      dataReceitaISO ||
                      null,

                    renewal_date:
                      proximaRenovacaoISO ||
                      null,

                    tratamento_ids:
                      tratamentosSelecionados,

                    tipo_receita:
                      tipoReceita,

                    formato,

                    status:
                      statusAtivo
                        ? "ativo"
                        : "descontinuado",
                  },

                  attachments:
                    finalAttachments,
                }
              );
            } else if (
              shouldHaveDocument
            ) {
              if(!reviewed)throw Error("Confira a revisão do documento.");
              reviewed.assertCurrent();
              if(catalogEditScopeRef.current!==catalogEditScope||loadedCatalogScope.current!==catalogEditScope)throw Error("Pessoa ou conta alterada. Reabra o cadastro.");
              createdDocumentId =
                await documentsRepository.create({
                  person_id:
                    safePersonId,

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
                      dosagemFinal,

                    prescription_date:
                      dataReceitaISO ||
                      null,

                    renewal_date:
                      proximaRenovacaoISO ||
                      null,

                    tratamento_ids:
                      tratamentosSelecionados,

                    tipo_receita:
                      tipoReceita,

                    formato,

                    status:
                      statusAtivo
                        ? "ativo"
                        : "descontinuado",
                  },

                  attachments:
                    finalAttachment
                      ? [
                          finalAttachment,
                        ]
                      : [],

                  is_favorite:
                    false,
                },{similarityApproval:reviewed.approval});

              effectiveDocumentId =
                createdDocumentId;
            }

            let dataDescontinuacao:
              string | null =
              null;

            if (
              !statusAtivo
            ) {
              dataDescontinuacao =
                statusOriginalAtivo
                  ? getLocalTodayISO()
                  : dataDescontinuacaoOriginal ||
                    getLocalTodayISO();
            }

            if(catalogEditScopeRef.current!==catalogEditScope || loadedCatalogScope.current!==catalogEditScope)throw Error("Pessoa ou conta alterada. Reabra o cadastro.");
            const currentCatalogMedication=await getMedicamento(id);
            if(!currentCatalogMedication||currentCatalogMedication.user_id!==user?.id||currentCatalogMedication.person_id!==safePersonId)throw Error('Medicamento não pertence à conta e pessoa ativas.');
            const updatedCatalogMedication={...currentCatalogMedication,nome:nome.trim(),dosagem:dosagemFinal,formato,tipo_receita:tipoReceita};
            const selectedSnapshot=selectedCatalogReferenceId&&hydratedCatalogResult?selectedMedicationCatalogSnapshot(updatedCatalogMedication,hydratedCatalogResult,selectedCatalogReferenceId):undefined;
            // New hydrated catalog snapshots have optional undefined object keys.
            // Match the strict JSONB wire before staging; never rewrite historical snapshots.
            const chosenSnapshot=selectedSnapshot?JSON.parse(JSON.stringify(selectedSnapshot)) as typeof selectedSnapshot:undefined;
            if(selectedSnapshot&&!sameMacro02JsonbWire(selectedSnapshot,chosenSnapshot))throw Error('A referência contém dados incompatíveis com a gravação clínica. Confira antes de salvar.');
            if(selectedCatalogReferenceId&&!chosenSnapshot)throw Error('Aguarde a referência selecionada antes de salvar.');
            const updatePayload:
              UpdateMedicamentoInput = {
              ...(chosenSnapshot?{catalog_snapshot:chosenSnapshot}:{}),
              document_id:
                effectiveDocumentId ||
                null,

              nome:
                nome.trim(),

              dosagem:
                dosagemFinal,

              cid_ids:
                cidIds,

              formato,

              cores,
              // Explicit label edits use the canonical context through the repository.
              // The protected device-local legacy field remains untouched.
              ...(laboratorioEtiqueta.trim() !== (declaredMedicationManufacturerV26(currentCatalogMedication) ?? "").trim()
                ? {laboratorio_etiqueta: laboratorioEtiqueta.trim() || null}
                : {}),

              tipo_uso:
                tipoUso,

              tipo_aquisicao:
                tipoAquisicao,

              data_retorno_sus:
                dataRetornoSusISO ||
                null,

              historico_dosagens:
                historicoFinal,

              medico:
                selectedMedico
                  ?.nome ||
                medicoNome.trim() ||
                "",

              medico_id:
                medicoId ||
                null,

              hospital_id:
                hospitalId ||
                null,

              local_id:
                localId ||
                null,

              farmacia:
                selectedFarmacia
                  ?.nome ||
                farmaciaNome.trim() ||
                "",

              farmacia_id:
                farmaciaId ||
                null,

              preco:
                precoNumerico !==
                undefined
                  ? precoNumerico
                  : null,

              data_receita:
                dataReceitaISO ||
                null,

              proxima_renovacao:
                proximaRenovacaoISO ||
                null,

              observacoes:
                observacoes.trim() ||
                null,

              tipo_receita:
                tipoReceita,

              lembrete_receita_modo:
                tipoReceita ===
                  "amarela"
                  ? "automatico"
                  : modoLembreteReceita,

              lembrete_receita_data:
                tipoReceita !==
                  "amarela" &&
                modoLembreteReceita ===
                  "data_personalizada"
                  ? dataLembreteReceitaISO ||
                    null
                  : null,

              tratamento_ids:
                tratamentosSelecionados,

              status:
                statusAtivo
                  ? "ativo"
                  : "descontinuado",

              motivo_descontinuacao:
                !statusAtivo
                  ? motivoDescontinuacao.trim() ||
                    null
                  : null,

              medico_descontinuacao_id:
                !statusAtivo
                  ? medicoDescontinuacaoId ||
                    null
                  : null,

              medico_descontinuacao_nome:
                !statusAtivo
                  ? selectedMedicoDescontinuacao
                      ?.nome ||
                    medicoDescontinuacaoNome.trim() ||
                    ""
                  : null,

              substituido_por_id:
                !statusAtivo
                  ? substituidoPorId ||
                    null
                  : null,

              data_descontinuacao:
                dataDescontinuacao,

              estoque_quantidade:
                estoqueAtivo
                  ? quantidadeEstoqueFinal
                  : null,

              estoque_data_referencia:
                estoqueAtivo
                  ? estoqueDataReferenciaISO
                  : null,

              estoque_horarios:
                tipoUso ===
                  "continuo" &&
                horariosFiltrados.length >
                  0
                  ? horariosFiltrados
                  : [],

              estoque_unidade_por_dose:
                estoqueAtivo
                  ? unidadePorDoseFinal
                  : null,

              estoque_unidade_medida:
                estoqueAtivo
                  ? estoqueUnidade.trim() || null
                  : null,

              estoque_ml_total:
                estoqueAtivo &&
                isGotasCalcAtivo &&
                formato ===
                  "gota" &&
                Number(
                  mlTotal
                ) >
                  0
                  ? Number(
                      mlTotal
                    )
                  : null,

              estoque_gotas_por_ml:
                estoqueAtivo &&
                isGotasCalcAtivo &&
                formato ===
                  "gota" &&
                Number(
                  gotasPorMl
                ) >
                  0
                  ? Number(
                      gotasPorMl
                    )
                  : null,
            };

            await updateMedicamento(
              id,
              updatePayload
            );
            if(chosenSnapshot){const persisted=await getMedicamento(id);if(!persisted||persisted.user_id!==user?.id||persisted.person_id!==safePersonId||JSON.stringify(persisted.catalog_snapshot)!==JSON.stringify(chosenSnapshot))throw Error('A referência não foi confirmada no cadastro local. Confira antes de repetir.');invalidateEditedCatalogReference(persisted);}
            if (course || hasExistingTemporaryCourse) {
              await doseLogsRepository.replaceTemporaryCourse({ personId: safePersonId, medicamentoId: id, course });
              setHasExistingTemporaryCourse(Boolean(course));
            }

            const finalUrl =
              finalAttachment
                ?.url ||
              "";

            if (
              originalAttachmentUrl &&
              originalAttachmentUrl !==
                finalUrl &&
              isVaultStorageUrl(
                originalAttachmentUrl
              )
            ) {
              try {
                await deleteFile(
                  originalAttachmentUrl
                );
              } catch (
                storageError
              ) {
                console.error(
                  "[EditarMedicamento] Medicamento salvo, mas não foi possível remover o anexo antigo:",
                  storageError
                );
              }
            }

            // ==================================================
            // NOTIFICAÇÕES
            // ==================================================

            const horariosMudaram =
              !arraysEqual(
                horariosOriginais,
                horariosFiltrados
              );

            const statusMudou =
              statusOriginalAtivo !==
              statusAtivo;

            const identidadeNotificacaoMudou =
              nome.trim() !==
                nomeOriginal.trim() ||
              dosagemFinal !==
                dosagemOriginal;

            if (
              horariosMudaram ||
              statusMudou ||
              identidadeNotificacaoMudou ||
              editIntent ===
                "posologia"
            ) {
              try {
                if (
                  horariosOriginais.length >
                  0
                ) {
                  await cancelDoseNotifications({
                    id,

                    person_id:
                      safePersonId,

                    nome:
                      nomeOriginal.trim(),

                    dosagem:
                      dosagemOriginal,

                    estoque_horarios:
                      horariosOriginais,
                  });
                }

                if (
                  tipoUso ===
                    "continuo" &&
                  horariosFiltrados.length >
                    0 &&
                  statusAtivo
                ) {
                  const granted =
                    await requestNotificationPermission();

                  if (
                    granted
                  ) {
                    await scheduleDoseNotifications({
                      id,

                      person_id:
                        safePersonId,

                      nome:
                        nome.trim(),

                      dosagem:
                        dosagemFinal,

                      estoque_horarios:
                        horariosFiltrados,
                    });
                  }
                }
              } catch (
                notificationError
              ) {
                console.error(
                  "[EditarMedicamento] Alterações salvas, mas houve falha ao atualizar notificações:",
                  notificationError
                );
              }
            }

            if (
              attachment
                ?.url
                ?.startsWith(
                  "blob:"
                )
            ) {
              URL.revokeObjectURL(
                attachment.url
              );
            }

            setDocumentId(
              effectiveDocumentId ||
                ""
            );

            setAttachment(
              finalAttachment
            );

            setLocalFile(
              null
            );

            setOriginalAttachmentUrl(
              finalUrl
            );

            setNomeOriginal(
              nome.trim()
            );

            setDosagem(
              dosagemFinal
            );

            setDosagemOriginal(
              dosagemFinal
            );

            setNovaDosagem(
              dosagemFinal
            );

            setHistoricoDosagens(
              historicoFinal
            );

            setHorarios(
              horariosFiltrados
            );

            setHorariosOriginais(
              horariosFiltrados
            );

            setStatusOriginalAtivo(
              statusAtivo
            );

            setDataDescontinuacaoOriginal(
              dataDescontinuacao ||
                ""
            );

            setHasChanges(
              false
            );

            if (
              editIntent !==
              "menu"
            ) {
              setEditIntent(
                "menu"
              );

              window.scrollTo({
                top:
                  0,

                behavior:
                  "smooth",
              });
            }
          } catch (
            error
          ) {
            if (
              createdDocumentId
            ) {
              try {
                await documentsRepository.delete(
                  createdDocumentId,
                  safePersonId
                );

                uploadedNewUrl =
                  undefined;
              } catch (
                rollbackError
              ) {
                console.error(
                  "[EditarMedicamento] Falha ao desfazer documento recém-criado:",
                  rollbackError
                );
              }
            } else if (
              effectiveDocumentId &&
              previousDocument
            ) {
              try {
                await documentsRepository.update(
                  effectiveDocumentId,
                  safePersonId,
                  {
                    title:
                      previousDocument.title,

                    description:
                      previousDocument.description,

                    metadata:
                      previousDocument.metadata,

                    attachments:
                      previousDocument.attachments ||
                      [],
                  }
                );
              } catch (
                rollbackError
              ) {
                console.error(
                  "[EditarMedicamento] Falha ao restaurar documento anterior:",
                  rollbackError
                );
              }
            }

            if (
              uploadedNewUrl &&
              isVaultStorageUrl(
                uploadedNewUrl
              )
            ) {
              try {
                await deleteFile(
                  uploadedNewUrl
                );
              } catch (
                cleanupError
              ) {
                console.error(
                  "[EditarMedicamento] Falha ao limpar novo upload órfão:",
                  cleanupError
                );
              }
            }

            throw error;
          }
        },
        {
          shouldPresentOutcome:()=>!reviewCancelled&&catalogEditScopeRef.current===catalogEditScope,
          successMessage:
            "Alterações salvas com sucesso",

          errorMessage:
            "Erro ao salvar alterações",

          successUrl:receiptReturn??undefined,
          goBackOnSuccess:
            editIntent ===
            "menu",
        }
      ).finally(
        () => {
          isSubmitLocked.current =
            false;
        }
      );
    };

  // ==========================================================
  // DELETE
  // ==========================================================

  const handleDelete =
    async () => {
      runDelete(
        async () => {
          if (
            !activePersonId ||
            !personId ||
            activePersonId !==
              personId
          ) {
            throw new Error(
              "Medicamento não pertence à pessoa ativa."
            );
          }

          if (
            horariosOriginais.length >
            0
          ) {
            try {
              await cancelDoseNotifications({
                id,

                person_id:
                  activePersonId,

                nome:
                  nome.trim(),

                dosagem,

                estoque_horarios:
                  horariosOriginais,
              });
            } catch (
              notificationError
            ) {
              console.error(
                "[EditarMedicamento] Falha ao cancelar notificações antes da exclusão:",
                notificationError
              );
            }
          }

          await deleteMedicamento(
            id
          );

          router.replace(
            "/saude/medicamentos"
          );
        },
        {
          successMessage:
            "Medicamento removido da rotina; histórico preservado",

          errorMessage:
            "Erro ao remover medicamento da rotina",
        }
      );
    };

  // ==========================================================
  // BACK / DISCARD
  // ==========================================================

  const handleBack =
    () => {
      if (
        hasChanges &&
        editIntent !==
          "menu"
      ) {
        setShowConfirmExitModal(
          true
        );

        return;
      }

      if(receiptReturn){router.replace(receiptReturn);return;}
      if (
        editIntent !==
        "menu"
      ) {
        setEditIntent(
          "menu"
        );

        return;
      }

      const detailTarget = `/saude/medicamentos/detalhes?id=${encodeURIComponent(id)}`;
      const origin = safeReturnTarget(searchParams.get("return_to"), "");
      const originPath = decodeURIComponent(origin.split(/[?#]/, 1)[0]).replace(/\/+$/, "");
      // Return to this same medication; carry the safe original task one hop further.
      router.replace(origin && originPath !== "/saude/medicamentos/detalhes" && originPath !== "/saude/medicamentos/editar"
        ? withReturnTarget(detailTarget, origin) : detailTarget);
    };

  const discardChanges =
    () => {
      if (
        attachment
          ?.url
          ?.startsWith(
            "blob:"
          )
      ) {
        URL.revokeObjectURL(
          attachment.url
        );
      }

      setHasChanges(
        false
      );

      setShowConfirmExitModal(
        false
      );

      if(receiptReturn){router.replace(receiptReturn);return;}
      setEditIntent(
        "menu"
      );

      setReloadVersion(
        (
          previous
        ) =>
          previous +
          1
      );
    };

  // M3: mesmo comportamento de dismiss preservado do editor.
  useMedicationCatalogDismiss(isCatalogOpen, catalogPopoverRef, setIsCatalogOpen);

  // ==========================================================
  // LOADING / NOT FOUND
  // ==========================================================

  // Appearance continuation renders its canonical panel first; no recurring scroll on edits.
  const catalogReference =
    catalogEditScope && loadedCatalogScope.current===catalogEditScope && (!selectedCatalogReferenceId || hydratedCatalogResult?.reference.id===selectedCatalogReferenceId)
      ? hydratedCatalogResult?.reference ?? null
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
   * Reutiliza a referência já hidratada.
   * Nenhuma consulta adicional ao provider é disparada.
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

  const catalogPresentationIssue =
    catalogValidation?.issues.find(
      (issue) => issue.code === "presentation_not_found" && issue.confidence === "high"
    ) ?? null;

  const catalogNameIsDifferent =
    Boolean(
      catalogReference &&
      normalizeCatalogText(
        catalogReference.canonicalName
      ) !==
        normalizeCatalogText(
          nome
        )
    );

  const catalogPresentations =
    catalogReference
      ?.presentations ??
    [];

  const { catalogForms, catalogPresentationSuggestions } = projectMedicationCatalogChoices(catalogReference, normalizeCatalogText);

  const formatCanBeChecked =
    Boolean(
      catalogReference
    ) &&
    catalogForms.length > 0;

  const catalogFormatMatches =
    !formatCanBeChecked ||
    formatMatchesCatalog(
      formato,
      catalogForms
    );

  if(appearanceOnly&&receiptVerification?.scope!==acquisitionScope)return <DetailSkeleton/>;
  if(appearanceOnly&&!receiptReturn)return <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-void px-5 text-center"><AlertTriangle size={28} className="text-amber-300"/><h1 className="text-lg font-semibold">Aquisição não disponível</h1><p className="text-sm text-ink-muted">Confira a aquisição e a pessoa selecionada antes de personalizar.</p><button type="button" onClick={()=>router.replace("/saude/medicamentos")} className="min-h-11 rounded-xl bg-ice px-5 text-sm font-semibold text-void">Voltar aos medicamentos</button></main>;
  if (
    isLoading || (!!catalogEditScope && loadedCatalogScope.current!==catalogEditScope && !notFound)
  ) {
    return (
      <DetailSkeleton />
    );
  }

  if (
    notFound || !catalogEditScope || loadedCatalogScope.current!==catalogEditScope
  ) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-void px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-coral/10 text-coral">
          <AlertTriangle
            size={
              26
            }
          />
        </div>

        <p className="mt-4 font-semibold text-ink-primary">
          Medicamento não encontrado
        </p>

        <button
          onClick={
            () =>
              router.replace(
                "/saude/medicamentos"
              )
          }
          className="mt-4 rounded-full bg-ice px-5 py-2.5 text-sm font-semibold text-void"
          type="button"
        >
          Voltar
        </button>
      </main>
    );
  }

  const SelectedFormatIcon =
    FORMATOS.find(
      (
        item
      ) =>
        item.id ===
        formato
    )?.icon ||
    Circle;

  const hasTwoColors =
    cores.length ===
      2 &&
    (
      formato ===
        "comprimido" ||
      formato ===
        "partido" ||
      formato ===
        "capsula" ||
      formato === "oblongo" ||
      formato === "oblongo_sulcado"
    );

  const gradientId =
    `split-edit-${id}`;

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

        <svg
          width="0"
          height="0"
          className="absolute"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id={
                gradientId
              }
              x1="0%"
              y1="0%"
              x2="100%"
              y2="0%"
            >
              <stop
                offset="50%"
                stopColor={
                  cores[
                    0
                  ] ||
                  "#9CA3AF"
                }
              />

              <stop
                offset="50%"
                stopColor={
                  cores.length ===
                  2
                    ? cores[
                        1
                      ]
                    : cores[
                        0
                      ] ||
                      "#9CA3AF"
                }
              />
            </linearGradient>
          </defs>
        </svg>

        <header className="sticky top-0 z-20 border-b border-surface-border/30 bg-void/82 px-5 pb-4 pt-6 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <button
              onClick={
                handleBack
              }
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-surface-border bg-surface-raised active:scale-95"
              type="button"
              aria-label="Voltar"
            >
              <ArrowLeft
                size={
                  18
                }
                className="text-ink-primary"
              />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <SelectedFormatIcon
                  size={
                    16
                  }
                  fill={
                    hasTwoColors
                      ? `url(#${gradientId})`
                      : cores[
                          0
                        ] ||
                        "#9CA3AF"
                  }
                  stroke="none"
                />

                <p className="font-mono text-xs uppercase tracking-widest text-ice">
                  Ajustes
                </p>
              </div>

              <div className="flex items-center justify-between">
                <h1 className="mt-0.5 break-words text-xl font-bold uppercase leading-snug text-ink-primary">
                  {editIntent ===
                  "menu"
                    ? nome ||
                      "Medicamento"
                    : `Editando ${nome}`}
                </h1>

                {hasChanges &&
                editIntent !==
                  "menu" ? (
                  <button
                    onClick={
                      () =>
                        setShowConfirmExitModal(
                          true
                        )
                    }
                    className="ml-3 flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-coral/20 px-3 text-xs font-semibold text-coral transition-colors hover:border-coral/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-coral"
                    type="button"
                  >
                    Descartar
                  </button>
                ) : editIntent ===
                  "menu" ? (
                  <button
                    onClick={
                      () =>
                        setShowDeleteModal(
                          true
                        )
                    }
                    aria-label="Remover medicamento da rotina"
                    className="ml-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-coral/10 text-coral active:scale-95"
                    type="button"
                  >
                    <Trash2
                      size={
                        16
                      }
                    />
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </header>

        <section className="space-y-6 px-5 pt-6">
          <AnimatePresence mode="wait">
            {editIntent ===
              "menu" && (
              <motion.div
                key="menu"
                variants={
                  fadeUp
                }
                initial="initial"
                animate="animate"
                exit="exit"
                className="grid grid-cols-1 gap-4"
              >
                <p className="mb-2 text-sm font-medium text-ink-muted">
                  O que você deseja atualizar?
                </p>


                <button
                  onClick={
                    () => {
                      trigger(
                        "vibrate"
                      );

                      setEditIntent(
                        "compra"
                      );
                    }
                  }
                  className="flex items-center justify-between rounded-[24px] border border-surface-border/50 bg-surface p-5 text-left shadow-sm transition-all active:scale-95"
                  type="button"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-400">
                      <Package
                        size={
                          24
                        }
                      />
                    </div>

                    <div>
                      <h3 className="font-semibold text-ink-primary">
                        Estoque, Compra & SUS
                      </h3>

                      <p className="mt-0.5 text-xs text-ink-muted">
                        Saldo atual, fabricantes, valores e dispensação pública
                      </p>
                    </div>
                  </div>

                  <ChevronRight
                    size={
                      20
                    }
                    className="text-ink-muted"
                  />
                </button>

                <button
                  onClick={
                    () => {
                      trigger(
                        "vibrate"
                      );

                      setEditIntent(
                        "evolucao"
                      );
                    }
                  }
                  className="flex items-center justify-between rounded-[24px] border border-ice/30 bg-ice/5 p-5 text-left shadow-sm transition-all active:scale-95"
                  type="button"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ice/20 text-ice">
                      <TrendingUp
                        size={
                          24
                        }
                      />
                    </div>

                    <div>
                      <h3 className="font-semibold text-ice">
                        Evolução de Dose
                      </h3>

                      <p className="mt-0.5 text-xs text-ink-muted">
                        Registrar mudança de dosagem
                      </p>
                    </div>
                  </div>

                  <ChevronRight
                    size={
                      20
                    }
                    className="text-ink-muted"
                  />
                </button>

                <button
                  onClick={
                    () => {
                      trigger(
                        "vibrate"
                      );

                      setEditIntent(
                        "posologia"
                      );
                    }
                  }
                  className="flex items-center justify-between rounded-[24px] border border-surface-border/50 bg-surface p-5 text-left shadow-sm transition-all active:scale-95"
                  type="button"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-400/10 text-blue-400">
                      <Clock
                        size={
                          24
                        }
                      />
                    </div>

                    <div>
                      <h3 className="font-semibold text-ink-primary">
                        Posologia & Formato
                      </h3>

                      <p className="mt-0.5 text-xs text-ink-muted">
                        Horários, uso e aparência
                      </p>
                    </div>
                  </div>

                  <ChevronRight
                    size={
                      20
                    }
                    className="text-ink-muted"
                  />
                </button>

                <button
                  onClick={
                    () => {
                      trigger(
                        "vibrate"
                      );

                      setEditIntent(
                        "rede"
                      );
                    }
                  }
                  className="flex items-center justify-between rounded-[24px] border border-surface-border/50 bg-surface p-5 text-left shadow-sm transition-all active:scale-95"
                  type="button"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-400/10 text-violet-400">
                      <Stethoscope
                        size={
                          24
                        }
                      />
                    </div>

                    <div>
                      <h3 className="font-semibold text-ink-primary">
                        Rede & Receita
                      </h3>

                      <p className="mt-0.5 text-xs text-ink-muted">
                        Médico, local e anexos
                      </p>
                    </div>
                  </div>

                  <ChevronRight
                    size={
                      20
                    }
                    className="text-ink-muted"
                  />
                </button>

                <button
                  onClick={
                    () => {
                      trigger(
                        "vibrate"
                      );

                      setEditIntent(
                        "suspensao"
                      );
                    }
                  }
                  className="flex items-center justify-between rounded-[24px] border border-surface-border/50 bg-surface p-5 text-left shadow-sm transition-all active:scale-95"
                  type="button"
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                        statusAtivo
                          ? "bg-amber-400/10 text-amber-400"
                          : "bg-coral/10 text-coral"
                      }`}
                    >
                      <Ban
                        size={
                          24
                        }
                      />
                    </div>

                    <div>
                      <h3 className="font-semibold text-ink-primary">
                        {statusAtivo
                          ? "Suspender Medicamento"
                          : "Retomar Medicamento"}
                      </h3>

                      <p className="mt-0.5 text-xs text-ink-muted">
                        Status, motivo e substituição
                      </p>
                    </div>
                  </div>

                  <ChevronRight
                    size={
                      20
                    }
                    className="text-ink-muted"
                  />
                </button>

                <button
                  onClick={
                    () => {
                      trigger(
                        "vibrate"
                      );

                      setEditIntent(
                        "basico"
                      );
                    }
                  }
                  className="flex items-center justify-between rounded-[24px] border border-surface-border/50 bg-surface p-5 text-left shadow-sm transition-all active:scale-95"
                  type="button"
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-400/10 text-zinc-400">
                      <Settings2
                        size={
                          24
                        }
                      />
                    </div>

                    <div>
                      <h3 className="font-semibold text-ink-primary">
                        Informações Básicas
                      </h3>

                      <p className="mt-0.5 text-xs text-ink-muted">
                        Nome, CIDs e tratamentos
                      </p>
                    </div>
                  </div>

                  <ChevronRight
                    size={
                      20
                    }
                    className="text-ink-muted"
                  />
                </button>
              </motion.div>
            )}

            {editIntent ===
              "evolucao" && (
              <motion.div
                key="evolucao"
                variants={
                  fadeUp
                }
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                <div className="rounded-[28px] border border-ice/30 bg-ice/5 p-5 shadow-sm">
                  <div className="flex items-start gap-3">
                    <Info
                      size={
                        20
                      }
                      className="mt-0.5 shrink-0 text-ice"
                    />

                    <p className="text-sm text-ink-primary">
                      Registre uma mudança de dosagem para manter o histórico do medicamento. O Vault preservará a dosagem anterior e a data da alteração.
                    </p>
                  </div>
                </div>

                <div className="space-y-5 rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div>
                    <label className="text-xs font-medium text-ink-muted">
                      Dosagem Atual
                    </label>

                    <p className="text-lg font-bold text-ink-primary">
                      {
                        dosagemOriginal
                      }
                    </p>
                  </div>

                  <div
                    className={`transition-all ${
                      shakeFields.includes(
                        "novaDosagem"
                      )
                        ? "animate-shake"
                        : ""
                    }`}
                  >
                    <Input
                      label="Nova Dosagem"
                      placeholder="Ex: 10mg"
                      value={
                        novaDosagem
                      }
                      onChange={
                        (
                          event
                        ) => {
                          setNovaDosagem(
                            event.target.value
                          );

                          markChanged();
                        }
                      }
                      error={
                        errors.novaDosagem
                      }
                    />

                    {catalogReference &&
                      novaDosagem.trim() &&
                      catalogPresentations.length ===
                        0 && (
                        <p className="mt-2 text-xs leading-relaxed text-ink-faint">
                          O catálogo não possui apresentações atuais suficientes para validar esta nova dosagem com segurança.
                        </p>
                      )}
                  </div>

                  <div className="border-t border-surface-border/40 pt-4">
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-xs font-medium text-ink-muted">
                        Profissional relacionado à alteração
                      </label>

                      {medicoEvolucaoId && (
                        <button
                          type="button"
                          onClick={
                            () => {
                              setMedicoEvolucaoId(
                                ""
                              );

                              setMedicoEvolucaoNome(
                                ""
                              );

                              markChanged();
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
                          setIsDoctorEvolucaoModalOpen(
                            true
                          )
                      }
                      className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left"
                    >
                      <span className="truncate font-medium text-ink-primary">
                        {selectedMedicoEvolucao
                          ?.nome ||
                          medicoEvolucaoNome ||
                          "Selecionar médico..."}
                      </span>

                      <span className="text-xs font-bold text-ice">
                        Alterar
                      </span>
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {editIntent ===
              "compra" && (
              <motion.div
                key="compra"
                variants={
                  fadeUp
                }
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                {id && user?.id && personId && <MedicationManufacturerOverviewM128 medicationId={id} userId={user.id} personId={personId}/>}
                <div className="space-y-4 rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div className="mb-2 flex items-center gap-2">
                    <Store
                      size={
                        16
                      }
                      className="text-ice"
                    />

                    <h3 className="text-sm font-semibold text-ink-primary">
                      Forma de Aquisição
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

                          markChanged();
                        }
                      }
                      className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-bold transition-all ${
                        tipoAquisicao ===
                        "comprado"
                          ? "border-ice bg-ice/10 text-ice"
                          : "border-surface-border/50 bg-surface-raised text-ink-muted"
                      }`}
                    >
                      <ShoppingCart
                        size={
                          15
                        }
                      />

                      Particular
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

                          markChanged();
                        }
                      }
                      className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-bold transition-all ${
                        tipoAquisicao ===
                        "sus"
                          ? "border-emerald-400 bg-emerald-400/10 text-emerald-400"
                          : "border-surface-border/50 bg-surface-raised text-ink-muted"
                      }`}
                    >
                      <ShieldCheck
                        size={
                          15
                        }
                      />

                      SUS / Governo
                    </button>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="block text-sm font-medium text-ink-primary">
                        {tipoAquisicao ===
                        "sus"
                          ? "Posto de Saúde / Farmácia Pública"
                          : "Farmácia"}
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

                              markChanged();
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
                      className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left"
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
                        ) => {
                          setPreco(
                            handleCurrencyMask(
                              event.target.value
                            )
                          );

                          markChanged();
                        }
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
                      <p className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                        <CalendarClock
                          size={
                            14
                          }
                        />

                        Controle de Dispensação SUS
                      </p>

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
                          label="Próxima data informada para retorno"
                          placeholder="DD/MM/AAAA"
                          value={
                            dataRetornoSusTexto
                          }
                          onChange={
                            (
                              event
                            ) => {
                              setDataRetornoSusTexto(
                                mascaraData(
                                  event.target.value
                                )
                              );

                              markChanged();
                            }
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
                        O Vault poderá usar essa data como referência para lembretes de uma nova retirada.
                      </p>
                    </div>
                  )}
                </div>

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
                        Saldo Atual de Estoque
                      </h3>
                    </div>

                    <button
                      onClick={
                        toggleEstoque
                      }
                      className={`h-6 w-11 rounded-full p-0.5 transition-colors ${
                        estoqueAtivo
                          ? "bg-ice"
                          : "border border-surface-border bg-surface-raised"
                      }`}
                      type="button"
                      aria-pressed={
                        estoqueAtivo
                      }
                      aria-label="Alternar controle de estoque"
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
                          opacity:
                            0,

                          height:
                            0,
                        }}
                        animate={{
                          opacity:
                            1,

                          height:
                            "auto",
                        }}
                        exit={{
                          opacity:
                            0,

                          height:
                            0,
                        }}
                        className="space-y-4 overflow-hidden pt-2"
                      >
                        {!isGotas && <MedicationPackageConversionSS7 key={estoqueUnidade} medication={{estoque_unidade_medida:estoqueUnidade}} draftBalance onDraftApply={evidence=>{setEstoqueQuantidade(String(evidence.totalUnits));markChanged();}}/>}
                        <div className="grid grid-cols-2 gap-3">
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
                              label="Quantidade Atual"
                              type="number"
                              inputMode="decimal"
                              min="0"
                              value={
                                estoqueQuantidade
                              }
                              onChange={
                                (
                                  event
                                ) => {
                                  setEstoqueQuantidade(
                                    event.target.value
                                  );

                                  markChanged();
                                }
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
                              label="Gasto por dose"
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
                                ) => {
                                  setEstoqueUnidadePorDose(
                                    event.target.value
                                  );

                                  markChanged();
                                }
                              }
                              error={
                                errors.estoqueUnidadePorDose
                              }
                            />
                          </div>
                        </div>

                        <div id="unidade-estoque-m141" className="min-w-0 rounded-2xl border border-amber-300/20 bg-amber-300/[.035] p-3">
                          <label className="block text-xs font-semibold text-ink-primary" htmlFor="estoque-unidade-m141">Unidade do estoque registrado</label>
                          <input id="estoque-unidade-m141" type="text" value={estoqueUnidade} onChange={event => { setEstoqueUnidade(event.target.value); markChanged(); }} autoComplete="off" placeholder="Ex.: cápsula(s), comprimido(s), ml" className="mt-2 min-h-11 w-full min-w-0 rounded-xl border border-surface-border bg-surface-raised px-3 text-sm text-ink-primary outline-none focus-visible:border-emerald-300 focus-visible:ring-2 focus-visible:ring-emerald-300/25"/>
                          <div className="mt-2 flex min-w-0 flex-wrap items-center justify-between gap-2">
                            <span className="min-w-0 break-words text-[11px] leading-snug text-ink-muted">Formato cadastrado: {getCatalogFormatLabel(formato) || formato || "não informado"}</span>
                            <button type="button" onClick={() => { setEstoqueUnidade(getEstoqueUnidadePorFormato(formato)); markChanged(); }} className="min-h-11 rounded-xl border border-emerald-300/25 bg-emerald-300/10 px-3 py-2 text-xs font-semibold text-emerald-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">Usar unidade do formato</button>
                          </div>
                          <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">Este campo é independente do formato. Corrigir a unidade não converte a quantidade nem modifica doses. Confira o saldo e salve a edição.</p>
                        </div>
                        <div
                          className={`transition-all ${
                            shakeFields.includes(
                              "estoqueDataReferenciaTexto"
                            )
                              ? "animate-shake"
                              : ""
                          }`}
                        >
                          <Input
                            label="Data deste saldo"
                            placeholder="DD/MM/AAAA"
                            value={
                              estoqueDataReferenciaTexto
                            }
                            onChange={
                              handleDateChange(
                                setEstoqueDataReferenciaTexto
                              )
                            }
                            maxLength={
                              10
                            }
                            inputMode="numeric"
                            error={
                              errors.estoqueDataReferenciaTexto
                            }
                          />
                        </div>

                        <p className="text-xs leading-relaxed text-ink-muted">
                          Na edição, a quantidade acima representa o saldo real que você está informando agora. O Vault não descontará dias passados novamente.
                        </p>

                        {!estoqueUnidadePorDose.trim() && (
                          <div className="flex items-start gap-2 rounded-xl border border-ice/15 bg-ice/5 p-3">
                            <Info
                              size={
                                13
                              }
                              className="mt-0.5 shrink-0 text-ice"
                            />

                            <p className="text-xs leading-relaxed text-ink-muted">
                              Sem gasto por dose, o saldo continuará sendo armazenado normalmente, mas o Vault não estimará quantidade de doses ou duração do estoque.
                            </p>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}

            {editIntent ===
              "posologia" && (
              <motion.div
                key="posologia"
                variants={
                  fadeUp
                }
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                {!appearanceOnly&&medicationUnitMode==='premium'&&currentMedication&&user?.id&&activePersonId&&<MedicationHabitualUnitEditor key={JSON.stringify([user.id,activePersonId,id])} medication={currentMedication} owner={{user_id:user.id,person_id:activePersonId}}/>}
                <div id="acquisition-appearance" className="scroll-mt-24">{receiptReturn&&<div className="mb-3 rounded-xl border border-ice/25 bg-ice/5 p-3 text-xs text-ink-secondary"><p>Personalização vinculada à aquisição registrada. Não altera o fabricante histórico.</p><button type="button" onClick={handleBack} className="mt-2 min-h-11 font-semibold text-ice">Voltar à aquisição</button></div>}
                <MedicationAppearancePanel title="Aparência do Remédio">
                  <MedicationIdentityPreview name={nome} format={formato} colors={cores} laboratorio={laboratorioEtiqueta} />
                  <div className="mb-4 rounded-2xl border border-violet-300/15 bg-violet-300/[.035] p-3">
                    <ManufacturerFieldM129 label="Laboratório na etiqueta (opcional)" value={laboratorioEtiqueta} onChange={value => {setLaboratorioEtiqueta(value); markChanged();}} />
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">Altera somente a etiqueta visual. Para trocar o fabricante de uma aquisição, edite o registro correspondente no histórico.</p>
                  </div>

                  <MedicationFormatPicker
                    selectedFormat={formato}
                    onSelect={toggleFormato}
                    columns={3}
                    onMore={() => { trigger("vibrate"); setIsFormatoModalOpen(true); }}
                  />

                  {catalogReference && <MedicationCatalogFormatNotice
                    canonicalName={catalogReference.canonicalName}
                    formatCanBeChecked={formatCanBeChecked}
                    formatMatches={catalogFormatMatches}
                    mode="edit"
                  />}

                  <MedicationAppearanceColors maxColors={formato === "capsula" ? 2 : 1}>
                    <MedicationIdentityColorPicker colors={cores} maxColors={formato === "capsula" ? 2 : 1} onToggleColor={toggleCor} density="compact" ownerId={user?.id}>
                      <MedicationCustomColorEditorM138 colors={cores} onChoose={toggleCor} format={formato} ownerId={user?.id} />
                    </MedicationIdentityColorPicker>
                  </MedicationAppearanceColors>
                </MedicationAppearancePanel></div>

                {!appearanceOnly&&<>
                {isGotas && (
                  <CalculadoraGotas
                    applyMode="explicit"
                    frascos={frascosEdicao}
                    setFrascos={value => { setFrascosEdicao(value); markChanged(); }}
                    isAtivo={
                      isGotasCalcAtivo
                    }
                    onToggle={
                      (
                        active
                      ) => {
                        setIsGotasCalcAtivo(
                          active
                        );

                        markChanged();
                      }
                    }
                    mlTotal={
                      mlTotal
                    }
                    setMlTotal={
                      (
                        value
                      ) => {
                        setMlTotal(
                          value
                        );

                        markChanged();
                      }
                    }
                    gotasPorMl={
                      gotasPorMl
                    }
                    setGotasPorMl={
                      (
                        value
                      ) => {
                        setGotasPorMl(
                          value
                        );

                        markChanged();
                      }
                    }
                    onEstoqueCalculado={estoqueAtivo ? value => {
                      setEstoqueQuantidade(String(value));
                      setEstoqueUnidade("gota(s)");
                      markChanged();
                    } : undefined}
                  />
                )}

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

                  {/* M144_STUDIO_EDITOR_READONLY: prévia do que está na edição, nunca altera o registro. */}
                  <div className="sticky top-2 z-10 mb-3 flex items-center gap-3 rounded-2xl border border-emerald-400/20 bg-void/95 px-3 py-2 backdrop-blur-md">
                    <div className="w-[92px] shrink-0"><PillStudioV8 medication={{ formato, forma_farmaceutica: undefined, cores, cor_principal: cores[0] || undefined, cor_secundaria: cores[1] || undefined }} /></div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-ink-primary">Apresentação no cadastro</p>
                      <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">Prévia ilustrativa do formato e cores selecionados. Não confirma a aparência do fabricante nem modifica estoque, dose ou receita.</p>
                      <a href="/saude/visual-studio" className="mt-1 inline-flex min-h-9 items-center text-xs font-semibold text-emerald-300 underline underline-offset-4">Abrir Visual Studio V8</a>
                    </div>
                  </div>
                  {/* M143 P3: clinical status and mode are independent, neither is inferred. */}
                  <div role="status" className="mb-4 rounded-2xl border border-surface-border/60 bg-surface-raised/60 px-3 py-3">
                    <p className="text-xs font-semibold text-ink-primary">
                      Cadastro: {statusAtivo ? "Em uso" : "Suspenso"} · Uso: {tipoUso === "continuo" ? "Contínuo" : tipoUso === "temporario" ? "Por período" : "SOS / Conforme necessidade"}
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                      Alterar o tipo de uso não retoma um medicamento suspenso e não confirma nenhuma dose. Para retomar ou suspender, revise também o Status Atual.
                    </p>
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

                          markChanged();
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
                      onClick={() => { trigger("vibrate"); setTipoUso("temporario"); setTemporaryCourse(current => ({ ...current, enabled: true })); markChanged(); }}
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

                          setHorarios(
                            []
                          );

                          markChanged();
                        }
                      }
                      className={`rounded-xl border py-3 text-sm font-bold transition-all ${
                        tipoUso ===
                        "esporadico" || tipoUso === "sos"
                          ? "border-amber-400 bg-amber-400/10 text-amber-400"
                          : "border-surface-border/50 bg-surface-raised text-ink-muted"
                      }`}
                    >
                      SOS / Conforme necessidade
                    </button>
                  </div>

                  {!statusAtivo &&
                    (tipoUso === "esporadico" || tipoUso === "sos") && (
                    <div className="mb-4 rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-3.5 py-3">
                      <p className="text-xs font-semibold text-amber-300">
                        Disponível como SOS sem reabrir o tratamento
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        O encerramento anterior permanece no histórico. Novos usos são doses avulsas/SOS, sem criar rotina ou próxima dose.
                      </p>
                      <button type="button" onClick={() => { trigger("vibrate"); setEditIntent("suspensao"); }}
                        className="mt-3 min-h-11 rounded-xl border border-amber-400/30 bg-amber-400/[0.07] px-3 text-xs font-semibold text-amber-200">
                        Abrir Status Atual para retomar
                      </button>
                    </div>
                  )}

                  {tipoUso ===
                    "continuo" && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 items-start gap-3">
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
                            value={
                              vezesAoDia
                            }
                            onChange={
                              (
                                event
                              ) => {
                                setVezesAoDia(
                                  event.target.value
                                );

                                markChanged();
                              }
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
                            onChange={next => {setPrimeiroHorario(next); markChanged();}}
                            error={errors.primeiroHorario}
                          />
                        </div>
                      </div>

                      <button
                        onClick={
                          handleGerarHorarios
                        }
                        className="w-full rounded-xl border border-surface-border bg-surface-raised py-2.5 text-sm font-bold text-ice transition-transform active:scale-95"
                        type="button"
                      >
                        Auto-Completar Horários
                      </button>

                      <div
                        className={`rounded-xl border bg-surface-raised p-4 ${
                          errors.horarios
                            ? "border-coral/50"
                            : "border-surface-border"
                        }`}
                      >
                        <div className="flex flex-wrap gap-2.5">
                          {horarios.map(
                            (
                              horario,
                              index
                            ) => (
                              <div
                                key={
                                  index
                                }
                                className="flex items-center gap-1"
                              >
                                <MedicationStableTimeInputM4P2
                                  compact
                                  value={horario}
                                  onChange={next => updateHorario(index,next)}
                                  className="w-[110px]"
                                />

                                <button
                                  onClick={
                                    () =>
                                      removeHorario(
                                        index
                                      )
                                  }
                                  className="rounded-xl bg-coral/10 p-2.5 text-coral transition-colors hover:bg-coral/20"
                                  type="button"
                                  aria-label="Remover horário"
                                >
                                  <X
                                    size={
                                      14
                                    }
                                  />
                                </button>
                              </div>
                            )
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={
                            addHorario
                          }
                          className="mt-3 flex items-center gap-1.5 text-xs font-bold text-ice"
                        >
                          <Plus
                            size={
                              14
                            }
                          />

                          Adicionar horário
                        </button>

                        {errors.horarios && (
                          <p className="mt-2 text-xs font-medium text-coral">
                            {
                              errors.horarios
                            }
                          </p>
                        )}
                      </div>

                      <p className="text-xs leading-relaxed text-ink-muted">
                        Os horários fazem parte da rotina do medicamento e continuarão salvos mesmo que o controle de estoque esteja desativado.
                      </p>
                    </div>
                  )}

                  {tipoUso === "temporario" && (
                    <div className="mt-4 space-y-3 border-t border-surface-border/40 pt-5">
                      <TemporaryCourseFields value={{ ...temporaryCourse, enabled: true }} onChange={next => { setTemporaryCourse({ ...next, confirmedReview: false }); markChanged(); }} existing={hasExistingTemporaryCourse} />
                      <TemporaryCourseRevisionPreviewP5 preview={temporaryCourseRevisionPreview} acknowledged={Boolean(temporaryCourse.confirmedReview)} onAcknowledge={confirmedReview => setTemporaryCourse(current => ({ ...current, confirmedReview }))} />
                      <p className="text-xs leading-relaxed text-ink-muted">
                        O plano usa somente período, horários e quantidade informados. Alterações preservam tomadas e doses ignoradas já registradas.
                      </p>
                    </div>
                  )}
                  {(tipoUso === "esporadico" || tipoUso === "sos") && (
                    <div className="mt-4 space-y-3 border-t border-surface-border/40 pt-5">
                      <p className="text-xs leading-relaxed text-ink-muted">Sem rotina obrigatória. Cada uso é registrado individualmente como SOS/conforme necessidade.</p>
                      <button
                        onClick={
                          () =>
                            setQuickDoseOpen(
                              true
                            )
                        }
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/10 py-3.5 text-sm font-bold text-amber-400 transition-all active:scale-95"
                        type="button"
                      >
                        <HeartPulse
                          size={
                            18
                          }
                        />

                        Registrar Dose Agora
                      </button>
                    </div>
                  )}
                </div>
                </>}
              </motion.div>
            )}

            {editIntent ===
              "rede" && (
              <motion.div
                key="rede"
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
                    <Stethoscope
                      size={
                        16
                      }
                      className="text-ice"
                    />

                    <h3 className="text-sm font-semibold text-ink-primary">
                      Profissional & Local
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

                              markChanged();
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
                      className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left"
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

                              markChanged();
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
                      className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left"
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

                              markChanged();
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
                      className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left"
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

                <div className="rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div className="mb-4 flex items-center gap-2">
                    <FileText
                      size={
                        16
                      }
                      className="text-ice"
                    />

                    <h3 className="text-sm font-semibold text-ink-primary">
                      Receita Digital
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
                      handleTipoReceitaChange
                    }
                    onRenovarClick={
                      () =>
                        router.push(
                          `/saude/renovacao/nova?medicamento_id=${id}&return_to=${encodeURIComponent(`/saude/medicamentos/detalhes?id=${id}`)}`
                        )
                    }
                  />

                  <div className="mb-5 mt-4 grid grid-cols-2 gap-3 border-t border-surface-border/40 pt-4">
                    <div
                      className={`transition-all ${
                        shakeFields.includes(
                          "dataReceitaTexto"
                        )
                          ? "animate-shake"
                          : ""
                      }`}
                    >
                      <Input
                        label="Data da receita"
                        placeholder="DD/MM/AAAA"
                        value={
                          dataReceitaTexto
                        }
                        onChange={
                          handleDateChange(
                            setDataReceitaTexto
                          )
                        }
                        onBlur={
                          handleDataReceitaBlur
                        }
                        maxLength={
                          10
                        }
                        inputMode="numeric"
                        error={
                          errors.dataReceitaTexto
                        }
                      />
                    </div>

                    <div
                      className={`transition-all ${
                        shakeFields.includes(
                          "proximaRenovacaoTexto"
                        )
                          ? "animate-shake"
                          : ""
                      }`}
                    >
                      <Input
                        label="Próxima renovação"
                        placeholder="DD/MM/AAAA"
                        value={
                          proximaRenovacaoTexto
                        }
                        onChange={
                          handleDateChange(
                            setProximaRenovacaoTexto,
                            true
                          )
                        }
                        maxLength={
                          10
                        }
                        inputMode="numeric"
                        error={
                          errors.proximaRenovacaoTexto
                        }
                      />
                    </div>
                  </div>

                  <div className="mb-5 rounded-2xl border border-surface-border/40 bg-surface-raised/60 p-4">
                    <div className="mb-3">
                      <p className="text-sm font-semibold text-ink-primary">
                        Quando lembrar da próxima receita?
                      </p>

                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        {tipoReceita ===
                        "amarela"
                          ? "Receitas A1/A2/A3 permanecem no acompanhamento mensal rigoroso do Vault."
                          : "No automático, o Vault combina validade, estoque e consumo real antes de pedir uma nova receita."}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          [
                            "automatico",
                            "Automático",
                          ],
                          [
                            "7_dias",
                            "Com 7 dias",
                          ],
                          [
                            "15_dias",
                            "Com 15 dias",
                          ],
                          [
                            "data_personalizada",
                            "Data escolhida",
                          ],
                        ] as const
                      ).map(
                        ([
                          value,
                          label,
                        ]) => {
                          const selected =
                            (
                              tipoReceita ===
                              "amarela"
                                ? "automatico"
                                : modoLembreteReceita
                            ) ===
                            value;

                          return (
                            <button
                              key={
                                value
                              }
                              type="button"
                              disabled={
                                tipoReceita ===
                                  "amarela" &&
                                value !==
                                  "automatico"
                              }
                              onClick={
                                () => {
                                  setModoLembreteReceita(
                                    value
                                  );

                                  if (
                                    value !==
                                    "data_personalizada"
                                  ) {
                                    setDataLembreteReceitaTexto(
                                      ""
                                    );
                                  }

                                  markChanged();
                                  trigger(
                                    "light"
                                  );
                                }
                              }
                              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all active:scale-95 ${
                                selected
                                  ? "border-ice/40 bg-ice/10 text-ice"
                                  : "border-surface-border/50 bg-surface text-ink-muted"
                              } disabled:cursor-not-allowed disabled:opacity-35`}
                            >
                              {
                                label
                              }
                            </button>
                          );
                        }
                      )}
                    </div>

                    {tipoReceita !==
                      "amarela" &&
                      modoLembreteReceita ===
                        "data_personalizada" && (
                        <div
                          className={`mt-3 ${
                            shakeFields.includes(
                              "dataLembreteReceitaTexto"
                            )
                              ? "animate-shake"
                              : ""
                          }`}
                        >
                          <Input
                            label="Começar a lembrar em"
                            placeholder="DD/MM/AAAA"
                            value={
                              dataLembreteReceitaTexto
                            }
                            onChange={
                              handleDateChange(
                                setDataLembreteReceitaTexto
                              )
                            }
                            maxLength={
                              10
                            }
                            inputMode="numeric"
                            error={
                              errors.dataLembreteReceitaTexto
                            }
                          />
                        </div>
                      )}
                  </div>

                  {!attachment ? (
                    <div className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-dashed border-surface-border/60 bg-surface-raised p-6">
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
                    <div className="mt-4 flex items-center gap-3 rounded-2xl border border-surface-border/50 bg-surface-raised p-3">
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
                </div>
              </motion.div>
            )}

            {editIntent ===
              "suspensao" && (
              <motion.div
                key="suspensao"
                variants={
                  fadeUp
                }
                initial="initial"
                animate="animate"
                exit="exit"
                className="space-y-6"
              >
                <div className="rounded-[28px] border border-surface-border/50 bg-surface p-5 shadow-sm">
                  <div className="mb-6 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-ink-primary">
                        Status Atual
                      </h3>

                      <p className="mt-0.5 text-xs text-ink-muted">
                        O medicamento está em uso? O tipo SOS/contínuo é configurado separadamente em Posologia & Uso.
                      </p>
                    </div>

                    <button
                      onClick={
                        () => {
                          trigger(
                            "vibrate"
                          );

                          setStatusAtivo(
                            !statusAtivo
                          );

                          markChanged();
                        }
                      }
                      className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition-colors ${
                        statusAtivo
                          ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-400"
                          : "border-coral/30 bg-coral/10 text-coral"
                      }`}
                      type="button"
                      aria-pressed={
                        statusAtivo
                      }
                    >
                      {statusAtivo
                        ? "EM USO"
                        : "SUSPENSO"}
                    </button>
                  </div>

                  <AnimatePresence>
                    {!statusAtivo && (
                      <motion.div
                        initial={{
                          opacity:
                            0,

                          height:
                            0,
                        }}
                        animate={{
                          opacity:
                            1,

                          height:
                            "auto",
                        }}
                        exit={{
                          opacity:
                            0,

                          height:
                            0,
                        }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-4 border-t border-surface-border/40 pt-5">
                          {dataDescontinuacaoOriginal &&
                            !statusOriginalAtivo && (
                              <p className="rounded-xl bg-surface-raised px-3 py-2 text-xs text-ink-muted">
                                Suspenso em{" "}
                                <strong className="text-ink-primary">
                                  {
                                    isoParaBr(
                                      dataDescontinuacaoOriginal
                                    )
                                  }
                                </strong>
                                . Essa data será preservada ao editar outros dados.
                              </p>
                            )}

                          <div
                            className={`transition-all ${
                              shakeFields.includes(
                                "motivoDescontinuacao"
                              )
                                ? "animate-shake"
                                : ""
                            }`}
                          >
                            <TextArea
                              label="Motivo da suspensão *"
                              placeholder="Ex: efeitos adversos, mudança de conduta..."
                              value={
                                motivoDescontinuacao
                              }
                              onChange={
                                (
                                  event
                                ) => {
                                  setMotivoDescontinuacao(
                                    event.target.value
                                  );

                                  markChanged();
                                }
                              }
                              error={
                                errors.motivoDescontinuacao
                              }
                            />
                          </div>

                          <div>
                            <div className="mb-1.5 flex items-center justify-between">
                              <label className="flex items-center gap-2 text-sm font-medium text-ink-primary">
                                <Stethoscope
                                  size={
                                    14
                                  }
                                  className="text-ink-muted"
                                />

                                Médico relacionado à suspensão
                              </label>

                              {medicoDescontinuacaoId && (
                                <button
                                  type="button"
                                  onClick={
                                    () => {
                                      setMedicoDescontinuacaoId(
                                        ""
                                      );

                                      setMedicoDescontinuacaoNome(
                                        ""
                                      );

                                      markChanged();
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
                              onClick={
                                () =>
                                  setIsDoctorDescontinuacaoModalOpen(
                                    true
                                  )
                              }
                              className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left"
                              type="button"
                            >
                              <span className="truncate font-medium text-ink-primary">
                                {selectedMedicoDescontinuacao
                                  ?.nome ||
                                  medicoDescontinuacaoNome ||
                                  "Vincular médico..."}
                              </span>

                              <span className="ml-2 text-xs font-bold text-ice">
                                Selecionar
                              </span>
                            </button>
                          </div>

                          <div>
                            <label className="mb-1.5 flex items-center gap-2 text-sm font-medium text-ink-primary">
                              <ArrowRightLeft
                                size={
                                  14
                                }
                                className="text-ink-muted"
                              />

                              Substituído por
                            </label>

                            <button
                              onClick={
                                () =>
                                  setIsSubstitutoModalOpen(
                                    true
                                  )
                              }
                              className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left"
                              type="button"
                            >
                              <span className="truncate font-medium text-ink-primary">
                                {selectedSubstituto
                                  ? selectedSubstituto.nome
                                  : "Nenhum substituto"}
                              </span>

                              <span className="ml-2 text-xs font-bold text-ice">
                                {selectedSubstituto
                                  ? "Alterar"
                                  : "Vincular"}
                              </span>
                            </button>

                            {substituidoPorId && (
                              <button
                                onClick={
                                  () => {
                                    setSubstituidoPorId(
                                      ""
                                    );

                                    markChanged();
                                  }
                                }
                                className="mt-2 flex items-center gap-1 text-xs font-medium text-coral"
                                type="button"
                              >
                                <X
                                  size={
                                    12
                                  }
                                />

                                Remover substituto
                              </button>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}

            {editIntent ===
              "basico" && (
              <motion.div
                key="basico"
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
                        Pesquise pelo nome comercial ou princípio ativo. Ao escolher uma referência, o Vault pode identificar apresentações, formato e validações regulatórias disponíveis.
                      </p>
                    </div>

                    <Input
                      label="Nome Oficial"
                      placeholder="Nome comercial ou princípio ativo"
                      value={
                        nome
                      }
                      onChange={
                        (
                          event
                        ) => {
                          setNome(
                            event.target.value
                          );

                          ++catalogSelectionEpoch.current;setIsCatalogHydrating(false);
                          setSelectedCatalogReferenceId(
                            null
                          );

                          setHydratedCatalogResult(
                            null
                          );

                          markChanged();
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
                          catalogResults.length > 0 ||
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
                              <p className="px-3.5 py-3 text-xs leading-relaxed text-ink-muted">
                                Catálogo temporariamente indisponível. A edição pode continuar normalmente.
                              </p>
                            ) : (
                              <>
                                {catalogResults.map(
                                  (
                                    result
                                  ) => {
                                    const selected =
                                      selectedCatalogReferenceId ===
                                      result.referenceId;

                                    return (
                                      <MedicationCatalogQuickOption result={result} selected={selected} onSelect={
                                          async () => {
                                            trigger(
                                              "vibrate"
                                            );

                                            if (!catalogEditScope || loadedCatalogScope.current !== catalogEditScope || catalogEditScopeRef.current !== catalogEditScope) return;
                                            const selectionEpoch=++catalogSelectionEpoch.current;
                                            const selectionCurrent=()=>selectionEpoch===catalogSelectionEpoch.current && catalogEditScopeRef.current===catalogEditScope && loadedCatalogScope.current===catalogEditScope;
                                            setSelectedCatalogReferenceId(result.referenceId);
                                            setHydratedCatalogResult(null);

                                            /*
                                             * Fecha imediatamente.
                                             * A hidratação pesada acontece fora
                                             * do autocomplete.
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

                                              if(!selectionCurrent())return;
                                              if(!hydrated||hydrated.reference.id!==result.referenceId)throw Error('Referência indisponível.');
                                              setHydratedCatalogResult(hydrated);if(result.registrationLocator)setNome(hydrated.reference.canonicalName);markChanged();
                                              const uniqueStrength=uniqueCatalogDraftStrengthV26(hydrated.reference);
                                              if(uniqueStrength)setDosagem(previous=>previous.trim()?previous:uniqueStrength);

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
                                                  1 &&
                                                  // Uma apresentação genérica de comprimido não substitui o desenho já escolhido.
                                                  !(inferredFormats[0] === "comprimido" && ["partido", "oblongo", "oblongo_sulcado"].includes(formato))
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
                                              if(!selectionCurrent())return;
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
                                              if(selectionCurrent())setIsCatalogHydrating(false);
                                            }
                                          }
                                        } />
                                    );
                                  }
                                )}
                              </>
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

                        Carregando detalhes da referência selecionada...
                      </div>
                    )}

                    {!isCatalogHydrating &&
                      catalogReference && (
                        <div className="mt-2 rounded-2xl border border-ice/20 bg-ice/5 p-3.5">
                          <div className="flex items-start gap-3">
                            <CheckCircle2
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
                      0 && (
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
                                  <p className="text-xs font-semibold text-ink-primary">
                                    {
                                      issue.title
                                    }
                                  </p>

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

                              {catalogPresentationSuggestions.length >
                                0 && (
                                <div className="mt-4 border-t border-ice/10 pt-4">
                                  <div className="flex items-start gap-2">
                                    <FileSearch
                                      size={
                                        14
                                      }
                                      className="mt-0.5 shrink-0 text-ice"
                                    />

                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink-faint">
                                        Apresentações encontradas
                                      </p>

                                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                                        Escolha uma apresentação oficial para preencher a dosagem. O formato só será alterado quando puder ser identificado com segurança.
                                      </p>
                                    </div>
                                  </div>

                                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    {catalogPresentationSuggestions.map(
                                      (
                                        suggestion
                                      ) => {
                                        const selected =
                                          normalizeCatalogText(
                                            dosagem
                                          ) ===
                                            normalizeCatalogText(
                                              suggestion.dosage
                                            ) &&
                                          (
                                            !suggestion.format ||
                                            formato ===
                                              suggestion.format
                                          );

                                        return (
                                          <button
                                            type="button"
                                            key={
                                              suggestion.key
                                            }
                                            title={
                                              suggestion.officialLabel
                                            }
                                            onClick={
                                              () => {
                                                /*
                                                 * Este card vive no fluxo
                                                 * editIntent === "basico".
                                                 *
                                                 * Atualizamos os dois estados
                                                 * para manter a futura tela de
                                                 * evolução sincronizada.
                                                 */
                                                setDosagem(
                                                  suggestion.dosage
                                                );

                                                setNovaDosagem(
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

                                                markChanged();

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
                                                    suggestion.formatLabel ??
                                                    "Formato não confirmado"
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
                                    Fonte: apresentações atuais do catálogo regulatório. Quando o formato não puder ser reconhecido com segurança, apenas a dosagem é preenchida.
                                  </p>
                                </div>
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
                                            () => {
                                              setNome(
                                                catalogReference.canonicalName
                                              );

                                              markChanged();

                                              trigger(
                                                "vibrate"
                                              );
                                            }
                                          }
                                          className="rounded-xl bg-ice px-3 py-1.5 text-[11px] font-semibold text-void"
                                        >
                                          Usar nome da referência
                                        </button>

                                        <button
                                          type="button"
                                          onClick={
                                            () => {
                                              ++catalogSelectionEpoch.current;setIsCatalogHydrating(false);
                                              setHydratedCatalogResult(null);
                                              setSelectedCatalogReferenceId(null);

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
                            </div>
                          </div>
                        </div>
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

                  <button
                    onClick={
                      () =>
                        setIsTratamentoModalOpen(
                          true
                        )
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-surface-border/50 bg-void py-3.5 text-sm font-bold text-ink-primary shadow-inner transition-colors hover:border-ice/50"
                    type="button"
                  >
                    <Plus
                      size={
                        16
                      }
                    />

                    Gerenciar Tratamentos
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-surface-border/40 bg-void/95 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl vault-form-footer-r03">
          <AnimatePresence>
            {editIntent !==
              "menu" && (
                <motion.div
                  initial={{
                    opacity:
                      0,

                    y:
                      20,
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
                      20,
                  }}
                >
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    onClick={
                      handleSubmit
                    }
                    disabled={
                      isSaving || !hasChanges || isCatalogHydrating
                    }
                    className="flex h-14 items-center justify-center gap-2 rounded-[20px] text-base font-bold shadow-lg shadow-ice/20"
                  >
                    {isSaving ? (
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
                        <Save
                          size={
                            20
                          }
                        />

                        {appearanceOnly?"Salvar aparência":"Salvar Alterações"}
                      </>
                    )}
                  </Button>
                </motion.div>
              )}
          </AnimatePresence>

          {editIntent === "menu" && (
            <div className="h-10" />
          )}
        </div>

        <MedicationAdditionalFormatsSheet
          open={isFormatoModalOpen}
          selectedFormat={formato}
          onSelect={toggleFormato}
          onClose={() => setIsFormatoModalOpen(false)}
        />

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
                        cidId
                      ) =>
                        cidId !==
                        item.id!
                    );
                  }

                  return [
                    ...previous,
                    item.id!,
                  ];
                }
              );

              markChanged();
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

        <ConfirmationModal
          isOpen={showDosageConfirmation}
          onClose={() => setShowDosageConfirmation(false)}
          onConfirm={() => {
            dosageAcknowledgementRef.current = [
              catalogReference?.id ?? "no-reference",
              dosagem.trim(),
            ].join("|");
            setShowDosageConfirmation(false);
            window.setTimeout(() => void handleSubmit(), 0);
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

              markChanged();
            }
          }
          title="Desativar controle de estoque?"
          message="O saldo e as informações específicas do controle de estoque serão removidos ao salvar. Sua posologia e seus horários permanecerão configurados."
          confirmLabel="Desativar"
          cancelLabel="Cancelar"
          type="warning"
        />

        <ConfirmationModal
          isOpen={
            showConfirmExitModal
          }
          onClose={
            () =>
              setShowConfirmExitModal(
                false
              )
          }
          onConfirm={
            discardChanges
          }
          title="Descartar alterações?"
          message="As alterações desta edição serão realmente descartadas e os dados salvos serão recarregados."
          confirmLabel="Descartar"
          cancelLabel="Continuar editando"
          type="warning"
        />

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
          title="Remover da rotina"
          message={`Remover "${nome}" da rotina? O medicamento deixará de aparecer entre os ativos, mas doses, aquisições, renovações e demais registros históricos serão preservados no prontuário.`}
          confirmLabel="Remover"
          cancelLabel="Cancelar"
          isLoading={
            isDeleting
          }
          type="danger"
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
          onSelect={
            (
              item
            ) => {
              setMedicoNome(
                item.nome
              );

              setMedicoId(
                item.id!
              );

              setIsDoctorModalOpen(
                false
              );

              markChanged();
            }
          }
          items={
            medicos
          }
          title="Médico Prescritor"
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
          renderItem={
            (
              item
            ) => (
              <div className="flex w-full items-center gap-3">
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

                  {item.especialidade && (
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {
                        item.especialidade
                      }
                    </p>
                  )}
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
            hospitaisLocais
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
          scopeKey={acquisitionScope}
          enableQuickCreate
          onQuickCreate={
            async (
              name
            ) => {
              const newHospital =
                await addHospital({
                  nome:
                    name,

                  tipo:
                    "hospital",
                });

              return {
                id:
                  newHospital,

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

              markChanged();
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

                  {item.endereco && (
                    <p className="text-xs text-ink-muted">
                      {
                        item.endereco
                      }
                    </p>
                  )}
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
          scopeKey={acquisitionScope}
          enableQuickCreate
          onQuickCreate={
            async (
              name
            ) => {
              const newLocal =
                await addLocal({
                  nome:
                    name,

                  tipo:
                    "outro",
                });

              return {
                id:
                  newLocal,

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

              markChanged();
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

                  {item.endereco && (
                    <p className="text-xs text-ink-muted">
                      {
                        item.endereco
                      }
                    </p>
                  )}
                </div>
              </div>
            )
          }
        />

        <SelectionModal<Medico>
          isOpen={
            isDoctorDescontinuacaoModalOpen
          }
          onClose={
            () =>
              setIsDoctorDescontinuacaoModalOpen(
                false
              )
          }
          onSelect={
            (
              item
            ) => {
              setMedicoDescontinuacaoNome(
                item.nome
              );

              setMedicoDescontinuacaoId(
                item.id!
              );

              setIsDoctorDescontinuacaoModalOpen(
                false
              );

              markChanged();
            }
          }
          items={
            medicos
          }
          title="Médico da Suspensão"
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
          renderItem={
            (
              item
            ) => (
              <div className="flex w-full items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-coral/10 text-coral">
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

                  {item.especialidade && (
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {
                        item.especialidade
                      }
                    </p>
                  )}
                </div>
              </div>
            )
          }
        />

        <SelectionModal<Medico>
          isOpen={
            isDoctorEvolucaoModalOpen
          }
          onClose={
            () =>
              setIsDoctorEvolucaoModalOpen(
                false
              )
          }
          onSelect={
            (
              item
            ) => {
              setMedicoEvolucaoNome(
                item.nome
              );

              setMedicoEvolucaoId(
                item.id!
              );

              setIsDoctorEvolucaoModalOpen(
                false
              );

              markChanged();
            }
          }
          items={
            medicos
          }
          title="Médico Responsável"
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
          renderItem={
            (
              item
            ) => (
              <div className="flex w-full items-center gap-3">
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
          onSelect={
            (
              item
            ) => {
              setFarmaciaNome(
                item.nome
              );

              setFarmaciaId(
                item.id!
              );

              setIsPharmacyModalOpen(
                false
              );

              markChanged();
            }
          }
          items={
            farmacias
          }
          title="Selecionar Farmácia"
          placeholder="Buscar farmácia..."
          getItemId={
            (
              item
            ) =>
              item.id!
          }
          getItemLabel={pharmacySearchText}
          scopeKey={acquisitionScope}
          enableQuickCreate
          onQuickCreate={name=>farmaciasRepository.selectOrCreateByName(name)}
          createNewLabel="Cadastrar farmácia"
          renderItem={item=><PharmacySelectionCard pharmacy={item} />}
        />

        <SelectionModal<Medicamento>
          isOpen={
            isSubstitutoModalOpen
          }
          onClose={
            () =>
              setIsSubstitutoModalOpen(
                false
              )
          }
          onSelect={
            (
              item
            ) => {
              setSubstituidoPorId(
                item.id!
              );

              setIsSubstitutoModalOpen(
                false
              );

              markChanged();
            }
          }
          items={
            medicamentosAtivos
          }
          title="Qual remédio substituiu?"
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
              `${item.nome} ${item.dosagem || ""}`
          }
          renderItem={
            (
              item
            ) => (
              <div className="flex w-full items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-400">
                  <ArrowRightLeft
                    size={
                      18
                    }
                  />
                </div>

                <div className="min-w-0 text-left">
                  <p className="truncate font-semibold text-ink-primary">
                    {
                      item.nome
                    }
                  </p>

                  {item.dosagem && (
                    <p className="mt-0.5 truncate text-xs text-ink-muted">
                      {
                        item.dosagem
                      }
                    </p>
                  )}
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
            (
              ids
            ) => {
              setTratamentosSelecionados(
                ids
              );

              markChanged();
            }
          }
          personId={
            activePersonId ||
            ""
          }
        />

        <QuickDoseModal
          isOpen={
            quickDoseOpen
          }
          onClose={
            () =>
              setQuickDoseOpen(
                false
              )
          }
          preselectedMedicamentoId={
            id ||
            undefined
          }
        />
        <SimilarDocumentReviewSheet candidates={similarity.candidates} onDecision={similarity.decide}/>
      </main>
    </PageTransition>
  );
}

// ============================================================
// PAGE
// ============================================================

function MedicationEditRoute() {
  const params=useSearchParams();
  return params.get("review_catalog")==="1"?<MedicationCatalogDocumentaryReview medicationId={params.get("id")||""}/>:<EditarMedicamentoContent />;
}

export default function EditarMedicamentoPage() {
  return (
    <Suspense
      fallback={
        <DetailSkeleton />
      }
    >
      <MedicationEditRoute />
    </Suspense>
  );
}
