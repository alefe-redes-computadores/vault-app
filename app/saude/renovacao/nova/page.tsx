// app/saude/renovacao/nova/page.tsx
"use client";
import { PharmacySelectionCard } from "@/components/saude/PharmacyIdentity";
import { pharmacySearchText } from "@/lib/medications/pharmacy-identity";
import { farmaciasRepository } from "@/lib/repositories/farmacias";
import {captureStockCount,cycleIdentity,explicitStockUnit,type StockCountSnapshot} from "@/lib/dose-premium/stock-cycle";
import { HealthRelationPicker } from "@/components/saude/HealthRelationPicker";
import {receiptWithdrawalChoicesH} from "@/lib/health-supply/receipt-withdrawal-choices-h";
import {useRetiradas} from "@/hooks/useRetiradas";
import {useDocumentsState} from "@/hooks/useDocuments";
import {isExplicitPrescriptionDocument} from "@/lib/health-supply/renewal-event";
import {prescriptionDay} from "@/lib/health-intelligence/prescription-lifecycle";
import {MedicationFormatIcon} from "@/components/saude/MedicationFormatIcon";
import {MedicationEventBoundary} from "@/components/saude/MedicationEventBoundary";
import { MedicationAcquisitionQuantityGuide } from "@/components/saude/MedicationAcquisitionQuantityGuide";
import { MedicationPackageConversionSS7 } from "@/components/saude/MedicationPackageConversionSS7";
import { certifiedBottleVolumeSS7, describePackageEvidenceSS7, writePackageEvidenceSS7, acquisitionQuantityValidationSS7, type PackageEvidenceSS7 } from "@/lib/health-supply/package-evidence-ss7";
import { medicationScheduleSupplyHref } from "@/lib/health-intelligence/medication-restock-navigation";
import { getClinicalStockSnapshot } from "@/lib/health-intelligence/clinical-stock";
import type { MedicationReference } from "@/lib/medication-intelligence/types";
import { catalogPresentationFitSTB, catalogReferenceUsableSTB } from "@/lib/health/medication-reference-fit-stb";
import { projectManufacturerContinuity,isRecordedManufacturerAcquisition } from "@/lib/medications/manufacturer-continuity";
import {AcquisitionManufacturerHistory} from "@/components/saude/AcquisitionManufacturerHistory";
import {ManufacturerBadge} from "@/components/saude/ManufacturerBadge";
import {acquisitionResultHref,acquisitionAppearanceHref,acquisitionStockPreview,acquisitionReceiptReadback} from "@/lib/medications/acquisition-continuation";
import { manufacturerComparisonKeyM129, manufacturerKeyM129, recognizedManufacturerM129 } from "@/lib/medications/manufacturer-catalog-m129";
import { attachManufacturerMetadata, readManufacturerMetadata } from "@/lib/medications/manufacturer-experience";
import {describeManufacturerChangeM129,isManufacturerAppearanceRelevantM129} from "@/lib/medications/manufacturer-transition-m129";
import { ManufacturerFieldM129 } from "@/components/saude/ManufacturerFieldM129";
import { safeReturnTarget } from "@/lib/navigation/return-context";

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
  motion,
} from "framer-motion";

import {
  ArrowLeft,
  Building2,
  Calendar,
  ChevronDown,
  ClipboardCheck,
  Factory,
  Camera,
  Check,
  DollarSign,
  Eraser,
  FileWarning,
  Loader2,
  MapPin,
  Minus,
  PackagePlus,
  Receipt,
  Save,
  Store,
  Stethoscope,
  TrendingDown,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";

import {
  useAuth,
} from "@/hooks/useAuth";

import {
  useMedicamentos,
} from "@/hooks/useMedicamentos";

import {
  useFarmacias,
} from "@/hooks/useFarmacias";

import {
  useMedicos,
} from "@/hooks/useMedicos";

import {
  useHospitais,
} from "@/hooks/useHospitais";

import {
  useLocais,
} from "@/hooks/useLocais";

import {
  useActivePersonId,
} from "@/hooks/useActivePersonId";

import {
  useRenovacoes,
} from "@/hooks/useRenovacoes";

import {
  useRenovacaoInteligente,
} from "@/hooks/useRenovacaoInteligente";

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
  analisarValidadeReceita,
  calcularDataValidadeReceita,
} from "@/lib/health-insights";

import {
  getClinicalTheme,
  getDaysUntil,
  getLocalTodayISO,
  VALIDADE_RECEITA_DIAS,
} from "@/lib/health-utils";

import type {
  Attachment,
  Farmacia,
  Hospital,
  LocalSaude,
  Medico,
  Medicamento,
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

import {
  PageTransition,
} from "@/components/PageTransition";

import {
  SelectionModal,
} from "@/components/SelectionModal";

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
// DATAS
// ============================================================

function formatDateToDisplay(
  isoStr: string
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

function parseDateToISO(
  displayStr: string
): string {
  const clean =
    displayStr.replace(
      /\D/g,
      ""
    );

  if (
    clean.length !==
    8
  ) {
    return "";
  }

  const day =
    Number(
      clean.slice(
        0,
        2
      )
    );

  const month =
    Number(
      clean.slice(
        2,
        4
      )
    );

  const year =
    Number(
      clean.slice(
        4,
        8
      )
    );

  if (
    !Number.isInteger(
      day
    ) ||
    !Number.isInteger(
      month
    ) ||
    !Number.isInteger(
      year
    ) ||
    day <
      1 ||
    month <
      1 ||
    month >
      12
  ) {
    return "";
  }

  const date =
    new Date(
      year,
      month - 1,
      day
    );

  if (
    date.getFullYear() !==
      year ||
    date.getMonth() !==
      month - 1 ||
    date.getDate() !==
      day
  ) {
    return "";
  }

  return `${String(
    year
  ).padStart(
    4,
    "0"
  )}-${String(
    month
  ).padStart(
    2,
    "0"
  )}-${String(
    day
  ).padStart(
    2,
    "0"
  )}`;
}

function handleDateMask(
  value: string
): string {
  const clean =
    value
      .replace(
        /\D/g,
        ""
      )
      .slice(
        0,
        8
      );

  if (
    clean.length >
    4
  ) {
    return `${clean.slice(
      0,
      2
    )}/${clean.slice(
      2,
      4
    )}/${clean.slice(
      4
    )}`;
  }

  if (
    clean.length >
    2
  ) {
    return `${clean.slice(
      0,
      2
    )}/${clean.slice(
      2
    )}`;
  }

  return clean;
}

// ============================================================
// MOEDA / QUANTIDADE
// ============================================================

function handleCurrencyMask(
  value: string
): string {
  const clean =
    value.replace(
      /\D/g,
      ""
    );

  if (!clean) {
    return "";
  }

  const numberVal =
    parseInt(
      clean,
      10
    ) /
    100;

  return numberVal.toLocaleString(
    "pt-BR",
    {
      minimumFractionDigits:
        2,

      maximumFractionDigits:
        2,
    }
  );
}

function parseCurrency(
  value: string
): number | undefined {
  if (
    !value.trim()
  ) {
    return undefined;
  }

  const parsed =
    Number(
      value
        .replace(
          /\./g,
          ""
        )
        .replace(
          ",",
          "."
        )
    );

  if (
    !Number.isFinite(
      parsed
    ) ||
    parsed <
      0
  ) {
    return undefined;
  }

  return parsed;
}

function parsePositiveNumber(
  value: string
): number | undefined {
  if (
    !value.trim()
  ) {
    return undefined;
  }

  const parsed =
    Number(
      value
    );

  if (
    !Number.isFinite(
      parsed
    ) ||
    parsed <=
      0
  ) {
    return undefined;
  }

  return parsed;
}

// ============================================================
// PAGE
// ============================================================

function NovaRenovacaoContent({scopeGuard}:{scopeGuard:()=>boolean}) {
  const {
    trigger,
  } =
    useHapticFeedback();

  const router =
    useRouter();

  const searchParams =
    useSearchParams();

  const autoSelectMedId =
    searchParams.get(
      "medicamento_id"
    );

  const withdrawalParam=searchParams.get("retirada_id");
  const receiptDocumentId=searchParams.get("receipt_document_id");
  const [confirmReceiptDocument,setConfirmReceiptDocument]=useState(false);
  const acquisitionOrigin = searchParams.get("origin") === "sus" ? "sus" : "comprado";
  const [selectedWithdrawalId,setSelectedWithdrawalId]=useState(withdrawalParam||"");
  const {retiradas}=useRetiradas();
  const rawReturnTo = searchParams.get("return_to");
  const medicationReturnTo = autoSelectMedId
    ? `/saude/medicamentos/detalhes?id=${encodeURIComponent(autoSelectMedId)}`
    : "/saude/renovacao";
  const returnTo = safeReturnTarget(rawReturnTo, medicationReturnTo);

  const {
    run,
    isSubmitting,
  } =
    useSubmitAction();

  const isSubmitLocked =
    useRef(
      false
    );
  const [pendingReceiptId,setPendingReceiptId]=useState<string|null>(null);

  const {
    user,
  } =
    useAuth();

  const {
    activePersonId,
  } =
    useActivePersonId();

  const {
    medicamentos,
  } =
    useMedicamentos();

  const {
    addRenovacao,
    getRenovacao,
    renovacoes,
  } =
    useRenovacoes();

  const {
    farmacias,
  } =
    useFarmacias();

  const {
    medicos,
  } =
    useMedicos();

  const {
    hospitais,
  } =
    useHospitais();

  const {
    locais,
  } =
    useLocais();

  const fileInputRef =
    useRef<HTMLInputElement>(
      null
    );

  const cameraInputRef =
    useRef<HTMLInputElement>(
      null
    );

  // ==========================================================
  // VÍNCULOS
  // ==========================================================

  const [
    medicamentoId,
    setMedicamentoId,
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

  // ==========================================================
  // MODAIS
  // ==========================================================

  const [
    isMedModalOpen,
    setIsMedModalOpen,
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

  // ==========================================================
  // RECEITA / RENOVAÇÃO
  // ==========================================================

  const [
    dataDisplay,
    setDataDisplay,
  ] =
    useState(
      formatDateToDisplay(
        getLocalTodayISO()
      )
    );

  const [
    proximaDisplay,
    setProximaDisplay,
  ] =
    useState(
      ""
    );

  const [
    proximaEditadaManualmente,
    setProximaEditadaManualmente,
  ] =
    useState(
      false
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
      acquisitionOrigin
    );

  const [
    dataAquisicaoDisplay,
    setDataAquisicaoDisplay,
  ] =
    useState(
      formatDateToDisplay(
        getLocalTodayISO()
      )
    );

  const [
    preco,
    setPreco,
  ] =
    useState(
      ""
    );

  /*
   * Não existe quantidade padrão.
   *
   * A quantidade adquirida/retirada precisa ser informada
   * explicitamente pelo usuário.
   */
  const [
    quantidadeAdicionar,
    setQuantidadeAdicionar,
  ] =
    useState(
      ""
    );

  // Obrigatório somente se não existe saldo anterior conhecido.
  // Zero deve ser digitado explicitamente; nunca inferido por ausência.
  const [saldoAnteriorTexto, setSaldoAnteriorTexto] = useState("");
  const [retroStockMode, setRetroStockMode] = useState<"add" | "counted">("add");
  const [currentCountText, setCurrentCountText] = useState("");
  const cycleCountRef=useRef<{id:string;mode:"current"|"initial";snapshot:StockCountSnapshot}|null>(null);

  const [
    lote,
    setLote,
  ] =
    useState(
      ""
    );

  const [fabricante, setFabricante] = useState("");
  const [selectedManufacturerId, setSelectedManufacturerId] = useState<string | null>(null);
  const [selectedHistoryKey,setSelectedHistoryKey]=useState<string|null>(null);
  const [catalogManufacturerProduct, setCatalogManufacturerProduct] = useState<string | null>(null);
  const editManufacturer = (value: string) => {
    const manufacturerChanged=manufacturerComparisonKeyM129(value)!==manufacturerComparisonKeyM129(fabricante);
    if(manufacturerChanged)setAppearanceChoice(null);
    setFabricante(value);
    setSelectedManufacturerId(null);
    setSelectedHistoryKey(null);
    setCatalogManufacturerProduct(null);
    if (manufacturerChanged && packageEvidence?.liquid) {
      setPackageEvidence(null);
      setQuantidadeAdicionar("");
    }
  };
  const [packageEvidence, setPackageEvidence] = useState<PackageEvidenceSS7 | null>(null);
  const [quantityMode,setQuantityMode]=useState<"units"|"packages">("units");
  const [manualDescription, setManualDescription] = useState<string | null>(null);

  const [
    validadeProduto,
    setValidadeProduto,
  ] =
    useState(
      ""
    );

  const [
    dataProximaRetirada,
    setDataProximaRetirada,
  ] =
    useState(
      ""
    );

  const [
    exigeNovaReceita,
    setExigeNovaReceita,
  ] =
    useState(
      false
    );

  // ==========================================================
  // OUTROS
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

  // ==========================================================
  // DERIVADOS
  // ==========================================================

  const selectedMedicamento =
    medicamentos.find(
      (
        item
      ) =>
        item.id ===
        medicamentoId && item.user_id===user?.id && item.person_id===activePersonId
    );

  const receiptWithdrawalChoices=useMemo(()=>receiptWithdrawalChoicesH(retiradas,selectedMedicamento,user?.id,activePersonId),[retiradas,selectedMedicamento,user?.id,activePersonId]);
  const selectedWithdrawalChoice=receiptWithdrawalChoices.find(row=>row.id===selectedWithdrawalId);
  const {documents:receiptDocuments,isLoading:receiptDocumentsLoading}=useDocumentsState(activePersonId || undefined);
  const receiptDocument=receiptDocuments.find(d=>d.id===receiptDocumentId);
  const receiptDocumentValid=Boolean(selectedMedicamento?.user_id===user?.id&&selectedMedicamento?.person_id===activePersonId&&isExplicitPrescriptionDocument(receiptDocument,selectedMedicamento));
  useEffect(()=>setConfirmReceiptDocument(false),[receiptDocumentId,medicamentoId,user?.id,activePersonId]);
  const reference = selectedMedicamento?.catalog_snapshot?.reference as MedicationReference | undefined;
  const product = reference?.commercialIdentity?.currentProduct;
  const catalogManufacturer = selectedMedicamento && reference && product?.manufacturer?.trim() &&
    product.active && product.relationship === "current" && product.confidence === "high" &&
    reference.regulatoryIdentity?.referenceType === "product" &&
    product.id === reference.regulatoryIdentity.productId &&
    reference.sources?.some(source => source.authority === "anvisa" && Boolean(source.verifiedAt)) &&
    catalogReferenceUsableSTB(selectedMedicamento, reference) &&
    catalogPresentationFitSTB(selectedMedicamento, reference) === "match"
      ? product : null;
  const knownManufacturer = recognizedManufacturerM129(fabricante);
  const manufacturerDay=getLocalTodayISO();
  const manufacturerProjection=useMemo(()=>selectedMedicamento?projectManufacturerContinuity(selectedMedicamento,renovacoes,manufacturerDay):null,[selectedMedicamento,renovacoes,manufacturerDay]);
  const previousManufacturers=manufacturerProjection?.manufacturerHistory??[];
  const referenceDay=parseDateToISO(dataAquisicaoDisplay)||manufacturerDay;
  const priorAcquisition=manufacturerProjection?.acquisitions.find(row=>isRecordedManufacturerAcquisition(row,manufacturerDay)&&!!row.data_aquisicao&&row.data_aquisicao<=referenceDay);
  const previousAppearanceManufacturer=priorAcquisition?readManufacturerMetadata(priorAcquisition.observacoes).manufacturer??null:null;
  const manufacturerChanged=describeManufacturerChangeM129(fabricante,previousAppearanceManufacturer).changed;
  const canReviewAppearance=manufacturerChanged&&isManufacturerAppearanceRelevantM129(selectedMedicamento)&&referenceDay>=(manufacturerProjection?.latestAcquisition?.data_aquisicao??referenceDay);
  const [appearanceChoice,setAppearanceChoice]=useState<string|null>(null);
  const appearanceScope=JSON.stringify([user?.id,activePersonId,medicamentoId,manufacturerComparisonKeyM129(fabricante),priorAcquisition?.id,manufacturerComparisonKeyM129(previousAppearanceManufacturer),referenceDay,selectedMedicamento?.formato,selectedMedicamento?.forma_farmaceutica]);
  const appearanceReview=canReviewAppearance&&appearanceChoice===appearanceScope;
  const setAppearanceReview=(enabled:boolean)=>setAppearanceChoice(enabled?appearanceScope:null);

  const manufacturerField = (
    <section aria-label="Fabricante" className="space-y-3 rounded-[22px] border border-surface-border/60 bg-surface p-3.5">
      <ManufacturerFieldM129 label="Laboratório fabricante (opcional)" value={fabricante} onChange={editManufacturer} />
      {catalogManufacturer && catalogManufacturerProduct !== catalogManufacturer.id && (
        <button type="button" className="min-h-11 rounded-xl border border-surface-border px-3 text-left text-xs text-ice"
          onClick={() => { editManufacturer(catalogManufacturer.manufacturer!); setCatalogManufacturerProduct(catalogManufacturer.id); }}>
          Confirmar fabricante da referência após conferir a embalagem: {catalogManufacturer.manufacturer}
        </button>
      )}
      <AcquisitionManufacturerHistory key={JSON.stringify([user?.id,activePersonId,medicamentoId])} items={previousManufacturers} selectedManufacturerId={selectedManufacturerId} selectedHistoryKey={selectedHistoryKey} onSelect={item=>{editManufacturer(item.name);setSelectedManufacturerId(item.manufacturerId);setSelectedHistoryKey(item.key);}}/>
      {manufacturerChanged&&<div className="space-y-3 rounded-2xl border border-surface-border bg-surface-raised/60 p-3"><h3 className="text-sm font-semibold">Mudança em relação à aquisição anterior</h3><div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2"><div className="min-w-0"><ManufacturerBadge manufacturer={previousAppearanceManufacturer}/><p className="mt-1 text-xs text-ink-muted">Referência anterior</p></div><span aria-hidden="true" className="text-ink-muted">→</span><div className="min-w-0"><ManufacturerBadge manufacturer={fabricante}/><p className="mt-1 text-xs text-ink-muted">Nesta aquisição</p></div></div><p className="text-xs text-ink-muted">A aparência atual e o histórico permanecem preservados. A aquisição não confirma início de uso.</p>{canReviewAppearance&&<><button type="button" aria-pressed={appearanceReview} onClick={()=>setAppearanceReview(true)} className={`min-h-11 w-full rounded-xl border px-3 text-sm ${appearanceReview?"border-ice bg-ice/10 text-ice":"border-surface-border"}`}>Personalizar após salvar</button><button type="button" aria-pressed={!appearanceReview} onClick={()=>setAppearanceReview(false)} className="min-h-11 w-full text-xs text-ink-muted">Manter aparência atual</button></>}</div>}
    </section>
  );
  const liquidDraftKey = user?.id && activePersonId && selectedMedicamento?.id
    ? `vault:acquisition-bottle:v1:${JSON.stringify([user.id,activePersonId,selectedMedicamento.id,tipoAquisicao,selectedWithdrawalId || null,selectedMedicamento.estoque_unidade_medida])}`
    : undefined;
  const packageEvidenceScope = useRef<string | undefined>(undefined);
  const evidenceForMedication = packageEvidence?.medicationId === medicamentoId &&
    packageEvidenceScope.current === liquidDraftKey ? packageEvidence : null;
  useEffect(() => {
    if (packageEvidence && packageEvidenceScope.current !== liquidDraftKey) {
      setPackageEvidence(null);
      setQuantidadeAdicionar("");
    }
    const unit=explicitStockUnit(selectedMedicamento?.estoque_unidade_medida);
    if(quantityMode==="packages"&&!["tablet","capsule","ml","drop"].includes(unit??"")){setQuantityMode("units");setQuantidadeAdicionar("");setPackageEvidence(null);}
  }, [liquidDraftKey, packageEvidence, setQuantidadeAdicionar, quantityMode, selectedMedicamento?.estoque_unidade_medida]);
  const suggestedVolume = catalogManufacturer && catalogManufacturer.id === catalogManufacturerProduct && reference
    ? certifiedBottleVolumeSS7(catalogManufacturer.id,reference.presentations ?? []) : null;
  const automaticDescription = evidenceForMedication
    ? describePackageEvidenceSS7(evidenceForMedication, tipoAquisicao === "sus", fabricante, selectedMedicamento?.dosagem)
    : "";
  const description = manualDescription ?? automaticDescription;
  const observacoes = evidenceForMedication ? writePackageEvidenceSS7(description, evidenceForMedication) : description;

  const stockSnapshot = selectedMedicamento ? getClinicalStockSnapshot(selectedMedicamento) : null;
  const saldoAnteriorDesconhecido = stockSnapshot?.state === "unknown";
  const acquisitionDateForReview = parseDateToISO(dataAquisicaoDisplay);
  const isBackdatedAcquisition = Boolean(acquisitionDateForReview && acquisitionDateForReview < getLocalTodayISO());
  // V50: establish a missing count basis at the receipt itself, using the existing
  // atomic count/acquisition path. A known additive balance alone is not proof.
  const needsCountBasis = Boolean(selectedMedicamento && explicitStockUnit(selectedMedicamento.estoque_unidade_medida) && !cycleIdentity(selectedMedicamento.estoque_ciclo_id) && !saldoAnteriorDesconhecido && stockSnapshot?.registeredQuantity != null);
  const offerCountReview = isBackdatedAcquisition || needsCountBasis;
  const useCurrentCount = offerCountReview && retroStockMode === "counted";
  const receivedCount = parsePositiveNumber(quantidadeAdicionar);
  // A single live projection drives validation, quantity feedback and the preview.
  // A physical count remains independent of the nominal quantity received.
  const quantityValidationError = acquisitionQuantityValidationSS7({mode:quantityMode,evidence:evidenceForMedication,notes:observacoes,medicationId:medicamentoId,quantity:receivedCount,stockUnit:selectedMedicamento?.estoque_unidade_medida||""});
  const visibleQuantityError = errors.quantidadeAdicionar ? quantityValidationError : undefined;
  const suggestedCurrentCount = !isBackdatedAcquisition && needsCountBasis && stockSnapshot?.registeredQuantity != null && stockSnapshot.registeredQuantity >= 0 && receivedCount !== undefined && Number.isFinite(stockSnapshot.registeredQuantity + receivedCount) ? stockSnapshot.registeredQuantity + receivedCount : null;
  const countMedicationRef=useRef(medicamentoId);
  useEffect(()=>{if(countMedicationRef.current!==medicamentoId){countMedicationRef.current=medicamentoId;cycleCountRef.current=null;setCurrentCountText("");setSaldoAnteriorTexto("");setRetroStockMode("add");}},[medicamentoId]);

  const selectedFarmacia =
    farmacias.find(
      (
        item
      ) =>
        item.id ===
        farmaciaId
    );

  const selectedMedico =
    medicos.find(
      (
        item
      ) =>
        item.id ===
        medicoId
    );

  const selectedHospital =
    hospitais.find(
      (
        item
      ) =>
        item.id ===
        hospitalId
    );

  const selectedLocal =
    locais.find(
      (
        item
      ) =>
        item.id ===
        localId
    );

  /*
   * O hook continua responsável pela inteligência de preço.
   *
   * A validade da receita é canônica no health-insights.ts.
   */
  const {
    analisePreco,
  } =
    useRenovacaoInteligente(
      medicamentoId,
      farmaciaId,
      preco,
      quantidadeAdicionar
    );

  const theme =
    getClinicalTheme(
      selectedMedicamento
        ?.nome ||
        "Nova aquisição"
    );

  const dataPrescricaoISO =
    dataDisplay.length ===
      10
      ? parseDateToISO(
          dataDisplay
        )
      : "";

  const validadeCanonica =
    dataPrescricaoISO
      ? analisarValidadeReceita(
          dataPrescricaoISO,
          selectedMedicamento
            ?.tipo_receita ||
            "comum"
        )
      : null;

  // ==========================================================
  // VALIDADE CANÔNICA
  // ==========================================================

  const recalcularProximaData =
    (
      dataAtual:
        string,
      ignorarEdicaoManual:
        boolean = false,
      tipoReceita =
        selectedMedicamento
          ?.tipo_receita ||
        "comum"
    ) => {
      if (
        proximaEditadaManualmente &&
        !ignorarEdicaoManual
      ) {
        return;
      }

      if (
        dataAtual.length !==
        10
      ) {
        setProximaDisplay(
          ""
        );

        return;
      }

      const currentISO =
        parseDateToISO(
          dataAtual
        );

      if (
        !currentISO
      ) {
        setProximaDisplay(
          ""
        );

        return;
      }

      const proxISO =
        calcularDataValidadeReceita(
          currentISO,
          tipoReceita
        );

      setProximaDisplay(
        proxISO
          ? formatDateToDisplay(
              proxISO
            )
          : ""
      );
    };

  // ==========================================================
  // SELEÇÃO DO MEDICAMENTO
  // ==========================================================

  const receiptPrefill=useRef("");
  useEffect(()=>{
    if(!withdrawalParam || receiptPrefill.current===withdrawalParam)return;
    const r=retiradas.find(x=>x.id===withdrawalParam&&x.medicamento_id===medicamentoId);
    if(!r)return;
    receiptPrefill.current=withdrawalParam;
    setSelectedWithdrawalId(withdrawalParam);
    if(r.tipo==="sus")setTipoAquisicao("sus");
    if(r.farmacia_id)setFarmaciaId(r.farmacia_id);
    if(r.quantidade_prevista && r.quantidade_prevista>0)setQuantidadeAdicionar(String(r.quantidade_prevista));
  },[withdrawalParam,medicamentoId,retiradas]);

  const handleSelectMedicamento =
    (
      item:
        Medicamento
    ) => {
      trigger(
        "vibrate"
      );

      if (medicamentoId && medicamentoId !== item.id) {
        setQuantidadeAdicionar("");
        setQuantityMode("units");
        setAppearanceChoice(null);
        setPackageEvidence(null);
        editManufacturer("");
      }
      setMedicamentoId(
        item.id!
      );
      setSelectedWithdrawalId(withdrawalParam && item.id===autoSelectMedId ? withdrawalParam : "");

      setIsMedModalOpen(
        false
      );

      // Vínculo clínico do evento deve ser declarado.
      // Não herdamos silenciosamente o médico do cadastro.
      setMedicoId(
        ""
      );

      setMedicoNome(
        ""
      );

      if (
        item.farmacia_id
      ) {
        setFarmaciaId(
          item.farmacia_id
        );

        const farmaciaEncontrada =
          farmacias.find(
            (
              farmacia
            ) =>
              farmacia.id ===
              item.farmacia_id
          );

        setFarmaciaNome(
          farmaciaEncontrada
            ?.nome ||
            item.farmacia ||
            ""
        );
      } else {
        setFarmaciaId(
          ""
        );

        setFarmaciaNome(
          item.farmacia ||
            ""
        );
      }

      setProximaEditadaManualmente(
        false
      );

      recalcularProximaData(
        dataDisplay,
        true,
        item.tipo_receita ||
          "comum"
      );
    };

  useEffect(
    () => {
      if (
        !autoSelectMedId ||
        medicamentoId ||
        medicamentos.length ===
          0
      ) {
        return;
      }

      const med =
        medicamentos.find(
          (
            item
          ) =>
            item.id ===
            autoSelectMedId && item.user_id===user?.id && item.person_id===activePersonId
        );

      if (
        med
      ) {
        handleSelectMedicamento(
          med
        );
      }
    },
    [
      autoSelectMedId,
      medicamentos,
      medicamentoId,
      user?.id,
      activePersonId,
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
  // DATA
  // ==========================================================

  const handleDataChange =
    (
      value:
        string
    ) => {
      const masked =
        handleDateMask(
          value
        );

      setDataDisplay(
        masked
      );

      recalcularProximaData(
        masked
      );
    };

  // ==========================================================
  // ANEXO
  // ==========================================================

  const setSelectedFile =
    (
      file:
        File,
      nameOverride?:
        string
    ) => {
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
          nameOverride ||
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

      if (
        file
      ) {
        setSelectedFile(
          file
        );
      }

      event.target.value =
        "";
    };

  const handleCameraCapture =
    (
      event:
        React.ChangeEvent<HTMLInputElement>
    ) => {
      const file =
        event.target.files?.[
          0
        ];

      if (
        file
      ) {
        setSelectedFile(
          file,
          `renovacao_${Date.now()}.jpg`
        );
      }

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

      trigger(
        "vibrate"
      );
    };

  // ==========================================================
  // VALIDAÇÃO
  // ==========================================================

  const validate =
    (): boolean => {
      const newErrors:
        Record<
          string,
          string
        > = {};

      if (
        !activePersonId
      ) {
        newErrors.person =
          "Pessoa ativa não identificada.";
      }

      if (
        !medicamentoId || !selectedMedicamento
      ) {
        newErrors.medicamentoId =
          "Selecione o medicamento";
      }

      const dataAquisicaoISO =
        parseDateToISO(
          dataAquisicaoDisplay
        );

      if (
        !dataAquisicaoISO
      ) {
        newErrors.dataAquisicao =
          tipoAquisicao ===
            "sus"
            ? "Data da retirada inválida"
            : "Data da compra inválida";
      }

      if(selectedWithdrawalId && tipoAquisicao!=="sus")newErrors.withdrawal="Revise a retirada vinculada antes de registrar uma aquisição particular.";
      else if(selectedWithdrawalId&&!selectedWithdrawalChoice)newErrors.withdrawal="A retirada selecionada não está disponível neste contexto. Confira o vínculo ou registre separadamente.";
      if(receiptDocumentId && (!receiptDocumentValid||!confirmReceiptDocument||selectedWithdrawalId||!prescriptionDay(receiptDocument?.metadata?.prescription_date)||!dataAquisicaoISO||dataAquisicaoISO<prescriptionDay(receiptDocument?.metadata?.prescription_date)!)) newErrors.receiptDocument="Confira o documento, a data do recebimento e confirme o vínculo sem outro compromisso selecionado.";
      if (dataAquisicaoISO && dataAquisicaoISO > getLocalTodayISO()) {
        newErrors.dataAquisicao = "Data futura é planejamento. Agende uma retirada; não registre como recebida.";
      }

      if (useCurrentCount) {
        const rawCount = currentCountText.trim().replace(",", ".");
        const current = rawCount ? Number(rawCount) : NaN;
        if (!Number.isFinite(current) || current < 0) newErrors.currentCount = "Informe o saldo realmente contado hoje (inclusive zero, quando confirmado).";
      }
      if (saldoAnteriorDesconhecido && !useCurrentCount) {
        const raw = saldoAnteriorTexto.trim().replace(",", ".");
        const n = raw ? Number(raw) : NaN;
        if (!Number.isFinite(n) || n < 0) {
          newErrors.saldoAnterior = "Confirme o saldo anterior (digite 0 quando era realmente zero).";
        }
      }

      if (
        validadeProduto &&
        !parseDateToISO(
          validadeProduto
        )
      ) {
        newErrors.validadeProduto =
          "Data inválida";
      }

      if (
        tipoAquisicao ===
          "sus" &&
        dataProximaRetirada &&
        !parseDateToISO(
          dataProximaRetirada
        )
      ) {
        newErrors.dataProximaRetirada =
          "Data inválida";
      }

      if (quantityValidationError) newErrors.quantidadeAdicionar = quantityValidationError;

      if (
        tipoAquisicao ===
          "comprado" &&
        preco.trim() &&
        parseCurrency(
          preco
        ) ===
          undefined
      ) {
        newErrors.preco =
          "Preço inválido";
      }

      setErrors(
        newErrors
      );

      if (
        Object.keys(
          newErrors
        ).length >
        0
      ) {
        trigger(
          "error"
        );
      }

      return (
        Object.keys(
          newErrors
        ).length ===
        0
      );
    };

  // ==========================================================
  // SUBMIT
  // ==========================================================

  const handleSubmit =
    () => {
      trigger(
        "vibrate"
      );

      if (
        isSubmitLocked.current ||
        isSubmitting || pendingReceiptId || !scopeGuard()
      ) {
        return;
      }

      if (
        !validate()
      ) {
        return;
      }

      isSubmitLocked.current =
        true;

      let createdAcquisitionId:string|undefined;
      let manufacturerMatches=false;
      run(
        async () => {
          if (
            !activePersonId || !user?.id || !scopeGuard()
          ) {
            throw new Error(
              "Pessoa ativa não identificada."
            );
          }

          if (
            !medicamentoId
          ) {
            throw new Error(
              "Medicamento não identificado."
            );
          }

          const dataAquisicaoISO =
            parseDateToISO(
              dataAquisicaoDisplay
            );

          if (
            !dataAquisicaoISO
          ) {
            throw new Error(
              tipoAquisicao ===
                "sus"
                ? "Data da retirada inválida."
                : "Data da compra inválida."
            );
          }

          // Aquisição não calcula validade nem próxima renovação.
          const dataProximaRetiradaISO =
            tipoAquisicao ===
              "sus" &&
            dataProximaRetirada
              ? parseDateToISO(
                  dataProximaRetirada
                ) ||
                undefined
              : undefined;

          const validadeProdutoISO =
            validadeProduto
              ? parseDateToISO(
                  validadeProduto
                ) ||
                undefined
              : undefined;

          const precoNumerico =
            tipoAquisicao ===
              "comprado"
              ? parseCurrency(
                  preco
                )
              : undefined;

          const quantidadeNum =
            parsePositiveNumber(
              quantidadeAdicionar
            );

          let uploadedStorageUrl:
            string | undefined;
          let submittedManufacturerId:string|undefined;

          try {
            // ==================================================
            // 1. ANEXO
            //
            // Upload remoto fica fora da transaction IndexedDB.
            // Se a operação de domínio falhar depois, o arquivo
            // recém-enviado é removido no catch.
            // ==================================================

            if (
              localFile
            ) {
              if (
                !user
              ) {
                throw new Error(
                  "É necessário estar autenticado para enviar o anexo."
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
                  "Não foi possível enviar o anexo da aquisição."
                );
              }

              uploadedStorageUrl =
                url;
            }

            // ==================================================
            // 2. OPERAÇÃO DE DOMÍNIO
            //
            // O repository é responsável atomicamente por:
            //
            // - criar o evento histórico de renovação;
            // - validar person ownership;
            // - atualizar estado atual do medicamento;
            // - incrementar estoque somente quando quantidade
            //   explícita for conhecida;
            // - enfileirar renovação;
            // - enfileirar medicamento;
            // - iniciar sync somente após commit local.
            //
            // A página NÃO atualiza mais medicamento diretamente.
            // ==================================================

            if(!scopeGuard())throw Error("Pessoa ou conta alterada. Reabra a aquisição.");
            const requestedManufacturerId=selectedManufacturerId ?? (knownManufacturer
                    ? `catalogo:${manufacturerKeyM129(knownManufacturer.label)}`
                    : fabricante.trim() ? `declarado:${crypto.randomUUID()}` : undefined);
            submittedManufacturerId=requestedManufacturerId;
            createdAcquisitionId=await addRenovacao(
              {
                medicamento_id:
                  medicamentoId,

                // Aquisição não herda silenciosamente a receita atual.
                document_id:
                  receiptDocumentId || undefined,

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

                data_proxima_retirada:
                  dataProximaRetiradaISO,

                /*
                 * Informação declarada no evento atual.
                 *
                 * O Vault não interpreta este campo como
                 * prescrição ou regra médica.
                 */
                exige_nova_receita:
                  tipoAquisicao ===
                    "sus"
                    ? exigeNovaReceita
                    : undefined,

                quantidade:
                  quantidadeNum,

                preco:
                  precoNumerico,

                lote:
                  lote.trim() ||
                  undefined,

                validade_produto:
                  validadeProdutoISO,

                // Campo histórico obrigatório recebe a data do evento.
                // O repository não a aplica como receita em somenteAquisicao.
                data:
                  dataAquisicaoISO,

                data_aquisicao:
                  dataAquisicaoISO,

                anexo_url:
                  uploadedStorageUrl,

                observacoes: attachManufacturerMetadata(observacoes, {
                  manufacturer: fabricante,
                  manufacturerId: requestedManufacturerId,
                  catalogProductId: catalogManufacturer?.id === catalogManufacturerProduct ? catalogManufacturerProduct ?? undefined : undefined,
                }),
              },
              {
                somenteAquisicao: true,
                preservarOrigemPontual: tipoAquisicao==="comprado"&&!selectedWithdrawalId,
                captureManufacturerAppearance: Boolean(fabricante.trim()),
                prescriptionDocumentId: receiptDocumentId || undefined,
                retiradaId: selectedWithdrawalId || undefined,
                ...(useCurrentCount
                  ? { countedCurrentStock: Number(currentCountText.trim().replace(",", ".")),
                      expectedCurrentStock: stockSnapshot?.registeredQuantity ?? null,
                      expectedStockCycleSnapshot: cycleCountRef.current?.id===medicamentoId&&cycleCountRef.current.mode==="current"?cycleCountRef.current.snapshot:undefined }
                  : saldoAnteriorDesconhecido
                    ? { initialStockQuantity: Number(saldoAnteriorTexto.trim().replace(",", ".")), expectedStockCycleSnapshot:cycleCountRef.current?.id===medicamentoId&&cycleCountRef.current.mode==="initial"?cycleCountRef.current.snapshot:undefined }
                    : {}),
              }
            );
            // Keep the returned identity even if the subsequent readback is interrupted.
            if(createdAcquisitionId)setPendingReceiptId(createdAcquisitionId);
            if (liquidDraftKey) {
              try { sessionStorage.removeItem(liquidDraftKey); } catch { /* The acquisition is already saved. */ }
            }
          } catch (
            error
          ) {
            /*
             * Não existe mais rollback manual da Renovacao.
             *
             * A criação da renovação + alteração do medicamento +
             * filas de sincronização pertencem à mesma transaction
             * no repository.
             *
             * Portanto, se essa operação falhar, o Dexie desfaz
             * todo o bloco automaticamente.
             *
             * O único recurso externo à transaction é o arquivo
             * enviado ao Storage. Esse sim precisa de compensação.
             */
            if (
              uploadedStorageUrl
            ) {
              try {
                await deleteFile(
                  uploadedStorageUrl
                );
              } catch (
                cleanupError
              ) {
                console.error(
                  "[NovaRenovacao] Falha ao limpar anexo órfão:",
                  cleanupError
                );
              }
            }

            throw error;
          }

          // Outside the upload/transaction catch: a returned receipt is not rolled back
          // by a failed UI read. Never suggest creating another receipt in that case.
          if(!createdAcquisitionId||!scopeGuard())throw Error("Aquisição sem confirmação local. Confira o histórico antes de registrar novamente.");
          const persisted=await getRenovacao(createdAcquisitionId);
          const confirmation=acquisitionReceiptReadback(persisted,{id:createdAcquisitionId,userId:user.id,personId:activePersonId,medicationId:medicamentoId,date:dataAquisicaoISO,quantity:quantidadeNum,kind:tipoAquisicao,manufacturer:fabricante,manufacturerId:submittedManufacturerId,today:getLocalTodayISO(),logistics:{farmacia_id:farmaciaId||undefined,local_id:localId||undefined,hospital_id:hospitalId||undefined,medico_id:medicoId||undefined,document_id:receiptDocumentId||undefined,preco:precoNumerico,lote:lote.trim()||undefined,validade_produto:validadeProdutoISO,anexo_url:uploadedStorageUrl,data_proxima_retirada:dataProximaRetiradaISO,exige_nova_receita:tipoAquisicao==="sus"?exigeNovaReceita:undefined}});
          if(!confirmation.verified)throw Error("Aquisição sem confirmação local. Confira o histórico antes de registrar novamente.");
          manufacturerMatches=confirmation.manufacturerMatches;
          if(uploadedStorageUrl&&persisted?.anexo_url!==uploadedStorageUrl){try{await deleteFile(uploadedStorageUrl);}catch{/* No deletion of the persisted receipt or its attachment. */}}
          if (
            attachment?.url?.startsWith(
              "blob:"
            )
          ) {
            URL.revokeObjectURL(
              attachment.url
            );
          }
        },
        {
          shouldPresentOutcome:scopeGuard,
          successMessage:
            "Aquisição conferida neste aparelho. A sincronização pode ser acompanhada em Mais.",

          errorMessage:
            "Erro ao registrar aquisição",

          successUrl: () => {
            if(!createdAcquisitionId)return returnTo;
            const continuation={acquisitionId:createdAcquisitionId,medicationId:medicamentoId,origin:returnTo,stockMode:isBackdatedAcquisition?(useCurrentCount?"counted" as const:"added" as const):undefined,manufacturerReview:!manufacturerMatches};
            return appearanceReview&&manufacturerMatches?acquisitionAppearanceHref(continuation):acquisitionResultHref(continuation);
          },
        }
      ).finally(
        () => {
          isSubmitLocked.current =
            false;
        }
      );
    };

  // ==========================================================
  // VALIDADE DERIVADA
  // ==========================================================

  const proximaISOAtual =
    proximaDisplay.length ===
      10
      ? parseDateToISO(
          proximaDisplay
        )
      : "";

  /*
   * Se a data permanece automática, usamos diretamente a
   * análise canônica produzida pelo cérebro.
   *
   * Se houve edição manual, calculamos somente a distância até
   * a data explicitamente informada.
   */
  const calcDiasVencimento =
    proximaEditadaManualmente
      ? proximaISOAtual
        ? getDaysUntil(
            proximaISOAtual
          )
        : null
      : validadeCanonica
          ?.diasRestantes ??
        null;

  // SS7: manual quantity editing invalidates an earlier box confirmation.
  function updateQuantitySS7(value: string) {
    setQuantidadeAdicionar(value);
    setPackageEvidence(null);
  }
  const stockUnit=explicitStockUnit(selectedMedicamento?.estoque_unidade_medida);
  const packagesAvailable=stockUnit==="tablet"||stockUnit==="capsule"||stockUnit==="ml"||stockUnit==="drop";
  const preview=acquisitionStockPreview({registered:stockSnapshot?.registeredQuantity??null,received:receivedCount,mode:useCurrentCount?"counted":"add",initial:saldoAnteriorTexto,counted:currentCountText,unitKnown:!!stockUnit});
  const displayStock=(value:number|null)=>value===null?"A conferir":value.toLocaleString("pt-BR",{maximumFractionDigits:6})+" "+(selectedMedicamento?.estoque_unidade_medida??"");
  const selectQuantityMode=(mode:"units"|"packages")=>{if(mode===quantityMode)return;setQuantityMode(mode);setQuantidadeAdicionar("");setPackageEvidence(null);};

  // ==========================================================
  // RENDER
  // ==========================================================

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

        <input
          ref={
            cameraInputRef
          }
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={
            handleCameraCapture
          }
        />

        {/* ====================================================
            HEADER
            ==================================================== */}

        <header className="sticky top-0 z-20 border-b border-surface-border/30 bg-void/82 px-5 pb-4 header-safe-top backdrop-blur-xl">
          <div className="flex items-center gap-3">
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
              className="flex h-11 w-11 items-center justify-center rounded-full border border-surface-border/50 bg-surface-raised transition-all active:scale-95"
              aria-label="Voltar"
            >
              <ArrowLeft
                size={
                  18
                }
                className="text-ink-primary"
              />
            </button>

            <div className="min-w-0">
              <h1 className="mt-1 font-display text-xl font-semibold text-ink-primary">
                Repor estoque · registrar recebimento
              </h1>
            </div>
          </div>
        </header>

        <section className="mx-auto max-w-3xl space-y-5 px-4 pt-5 pb-28 sm:px-5 sm:pt-6">
          <p className="rounded-xl border border-ice/20 bg-ice/[0.06] px-3 py-2 text-xs leading-relaxed text-ink-secondary">Esta tela registra uma compra ou retirada que <strong>já aconteceu</strong>. Para uma data futura, use Agendar retirada/ida à farmácia; planejamento nunca adiciona estoque.</p>
          {receiptDocumentId&&<div className="rounded-xl border border-surface-border bg-surface p-3 text-xs text-ink-secondary" aria-label="Receita vinculada">{receiptDocumentsLoading?"Conferindo documento…":receiptDocumentValid?<><p className="font-semibold text-ink-primary">{receiptDocument?.title || "Receita registrada"}</p><label className="mt-2 flex min-h-11 items-center gap-2"><input type="checkbox" checked={confirmReceiptDocument} onChange={e=>setConfirmReceiptDocument(e.target.checked)}/> Confirmo que esta aquisição já realizada está vinculada a esta receita.</label><p>O vínculo não comprova saldo reutilizável nem altera a receita atual.</p></>:<p>Documento incompatível ou indisponível para este medicamento e pessoa.</p>}{errors.receiptDocument&&<p role="alert" className="mt-1 text-coral">{errors.receiptDocument}</p>}</div>}
          {/* ==================================================
              IDENTIDADE
              ================================================== */}

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            className={`rounded-[28px] border bg-surface p-5 shadow-sm transition-all duration-300 ${theme.borderClass}`}
            style={{
              borderLeft:
                `6px solid ${theme.hex}`,
            }}
          >
            <div className="flex items-center gap-4">
              <div
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border transition-colors duration-300 ${theme.bgClass} ${theme.textClass} ${theme.borderClass}`}
              >
                {selectedMedicamento ? <MedicationFormatIcon formato={selectedMedicamento.formato} cores={selectedMedicamento.cores} size={24} /> : <Receipt size={24} />}
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className={`font-mono text-xs font-bold uppercase tracking-wider ${theme.textClass}`}
                >
                  AQUISIÇÃO
                </p>

                <h2 className="mt-0.5 line-clamp-2 font-display text-base font-semibold text-ink-primary">
                  {selectedMedicamento
                    ? selectedMedicamento.nome
                    : "Aguardando seleção..."}
                </h2>
                {selectedMedicamento?.dosagem ? <p className="mt-1 text-xs text-ink-muted">{selectedMedicamento.dosagem}</p> : null}
                {selectedMedicamento && !autoSelectMedId && <button type="button" className="mt-2 text-[11px] font-semibold text-ice" onClick={() => setIsMedModalOpen(true)}>Trocar medicamento</button>}
                {selectedMedicamento?.data_receita ? <p className="mt-1 text-xs text-ink-muted">Data da receita no cadastro: {formatDateToDisplay(selectedMedicamento.data_receita)} · referência do medicamento</p> : null}
              </div>
            </div>
          </motion.div>

          {/* ==================================================
              MEDICAMENTO
              ================================================== */}

          {!selectedMedicamento && (
          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <label className="mb-1.5 block text-sm font-medium text-ink-primary">
              Medicamento Vinculado{" "}
              <span className="text-coral">
                *
              </span>
            </label>

            <button
              type="button"
              onClick={
                () => {
                  trigger(
                    "vibrate"
                  );

                  setIsMedModalOpen(
                    true
                  );
                }
              }
              className={`flex w-full items-center justify-between rounded-2xl border bg-surface-raised px-4 py-3 text-left text-ink-primary ${
                errors.medicamentoId
                  ? "border-coral/50"
                  : "border-surface-border/50"
              }`}
            >
              <span className="truncate">
                Selecionar medicamento
              </span>
            </button>

            {errors.medicamentoId && (
              <p className="mt-1 text-xs text-coral">
                {
                  errors.medicamentoId
                }
              </p>
            )}
          </motion.div>

          )}

          {/* VAULT_ACQUISITION_ONLY_V93
              Receita, validade e planejamento vivem em nova-receita. */}
          <MedicationEventBoundary mode="acquisition"/>

          {/* ==================================================
              AQUISIÇÃO
              ================================================== */}

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            transition={{
              delay:
                0.06,
            }}
            className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <p className="mb-3 text-sm font-medium text-ink-primary">
              Forma de Aquisição
            </p>

            <div className="grid grid-cols-2 gap-2">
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
                className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium transition-all active:scale-95 ${
                  tipoAquisicao ===
                  "comprado"
                    ? "border-ice bg-ice/12 text-ice"
                    : "border-surface-border/50 bg-surface-raised text-ink-muted"
                }`}
              >
                <Store
                  size={
                    16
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
                  }
                }
                className={`flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-medium transition-all active:scale-95 ${
                  tipoAquisicao ===
                  "sus"
                    ? "border-emerald-500 bg-emerald-500/12 text-emerald-400"
                    : "border-surface-border/50 bg-surface-raised text-ink-muted"
                }`}
              >
                <Receipt
                  size={
                    16
                  }
                />

                SUS / Governo
              </button>
              {selectedMedicamento?.id && (
                <div className="col-span-2 rounded-xl border border-ice/20 bg-ice/5 px-3 py-2 text-xs text-ink-muted">
                  Ainda não comprou/retirou? <button type="button" className="min-h-10 font-semibold text-ice underline underline-offset-2" onClick={() => router.push(medicationScheduleSupplyHref(selectedMedicamento.id!, tipoAquisicao === "sus" ? "sus" : "farmacia", returnTo))}>
                    {tipoAquisicao === "sus" ? "Agendar retirada SUS" : "Agendar ida à farmácia"}
                  </button>. O agendamento não altera o saldo.
                </div>
              )}
            </div>
            {tipoAquisicao==="comprado"&&!selectedWithdrawalId&&<p className="mt-3 text-xs leading-relaxed text-ink-muted">Esta compra é um registro independente. O fornecimento habitual e os compromissos existentes serão mantidos.</p>}
            {selectedWithdrawalId&&<section aria-label="Retirada vinculada" className="mt-3 space-y-2 rounded-xl border border-surface-border bg-surface-raised p-3 text-xs">
              <p className="font-semibold">Retirada vinculada</p>
              <p className="text-ink-muted">{selectedWithdrawalChoice?.label??"Vínculo a revisar"}</p>
              {tipoAquisicao!=="sus"&&<p role="alert" className="text-amber-300">Esta retirada não pode ser concluída por uma compra particular. Revise também a farmácia, a quantidade e os demais dados preenchidos.</p>}
              {errors.withdrawal&&<p role="alert" className="text-coral">{errors.withdrawal}</p>}
              <div className="flex flex-wrap gap-2">
                {tipoAquisicao!=="sus"&&<button type="button" className="min-h-11 font-semibold text-ice" onClick={()=>setTipoAquisicao("sus")}>Revisar retirada</button>}
                <button type="button" className="min-h-11 font-semibold text-ice" onClick={()=>setSelectedWithdrawalId("")}>Registrar separadamente</button>
              </div>
            </section>}
          </motion.div>

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            transition={{
              delay:
                0.065,
            }}
            className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <div className="mb-3 flex items-center gap-2">
              <Calendar
                size={
                  16
                }
                className={
                  tipoAquisicao ===
                    "sus"
                    ? "text-emerald-400"
                    : "text-ice"
                }
              />

              <div>
                <h3 className="text-sm font-semibold text-ink-primary">
                  {tipoAquisicao ===
                  "sus"
                    ? "Data da retirada"
                    : "Data da compra"}
                </h3>

                <p className="mt-0.5 text-xs text-ink-muted">
                  Esta é a data usada no histórico de aquisições e no financeiro do Vault.
                </p>
              </div>
            </div>

            <div className="relative">
              <Calendar
                size={
                  16
                }
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
              />

              <input
                type="text"
                placeholder="DD/MM/AAAA"
                value={
                  dataAquisicaoDisplay
                }
                onChange={
                  (
                    event
                  ) =>
                    setDataAquisicaoDisplay(
                      handleDateMask(
                        event.target.value
                      )
                    )
                }
                maxLength={
                  10
                }
                inputMode="numeric"
                className={`w-full rounded-2xl border bg-surface-raised py-3 pl-9 pr-4 font-mono text-sm text-ink-primary outline-none ${
                  errors.dataAquisicao
                    ? "border-coral/50"
                    : tipoAquisicao ===
                        "sus"
                      ? "border-surface-border/50 focus:border-emerald-500/50"
                      : "border-surface-border/50 focus:border-ice/50"
                }`}
              />
            </div>

            {errors.dataAquisicao && (
              <p className="mt-1 text-xs text-coral">
                {
                  errors.dataAquisicao
                }
              </p>
            )}
          </motion.div>

          {/* ==================================================
              COMPRA
              ================================================== */}

          {tipoAquisicao ===
          "comprado" ? (
            <motion.div
              variants={
                fadeUp
              }
              initial="initial"
              animate="animate"
              transition={{
                delay:
                  0.07,
              }}
              className="space-y-4 rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
            >
              <div className="mb-2 flex items-center gap-2">
                <Store
                  size={
                    16
                  }
                  className="text-ice"
                />

                <h3 className="text-sm font-semibold text-ink-primary">
                  Dados da Compra
                </h3>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-sm font-medium text-ink-primary">
                    Farmácia
                  </label>

                  {farmaciaId && (
                    <button
                      type="button"
                      onClick={
                        () => {
                          trigger(
                            "vibrate"
                          );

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
                  className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-left"
                >
                  <span className="truncate font-medium text-ink-primary">
                    {selectedFarmacia
                      ?.nome ||
                      farmaciaNome ||
                      "Onde comprou?"}
                  </span>

                  <span className="text-xs font-bold text-ice">
                    Selecionar
                  </span>
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-primary">
                  Valor total da compra (R$)
                </label>

                <div className="relative">
                  <DollarSign
                    size={
                      16
                    }
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-emerald-400"
                  />

                  <input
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
                            event.target.value
                          )
                        )
                    }
                    className={`w-full rounded-2xl border bg-surface-raised py-3 pl-9 pr-4 font-mono text-sm text-ink-primary outline-none focus:border-ice/50 ${
                      errors.preco
                        ? "border-coral/50"
                        : "border-surface-border/50"
                    }`}
                  />
                </div>

                {errors.preco && (
                  <p className="mt-1 text-xs text-coral">
                    {
                      errors.preco
                    }
                  </p>
                )}

                <p className="mt-1.5 text-xs text-ink-muted">
                  Informe o valor total pago nesta compra. A quantidade adquirida é registrada separadamente e não multiplica este valor.
                </p>

                {analisePreco && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs">
                    {analisePreco.diff >
                    0 ? (
                      <>
                        <TrendingDown
                          size={
                            14
                          }
                          className="text-emerald-400"
                        />

                        <span className="text-emerald-400">
                          R${" "}
                          {analisePreco.diff
                            .toFixed(
                              2
                            )
                            .replace(
                              ".",
                              ","
                            )}{" "}
                          mais barato que a compra anterior para a mesma quantidade
                          {analisePreco.farmaciaAnteriorName
                            ? ` em ${analisePreco.farmaciaAnteriorName}`
                            : ""}
                          .
                        </span>
                      </>
                    ) : analisePreco.diff <
                      0 ? (
                      <>
                        <TrendingUp
                          size={
                            14
                          }
                          className="text-coral"
                        />

                        <span className="text-coral">
                          R${" "}
                          {Math.abs(
                            analisePreco.diff
                          )
                            .toFixed(
                              2
                            )
                            .replace(
                              ".",
                              ","
                            )}{" "}
                          mais caro que a compra anterior para a mesma quantidade
                          {analisePreco.farmaciaAnteriorName
                            ? ` em ${analisePreco.farmaciaAnteriorName}`
                            : ""}
                          .
                        </span>
                      </>
                    ) : (
                      <>
                        <Minus
                          size={
                            14
                          }
                          className="text-ink-muted"
                        />

                        <span className="text-ink-muted">
                          Mesmo custo proporcional da compra anterior.
                        </span>
                      </>
                    )}
                  </div>
                )}
              </div>




            </motion.div>
          ) : (
            <motion.div
              variants={
                fadeUp
              }
              initial="initial"
              animate="animate"
              transition={{
                delay:
                  0.07,
              }}
              className="space-y-4 rounded-[28px] border border-emerald-500/30 bg-emerald-500/5 p-4 shadow-sm"
            >
              <div className="mb-2 flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
                  <Check
                    size={
                      16
                    }
                  />
                </div>

                <h3 className="text-sm font-semibold text-emerald-400">
                  Retirada SUS / Governo
                </h3>
              </div>

              <div className="space-y-2"><label className="block text-xs font-semibold text-ink-primary" htmlFor="receipt-withdrawal">Concluir uma retirada junto com este recebimento</label><HealthRelationPicker title="Selecionar retirada" compact searchable={receiptWithdrawalChoices.length>5} renderIcon={choiceId=>choiceId&&selectedMedicamento?<MedicationFormatIcon formato={selectedMedicamento.formato} cores={selectedMedicamento.cores} size={24}/>:<Calendar size={19} className="text-ink-muted"/>} id="receipt-withdrawal" value={selectedWithdrawalId} onValueChange={e=>setSelectedWithdrawalId(e)} className="min-h-[44px] w-full rounded-xl border border-surface-border bg-surface-raised px-3 py-2 text-xs text-ink-primary"><option value="">Recebimento sem agendamento vinculado</option>{receiptWithdrawalChoices.map(r=><option key={r.id} value={r.id}>{r.label}</option>)}</HealthRelationPicker><p className="text-xs leading-relaxed text-ink-muted">O estoque será atualizado e esta retirada será concluída no mesmo registro. Se você já registrou o estoque, vincule a aquisição existente no detalhe da retirada.</p></div>
              <p className="rounded-2xl border border-emerald-400/15 bg-emerald-400/5 p-3 text-xs leading-relaxed text-ink-muted">LME, autorização e documentos ficam no fornecimento deste medicamento. Depois de salvar, abra “Fornecimento e documentos” no detalhe desta aquisição, inclusive para uma retirada já realizada.</p>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-sm font-medium text-ink-primary">
                    Posto / Farmácia Pública
                  </label>

                  {farmaciaId && (
                    <button
                      type="button"
                      onClick={
                        () => {
                          trigger(
                            "vibrate"
                          );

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
                  className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-left"
                >
                  <span className="truncate font-medium text-ink-primary">
                    {selectedFarmacia
                      ?.nome ||
                      farmaciaNome ||
                      "Onde retirou?"}
                  </span>

                  <span className="text-xs font-bold text-ice">
                    Selecionar
                  </span>
                </button>
              </div>



              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-primary">
                  Próxima data informada para retorno
                </label>

                <div className="relative">
                  <Calendar
                    size={
                      16
                    }
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                  />

                  <input
                    type="text"
                    placeholder="DD/MM/AAAA"
                    value={
                      dataProximaRetirada
                    }
                    onChange={
                      (
                        event
                      ) =>
                        setDataProximaRetirada(
                          handleDateMask(
                            event.target.value
                          )
                        )
                    }
                    maxLength={
                      10
                    }
                    inputMode="numeric"
                    className={`w-full rounded-2xl border bg-surface-raised py-3 pl-9 pr-4 font-mono text-sm text-ink-primary outline-none ${
                      errors.dataProximaRetirada
                        ? "border-coral/50"
                        : "border-surface-border/50 focus:border-emerald-500/50"
                    }`}
                  />
                </div>

                {errors.dataProximaRetirada && (
                  <p className="mt-1 text-xs text-coral">
                    {
                      errors.dataProximaRetirada
                    }
                  </p>
                )}

                <p className="mt-1.5 text-xs text-ink-muted">
                  O Vault poderá usar essa data como referência para lembretes e insights de próxima retirada.
                </p>
              </div>

              <label className="flex cursor-pointer items-center gap-3 pt-1">
                <input
                  type="checkbox"
                  checked={
                    exigeNovaReceita
                  }
                  onChange={
                    (
                      event
                    ) =>
                      setExigeNovaReceita(
                        event.target.checked
                      )
                  }
                  className="h-4 w-4 rounded border-surface-border/50 bg-surface-raised text-ice focus:ring-ice/20"
                />

                <span className="text-sm text-ink-primary">
                  Foi informado que será necessária nova receita na próxima retirada
                </span>
              </label>
            </motion.div>
          )}

          <section aria-label="Quantidade registrada" className="space-y-3 rounded-[22px] border border-surface-border/60 bg-surface p-3.5">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><PackagePlus size={18} className="text-ice"/>Quantidade registrada</h3>
            {packagesAvailable&&<div className="grid grid-cols-2 gap-1 rounded-xl bg-surface-raised p-1">{(["units","packages"] as const).map(mode=><button key={mode} type="button" aria-pressed={quantityMode===mode} onClick={()=>selectQuantityMode(mode)} className={`min-h-11 rounded-lg px-2 text-xs font-medium ${quantityMode===mode?"bg-surface text-ink-primary":"text-ink-muted"}`}>{mode==="units"?"Por unidades":"Por embalagens"}</button>)}</div>}
            {quantityMode==="units"||!packagesAvailable?<><Input label="Quantidade da aquisição" type="number" inputMode="decimal" min="0" step="any" placeholder="Não informada" value={quantidadeAdicionar} onChange={event=>updateQuantitySS7(event.target.value)} error={visibleQuantityError}/><MedicationAcquisitionQuantityGuide medicamento={selectedMedicamento} quantity={quantidadeAdicionar}/></>:<>
              <MedicationPackageConversionSS7 key={liquidDraftKey} defaultOpen medication={selectedMedicamento} draftKey={liquidDraftKey} suggestedVolume={suggestedVolume} applied={!!evidenceForMedication&&!quantityValidationError} onInvalidate={()=>{setPackageEvidence(null);setQuantidadeAdicionar("");}} onApply={evidence=>{packageEvidenceScope.current=liquidDraftKey;setQuantidadeAdicionar(String(evidence.totalUnits));setPackageEvidence(evidence);}}/>
              <div role="status" className="rounded-xl bg-surface-raised p-3 text-sm"><span className="block text-xs text-ink-muted">Total aplicado à aquisição</span>{evidenceForMedication&&!quantityValidationError?displayStock(receivedCount??null):"Aguardando conferência"}</div>
              {visibleQuantityError&&<p role="alert" className="text-xs text-coral">{visibleQuantityError}</p>}
            </>}
            <p className="text-xs text-ink-muted">Uma única quantidade será enviada ao registro. Alterar a representação exige nova conferência.</p>
          </section>
          {manufacturerField}
          {tipoAquisicao==="comprado"&&<details open={errors.validadeProduto?true:undefined} className="group rounded-[22px] border border-surface-border/60 bg-surface p-3"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold"><Calendar size={17} className="text-ink-muted"/>Lote e validade<ChevronDown size={17} className="ml-auto text-ink-muted group-open:rotate-180"/></summary><div className="pt-3">              <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
                <Input
                  label="Lote (opcional)"
                  value={
                    lote
                  }
                  onChange={
                    (
                      event
                    ) =>
                      setLote(
                        event.target.value
                      )
                  }
                  placeholder="Lote..."
                />

                <Input
                  label="Validade do produto"
                  value={
                    validadeProduto
                  }
                  onChange={
                    (
                      event
                    ) =>
                      setValidadeProduto(
                        handleDateMask(
                          event.target.value
                        )
                      )
                  }
                  placeholder="DD/MM/AAAA"
                  maxLength={
                    10
                  }
                  inputMode="numeric"
                  error={
                    errors.validadeProduto
                  }
                />
              </div></div></details>}

          {/* ==================================================
              OBSERVAÇÕES
              ================================================== */}

          <details className="group rounded-[22px] border border-surface-border/60 bg-surface p-3"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold">Observações<ChevronDown size={17} className="ml-auto text-ink-muted group-open:rotate-180"/></summary><div className="pt-3">
            <TextArea
              label="Descrição da aquisição"
              value={description}
              onChange={event => setManualDescription(event.target.value)}
              placeholder="Notas sobre esta aquisição..."
            />
            {automaticDescription && manualDescription === null && (
              <p className="mt-1.5 text-xs text-ink-muted">Descrição preenchida automaticamente. Você pode editar.</p>
            )}
          </div></details>

          <details className="group rounded-[22px] border border-surface-border/50 bg-surface/70 p-3">
            <summary className="flex min-h-10 cursor-pointer items-center gap-2 px-2 text-xs font-semibold text-ink-secondary">Vínculos opcionais · médico, hospital e local</summary>
            <div className="space-y-3 pt-3">
          {/* ==================================================
              MÉDICO
              ================================================== */}

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            transition={{
              delay:
                0.02,
            }}
            className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-sm font-medium text-ink-primary">
                Médico Prescritor
              </label>

              {(medicoId ||
                medicoNome) && (
                <button
                  type="button"
                  onClick={
                    () => {
                      trigger(
                        "vibrate"
                      );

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
                () => {
                  trigger(
                    "vibrate"
                  );

                  setIsDoctorModalOpen(
                    true
                  );
                }
              }
              className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-left text-ink-primary"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Stethoscope
                  size={
                    16
                  }
                  className="shrink-0 text-ice"
                />

                <span className="truncate">
                  {selectedMedico
                    ?.nome ||
                    medicoNome ||
                    "Selecionar médico..."}
                </span>
              </span>

              <span className="text-xs font-medium text-ice">
                Alterar
              </span>
            </button>
          </motion.div>

          {/* ==================================================
              HOSPITAL
              ================================================== */}

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            transition={{
              delay:
                0.03,
            }}
            className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-sm font-medium text-ink-primary">
                Hospital
              </label>

              {hospitalId && (
                <button
                  type="button"
                  onClick={
                    () => {
                      trigger(
                        "vibrate"
                      );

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
                () => {
                  trigger(
                    "vibrate"
                  );

                  setIsHospitalModalOpen(
                    true
                  );
                }
              }
              className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-left text-ink-primary"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Building2
                  size={
                    16
                  }
                  className="shrink-0 text-violet-400"
                />

                <span className="truncate">
                  {selectedHospital
                    ?.nome ||
                    hospitalNome ||
                    "Selecionar hospital..."}
                </span>
              </span>

              <span className="text-xs font-medium text-ice">
                Alterar
              </span>
            </button>
          </motion.div>

          {/* ==================================================
              LOCAL
              ================================================== */}

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            transition={{
              delay:
                0.04,
            }}
            className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <div className="mb-1.5 flex items-center justify-between">
              <label className="block text-sm font-medium text-ink-primary">
                Local / Posto
              </label>

              {localId && (
                <button
                  type="button"
                  onClick={
                    () => {
                      trigger(
                        "vibrate"
                      );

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
                () => {
                  trigger(
                    "vibrate"
                  );

                  setIsLocalModalOpen(
                    true
                  );
                }
              }
              className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-left text-ink-primary"
            >
              <span className="flex min-w-0 items-center gap-2">
                <MapPin
                  size={
                    16
                  }
                  className="shrink-0 text-emerald-400"
                />

                <span className="truncate">
                  {selectedLocal
                    ?.nome ||
                    localNome ||
                    "Selecionar local..."}
                </span>
              </span>

              <span className="text-xs font-medium text-ice">
                Alterar
              </span>
            </button>
          </motion.div>

            </div>
          </details>

          {/* ==================================================
              ANEXO
              ================================================== */}

          <details className="group rounded-[22px] border border-surface-border/60 bg-surface p-3"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold"><Receipt size={17} className="text-ink-muted"/>Receita e comprovantes{attachment&&<span className="text-xs text-ink-muted">· 1 anexo</span>}<ChevronDown size={17} className="ml-auto shrink-0 text-ink-muted group-open:rotate-180"/></summary><div className="pt-3">

            {!attachment ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-surface-border/60 bg-surface-raised p-6">
                <FileWarning
                  size={
                    32
                  }
                  className="mb-2 text-ink-muted"
                />

                <p className="text-sm font-semibold text-ink-primary">
                  Nenhum arquivo anexado
                </p>

                <p className="mb-4 mt-1 text-center text-xs text-ink-muted">
                  Você pode guardar foto ou PDF relacionado a esta aquisição.
                </p>

                <div className="flex gap-3">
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

                  <button
                    type="button"
                    onClick={
                      () =>
                        cameraInputRef.current?.click()
                    }
                    className="flex items-center gap-2 rounded-xl bg-ice/10 px-4 py-2 text-xs font-bold text-ice active:scale-95"
                  >
                    <Camera
                      size={
                        14
                      }
                    />

                    Câmera
                  </button>
                </div>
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
                    <FileWarning
                      size={
                        20
                      }
                      className="m-auto text-coral"
                    />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium leading-snug text-ink-primary">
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
          </div></details>
                    {offerCountReview && <section aria-label={isBackdatedAcquisition?"Conferir saldo de aquisição retroativa":"Conferir saldo da aquisição"} className="rounded-[22px] border border-ice/20 bg-ice/[0.035] p-4">
            <h3 className="text-sm font-bold text-ink-primary">{isBackdatedAcquisition?"Aquisição de uma data passada":"Continuidade do estoque"}</h3>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">{isBackdatedAcquisition?"Informe separadamente quantas unidades recebeu naquele dia e o que o saldo cadastrado representa hoje. Estoque não confirma doses tomadas.":"O saldo anterior ainda não tem uma contagem comprovada. Se conferir o saldo físico após este recebimento, o próprio registro da aquisição estabelece a base para as próximas doses, sem outra regularização."}</p>
            <div className="mt-3 space-y-2">
              <label className="flex items-start gap-2 rounded-xl border border-surface-border p-3 text-xs text-ink-primary"><input type="radio" name="m62-retro-stock-mode" checked={!useCurrentCount} onChange={() => setRetroStockMode("add")} className="mt-0.5 size-4 accent-cyan-400"/><span><strong>Somar quantidade adquirida ao saldo já registrado.</strong><span className="mt-1 block text-ink-muted">{isBackdatedAcquisition?"Use apenas se essas unidades ainda não foram incorporadas ao saldo atual. A revisão posterior pode descontar tomadas selecionadas.":"Soma a aquisição sem presumir uma contagem física anterior."}</span></span></label>
              <label className="flex items-start gap-2 rounded-xl border border-surface-border p-3 text-xs text-ink-primary"><input type="radio" name="m62-retro-stock-mode" checked={useCurrentCount} onChange={() => setRetroStockMode("counted")} className="mt-0.5 size-4 accent-cyan-400"/><span><strong>Informar a quantidade que tenho agora.</strong><span className="mt-1 block text-ink-muted">{isBackdatedAcquisition?"O Vault registra a compra/retirada passada, mas não soma novamente as unidades; usa a sua contagem atual.":"Registra o recebimento e o saldo físico após a aquisição na mesma operação."}</span></span></label>
            </div>
            {useCurrentCount && suggestedCurrentCount!==null && <button type="button" onClick={()=>{if(!selectedMedicamento?.id)return;trigger("vibrate");cycleCountRef.current={id:selectedMedicamento.id,mode:"current",snapshot:captureStockCount(selectedMedicamento)};setCurrentCountText(String(suggestedCurrentCount));}} className="mt-3 min-h-11 w-full rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 text-left text-xs font-semibold text-emerald-300">Conferi o saldo físico após o recebimento: {suggestedCurrentCount.toLocaleString("pt-BR",{maximumFractionDigits:6})} {selectedMedicamento?.estoque_unidade_medida}</button>}
            {useCurrentCount && <label className="mt-3 block text-xs font-semibold text-ink-primary">Saldo realmente contado agora *<input type="number" min="0" step="any" inputMode="decimal" value={currentCountText} onChange={e => {if(selectedMedicamento?.id&&(cycleCountRef.current?.id!==selectedMedicamento.id||cycleCountRef.current.mode!=="current"||!currentCountText.trim()))cycleCountRef.current={id:selectedMedicamento.id,mode:"current",snapshot:captureStockCount(selectedMedicamento)};setCurrentCountText(e.target.value);}} placeholder="Ex.: 18" aria-invalid={Boolean(errors.currentCount)} className="mt-2 min-h-12 w-full rounded-xl border border-surface-border bg-surface-raised px-3 text-sm text-ink-primary"/>{errors.currentCount && <span role="alert" className="mt-1 block text-xs text-coral">{errors.currentCount}</span>}</label>}
          </section>}
          {saldoAnteriorDesconhecido && !useCurrentCount && (
            <section className="rounded-[22px] border border-amber-400/30 bg-amber-400/[0.055] p-4">
              <label htmlFor="m42-saldo-anterior" className="text-sm font-semibold text-ink-primary">Saldo antes deste recebimento *</label>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">O Vault ainda não conhece o estoque deste medicamento. Informe quantas unidades já havia antes desta compra/retirada. Se não havia nenhuma, digite 0. A quantidade adquirida será somada somente depois da confirmação.</p>
              <input id="m42-saldo-anterior" type="number" min="0" step="any" inputMode="decimal" value={saldoAnteriorTexto} onChange={event=>{if(selectedMedicamento?.id&&(cycleCountRef.current?.id!==selectedMedicamento.id||cycleCountRef.current.mode!=="initial"||!saldoAnteriorTexto.trim()))cycleCountRef.current={id:selectedMedicamento.id,mode:"initial",snapshot:captureStockCount(selectedMedicamento)};setSaldoAnteriorTexto(event.target.value);}} placeholder="Ex.: 0" aria-invalid={Boolean(errors.saldoAnterior)} className="mt-3 min-h-12 w-full rounded-xl border border-surface-border bg-surface-raised px-4 text-sm text-ink-primary focus:border-amber-400/60"/>
              {errors.saldoAnterior && <p role="alert" className="mt-1 text-xs text-coral">{errors.saldoAnterior}</p>}
            </section>
          )}


          {selectedMedicamento&&<section aria-label="Conferência final do estoque" className="space-y-3 rounded-[22px] border border-ice/25 bg-ice/[.045] p-4"><h3 className="flex items-center gap-2 text-sm font-semibold"><ClipboardCheck size={19} className="text-ice"/>Conferência final do estoque</h3><dl className="space-y-2 text-xs">{[["Saldo registrado",preview.registered],["Quantidade da aquisição",preview.received],...(preview.initial!==null?[["Saldo anterior informado",preview.initial] as const]:[]),...(useCurrentCount?[["Contagem informada",preview.counted] as const]:[]),["Resultado esperado",preview.expected]].map(([name,value])=><div key={String(name)} className="flex items-baseline justify-between gap-3"><dt className="text-ink-muted">{name}</dt><dd className="text-right font-medium tabular-nums">{displayStock(typeof value==="number"?value:null)}</dd></div>)}</dl><p className="text-xs leading-relaxed text-ink-muted">Prévia antes de salvar. Não comprova contagem física ou movimentação persistida. {useCurrentCount?"A quantidade recebida não será somada à contagem informada novamente.":"A entrada depende da conferência canônica do saldo."}</p></section>}
        </section>

        {/* ====================================================
            FOOTER
            ==================================================== */}

        {pendingReceiptId&&!isSubmitting&&<section role="status" className="mx-5 mt-4 rounded-xl border border-amber-400/25 bg-amber-400/5 p-3 text-xs text-ink-secondary"><p>Existe um registro a conferir. Não repita a aquisição.</p><button type="button" className="mt-2 min-h-11 font-semibold text-ice" onClick={()=>router.replace(acquisitionResultHref({acquisitionId:pendingReceiptId,origin:returnTo}))}>Consultar registro</button></section>}
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-surface-border/40 bg-void/88 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl vault-form-footer-r03">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={
              handleSubmit
            }
            disabled={
              isSubmitting || !!pendingReceiptId ||
              !activePersonId
            }
            className="flex items-center justify-center gap-2 shadow-lg shadow-ice/10"
          >
            {isSubmitting ? (
              <Loader2
                size={
                  16
                }
                className="animate-spin"
              />
            ) : (
              <Save
                size={
                  16
                }
              />
            )}

            {isSubmitting
              ? "Salvando..."
              : tipoAquisicao === "sus" ? "Registrar retirada realizada" : "Registrar compra realizada"}
          </Button>
        </div>

        {/* ====================================================
            MEDICAMENTO
            ==================================================== */}

        <SelectionModal<Medicamento>
          isOpen={
            isMedModalOpen
          }
          onClose={
            () =>
              setIsMedModalOpen(
                false
              )
          }
          onSelect={
            handleSelectMedicamento
          }
          items={
            medicamentos
          }
          title="Selecionar medicamento"
          renderItem={
            (
              item
            ) => (
              <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-raised"><MedicationFormatIcon formato={item.formato} cores={item.cores} size={22}/></span>
              <div className="min-w-0">
                <p className="font-medium text-ink-primary">
                  {
                    item.nome
                  }
                </p>

                {item.dosagem && (
                  <p className="text-xs text-ink-muted">
                    {
                      item.dosagem
                    }
                  </p>
                )}
              </div></div>
            )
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
          onCreateNew={
            () => {
              setIsMedModalOpen(
                false
              );

              router.push(
                "/saude/medicamentos/novo"
              );
            }
          }
          createNewLabel="Cadastrar Novo Medicamento"
        />

        {/* ====================================================
            MÉDICO
            ==================================================== */}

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
              trigger(
                "vibrate"
              );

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
          items={
            medicos
          }
          title="Selecionar médico"
          placeholder="Buscar médico..."
          renderItem={
            (
              item
            ) => (
              <div>
                <p className="font-medium text-ink-primary">
                  Dr(a).{" "}
                  {
                    item.nome
                  }
                </p>

                {item.especialidade && (
                  <p className="text-xs text-ink-muted">
                    {
                      item.especialidade
                    }
                  </p>
                )}
              </div>
            )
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
          onCreateNew={
            () => {
              setIsDoctorModalOpen(
                false
              );

              router.push(
                "/saude/medicos/novo"
              );
            }
          }
          createNewLabel="Cadastrar Novo Médico"
        />

        {/* ====================================================
            HOSPITAL
            ==================================================== */}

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
          onSelect={
            (
              item
            ) => {
              trigger(
                "vibrate"
              );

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
          items={
            hospitais
          }
          title="Selecionar Hospital"
          placeholder="Buscar hospital..."
          renderItem={
            (
              item
            ) => (
              <div>
                <p className="font-medium text-ink-primary">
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
            )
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
          onCreateNew={
            () => {
              setIsHospitalModalOpen(
                false
              );

              router.push(
                "/saude/hospitais/novo"
              );
            }
          }
          createNewLabel="Cadastrar Hospital"
        />

        {/* ====================================================
            LOCAL
            ==================================================== */}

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
          onSelect={
            (
              item
            ) => {
              trigger(
                "vibrate"
              );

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
          items={
            locais
          }
          title="Selecionar Local / Posto"
          placeholder="Buscar local..."
          renderItem={
            (
              item
            ) => (
              <div>
                <p className="font-medium text-ink-primary">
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
            )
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
          onCreateNew={
            () => {
              setIsLocalModalOpen(
                false
              );

              router.push(
                "/saude/locais/novo"
              );
            }
          }
          createNewLabel="Cadastrar Local"
        />

        {/* ====================================================
            FARMÁCIA
            ==================================================== */}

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
              trigger(
                "vibrate"
              );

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
          items={
            farmacias
          }
          title="Selecionar farmácia"
          placeholder="Buscar farmácia..."
          renderItem={item=><PharmacySelectionCard pharmacy={item} />}
          getItemId={
            (
              item
            ) =>
              item.id!
          }
          getItemLabel={pharmacySearchText}
          scopeKey={JSON.stringify([user?.id,activePersonId])}
          enableQuickCreate
          onQuickCreate={name=>farmaciasRepository.selectOrCreateByName(name)}
          createNewLabel="Cadastrar farmácia"
        />
      </main>
    </PageTransition>
  );
}

// ============================================================
// PAGE
// ============================================================

function ScopedNovaRenovacaoContent(){
 const {user}=useAuth();const {activePersonId}=useActivePersonId();
 const scope=JSON.stringify([user?.id,activePersonId]);
 const live=useRef<string|null>(scope);live.current=scope;
 useEffect(()=>{live.current=scope;return()=>{if(live.current===scope)live.current=null;};},[scope]);
 return <NovaRenovacaoContent key={scope} scopeGuard={()=>live.current===scope&&!!user?.id&&!!activePersonId}/>;
}
export default function NovaRenovacaoPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-void">
          <Loader2
            className="animate-spin text-ice"
            size={
              24
            }
          />
        </div>
      }
    >
      <ScopedNovaRenovacaoContent />
    </Suspense>
  );
}
