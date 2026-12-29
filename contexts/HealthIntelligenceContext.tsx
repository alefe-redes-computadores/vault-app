"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readScopedBrainV5Settings } from "@/lib/repositories/settings";
import { brainV5AlertLedgerRepository as repo } from "@/lib/repositories/brainV5AlertLedger";
import { groupBrainV5Snapshot, type BrainV5Grouping, type BrainV5Alert } from "@/lib/health-intelligence/brain-v5";
import { operationFeedback } from "@/lib/user-operation-feedback";
import { useHealthIntelligence as useHealthIntelligenceEngine } from "@/hooks/useHealthIntelligence";

import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/hooks/useAuth";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { useCareFlowM2 } from "@/hooks/useCareFlowM2";
import { db } from "@/lib/db";
import { projectExperienceContext } from "@/lib/health-intelligence/experience-context";

type HealthIntelligenceValue = ReturnType<typeof useHealthIntelligenceEngine>;
type ExperienceSources = {
  context: HealthIntelligenceValue['context'];
  careCommand: HealthIntelligenceValue['careCommand'];
  isLoading: boolean;
  userId: string | undefined;
  personId: string | null | undefined;
  events: NonNullable<ReturnType<typeof useCareFlowM2>["events"]>;
  programs: import("@/lib/rehab-m5/types").RehabProgramM5[];
};
const ExperienceSourcesContext = createContext<ExperienceSources | null>(null);


const HealthIntelligenceContext = createContext<HealthIntelligenceValue | null>(null);
const EMPTY_LEDGER:BrainV5Alert[]=[];
type SharedBrainLedger={records:BrainV5Alert[];grouping:BrainV5Grouping;isLoading:boolean;error:string|null;scopeKey:string|null};
const BrainLedgerContext=createContext<SharedBrainLedger|null>(null);
export function useSharedBrainLedger(){const value=useContext(BrainLedgerContext);if(!value)throw Error("Brain ledger precisa estar no provider compartilhado.");return value;}

/**
 * V208: one reactive clinical engine per authenticated app tree.
 * Pages, contextual cards and notification reconcilers consume the same snapshot.
 */
export function HealthIntelligenceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { activePersonId } = useActivePersonId();
  const userId = user?.id;
  const scopeKey=userId&&activePersonId?JSON.stringify([userId,activePersonId]):null;
  const settings=useLiveQuery(async()=>userId?readScopedBrainV5Settings(userId):undefined,[userId]);
  const value=useHealthIntelligenceEngine({sharedBrainSettings:{settings}});
  const settingsReady=Boolean(userId&&settings?.user_id===userId);
  const stored=settingsReady?settings!.brain_v5_alert_ledger:EMPTY_LEDGER;
  const [ledgerError,setLedgerError]=useState<{scope:string;message:string}|null>(null);
  const [snoozeRevision,setSnoozeRevision]=useState(0);
  const records=useMemo(()=>activePersonId&&settingsReady?stored.filter(item=>item.person_id===activePersonId):EMPTY_LEDGER,[stored,settingsReady,activePersonId,snoozeRevision]);
  // CE13: one-shot expiration, not polling; date and native resume are already observed by the engine.
  useEffect(()=>{
    const now=Date.now();const next=records.reduce((earliest,item)=>{const at=Date.parse(item.snoozed_until||"");return Number.isFinite(at)&&at>now?Math.min(earliest,at):earliest;},Infinity);
    if(!Number.isFinite(next))return;
    const timer=window.setTimeout(()=>setSnoozeRevision(n=>n+1),Math.min(2147483647,Math.max(1,next-now+10)));
    return()=>window.clearTimeout(timer);
  },[records,snoozeRevision]);
  // CE13: reconcile at the shared provider, independently of the current page.
  useEffect(()=>{
    if(!userId||!activePersonId||!scopeKey||!settingsReady||value.isLoading||value.error||value.context?.userId!==userId||value.context?.personId!==activePersonId)return;
    let cancelled=false;
    const unknownStockIds = new Set(value.context.medicamentos.flatMap(medication =>
      medication.id && !Number.isFinite(medication.estoque_quantidade) ? [medication.id] : []));
    void repo.reconcile(userId,activePersonId,value.insights,()=>!cancelled,unknownStockIds)
      .then(()=>{if(!cancelled)setLedgerError(previous=>previous?.scope===scopeKey?null:previous);})
      .catch(reason=>{if(!cancelled)setLedgerError({scope:scopeKey,message:operationFeedback(reason,"Não foi possível atualizar a memória")});});
    return()=>{cancelled=true;};
  },[userId,activePersonId,scopeKey,settingsReady,stored,value.context,value.insights,value.isLoading,value.error,snoozeRevision]);
  // LF05: share time-independent grouping across all mounted consumers of this exact scoped snapshot.
  // Temporal decisions (snooze, calibration) retain their own clock-aware evaluation.
  const grouping=useMemo(()=>groupBrainV5Snapshot(records),[records,scopeKey]);
  const ledger=useMemo<SharedBrainLedger>(()=>({records,grouping,scopeKey,isLoading:value.isLoading||!settingsReady,error:ledgerError?.scope===scopeKey?ledgerError.message:null}),[records,grouping,scopeKey,value.isLoading,settingsReady,ledgerError]);
  const { events } = useCareFlowM2();
  const rehab = useLiveQuery(async () => ({
    userId, personId: activePersonId,
    rows: userId && activePersonId ? await db.rehab_programs_m5.where("user_id").equals(userId)
      .filter(row => row.person_id === activePersonId && !row.deleted_at).toArray() : [],
  }), [userId, activePersonId]);
  const sources = useMemo<ExperienceSources>(() => ({
    context:value.context,careCommand:value.careCommand,isLoading:value.isLoading, userId, personId:activePersonId, events:events ?? [],
    programs:rehab?.userId === userId && rehab?.personId === activePersonId ? rehab?.rows ?? [] : [],
  }), [value.context,value.careCommand,value.isLoading,userId,activePersonId,events,rehab]);
  return (
    <HealthIntelligenceContext.Provider value={value}>
      <BrainLedgerContext.Provider value={ledger}><ExperienceSourcesContext.Provider value={sources}>{children}</ExperienceSourcesContext.Provider></BrainLedgerContext.Provider>
    </HealthIntelligenceContext.Provider>
  );
}

export function useOptionalHealthIntelligence(){return useContext(HealthIntelligenceContext);}

export function useSharedHealthIntelligence(_options: { includeAudit?: boolean } = {}) {
  const value = useContext(HealthIntelligenceContext);
  if (!value) throw new Error("useSharedHealthIntelligence precisa estar dentro de HealthIntelligenceProvider.");
  return value;
}

export function useExperienceContext(day?: string) {
  const sources = useContext(ExperienceSourcesContext);
  return useMemo(() => {
    const context = sources?.context;
    if (!sources || !context || sources.isLoading ||
        context.userId !== sources.userId || context.personId !== sources.personId) return null;
    return projectExperienceContext(context, sources.careCommand, sources.events,
      sources.programs, day ?? context.hoje ?? "");
  }, [sources, day]);
}
