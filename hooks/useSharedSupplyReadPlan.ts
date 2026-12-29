"use client";
import {useMemo} from "react";
import {useOptionalHealthIntelligence} from "@/contexts/HealthIntelligenceContext";
import {sharedSupplyReadPlanH} from "@/lib/health-supply/shared-supply-read-h";
export function useSharedSupplyReadPlan(uid:string|undefined,pid:string|null|undefined){
 const brain=useOptionalHealthIntelligence();
 const context=brain?.context??null,isLoading=brain?.isLoading??false,error=brain?.error??null,present=brain!==null;
 return useMemo(()=>sharedSupplyReadPlanH(present?{context,isLoading,error}:null,uid,pid),[present,context,isLoading,error,uid,pid]);
}
