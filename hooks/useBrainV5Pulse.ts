"use client";
import { useMemo } from "react";
import { useSharedBrainLedger } from "@/contexts/HealthIntelligenceContext";
import { brainV5Counters,brainV5DecisionBrief,brainV5IsSnoozed,rankBrainV5 } from "@/lib/health-intelligence/brain-v5";
import {buildBrainPortfolio} from "@/lib/health-intelligence/brain-portfolio";
export function useBrainV5Pulse(){
 const ledger=useSharedBrainLedger();
 const records=ledger.records;
 const ranked=useMemo(()=>rankBrainV5(records.filter(x=>x.state!=="resolved"&&!brainV5IsSnoozed(x))),[records]);
 const grouping=ledger.grouping;
 const journeys=grouping.journeys;
 const brief=useMemo(()=>brainV5DecisionBrief(records,grouping),[records,grouping]);
 const portfolio=useMemo(()=>buildBrainPortfolio(records,3,grouping),[records,grouping]);
 return {records,scopeKey:ledger.scopeKey,counters:brainV5Counters(records),brief,portfolio,journeys,top:portfolio.focus[0]?.journey.primary??ranked[0]??null,isLoading:ledger.isLoading};
}
