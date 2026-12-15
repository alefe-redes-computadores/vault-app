"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "./useAuth";
import { useActivePersonId } from "./useActivePersonId";
import { getSupplyOverview } from "@/lib/repositories/healthSupplyOverview";
import {useSharedSupplyReadPlan} from "./useSharedSupplyReadPlan";
export function useSupplyOverview() {
  const { user } = useAuth(),
    { activePersonId } = useActivePersonId();
  const plan=useSharedSupplyReadPlan(user?.id,activePersonId);
  // Keep the previous local read available during cold start and scope changes.
  const fallback=plan.mode==="fallback"||plan.mode==="pending";
  const result = useLiveQuery(async () => {
    if (!fallback||!user?.id || !activePersonId) return {uid:user?.id,pid:activePersonId,data:null};
    const uid=user.id,pid=activePersonId;
    return {uid,pid,data:await getSupplyOverview(uid,pid)};
  }, [activePersonId, user?.id,fallback]);
  if(plan.mode==="ready")return plan.data;
  if(plan.mode==="empty")return null;
  if(!fallback)return undefined;
  // Dexie may retain the previous result during a dependency transition.
  // Undefined means the current scope is not ready; never expose another person's snapshot.
  return result?.uid===user?.id&&result?.pid===activePersonId?result?.data??undefined:undefined;
}
