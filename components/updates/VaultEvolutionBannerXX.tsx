"use client";
import {useSyncExternalStore} from "react";
import {Sparkles,ChevronRight} from "lucide-react";
import {getVaultUpdateServerSnapshot,getVaultUpdateSnapshot,subscribeVaultUpdates} from "@/lib/updates/client";
import {eligibleEvolutionXX,evolutionReceiptKeyXX,evolutionStorageXX,readEvolutionXX,subscribeEvolutionReadXX} from "@/lib/updates/evolution-read-xx";

/** Passive discovery, no Inbox, toast, new fetch or installation claim. */
export function VaultEvolutionBannerXX({accountId}:{accountId?:string|null}){
 const snapshot=useSyncExternalStore(subscribeVaultUpdates,getVaultUpdateSnapshot,getVaultUpdateServerSnapshot);
 const eligible=eligibleEvolutionXX(snapshot);
 const key=evolutionReceiptKeyXX(accountId,eligible?.identity);
 const state=useSyncExternalStore(subscribeEvolutionReadXX,()=>readEvolutionXX(evolutionStorageXX(),key),()=>"unavailable" as const);
 if(!eligible||state!=="unseen")return null;
 const count=eligible.delivery.benefits.length;
 return <a data-vault-ec08-banner href="#mais-destino-evolucoes" className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-[18px] border border-violet-300/25 bg-violet-300/[.07] px-3 py-2.5 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-300/10"><Sparkles size={20} className="text-violet-300" aria-hidden="true"/></span>
  <span className="min-w-0 flex-1"><strong className="block break-words text-sm font-semibold text-ink-primary">Seu VAULT evoluiu.</strong><span className="mt-0.5 block break-words text-xs leading-relaxed text-ink-secondary">{count} {count===1?"melhoria publicada":"melhorias publicadas"} para conhecer</span></span>
  <ChevronRight size={18} className="shrink-0 text-violet-300" aria-hidden="true"/>
 </a>
}
