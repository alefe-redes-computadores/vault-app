import {healthSeverityRank} from "@/lib/health-intelligence/priority";
import {homeLedgerInsight} from "@/lib/home/organization-experience-refinement";
import type {BrainV5Alert} from "@/lib/health-intelligence/brain-v5";
/** BR07-B: only presentation, using the existing clinical severity authority. */
export function brainPrioritySurface(alert:BrainV5Alert){
 const rank=healthSeverityRank(homeLedgerInsight(alert));
 return rank===4?{rank,label:"Atenção prioritária",card:"vault-br07-priority-4 vault-br07-card",ink:"vault-br07-priority-4 vault-br07-ink",tile:"vault-br07-tile"}:
 rank===3?{rank,label:"Atenção importante",card:"vault-br07-priority-3 vault-br07-card",ink:"vault-br07-priority-3 vault-br07-ink",tile:"vault-br07-tile"}:
 rank===2?{rank,label:"Vale revisar",card:"vault-br07-priority-2 vault-br07-card",ink:"vault-br07-priority-2 vault-br07-ink",tile:"vault-br07-tile"}:
 {rank,label:"Observação",card:"vault-br07-priority-1 vault-br07-card",ink:"vault-br07-priority-1 vault-br07-ink",tile:"vault-br07-tile"};
}
