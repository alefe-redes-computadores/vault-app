// hooks/useMedicamentos.ts
"use client";

import {
  useCallback,
} from "react";

import {
  useLiveQuery,
} from "dexie-react-hooks";

import {
  db,
} from "@/lib/db";

import {
  medicamentosRepository,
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

  const medicamentos =
    useLiveQuery(
      () => {
        if (
          !activePersonId
        ) {
          return [];
        }

        return medicamentosRepository.getAll(
          activePersonId
        );
      },
      [
        activePersonId,
        user?.id,
      ]
    );

  // VAULT_SOS_AFTER_DISCONTINUATION_V94
  const medicamentosIncluindoDescontinuados =
    useLiveQuery(
      () => {
        if (!activePersonId) {
          return [];
        }
        return medicamentosRepository.getAllIncludingDiscontinued(
          activePersonId
        );
      },
      [activePersonId,user?.id]
    );

  // ==========================================================
  // GET
  // ==========================================================

  const getMedicamento =
    useCallback(
      async (
        id: string
      ) => {
        if (
          !activePersonId
        ) {
          return undefined;
        }

        return medicamentosRepository.getById(
          id,
          activePersonId
        );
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
