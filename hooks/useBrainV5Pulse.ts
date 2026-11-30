"use client";
import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/hooks/useAuth";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { db } from "@/lib/db";
import { mergeBrainV5SettingsLedger } from "@/lib/repositories/settings";
import { brainV5Counters,brainV5DecisionBrief,brainV5IsSnoozed,brainV5Journeys,rankBrainV5,type BrainV5Alert } from "@/lib/health-intelligence/brain-v5";
import {buildBrainPortfolio} from "@/lib/health-intelligence/brain-portfolio";
export function useBrainV5Pulse(){
 const {user}=useAuth(); const {activePersonId}=useActivePersonId();
 const settings=useLiveQuery(async () => user?.id?db.settings.where("user_id").equals(user.id).toArray().then(rows=>({user_id:user.id,brain_v5_alert_ledger:mergeBrainV5SettingsLedger(rows,user.id)})):undefined,[user?.id]) as ({user_id?:string;brain_v5_alert_ledger?:BrainV5Alert[]}|undefined);
 const records=useMemo(()=>user?.id&&settings?.user_id===user.id&&activePersonId&&Array.isArray(settings?.brain_v5_alert_ledger)?settings!.brain_v5_alert_ledger!.filter(x=>x.person_id===activePersonId):[],[settings,activePersonId,user?.id]);
 const ranked=useMemo(()=>rankBrainV5(records.filter(x=>x.state!=="resolved"&&!brainV5IsSnoozed(x))),[records]);
 const brief=useMemo(()=>brainV5DecisionBrief(records),[records]);
 const journeys=useMemo(()=>brainV5Journeys(records),[records]);
 const portfolio=useMemo(()=>buildBrainPortfolio(records),[records]);
 return {records,counters:brainV5Counters(records),brief,portfolio,journeys,top:portfolio.focus[0]?.journey.primary??ranked[0]??null,isLoading:Boolean(user?.id&&settings===undefined)};
}
