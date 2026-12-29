// app/saude/renovacao/editar/page.tsx
"use client";
import { VaultAttachmentViewer } from "@/components/documents/VaultAttachmentViewer";
import {useSimilarDocumentReview} from "@/hooks/useSimilarDocumentReview";
import {SimilarDocumentReviewSheet} from "@/components/documents/SimilarDocumentReviewSheet";
import {DocumentReviewCancelled} from "@/lib/health-documents/similar-document-review";
import { PharmacySelectionCard } from "@/components/saude/PharmacyIdentity";
import { pharmacySearchText } from "@/lib/medications/pharmacy-identity";
import { farmaciasRepository } from "@/lib/repositories/farmacias";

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
  Camera,
  DollarSign,
  Eraser,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  Package,
  Receipt,
  Save,
  Store,
  Stethoscope,
  Trash2,
  Upload,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useDocumentActions } from "@/hooks/useDocuments";
import { uploadPrescriptionAttachment } from "@/lib/supabase/storage";
import {db} from "@/lib/db";
import {validatePrescriptionAttachment} from "@/lib/health-documents/prescription-attachment";
import {loadPrescriptionRequestRX04,reservePrescriptionRequestRX04,completePrescriptionRequestRX04,prescriptionRequestFields,type PrescriptionRequestRX04} from "@/lib/health-documents/prescription-request-rx04";
import {prepareMacro02ClinicalWrite} from "@/lib/sync/macro02-authority";
import { isPrescriptionOnly } from "@/lib/health-supply/renewal-event";
import { ManufacturerFieldM129 } from "@/components/saude/ManufacturerFieldM129";
import { readManufacturerMetadata, stripManufacturerMetadata, mergeManufacturerAcquisitionEditM128 } from "@/lib/medications/manufacturer-experience";

import {
  useHapticFeedback,
} from "@/lib/haptics";

import {
  useSubmitAction,
} from "@/hooks/useSubmitAction";

import {
  useActivePersonId,
} from "@/hooks/useActivePersonId";

import {
  useRenovacoes,
} from "@/hooks/useRenovacoes";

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
  analisarValidadeReceita,
  RECEITA_VALIDADE_PADRAO_DIAS,
} from "@/lib/health-insights";

import {
  getClinicalTheme,
} from "@/lib/health-utils";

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
  Button,
} from "@/components/ui/Button";

import {
  TextArea,
} from "@/components/ui/TextArea";

import type {
  Farmacia,
  Hospital,
  LocalSaude,
  Medico,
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

function formatDateToDisplay(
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
    day < 1 ||
    month < 1 ||
    month > 12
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
    parsed < 0
  ) {
    return undefined;
  }

  return parsed;
}

// ============================================================
// CONTENT
// ============================================================

function EditarRenovacaoContent({scopeGuard}:{scopeGuard:()=>boolean}) {
  const {
    trigger,
  } =
    useHapticFeedback();

  const router =
    useRouter();

  const searchParams =
    useSearchParams();

  const id =
    searchParams.get(
      "id"
    ) ||
    "";

  const {
    activePersonId,
  } =
    useActivePersonId();
  const { user } = useAuth();
  const { createDocument } = useDocumentActions();
  const similarity=useSimilarDocumentReview(user?.id,activePersonId);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [newAttachment, setNewAttachment] = useState<File | null>(null);
  const [removeAttachment, setRemoveAttachment] = useState(false);
  const editRequest=useRef<PrescriptionRequestRX04|null>(null);
  const [pendingEdit,setPendingEdit]=useState(false);
  const [editRecoveryError,setEditRecoveryError]=useState("");

  const {
    getRenovacao,
    updateRenovacao,
    deleteRenovacao,
  } =
    useRenovacoes();

  const {
    medicamentos,
  } =
    useMedicamentos();

  const {
    medicos,
  } =
    useMedicos();

  const {
    farmacias,
  } =
    useFarmacias();

  const {
    hospitais,
  } =
    useHospitais();

  const {
    locais,
  } =
    useLocais();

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

  const isSubmitLocked =
    useRef(
      false
    );

  // ==========================================================
  // ESTADO GERAL
  // ==========================================================

  const [
    isLoading,
    setIsLoading,
  ] =
    useState(
      true
    );

  const [
    renovacao,
    setRenovacao,
  ] =
    useState<Renovacao | null>(
      null
    );

  const [
    showDeleteModal,
    setShowDeleteModal,
  ] =
    useState(
      false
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
  // IDENTIDADE HISTÓRICA
  // ==========================================================

  const [
    medicamentoId,
    setMedicamentoId,
  ] =
    useState(
      ""
    );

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

  // ==========================================================
  // VÍNCULOS
  // ==========================================================

  const [
    medicoId,
    setMedicoId,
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
    hospitalId,
    setHospitalId,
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

  // ==========================================================
  // DADOS EDITÁVEIS
  // ==========================================================

  const [
    dataDisplay,
    setDataDisplay,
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

  const [
    observacoes,
    setObservacoes,
  ] =
    useState(
      ""
    );
  const [fabricante, setFabricante] = useState("");

  const [
    anexoUrl,
    setAnexoUrl,
  ] =
    useState(
      ""
    );
  const [attachmentViewerOpen, setAttachmentViewerOpen] = useState(false);
  const somenteReceita = Boolean(renovacao && isPrescriptionOnly(renovacao));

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

  // ==========================================================
  // DERIVADOS
  // ==========================================================

  const selectedMedicamento =
    medicamentos.find(
      (
        item
      ) =>
        item.id ===
        medicamentoId
    );

  const selectedMedico =
    medicos.find(
      (
        item
      ) =>
        item.id ===
        medicoId
    );

  const selectedFarmacia =
    farmacias.find(
      (
        item
      ) =>
        item.id ===
        farmaciaId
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

  const theme =
    getClinicalTheme(
      selectedMedicamento
        ?.nome ||
        "Editar receita"
    );

  const dataRenovacaoISO =
    dataDisplay.length ===
      10
      ? parseDateToISO(
          dataDisplay
        )
      : "";

  const validadeReceita =
    dataRenovacaoISO
      ? analisarValidadeReceita(
          dataRenovacaoISO
        )
      : null;

  // ==========================================================
  // LOAD
  // ==========================================================

  useEffect(
    () => {
      let cancelled =
        false;

      const loadData =
        async () => {
          setIsLoading(
            true
          );

          if (
            !id ||
            !activePersonId || !user?.id
          ) {
            if (
              !cancelled
            ) {
              setRenovacao(
                null
              );

              setIsLoading(
                false
              );
            }

            return;
          }

          try {
            const data =
              await getRenovacao(
                id
              );

            if (
              cancelled || !scopeGuard()
            ) {
              return;
            }

            if (
              !data ||
              data.person_id !==
                activePersonId || data.user_id!==user.id
            ) {
              setRenovacao(
                null
              );

              setIsLoading(
                false
              );

              return;
            }

            const recovered=await loadPrescriptionRequestRX04({user_id:user.id,person_id:activePersonId,record_id:id},()=>!cancelled&&scopeGuard());
            if(cancelled||!scopeGuard())return;
            if(editRequest.current)return;
            setRenovacao(
              data
            );

            setMedicamentoId(
              data.medicamento_id ||
                ""
            );

            setMedicoId(
              data.medico_id ||
                ""
            );

            setFarmaciaId(
              data.farmacia_id ||
                ""
            );

            setHospitalId(
              data.hospital_id ||
                ""
            );

            setLocalId(
              data.local_id ||
                ""
            );

            setDataDisplay(
              formatDateToDisplay(
                data.data
              )
            );

            setTipoAquisicao(
              data.tipo_aquisicao ===
                "sus"
                ? "sus"
                : "comprado"
            );

            setDataProximaRetirada(
              formatDateToDisplay(
                data.data_proxima_retirada
              )
            );

            setExigeNovaReceita(
              Boolean(
                data.exige_nova_receita
              )
            );

            if (
              typeof data.preco ===
                "number" &&
              Number.isFinite(
                data.preco
              )
            ) {
              const precoCents =
                Math.round(
                  data.preco *
                    100
                ).toString();

              setPreco(
                handleCurrencyMask(
                  precoCents
                )
              );
            } else {
              setPreco(
                ""
              );
            }

            // M128: marcadores internos nunca são texto editável.
            setObservacoes(stripManufacturerMetadata(data.observacoes));
            setFabricante(readManufacturerMetadata(data.observacoes).manufacturer || "");

            setAnexoUrl(
              data.anexo_url ||
                ""
            );
            setNewAttachment(null);
            setRemoveAttachment(false);
            if(recovered){
              const fields=prescriptionRequestFields(recovered.signature,id);
              if(fields[0]!==data.medicamento_id)throw Error("Confira o registro interrompido.");
              editRequest.current=recovered;setPendingEdit(true);
              setMedicoId(fields[2]);setFarmaciaId(fields[4]);setHospitalId(fields[5]);setLocalId(fields[6]);
              setDataDisplay(fields[11]);setTipoAquisicao(fields[12] as "comprado"|"sus");setDataProximaRetirada(fields[13]);setExigeNovaReceita(fields[14]==="true");setPreco(fields[15]);setObservacoes(fields[16]);setFabricante(fields[17]);setAnexoUrl(fields[18]);setRemoveAttachment(fields[19]==="true");setNewAttachment(recovered.file);
              setEditRecoveryError("Edição interrompida recuperada. Retome o mesmo registro.");
            }

            setErrors(
              {}
            );
          } catch (
            error
          ) {
            console.error("[EditarRenovacao] Falha ao conferir registro.");
            if (!cancelled&&scopeGuard()) {
              setEditRecoveryError("Não foi possível conferir o registro e uma possível edição interrompida. Reabra esta página.");
              setRenovacao(
                null
              );
            }
          } finally {
            if (
              !cancelled
            ) {
              setIsLoading(
                false
              );
            }
          }
        };

      void loadData();

      return () => {
        cancelled =
          true;
      };
    },
    [
      id,
      activePersonId,
      getRenovacao,user?.id,
    ]
  );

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

      if (
        !activePersonId
      ) {
        newErrors.person =
          "Pessoa ativa não identificada.";
      }

      if (
        !medicamentoId
      ) {
        newErrors.medicamento =
          "Medicamento não identificado.";
      }

      if (
        !parseDateToISO(
          dataDisplay
        )
      ) {
        newErrors.data =
          "Data inválida.";
      }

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
          "Preço inválido.";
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
          "Data inválida.";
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
  // SAVE
  // ==========================================================

  const handleSubmit =
    () => {
      if (
        isSubmitLocked.current ||
        isSaving
      ) {
        return;
      }

      trigger(
        "vibrate"
      );

      if (
        !validate()
      ) {
        return;
      }

      isSubmitLocked.current =
        true;

      let reviewCancelled=false;
      runSave(
        async () => {
          if (
            !id ||
            !activePersonId ||
            !renovacao
          ) {
            throw new Error(
              "Renovação não identificada."
            );
          }

          if (
            renovacao.person_id !==
            activePersonId || !user?.id || renovacao.user_id!==user.id || !scopeGuard()
          ) {
            throw new Error(
              "Renovação não pertence à pessoa ativa."
            );
          }

          /*
           * O medicamento identifica historicamente o evento.
           *
           * Ele não é editável aqui porque a criação pode ter
           * alterado estoque e estado atual do medicamento.
           */
          if (
            renovacao.medicamento_id !==
            medicamentoId
          ) {
            throw new Error(
              "O medicamento desta renovação não pode ser alterado nesta edição."
            );
          }

          /*
           * A forma de aquisição também permanece histórica.
           *
           * A tela não oferece alteração entre Particular e SUS.
           */
          const tipoOriginal =
            renovacao.tipo_aquisicao ===
              "sus"
              ? "sus"
              : "comprado";

          if (
            !somenteReceita &&
            tipoOriginal !==
            tipoAquisicao
          ) {
            throw new Error(
              "A forma de aquisição desta renovação não pode ser alterada nesta edição."
            );
          }

          const dataISO =
            parseDateToISO(
              dataDisplay
            );

          if (
            !dataISO
          ) {
            throw new Error(
              "Data da renovação inválida."
            );
          }

          /*
           * Contrato canônico de atualização:
           *
           * undefined = não alterar
           * null      = limpar valor existente
           * valor     = substituir
           */

          const precoNumerico =
            tipoAquisicao ===
              "comprado"
              ? preco.trim()
                ? parseCurrency(
                    preco
                  )
                : null
              : null;

          const retornoISO =
            tipoAquisicao ===
              "sus"
              ? dataProximaRetirada
                ? parseDateToISO(
                    dataProximaRetirada
                  ) ||
                  null
                : null
              : null;

          const journalScope={user_id:user.id,person_id:activePersonId,record_id:id};
          const assertScope=()=>{if(!scopeGuard())throw Error("Conta ou pessoa alterada. Reabra a edição.");};
          let uploadedStorageUrl: string | undefined;
          let createdDocumentId: string | undefined;
          try {
            if (newAttachment) {
              if (!selectedMedicamento||selectedMedicamento.user_id!==user.id||selectedMedicamento.person_id!==activePersonId) throw new Error("Confira o medicamento antes de anexar a receita.");
              const attachmentError=validatePrescriptionAttachment(newAttachment);if(attachmentError)throw Error(attachmentError);
              const originalRevision=editRequest.current?prescriptionRequestFields(editRequest.current.signature,id)[9]:(renovacao.updated_at||"");
              const signature=JSON.stringify([medicamentoId,selectedMedicamento.dosagem,medicoId,dataISO,farmaciaId,hospitalId,localId,newAttachment.name,id,originalRevision,"edit",dataDisplay,tipoAquisicao,dataProximaRetirada,String(exigeNovaReceita),preco,observacoes,fabricante,anexoUrl,String(removeAttachment)]);
              const request=editRequest.current??{id:crypto.randomUUID(),signature,file:newAttachment,returnTo:"/saude/renovacao"};
              if(request.signature!==signature||request.file!==newAttachment)throw Error("Retome a edição interrompida com os mesmos dados.");
              const alreadyRecorded=await db.documents.get(request.id);assertScope();
              const reviewed=alreadyRecorded?null:await similarity.review({category_id:"saude",type:"receita",title:`Receita — ${selectedMedicamento?.nome || renovacao.medicamento_nome || "Medicamento"}`,metadata:{prescription_date:dataISO,medicamento_id:medicamentoId},entidade_tipo:"medicamento",entidade_id:medicamentoId});
              reviewed?.assertCurrent();assertScope();
              editRequest.current=request;setPendingEdit(true);
              request.uploadedUrl=await reservePrescriptionRequestRX04(journalScope,scopeGuard,request);assertScope();
              const authority=await prepareMacro02ClinicalWrite(user.id);assertScope();await authority.assertCurrent();
              if(!request.uploadedUrl){
                const uploaded=await uploadPrescriptionAttachment(user.id,newAttachment,request.id);
                if(uploaded.error||!uploaded.url)throw Error("Envio ainda não confirmado. Retome o mesmo anexo.");
                request.uploadedUrl=uploaded.url;await reservePrescriptionRequestRX04(journalScope,scopeGuard,request);assertScope();
              }
              uploadedStorageUrl=request.uploadedUrl;
              const observed=await db.documents.get(request.id);assertScope();
              if(!observed){if(!reviewed)throw Error("Confira o documento interrompido antes de registrar outro.");reviewed.assertCurrent();assertScope();}
              if(observed){
                if(observed.user_id!==user.id||observed.person_id!==activePersonId||observed.category_id!=="saude"||observed.type!=="receita"||observed.entidade_tipo!=="medicamento"||observed.entidade_id!==medicamentoId||observed.metadata?.medicamento_id!==medicamentoId||observed.metadata?.dosage!==selectedMedicamento.dosagem||observed.metadata?.prescription_date!==dataISO||observed.attachments?.[0]?.url!==uploadedStorageUrl)throw Error("Confira o documento interrompido.");
                createdDocumentId=observed.id;
              }else createdDocumentId = await createDocument({
                id:request.id,
                category_id: "saude",
                type: "receita",
                title: `Receita — ${selectedMedicamento?.nome || renovacao.medicamento_nome || "Medicamento"}`,
                description: observacoes.trim() || undefined,
                metadata: { prescription_date: dataISO, medicamento_id: medicamentoId,dosage:selectedMedicamento.dosagem },
                attachments: [{ id: request.id, url: uploadedStorageUrl, name: newAttachment.name, type: newAttachment.type.startsWith("image/") ? "image" : "pdf", uploaded_at: new Date().toISOString() }],
                is_favorite: false,
                medico_id: medicoId || undefined,
                entidade_tipo: "medicamento",
                entidade_id: medicamentoId,
              },{deferPrescriptionPromotion:true,similarityApproval:reviewed?.approval});
              assertScope();if(createdDocumentId!==request.id)throw Error("Documento interrompido não confirmado.");
            }else if(editRequest.current){throw Error("Retome o anexo preservado antes de continuar.");}
          assertScope();
          await updateRenovacao(
            id,
            {
              /*
               * Mantido explicitamente para reforçar que o
               * medicamento continua o mesmo.
               */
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

              /*
               * Aquisição permanece a mesma do registro original.
               */
              tipo_aquisicao:
                somenteReceita ? undefined : renovacao.tipo_aquisicao,

              data:
                dataISO,

              preco:
                somenteReceita || tipoAquisicao !== "comprado" ? undefined : precoNumerico,

              data_proxima_retirada:
                somenteReceita || tipoAquisicao !== "sus" ? undefined : retornoISO,

              /*
               * Fora do fluxo SUS, o campo deixa de ter
               * significado para este evento.
               */
              exige_nova_receita:
                somenteReceita || tipoAquisicao !== "sus" ? undefined : exigeNovaReceita,

              // M128: preservar relatos e identidade de origem mesmo após
              // limpar notas ou corrigir o laboratório desta aquisição.
              observacoes: mergeManufacturerAcquisitionEditM128(
                renovacao.observacoes,
                observacoes,
                somenteReceita ? undefined : fabricante,
              ),

              anexo_url:
                uploadedStorageUrl || anexoUrl.trim() ||
                null,
              document_id: createdDocumentId || (removeAttachment ? null : undefined),
            },
            {expectedRevision:editRequest.current?(prescriptionRequestFields(editRequest.current.signature,id)[9]||null):(renovacao.updated_at??null)}
          );
          assertScope();
          if(editRequest.current){
            const observed=await db.renovacoes.get(id);assertScope();
            if(!observed||observed.user_id!==user.id||observed.person_id!==activePersonId||observed.medicamento_id!==medicamentoId||observed.document_id!==editRequest.current.id||observed.anexo_url!==uploadedStorageUrl)throw Error("Edição ainda não confirmada.");
            await completePrescriptionRequestRX04(journalScope,scopeGuard,editRequest.current.id);assertScope();editRequest.current=null;setPendingEdit(false);setEditRecoveryError("");
          }
          } catch (error) {
            if(error instanceof DocumentReviewCancelled){reviewCancelled=true;throw error;}
            // An uncertain update is not proof of rollback. Preserve the
            // document and attachment; never erase a possibly committed fact.
            if(editRequest.current&&scopeGuard()){setEditRecoveryError("Edição e anexo preservados. Confira e retome o mesmo registro.");}
            if(createdDocumentId||uploadedStorageUrl)throw Error("O anexo foi preservado. Retome o mesmo registro.");
            throw error;
          }
        },
        {
          shouldPresentOutcome:()=>!reviewCancelled&&scopeGuard(),
          successMessage:
            somenteReceita ? "Receita atualizada com sucesso" : "Aquisição atualizada com sucesso",

          errorMessage:
            "Erro ao atualizar o registro",

          goBackOnSuccess:
            true,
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
    () => {
      if (!id || pendingEdit || editRequest.current || isSaving || !scopeGuard()) return;
      runDelete(
        async () => {
          if (
            !activePersonId ||
            !renovacao ||
            renovacao.person_id !==
              activePersonId
          ) {
            throw new Error(
              "Renovação não pertence à pessoa ativa."
            );
          }

          /*
           * Exclusão histórica não desfaz estoque.
           *
           * O saldo pode já ter sofrido consumo ou outros ajustes
           * depois da aquisição original.
           */
          if(!scopeGuard()||editRequest.current)throw Error("Retome a edição interrompida.");
          await deleteRenovacao(id);
          if(!scopeGuard())return;

          router.replace(
            "/saude/renovacao"
          );
        },
        {
          successMessage:
            "Renovação excluída com sucesso",

          errorMessage:
            "Erro ao excluir renovação",
        }
      );
    };

  // ==========================================================
  // LOADING / NOT FOUND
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
        <Receipt
          size={
            32
          }
          className="text-ink-muted"
        />

        <p className="mt-4 font-semibold text-ink-primary">
          {editRecoveryError?"Registro não confirmado":"Renovação não encontrada"}
        </p>

        {editRecoveryError&&<p role="alert" className="mt-2 text-sm text-amber-200">{editRecoveryError}</p>}
        <p className="mt-1 max-w-sm text-sm text-ink-muted">
          O registro não existe ou não pertence à pessoa ativa.
        </p>

        <button
          type="button"
          onClick={
            () =>
              router.replace(
                "/saude/renovacao"
              )
          }
          className="mt-5 rounded-full bg-ice px-5 py-2.5 text-sm font-semibold text-void"
        >
          Voltar
        </button>
      </main>
    );
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <PageTransition>
      <main className="relative min-h-[100dvh] bg-void pb-[calc(8rem+env(safe-area-inset-bottom))] vault-form-tail-r03">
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

                    router.replace(
                    `/saude/renovacao/detalhes?id=${encodeURIComponent(
                      id
                    )}`
                  );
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
                <h1 className="mt-0.5 truncate font-display text-lg font-semibold text-ink-primary">
                  {somenteReceita ? "Editar receita" : "Editar aquisição"}
                </h1>
              </div>
            </div>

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
              disabled={pendingEdit||isSaving}
              aria-label={somenteReceita ? "Excluir receita" : "Excluir aquisição"}
            >
              <Trash2
                size={
                  16
                }
              />
            </button>
          </div>
        </header>

        {/* ====================================================
            CONTEÚDO
            ==================================================== */}

        <section className="space-y-4 px-5 pt-6">
          {pendingEdit&&<p role="status" className="rounded-xl border border-violet-400/25 bg-violet-400/10 px-3 py-2 text-xs text-violet-200">Dados e anexo da edição preservados. Retome o mesmo registro pelo botão abaixo.</p>}
          <fieldset disabled={pendingEdit||isSaving} className="min-w-0 space-y-4 border-0 p-0">
          {/* ==================================================
              IDENTIDADE
              ================================================== */}

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            className={`rounded-[28px] border bg-surface p-5 shadow-sm ${theme.borderClass}`}
            style={{
              borderLeft:
                `6px solid ${theme.hex}`,
            }}
          >
            <div className="flex items-center gap-4">
              <div
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border ${theme.bgClass} ${theme.textClass} ${theme.borderClass}`}
              >
                <Receipt
                  size={
                    24
                  }
                />
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className={`font-mono text-xs font-bold uppercase tracking-wider ${theme.textClass}`}
                >
                  {somenteReceita ? "RECEITA" : tipoAquisicao ===
                  "sus"
                    ? "RETIRADA SUS"
                    : "AQUISIÇÃO"}
                </p>

                <h2 className="mt-0.5 truncate font-display text-base font-semibold text-ink-primary">
                  {selectedMedicamento
                    ?.nome ||
                    "Medicamento"}
                </h2>

                {selectedMedicamento
                  ?.dosagem && (
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {
                      selectedMedicamento.dosagem
                    }
                  </p>
                )}
              </div>
            </div>
          </motion.div>

          {/* ==================================================
              IDENTIDADE HISTÓRICA
              ================================================== */}

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <p className="mb-3 text-xs font-bold uppercase tracking-wider text-ink-muted">
              Identidade do registro
            </p>

            <div className="space-y-3">
              <div className="rounded-2xl border border-surface-border/40 bg-surface-raised p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                  Medicamento
                </p>

                <p className="mt-1 font-semibold text-ink-primary">
                  {selectedMedicamento
                    ?.nome ||
                    "Medicamento não encontrado"}
                </p>
              </div>

              <div className="rounded-2xl border border-surface-border/40 bg-surface-raised p-3.5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                  {somenteReceita ? "Tipo do registro" : "Forma de aquisição registrada"}
                </p>

                <div className="mt-1 flex items-center gap-2">
                  {somenteReceita ? (
                    <FileText size={15} className="text-violet-300" />
                  ) : tipoAquisicao ===
                  "sus" ? (
                    <Receipt
                      size={
                        15
                      }
                      className="text-emerald-400"
                    />
                  ) : (
                    <Store
                      size={
                        15
                      }
                      className="text-ice"
                    />
                  )}

                  <p className="font-semibold text-ink-primary">
                    {somenteReceita ? "Somente receita · sem aquisição" : tipoAquisicao ===
                    "sus"
                      ? "SUS / Governo"
                      : "Particular"}
                  </p>
                </div>
              </div>
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
              {somenteReceita ? "Esta edição preserva a receita como prescrição, sem movimentar estoque ou registrar compra." : "Medicamento e forma de aquisição identificam o evento histórico e não são alterados nesta edição."}
            </p>
          </motion.div>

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
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label className="block text-sm font-medium text-ink-primary">
                Médico Prescritor
              </label>

              {medicoId && (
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
                    }
                  }
                  className="flex shrink-0 items-center gap-1 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold uppercase text-coral"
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
              className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-left"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Stethoscope
                  size={
                    16
                  }
                  className="shrink-0 text-ice"
                />

                <span className="truncate font-medium text-ink-primary">
                  {selectedMedico
                    ? `Dr(a). ${selectedMedico.nome}`
                    : "Selecionar médico..."}
                </span>
              </span>

              <span className="text-xs font-medium text-ice">
                Alterar
              </span>
            </button>
          </motion.div>

          {/* ==================================================
              FARMÁCIA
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
            <div className="mb-1.5 flex items-center justify-between gap-3">
              <label className="block text-sm font-medium text-ink-primary">
                {tipoAquisicao ===
                "sus"
                  ? "Farmácia / Unidade de retirada"
                  : "Farmácia"}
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
                    }
                  }
                  className="flex shrink-0 items-center gap-1 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold uppercase text-coral"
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

                  setIsPharmacyModalOpen(
                    true
                  );
                }
              }
              className="flex w-full items-center justify-between rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 text-left"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Store
                  size={
                    16
                  }
                  className="shrink-0 text-amber-400"
                />

                <span className="truncate font-medium text-ink-primary">
                  {selectedFarmacia
                    ?.nome ||
                    "Selecionar farmácia..."}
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
                0.04,
            }}
            className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <div className="mb-1.5 flex items-center justify-between gap-3">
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
                    }
                  }
                  className="flex shrink-0 items-center gap-1 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold uppercase text-coral"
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
                  {selectedHospital
                    ?.nome ||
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
                0.05,
            }}
            className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <div className="mb-1.5 flex items-center justify-between gap-3">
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
                    }
                  }
                  className="flex shrink-0 items-center gap-1 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold uppercase text-coral"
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
                  {selectedLocal
                    ?.nome ||
                    "Selecionar local..."}
                </span>
              </span>

              <span className="text-xs font-medium text-ice">
                Alterar
              </span>
            </button>
          </motion.div>

          {/* ==================================================
              DATA / AQUISIÇÃO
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
            className="space-y-4 rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <div>
              <label className="mb-1.5 block text-sm font-medium text-ink-primary">
                Data da renovação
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
                  maxLength={
                    10
                  }
                  inputMode="numeric"
                  value={
                    dataDisplay
                  }
                  onChange={
                    (
                      event
                    ) =>
                      setDataDisplay(
                        handleDateMask(
                          event.target.value
                        )
                      )
                  }
                  className={`w-full rounded-2xl border bg-surface-raised py-3 pl-9 pr-4 font-mono text-sm text-ink-primary outline-none focus:border-ice/50 ${
                    errors.data
                      ? "border-coral/50"
                      : "border-surface-border/50"
                  }`}
                />
              </div>

              {errors.data && (
                <p className="mt-1 text-xs text-coral">
                  {
                    errors.data
                  }
                </p>
              )}

              {validadeReceita?.dataValidade && (
                <div className="mt-3 rounded-2xl border border-ice/15 bg-ice/5 px-3.5 py-3">
                  <div className="flex items-start gap-2">
                    <Calendar
                      size={
                        14
                      }
                      className="mt-0.5 shrink-0 text-ice"
                    />

                    <div>
                      <p className="text-[11px] font-semibold text-ink-primary">
                        Validade de referência
                      </p>

                      <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                        Pela regra atual do Vault, esta receita corresponde a uma validade de{" "}
                        {RECEITA_VALIDADE_PADRAO_DIAS} dias, até{" "}
                        <span className="font-semibold text-ink-primary">
                          {formatDateToDisplay(
                            validadeReceita.dataValidade
                          )}
                        </span>
                        .
                      </p>

                      <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                        {
                          validadeReceita.mensagem
                        }
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {tipoAquisicao ===
            "comprado" ? (
              <div>
                <label className="mb-1.5 block text-sm font-medium text-ink-primary">
                  Custo registrado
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

                {preco && (
                  <button
                    type="button"
                    onClick={
                      () => {
                        trigger(
                          "vibrate"
                        );

                        setPreco(
                          ""
                        );
                      }
                    }
                    className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-coral"
                  >
                    <Eraser
                      size={
                        12
                      }
                    />

                    Limpar preço
                  </button>
                )}
              </div>
            ) : (
              <>
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <label className="block text-sm font-medium text-ink-primary">
                      Próxima data informada para retorno
                    </label>

                    {dataProximaRetirada && (
                      <button
                        type="button"
                        onClick={
                          () => {
                            trigger(
                              "vibrate"
                            );

                            setDataProximaRetirada(
                              ""
                            );
                          }
                        }
                        className="flex shrink-0 items-center gap-1 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold uppercase text-coral"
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
                      maxLength={
                        10
                      }
                      inputMode="numeric"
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
                      className={`w-full rounded-2xl border bg-surface-raised py-3 pl-9 pr-4 font-mono text-sm text-ink-primary outline-none ${
                        errors.dataProximaRetirada
                          ? "border-coral/50"
                          : "border-emerald-500/30 focus:border-emerald-500/50"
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
                </div>

                <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-surface-border/40 bg-surface-raised p-3.5">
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
                    className="h-4 w-4 rounded border-surface-border/50 bg-surface text-ice focus:ring-ice/20"
                  />

                  <span className="text-sm text-ink-primary">
                    Foi informado que será necessária nova receita na próxima retirada
                  </span>
                </label>
              </>
            )}
          </motion.div>

          {/* ==================================================
              DADOS HISTÓRICOS NÃO RECONCILIÁVEIS
              ================================================== */}

          {(renovacao.quantidade !==
              undefined &&
              renovacao.quantidade !==
                null) ||
            renovacao.lote ||
            renovacao.validade_produto ? (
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
              className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
            >
              <div className="mb-3 flex items-center gap-2">
                <Package
                  size={
                    16
                  }
                  className="text-ice"
                />

                <h3 className="text-sm font-semibold text-ink-primary">
                  Dados da aquisição original
                </h3>
              </div>

              <div className="space-y-2">
                {renovacao.quantidade !==
                  undefined &&
                  renovacao.quantidade !==
                    null && (
                    <div className="flex items-center justify-between rounded-xl bg-surface-raised px-3 py-2.5">
                      <span className="text-xs text-ink-muted">
                        Quantidade registrada
                      </span>

                      <span className="font-mono text-sm font-semibold text-ink-primary">
                        {
                          renovacao.quantidade
                        }
                      </span>
                    </div>
                  )}

                {renovacao.lote && (
                  <div className="flex items-center justify-between rounded-xl bg-surface-raised px-3 py-2.5">
                    <span className="text-xs text-ink-muted">
                      Lote
                    </span>

                    <span className="text-sm font-semibold text-ink-primary">
                      {
                        renovacao.lote
                      }
                    </span>
                  </div>
                )}

                {renovacao.validade_produto && (
                  <div className="flex items-center justify-between rounded-xl bg-surface-raised px-3 py-2.5">
                    <span className="text-xs text-ink-muted">
                      Validade do produto
                    </span>

                    <span className="font-mono text-sm font-semibold text-ink-primary">
                      {formatDateToDisplay(
                        renovacao.validade_produto
                      )}
                    </span>
                  </div>
                )}
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
                Esses dados permanecem como registrados originalmente porque alterar quantidade depois da entrada poderia deixar o saldo de estoque inconsistente.
              </p>
            </motion.div>
          ) : null}

          {!somenteReceita && (
            <motion.div variants={fadeUp} initial="initial" animate="animate" className="rounded-[28px] border border-violet-400/20 bg-violet-400/[.04] p-4 shadow-sm">
              <div className="flex items-center gap-2"><Package size={16} className="text-violet-300"/><h3 className="text-sm font-semibold text-ink-primary">Laboratório / fabricante da aquisição</h3></div>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted">Informe o fabricante real da caixa ou frasco deste recebimento. Não modifica outros lotes, histórico de estoque ou receita.</p>
              <div className="mt-3"><ManufacturerFieldM129 label="Fabricante deste registro" value={fabricante} onChange={setFabricante}/></div>
              {fabricante.trim() && <p className="mt-2 text-[11px] text-ink-muted">Fabricante informado: <span className="font-semibold text-violet-200">{fabricante.trim()}</span></p>}
              <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">Se já houver relatos D1/D3/D7/D30, a troca de fabricante não altera o nome original gravado neles.</p>
            </motion.div>
          )}

          {/* ==================================================
              OBSERVAÇÕES
              ================================================== */}

          <motion.div
            variants={
              fadeUp
            }
            initial="initial"
            animate="animate"
            transition={{
              delay:
                0.08,
            }}
            className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
          >
            <TextArea
              label="Observações"
              value={
                observacoes
              }
              onChange={
                (
                  event
                ) =>
                  setObservacoes(
                    event.target.value
                  )
              }
              placeholder="Notas sobre esta renovação..."
            />

            {observacoes && (
              <button
                type="button"
                onClick={
                  () => {
                    trigger(
                      "vibrate"
                    );

                    setObservacoes(
                      ""
                    );
                  }
                }
                className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-coral"
              >
                <Eraser
                  size={
                    12
                  }
                />

                Limpar observações
              </button>
            )}
          </motion.div>

          {/* ==================================================
              ANEXO
              ================================================== */}

          {(
            <motion.div
              variants={
                fadeUp
              }
              initial="initial"
              animate="animate"
              transition={{
                delay:
                  0.09,
              }}
              className="rounded-[28px] border border-surface-border/50 bg-surface p-4 shadow-sm"
            >
              <div className="mb-1.5 flex items-center justify-between gap-3">
                <label className="block text-sm font-medium text-ink-primary">
                  Anexo
                </label>

                {anexoUrl && <button
                  type="button"
                  onClick={
                    () => {
                      trigger(
                        "vibrate"
                      );

                      setAnexoUrl(
                        ""
                      );
                      setRemoveAttachment(true);
                    }
                  }
                  className="flex shrink-0 items-center gap-1 rounded-md bg-coral/10 px-2 py-0.5 text-[10px] font-bold uppercase text-coral"
                >
                  <Eraser
                    size={
                      12
                    }
                  />

                  Remover vínculo
                </button>}
              </div>

              {anexoUrl && <>
                <button
                  type="button"
                  onClick={() => setAttachmentViewerOpen(true)}
                  className="flex w-full items-center justify-between rounded-2xl border border-ice/20 bg-ice/10 p-3.5 text-left text-ice transition-colors hover:bg-ice/20"
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <FileText
                      size={
                        16
                      }
                    />

                    Ver arquivo anexado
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
                    id: id || "renovacao-edit-anexo",
                    label: "Receita anexada",
                    filename: "Receita — Anexo.pdf",
                    url: anexoUrl,
                  }]}
                />
              </>}

              <input ref={fileInputRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setNewAttachment(file); setRemoveAttachment(false); } event.target.value = ""; }} />
              <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setNewAttachment(file); setRemoveAttachment(false); } event.target.value = ""; }} />
              {editRecoveryError&&<p role="status" className="mt-2 rounded-xl border border-violet-400/25 bg-violet-400/10 px-3 py-2 text-xs text-violet-200">{editRecoveryError}</p>}
              {newAttachment && <p className="mt-2 truncate rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">Novo anexo: {newAttachment.name}</p>}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" disabled={pendingEdit||isSaving} onClick={() => fileInputRef.current?.click()} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-violet-400/25 bg-violet-400/10 px-2 text-xs font-semibold text-violet-200"><Upload size={15} /> {anexoUrl || newAttachment ? "Trocar arquivo" : "Escolher arquivo"}</button>
                <button type="button" disabled={pendingEdit||isSaving} onClick={() => cameraInputRef.current?.click()} className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-2 text-xs font-semibold text-emerald-200"><Camera size={15} /> Fotografar</button>
              </div>

              <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
                Remover o vínculo não exclui automaticamente o arquivo físico do armazenamento.
              </p>
            </motion.div>
          )}
          </fieldset>
        </section>

        {/* ====================================================
            FOOTER
            ==================================================== */}

        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-surface-border/40 bg-void/88 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl vault-form-footer-r03">
          <Button
            variant="primary"
            size="lg"
            fullWidth
            onClick={
              handleSubmit
            }
            disabled={
              isSaving ||
              !activePersonId
            }
            className="flex items-center justify-center gap-2 shadow-lg shadow-ice/10"
          >
            {isSaving ? (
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

            {isSaving
              ? "Salvando..."
              : "Salvar Alterações"}
          </Button>
        </div>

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

              setIsDoctorModalOpen(
                false
              );
            }
          }
          items={
            medicos
          }
          title="Selecionar Médico"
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

              setIsPharmacyModalOpen(
                false
              );
            }
          }
          items={
            farmacias
          }
          title="Selecionar Farmácia"
          placeholder="Buscar farmácia..."
          renderItem={item=><PharmacySelectionCard pharmacy={item} />}
          getItemId={
            (
              item
            ) =>
              item.id!
          }
          getItemLabel={pharmacySearchText}
          scopeKey={JSON.stringify([user?.id,activePersonId,id])}
          enableQuickCreate
          onQuickCreate={name=>farmaciasRepository.selectOrCreateByName(name)}
          createNewLabel="Cadastrar farmácia"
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

              setIsHospitalModalOpen(
                false
              );
            }
          }
          items={
            hospitais
          }
          title="Selecionar Hospital"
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
          createNewLabel="Cadastrar Novo Hospital"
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

              setIsLocalModalOpen(
                false
              );
            }
          }
          items={
            locais
          }
          title="Selecionar Local / Posto"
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
          createNewLabel="Cadastrar Novo Local"
        />

        {/* ====================================================
            DELETE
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
          title="Excluir Renovação"
          message="Excluir este registro histórico? A exclusão não recalculará automaticamente o estoque atual do medicamento."
          confirmLabel="Excluir"
          cancelLabel="Cancelar"
          isLoading={
            isDeleting
          }
          type="danger"
        />
        <SimilarDocumentReviewSheet candidates={similarity.candidates} onDecision={similarity.decide}/>
      </main>
    </PageTransition>
  );
}

// ============================================================
// PAGE
// ============================================================

function ScopedEditarRenovacaoContent(){
  const {user}=useAuth();const {activePersonId}=useActivePersonId();const id=useSearchParams().get("id")||"";
  const scope=JSON.stringify([user?.id,activePersonId,id]),lease=useMemo(()=>({scope}),[scope]),live=useRef<typeof lease|null>(lease);live.current=lease;
  useEffect(()=>{live.current=lease;return()=>{if(live.current===lease)live.current=null;};},[lease]);
  return <EditarRenovacaoContent key={scope} scopeGuard={()=>live.current===lease&&!!user?.id&&!!activePersonId&&!!id}/>;
}
export default function EditarRenovacaoPage() {
  return (
    <Suspense
      fallback={
        <DetailSkeleton />
      }
    >
      <ScopedEditarRenovacaoContent />
    </Suspense>
  );
}
