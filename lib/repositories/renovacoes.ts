import {HABITUAL_SUPPLY_FIELDS,hasIndependentAcquisitionDecision,shouldPreserveIndependentSupply,supplyDecisionNotes} from "@/lib/health-supply/independent-acquisition";
import {assertNoInterruptedPrescriptionEditRX04} from "@/lib/health-documents/prescription-request-rx04";
import {isCurrentPointerChangeRX04,pureRx04} from "@/lib/dose-premium/rx04-current-pointer";
import {RESIDUAL_TABLES} from "@/lib/dose-premium/cutover-metadata-batch";
import {captureReceiptAppearanceM129} from "@/lib/medications/manufacturer-transition-m129";
import { isFutureAcquisition, isPrescriptionOnly, isExplicitPrescriptionDocument } from "@/lib/health-supply/renewal-event";
import {captureCompoundLocalR6,stageCompoundR6} from '@/lib/sync/macro02-compound-r6';
import {makeMacro02CompoundR6} from '@/lib/dose-premium/cutover-compound-r6';
import {metadataPendingProtection} from '@/lib/dose-premium/cutover-metadata-pending';
import {requireMacro02AtomicEpoch} from '@/lib/dose-premium/cutover-active-queue-r5';
import {runMacro02ResidualWrite} from "@/lib/sync/macro02-residual-write";
import {prepareMacro02ClinicalWrite} from "@/lib/sync/macro02-authority";
import {atomicQueueKey,nextAtomicPosition,parseStockAtomicIntent} from '@/lib/dose-premium/atomic-envelope';
import {observedStockContext} from '@/lib/dose-premium/stock-context';
import {countOperationIdentity} from '@/lib/dose-premium/stock-chronology';
import {acquisitionWire,acquisitionMedicationPatch,withdrawalReceiptWire} from '@/lib/dose-premium/acquisition-wire';
import {cycleAfterAcquisition, captureStockCount, type StockCountSnapshot} from "@/lib/dose-premium/stock-cycle";
import { getLocalFirstAuthUser } from "@/lib/supabase/local-auth";
// lib/repositories/renovacoes.ts

import { db } from "@/lib/db";
import { supabase } from "@/lib/supabase/client";

import {
  enfileirarOperacao,
  solicitarProcessamentoSync,
} from "@/lib/sync/enfileirarOperacao";

import {
  getLocalTodayISO,
} from "@/lib/health-utils";

import { detachOrDeleteRetiradaFromRenovacao, reconcileScheduledRetiradaFromRenovacao } from "@/lib/repositories/retiradas";
import { clinicalA1Repository } from "@/lib/clinical-a1/repository";
import { captureHistoricalLocationA3, recordLocationChangeA3 } from "@/lib/health-supply/a3-historical-locations";

import type {
  Farmacia,
  Medicamento,
  Medico,
  Renovacao,
} from "@/lib/types";

// ============================================================
// TIPOS
// ============================================================

type RenovacaoCreateInput = Omit<
  Renovacao,
  | "id"
  | "user_id"
  | "created_at"
  | "updated_at"
  | "synced"
  | "person_id"
  | "medicamento_nome"
  | "medicamento_dosagem"
> & {
  person_id: string;
};

type NullableRenovacaoFields = {
  document_id?: string | null;

  medico_id?: string | null;
  farmacia_id?: string | null;
  hospital_id?: string | null;
  local_id?: string | null;

  medicamento_nome?: string | null;
  medicamento_dosagem?: string | null;

  data_aquisicao?: string | null;

  quantidade?: number | null;
  preco?: number | null;

  lote?: string | null;
  validade_produto?: string | null;

  anexo_url?: string | null;
  observacoes?: string | null;

  data_proxima_retirada?: string | null;
  data_retorno_sus?: string | null;
};

type RenovacaoUpdateBase = Partial<
  Omit<
    Renovacao,
    | "id"
    | "user_id"
    | "person_id"
    | "created_at"
    | "updated_at"
    | "synced"
  >
>;

type RenovacaoUpdateInput = Omit<
  RenovacaoUpdateBase,
  keyof NullableRenovacaoFields
> &
  NullableRenovacaoFields;

export type RenovacaoCreateOptions = {
  proximaRenovacao?: string | null;
  retiradaId?: string;
  /** Explicit receipt-document relation; never automatically inherited from the medication. */
  prescriptionDocumentId?: string;
  /** Explicit RX04 document-only creation followed by one canonical receipt. */
  canonicalPrescriptionDocument?: boolean;

  /**
   * Registra apenas a nova prescrição/receita.
   *
   * Não representa compra ou retirada e, portanto:
   * - não cria data de aquisição;
   * - não altera estoque;
   * - não altera farmácia/tipo de aquisição atual do medicamento;
   * - não cria/reconcilia Retirada.
   */
  somenteReceita?: boolean;
  /** Explicit A1 predecessor selection; never invent a succession from the calendar. */
  previousPrescriptionId?: string | null;
  prescriptionLinkType?: "renovacao" | "substituicao";

  /**
   * Registra somente compra/retirada e seus efeitos logísticos.
   * Preserva prescrição, validade e planejamento do medicamento.
   */
  somenteAquisicao?: boolean;
  /** Independent purchase: preserve habitual origin, establishment and public return. */
  preservarOrigemPontual?: boolean;
  /** AQ03: snapshot the current visual cadastro in the same new receipt, not the physical package. */
  captureManufacturerAppearance?: boolean;

  /** Explicit user-counted stock before the acquisition (including zero).
   * Required when the prior balance is unknown; never inferred from purchase quantity. */
  initialStockQuantity?: number;
  /** M62: explicitly COUNTED CURRENT balance after a backdated acquisition;
   * never treat it as the historical quantity acquired. */
  countedCurrentStock?: number;
  /** Optimistic guard: value seen before the form opened; null = unknown. */
  expectedCurrentStock?: number | null;
  expectedStockCycleSnapshot?:StockCountSnapshot;
};

// ============================================================
// HELPERS
// ============================================================

function requirePersonId(
  personId?: string
): string {
  const normalized =
    personId?.trim();

  if (!normalized) {
    throw new Error(
      "Pessoa ativa não identificada."
    );
  }

  return normalized;
}

function requireRenovacaoId(
  id?: string
): string {
  const normalized =
    id?.trim();

  if (!normalized) {
    throw new Error(
      "Renovação não identificada."
    );
  }

  return normalized;
}

function requireMedicamentoId(
  medicamentoId?: string
): string {
  const normalized =
    medicamentoId?.trim();

  if (!normalized) {
    throw new Error(
      "Medicamento não identificado."
    );
  }

  return normalized;
}

function requireDate(
  value: string | null | undefined,
  field: string
): string {
  const normalized =
    value?.trim();

  if (!normalized) {
    throw new Error(
      `${field} não informada.`
    );
  }

  const match =
    /^(\d{4})-(\d{2})-(\d{2})$/.exec(
      normalized
    );

  if (!match) {
    throw new Error(
      `${field} inválida.`
    );
  }

  const year =
    Number(match[1]);

  const month =
    Number(match[2]);

  const day =
    Number(match[3]);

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
    throw new Error(
      `${field} inválida.`
    );
  }

  return normalized;
}

function normalizeOptionalDate(
  value: string | null | undefined,
  field: string
): string | null | undefined {
  if (
    value === undefined
  ) {
    return undefined;
  }

  if (
    value === null
  ) {
    return null;
  }

  const normalized =
    value.trim();

  if (!normalized) {
    return null;
  }

  return requireDate(
    normalized,
    field
  );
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

function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Remove somente propriedades undefined.
 *
 * null é preservado deliberadamente porque representa
 * limpeza explícita em campos nullable.
 */
function removeUndefined<
  T extends object,
>(
  value: T
): T {
  return Object.fromEntries(
    Object.entries(
      value
    ).filter(
      (
        [, item]
      ) =>
        item !==
        undefined
    )
  ) as T;
}

function getEffectiveAcquisitionDate(
  renovacao: Renovacao
): string {
  return (
    renovacao.data_aquisicao?.trim() ||
    renovacao.data?.trim() ||
    ""
  );
}

function sortRenovacoes(
  renovacoes: Renovacao[]
): Renovacao[] {
  return [
    ...renovacoes,
  ].sort(
    (
      a,
      b
    ) => {
      const dateCompare =
        getEffectiveAcquisitionDate(
          b
        ).localeCompare(
          getEffectiveAcquisitionDate(
            a
          )
        );

      if (
        dateCompare !==
        0
      ) {
        return dateCompare;
      }

      return String(
        b.created_at ||
          ""
      ).localeCompare(
        String(
          a.created_at ||
            ""
        )
      );
    }
  );
}

async function getAuthenticatedUserId(): Promise<string> {
  const {
    data,
    error,
  } =
    await getLocalFirstAuthUser();

  if (error) {
    throw error;
  }

  if (!data.user) {
    throw new Error(
      "Usuário não autenticado."
    );
  }

  return data.user.id;
}

async function getRenovacaoForPerson(
  id: string,
  personId: string
): Promise<Renovacao> {
  const renovacao =
    await db.renovacoes.get(
      id
    );

  if (
    !renovacao ||
    renovacao.person_id !==
      personId
  ) {
    throw new Error(
      "Renovação não encontrada para a pessoa ativa."
    );
  }

  return renovacao;
}

async function validateMedicamentoForPerson(
  medicamentoId: string,
  personId: string
): Promise<Medicamento> {
  const medicamento =
    await db.medicamentos.get(
      medicamentoId
    );

  if (
    !medicamento ||
    medicamento.person_id !==
      personId
  ) {
    throw new Error(
      "Medicamento não encontrado para a pessoa ativa."
    );
  }

  return medicamento;
}

async function getMedicoForUser(
  medicoId:
    | string
    | null
    | undefined,
  userId: string
): Promise<
  Medico | undefined
> {
  if (!medicoId) {
    return undefined;
  }

  const medico =
    await db.medicos.get(
      medicoId
    );

  if (!medico) {
    throw new Error(
      "Médico selecionado não foi encontrado."
    );
  }

  if (
    medico.user_id !==
    userId
  ) {
    throw new Error(
      "Médico selecionado não pertence ao usuário autenticado."
    );
  }

  return medico;
}

async function getFarmaciaForUser(
  farmaciaId:
    | string
    | null
    | undefined,
  userId: string
): Promise<
  Farmacia | undefined
> {
  if (!farmaciaId) {
    return undefined;
  }

  const farmacia =
    await db.farmacias.get(
      farmaciaId
    );

  if (!farmacia) {
    throw new Error(
      "Farmácia selecionada não foi encontrada."
    );
  }

  if (
    farmacia.user_id !==
    userId
  ) {
    throw new Error(
      "Farmácia selecionada não pertence ao usuário autenticado."
    );
  }

  return farmacia;
}

function normalizeNullableText(
  value:
    | string
    | null
    | undefined
):
  | string
  | null
  | undefined {
  if (
    value === undefined
  ) {
    return undefined;
  }

  if (
    value === null
  ) {
    return null;
  }

  const normalized =
    value.trim();

  return (
    normalized ||
    null
  );
}

function normalizeNullableNumber(
  value:
    | number
    | null
    | undefined,
  field: string
):
  | number
  | null
  | undefined {
  if (
    value === undefined ||
    value === null
  ) {
    return value;
  }

  if (
    !Number.isFinite(
      value
    ) ||
    value <
      0
  ) {
    throw new Error(
      `${field} inválido.`
    );
  }

  return value;
}

function normalizeUpdateInput(
  data: RenovacaoUpdateInput
): RenovacaoUpdateInput {
  return {
    ...data,

    document_id:
      normalizeNullableText(
        data.document_id
      ),

    medico_id:
      normalizeNullableText(
        data.medico_id
      ),

    farmacia_id:
      normalizeNullableText(
        data.farmacia_id
      ),

    hospital_id:
      normalizeNullableText(
        data.hospital_id
      ),

    local_id:
      normalizeNullableText(
        data.local_id
      ),

    medicamento_nome:
      normalizeNullableText(
        data.medicamento_nome
      ),

    medicamento_dosagem:
      normalizeNullableText(
        data.medicamento_dosagem
      ),

    data_aquisicao:
      normalizeOptionalDate(
        data.data_aquisicao,
        "Data da aquisição"
      ),

    lote:
      normalizeNullableText(
        data.lote
      ),

    validade_produto:
      normalizeOptionalDate(
        data.validade_produto,
        "Validade do produto"
      ),

    anexo_url:
      normalizeNullableText(
        data.anexo_url
      ),

    observacoes:
      normalizeNullableText(
        data.observacoes
      ),

    data_proxima_retirada:
      normalizeOptionalDate(
        data.data_proxima_retirada,
        "Data da próxima retirada"
      ),

    data_retorno_sus:
      normalizeOptionalDate(
        data.data_retorno_sus,
        "Data de retorno do SUS"
      ),

    quantidade:
      normalizeNullableNumber(
        data.quantidade,
        "Quantidade"
      ),

    preco:
      normalizeNullableNumber(
        data.preco,
        "Preço"
      ),
  };
}

// ============================================================
// REPOSITORY
// ============================================================

// RX04 compatibility evidence, NOT authorization. The real R5 writer still
// acquires and validates its own authority. Never stage a new mixed route
// on an old backend, or treat an unavailable probe as approval.
type Rx04Row=Record<string,unknown>;
const rx04Row=(v:unknown)=>v as Rx04Row;
async function readCurrentPointerContractRX04(uid:string):Promise<boolean>{
 try{
  const before=await supabase.auth.getSession(),session=before.data.session,token=session?.access_token;
  if(before.error||session?.user.id!==uid||!token)return false;
  const {data,error}=await supabase.rpc('vault_macro02_rx04_contract_v1').setHeader('Authorization','Bearer '+token);
  const after=await supabase.auth.getSession();
  return !error&&!after.error&&after.data.session?.user.id===uid&&after.data.session?.access_token===token&&data?.contract==='rx04-current-pointer-v1'&&data?.account_id===uid;
 }catch{return false;}
}
async function prepareCurrentPointerContractRX04(uid:string,before:Renovacao,patch:RenovacaoUpdateInput,premium:boolean){
 if(!Object.hasOwn(patch,'document_id')||patch.document_id===undefined||patch.document_id===(before.document_id??null))return false;
 const med=await db.medicamentos.get(before.medicamento_id);
 if(!med||!isCurrentPointerChangeRX04(rx04Row(med),rx04Row(before),rx04Row({...before,...patch})))return false;
 if(!premium)return true;
 if(!await readCurrentPointerContractRX04(uid))throw Error('A edição e o documento foram preservados. A atualização da receita vigente ainda requer compatibilidade do servidor.');
 return true;
}
/** Run only inside the existing canonical residual transaction. Old documents
 * are preserved. A date or medication change needs a separate explicit route. */
async function reconcileCurrentPointerRX04(med:Medicamento,before:Renovacao,after:Renovacao,compatible:boolean){
 if(!isCurrentPointerChangeRX04(rx04Row(med),rx04Row(before),rx04Row(after)))return;
 if(!compatible||!pureRx04(rx04Row(after))||after.data!==before.data||after.medicamento_id!==before.medicamento_id||after.user_id!==med.user_id||after.person_id!==med.person_id)throw Error('Confira a receita vigente antes de alterar o vínculo.');
 const siblings=await db.renovacoes.where('person_id').equals(before.person_id!).filter(r=>r.user_id===before.user_id&&r.medicamento_id===before.medicamento_id&&r.id!==before.id&&((before.document_id!=null&&r.document_id===before.document_id)||(before.document_id==null&&r.data===before.data&&r.document_id==null))).count();
 if(siblings)throw Error('Há mais de uma receita com o vínculo atual. Preserve os documentos e confira as versões.');
 if(after.document_id){
  const doc=await db.documents.get(after.document_id);
  if(!isExplicitPrescriptionDocument(doc,med)||doc.category_id!=='saude'||doc.entidade_tipo!=='medicamento'||doc.entidade_id!==med.id||doc.metadata?.medicamento_id!==med.id||doc.metadata?.prescription_date!==after.data||after.anexo_url&&!doc.attachments?.some(a=>a.url===after.anexo_url))throw Error('Confira a identidade e o anexo da receita vigente.');
 }else if(after.anexo_url!=null)throw Error('A remoção do vínculo exige limpar a referência do anexo.');
 const next={document_id:after.document_id??null,updated_at:after.updated_at,synced:false};
 if(await db.medicamentos.update(med.id!,next as unknown as Partial<Medicamento>)!==1)throw Error('Não foi possível confirmar o vínculo da receita vigente.');
 const saved=await db.medicamentos.get(med.id!);
 if(!saved||saved.user_id!==med.user_id||saved.person_id!==med.person_id||(saved.document_id??null)!==(after.document_id??null))throw Error('Não foi possível reler o vínculo da receita vigente.');
 await enfileirarOperacao('medicamentos','update',saved,{dispatchSync:false});
}

export const renovacoesRepository = {
  // ==========================================================
  // LIST
  // ==========================================================

  async getAll(
    personId: string
  ): Promise<
    Renovacao[]
  > {
    const safePersonId =
      requirePersonId(
        personId
      );

    const renovacoes =
      await db.renovacoes
        .where(
          "person_id"
        )
        .equals(
          safePersonId
        )
        .toArray();

    return sortRenovacoes(
      renovacoes
    );
  },

  // ==========================================================
  // LIST POR MEDICAMENTO
  // ==========================================================

  async getByMedicamento(
    personId: string,
    medicamentoId: string
  ): Promise<
    Renovacao[]
  > {
    const safePersonId =
      requirePersonId(
        personId
      );

    const safeMedicamentoId =
      requireMedicamentoId(
        medicamentoId
      );

    const renovacoes =
      await db.renovacoes
        .where(
          "person_id"
        )
        .equals(
          safePersonId
        )
        .filter(
          (
            renovacao
          ) =>
            renovacao.medicamento_id ===
            safeMedicamentoId
        )
        .toArray();

    return sortRenovacoes(
      renovacoes
    );
  },

  // ==========================================================
  // GET
  // ==========================================================

  async getById(
    id: string,
    personId: string
  ): Promise<
    Renovacao | undefined
  > {
    const safeId =
      requireRenovacaoId(
        id
      );

    const safePersonId =
      requirePersonId(
        personId
      );

    const renovacao =
      await db.renovacoes.get(
        safeId
      );

    if (
      !renovacao ||
      renovacao.person_id !==
        safePersonId
    ) {
      return undefined;
    }

    return renovacao;
  },

  // ==========================================================
  // CREATE
  // ==========================================================

  async create(
    data:
      RenovacaoCreateInput,
    options:
      RenovacaoCreateOptions =
        {}
  ): Promise<string> {
    const personId =
      requirePersonId(
        data.person_id
      );

    const medicamentoId =
      requireMedicamentoId(
        data.medicamento_id
      );

    const userId =
      await getAuthenticatedUserId();

    const medicamento =
      await validateMedicamentoForPerson(
        medicamentoId,
        personId
      );

    if (
      medicamento.user_id &&
      medicamento.user_id !==
        userId
    ) {
      throw new Error(
        "Medicamento não pertence ao usuário autenticado."
      );
    }

    // ========================================================
    // DATAS CANÔNICAS
    // ========================================================

    /*
     * `data` continua sendo a data clínica da receita.
     *
     * `data_aquisicao` representa quando a compra/retirada
     * realmente aconteceu.
     *
     * Enquanto a tela antiga ainda não enviar data_aquisicao,
     * usamos hoje como padrão para novas aquisições.
     */
    const somenteReceita =
      options.somenteReceita ===
      true;

    const somenteAquisicao =
      options.somenteAquisicao ===
      true;

    if (options.previousPrescriptionId && !somenteReceita) {
      throw new Error("Substituir receita exige registrar somente uma nova prescrição.");
    }

    if (
      somenteReceita &&
      somenteAquisicao
    ) {
      throw new Error(
        "O evento não pode ser somente receita e somente aquisição ao mesmo tempo."
      );
    }

    const dataAquisicao =
      somenteReceita
        ? null
        : data.data_aquisicao
          ? requireDate(
              data.data_aquisicao,
              "Data da aquisição"
            )
          : getLocalTodayISO();

    // M62: only an actual acquisition can update a user-counted current balance.
    if (options.countedCurrentStock !== undefined &&
        (!somenteAquisicao || typeof options.countedCurrentStock !== "number" ||
         !Number.isFinite(options.countedCurrentStock) || options.countedCurrentStock < 0 ||
         options.expectedCurrentStock === undefined)) {
      throw new Error("Contagem atual inválida ou sem referência de estoque para comparação.");
    }
    // M42: a date in the future is a planned event, NEVER an acquisition.
    // A legacy caller must not silently credit stock either.
    if (!somenteReceita && dataAquisicao && dataAquisicao > getLocalTodayISO()) {
      throw new Error("Aquisição futura não pode aumentar estoque. Agende uma retirada/compromisso para planejar.");
    }

    /*
     * Renovacao mantém `data` por compatibilidade histórica.
     * Em aquisição isolada ela recebe a data logística, mas não
     * se torna a nova data de receita do medicamento.
     */
    const dataPrescricao =
      somenteAquisicao
        ? dataAquisicao ||
          getLocalTodayISO()
        : requireDate(
            data.data,
            "Data da prescrição"
          );

    // ========================================================
    // RELAÇÕES
    // ========================================================

    const documentId =
      normalizeNullableText(
        data.document_id
      );

    const medicoId =
      normalizeNullableText(
        data.medico_id
      );

    const farmaciaId =
      normalizeNullableText(
        data.farmacia_id
      );

    const hospitalId =
      normalizeNullableText(
        data.hospital_id
      );

    const localId =
      normalizeNullableText(
        data.local_id
      );

    // ========================================================
    // AQUISIÇÃO
    // ========================================================

    const quantidade =
      somenteReceita
        ? null
        : normalizeNullableNumber(
            data.quantidade,
            "Quantidade"
          );

    if (somenteAquisicao && quantidade != null && quantidade <= 0) {
      throw new Error("Informe a quantidade recebida, maior que zero, para registrar a aquisição.");
    }

    const preco =
      somenteReceita
        ? null
        : normalizeNullableNumber(
            data.preco,
            "Preço"
          );

    const medico =
      await getMedicoForUser(
        medicoId,
        userId
      );

    const farmacia =
      await getFarmaciaForUser(
        farmaciaId,
        userId
      );

    const timestamp =
      nowIso();

    const lugarA3 = !somenteReceita && localId ? await db.locais.get(localId) : null;
    const enderecoEventoA3 = somenteReceita ? null : captureHistoricalLocationA3({
      userId, pharmacyId:farmaciaId,placeId:localId,pharmacy:farmacia,place:lugarA3,
      now:timestamp,source:"event",
    });

    const id =
      generateId();
    let resultId=id;

    // ========================================================
    // SNAPSHOT HISTÓRICO
    // ========================================================

    /*
     * Nome e dosagem são copiados do Medicamento atual.
     *
     * Eles pertencem ao evento histórico e não dependem de o
     * cadastro do medicamento continuar existindo no futuro.
     */
    const medicamentoNome =
      medicamento.nome.trim();

    const medicamentoDosagem =
      medicamento.dosagem.trim();

    const renovacao:
      Renovacao = {
      ...data,

      id,

      user_id:
        userId,

      person_id:
        personId,

      medicamento_id:
        medicamentoId,

      medicamento_nome:
        medicamentoNome ||
        null,

      medicamento_dosagem:
        medicamentoDosagem ||
        null,

      document_id:
        documentId,

      medico_id:
        medicoId,

      farmacia_id:
        somenteReceita
          ? null
          : farmaciaId,

      hospital_id:
        somenteReceita
          ? null
          : hospitalId,

      local_id:
        somenteReceita
          ? null
          : localId,

      tipo_aquisicao:
        somenteReceita
          ? undefined
          : data.tipo_aquisicao,

      quantidade,

      preco,

      lote:
        normalizeNullableText(
          data.lote
        ),

      validade_produto:
        normalizeOptionalDate(
          data.validade_produto,
          "Validade do produto"
        ),

      /*
       * Data clínica da receita.
       */
      data:
        dataPrescricao,

      /*
       * Data financeira/logística da aquisição.
       */
      data_aquisicao:
        dataAquisicao,

      anexo_url:
        normalizeNullableText(
          data.anexo_url
        ),

      observacoes:
        normalizeNullableText(
          data.observacoes
        ),

      data_proxima_retirada:
        somenteReceita
          ? null
          : normalizeOptionalDate(
              data.data_proxima_retirada,
              "Data da próxima retirada"
            ),

      data_retorno_sus:
        somenteReceita
          ? null
          : normalizeOptionalDate(
              data.data_retorno_sus,
              "Data de retorno do SUS"
            ),

      created_at:
        timestamp,

      updated_at:
        timestamp,

      synced:
        false,
      a3_location_snapshot: enderecoEventoA3,
      a3_location_changes: [],
    };

    const cleanRenovacao =
      removeUndefined(
        renovacao
      );

    // ========================================================
    // CONSOLIDAÇÃO DO MEDICAMENTO
    // ========================================================

    /*
     * Renovacao aceita null em diversos campos porque null
     * representa ausência histórica explícita.
     *
     * Medicamento usa undefined como representação canônica
     * de ausência para leitura.
     *
     * Quando document_id é explicitamente enviado pela nova
     * renovação, ele se torna também o documento principal
     * atual do medicamento.
     *
     * O documento histórico continua preservado na Renovacao.
     */
    const medicamentoAtualizado:
      Medicamento = {
      ...medicamento,

      /*
       * Aquisição isolada nunca altera o estado clínico.
       * Receita e planejamento permanecem exatamente como estavam.
       */
      ...(!somenteAquisicao
        ? {
            data_receita:
              dataPrescricao,

            // O registro da receita conclui a solicitação personalizada anterior,
            // inclusive se o usuário conseguiu a prescrição antes do dia planejado.
            // A próxima revisão permanece em proxima_renovacao.
            ...(somenteReceita &&
            medicamento.lembrete_receita_modo === "data_personalizada"
              ? {
                  lembrete_receita_modo: "automatico" as const,
                  lembrete_receita_data: undefined,
                }
              : {}),

            ...(data.document_id !==
            undefined
              ? {
                  document_id:
                    documentId ||
                    undefined,
                }
              : {}),

            medico_id:
              medicoId ||
              undefined,

            medico:
              medico?.nome ||
              medicamento.medico ||
              "",
          }
        : {}),

      /*
       * Somente uma aquisição pode alterar origem logística.
       *
       * "Somente receita" preserva farmácia, forma de aquisição,
       * retirada SUS e estoque já existentes no medicamento.
       */
      ...(!somenteReceita
        ? {
            tipo_aquisicao:
              data.tipo_aquisicao ===
              "sus"
                ? "sus"
                : data.tipo_aquisicao ===
                    "gratuito"
                  ? "gratuito"
                  : "comprado",

            farmacia_id:
              farmaciaId ||
              undefined,

            farmacia:
              farmacia?.nome ||
              undefined,

            data_retorno_sus:
              data.tipo_aquisicao ===
              "sus"
                ? normalizeOptionalDate(
                    data.data_proxima_retirada || data.data_retorno_sus,
                    "Data da próxima retirada"
                  ) ||
                  undefined
                : undefined,
          }
        : {}),

      ...(!somenteAquisicao &&
      options.proximaRenovacao !==
      undefined
        ? {
            proxima_renovacao:
              options.proximaRenovacao ||
              "",
          }
        : {}),

      /*
       * Estoque só é alterado por uma aquisição real.
       */
      ...(!somenteReceita && typeof quantidade === "number" && dataAquisicao
        ? { estoque_data_referencia: dataAquisicao }
        : {}),

      updated_at:
        timestamp,

      synced:
        false,
    };

    // ========================================================
    // TRANSACTION ATÔMICA
    // ========================================================

    const authority=await prepareMacro02ClinicalWrite(userId,{personId,medicationId:medicamentoId,kind:'clinical'});
    await db.transaction(
      "rw",
      [
        ...(authority.isolated?[db.persons]:[]),...(authority.isolated||authority.localIntent?[db.table('macro02_device_enrollment')]:[]),
        db.renovacoes,
        db.retiradas,
        ...(options.prescriptionDocumentId||options.canonicalPrescriptionDocument?[db.documents]:[]),
        db.a1_prescription_links,
        db.fornecimentos, db.fornecimento_ciclos, db.fornecimento_itens,
        db.farmacias, db.locais,
        db.medicamentos,
        db.syncQueue,
      ],
      async () => {
        await authority.assertCurrent();
        const write=async()=>{
        const receiptWithdrawal=options.retiradaId ? await db.retiradas.get(options.retiradaId) : null;
        if(options.retiradaId){
          if(!receiptWithdrawal || receiptWithdrawal.person_id!==personId || receiptWithdrawal.user_id!==userId || receiptWithdrawal.medicamento_id!==medicamentoId) throw new Error("Retirada não pertence a este medicamento e à pessoa ativa.");
          if(somenteReceita) throw new Error("Uma nova receita não confirma recebimento.");
          if(receiptWithdrawal.renovacao_realizada_id){
            const existing=await db.renovacoes.get(receiptWithdrawal.renovacao_realizada_id);
            if(!existing || existing.person_id!==personId || existing.user_id!==userId || existing.medicamento_id!==medicamentoId) throw new Error("Vínculo de recebimento inconsistente. Confira o histórico.");
            // XXII: identity alone cannot establish equivalence of a linked receipt.
            const previousWire=acquisitionWire(existing), requestedWire=acquisitionWire(cleanRenovacao);
            const replayFields=['user_id','person_id','medicamento_id','quantidade','data','data_aquisicao','tipo_aquisicao','farmacia_id','local_id','hospital_id','medico_id','document_id','preco','lote','validade_produto','anexo_url','data_proxima_retirada','data_retorno_sus','exige_nova_receita'] as const;
            // The repository adds a separate historical appearance snapshot after
            // this branch. Ignore only that independent generated record when
            // the submitted intent did not explicitly include one.
            const requestedNotes=String(requestedWire.observacoes??'');
            const previousNotes=String(previousWire.observacoes??'');
            const sameNotes=requestedNotes===previousNotes||
              (!requestedNotes.includes('[VAULT:TROCA-FABRICANTE]')&&
               previousNotes.split(/\r?\n/).filter(line=>!line.startsWith('[VAULT:TROCA-FABRICANTE]')).join('\n').trim()===requestedNotes.trim());
            // A receipt row alone cannot attest a newly requested stock count.
            const requiresCountProof=options.countedCurrentStock!==undefined||options.initialStockQuantity!==undefined;
            if(replayFields.some(field=>previousWire[field]!==requestedWire[field])||!sameNotes||requiresCountProof)
              throw new Error("Esta retirada já tem uma aquisição registrada com outros dados. Abra o recebimento vinculado.");
            resultId=existing.id!; return;
          }
          if(!["agendada","realizada"].includes(receiptWithdrawal.status)) throw new Error("Esta retirada não pode receber uma aquisição.");
          if(!dataAquisicao || typeof quantidade!=="number" || quantidade<=0) throw new Error("Informe a data e uma quantidade recebida maior que zero.");
          if(receiptWithdrawal.tipo==="sus" && data.tipo_aquisicao!=="sus") throw new Error("Esta retirada corresponde a uma aquisição SUS.");
        }
        const currentMedication=await db.medicamentos.get(medicamentoId);
        if(!currentMedication || currentMedication.person_id!==personId || currentMedication.user_id!==userId) throw new Error("Medicamento não pertence à pessoa ativa.");
        // Do not mix a fresh pointer with dates reviewed against another
        // version, even if both writes used the same millisecond.
        if (!somenteAquisicao && (
          currentMedication.document_id!==medicamento.document_id ||
          currentMedication.data_receita!==medicamento.data_receita ||
          currentMedication.proxima_renovacao!==medicamento.proxima_renovacao
        )) throw Error("A receita mudou durante a revisão. Confira o documento e as datas novamente.");
        if(options.canonicalPrescriptionDocument){
          if(!somenteReceita||!documentId)throw Error("Confira o documento da receita.");
          const doc=await db.documents.get(documentId);
          if(!isExplicitPrescriptionDocument(doc,currentMedication)||doc.category_id!=="saude"||doc.entidade_tipo!=="medicamento"||doc.entidade_id!==medicamentoId||doc.metadata?.medicamento_id!==medicamentoId||doc.metadata?.prescription_date!==dataPrescricao)throw Error("Confira o documento e a data da receita.");
          const rows=(await db.renovacoes.where("document_id").equals(documentId).toArray()).filter(isPrescriptionOnly);
          if(rows.length){
            const existing=rows[0];
            if(rows.length!==1||!existing.id||existing.user_id!==userId||existing.person_id!==personId||existing.medicamento_id!==medicamentoId||existing.data!==dataPrescricao||(existing.medico_id??null)!==(medicoId??null))throw Error("A receita anterior precisa de conferência. Não registre novamente.");
            if(options.previousPrescriptionId){const prior=await db.a1_prescription_links.where("renovacao_atual_id").equals(existing.id).toArray();if(!prior.some(link=>link.user_id===userId&&link.person_id===personId&&link.medicamento_id===medicamentoId&&link.renovacao_anterior_id===options.previousPrescriptionId&&link.tipo===(options.prescriptionLinkType||"renovacao")&&!link.deleted_at))throw Error("O vínculo anterior da receita precisa de conferência.");}
            resultId=existing.id;return;
          }
        }
        if(options.prescriptionDocumentId){
          const doc=await db.documents.get(options.prescriptionDocumentId);
          const rawIssued=doc?.metadata?.prescription_date;
          const issued=requireDate(typeof rawIssued==="string"?rawIssued:null,"Emissão da receita");
          if(!somenteAquisicao||options.retiradaId||documentId!==options.prescriptionDocumentId||!isExplicitPrescriptionDocument(doc,currentMedication)||!dataAquisicao||dataAquisicao<issued||typeof quantidade!=="number"||!Number.isFinite(quantidade)||quantidade<=0)throw Error("Confira a receita, a data e a quantidade da aquisição vinculada.");
          if(currentMedication.dosagem!==medicamentoDosagem)throw Error("Dosagem alterada; confira novamente a receita vinculada.");
        }
        // Decide against the transaction's current scoped medication, not the
        // form's stale snapshot. The event retains its own source/site.
        const preserveSupply=shouldPreserveIndependentSupply(cleanRenovacao,currentMedication,options);
        if(preserveSupply||hasIndependentAcquisitionDecision(cleanRenovacao.observacoes))
          cleanRenovacao.observacoes=supplyDecisionNotes(cleanRenovacao.observacoes,preserveSupply);
        const movesStock=!somenteReceita&&typeof quantidade==='number'&&quantidade>0&&Boolean(dataAquisicao);
        const scope={user_id:userId,person_id:personId,medicationId:medicamentoId};
        const beforeStock=observedStockContext(currentMedication,scope),pendingQueue=await db.syncQueue.toArray();
        if(authority.writer==='legacy'&&(currentMedication.estoque_ciclo_id!=null||('macro02_stock_managed' in currentMedication&&currentMedication.macro02_stock_managed===true)))throw Error('Ciclo Premium existente; revisão necessária.');
        const premiumStock=movesStock&&authority.writer==='premium';
        const isPremium=authority.writer==='premium';
        if(!isPremium&&somenteAquisicao&&quantidade==null)throw Error('Informe a quantidade recebida, maior que zero, para registrar a aquisição.');
        if(isPremium&&metadataPendingProtection(pendingQueue,userId).has('medicamentos',medicamentoId))throw Error('Aguarde a confirmação da intenção anterior deste medicamento.');
        const unquantified=!somenteReceita&&!movesStock;
        if(isPremium&&unquantified&&(quantidade!=null||!dataAquisicao||receiptWithdrawal||options.countedCurrentStock!==undefined||options.initialStockQuantity!==undefined))throw Error('Aquisição sem quantidade não pode confirmar retirada nem modificar estoque.');
        const compoundBefore=isPremium?await captureCompoundLocalR6():null;
        let linkedId:string|undefined;
        let stockIntent:ReturnType<typeof parseStockAtomicIntent>|undefined;
        const position=premiumStock?nextAtomicPosition(pendingQueue,beforeStock,currentMedication.updated_at??null):null;
        if(premiumStock&&receiptWithdrawal&&pendingQueue.some(q=>q.table==='retiradas'&&q.payload.id===receiptWithdrawal.id))throw Error('A retirada anterior aguarda sincronização. Preserve a fila antes de confirmar recebimento.');
        if(premiumStock&&pendingQueue.some(q=>q.payload.user_id===userId&&q.payload.person_id===personId&&q.payload.macro02_atomic===undefined&&(q.table==='medicamentos'&&q.payload.id===medicamentoId||q.table==='doseLogs'&&q.payload.medicamento_id===medicamentoId)))throw Error('Alteração anterior de estoque aguarda sincronização.');
        if(!movesStock&&pendingQueue.some(q=>q.payload.macro02_atomic!==undefined&&q.payload.user_id===userId&&q.payload.person_id===personId&&(q.table==='medicamentos'?q.payload.id:q.payload.medicamento_id)===medicamentoId))throw Error('Medicamento possui operação de estoque pendente. Preserve a fila antes de alterar o cadastro.');
        if (!somenteReceita && typeof quantidade === "number" && dataAquisicao) {
          const currentBalance = currentMedication.estoque_quantidade;
          const knownBalance = typeof currentBalance === "number" && Number.isFinite(currentBalance);
          const initial = options.initialStockQuantity;
          const currentCount = options.countedCurrentStock;
          if (currentCount !== undefined) {
            const actual = knownBalance ? currentBalance as number : null;
            if (actual !== options.expectedCurrentStock) {
              throw new Error("O saldo mudou desde a abertura do formulário. Reabra a aquisição e confira a contagem atual.");
            }
            // The receipt records quantity acquired; current balance is a separate, explicit count.
            medicamentoAtualizado.estoque_quantidade = currentCount;
            medicamentoAtualizado.estoque_data_referencia = getLocalTodayISO();
          } else {
            if (somenteAquisicao && !knownBalance &&
                (typeof initial !== "number" || !Number.isFinite(initial) || initial < 0)) {
              throw new Error("Saldo anterior não informado. Confirme a contagem inicial antes de registrar a compra ou retirada.");
            }
            if (somenteAquisicao && knownBalance && initial !== undefined) {
              throw new Error("O saldo mudou antes do recebimento. Reabra a aquisição e confira o estoque atual.");
            }
            // An additive receipt does not establish a new count for the existing cycle.
            if (knownBalance && currentMedication.estoque_data_referencia) {
              medicamentoAtualizado.estoque_data_referencia = currentMedication.estoque_data_referencia;
            }
            // Never interpret an unknown starting balance as a proven zero.
            if (knownBalance || (typeof initial === "number" && Number.isFinite(initial) && initial >= 0)) {
              medicamentoAtualizado.estoque_quantidade = (knownBalance ? (currentBalance as number) : initial!) + quantidade;
            }
          }
        }
        // Existing idempotent receipt return above bypasses this new-event capture.
        // Capture the transaction's authorized medication preimage, before any edit.
        if(somenteAquisicao&&options.captureManufacturerAppearance){
          const observed=captureReceiptAppearanceM129(cleanRenovacao,currentMedication,getLocalTodayISO(),timestamp);
          if(observed!==undefined)cleanRenovacao.observacoes=observed;
        }
        await db.renovacoes.add(
          cleanRenovacao
        );
        if (somenteReceita && options.previousPrescriptionId) {
          // Reuse the ONE A1 relation authority in the same Dexie transaction.
          // No new prescription ledger, no extra stock movement.
          linkedId=await clinicalA1Repository.linkPrescriptions({
            userId,personId,medicationId:medicamentoId,
            previousId:options.previousPrescriptionId,currentId:id,
            tipo:options.prescriptionLinkType||"renovacao",
            origem:"relato_pessoal",
          },{notify:false});
        }

        const medicationChanges=Object.fromEntries(Object.entries(medicamentoAtualizado).filter(([key,value])=>value!==(medicamento as unknown as Record<string,unknown>)[key]));
        if(preserveSupply)for(const field of HABITUAL_SUPPLY_FIELDS)delete medicationChanges[field];
        const cycleChanges=premiumStock&&typeof quantidade==='number'&&quantidade>0&&dataAquisicao
          ? {estoque_ciclo_id:cycleAfterAcquisition(currentMedication,{added:quantidade,countedCurrentStock:options.countedCurrentStock,initialStockQuantity:options.initialStockQuantity,countProof:options.expectedStockCycleSnapshot},()=>crypto.randomUUID())}
          : {};
        await db.medicamentos.put({...currentMedication,...medicationChanges,...cycleChanges,...(premiumStock?{macro02_stock_managed:true}:{})});

        const medicamentoPersistido =
          await db.medicamentos.get(
            medicamentoId
          );

        if (
          !medicamentoPersistido ||
          medicamentoPersistido.person_id !==
            personId
        ) {
          throw new Error(
            "Não foi possível validar o medicamento após registrar a renovação."
          );
        }

        const completed=receiptWithdrawal?{...receiptWithdrawal,status:"realizada" as const,renovacao_realizada_id:id,quantidade_retirada:quantidade,realizada_em:receiptWithdrawal.realizada_em || timestamp,updated_at:timestamp,synced:false}:null;
        if(premiumStock&&position){
          stockIntent=parseStockAtomicIntent({version:2,mode:'acquisition',operationId:countOperationIdentity(beforeStock.basis,observedStockContext(medicamentoPersistido,scope).basis,()=>crypto.randomUUID()),previous:null,after:null,stockBefore:beforeStock,stockAfter:observedStockContext(medicamentoPersistido,scope),stockRevisionBefore:currentMedication.updated_at??null,stockRevisionAfter:medicamentoPersistido.updated_at??null,stockReferenceAfter:medicamentoPersistido.estoque_data_referencia??null,beforeCount:captureStockCount(currentMedication),afterCount:captureStockCount(medicamentoPersistido),acquisition:acquisitionWire(cleanRenovacao),medicationPatch:acquisitionMedicationPatch(currentMedication,medicamentoPersistido),withdrawalId:options.retiradaId??null,withdrawalBefore:receiptWithdrawal?withdrawalReceiptWire(receiptWithdrawal):null,withdrawalAfter:completed?withdrawalReceiptWire(completed):null,countedCurrentStock:options.countedCurrentStock??null,initialStockQuantity:options.initialStockQuantity??null,...position});
        }else if(!isPremium){
          await enfileirarOperacao("renovacoes","add",cleanRenovacao,{dispatchSync:false});
          // The local model uses undefined. Only an explicit clear on the
          // prescription path becomes a wire null. Acquisition never clears it.
          const wireMedication=!somenteAquisicao && data.document_id===null &&
            !medicamentoPersistido.document_id
              ? {...medicamentoPersistido,document_id:null}
              : medicamentoPersistido;
          await enfileirarOperacao("medicamentos","update",wireMedication,{dispatchSync:false});
        }

        if(completed){
          await db.retiradas.put(completed);
          if(!premiumStock)await enfileirarOperacao("retiradas","update",completed,{dispatchSync:false});
        }
        if (
          !somenteReceita
        ) {
          await reconcileScheduledRetiradaFromRenovacao(
            cleanRenovacao,
            medicamentoPersistido,
            {preserveAtomicMedication:isPremium}
          );
        }
        if(isPremium){
          if(!compoundBefore)throw Error('M02_COMPOUND_LOCAL_PREIMAGE');
          const afterMedication=await db.medicamentos.get(medicamentoId);if(!afterMedication)throw Error('M02_COMPOUND_MEDICATION');
          const priorPlans=compoundBefore.rows.retiradas.filter(r=>r.renovacao_origem_id===id);
          const nextPlans=await db.retiradas.where("renovacao_origem_id").equals(id).toArray();
          if(priorPlans.length>1||nextPlans.length>1)throw Error('M02_COMPOUND_PLAN_DUPLICATE');
          const plannedBefore=priorPlans[0]??null,plannedAfter=nextPlans[0]??null;
          const changedPlan=(plannedBefore||plannedAfter)&&JSON.stringify(plannedBefore)!==JSON.stringify(plannedAfter)?{before:plannedBefore,after:plannedAfter ? {...plannedAfter} : null}:undefined;
          const link=linkedId?await db.a1_prescription_links.get(linkedId):undefined;
          if(linkedId&&!link)throw Error('M02_COMPOUND_LINK_MISSING');
          const compound=makeMacro02CompoundR6({kind:premiumStock?'acquisition':unquantified?'acquisition-unquantified':'prescription',uid:userId,epoch:requireMacro02AtomicEpoch(authority.epoch),before:{...currentMedication},after:{...afterMedication},stock:stockIntent,rx:somenteReceita||unquantified?{...cleanRenovacao}:undefined,withdrawal:changedPlan,link:link?{...link}:undefined,newId:()=>crypto.randomUUID()});
          await stageCompoundR6(compound,compoundBefore,authority);
        }
        };
        await write();await authority.assertCurrent();await authority.assertFinalQueue?.();
      }
    );

    solicitarProcessamentoSync();

    return resultId;
  },

  // ==========================================================
  // UPDATE
  // ==========================================================

  async update(
    id: string,
    personId: string,
    data:
      RenovacaoUpdateInput,
    options?:{expectedRevision:string|null}
  ): Promise<void> {
    const safeId =
      requireRenovacaoId(
        id
      );

    const safePersonId =
      requirePersonId(
        personId
      );

    const userId =
      await getAuthenticatedUserId();

    const atual =
      await getRenovacaoForPerson(
        safeId,
        safePersonId
      );

    if (
      atual.user_id &&
      atual.user_id !==
        userId
    ) {
      throw new Error(
        "Renovação não pertence ao usuário autenticado."
      );
    }

    const normalizedData =
      normalizeUpdateInput(
        data
      );

    // Preserve the recorded decision across note edits; no historic row is
    // retroactively labelled. Changing the source/medication of this factual
    // independent receipt requires a distinct, explicit correction workflow.
    const independentDecision=hasIndependentAcquisitionDecision(atual.observacoes);
    if(normalizedData.observacoes!==undefined&&(independentDecision||hasIndependentAcquisitionDecision(normalizedData.observacoes)))
      normalizedData.observacoes=supplyDecisionNotes(normalizedData.observacoes,independentDecision);
    if(independentDecision&&(
      normalizedData.tipo_aquisicao!==undefined&&normalizedData.tipo_aquisicao!==atual.tipo_aquisicao||
      normalizedData.medicamento_id!==undefined&&normalizedData.medicamento_id!==atual.medicamento_id||
      normalizedData.data_proxima_retirada!=null&&normalizedData.data_proxima_retirada!==atual.data_proxima_retirada||
      normalizedData.data_retorno_sus!=null&&normalizedData.data_retorno_sus!==atual.data_retorno_sus))
      throw Error("Esta aquisição independente mantém o fornecimento habitual. Revise a origem ou o planejamento no cadastro correspondente.");

    // V24: metadata-only edits must not synthesize a historical snapshot,
    // rewrite protected facts or reconcile planning as a side effect.
    const metadataKeys = new Set(["observacoes","anexo_url","document_id"]);
    const metadataEntries = Object.entries(normalizedData).filter(([,value])=>value!==undefined);
    const original = atual as unknown as Record<string,unknown>;
    const changed = metadataEntries.filter(([key,value])=>
      JSON.stringify(value??null)!==JSON.stringify(original[key]??null) &&
      !(key==="exige_nova_receita"&&value===false&&original[key]==null));
    if(changed.length===0)return;
    if(options&&(atual.updated_at??null)!==options.expectedRevision)throw Error("O registro mudou. Confira a edição antes de continuar.");
    if(changed.every(([key])=>metadataKeys.has(key))){
      const authority=await prepareMacro02ClinicalWrite(userId,{personId:safePersonId,medicationId:atual.medicamento_id,kind:'clinical'});
      const compatiblePointer=await prepareCurrentPointerContractRX04(userId,atual,normalizedData,authority.writer==='premium');
      await runMacro02ResidualWrite(authority,userId,[db.renovacoes,db.medicamentos,db.documents,db.syncQueue],async()=>{
        await authority.assertCurrent();
        const fresh=await db.renovacoes.get(safeId);
        if(!fresh||fresh.user_id!==userId||fresh.person_id!==safePersonId||fresh.updated_at!==atual.updated_at)throw Error('Aquisição alterada. Revise novamente.');
        const source=await db.medicamentos.get(fresh.medicamento_id);
        if(!source||source.user_id!==userId||source.person_id!==safePersonId||(authority.writer==='legacy'&&(source.estoque_ciclo_id!=null||source.macro02_stock_managed===true)))throw Error('Aquisição vinculada a estoque incompatível.');
        if(normalizedData.document_id&&normalizedData.document_id!==fresh.document_id){
          const doc=await db.documents.get(normalizedData.document_id);
          if(!isExplicitPrescriptionDocument(doc,source)||doc.category_id!=="saude")throw Error("Documento fora do medicamento, conta ou pessoa ativa.");
        }
        const patch=Object.fromEntries(changed) as Pick<RenovacaoUpdateInput,"observacoes"|"anexo_url"|"document_id">;
        const updated=await db.renovacoes.update(safeId,{...patch,updated_at:nowIso(),synced:false});
        if(!updated)throw Error('Não foi possível atualizar a renovação.');
        const saved=await db.renovacoes.get(safeId);
        if(!saved||saved.user_id!==userId||saved.person_id!==safePersonId)throw Error('Falha ao reler a renovação atualizada.');
        await enfileirarOperacao('renovacoes','update',saved,{dispatchSync:false});
        await reconcileCurrentPointerRX04(source,fresh,saved,compatiblePointer);
        await authority.assertCurrent();
      },'prescription-edit');
      solicitarProcessamentoSync();
      return;
    }

    // ========================================================
    // MEDICAMENTO
    // ========================================================

    const medicamentoId =
      normalizedData.medicamento_id !==
      undefined
        ? requireMedicamentoId(
            normalizedData.medicamento_id
          )
        : requireMedicamentoId(
            atual.medicamento_id
          );

    const medicamento =
      await validateMedicamentoForPerson(
        medicamentoId,
        safePersonId
      );

    if (
      medicamento.user_id &&
      medicamento.user_id !==
        userId
    ) {
      throw new Error(
        "Medicamento não pertence ao usuário autenticado."
      );
    }

    if (
      normalizedData.medico_id
    ) {
      await getMedicoForUser(
        normalizedData.medico_id,
        userId
      );
    }

    if (
      normalizedData.farmacia_id
    ) {
      await getFarmaciaForUser(
        normalizedData.farmacia_id,
        userId
      );
    }

    // ========================================================
    // DATAS
    // ========================================================

    const dataPrescricao =
      normalizedData.data !==
      undefined
        ? requireDate(
            normalizedData.data,
            "Data da prescrição"
          )
        : atual.data;

    const dataAquisicao =
      normalizedData.data_aquisicao !==
      undefined
        ? normalizedData.data_aquisicao
        : atual.data_aquisicao;

    // ========================================================
    // SNAPSHOT
    // ========================================================

    /*
     * Se o medicamento histórico for alterado explicitamente
     * em uma edição, atualizamos também o snapshot.
     *
     * Se não houver troca, snapshots existentes são
     * preservados. Registros legados sem snapshot são
     * enriquecidos na primeira edição.
     */
    const medicamentoFoiAlterado =
      medicamentoId !==
      atual.medicamento_id;

    const medicamentoNomeSnapshot =
      medicamentoFoiAlterado ||
      !atual.medicamento_nome
        ? medicamento.nome.trim() ||
          null
        : atual.medicamento_nome;

    const medicamentoDosagemSnapshot =
      medicamentoFoiAlterado ||
      !atual.medicamento_dosagem
        ? medicamento.dosagem.trim() ||
          null
        : atual.medicamento_dosagem;

    const timestamp =
      nowIso();
    const updatedPharmacyIdA3 = normalizedData.farmacia_id === undefined ? atual.farmacia_id : normalizedData.farmacia_id;
    const updatedPlaceIdA3 = normalizedData.local_id === undefined ? atual.local_id : normalizedData.local_id;
    const siteChangedA3 = updatedPharmacyIdA3 !== atual.farmacia_id || updatedPlaceIdA3 !== atual.local_id;
    const pharmacyA3 = siteChangedA3 && updatedPharmacyIdA3 ? await getFarmaciaForUser(updatedPharmacyIdA3,userId) : null;
    const placeA3 = siteChangedA3 && updatedPlaceIdA3 ? await db.locais.get(updatedPlaceIdA3) : null;
    const changedSiteA3 = siteChangedA3 ? recordLocationChangeA3({
      previous:atual.a3_location_snapshot,
      next:captureHistoricalLocationA3({userId,pharmacyId:updatedPharmacyIdA3,placeId:updatedPlaceIdA3,
        pharmacy:pharmacyA3,place:placeA3,now:timestamp,source:"explicit_correction"}),
      history:atual.a3_location_changes,now:timestamp,reason:"historical_correction",
    }) : null;

    const payload =
      removeUndefined({
        ...normalizedData,
        // Ignore untrusted edits of the audit fields; only an explicit site change appends history.
        a3_location_snapshot:changedSiteA3?.changed ? changedSiteA3.snapshot : (atual.a3_location_snapshot??null),
        a3_location_changes:changedSiteA3?.changed ? changedSiteA3.history : (atual.a3_location_changes??[]),

        medicamento_id:
          medicamentoId,

        medicamento_nome:
          medicamentoNomeSnapshot,

        medicamento_dosagem:
          medicamentoDosagemSnapshot,

        data:
          dataPrescricao,

        /*
         * Para legado, não forçamos data_aquisicao quando a
         * edição não tocar nesse campo.
         *
         * A camada de leitura continua usando:
         * data_aquisicao ?? data
         */
        ...(dataAquisicao !==
        undefined
          ? {
              data_aquisicao:
                dataAquisicao,
            }
          : {}),

        updated_at:
          timestamp,

        synced:
          false as const,
      });

    delete (
      payload as Record<
        string,
        unknown
      >
    ).id;

    delete (
      payload as Record<
        string,
        unknown
      >
    ).user_id;

    delete (
      payload as Record<
        string,
        unknown
      >
    ).person_id;

    delete (
      payload as Record<
        string,
        unknown
      >
    ).created_at;

    // ========================================================
    // TRANSACTION
    // ========================================================

    const authority=await prepareMacro02ClinicalWrite(userId,{personId:safePersonId,medicationId:atual.medicamento_id,kind:'clinical'});
    const compatiblePointer=await prepareCurrentPointerContractRX04(userId,atual,normalizedData,authority.writer==='premium');
    await runMacro02ResidualWrite(authority,userId,[
        db.renovacoes,
        db.retiradas,
        db.a1_prescription_links,
        db.fornecimentos, db.fornecimento_ciclos, db.fornecimento_itens,
        db.medicamentos,db.documents,
        db.syncQueue,
      ],
      async () => {
        await authority.assertCurrent();
        const fresh=await db.renovacoes.get(safeId);
        if(!fresh||fresh.user_id!==userId||fresh.person_id!==safePersonId||fresh.updated_at!==atual.updated_at)throw Error('Aquisição alterada. Revise novamente.');
        const nextEvent={...fresh,...payload};
        const today=getLocalTodayISO();
        const wasPlan=isFutureAcquisition(fresh,today), willBePlan=isFutureAcquisition(nextEvent,today);
        if(wasPlan!==willBePlan || isPrescriptionOnly(fresh)!==isPrescriptionOnly(nextEvent))
          throw Error("Planejamento, receita e aquisição são registros diferentes. Use o compromisso para registrar um recebimento real.");
        const originPlans=await db.retiradas.where("renovacao_origem_id").equals(safeId).toArray();
        if(originPlans.some(w=>w.user_id===userId&&w.person_id===safePersonId)&&(wasPlan||isPrescriptionOnly(fresh))){
          for(const key of ["medicamento_id","data","data_aquisicao","tipo_aquisicao","quantidade"] as const)
            if(nextEvent[key]!==fresh[key])throw Error("Este registro está vinculado a um compromisso. Preserve o histórico e reagende pelo compromisso.");
        }
        const source=await db.medicamentos.get(fresh.medicamento_id);
        if(!source||source.user_id!==userId||source.person_id!==safePersonId||(authority.writer==='legacy'&&(source.estoque_ciclo_id!=null||('macro02_stock_managed' in source&&source.macro02_stock_managed===true))))throw Error('Aquisição vinculada a estoque incompatível.');
        if(normalizedData.document_id&&normalizedData.document_id!==fresh.document_id){
          const target=await db.medicamentos.get(nextEvent.medicamento_id),doc=await db.documents.get(normalizedData.document_id);
          if(!isExplicitPrescriptionDocument(doc,target)||doc.category_id!=="saude"||target?.user_id!==userId||target?.person_id!==safePersonId)throw Error("Documento fora do medicamento, conta ou pessoa ativa.");
        }
        // A1 is the single prescription-version ledger: do not mutate a linked
        // prescription into an acquisition or move its historical date/medicine.
        const a1Relations=await db.a1_prescription_links.where("person_id").equals(safePersonId)
          .filter(x=>x.user_id===userId&&!x.deleted_at&&(x.renovacao_anterior_id===safeId||x.renovacao_atual_id===safeId)).first();
        if(a1Relations){
          const nextVersion={...atual,...payload};
          if(nextVersion.medicamento_id!==atual.medicamento_id||nextVersion.data!==atual.data||
             nextVersion.tipo_aquisicao||nextVersion.data_aquisicao||nextVersion.quantidade!=null||nextVersion.preco!=null)
            throw new Error("Receita vinculada a uma versão posterior: preserve o documento e a data original; registre uma nova receita.");
        }
        const linked=await db.retiradas.where("renovacao_realizada_id").equals(safeId).toArray();
        if(linked.some(r=>r.person_id===safePersonId&&r.user_id===userId)){
          for(const key of ["medicamento_id","quantidade","data_aquisicao","tipo_aquisicao"] as const){
            if(key in payload && payload[key]!==atual[key])throw new Error("Este recebimento está vinculado a uma retirada. Quantidade, data e medicamento precisam de estorno para serem alterados.");
          }
        }
        const updated =
          await db.renovacoes.update(
            safeId,
            payload
          );

        if (
          updated ===
          0
        ) {
          throw new Error(
            "Não foi possível atualizar a renovação."
          );
        }

        const renovacaoAtualizada =
          await db.renovacoes.get(
            safeId
          );

        if (
          !renovacaoAtualizada ||
          renovacaoAtualizada.person_id !==
            safePersonId
        ) {
          throw new Error(
            "Falha ao reler a renovação atualizada."
          );
        }

        await enfileirarOperacao(
          "renovacoes",
          "update",
          renovacaoAtualizada,
          {
            dispatchSync:
              false,
          }
        );

        const medicamentoAtual = await db.medicamentos.get(renovacaoAtualizada.medicamento_id);
        if (!medicamentoAtual || medicamentoAtual.user_id!==userId || medicamentoAtual.person_id !== safePersonId || (authority.writer==='legacy'&&(medicamentoAtual.estoque_ciclo_id!=null||('macro02_stock_managed' in medicamentoAtual&&medicamentoAtual.macro02_stock_managed===true)))) throw new Error("Medicamento da renovação não encontrado para reconciliar retirada.");
        await reconcileScheduledRetiradaFromRenovacao(renovacaoAtualizada, medicamentoAtual,{residualMetadata:authority.writer==='premium'});
        // Mixed route allows only the pointer delta; any unrelated planning
        // mutation in the same medication row is refused by the batch policy.
        const currentMedication=await db.medicamentos.get(renovacaoAtualizada.medicamento_id);
        if(!currentMedication)throw Error('Medicamento não recuperado após a edição.');
        await reconcileCurrentPointerRX04(currentMedication,fresh,renovacaoAtualizada,compatiblePointer);
        await authority.assertCurrent();
      },'prescription-edit'
    );

    solicitarProcessamentoSync();
  },

  // ==========================================================
  // DELETE
  // ==========================================================

  async delete(
    id: string,
    personId: string
  ): Promise<void> {
    const safeId =
      requireRenovacaoId(
        id
      );

    const safePersonId =
      requirePersonId(
        personId
      );

    const userId =
      await getAuthenticatedUserId();

    const renovacao =
      await getRenovacaoForPerson(
        safeId,
        safePersonId
      );

    if (
      renovacao.user_id &&
      renovacao.user_id !==
        userId
    ) {
      throw new Error(
        "Renovação não pertence ao usuário autenticado."
      );
    }

    // A1: prevent a local unlink that would later fail the Postgres historical FK.
    const linkedRx=await db.a1_prescription_links.where("person_id").equals(safePersonId)
      .filter(x=>x.user_id===userId && !x.deleted_at && (x.renovacao_anterior_id===safeId || x.renovacao_atual_id===safeId)).first();
    if(linkedRx)throw new Error("Receita vinculada a outra versão: preserve os dois registros e seu histórico.");

    const authority=await prepareMacro02ClinicalWrite(userId,{personId:safePersonId,medicationId:renovacao.medicamento_id,kind:'clinical'});
    const tables=[
        db.renovacoes,db.retiradas,db.a1_prescription_links,
        db.fornecimentos,db.fornecimento_ciclos,db.fornecimento_itens,
        db.medicamentos,db.syncQueue,
      ];
    // Serialize deletion against an edit journal reservation. Keep the Blob
    // store out of the clinical JSON dependency codec; this outer transaction
    // only reads it and includes all stores required by the canonical writer.
    await db.transaction("rw",[...tables,...RESIDUAL_TABLES.map(t=>db.table(t)),db.table("vital_drafts"),...(authority.isolated?[db.persons]:[]),...(authority.isolated||authority.localIntent?[db.table('macro02_device_enrollment')]:[])],async()=>{
      await assertNoInterruptedPrescriptionEditRX04({user_id:userId,person_id:safePersonId,record_id:safeId});
      await runMacro02ResidualWrite(authority,userId,tables,async () => {
        await authority.assertCurrent();
        const fresh=await db.renovacoes.get(safeId);
        if(!fresh||fresh.user_id!==userId||fresh.person_id!==safePersonId||fresh.updated_at!==renovacao.updated_at)throw Error('Aquisição alterada. Revise novamente.');
        const source=await db.medicamentos.get(fresh.medicamento_id);
        if(!source||source.user_id!==userId||source.person_id!==safePersonId||(authority.writer==='legacy'&&(source.estoque_ciclo_id!=null||('macro02_stock_managed' in source&&source.macro02_stock_managed===true))))throw Error('Aquisição vinculada a estoque incompatível.');
        const linked=await db.retiradas.where("renovacao_realizada_id").equals(safeId).toArray();
        if(linked.some(r=>r.person_id===safePersonId&&r.user_id===userId))throw new Error("Este recebimento está vinculado a uma retirada e ao estoque. A exclusão precisa de estorno.");
        await detachOrDeleteRetiradaFromRenovacao(renovacao);
        await db.renovacoes.delete(
          safeId
        );

        await enfileirarOperacao(
          "renovacoes",
          "delete",
          {
            id:
              safeId,

            person_id:
              safePersonId,

            user_id:
              userId,
          },
          {
            dispatchSync:
              false,
          }
        );
        await authority.assertCurrent();
      },'prescription-delete');
    });

    solicitarProcessamentoSync();
  },
};
