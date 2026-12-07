import {healthSeverityRank} from "@/lib/health-intelligence/priority";
import {homeLedgerInsight} from "@/lib/home/organization-experience-refinement";
import type {BrainV5Alert} from "@/lib/health-intelligence/brain-v5";
/** BR07-B: only presentation, using the existing clinical severity authority. */
export function brainPrioritySurface(alert:BrainV5Alert){
 const rank=healthSeverityRank(homeLedgerInsight(alert));
 return rank===4?{rank,label:"Atenção prioritária",card:"border-[#9c5263] bg-[#2b1922]",ink:"text-[#f39aa9]",tile:"bg-[#482632]"}:
 rank===3?{rank,label:"Atenção importante",card:"border-[#77505a] bg-[#251c25]",ink:"text-[#f4a58e]",tile:"bg-[#3a282f]"}:
 rank===2?{rank,label:"Vale revisar",card:"border-[#635432] bg-[#242119]",ink:"text-[#e3bf77]",tile:"bg-[#382f20]"}:
 {rank,label:"Observação",card:"border-[#4a405f] bg-[#1d1c29]",ink:"text-[#b4a0ec]",tile:"bg-[#30283f]"};
}
