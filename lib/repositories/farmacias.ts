import { getLocalFirstAuthUser } from "@/lib/supabase/local-auth";
// lib/repositories/farmacias.ts

import { db } from "@/lib/db";
import { enfileirarOperacao } from "@/lib/sync/enfileirarOperacao";
import { supabase } from "@/lib/supabase/client";
import { normalizeSelectionText } from "@/lib/forms/selection-search";
import { solicitarProcessamentoSync } from "@/lib/sync/enfileirarOperacao";
import type {
  Farmacia,
} from "@/lib/types";

// ============================================================
// TYPES
// ============================================================

type CreateFarmaciaInput = Omit<
  Farmacia,
  | "id"
  | "user_id"
  | "person_id"
  | "created_at"
  | "updated_at"
  | "synced"
> & {
  id?: string;
};

type UpdateFarmaciaInput = Partial<
  Omit<
    Farmacia,
    | "id"
    | "user_id"
    | "person_id"
    | "created_at"
  >
>;

// ============================================================
// REPOSITORY
// ============================================================

export const farmaciasRepository = {
  // ==========================================================
  // LIST
  // ==========================================================

  async getAll() {
    const {data:{user}}=await getLocalFirstAuthUser();
    if(!user)return [];
    return db.farmacias.filter(row=>row.user_id===user.id).toArray();
  },

  // ==========================================================
  // GET
  // ==========================================================

  async getById(
    id: string
  ) {
    const {data:{user}}=await getLocalFirstAuthUser();
    const row=await db.farmacias.get(id);
    return user&&row?.user_id===user.id?row:undefined;
  },

  // ==========================================================
  // CREATE
  // ==========================================================

  async create(
    data:
      CreateFarmaciaInput,
    options: {reuseByName?:boolean} = {}
  ) {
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

    const now =
      new Date().toISOString();

    const farmaciaId =
      data.id ||
      crypto.randomUUID();

    /*
     * Farmácia é GLOBAL por usuário.
     *
     * Não recebe nem grava person_id.
     *
     * tipo/is_sus são dados globais da Farmácia
     * e agora também são sincronizados com o Supabase.
     */
    const farmaciaCompleta:
      Farmacia = {
      ...data,

      id:
        farmaciaId,

      user_id:
        user.id,

      created_at:
        now,

      updated_at:
        now,

      synced:
        false,
    };

    const resultId = await db.transaction(
      "rw",
      [
        db.farmacias,
        db.syncQueue,
      ],
      async () => {
        const name=normalizeSelectionText(farmaciaCompleta.nome);
        if(!name)throw Error("Informe o nome da farmácia.");
        const sameName=await db.farmacias.filter(row=>row.user_id===user.id&&normalizeSelectionText(row.nome)===name).toArray();
        if(options.reuseByName&&sameName.length){
          if(sameName.length!==1||!sameName[0].id)throw Error("Há mais de uma farmácia com esse nome. Selecione pelo endereço.");
          return sameName[0].id;
        }
        const duplicate=sameName.find(row=>normalizeSelectionText(row.endereco??"")===normalizeSelectionText(farmaciaCompleta.endereco??"")&&(row.telefone??"").replace(/\D/g,"")===(farmaciaCompleta.telefone??"").replace(/\D/g,""));
        if(duplicate)throw Error("Já existe uma farmácia com esse nome e contato. Abra o cadastro existente.");
        await db.farmacias.add(farmaciaCompleta);

        await enfileirarOperacao(
          "farmacias",
          "add",
          farmaciaCompleta,{dispatchSync:false}
        );
        const queued=await db.syncQueue.where("chave").equals(`farmacias:${farmaciaId}`).first();
        if(!queued||queued.payload.id!==farmaciaId||queued.payload.user_id!==user.id)throw Error("Cadastro da farmácia não confirmado na fila local.");
        return farmaciaId;
      }
    );
    solicitarProcessamentoSync();
    return resultId;
  },

  async selectOrCreateByName(name:string):Promise<Farmacia>{
    const id=await this.create({nome:name.trim()},{reuseByName:true});
    const row=await this.getById(id);
    if(!row)throw Error("Farmácia não disponível na conta ativa.");
    return row;
  },

  // ==========================================================
  // UPDATE
  // ==========================================================

  async update(
    id: string,
    data:
      UpdateFarmaciaInput
  ) {
    const current =
      await db.farmacias.get(
        id
      );

    const {data:{user}}=await getLocalFirstAuthUser();
    if (!current || !user || current.user_id!==user.id) {
      throw new Error(
        "Farmácia não encontrada."
      );
    }

    const now =
      new Date().toISOString();

    /*
     * O sync usa UPSERT.
     *
     * Portanto a fila recebe sempre a Farmácia COMPLETA,
     * evitando depender de merge parcial da fila.
     *
     * Também limpamos person_id legado.
     */
    const updatedFarmacia:
      Farmacia = {
      ...current,
      ...data,

      id:
        current.id,

      user_id:
        current.user_id,

      person_id:
        undefined,

      updated_at:
        now,

      synced:
        false,
    };

    await db.transaction(
      "rw",
      [
        db.farmacias,
        db.syncQueue,
      ],
      async () => {
        const fresh=await db.farmacias.get(id);
        if(!fresh||fresh.user_id!==user.id||fresh.updated_at!==current.updated_at)throw Error("A farmácia mudou. Confira o cadastro antes de salvar.");
        await db.farmacias.put(updatedFarmacia);

        await enfileirarOperacao(
          "farmacias",
          "update",
          updatedFarmacia,{dispatchSync:false}
        );
        const queued=await db.syncQueue.where("chave").equals(`farmacias:${id}`).first();
        if(!queued||queued.payload.id!==id||queued.payload.user_id!==user.id)throw Error("Edição da farmácia não confirmada na fila local.");
      }
    );
    solicitarProcessamentoSync();
    return id;
  },

  // ==========================================================
  // DELETE
  // ==========================================================

  async delete(
    id: string
  ) {
    return this.deleteSafe(
      id
    );
  },

  // ==========================================================
  // DELETE SAFE
  // ==========================================================

  async deleteSafe(
    id: string
  ) {
    const farmacia =
      await db.farmacias.get(
        id
      );

    const {data:{user}}=await getLocalFirstAuthUser();
    if (!farmacia || !user || farmacia.user_id!==user.id) {
      throw new Error(
        "Farmácia não encontrada."
      );
    }

    const now =
      new Date().toISOString();

    /*
     * Farmácia é global.
     *
     * Todos os medicamentos e renovações de TODAS
     * as pessoas devem apenas perder farmacia_id.
     *
     * Os registros clínicos são preservados.
     */
    await db.transaction(
      "rw",
      [
        db.farmacias,
        db.medicamentos,
        db.renovacoes,
        db.syncQueue,
      ],
      async () => {
        // ------------------------------------------------------
        // MEDICAMENTOS
        // ------------------------------------------------------

        const medicamentosAfetados =
          await db.medicamentos
            .where(
              "farmacia_id"
            )
            .equals(
              id
            )
            .toArray();

        for (
          const medicamento of
          medicamentosAfetados
        ) {
          if (
            !medicamento.id || medicamento.user_id!==user.id
          ) {
            continue;
          }

          const updatedMedicamento:
            typeof medicamento = {
            ...medicamento,

            farmacia_id:
              undefined,

            updated_at:
              now,

            synced:
              false,
          };

          await db.medicamentos.put(
            updatedMedicamento
          );

          await enfileirarOperacao(
            "medicamentos",
            "update",
            updatedMedicamento
          );
        }

        // ------------------------------------------------------
        // RENOVAÇÕES
        // ------------------------------------------------------

        const renovacoesAfetadas =
          await db.renovacoes
            .where(
              "farmacia_id"
            )
            .equals(
              id
            )
            .toArray();

        for (
          const renovacao of
          renovacoesAfetadas
        ) {
          if (
            !renovacao.id || renovacao.user_id!==user.id
          ) {
            continue;
          }

          const updatedRenovacao:
            typeof renovacao = {
            ...renovacao,

            farmacia_id:
              undefined,

            updated_at:
              now,

            synced:
              false,
          };

          await db.renovacoes.put(
            updatedRenovacao
          );

          await enfileirarOperacao(
            "renovacoes",
            "update",
            updatedRenovacao
          );
        }

        // ------------------------------------------------------
        // FARMÁCIA
        // ------------------------------------------------------

        await db.farmacias.delete(
          id
        );

        await enfileirarOperacao(
          "farmacias",
          "delete",
          {
            id,
          }
        );
      }
    );

    return id;
  },
};