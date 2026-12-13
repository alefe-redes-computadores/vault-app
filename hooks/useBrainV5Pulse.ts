"use client";
import { useMemo } from "react";
import { useSharedBrainLedger } from "@/contexts/HealthIntelligenceContext";
import { brainV5Counters,brainV5DecisionBrief,brainV5IsSnoozed,brainV5Journeys,rankBrainV5 } from "@/lib/health-intelligence/brain-v5";
import {buildBrainPortfolio} from "@/lib/health-intelligence/brain-portfolio";
export function useBrainV5Pulse(){
 const ledger=useSharedBrainLedger();
 const records=ledger.records;
 const ranked=useMemo(()=>rankBrainV5(records.filter(x=>x.state!=="resolved"&&!brainV5IsSnoozed(x))),[records]);
 const brief=useMemo(()=>brainV5DecisionBrief(records),[records]);
 const journeys=useMemo(()=>brainV5Journeys(records),[records]);
 const portfolio=useMemo(()=>buildBrainPortfolio(records),[records]);
 return {records,scopeKey:ledger.scopeKey,counters:brainV5Counters(records),brief,portfolio,journeys,top:portfolio.focus[0]?.journey.primary??ranked[0]??null,isLoading:ledger.isLoading};
}
