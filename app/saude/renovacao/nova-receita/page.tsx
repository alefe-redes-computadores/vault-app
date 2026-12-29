// app/saude/renovacao/nova-receita/page.tsx
"use client";
import {useSimilarDocumentReview} from "@/hooks/useSimilarDocumentReview";
import {SimilarDocumentReviewSheet} from "@/components/documents/SimilarDocumentReviewSheet";
import {DocumentReviewCancelled} from "@/lib/health-documents/similar-document-review";
import {operationFeedback} from "@/lib/user-operation-feedback";
import {prepareMacro02ClinicalWrite} from "@/lib/sync/macro02-authority";
import {withReturnTarget} from "@/lib/navigation/return-context";
import {isPrescriptionOnly} from "@/lib/health-supply/renewal-event";
import {Macro02InlineRecoveryR5} from "@/components/saude/Macro02InlineRecoveryR5";
import { prescriptionDay } from "@/lib/health-intelligence/prescription-lifecycle";
import { HealthRelationPicker } from "@/components/saude/HealthRelationPicker";
import { CustomDatePicker } from "@/components/DatePicker";
import { MedicationEventBoundary } from "@/components/saude/MedicationEventBoundary";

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
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Pill,
  Save,
  Stethoscope,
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
  useMedicos,
} from "@/hooks/useMedicos";

import {
  useRenovacoes,
} from "@/hooks/useRenovacoes";
import { useDocumentActions } from "@/hooks/useDocuments";

import {
  useActivePersonId,
} from "@/hooks/useActivePersonId";

import {
  useHapticFeedback,
} from "@/lib/haptics";

import {
  calcularDataValidadeReceita,
} from "@/lib/health-insights";

import {
  formatLocalDateISO,
  getLocalTodayISO,
  parseLocalDate,
} from "@/lib/health-utils";

import {
  uploadPrescriptionAttachment,
} from "@/lib/supabase/storage";

import {
  PageTransition,
} from "@/components/PageTransition";

import {
  Button,
} from "@/components/ui/Button";

import {
  TextArea,
} from "@/components/ui/TextArea";
import { formatPrescriptionAttachmentSize, validatePrescriptionAttachment } from "@/lib/health-documents/prescription-attachment";
import { safeReturnTarget } from "@/lib/navigation/return-context";
import { safeClinicalReturnM150 } from "@/lib/navigation/clinical-return-m150";
import { db } from "@/lib/db";
import {loadPrescriptionRequestRX04,reservePrescriptionRequestRX04,completePrescriptionRequestRX04,prescriptionRequestFields,type PrescriptionRequestRX04} from "@/lib/health-documents/prescription-request-rx04";
import { healthSupplyRepository } from "@/lib/repositories/healthSupply";
import { prescriptionCandidatesA3 } from "@/lib/health-supply/a3-canonical-versions";
import { useLiveQuery } from "dexie-react-hooks";

function NovaReceitaContent({scopeGuard}:{scopeGuard:()=>boolean}) {
  const router =
    useRouter();

  const searchParams =
    useSearchParams();

  const {
    trigger,
  } =
    useHapticFeedback();

  const {
    activePersonId,
  } =
    useActivePersonId();

  const {
    user,
  } =
    useAuth();

  const {
    medicamentosIncluindoDescontinuados: medicamentos = [],
    updateMedicamento,
  } =
    useMedicamentos();

  const {
    medicos = [],
  } =
    useMedicos();

  const {
    addRenovacao,
    renovacoes,
  } =
    useRenovacoes();
  const { createDocument } = useDocumentActions();
  const similarity=useSimilarDocumentReview(user?.id,activePersonId);

  const medicamentoIdParam =
    searchParams.get(
      "medicamento_id"
    ) ||
    "";
  const routeWithdrawalId = searchParams.get("retirada_id") || "";
  const [planOnly, setPlanOnly] = useState(searchParams.get("mode") === "plan");
  const [previousPrescriptionA3,setPreviousPrescriptionA3] = useState("");
  const [linkTypeA3,setLinkTypeA3] = useState<"renovacao"|"substituicao">("renovacao");
  const [plannedDate, setPlannedDate] = useState("");

  const rawReturnTo =
    searchParams.get(
      "return_to"
    );

  const routeReturnTo = safeClinicalReturnM150(safeReturnTarget(rawReturnTo, "/saude/renovacao"), "/saude/renovacao/nova-receita", "/saude/renovacao");

  const medicamentosAtivos =
    useMemo(
      () =>
        medicamentos
          .filter(
            (
              medicamento
            ) =>
              (
                !!activePersonId && medicamento.user_id===user?.id &&
                medicamento.person_id ===
                  activePersonId
              )
          )
          .sort(
            (
              a,
              b
            ) =>
              a.nome.localeCompare(
                b.nome,
                "pt-BR"
              )
          ),
      [
        medicamentos,
        activePersonId,user?.id,
      ]
    );

  const [
    medicamentoId,
    setMedicamentoId,
  ] =
    useState(
      medicamentoIdParam
    );

  const [
    medicoId,
    setMedicoId,
  ] =
    useState(
      ""
    );

  const [
    dataReceita,
    setDataReceita,
  ] =
    useState(
      getLocalTodayISO()
    );

  const [expiryDateContinuity, setExpiryDateContinuity] = useState("");
  const [
    proximaRenovacao,
    setProximaRenovacao,
  ] =
    useState(
      ""
    );

  const [
    observacoes,
    setObservacoes,
  ] =
    useState(
      ""
    );

  const [
    saving,
    setSaving,
  ] =
    useState(
      false
    );
  const [formError, setFormError] = useState("");
  const [accessReview,setAccessReview]=useState(false);
  const [preservedDocumentId,setPreservedDocumentId]=useState<string|null>(null);
  const [pendingRequestId,setPendingRequestId]=useState<string|null>(null);
  const pendingRequest=useRef<(PrescriptionRequestRX04&{scope:string})|null>(null);
  const [journalReady,setJournalReady]=useState(false);
  const [restoredContext,setRestoredContext]=useState<{withdrawalId:string;returnTo:string}|null>(null);
  const withdrawalIdParam=restoredContext?.withdrawalId??routeWithdrawalId;
  const returnTo=restoredContext?.returnTo??routeReturnTo;
  const liveScope=useRef(JSON.stringify([user?.id,activePersonId]));liveScope.current=JSON.stringify([user?.id,activePersonId]);
  const savingLock=useRef(false);

  const [
    localFile,
    setLocalFile,
  ] = useState<File | null>(null);

  const [
    attachmentName,
    setAttachmentName,
  ] = useState("");

  useEffect(()=>{
    if(!user?.id||!activePersonId)return;
    let alive=true;const scope=liveScope.current;
    const current=()=>alive&&scopeGuard()&&liveScope.current===scope;
    void loadPrescriptionRequestRX04({user_id:user.id,person_id:activePersonId},current).then(request=>{
      if(!current())return;
      if(request){
        const fields=prescriptionRequestFields(request.signature);
        const returnTarget=safeClinicalReturnM150(safeReturnTarget(request.returnTo,"/saude/renovacao"),"/saude/renovacao/nova-receita","/saude/renovacao");
        pendingRequest.current={...request,scope};setPendingRequestId(request.id);
        setMedicamentoId(fields[0]);setMedicoId(fields[2]);setDataReceita(fields[3]);setExpiryDateContinuity(fields[4]);setProximaRenovacao(fields[5]);setObservacoes(fields[6]);setAttachmentName(fields[7]);setLocalFile(request.file);setPreviousPrescriptionA3(fields[9]);setLinkTypeA3(fields[10] as "renovacao"|"substituicao");setPlanOnly(false);
        setRestoredContext({withdrawalId:fields[8],returnTo:returnTarget});
        setFormError("Há uma receita interrompida. Confira e retome o mesmo registro.");
      }
      setJournalReady(true);
    }).catch(()=>{if(current())setFormError("Não foi possível conferir a receita interrompida. Reabra esta página para tentar novamente.");});
    return()=>{alive=false;};
  },[user?.id,activePersonId]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const a1Links=useLiveQuery(async()=>activePersonId?db.a1_prescription_links.where("person_id").equals(activePersonId).toArray():[],[activePersonId])||[];
  const priorPrescriptionsA3=useMemo(()=>prescriptionCandidatesA3(renovacoes,a1Links,user?.id||"",activePersonId||"",medicamentoId),
    [renovacoes,a1Links,user?.id,activePersonId,medicamentoId]);
  useEffect(()=>{if(!pendingRequest.current)setPreviousPrescriptionA3("");},[medicamentoId,activePersonId]);
  const selectedMedicamento =
    useMemo(
      () =>
        medicamentosAtivos.find(
          (
            medicamento
          ) =>
            medicamento.id ===
            medicamentoId
        ),
      [
        medicamentosAtivos,
        medicamentoId,
      ]
    );

  useEffect(
    () => {
      // Local receipt promotion refreshes the medication object. Do not
      // overwrite user-entered fields of an unfinished, stable request.
      if(pendingRequest.current)return;
      if (
        !selectedMedicamento
      ) {
        setMedicoId(
          ""
        );

        setProximaRenovacao(
          ""
        );

        return;
      }

      setMedicoId(
        selectedMedicamento.medico_id ||
        ""
      );

      const next =
        calcularDataValidadeReceita(
          dataReceita,
          selectedMedicamento.tipo_receita ||
            30
        );

      setProximaRenovacao(
        next ||
        ""
      );
    },
    [
      selectedMedicamento,
      dataReceita,
    ]
  );

  useEffect(() => {
    setPlannedDate(selectedMedicamento?.lembrete_receita_modo === "data_personalizada"
      ? selectedMedicamento.lembrete_receita_data || ""
      : "");
  }, [selectedMedicamento?.id]);

  const selectAttachment = (file: File, nameOverride?: string) => {
    trigger("vibrate");
    const attachmentError=validatePrescriptionAttachment(file);
    if(attachmentError){setLocalFile(null);setAttachmentName("");setFormError(attachmentError);trigger("error");return;}
    setFormError("");
    setLocalFile(file);
    setAttachmentName(nameOverride || file.name);
  };

  const handleAttachment = (event: React.ChangeEvent<HTMLInputElement>, camera = false) => {
    const file = event.target.files?.[0];
    if (file) selectAttachment(file, camera ? `receita_${Date.now()}.jpg` : undefined);
    event.target.value = "";
  };

  const handleSave =
    async () => {
      setFormError("");setAccessReview(false);
      if (
        saving||savingLock.current||!scopeGuard()||!journalReady
      ) {
        return;
      }

      if (
        !activePersonId
      ) {
        trigger(
          "error"
        );

        setFormError("Selecione a pessoa antes de registrar a receita.");
        return;
      }

      if (
        !selectedMedicamento?.id
      ) {
        trigger(
          "error"
        );

        setFormError("Selecione o medicamento desta receita.");
        return;
      }

      const parsedPlanDate = parseLocalDate(plannedDate);
      if (planOnly && (!/^\d{4}-\d{2}-\d{2}$/.test(plannedDate) || !parsedPlanDate || formatLocalDateISO(parsedPlanDate) !== plannedDate || plannedDate < getLocalTodayISO())) {
        trigger("error");
        setFormError("Escolha hoje ou uma data futura válida para solicitar a receita.");
        return;
      }
      const parsedPrescriptionDate = parseLocalDate(dataReceita);
      if (!planOnly && (!/^\d{4}-\d{2}-\d{2}$/.test(dataReceita) || !parsedPrescriptionDate || formatLocalDateISO(parsedPrescriptionDate) !== dataReceita)) {
        trigger("error");
        setFormError("Informe uma data válida para a receita recebida.");
        return;
      }
      if (!planOnly && expiryDateContinuity && (!prescriptionDay(expiryDateContinuity) || expiryDateContinuity < dataReceita)) {
        setFormError("Confira a validade informada no documento; ela não pode ser anterior à emissão.");
        trigger("error"); return;
      }
      if (!planOnly && proximaRenovacao && proximaRenovacao < dataReceita) {
        trigger("error");
        setFormError("A próxima revisão da receita não pode ficar antes da data da receita recebida.");
        return;
      }

      if(!user?.id)return;
      const scope=liveScope.current;const currentScope=()=>scopeGuard()&&liveScope.current===scope;const assertScope=()=>{if(!currentScope())throw Error('M02_R5_DEVICE_SESSION_CHANGED');};
      savingLock.current=true;
      setSaving(
        true
      );

      let uploadedStorageUrl: string | undefined;
      let createdDocumentId: string | undefined;

      try {
        // Planning has no attachment/document side effect. Its canonical
        // medication writer acquires fresh authority; preserve scope before
        // delegation without a redundant remote preflight.
        assertScope();
        if (planOnly) {
          await updateMedicamento(selectedMedicamento.id, {
            lembrete_receita_modo: "data_personalizada",
            lembrete_receita_data: plannedDate,
          });
          assertScope();trigger("success");
          router.replace(returnTo);
          return;
        }
        // Keep the explicit preflight for attachment/document staging;
        // a later clinical writer must revalidate after potentially long upload.
        const authority=await prepareMacro02ClinicalWrite(user.id);assertScope();await authority.assertCurrent();assertScope();
        const signature=JSON.stringify([selectedMedicamento.id,selectedMedicamento.dosagem,medicoId,dataReceita,expiryDateContinuity,proximaRenovacao,observacoes,attachmentName,withdrawalIdParam,previousPrescriptionA3,linkTypeA3]);
        const request:NonNullable<typeof pendingRequest.current>=pendingRequest.current??{scope,id:crypto.randomUUID(),signature,file:localFile,returnTo};
        if(request.scope!==scope||request.signature!==signature||request.file!==localFile)throw Error("Confira o registro anterior antes de iniciar outro.");
        // A committed document is resumed by its exact request ID, never by similarity.
        const alreadyRecorded=await db.documents.get(request.id);assertScope();
        const reviewed=alreadyRecorded?null:await similarity.review({category_id:"saude",type:"receita",title:`Receita — ${selectedMedicamento.nome}`,metadata:{prescription_date:dataReceita,medicamento_id:selectedMedicamento.id},entidade_tipo:"medicamento",entidade_id:selectedMedicamento.id});
        reviewed?.assertCurrent();assertScope();
        pendingRequest.current=request;setPendingRequestId(request.id);
        const journalScope={user_id:user.id,person_id:activePersonId};
        request.uploadedUrl=await reservePrescriptionRequestRX04(journalScope,currentScope,request);assertScope();
        const existingDocument=await db.documents.get(request.id);assertScope();
        if(existingDocument){
          if(existingDocument.user_id!==user.id||existingDocument.person_id!==activePersonId||existingDocument.entidade_tipo!=="medicamento"||existingDocument.entidade_id!==selectedMedicamento.id||existingDocument.category_id!=="saude"||existingDocument.type!=="receita"||existingDocument.metadata?.prescription_date!==dataReceita||existingDocument.metadata?.dosage!==selectedMedicamento.dosagem)throw Error("Confira o registro anterior antes de iniciar outro.");
          createdDocumentId=existingDocument.id;setPreservedDocumentId(existingDocument.id!);
          uploadedStorageUrl=existingDocument.attachments?.[0]?.url;
          if(localFile&&(!uploadedStorageUrl||uploadedStorageUrl!==request.uploadedUrl))throw Error("Confira o registro anterior antes de iniciar outro.");
        }else if(localFile){
          if(!request.uploadedUrl){const uploaded=await uploadPrescriptionAttachment(user.id,localFile,request.id);if(uploaded.error||!uploaded.url)throw Error("Envio do anexo não confirmado. Confira novamente o mesmo envio.");request.uploadedUrl=uploaded.url;await reservePrescriptionRequestRX04(journalScope,currentScope,request);assertScope();}
          uploadedStorageUrl=request.uploadedUrl;
        }
        assertScope();

        // A receita é um documento de saúde próprio, ligado ao medicamento.
        // A renovação aponta para ele, sem reaproveitar a receita anterior.
        if(!createdDocumentId){if(!reviewed)throw Error("Confira o documento interrompido antes de registrar outro.");reviewed.assertCurrent();assertScope();}
        if(!createdDocumentId)createdDocumentId = await createDocument({
          id:request.id,
          category_id: "saude",
          type: "receita",
          title: `Receita — ${selectedMedicamento.nome}`,
          description: observacoes.trim() || undefined,
          metadata: {
            prescription_date: dataReceita,
            ...(expiryDateContinuity ? {expiry_date:expiryDateContinuity}:{}),
            dosage:selectedMedicamento.dosagem,
            ...(proximaRenovacao ? { renewal_date: proximaRenovacao } : {}),
            medicamento_id: selectedMedicamento.id,
          },
          attachments: uploadedStorageUrl && localFile ? [{
            id: request.id,
            url: uploadedStorageUrl,
            name: attachmentName || localFile.name,
            original_name:localFile.name,
            type: localFile.type.startsWith("image/") ? "image" : "pdf",
            uploaded_at: new Date().toISOString(),
          }] : [],
          is_favorite: false,
          medico_id: medicoId || undefined,
          entidade_tipo: "medicamento",
          entidade_id: selectedMedicamento.id,
        },{deferPrescriptionPromotion:true,similarityApproval:reviewed?.approval});
        assertScope();
        if(createdDocumentId!==request.id)throw Error("Confira o registro anterior antes de iniciar outro.");
        const observedDoc=await db.documents.get(request.id);assertScope();
        if(!observedDoc||observedDoc.user_id!==user.id||observedDoc.person_id!==activePersonId||observedDoc.entidade_id!==selectedMedicamento.id||observedDoc.metadata?.prescription_date!==dataReceita)throw Error("Confira o registro anterior antes de iniciar outro.");
        setPreservedDocumentId(request.id);
        const receiptId=await addRenovacao(
          {
            medicamento_id:
              selectedMedicamento.id,

            document_id: createdDocumentId,

            medico_id:
              medicoId ||
              undefined,

            /*
             * Este evento NÃO é uma aquisição.
             *
             * O repository preserva estoque, farmácia e
             * retirada atual do medicamento.
             */
            tipo_aquisicao:
              undefined,

            quantidade:
              undefined,

            preco:
              undefined,

            data:
              dataReceita,

            data_aquisicao:
              undefined,

            anexo_url:
              uploadedStorageUrl,

            observacoes:
              observacoes.trim() ||
              undefined,
          },
          {
            somenteReceita:
              true,
             canonicalPrescriptionDocument:true,
             previousPrescriptionId:previousPrescriptionA3||null,
             prescriptionLinkType:linkTypeA3,

            proximaRenovacao:
              proximaRenovacao ||
              null,
          }
        );

        const receipt=await db.renovacoes.get(receiptId);assertScope();
        if(!receipt||receipt.user_id!==user.id||receipt.person_id!==activePersonId||receipt.medicamento_id!==selectedMedicamento.id||receipt.document_id!==request.id||receipt.data!==dataReceita||!isPrescriptionOnly(receipt))throw Error("Confira o registro anterior antes de iniciar outro.");
        // Se a receita nasceu dentro de uma retirada já organizada em ciclo,
        // o mesmo documento satisfaz o vínculo relacional explícito. O método
        // é idempotente e mantém receita/LME/comprovante como tipos distintos.
        if (withdrawalIdParam && createdDocumentId) {
          const withdrawal = await db.retiradas.get(withdrawalIdParam);
          if (
            withdrawal?.user_id===user.id && withdrawal?.person_id === activePersonId &&
            withdrawal.medicamento_id === selectedMedicamento.id &&
            withdrawal.fornecimento_ciclo_id
          ) {
            try {
              const linkId=await healthSupplyRepository.linkDocument(
                activePersonId,
                withdrawal.fornecimento_ciclo_id,
                createdDocumentId,
                "receita",
                withdrawal.id || null
              );
              if(!linkId)throw Error("Vínculo documental não confirmado.");
              const linked=await db.fornecimento_documentos.get(linkId);assertScope();
              if(!linked||linked.user_id!==user.id||linked.person_id!==activePersonId||linked.document_id!==request.id||linked.retirada_id!==withdrawal.id||linked.ciclo_id!==withdrawal.fornecimento_ciclo_id||linked.tipo!=="receita")throw Error("Vínculo documental não confirmado.");
            } catch (linkError) {
              // A receita e o evento já foram salvos com sucesso. Uma falha
              // relacional não pode apagá-los nem deixar Renovacao órfã.
              if(currentScope()){setPreservedDocumentId(createdDocumentId);setFormError(operationFeedback(linkError,"Receita registrada; o vínculo com a retirada não foi confirmado",true));}
              return;
            }
          }else{
            if(currentScope())setFormError("Receita registrada. Não foi possível confirmar a retirada selecionada. Confira o vínculo existente.");
            return;
          }
        }

        assertScope();
        await completePrescriptionRequestRX04(journalScope,currentScope,request.id);assertScope();
        pendingRequest.current=null;setPendingRequestId(null);setPreservedDocumentId(null);
        trigger(
          "success"
        );

        router.replace(
          returnTo
        );
      } catch (error) {
        if(error instanceof DocumentReviewCancelled)return;
        if(currentScope()){
          // An uncertain result is not proof of rollback. Stable request IDs
          // retain the same document/attachment; retry uses their readback.
          const request=pendingRequest.current;
          if(request&&!createdDocumentId){try{const found=await db.documents.get(request.id);if(found?.user_id===user.id&&found.person_id===activePersonId&&found.entidade_id===selectedMedicamento.id)createdDocumentId=found.id;}catch{/* Preserve the request even if readback fails. */}}
          if(currentScope()){
            if(createdDocumentId)setPreservedDocumentId(createdDocumentId);
            setAccessReview(error instanceof Error&&/^M02_R5_(DEVICE|ENROLLMENT|ACCOUNT)/.test(error.message));
            setFormError(createdDocumentId?"Documento registrado; a receita ou o vínculo ainda precisa de conferência. Retome o mesmo registro.":request?"Envio ou registro ainda não confirmado. Retome o mesmo registro; o formulário permanece preenchido.":operationFeedback(error,"Não foi possível registrar a receita",true));
            trigger("error");
          }
        }
      } finally {
        savingLock.current=false;
        setSaving(
          false
        );
      }
    };

  return (
    <PageTransition>
      <main className="min-h-screen bg-void vault-adaptive-tail">
        <header className="sticky top-0 z-30 border-b border-surface-border/40 bg-void/90 px-5 pb-4 pt-4 header-safe-top backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                trigger(
                  "vibrate"
                );

                router.replace(
                  returnTo
                );
              }}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-surface-border/50 bg-surface-raised text-ink-primary active:scale-95"
              aria-label="Voltar"
            >
              <ArrowLeft
                size={
                  18
                }
              />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <FileText
                  size={
                    14
                  }
                  className="text-violet-300"
                />

                <p className="font-mono text-xs uppercase tracking-[0.22em] text-violet-300">
                  Prescrição
                </p>
              </div>

              <h1 className="break-words font-display text-lg font-semibold leading-tight text-ink-primary">
                {planOnly ? "Planejar próxima receita" : "Registrar receita recebida"}
              </h1>
            </div>
          </div>
        </header>

        <section className="space-y-4 px-5 pt-5">
          <fieldset disabled={saving||!!pendingRequestId||!journalReady} className="min-w-0 space-y-4 border-0 p-0">
          <div className="rounded-[26px] border border-violet-400/20 bg-violet-400/[0.06] p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-400/10 text-violet-300">
                <FileText
                  size={
                    17
                  }
                />
              </div>

              <div>
                <p className="text-sm font-semibold text-ink-primary">
                  {planOnly ? "Ainda não tenho a receita" : "Já tenho a nova prescrição"}
                </p>

                <p className="mt-1 text-xs leading-5 text-ink-muted">
                  {planOnly
                    ? "Escolha quando pretende solicitar a receita. Nenhuma receita ou documento será criado agora; estoque e retiradas continuam iguais."
                    : "Registre a receita que já recebeu. O anexo vai para Documentos de saúde; nenhuma compra ou retirada será confirmada."}
                </p>
              </div>
            </div>
          </div>

          <div role="group" aria-label="Etapa da receita" className="grid grid-cols-2 gap-2 rounded-2xl border border-surface-border/50 bg-surface p-1.5">
            <button type="button" aria-pressed={planOnly} onClick={() => setPlanOnly(true)} className={`min-h-11 rounded-xl px-2 text-xs font-semibold ${planOnly ? "bg-violet-400/15 text-violet-200" : "text-ink-muted"}`}>Vou solicitar</button>
            <button type="button" aria-pressed={!planOnly} onClick={() => setPlanOnly(false)} className={`min-h-11 rounded-xl px-2 text-xs font-semibold ${!planOnly ? "bg-emerald-400/15 text-emerald-200" : "text-ink-muted"}`}>Já recebi</button>
          </div>
          <MedicationEventBoundary mode={planOnly ? "prescription_plan" : "prescription"}/>

          <div className="space-y-4 rounded-[28px] border border-surface-border/50 bg-surface p-4">
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-ink-primary">
                <Pill
                  size={
                    13
                  }
                  className="text-amber-400"
                />

                Medicamento
              </label>

              <HealthRelationPicker title="Selecionar medicamento" medications={medicamentos}
                value={
                  medicamentoId
                }
                onValueChange={
                  (
                    event
                  ) =>
                    setMedicamentoId(
                      event
                    )
                }
                className="w-full rounded-2xl border border-surface-border/50 bg-surface-raised px-3 py-3 text-sm text-ink-primary outline-none focus:border-ice/50"
              >
                <option value="">
                  Selecione um medicamento
                </option>

                {medicamentosAtivos.map(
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
                      {medicamento.status === "descontinuado" ? " · Histórico (não reativa)" : ""}
                    </option>
                  )
                )}
              </HealthRelationPicker>
            </div>

            {!planOnly && <>
             <div className="rounded-2xl border border-violet-400/20 bg-violet-400/[.035] p-3">
               <label htmlFor="a3-prior-prescription" className="mb-1.5 block text-xs font-semibold text-ink-primary">Histórico da receita · vínculo opcional</label>
               <HealthRelationPicker
                 id="a3-prior-prescription"
                 title="Vincular receita anterior"
                 value={previousPrescriptionA3}
                 onValueChange={setPreviousPrescriptionA3}
                 className="w-full rounded-xl border border-surface-border bg-surface-raised px-3 py-2.5 text-xs text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
                 <option value="">Receita independente · não substitui nenhuma</option>
                 {priorPrescriptionsA3.map(r=><option key={r.id} value={r.id!}>Associar à receita de {r.data.split("-").reverse().join("/")}</option>)}
               </HealthRelationPicker>
               {previousPrescriptionA3 && (
                 <div className="mt-2">
                   <label htmlFor="a3-link-type" className="mb-1.5 block text-xs font-semibold text-ink-muted">Tipo de vínculo</label>
                   <HealthRelationPicker
                     id="a3-link-type"
                     title="Tipo de vínculo da receita"
                     kind="status"
                     value={linkTypeA3}
                     onValueChange={value => setLinkTypeA3(value as "renovacao" | "substituicao")}
                     className="w-full rounded-xl border border-surface-border bg-surface-raised px-3 py-2.5 text-xs text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
                     <option value="renovacao">Renovação documentada</option>
                     <option value="substituicao">Substituição da receita anterior</option>
                   </HealthRelationPicker>
                 </div>
               )}
               <p className="mt-1.5 text-[11px] leading-relaxed text-ink-muted">Vincule somente quando essa relação for um fato. O VAULT usa o histórico A1 existente, sem criar outra receita ou mexer no estoque.</p>
             </div>

             <div>
               <label className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-ink-primary">
                <Calendar
                  size={
                    13
                  }
                  className="text-ice"
                />

                Data da nova receita
              </label>

              <CustomDatePicker

                value={
                  dataReceita
                }
                onChange={
                  (
                    event
                  ) =>
                    setDataReceita(
                      event
                    )
                }
                className="w-full rounded-2xl border border-surface-border/50 bg-surface-raised px-3 py-3 text-sm text-ink-primary outline-none focus:border-ice/50"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-ink-primary">Validade indicada no documento (opcional)</label>
              <CustomDatePicker value={expiryDateContinuity} onChange={setExpiryDateContinuity} className="w-full rounded-2xl border border-surface-border/50 bg-surface-raised px-3 py-3 text-sm text-ink-primary"/>
              <p className="mt-1 text-xs text-ink-muted">Informe apenas se conhecida. Não é a data de revisão nem autorização de dispensação.</p>
            </div>
            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-ink-primary">
                <Calendar size={13} className="text-violet-300" />
                Planejar próxima revisão da receita
              </label>
              <CustomDatePicker
                value={proximaRenovacao}
                onChange={setProximaRenovacao}
                className="w-full rounded-2xl border border-surface-border/50 bg-surface-raised px-3 py-3 text-sm text-ink-primary outline-none focus:border-violet-400/50"
              />
              <p className="mt-1.5 text-xs leading-4 text-ink-muted">
                O Vault sugere pela validade cadastrada, mas você pode usar o dia real em que pretende solicitar a próxima receita.
              </p>
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-ink-primary">
                <Stethoscope
                  size={
                    13
                  }
                  className="text-sky-400"
                />

                Médico
              </label>

              <HealthRelationPicker title="Selecionar prescritor" kind="doctor"
                value={
                  medicoId
                }
                onValueChange={
                  (
                    event
                  ) =>
                    setMedicoId(
                      event
                    )
                }
                className="w-full rounded-2xl border border-surface-border/50 bg-surface-raised px-3 py-3 text-sm text-ink-primary outline-none focus:border-ice/50"
              >
                <option value="">
                  Sem médico vinculado
                </option>

                {medicos.map(
                  (
                    medico
                  ) => (
                    <option
                      key={
                        medico.id
                      }
                      value={
                        medico.id
                      }
                    >
                      {medico.nome}
                      {medico.especialidade
                        ? ` · ${medico.especialidade}`
                        : ""}
                    </option>
                  )
                )}
              </HealthRelationPicker>
            </div>
            </>}
          </div>

          {planOnly ? (
            <div className="rounded-[24px] border border-violet-400/20 bg-violet-400/[0.05] p-4">
              <label className="mb-2 block text-xs font-semibold text-ink-primary">Dia em que vou solicitar a receita</label>
              <CustomDatePicker value={plannedDate} onChange={setPlannedDate} className="w-full rounded-2xl border border-surface-border/50 bg-surface-raised px-3 py-3 text-sm text-ink-primary" />
              <p className="mt-2 text-xs leading-5 text-ink-muted">Até esse dia, o Vault não tratará o planejamento como receita recebida. Se mudar de ideia, ajuste a data aqui.</p>
            </div>
          ) : <>

          <div className="rounded-[24px] border border-surface-border/50 bg-surface p-4">
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-xs font-semibold text-ink-primary">Anexo da receita</p><p className="mt-1 text-xs text-ink-muted">Foto ou PDF fica ligado a este registro, sem criar aquisição.</p></div>
              {attachmentName ? <button type="button" onClick={() => { setLocalFile(null); setAttachmentName(""); }} className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-400/20 text-rose-300" aria-label="Remover anexo"><X size={16}/></button> : null}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={(event) => handleAttachment(event)} />
            <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => handleAttachment(event, true)} />
            {attachmentName ? <div className="mt-3 break-all rounded-xl border border-emerald-400/20 bg-emerald-400/[0.06] px-3 py-3 text-xs font-semibold text-emerald-200">{attachmentName}{localFile?<span className="mt-1 block text-[9px] font-normal text-emerald-200/70">{formatPrescriptionAttachmentSize(localFile.size)} · validado antes do envio</span>:null}</div> : <div className="mt-3 grid grid-cols-2 gap-2"><button type="button" onClick={() => fileInputRef.current?.click()} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-400/20 bg-violet-400/[0.05] text-xs font-semibold text-violet-200"><Upload size={15}/>Escolher arquivo</button><button type="button" onClick={() => cameraInputRef.current?.click()} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] text-xs font-semibold text-emerald-200"><Camera size={15}/>Fotografar</button></div>}
            <p className="mt-2 text-xs text-ink-faint">Imagem ou PDF · máximo de 15 MB.</p>
          </div>

          {selectedMedicamento && (
            <div className="rounded-[26px] border border-emerald-400/20 bg-emerald-400/[0.05] p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  size={
                    17
                  }
                  className="mt-0.5 shrink-0 text-emerald-400"
                />

                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink-primary">
                    O que será atualizado
                  </p>

                  <p className="mt-1 text-xs leading-5 text-ink-muted">
                    A receita atual de{" "}
                    <strong className="text-ink-primary">
                      {selectedMedicamento.nome}
                    </strong>{" "}
                    passa a ser a de{" "}
                    {dataReceita
                      .split(
                        "-"
                      )
                      .reverse()
                      .join(
                        "/"
                      )}
                    {proximaRenovacao
                      ? `. A próxima referência de renovação fica em ${proximaRenovacao
                          .split(
                            "-"
                          )
                          .reverse()
                          .join(
                            "/"
                          )}.`
                      : "."}
                  </p>

                  <p className="mt-2 text-xs leading-4 text-emerald-300">
                    Estoque, farmácia, preço, quantidade e retirada agendada permanecem intactos.
                  </p>
                  {dataReceita>getLocalTodayISO()?<p className="mt-2 text-xs leading-4 text-violet-200">A data informada é futura. O registro continuará sendo apenas receita/documento e não confirmará recebimento, aquisição ou estoque.</p>:null}
                </div>
              </div>
            </div>
          )}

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
            placeholder="Ex.: receita renovada na consulta; compra será feita quando o estoque estiver próximo do fim."
            rows={
              4
            }
          />
          </>}
          </fieldset>

          <Button
            size="lg"
            fullWidth
            onClick={
              handleSave
            }
            disabled={
              saving ||
              !journalReady ||
              !activePersonId ||
              !selectedMedicamento ||
              (planOnly && !plannedDate)
            }
            className="flex items-center justify-center gap-2 shadow-lg shadow-ice/10"
          >
            {saving ? (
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

            {saving
              ? "Salvando..."
              : pendingRequestId ? "Retomar o mesmo registro" : planOnly ? "Salvar planejamento" : "Registrar nova receita"}
          </Button>
          {formError ? <p role="alert" aria-live="assertive" className="rounded-2xl border border-rose-400/25 bg-rose-400/[.06] px-3 py-3 text-xs leading-relaxed text-rose-200">{formError}</p> : null}
          {accessReview&&user?.id&&<Macro02InlineRecoveryR5 uid={user.id}/>}
          {preservedDocumentId&&<a href={withReturnTarget('/documentos/detalhes?id='+encodeURIComponent(preservedDocumentId),returnTo)} className="flex min-h-11 items-center text-sm font-semibold text-ice">Consultar documento registrado</a>}
        </section>
        <SimilarDocumentReviewSheet candidates={similarity.candidates} onDecision={similarity.decide}/>
      </main>
    </PageTransition>
  );
}

function ScopedNovaReceitaContent(){const {user}=useAuth();const {activePersonId}=useActivePersonId();const scope=JSON.stringify([user?.id,activePersonId]),lease=useMemo(()=>({scope}),[scope]),live=useRef<typeof lease|null>(lease);live.current=lease;useEffect(()=>{live.current=lease;return()=>{if(live.current===lease)live.current=null;};},[lease]);return <NovaReceitaContent key={scope} scopeGuard={()=>live.current===lease&&!!user?.id&&!!activePersonId}/>;}
export default function NovaReceitaPage() {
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
      <ScopedNovaReceitaContent />
    </Suspense>
  );
}
