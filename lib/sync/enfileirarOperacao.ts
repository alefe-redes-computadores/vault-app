// lib/sync/enfileirarOperacao.ts

import { atomicQueueKey,parseMedicationIntent,intentFromQueue } from "@/lib/dose-premium/atomic-envelope";
import { db } from "@/lib/db";

import type {
  SyncQueueItem,
} from "@/lib/types";

type Operacao =
  | "add"
  | "update"
  | "delete";

type QueuePayload =
  Record<
    string,
    unknown
  >;

type EnfileirarOperacaoOptions = {
  documentBefore?: import("@/lib/types").Document;
  dispatchSync?:
    boolean;
};

// ============================================================
// HELPERS
// ============================================================

function generateQueueId(): string {
  if (
    typeof crypto !==
      "undefined" &&
    crypto.randomUUID
  ) {
    return crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
    /[xy]/g,
    (
      c
    ) => {
      const r =
        (
          Math.random() *
          16
        ) |
        0;

      const v =
        c ===
        "x"
          ? r
          : (
              r &
              0x3
            ) |
            0x8;

      return v.toString(
        16
      );
    }
  );
}

function sanitizePayload(
  dados: unknown
): QueuePayload {
  if (
    !dados ||
    typeof dados !==
      "object" ||
    Array.isArray(
      dados
    )
  ) {
    return {};
  }

  const payload = {
    ...(dados as QueuePayload),
  };

  /*
   * `synced` pertence exclusivamente ao estado local.
   *
   * IMPORTANTE:
   * não removemos null.
   *
   * null possui significado semântico para atualizações:
   *
   *   undefined = campo ausente / não alterado
   *   null      = limpar valor remoto
   */
  delete payload.synced;

  return payload;
}

function mergePayloads(
  anterior: unknown,
  novo: QueuePayload
): QueuePayload {
  const payloadAnterior =
    anterior &&
    typeof anterior ===
      "object" &&
    !Array.isArray(
      anterior
    )
      ? (
          anterior as
            QueuePayload
        )
      : {};

  const merged = {
    ...payloadAnterior,
    ...novo,
  };

  delete merged.synced;

  return merged;
}

function resolverOperacao(
  operacaoAnterior:
    Operacao,
  novaOperacao:
    Operacao
): Operacao {
  if (
    operacaoAnterior ===
      "add" &&
    novaOperacao ===
      "update"
  ) {
    return "add";
  }

  if (
    operacaoAnterior ===
      "add" &&
    novaOperacao ===
      "add"
  ) {
    return "add";
  }

  if (
    novaOperacao ===
    "delete"
  ) {
    return "delete";
  }

  if (
    operacaoAnterior ===
      "delete" &&
    novaOperacao ===
      "add"
  ) {
    return "add";
  }

  if (
    operacaoAnterior ===
      "delete" &&
    novaOperacao ===
      "update"
  ) {
    return "add";
  }

  if (
    operacaoAnterior ===
      "update" &&
    novaOperacao ===
      "add"
  ) {
    return "update";
  }

  return novaOperacao;
}

// ============================================================
// DISPATCH
// ============================================================

export function solicitarProcessamentoSync(): void {
  if (
    typeof window ===
    "undefined"
  ) {
    return;
  }

  window.dispatchEvent(
    new Event(
      "sync:process"
    )
  );
}

// ============================================================
// ENFILEIRAR
// ============================================================

export async function enfileirarOperacao(
  tabela:
    SyncQueueItem["table"],
  operacao:
    Operacao,
  dados:
    unknown,
  options:
    EnfileirarOperacaoOptions = {}
): Promise<void> {
  const {
    dispatchSync =
      true,
  } =
    options;

  /*
   * Guarda anti-eco.
   */
  if (
    typeof window !==
      "undefined" &&
    window.__isCloudUpdate
  ) {
    // An explicit local writer must roll back its transaction if its intent
    // cannot be staged. A pull must never look like a successful local save.
    if (["medicamentos","renovacoes","retiradas","doseLogs"].includes(tabela))
      throw Error("Aguarde a atualização dos registros e tente novamente.");
    if(tabela==="documents"||tabela==="anexos_clinicos")throw Error("Aguarde a atualização dos documentos e tente novamente.");
    console.log(
      `[Anti-Eco] Ignorando operação na fila (${tabela}) porque o dado veio da nuvem.`
    );

    return;
  }

  const payloadNovo =
    sanitizePayload(
      dados
    );

  const id =
    typeof payloadNovo.id ===
      "string"
      ? payloadNovo.id
      : "";

  if (!id) {
    throw new Error(
      `[SyncQueue] Não foi possível enfileirar ${operacao} em "${tabela}": payload sem id.`
    );
  }

  if(payloadNovo.macro02_compound!==undefined)throw Error('Envelope composto exige staging transacional R6.');
  const atomic=payloadNovo.macro02_atomic===undefined?null:parseMedicationIntent(payloadNovo.macro02_atomic);
  const chave=atomic?atomicQueueKey(atomic):`${tabela}:${id}`;
  if(atomic)intentFromQueue({table:tabela,operation:operacao,chave,payload:payloadNovo});

  const agora =
    new Date()
      .toISOString();

  const existente =
    await db.syncQueue
      .where(
        "chave"
      )
      .equals(
        chave
      )
      .first();

  if(payloadNovo.hc_canonical!==undefined||existente?.payload.hc_canonical!==undefined)throw Error('Intenção CAS clínica imutável; não mesclar nem usar escritor legado.');
  const before=options.documentBefore;
  if(before && (tabela!=="documents" || before.id!==id || before.user_id!==payloadNovo.user_id || before.person_id!==payloadNovo.person_id))
    throw Error("O documento mudou de contexto.");
  if (!existente) {
    // Preserve the transactional read, including explicit nulls. A later
    // local edit must never replace the original remote comparison base.
    const image=before && before.synced===true
      ? Object.fromEntries(Object.entries(before).filter(([key])=>key!=="synced"))
      : undefined;
    await db.syncQueue.add({
      ...(image?{document_before:image}:{}),
      id:
        generateQueueId(),

      chave,

      table:
        tabela,

      operation:
        operacao,

      payload:
        payloadNovo,

      created_at:
        agora,

      updated_at:
        agora,

      retry_count:
        0,

      failed:
        false,
    });

    if (
      dispatchSync
    ) {
      solicitarProcessamentoSync();
    }

    return;
  }

  if(['doseLogs','medicamentos','renovacoes','retiradas'].includes(tabela)){
    const owner=payloadNovo.user_id;
    if(typeof owner!=='string'||!owner||existente.payload?.user_id!==owner)throw Error('Fila clínica com identidade conflitante; nenhuma intenção foi mesclada.');
  }
  if (["medicamentos","renovacoes","retiradas","doseLogs"].includes(tabela)) {
    const previous=existente.payload;
    if (existente.table!==tabela || previous.id!==id ||
        typeof payloadNovo.person_id!=="string" || !payloadNovo.person_id ||
        previous.person_id!==payloadNovo.person_id ||
        previous.macro02_atomic!==undefined || previous.macro02_metadata!==undefined ||
        previous.macro02_compound!==undefined || previous.legacy_recovery_id!==undefined)
      throw Error("Este envio já está vinculado a outro contexto ou operação. Reabra o registro.");
    if (tabela==="medicamentos" && operacao!=="delete") {
      // Omission cannot silently resurrect a stale pointer or a prior date.
      // Retain a previous value only if it still exists in the local row.
      // Explicit null is an intentional clear. Never synthesize a date.
      const inherited=["document_id","data_receita","proxima_renovacao"].filter(
        key=>payloadNovo[key]===undefined && previous[key]!==undefined
      );
      if (inherited.length) {
        const local=await db.medicamentos.get(id);
        if (!local || local.user_id!==payloadNovo.user_id || local.person_id!==payloadNovo.person_id)
          throw Error("Confira a pessoa e o cadastro antes de salvar.");
        for (const key of inherited) {
          const value=Reflect.get(local,key);
          // An already queued explicit clear survives the local undefined
          // representation. No new clear is inferred from an omission.
          if (value!==previous[key] && !(value===undefined && previous[key]===null))
            throw Error("O documento ou as datas mudaram. Confira a receita antes de salvar.");
          payloadNovo[key]=previous[key];
        }
      }
    }
  }
  if(tabela==='documents'&&(!payloadNovo.user_id||!payloadNovo.person_id||existente.payload?.user_id!==payloadNovo.user_id||existente.payload?.person_id!==payloadNovo.person_id))throw Error('Fila documental com contexto conflitante; nenhuma intenção foi mesclada.');
  if(tabela==='anexos_clinicos'&&(existente.table!==tabela||existente.payload?.id!==id||!payloadNovo.user_id||!payloadNovo.person_id||existente.payload?.user_id!==payloadNovo.user_id||existente.payload?.person_id!==payloadNovo.person_id))throw Error('Fila documental com contexto conflitante; nenhuma intenção foi mesclada.');
  if(existente.payload.macro02_compound!==undefined)throw Error('Envelope composto existente não pode ser mesclado.');
  if(atomic)throw Error("Intenção acoplada imutável já existe; não será mesclada.");
  const operacaoAnterior =
    existente.operation as
      Operacao;

  const operacaoResolvida =
    resolverOperacao(
      operacaoAnterior,
      operacao
    );

  const payloadResolvido =
    tabela==="documents" && operacao==="update" && before ? payloadNovo : mergePayloads(
      existente.payload,
      payloadNovo
    );

  await db.syncQueue.update(
    existente.id!,
    {
      table:
        tabela,

      operation:
        operacaoResolvida,

      payload:
        payloadResolvido,

      updated_at:
        agora,

      retry_count:
        0,

      failed:
        false,

      /*
       * Uma nova alteração válida reativa inclusive
       * itens anteriormente marcados com erro.
       */
      next_retry_at:
        null,
      eligibility_block:null,

      error:
        null,
    }
  );

  if (
    dispatchSync
  ) {
    solicitarProcessamentoSync();
  }
}

// ============================================================
// GLOBAL
// ============================================================

declare global {
  interface Window {
    __isCloudUpdate?:
      boolean;
  }
}