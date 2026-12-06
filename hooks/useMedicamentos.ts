// hooks/useMedicamentos.ts
"use client";

import {
  useCallback, useMemo,
} from "react";

import {
  useLiveQuery,
} from "dexie-react-hooks";

import {
  db,
} from "@/lib/db";

import {
  medicamentosRepository,
  readMedicationRowsForOwner,
  readMedicationRowForOwner,
} from "@/lib/repositories/medicamentos";

import {
  useActivePersonId,
} from "./useActivePersonId";
import {useAuth} from "./useAuth";

import type {
  CreateMedicamentoInput,
  UpdateMedicamentoInput,
} from "@/lib/types";

// ============================================================
// TYPES
// ============================================================

type AddMedicamentoInput = Omit<
  CreateMedicamentoInput,
  "person_id"
>;

// ============================================================
// HOOK
// ============================================================

export function useMedicamentos() {
  const {
    activePersonId,
  } =
    useActivePersonId();
  const {user}=useAuth();

  // ==========================================================
  // LIST
  // ==========================================================

  const owner = user?.id;
  const scope = owner && activePersonId ? JSON.stringify([owner,activePersonId]) : null;
  const observed = useLiveQuery(async () => ({
    scope,
    rows: owner && activePersonId ? await readMedicationRowsForOwner(owner,activePersonId) : [],
  }),[scope]);
  const medicamentosIncluindoDescontinuados = observed?.scope===scope ? observed?.rows : undefined;
  // VAULT_SOS_AFTER_DISCONTINUATION_V94
  const medicamentos=useMemo(()=>medicamentosIncluindoDescontinuados?.filter(m=>m.status!=="descontinuado"||m.tipo_uso==="sos"||m.tipo_uso==="esporadico"),[medicamentosIncluindoDescontinuados]);

  // ==========================================================
  // GET
  // ==========================================================

  const getMedicamento =
    useCallback(
      async (
        id: string
      ) => {
        if (!activePersonId || !user?.id) return undefined;
        return readMedicationRowForOwner(user.id,activePersonId,id);
      },
      [
        activePersonId,
        user?.id,
      ]
    );

  // ==========================================================
  // CREATE
  // ==========================================================

  const addMedicamento =
    useCallback(
      async (
        data: AddMedicamentoInput
      ) => {
        if (
          !activePersonId
        ) {
          throw new Error(
            "Pessoa ativa não identificada."
          );
        }

        return medicamentosRepository.create(
          {
            ...data,

            person_id:
              activePersonId,
          }
        );
      },
      [
        activePersonId,
      ]
    );

  // ==========================================================
  // UPDATE
  // ==========================================================

  const confirmStockCount=useCallback(async(id:string,count:number,expected:import("@/lib/dose-premium/stock-cycle").StockCountSnapshot)=>{
    if(!activePersonId)throw Error('Pessoa ativa não identificada.');
    return medicamentosRepository.confirmStockCount(id,activePersonId,count,expected);
  },[activePersonId]);

  const updateMedicamento =
    useCallback(
      async (
        id: string,
        data: UpdateMedicamentoInput
      ) => {
        if (
          !activePersonId
        ) {
          throw new Error(
            "Pessoa ativa não identificada."
          );
        }

        return medicamentosRepository.update(
          id,
          activePersonId,
          data
        );
      },
      [
        activePersonId,
      ]
    );

  // ==========================================================
  // DELETE
  // ==========================================================

  const deleteMedicamento =
    useCallback(
      async (
        id: string
      ) => {
        if (
          !activePersonId
        ) {
          throw new Error(
            "Pessoa ativa não identificada."
          );
        }

        return medicamentosRepository.delete(
          id,
          activePersonId
        );
      },
      [
        activePersonId,
      ]
    );

  return {
    medicamentos: medicamentos || [],
    medicamentosIncluindoDescontinuados: medicamentosIncluindoDescontinuados || [],
    isLoading:
      Boolean(activePersonId) &&
      (medicamentos === undefined ||
        medicamentosIncluindoDescontinuados === undefined),
    getMedicamento,
    addMedicamento,
    updateMedicamento,
    confirmStockCount,
    deleteMedicamento,
  };
}
