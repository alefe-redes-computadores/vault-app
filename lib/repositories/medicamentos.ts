import { readMedicationChain } from '@/lib/sync/medication-chain';
import {captureCompoundLocalR6,stageCompoundR6,compoundTablesR6} from '@/lib/sync/macro02-compound-r6';
import {makeMacro02CompoundR6} from '@/lib/dose-premium/cutover-compound-r6';
import {metadataPendingProtection} from '@/lib/dose-premium/cutover-metadata-pending';
import {requireMacro02AtomicEpoch} from '@/lib/dose-premium/cutover-active-queue-r5';
import {runMacro02ResidualWrite} from "@/lib/sync/macro02-residual-write";
import {prepareMacro02ClinicalWrite} from "@/lib/sync/macro02-authority";
import {atomicQueueKey,nextAtomicPosition,parseStockAtomicIntent,medicationPending} from '@/lib/dose-premium/atomic-envelope';
import {observedStockContext} from '@/lib/dose-premium/stock-context';
import {countOperationIdentity} from '@/lib/dose-premium/stock-chronology';
import {captureStockCount,assertCountSnapshot,stockFieldsChanged,explicitStockUnit,type StockCountSnapshot} from "@/lib/dose-premium/stock-cycle";
import {getLocalTodayISO} from "@/lib/health-utils";
import {sameMacro02JsonbWire} from "@/lib/dose-premium/cutover-storage-codec";
import { getLocalFirstAuthUser } from "@/lib/supabase/local-auth";
import {administrationPresentation,sameAdministrationPresentation} from "@/lib/dose-premium/home-review";
import {readDoseUnit,type DoseUnitFields} from "@/lib/dose-premium/historical-unit";
import { normalizeMedicationClinicalContextM1, normalizeManufacturerDeclarationV26, declaredMedicationManufacturerV26 } from "@/lib/clinical/episode-m1";
import { getMedicationAlertPrefs } from "@/lib/health-intelligence/medication-alert-policy";
// lib/repositories/medicamentos.ts

import {
  db,
  safeAddMedicamento,
  safeDeleteMedicamento,
  safeUpdateMedicamento,
} from "@/lib/db";

import { supabase } from "@/lib/supabase/client";

import {
  enfileirarOperacao, solicitarProcessamentoSync,
} from "@/lib/sync/enfileirarOperacao";

import {
  cancelDoseNotifications,
  scheduleDoseNotifications,
} from "@/lib/dose-notifications";

import {
  cancelMedicationRenewalNotification,
  scheduleMedicationRenewalNotification,
} from "@/lib/notifications";

import type {
  CreateMedicamentoInput,
  Medicamento,
  UpdateMedicamentoInput,
} from "@/lib/types";

// ============================================================
// HELPERS
// ============================================================

function uniqueIds(
  ids?: string[]
): string[] | undefined {
  if (!ids) {
    return undefined;
  }

  return Array.from(
    new Set(
      ids.filter(Boolean)
    )
  );
}

function normalizeCreateText(
  value?: string
): string {
  return value?.trim() || "";
}

/**
 * Compatibilidade somente de leitura para cadastros anteriores
 * à identidade visual canônica. Não reescreve o banco e não
 * inventa valores quando o usuário nunca escolheu uma aparência.
 */
function withCanonicalVisualIdentity(
  medicamento: Medicamento
): Medicamento {
  const formato =
    medicamento.formato?.trim() ||
    medicamento.forma_farmaceutica?.trim();

  const modernColors =
    medicamento.cores
      ?.filter((color): color is string =>
        typeof color === "string" && color.trim().length > 0
      )
      .map((color) => color.trim()) || [];

  const legacyColors = [
    medicamento.cor_principal,
    medicamento.cor_secundaria,
  ].filter((color): color is string =>
    typeof color === "string" && color.trim().length > 0
  );

  const cores = Array.from(
    new Set(modernColors.length > 0 ? modernColors : legacyColors)
  ).slice(0, 2);

  return {
    ...medicamento,
    ...(medicamento.contexto_clinico_m1?.laboratorio_etiqueta_v26!==undefined?{laboratorio_etiqueta:declaredMedicationManufacturerV26(medicamento)}:{}),
    ...(formato ? { formato } : {}),
    ...(cores.length > 0 ? { cores } : {}),
  };
}

/** Local reactive projection. Caller supplies the current authenticated account.
 * Keep the observed Dexie read free of external session promises. Never use
 * this read projection as authorization to write or synchronize. */
export async function readMedicationRowsForOwner(uid:string,personId:string):Promise<Medicamento[]>{
  if(!uid||!personId)return [];
  const rows=await db.medicamentos.where("person_id").equals(personId).filter(m=>m.user_id===uid).toArray();
  return rows.map(withCanonicalVisualIdentity);
}
export async function readMedicationRowForOwner(uid:string,personId:string,id:string):Promise<Medicamento|undefined>{
  if(!uid||!personId||!id)return undefined;
  const row=await db.medicamentos.get(id);
  return row?.user_id===uid&&row.person_id===personId?withCanonicalVisualIdentity(row):undefined;
}

async function reconcileMedicationNotifications(
  previous:
    Medicamento |
    undefined,

  current:
    Medicamento |
    undefined
): Promise<void> {
  const reference =
    current ||
    previous;

  if (
    !reference?.id
  ) {
    return;
  }

  try {
    /*
     * Cancela os horários antigos primeiro.
     * Assim horários removidos não ficam vivos no Android.
     */
    if (
      previous
        ?.estoque_horarios &&
      previous
        .estoque_horarios
        .length >
        0
    ) {
      await cancelDoseNotifications({
        id:
          reference.id,

        person_id:
          previous.person_id,

        nome:
          previous.nome,

        dosagem:
          previous.dosagem,

        estoque_horarios:
          previous.estoque_horarios,
      });
    }

    /*
     * A renovação usa ID determinístico por medicamento.
     * Cancelamos antes de decidir se existe uma nova.
     */
    await cancelMedicationRenewalNotification(
      reference.id
    );

    /*
     * Exclusão ou descontinuação encerra aqui:
     * nada deve ser reagendado.
     */
    if (
      !current ||
      current.status ===
        "descontinuado"
    ) {
      return;
    }

    if (
      current.tipo_uso ===
        "continuo" &&
      current
        .estoque_horarios &&
      current
        .estoque_horarios
        .length >
        0
    ) {
      await scheduleDoseNotifications({
        id:
          current.id!,

        person_id:
          current.person_id,

        nome:
          current.nome,

        dosagem:
          current.dosagem,

        estoque_horarios:
          current.estoque_horarios,
      });
    }

    const renewalDate =
      (current.lembrete_receita_modo === "data_personalizada" && current.lembrete_receita_data
        ? current.lembrete_receita_data : current.proxima_renovacao)?.trim();

    if (
      renewalDate && getMedicationAlertPrefs(current).prescription
    ) {
      await scheduleMedicationRenewalNotification(
        current.id!,
        current.nome,
        renewalDate,
        current.medico || "",
        current.lembrete_receita_modo === "data_personalizada" ? 0 : 7,
        current
      );
    }
  } catch (
    error
  ) {
    /*
     * Falha no Android não desfaz um cadastro já salvo.
     */
    console.error(
      "[medicamentosRepository] Dados salvos, mas houve falha ao reconciliar notificações:",
      error
    );
  }
}

// ============================================================
// REPOSITORY
// ============================================================

export const medicamentosRepository = {
  // ==========================================================
  // LIST
  // ==========================================================

  // VAULT_SOS_AFTER_DISCONTINUATION_V94
  // Lista operacional: ativos + SOS mantidos após encerramento clínico.
  async getAll(
    personId: string
  ) {
    if (!personId) {
      return [];
    }

    const uid = (await getLocalFirstAuthUser()).data.user?.id;
    if (!uid) return [];
    const medicamentos =
      await db.medicamentos
        .where("person_id")
        .equals(personId)
        .filter(
          (medicamento) =>
            medicamento.user_id === uid && (medicamento.status !== "descontinuado" ||
            medicamento.tipo_uso === "sos" ||
            medicamento.tipo_uso === "esporadico")
        )
        .toArray();

    return medicamentos.map(withCanonicalVisualIdentity);
  },

  // Coleção completa para gestão e histórico visual.
  async getAllIncludingDiscontinued(
    personId: string
  ) {
    if (!personId) {
      return [];
    }

    const uid = (await getLocalFirstAuthUser()).data.user?.id;
    if (!uid) return [];
    const medicamentos =
      await db.medicamentos
        .where("person_id")
        .equals(personId)
        .filter(m => m.user_id === uid)
        .toArray();

    return medicamentos.map(withCanonicalVisualIdentity);
  },

  // ==========================================================
  // GET
  // ==========================================================

  async getById(
    id: string,
    personId: string
  ) {
    if (
      !id ||
      !personId
    ) {
      return undefined;
    }

    const uid = (await getLocalFirstAuthUser()).data.user?.id;
    if (!uid) return undefined;
    const medicamento =
      await db.medicamentos.get(
        id
      );

    if (
      !medicamento ||
      medicamento.user_id !== uid ||
      medicamento.person_id !==
        personId
    ) {
      return undefined;
    }

    return withCanonicalVisualIdentity(
      medicamento
    );
  },

  // ==========================================================
  // CREATE
  // ==========================================================

  async create(
    data: CreateMedicamentoInput
  ) {
    if (!data.person_id) {
      throw new Error(
        "Pessoa do medicamento não identificada."
      );
    }

    const {
      data: {
        user,
      },
    } =
      await getLocalFirstAuthUser();

    if (!user) {
      throw new Error(
        "Usuário não autenticado."
      );
    }

    const tratamentoIds =
      uniqueIds(
        data.tratamento_ids
      );

    const cidIds =
      uniqueIds(
        data.cid_ids
      );

    // ========================================================
    // PAYLOAD
    // ========================================================

    const now =
      new Date().toISOString();

    const payload:
      Medicamento = {
      ...data,
      ...(data.laboratorio_etiqueta?.trim()?{contexto_clinico_m1:{...normalizeMedicationClinicalContextM1(data.contexto_clinico_m1),laboratorio_etiqueta_v26:normalizeManufacturerDeclarationV26(data.laboratorio_etiqueta)}}:{}),

      id:
        data.id ||
        crypto.randomUUID(),

      user_id:
        user.id,

      person_id:
        data.person_id,

      data_receita:
        normalizeCreateText(
          data.data_receita
        ),

      proxima_renovacao:
        normalizeCreateText(
          data.proxima_renovacao
        ),

      tratamento_ids:
        tratamentoIds,

      cid_ids:
        cidIds,

      created_at:
        now,

      updated_at:
        now,

      synced:
        false,
    };

    // ========================================================
    // LOCAL
    // ========================================================

    const authority=await prepareMacro02ClinicalWrite(user.id,{personId:data.person_id,medicationId:payload.id!,kind:'create'});
    const id=await runMacro02ResidualWrite(authority,user.id,[db.persons,db.medicamentos,db.syncQueue],async()=>{
    await authority.assertCurrent();
    const person=await db.persons.get(data.person_id);
    if(!person||person.user_id!==user.id||(authority.writer==='legacy'&&(payload.estoque_ciclo_id!=null||('macro02_stock_managed' in payload&&payload.macro02_stock_managed===true))))throw Error('Pessoa ou estoque incompatível com a release dormente.');
    // Check the recent duplicate in the SAME transaction as insert and outbox.
    // Do not return an earlier ID to a caller that may roll back its creation.
    const nameKey = data.nome.trim().toLowerCase();
    if (nameKey) {
      const recent = await db.medicamentos.where("person_id").equals(data.person_id).filter(m => {
        const age = Date.now() - Date.parse(m.created_at || "");
        return m.user_id === user.id && m.nome.trim().toLowerCase() === nameKey && Number.isFinite(age) && age >= 0 && age < 5000;
      }).first();
      if (recent) throw Error("Um cadastro recente deste medicamento já existe. Confira a lista antes de repetir.");
    }
    const createdId =
      await safeAddMedicamento(
        payload
      );

    const registroCriado =
      await db.medicamentos.get(
        createdId
      );

    if (!registroCriado) {
      throw new Error(
        "Medicamento criado, mas não foi possível recuperar o registro local."
      );
    }

    if (
      registroCriado.user_id !== user.id || registroCriado.person_id !==
        data.person_id
    ) {
      throw new Error(
        "Medicamento criado com vínculo de pessoa inconsistente."
      );
    }

    // ========================================================
    // SYNC
    // ========================================================

    await enfileirarOperacao(
      "medicamentos",
      "add",
      registroCriado,{dispatchSync:false}
    );
    const queued = await db.syncQueue.where("chave").equals(`medicamentos:${createdId}`).first();
    if (!queued || queued.operation !== "add" || queued.payload.id !== createdId || queued.payload.user_id !== user.id || queued.payload.person_id !== data.person_id ||
        (payload.catalog_snapshot && (!sameMacro02JsonbWire(payload.catalog_snapshot, registroCriado.catalog_snapshot) || !sameMacro02JsonbWire(payload.catalog_snapshot, queued.payload.catalog_snapshot)))) {
      throw Error("Cadastro ou referência sem confirmação na fila local.");
    }
    await authority.assertCurrent();return createdId;
    },'medication-create');
    solicitarProcessamentoSync();
    const saved=await db.medicamentos.get(id);
    if(saved)await reconcileMedicationNotifications(undefined,saved);
    return id;
  },

  // ==========================================================
  // UPDATE
  // ==========================================================

  async confirmStockCount(id:string,personId:string,count:number,expected:StockCountSnapshot){
    const auth=await getLocalFirstAuthUser();const userId=auth.data.user?.id;
    if(!userId||!personId||!Number.isFinite(count)||count<0)throw Error('Contagem ou pessoa inválida.');
    const authority=await prepareMacro02ClinicalWrite(userId,{personId,medicationId:id,kind:'clinical'});
    await db.transaction('rw',[db.medicamentos,db.syncQueue,...(authority.isolated?[db.persons]:[]),...(authority.isolated||authority.localIntent?[db.table('macro02_device_enrollment')]:[])],async()=>{
      await authority.assertCurrent();
      const previous=await db.medicamentos.get(id);if(!previous||previous.user_id!==userId||previous.person_id!==personId)throw Error('Estoque fora da pessoa ativa.');
      if(authority.writer==='legacy'){
        if((previous.estoque_ciclo_id!=null||('macro02_stock_managed' in previous&&previous.macro02_stock_managed===true)))throw Error('Ciclo Premium existente; revisão necessária.');
        assertCountSnapshot(previous,expected);
        const timestamp=new Date().toISOString();
        await safeUpdateMedicamento(id,{estoque_quantidade:count,estoque_data_referencia:getLocalTodayISO(),updated_at:timestamp});
        const saved=await db.medicamentos.get(id);if(!saved||saved.user_id!==userId||saved.person_id!==personId||saved.estoque_quantidade!==count||(saved.estoque_ciclo_id!=null||('macro02_stock_managed' in saved&&saved.macro02_stock_managed===true)))throw Error('Contagem legada não confirmada.');
        await enfileirarOperacao('medicamentos','update',saved,{dispatchSync:false});
        const pending=await db.syncQueue.where('chave').equals(`medicamentos:${id}`).first();
        if(!pending||pending.operation==='delete'||pending.payload.user_id!==userId||pending.payload.person_id!==personId||pending.payload.estoque_quantidade!==count||pending.payload.updated_at!==timestamp||pending.payload.macro02_atomic!==undefined)throw Error('Contagem sem confirmação na fila local.');
        await authority.assertCurrent();await authority.assertFinalQueue?.();return;
      }
      const scope={user_id:userId,person_id:personId,medicationId:id},before=observedStockContext(previous,scope),queue=await db.syncQueue.toArray();
      if(queue.some(q=>q.payload.user_id===userId&&q.payload.person_id===personId&&q.payload.macro02_atomic===undefined&&(q.table==='medicamentos'&&q.payload.id===id||q.table==='doseLogs'&&q.payload.medicamento_id===id)))throw Error('Alteração anterior de estoque aguarda sincronização.');
      if(metadataPendingProtection(queue,userId).has('medicamentos',id))throw Error('Intenção clínica anterior aguarda confirmação.');
      const position=nextAtomicPosition(queue,before,previous.updated_at??null);
      await safeUpdateMedicamento(id,{estoque_quantidade:count,estoque_data_referencia:getLocalTodayISO(),updated_at:new Date().toISOString()},{expected,userId,personId});
      await db.medicamentos.update(id,{macro02_stock_managed:true});
      const saved=await db.medicamentos.get(id);
      if(!saved||saved.user_id!==userId||saved.person_id!==personId||saved.estoque_quantidade!==count)throw Error('Contagem não confirmada.');
      const atomic=parseStockAtomicIntent({version:2,mode:'count',operationId:countOperationIdentity(before.basis,observedStockContext(saved,scope).basis,()=>crypto.randomUUID()),previous:null,after:null,stockBefore:before,stockAfter:observedStockContext(saved,scope),stockRevisionBefore:previous.updated_at??null,stockRevisionAfter:saved.updated_at??null,stockReferenceAfter:saved.estoque_data_referencia??null,beforeCount:captureStockCount(previous),afterCount:captureStockCount(saved),acquisition:null,countedCurrentStock:count,initialStockQuantity:null,...position});
      await enfileirarOperacao('medicamentos','update',{...saved,macro02_atomic:atomic,macro02_epoch:requireMacro02AtomicEpoch(authority.epoch)},{dispatchSync:false});
      const pending=await db.syncQueue.where('chave').equals(atomicQueueKey(atomic)).first();
      if(!pending||pending.table!=='medicamentos'||pending.operation!=='update'||pending.payload.id!==id||pending.payload.user_id!==userId||pending.payload.person_id!==personId||pending.payload.estoque_quantidade!==count||pending.payload.estoque_ciclo_id!==saved.estoque_ciclo_id||pending.payload.updated_at!==saved.updated_at||pending.payload.macro02_epoch!==authority.epoch||JSON.stringify(pending.payload.macro02_atomic)!==JSON.stringify(atomic))throw Error('Contagem sem confirmação na fila local; operação cancelada.');
      await authority.assertCurrent();await authority.assertFinalQueue?.();
    });
    solicitarProcessamentoSync();
    return id;
  },

  async saveHabitualDoseUnit(id:string,personId:string,presentation:readonly [string,string,string,string],unit:DoseUnitFields|null,onlyIfAbsent=false){
    const current=await db.medicamentos.get(id),auth=await getLocalFirstAuthUser();
    if(!current||current.person_id!==personId||current.user_id!==auth.data.user?.id)throw Error('Medicamento fora da pessoa ativa.');
    const live=administrationPresentation(current);
    if(!live[0]||!live[1]||!sameAdministrationPresentation(live,presentation))throw Error('Apresentação mudou. Reabra a revisão.');
    if(unit&&readDoseUnit(unit).state!=='known')throw Error('Confirme uma unidade válida.');
    const context=normalizeMedicationClinicalContextM1(current.contexto_clinico_m1);
    if(onlyIfAbsent&&context.dose_habitual_r02!==undefined)return id;
    const habit=unit?{presentation:live,unit:readDoseUnit(unit).fields}:null;
    if(JSON.stringify(context.dose_habitual_r02)===JSON.stringify(habit))return id;
    return this.update(id,personId,{contexto_clinico_m1:{...context,dose_habitual_r02:habit}},{expectedRevision:current.updated_at??null});
  },
  async savePreferredManufacturerV26(id:string,personId:string,value:string|null,onlyIfAbsent=false){
    const current=await db.medicamentos.get(id),auth=await getLocalFirstAuthUser();
    if(!current||current.person_id!==personId||current.user_id!==auth.data.user?.id)throw Error('Medicamento fora da pessoa ativa.');
    const context=normalizeMedicationClinicalContextM1(current.contexto_clinico_m1);
    if(onlyIfAbsent&&context.fabricante_preferido_v26!==undefined)return id;
    const preferred=normalizeManufacturerDeclarationV26(value);
    if(context.fabricante_preferido_v26===preferred)return id;
    return this.update(id,personId,{contexto_clinico_m1:{...context,fabricante_preferido_v26:preferred}},{expectedRevision:current.updated_at??null});
  },
  async update(
    id: string,
    personId: string,
    data: UpdateMedicamentoInput,
    options?:{expectedRevision:string|null}
  ) {
    const current =
      await db.medicamentos.get(
        id
      );

    if (
      !current ||
      current.person_id !==
        personId
    ) {
      throw new Error(
        "Medicamento não encontrado para a pessoa ativa."
      );
    }

    if(options&&(current.updated_at??null)!==options.expectedRevision)throw Error('Cadastro mudou. Reabra a revisão.');
    // V13: keep the guarded legacy local field unchanged; explicit edits travel
    // through the existing canonical JSONB metadata transaction.
    if(data.laboratorio_etiqueta!==undefined){
      const {laboratorio_etiqueta,...rest}=data;
      data={...rest,contexto_clinico_m1:{
        ...normalizeMedicationClinicalContextM1(rest.contexto_clinico_m1??current.contexto_clinico_m1),
        laboratorio_etiqueta_v26:normalizeManufacturerDeclarationV26(laboratorio_etiqueta)
      }};
    }
    // CI360 M1: writes of clinical regimen/history MUST match both account and person.
    if (data.contexto_clinico_m1 !== undefined) {
      const auth = await getLocalFirstAuthUser();
      if (!auth.data.user || auth.data.user.id !== current.user_id)
        throw new Error("Conta autenticada não corresponde ao medicamento.");
      const normalized=normalizeMedicationClinicalContextM1(data.contexto_clinico_m1);
      const previous=current.contexto_clinico_m1?.dose_habitual_r02;
      // Existing clinical-context editors must not accidentally drop the preference.
      const previousContext=current.contexto_clinico_m1;
      data={...data,contexto_clinico_m1:{...normalized,...(normalized.dose_habitual_r02===undefined&&previous!==undefined?{dose_habitual_r02:previous}:{}),
        ...(normalized.laboratorio_etiqueta_v26===undefined&&previousContext?.laboratorio_etiqueta_v26!==undefined?{laboratorio_etiqueta_v26:previousContext.laboratorio_etiqueta_v26}:{}),
        ...(normalized.fabricante_preferido_v26===undefined&&previousContext?.fabricante_preferido_v26!==undefined?{fabricante_preferido_v26:previousContext.fabricante_preferido_v26}:{})}};
    }

    // An ordinary metadata form may round-trip plural or abbreviated spelling.
    // Preserve the exact stored unit if the dimension is unchanged; all other
    // stock changes still use the existing adjustment/count protocol.
    if(data.estoque_unidade_medida!==undefined && current.estoque_unidade_medida &&
       explicitStockUnit(current.estoque_unidade_medida)!==null &&
       explicitStockUnit(data.estoque_unidade_medida)===explicitStockUnit(current.estoque_unidade_medida)){
      data={...data,estoque_unidade_medida:current.estoque_unidade_medida};
    }
    const tratamentoIds =
      data.tratamento_ids !==
      undefined
        ? uniqueIds(
            data.tratamento_ids
          )
        : undefined;

    const cidIds =
      data.cid_ids !==
      undefined
        ? uniqueIds(
            data.cid_ids
          )
        : undefined;

    const now =
      new Date().toISOString();

    const payload:
      UpdateMedicamentoInput & {
        updated_at: string;
        synced: false;
      } = {
      ...data,

      ...(data.tratamento_ids !==
      undefined
        ? {
            tratamento_ids:
              tratamentoIds,
          }
        : {}),

      ...(data.cid_ids !==
      undefined
        ? {
            cid_ids:
              cidIds,
          }
        : {}),

      updated_at:
        now,

      synced:
        false,
    };

    // ========================================================
    // LOCAL
    // ========================================================

    const auth=await getLocalFirstAuthUser();if(!auth.data.user||auth.data.user.id!==current.user_id)throw Error('Conta autenticada não corresponde ao medicamento.');
    const authority=await prepareMacro02ClinicalWrite(current.user_id,{personId,medicationId:id,kind:'clinical'});
    const updateTables=[...compoundTablesR6.map(t=>db.table(t)),db.doseLogs,db.syncQueue,...(authority.isolated?[db.persons]:[]),...(authority.isolated||authority.localIntent?[db.table('macro02_device_enrollment')]:[])];
    const registroCompleto=await db.transaction('rw',updateTables,async()=>{
      const run=async()=>{
      await authority.assertCurrent();
      const latest=await db.medicamentos.get(id);if(!latest||latest.user_id!==current.user_id||latest.person_id!==personId||latest.updated_at!==current.updated_at)throw Error('Cadastro mudou desde a abertura. Revise antes de salvar.');
      const scope={user_id:current.user_id,person_id:personId,medicationId:id},queue=await db.syncQueue.toArray();
      if(medicationPending(queue,scope).length)throw Error('Medicamento possui operação acoplada pendente. Preserve a fila antes de alterar o cadastro.');
      const ordinary=queue.filter(q=>q.payload.user_id===scope.user_id&&q.payload.person_id===scope.person_id&&q.payload.macro02_atomic===undefined&&(q.table==='medicamentos'?q.payload.id===id:q.payload.medicamento_id===id));
      const newLocal=ordinary.some(q=>q.table==='medicamentos'&&q.operation==='add')&&!latest.estoque_ciclo_id;
      if(authority.writer==='premium'&&newLocal)throw Error('Cadastro anterior ainda não confirmado.');
      const before=observedStockContext(latest,scope);
      if(authority.writer==='legacy'&&(latest.estoque_ciclo_id!=null||('macro02_stock_managed' in latest&&latest.macro02_stock_managed===true))&&stockFieldsChanged(latest,{...latest,...payload}))throw Error('Ciclo Premium existente; revisão necessária.');
      const adjustment=authority.writer==='premium'&&stockFieldsChanged(latest,{...latest,...Object.fromEntries(Object.entries(payload).filter(([,v])=>v!==undefined))})&&!newLocal;
      const compoundBefore=adjustment?await captureCompoundLocalR6():null;
      if(adjustment){if(ordinary.length||metadataPendingProtection(queue,current.user_id).has('medicamentos',id))throw Error('Aguarde a confirmação da alteração anterior antes de ajustar estoque.');}
      await safeUpdateMedicamento(id,payload);
      if(adjustment)await db.medicamentos.update(id,{macro02_stock_managed:true});
      const saved=await db.medicamentos.get(id);if(!saved||saved.user_id!==current.user_id||saved.person_id!==personId)throw Error('Medicamento não confirmado localmente.');
      if(adjustment){
        if(!compoundBefore)throw Error('M02_COMPOUND_LOCAL_PREIMAGE');
        const atomic=parseStockAtomicIntent({version:2,mode:'adjustment',operationId:crypto.randomUUID(),previous:null,after:null,stockBefore:before,stockAfter:observedStockContext(saved,scope),stockRevisionBefore:latest.updated_at??null,stockRevisionAfter:saved.updated_at??null,stockReferenceAfter:saved.estoque_data_referencia??null,beforeCount:captureStockCount(latest),afterCount:captureStockCount(saved),acquisition:null,countedCurrentStock:null,initialStockQuantity:null,...nextAtomicPosition(queue,before,latest.updated_at??null)});
        const compound=makeMacro02CompoundR6({kind:'adjustment',uid:scope.user_id,epoch:requireMacro02AtomicEpoch(authority.epoch),before:{...latest},after:{...saved},stock:atomic,newId:()=>crypto.randomUUID()});
        await stageCompoundR6(compound,compoundBefore,authority);return saved;
      }
      await enfileirarOperacao('medicamentos','update',saved,{dispatchSync:false});
      const metadata=await db.syncQueue.where('chave').equals(`medicamentos:${id}`).first();
      if(!metadata||metadata.payload.user_id!==scope.user_id||metadata.payload.person_id!==scope.person_id||metadata.payload.updated_at!==saved.updated_at)throw Error('Cadastro sem confirmação na fila local.');
      await authority.assertCurrent();return saved;
      };
      // An adjustment uses its own complete compound postimage/outbox. Ordinary
      // metadata continues through the already certified residual adapter.
      const latest=await db.medicamentos.get(id);if(!latest)throw Error('Cadastro indisponível.');
      const changes=Object.fromEntries(Object.entries(payload).filter(([,v])=>v!==undefined));
      if(authority.writer==='premium'&&stockFieldsChanged(latest,{...latest,...changes}))return run();
      return runMacro02ResidualWrite(authority,current.user_id,[db.medicamentos,db.syncQueue],run,'medication-metadata');
    });solicitarProcessamentoSync();

    await reconcileMedicationNotifications(
      current,
      registroCompleto
    );

    return id;
  },

  // ==========================================================
  // DELETE
  // ==========================================================

  async delete(
    id: string,
    personId: string
  ) {
    return this.deleteSafe(
      id,
      personId
    );
  },

  // ==========================================================
  // DELETE SAFE
  // ==========================================================

  async deleteSafe(
    id: string,
    personId: string
  ) {
    const medicamento =
      await db.medicamentos.get(
        id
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

    /*
     * Um medicamento participa do prontuário longitudinal.
     * Removê-lo fisicamente apagava DoseLogs e quebrava a
     * identidade de eventos históricos. A operação pública de
     * remoção agora é uma descontinuação segura e reversível.
     */
    const now =
      new Date().toISOString();

    const descontinuado: Medicamento = {
      ...medicamento,
      status:
        "descontinuado",
      data_descontinuacao:
        medicamento.data_descontinuacao ||
        now.slice(0, 10),
      motivo_descontinuacao:
        medicamento.motivo_descontinuacao ||
        "Removido da rotina pelo usuário",
      updated_at:
        now,
      synced:
        false,
    };

    const auth=await getLocalFirstAuthUser();if(!auth.data.user||auth.data.user.id!==medicamento.user_id)throw Error('Conta autenticada não corresponde ao medicamento.');
    const authority=await prepareMacro02ClinicalWrite(medicamento.user_id);
    const registroCompleto=await runMacro02ResidualWrite(authority,medicamento.user_id,[db.medicamentos,db.syncQueue],async()=>{
      await authority.assertCurrent();
      const latest=await db.medicamentos.get(id);if(!latest||latest.user_id!==medicamento.user_id||latest.person_id!==personId||latest.updated_at!==medicamento.updated_at)throw Error('Cadastro mudou. Revise antes de descontinuar.');
      if((await readMedicationChain({user_id:medicamento.user_id,person_id:personId,medicationId:id})).length)throw Error('Medicamento possui operação acoplada pendente. Preserve a fila antes de descontinuar.');
      await safeUpdateMedicamento(id,descontinuado);const saved=await db.medicamentos.get(id);if(!saved||saved.user_id!==medicamento.user_id||saved.person_id!==personId)throw Error('Histórico não confirmado localmente.');
      await enfileirarOperacao('medicamentos','update',saved,{dispatchSync:false});await authority.assertCurrent();await authority.assertFinalQueue?.();return saved;
    },'medication-discontinue');solicitarProcessamentoSync();

    await reconcileMedicationNotifications(
      medicamento,
      registroCompleto
    );

    return id;
  },
};