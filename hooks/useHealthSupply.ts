"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { useActivePersonId } from "./useActivePersonId";
import { useAuth } from "./useAuth";
import type { SupplyData } from "@/lib/health-supply/types";
import {useSharedSupplyReadPlan} from "./useSharedSupplyReadPlan";
const emptySupply:SupplyData={processos:[],ciclos:[],itens:[],documentos:[]};
export function useHealthSupply() {
  const { activePersonId } = useActivePersonId(),
    { user } = useAuth();
  const plan=useSharedSupplyReadPlan(user?.id,activePersonId);
  const fallback=plan.mode==="fallback"||plan.mode==="pending";
  const data = useLiveQuery(async () => {
    if (!fallback||!activePersonId || !user?.id)
      return { uid: user?.id, pid: activePersonId, data:null };
    const [processos, ciclos, itens, documentos] = await Promise.all([
      db.fornecimentos.where("person_id").equals(activePersonId).toArray(),
      db.fornecimento_ciclos
        .where("person_id")
        .equals(activePersonId)
        .toArray(),
      db.fornecimento_itens.where("person_id").equals(activePersonId).toArray(),
      db.fornecimento_documentos
        .where("person_id")
        .equals(activePersonId)
        .toArray(),
    ]);
    const scoped = <T extends { user_id: string }>(rows: T[]) =>
      rows.filter((x) => x.user_id === user.id);
    return { uid: user.id, pid: activePersonId, data: {
      processos: scoped(processos),
      ciclos: scoped(ciclos),
      itens: scoped(itens),
      documentos: scoped(documentos),
    } };
  }, [activePersonId, user?.id,fallback]);
  if(plan.mode==="ready")return {data:plan.data.data,loading:false,personId:activePersonId};
  if(plan.mode==="empty")return {data:emptySupply,loading:false,personId:activePersonId};
  const scoped=fallback&&data?.uid===user?.id&&data?.pid===activePersonId?data?.data:undefined;
  return {data:scoped??emptySupply,loading:!scoped,personId:activePersonId};
}
