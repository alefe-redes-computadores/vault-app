"use client";
import {useBrainV5Alerts} from "@/hooks/useBrainV5Alerts";
import {BrainV5DetailSheet} from "@/components/vault-intelligence/BrainV5DetailSheet";
import {homeBrainCategory} from "@/lib/home/organization-experience-refinement";
import type {BrainV5Alert} from "@/lib/health-intelligence/brain-v5";
export function HomeBrainLedgerDetail({alert,onClose,onNavigate}:{alert:BrainV5Alert;onClose:()=>void;onNavigate:(href:string)=>void}){
 const brain=useBrainV5Alerts();
 const current=brain.records.find(a=>a.key===alert.key&&a.person_id===alert.person_id);
 if(!current)return null;
 return <BrainV5DetailSheet key={current.key} returnScope={brain.scopeKey?`home:${brain.scopeKey}`:null} alert={current} evidenceContext={brain.evidenceContext(current,new Date().toISOString())} contextTitle={brain.contextTitle} familyLabel={homeBrainCategory(current)} stateLabel={current.state==="resolved"?"Histórico":"Em acompanhamento"} onClose={onClose} onContext={onNavigate} onFeedback={v=>void brain.feedback(current.key,v)} onSnooze={days=>{const until=new Date();until.setDate(until.getDate()+days);void brain.snoozeMany([current.key],until.toISOString());onClose();}} onReview={()=>void brain.review(current)}/>;
}
