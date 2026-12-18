import type {GalleryUploadRef} from "@/lib/health-documents/gallery-upload-journal";
import {findSimilarDocuments,findClinicalGalleryCandidates,assertDocumentSimilarityApproval,DOCUMENT_REVIEW_CHANGED,type SimilarDocumentScope,type SimilarDocumentDraft,type SimilarDocumentApproval} from "@/lib/health-documents/similar-document-review";
import {prepareMacro02ClinicalWrite} from "@/lib/sync/macro02-authority";
import {runMacro02ResidualWrite} from "@/lib/sync/macro02-residual-write";
import {RESIDUAL_TABLES} from "@/lib/dose-premium/cutover-metadata-batch";
import {queuedDocumentReferenceRX04} from "@/lib/dose-premium/rx04-current-pointer";
import {planClinicalAttachmentNames,preserveClinicalAttachmentNames} from "@/lib/health-documents/attachment-presentation-names";
import { getLocalFirstAuthUser } from "@/lib/supabase/local-auth";
import {rememberDocumentCleanupH,forgetDocumentCleanupH} from "@/lib/health-reminders/document-expiry-cleanup-h";
// lib/repositories/documents.ts

import {
  db,
} from "@/lib/db";

import {
  enfileirarOperacao,
  solicitarProcessamentoSync,
} from "@/lib/sync/enfileirarOperacao";

import {
  supabase,
} from "@/lib/supabase/client";

import {
  cancelDocumentExpiryNotification,
  scheduleDocumentExpiryNotification,
} from "@/lib/notifications";

import {
  CATEGORIES,
} from "@/lib/types";

import type {
  Document,
  Medicamento,
} from "@/lib/types";

// ============================================================
// TIPOS
// ============================================================

type CreateDocumentInput =
  Omit<
    Document,
    | "id"
    | "user_id"
    | "person_id"
    | "created_at"
    | "updated_at"
    | "synced"
  > & {
    id?: string;
    person_id: string;
  };

type UpdateDocumentBase =
  Partial<
    Omit<
      Document,
      | "id"
      | "user_id"
      | "person_id"
      | "created_at"
      | "updated_at"
      | "synced"
      | "description"
      | "medico_id"
      | "hospital_id"
      | "entidade_tipo"
      | "entidade_id"
    >
  >;

/*
 * Semântica dos campos anuláveis:
 *
 * undefined = campo não participou da alteração
 * null      = limpar explicitamente
 * string    = definir/atualizar
 *
 * Essa distinção é necessária para o sync remoto não
 * ressuscitar valores que o usuário removeu localmente.
 */
type UpdateDocumentInput =
  UpdateDocumentBase & {
    description?:
      | string
      | null;

    medico_id?:
      | string
      | null;

    hospital_id?:
      | string
      | null;

    entidade_tipo?:
      | string
      | null;

    entidade_id?:
      | string
      | null;
  };

type HealthEntityType =
  | "medicamento"
  | "tratamento"
  | "cid"
  | "consulta"
  | "exame"
  | "cirurgia"
  | "registro_saude"
  | "renovacao";

interface EntityReference {
  entidade_tipo?:
    | string
    | null;

  entidade_id?:
    | string
    | null;
}

// ============================================================
// CONSTANTES
// ============================================================

// ============================================================
// HELPERS
// ============================================================

function requirePersonId(
  personId?: string
): string {
  const normalized =
    personId?.trim();

  if (
    !normalized
  ) {
    throw new Error(
      "Pessoa ativa não identificada."
    );
  }

  return normalized;
}

function requireDocumentId(
  id?: string
): string {
  const normalized =
    id?.trim();

  if (
    !normalized
  ) {
    throw new Error(
      "Documento não identificado."
    );
  }

  return normalized;
}

function generateId(): string {
  if (
    typeof crypto !==
      "undefined" &&
    typeof crypto.randomUUID ===
      "function"
  ) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}`;
}

function normalizeOptionalId(
  value?:
    | string
    | null
): string | undefined {
  const normalized =
    value?.trim();

  return normalized ||
    undefined;
}

function normalizeOptionalText(
  value?:
    | string
    | null
): string | undefined {
  const normalized =
    value?.trim();

  return normalized ||
    undefined;
}

function isHealthEntityType(
  value?: string
): value is HealthEntityType {
  return [
    "medicamento",
    "tratamento",
    "cid",
    "consulta",
    "exame",
    "cirurgia",
    "registro_saude",
    "renovacao",
  ].includes(
    value ||
      ""
  );
}

function hasOwn(
  object:
    object,
  key:
    PropertyKey
): boolean {
  return Object.prototype.hasOwnProperty.call(
    object,
    key
  );
}

// ============================================================
// AUTH
// ============================================================

async function getAuthenticatedUserId(): Promise<string> {
  const {
    data: {
      user,
    },
    error,
  } =
    await getLocalFirstAuthUser();

  if (
    error
  ) {
    throw error;
  }

  if (
    !user
  ) {
    throw new Error(
      "Usuário não autenticado."
    );
  }

  return user.id;
}

// ============================================================
// OWNERSHIP
// ============================================================

async function getDocumentForPerson(
  id: string,
  personId: string
): Promise<Document> {
  const document =
    await db.documents.get(
      id
    );

  if (
    !document ||
    document.person_id !==
      personId
  ) {
    throw new Error(
      "Documento não encontrado para a pessoa ativa."
    );
  }

  return document;
}

// ============================================================
// GLOBAL RELATIONS
// ============================================================

async function validateGlobalRelations(
  medicoId?: string,
  hospitalId?: string
): Promise<void> {
  if (
    medicoId
  ) {
    const medico =
      await db.medicos.get(
        medicoId
      );

    if (
      !medico
    ) {
      throw new Error(
        "Médico vinculado ao documento não foi encontrado."
      );
    }
  }

  if (
    hospitalId
  ) {
    const hospital =
      await db.hospitais.get(
        hospitalId
      );

    if (
      !hospital
    ) {
      throw new Error(
        "Hospital vinculado ao documento não foi encontrado."
      );
    }
  }
}

// ============================================================
// CANONICAL HEALTH RELATION
// ============================================================

async function validateHealthEntityReference(
  reference:
    EntityReference,
  personId:
    string,
  userId:string
): Promise<void> {
  const entidadeTipo =
    normalizeOptionalId(
      reference.entidade_tipo
    );

  const entidadeId =
    normalizeOptionalId(
      reference.entidade_id
    );

  if (
    !entidadeTipo &&
    !entidadeId
  ) {
    return;
  }

  if (
    !entidadeTipo ||
    !entidadeId
  ) {
    throw new Error(
      "O vínculo clínico do documento está incompleto."
    );
  }

  if (
    !isHealthEntityType(
      entidadeTipo
    )
  ) {
    throw new Error(
      "Tipo de vínculo clínico não suportado."
    );
  }

  let entity:
    | {
        person_id?: string;
        user_id?:string;
      }
    | undefined;

  switch (
    entidadeTipo
  ) {
    case "medicamento":
      entity =
        await db.medicamentos.get(
          entidadeId
        );
      break;

    case "tratamento":
      entity =
        await db.tratamentos.get(
          entidadeId
        );
      break;

    case "cid":
      entity =
        await db.cids.get(
          entidadeId
        );
      break;

    case "consulta":
      entity =
        await db.consultas.get(
          entidadeId
        );
      break;

    case "exame":
      entity =
        await db.exames.get(
          entidadeId
        );
      break;

    case "cirurgia":
      entity =
        await db.cirurgias.get(
          entidadeId
        );
      break;

    case "registro_saude":
      entity =
        await db.registros_saude.get(
          entidadeId
        );
      break;

    case "renovacao":
      entity =
        await db.renovacoes.get(
          entidadeId
        );
      break;
  }

  if (
    !entity ||
    entity.person_id !==
      personId || entity.user_id!==userId
  ) {
    throw new Error(
      "A entidade clínica vinculada ao documento não pertence à pessoa ativa."
    );
  }
}

// ============================================================
// RECEITA CANÔNICA DO MEDICAMENTO
// ============================================================

function getMetadataDate(
  metadata: Document["metadata"],
  key: string
): string {
  const value =
    metadata?.[key];

  return typeof value === "string"
    ? value.trim()
    : "";
}

function isMedicationPrescription(
  document: Pick<
    Document,
    | "category_id"
    | "type"
    | "entidade_tipo"
    | "entidade_id"
  >
): document is typeof document & {
  entidade_tipo: "medicamento";
  entidade_id: string;
} {
  return (
    document.category_id === "saude" &&
    document.type === "receita" &&
    document.entidade_tipo === "medicamento" &&
    Boolean(document.entidade_id)
  );
}

async function buildMedicationFromPrescription(
  document: Document,
  personId: string,
  now: string
): Promise<Medicamento | null> {
  if (
    !isMedicationPrescription(
      document
    )
  ) {
    return null;
  }

  const medicamento =
    await db.medicamentos.get(
      document.entidade_id
    );

  if (
    !medicamento ||
    medicamento.person_id !== personId || medicamento.user_id!==document.user_id
  ) {
    throw new Error(
      "O medicamento vinculado à receita não pertence à pessoa ativa."
    );
  }

  const dataReceita =
    getMetadataDate(
      document.metadata,
      "prescription_date"
    );

  const proximaRenovacao =
    getMetadataDate(
      document.metadata,
      "renewal_date"
    );

  return {
    ...medicamento,
    document_id: document.id,
    data_receita:
      dataReceita ||
      medicamento.data_receita ||
      "",
    proxima_renovacao:
      proximaRenovacao ||
      medicamento.proxima_renovacao ||
      "",
    updated_at: now,
    synced: false,
  };
}

async function reconcileDocumentExpiryNotification(
  document: Document
): Promise<void> {
  const documentId =
    document.id?.trim();

  if (
    !documentId
  ) {
    return;
  }

  try {
    const metadata =
      document.metadata || {};

    /*
     * Em Saúde, apenas Receita usa alerta documental.
     * renewal_date continua sendo próxima renovação e nunca
     * deve ser confundida com validade.
     */
    const isHealthPrescription =
      document.category_id ===
        "saude" &&
      document.type ===
        "receita";

    const scope={userId:document.user_id,personId:document.person_id};
    if(isHealthPrescription){
      try{await cancelDocumentExpiryNotification(documentId,scope);}
      finally{if(typeof window!=="undefined")window.dispatchEvent(new Event("vault:health-reminders-reconcile"));}
      return;
    }
    const isPersonalDocument =
      document.category_id !==
        "saude";

    const candidates =
      isHealthPrescription
        ? [
            metadata.expiry_date,
            metadata.expiration_date,
            metadata.validade,
          ]
        : isPersonalDocument
          ? [
              metadata.expiry_date,
              metadata.data_validade,
              metadata.validade,
            ]
          : [];

    const expiryDate =
      candidates.find(
        (
          value
        ) =>
          typeof value ===
            "string" &&
          value.trim().length >
            0
      );

    /*
     * Sem validade real, qualquer agendamento anterior deve
     * ser removido.
     */
    if (
      typeof expiryDate !==
        "string"
    ) {
      await cancelDocumentExpiryNotification(documentId,scope);

      return;
    }

    await scheduleDocumentExpiryNotification(
      documentId,
      document.title,
      expiryDate.trim(),
      CATEGORIES[
        document.category_id
      ]?.name ||
        "Documento",
      isHealthPrescription
        ? 7
        : 30,
      scope
    );
  } catch (
    error
  ) {
    /*
     * Uma falha do Android não desfaz o documento já salvo.
     */
    if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("vault:health-reminders-attempted",{detail:{status:"incomplete"}}));
  }
}

// ============================================================
// STORAGE
// ============================================================

// Previously committed attachments are not temporary uploads. A local edit
// or delete does not prove remote CAS/ACK or absence of references in other
// documents and clinical history. Keep the physical object until a separately
// authorized, server-side reference-safe reclamation contract exists.

// ============================================================
// REPOSITORY
// ============================================================

export const documentsRepository = {
  /** Local candidate read; never accepts a different authenticated account. */
  async findSimilar(scope:SimilarDocumentScope,draft:SimilarDocumentDraft){
    const personId=requirePersonId(scope.personId);
    const userId=await getAuthenticatedUserId();
    if(userId!==scope.userId)throw Error("A conta ativa mudou. Confira novamente.");
    if(draft.clinicalGalleryFileKind){
      return db.transaction("r",[db.persons,db.documents,db.anexos_clinicos],async()=>{
        const person=await db.persons.get(personId);
        if(person?.user_id!==userId)throw Error("Pessoa fora da conta ativa.");
        const [documents,legacy]=await Promise.all([
          db.documents.where("person_id").equals(personId).filter(row=>row.user_id===userId).toArray(),
          db.anexos_clinicos.where("person_id").equals(personId).filter(row=>row.user_id===userId).toArray(),
        ]);
        return findClinicalGalleryCandidates({userId,personId},draft,documents,legacy);
      });
    }
    const rows=await db.documents.where("person_id").equals(personId).filter(row=>row.user_id===userId).toArray();
    return findSimilarDocuments({userId,personId},draft,rows);
  },
  // ==========================================================
  // LIST
  // ==========================================================

  async getAll(
    personId: string
  ): Promise<Document[]> {
    const safePersonId =
      requirePersonId(
        personId
      );

    const documents =
      await db.documents
        .where(
          "person_id"
        )
        .equals(
          safePersonId
        )
        .toArray();

    return documents.sort(
      (
        a,
        b
      ) =>
        String(
          b.created_at ||
            ""
        ).localeCompare(
          String(
            a.created_at ||
              ""
          )
        )
    );
  },

  // ==========================================================
  // GET
  // ==========================================================

  async getById(
    id: string,
    personId: string
  ): Promise<Document | undefined> {
    const safeId =
      requireDocumentId(
        id
      );

    const safePersonId =
      requirePersonId(
        personId
      );

    const document =
      await db.documents.get(
        safeId
      );

    if (
      !document ||
      document.person_id !==
        safePersonId
    ) {
      return undefined;
    }

    return document;
  },

  // ==========================================================
  // CREATE
  // ==========================================================

  async create(
    data:
      CreateDocumentInput,
    options?:{deferPrescriptionPromotion?:boolean;similarityApproval?:SimilarDocumentApproval;expectedUserId?:string;requireSimilarityReview?:boolean;galleryUpload?:GalleryUploadRef}
  ): Promise<string> {
    const personId =
      requirePersonId(
        data.person_id
      );

    const userId =
      await getAuthenticatedUserId();

    if(options?.expectedUserId!==undefined&&userId!==options.expectedUserId)throw Error("A conta ativa mudou. Confira novamente.");

    const medicoId =
      normalizeOptionalId(
        data.medico_id
      );

    const hospitalId =
      normalizeOptionalId(
        data.hospital_id
      );

    const entidadeTipo =
      normalizeOptionalId(
        data.entidade_tipo
      );

    const entidadeId =
      normalizeOptionalId(
        data.entidade_id
      );

    await Promise.all([
      validateGlobalRelations(
        medicoId,
        hospitalId
      ),

      data.category_id ===
      "saude"
        ? validateHealthEntityReference(
            {
              entidade_tipo:
                entidadeTipo,

              entidade_id:
                entidadeId,
            },
            personId,userId
          )
        : Promise.resolve(),
    ]);

    const now =
      new Date().toISOString();

    const docId =
      data.id?.trim() ||
      generateId();

    const {
      id:
        _ignoredId,

      person_id:
        _ignoredPersonId,

      ...documentData
    } =
      data;

    const document:
      Document = {
        ...documentData,
        attachments:planClinicalAttachmentNames(documentData,data.attachments||[],now).attachments,

        id:
          docId,

        user_id:
          userId,

        person_id:
          personId,

        description:
          normalizeOptionalText(
            data.description
          ),

        medico_id:
          medicoId,

        hospital_id:
          hospitalId,

        entidade_tipo:
          entidadeTipo,

        entidade_id:
          entidadeId,

        created_at:
          now,

        updated_at:
          now,

        synced:
          false,
      };

    /*
     * Uma nova Receita vinculada canonicamente a um medicamento
     * passa a ser a receita atual dele. O histórico documental
     * permanece intacto; somente o ponteiro e as datas correntes
     * do medicamento são promovidos atomicamente.
     */
    // RX04: the caller explicitly registers the prescription through the
    // canonical renewal writer. A document-only step must not enqueue a
    // second legacy medication update before that writer checks its queue.
    if(options?.deferPrescriptionPromotion&&!isMedicationPrescription(document))throw Error("Confira o documento da receita.");
    const galleryUpload=options?.galleryUpload;
    if(galleryUpload&&(options?.expectedUserId!==userId||document.category_id!=="pessoal"||document.type!=="outro"||docId!==galleryUpload.id||document.attachments.length!==1||document.attachments[0].id!==galleryUpload.id))throw Error("Confira o contexto do arquivo.");
    const galleryJournal=galleryUpload?await import("@/lib/health-documents/gallery-upload-journal"):null;
    const authority=!options?.deferPrescriptionPromotion&&isMedicationPrescription(document)
      ?await prepareMacro02ClinicalWrite(userId):null;

    await db.transaction(
      "rw",
      [
        db.documents,
        db.medicamentos,
        db.syncQueue,
        ...(options?.expectedUserId!==undefined?[db.persons]:[]),
        ...(galleryUpload?[db.table("vital_drafts")]:[]),
        ...(authority?.writer==="premium"?RESIDUAL_TABLES.filter(t=>t!=="medicamentos").map(t=>db.table(t)):[]),
        ...(authority?.localIntent?[db.table('macro02_device_enrollment')]:[]),
      ],
      async () => {
        if(options?.expectedUserId!==undefined){
          const person=await db.persons.get(personId);
          if(person?.user_id!==userId)throw Error("Pessoa fora da conta ativa.");
        }
        if(options?.similarityApproval||options?.requireSimilarityReview){
          const rows=await db.documents.where("person_id").equals(personId).filter(row=>row.user_id===userId).toArray();
          if(options.similarityApproval)assertDocumentSimilarityApproval(options.similarityApproval,{userId,personId},document,rows);
          else if(findSimilarDocuments({userId,personId},document,rows).length)throw Error(DOCUMENT_REVIEW_CHANGED);
        }
        if(options?.deferPrescriptionPromotion){
          const med=await db.medicamentos.get(document.entidade_id!);
          if(!med||med.user_id!==userId||med.person_id!==personId||document.metadata?.medicamento_id!==med.id||document.metadata?.dosage!==med.dosagem)throw Error("Confira o medicamento da receita.");
        }
        if(galleryUpload&&await db.syncQueue.where("chave").equals("documents:"+docId).first())throw Error("Confira o envio existente antes de salvar.");
        await db.documents.add(
          document
        );

        await enfileirarOperacao(
          "documents",
          "add",
          document,
          {
            dispatchSync:
              false,
          }
        );

        if(galleryUpload&&galleryJournal)await galleryJournal.consumeGalleryUpload(galleryUpload,{userId,personId},"pessoal",docId,document.attachments[0].url);
        if(authority){
          // The document and its ordinary outbox already exist in this outer
          // transaction. The existing clinical writer snapshots them unchanged
          // and validates only its protected medication metadata mutation.
          // Any nested failure aborts the entire document creation.
          await runMacro02ResidualWrite(authority,userId,[db.documents,db.medicamentos,db.syncQueue],async()=>{
            const medicamentoAtualizado=await buildMedicationFromPrescription(document,personId,now);
            if(!medicamentoAtualizado)throw Error("Confira o medicamento da receita.");
            await db.medicamentos.put(medicamentoAtualizado);
            await enfileirarOperacao("medicamentos","update",medicamentoAtualizado,{dispatchSync:false});
          },"medication-metadata");
        }
      }
    );

    solicitarProcessamentoSync();

    await reconcileDocumentExpiryNotification(
      document
    );

    return docId;
  },

  // ==========================================================
  // UPDATE
  // ==========================================================

  /** Presentation-only, one scoped transaction, no Storage calls or prescription changes.
   * The UI preview must match the exact current document revision. */
  async regularizeAttachmentNames(id:string,personId:string,expectedRevision:string):Promise<number>{
    const safeId=requireDocumentId(id),safePersonId=requirePersonId(personId),userId=await getAuthenticatedUserId();
    const changed=await db.transaction("rw",[db.documents,db.syncQueue],async()=>{
      const current=await getDocumentForPerson(safeId,safePersonId);
      if(current.user_id!==userId||current.category_id!=="saude")throw Error("Documento fora da pessoa ativa.");
      if(current.updated_at!==expectedRevision)throw Error("O documento mudou. Confira novamente os nomes.");
      const now=new Date().toISOString(),plan=planClinicalAttachmentNames(current,current.attachments||[],now);
      if(!plan.changed)return 0;
      const next={...current,attachments:plan.attachments,updated_at:now,synced:false};
      await db.documents.put(next);
      const observed=await db.documents.get(safeId);
      if(!observed||observed.user_id!==userId||observed.person_id!==safePersonId||JSON.stringify(observed.attachments)!==JSON.stringify(plan.attachments))throw Error("Não foi possível confirmar os nomes dos arquivos.");
      await enfileirarOperacao("documents","update",next,{dispatchSync:false,documentBefore:current});
      return plan.changed;
    });
    if(changed)solicitarProcessamentoSync();
    return changed;
  },

  async update(
    id: string,
    personId: string,
    data:
      UpdateDocumentInput,
    review?:{id:string;revision?:string;approval?:SimilarDocumentApproval;assertCurrent?:()=>void}
  ): Promise<string> {
    const safeId =
      requireDocumentId(
        id
      );

    const safePersonId =
      requirePersonId(
        personId
      );

    const userId =
      await getAuthenticatedUserId();

    const existing =
      await getDocumentForPerson(
        safeId,
        safePersonId
      );

    if (
      existing.user_id &&
      existing.user_id !==
        userId
    ) {
      throw new Error(
        "Documento não pertence ao usuário autenticado."
      );
    }

    // ========================================================
    // TARGET CATEGORY
    // ========================================================

    const targetCategory =
      data.category_id ??
      existing.category_id;

    // ========================================================
    // DESCRIPTION
    //
    // undefined = não alterar
    // null      = limpar
    // string    = definir
    // ========================================================

    const description =
      hasOwn(
        data,
        "description"
      )
        ? normalizeOptionalText(
            data.description
          )
        : existing.description;

    // ========================================================
    // OPTIONAL GLOBAL RELATIONS
    // ========================================================

    const medicoId =
      hasOwn(
        data,
        "medico_id"
      )
        ? normalizeOptionalId(
            data.medico_id
          )
        : existing.medico_id;

    const hospitalId =
      hasOwn(
        data,
        "hospital_id"
      )
        ? normalizeOptionalId(
            data.hospital_id
          )
        : existing.hospital_id;

    // ========================================================
    // CANONICAL RELATION
    // ========================================================

    const entidadeTipo =
      hasOwn(
        data,
        "entidade_tipo"
      )
        ? normalizeOptionalId(
            data.entidade_tipo
          )
        : existing.entidade_tipo;

    const entidadeId =
      hasOwn(
        data,
        "entidade_id"
      )
        ? normalizeOptionalId(
            data.entidade_id
          )
        : existing.entidade_id;

    await Promise.all([
      validateGlobalRelations(
        medicoId,
        hospitalId
      ),

      targetCategory ===
      "saude"
        ? validateHealthEntityReference(
            {
              entidade_tipo:
                entidadeTipo,

              entidade_id:
                entidadeId,
            },
            safePersonId,userId
          )
        : Promise.resolve(),
    ]);

    // ========================================================
    // ATTACHMENTS
    // ========================================================

    const incomingAttachments =
      hasOwn(
        data,
        "attachments"
      )
        ? data.attachments ||
          []
        : existing.attachments ||
          [];

    const oldAttachmentIds=new Set((existing.attachments||[]).map(a=>a.id));
    const nextAttachments=planClinicalAttachmentNames({type:data.type??existing.type,title:data.title??existing.title,metadata:data.metadata??existing.metadata,category_id:targetCategory},preserveClinicalAttachmentNames(existing.attachments||[],incomingAttachments),new Date().toISOString(),new Set(incomingAttachments.filter(a=>!oldAttachmentIds.has(a.id)).map(a=>a.id))).attachments;
    // ========================================================
    // PAYLOAD
    // ========================================================

    const now =
      new Date().toISOString();

    const rawPayload:
      Record<
        string,
        unknown
      > = {
        ...data,
        ...(hasOwn(data,"attachments")?{attachments:nextAttachments}:{}),

        updated_at:
          now,

        synced:
          false,
      };

    /*
     * Para todos os campos com semântica explícita de limpeza,
     * mantemos null no payload local/sync.
     */

    if (
      hasOwn(
        data,
        "description"
      )
    ) {
      rawPayload.description =
        description ??
        null;
    }

    if (
      hasOwn(
        data,
        "medico_id"
      )
    ) {
      rawPayload.medico_id =
        medicoId ??
        null;
    }

    if (
      hasOwn(
        data,
        "hospital_id"
      )
    ) {
      rawPayload.hospital_id =
        hospitalId ??
        null;
    }

    if (
      hasOwn(
        data,
        "entidade_tipo"
      )
    ) {
      rawPayload.entidade_tipo =
        entidadeTipo ??
        null;
    }

    if (
      hasOwn(
        data,
        "entidade_id"
      )
    ) {
      rawPayload.entidade_id =
        entidadeId ??
        null;
    }

    delete rawPayload.id;
    delete rawPayload.user_id;
    delete rawPayload.person_id;
    delete rawPayload.created_at;

    /*
     * undefined nunca deve chegar ao Dexie/sync.
     * null deve permanecer intacto.
     */
    const payload =
      Object.fromEntries(
        Object.entries(
          rawPayload
        ).filter(
          (
            [
              ,
              value,
            ]
          ) =>
            value !==
            undefined
        )
      ) as unknown as
        Partial<Document>;

    await db.transaction(
      "rw",
      [
        db.documents,db.medicamentos,db.renovacoes,db.fornecimento_documentos,
        db.exames,db.consultas,db.cirurgias,
        db.syncQueue,
      ],
      async () => {
        const fresh=await db.documents.get(safeId);
        if(!fresh||fresh.user_id!==userId||fresh.person_id!==safePersonId||fresh.updated_at!==existing.updated_at)
          throw Error("O documento mudou. Confira novamente antes de salvar.");
        const proposed={...fresh,...payload};
        if(review){
          review.assertCurrent?.();
          if(review.id!==safeId||review.revision!==fresh.updated_at)throw Error(DOCUMENT_REVIEW_CHANGED);
          const peers=await db.documents.where("person_id").equals(safePersonId).filter(row=>row.user_id===userId&&row.id!==safeId).toArray();
          if(review.approval)assertDocumentSimilarityApproval(review.approval,{userId,personId:safePersonId},proposed,peers);
          else if(findSimilarDocuments({userId,personId:safePersonId},proposed,peers).length)throw Error(DOCUMENT_REVIEW_CHANGED);
        }
        const identity=(d:Document)=>JSON.stringify([d.category_id,d.type,d.entidade_tipo,d.entidade_id,d.vault_id,
          d.metadata?.medicamento_id,d.metadata?.dosage,d.metadata?.prescription_date]);
        const urls=new Set(proposed.attachments?.map(file=>file.url));
        const removed=fresh.type==="receita"&&fresh.attachments?.some(file=>!urls.has(file.url));
        if(removed||identity(fresh)!==identity(proposed)){
          if((await db.syncQueue.toArray()).some(q=>queuedDocumentReferenceRX04(q.payload,safeId)))throw Error("Aguarde a confirmação dos vínculos pendentes antes de alterar este documento.");
          for(const table of [db.medicamentos,db.renovacoes,db.fornecimento_documentos,db.exames,db.consultas,db.cirurgias]){
            if(await table.where("document_id").equals(safeId).first())
              throw Error("Este documento está vinculado ao cuidado. Preserve o original e vincule uma nova versão.");
          }
        }
        review?.assertCurrent?.();
        const updated =
          await db.documents.update(
            safeId,
            payload
          );

        if (
          updated ===
          0
        ) {
          throw new Error(
            "Não foi possível atualizar o documento."
          );
        }

        const updatedDocument =
          await db.documents.get(
            safeId
          );

        if (
          !updatedDocument ||
          updatedDocument.person_id !==
            safePersonId
        ) {
          throw new Error(
            "Falha ao reler o documento atualizado."
          );
        }

        await enfileirarOperacao(
          "documents",
          "update",
          updatedDocument,
          {
            documentBefore:fresh,
            dispatchSync:
              false,
          }
        );
        review?.assertCurrent?.();
      }
    );

    solicitarProcessamentoSync();

    const persistedDocument =
      await getDocumentForPerson(
        safeId,
        safePersonId
      );

    await reconcileDocumentExpiryNotification(
      persistedDocument
    );

    // No physical reclamation based solely on a local commit.

    return safeId;
  },

  // ==========================================================
  // DELETE
  // ==========================================================

  async delete(
    id: string,
    personId: string
  ): Promise<string> {
    const safeId =
      requireDocumentId(
        id
      );

    const safePersonId =
      requirePersonId(
        personId
      );

    const userId =
      await getAuthenticatedUserId();

    const document =
      await getDocumentForPerson(
        safeId,
        safePersonId
      );

    if (
      document.user_id &&
      document.user_id !==
        userId
    ) {
      throw new Error(
        "Documento não pertence ao usuário autenticado."
      );
    }

    await db.transaction(
      "rw",
      [
        db.documents,
        db.medicamentos,
        db.renovacoes,
        db.fornecimento_documentos,
        db.exames,db.consultas,db.cirurgias,
        db.syncQueue,
      ],
      async () => {
        const current =
          await db.documents.get(
            safeId
          );

        if (
          !current ||
          current.person_id !==
            safePersonId || current.user_id!==userId || current.updated_at!==document.updated_at
        ) {
          throw new Error(
            "Documento não encontrado para a pessoa ativa."
          );
        }

        const linkedMedications =
          await db.medicamentos
            .where("person_id")
            .equals(safePersonId)
            .filter(
              (medication) =>
                medication.user_id === userId &&
                medication.document_id === safeId
            )
            .toArray();

        // Never repair a protected medication by the legacy queue. A linked
        // clinical document must survive until its canonical relationships
        // have been reconciled; local deletion is not a remote unlink ACK.
        if(linkedMedications.length||
          await db.renovacoes.where("document_id").equals(safeId).count()||
          await db.fornecimento_documentos.where("document_id").equals(safeId).count()||
          await db.exames.where("document_id").equals(safeId).count()||
          await db.consultas.where("document_id").equals(safeId).count()||
          await db.cirurgias.where("document_id").equals(safeId).count()){
          throw Error("Este documento está vinculado ao cuidado. Preserve o histórico e revise os vínculos antes de excluí-lo.");
        }
        if((await db.syncQueue.toArray()).some(q=>queuedDocumentReferenceRX04(q.payload,safeId)))throw Error("Aguarde a confirmação dos vínculos pendentes antes de excluir este documento.");

        // A legacy creation may already exist remotely after a lost response.
        // Keep its full local record until a comparison base can be proven.
        if(current.synced!==true){
          const pending=await db.syncQueue.where("chave").equals("documents:"+safeId).first();
          if(!pending?.document_before&&!pending?.document_dispatch)
            throw Error("Aguarde a confirmação do envio antes de excluir este documento.");
        }

        await db.documents.delete(
          safeId
        );

        await enfileirarOperacao(
          "documents",
          "delete",
          {
            id:
              safeId,

            user_id:
              userId,

            person_id:
              safePersonId,
          },
          {
            documentBefore:current,
            dispatchSync:
              false,
          }
        );
      }
    );

    // The write and outbox are already committed. Persist a device-only
    // retry intent before waking remote sync; do not turn native failure into
    // an apparent failure of the document deletion.
    const reminderScope={userId,personId:safePersonId,documentId:safeId};
    rememberDocumentCleanupH(reminderScope);
    solicitarProcessamentoSync();
    try {
      await cancelDocumentExpiryNotification(safeId,reminderScope);
      forgetDocumentCleanupH(reminderScope);
    }catch{
      if(typeof window!=="undefined")window.dispatchEvent(new CustomEvent("vault:health-reminders-attempted",{detail:{status:"incomplete"}}));
    }finally {
      // The document is committed locally. Canonical prescription events must
      // reproject from persisted data rather than the old document snapshot.
      if(typeof window!=="undefined")window.dispatchEvent(new Event("vault:health-reminders-reconcile"));
    }

    // A logical deletion is queued; it is not proof of safe physical erasure.

    return safeId;
  },

  // ==========================================================
  // FAVORITE
  // ==========================================================

  async favorite(
    id: string,
    personId: string
  ): Promise<string> {
    const safeId =
      requireDocumentId(
        id
      );

    const safePersonId =
      requirePersonId(
        personId
      );

    const userId =
      await getAuthenticatedUserId();

    const document =
      await getDocumentForPerson(
        safeId,
        safePersonId
      );

    if (
      document.user_id &&
      document.user_id !==
        userId
    ) {
      throw new Error(
        "Documento não pertence ao usuário autenticado."
      );
    }

    const now =
      new Date().toISOString();

    await db.transaction(
      "rw",
      [
        db.documents,
        db.syncQueue,
      ],
      async () => {
        const fresh=await db.documents.get(safeId);
        if(!fresh||fresh.user_id!==userId||fresh.person_id!==safePersonId||fresh.updated_at!==document.updated_at||fresh.is_favorite!==document.is_favorite)throw Error("O documento mudou. Confira novamente.");
        const updated =
          await db.documents.update(
            safeId,
            {
              is_favorite:
                !document.is_favorite,

              updated_at:
                now,

              synced:
                false,
            }
          );

        if (
          updated ===
          0
        ) {
          throw new Error(
            "Não foi possível atualizar o documento."
          );
        }

        const updatedDocument =
          await db.documents.get(
            safeId
          );

        if (
          !updatedDocument ||
          updatedDocument.person_id !==
            safePersonId
        ) {
          throw new Error(
            "Falha ao reler o documento atualizado."
          );
        }

        await enfileirarOperacao(
          "documents",
          "update",
          updatedDocument,
          {
            documentBefore:fresh,
            dispatchSync:
              false,
          }
        );
      }
    );

    solicitarProcessamentoSync();

    return safeId;
  },
};

export async function regularizeScopedDocumentAttachmentNames(personId: string): Promise<number> {
  const safePersonId = personId.trim();
  if (!safePersonId) return 0;
  const { data: { user } } = await getLocalFirstAuthUser();
  if (!user?.id) return 0;

  const {
    isGenericAttachmentName,
    buildIntelligentAttachmentName,
  } = await import("@/lib/health-documents/attachment-presentation-names");

  const docs = await db.documents
    .where("person_id")
    .equals(safePersonId)
    .filter((d) => d.user_id === user.id && !d.deleted_at && Array.isArray(d.attachments) && d.attachments.length > 0)
    .toArray();

  if (!docs.length) return 0;
  const meds = await db.medicamentos.where("person_id").equals(safePersonId).filter((m) => m.user_id === user.id).toArray();
  const medById = new Map(meds.filter((m) => m.id).map((m) => [m.id!, m]));

  let regularized = 0;
  const now = new Date().toISOString();

  for (const doc of docs) {
    if (!doc.id) continue;
    const med =
      (doc.entidade_tipo === "medicamento" && doc.entidade_id ? medById.get(doc.entidade_id) : undefined) ??
      (typeof doc.metadata?.medicamento_id === "string" ? medById.get(doc.metadata.medicamento_id) : undefined);

    const dateIso =
      (typeof doc.metadata?.prescription_date === "string" && doc.metadata.prescription_date) ||
      (typeof doc.metadata?.data_exame === "string" && doc.metadata.data_exame) ||
      (typeof doc.metadata?.date === "string" && doc.metadata.date) ||
      doc.created_at?.slice(0, 10) ||
      undefined;

    let changed = false;
    const nextAttachments = doc.attachments.map((att, index) => {
      if (!att || att.display_name_origin === "manual") return att;
      if (att.display_name && !isGenericAttachmentName(att.display_name)) return att;
      if (!isGenericAttachmentName(att.name)) return att;

      const intelligent = buildIntelligentAttachmentName({
        docType: doc.type,
        docTitle: doc.title,
        entityName: med?.nome,
        presentation: med?.dosagem,
        dateIso,
        originalName: att.original_name || att.name,
        index,
        total: doc.attachments.length,
      });

      if (!intelligent || intelligent === att.name || isGenericAttachmentName(intelligent)) return att;
      changed = true;
      return {
        ...att,
        original_name: att.original_name || att.name,
        display_name: intelligent,
        display_name_origin: "document_context_v1" as const,
        display_name_at: now,
      };
    });

    if (changed) {
      try {
        await documentsRepository.update(doc.id, safePersonId, { attachments: nextAttachments });
        regularized++;
      } catch {
        // Non-blocking best-effort per document; concurrent edits stay untouched.
      }
    }
  }

  return regularized;
}

export async function restoreOriginalAttachmentName(
  docId: string,
  personId: string,
  attachmentId: string
): Promise<boolean> {
  const safePersonId = personId.trim();
  if (!safePersonId || !docId) return false;
  const { data: { user } } = await getLocalFirstAuthUser();
  if (!user?.id) return false;

  const doc = await db.documents.get(docId);
  if (!doc || doc.user_id !== user.id || doc.person_id !== safePersonId) return false;

  let changed = false;
  const nextAttachments = doc.attachments.map((att) => {
    if (att.id !== attachmentId || !att.original_name) return att;
    changed = true;
    return {
      ...att,
      name: att.original_name,
      display_name: undefined,
      display_name_origin: undefined,
      display_name_at: undefined,
    };
  });

  if (!changed) return false;
  await documentsRepository.update(docId, safePersonId, { attachments: nextAttachments });
  return true;
}
