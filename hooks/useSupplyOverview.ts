"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "./useAuth";
import { useActivePersonId } from "./useActivePersonId";
import { getSupplyOverview } from "@/lib/repositories/healthSupplyOverview";
export function useSupplyOverview() {
  const { user } = useAuth(),
    { activePersonId } = useActivePersonId();
  const result = useLiveQuery(async () => {
    if (!user?.id || !activePersonId) return {uid:user?.id,pid:activePersonId,data:null};
    const uid=user.id,pid=activePersonId;
    return {uid,pid,data:await getSupplyOverview(uid,pid)};
  }, [activePersonId, user?.id]);
  // Dexie may retain the previous result during a dependency transition.
  // Undefined means the current scope is not ready; never expose another person's snapshot.
  return result?.uid===user?.id&&result?.pid===activePersonId?result?.data:undefined;
}
