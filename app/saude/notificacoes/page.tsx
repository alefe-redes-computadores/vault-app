"use client";
import {Suspense} from "react";
import {ArrowLeft,SlidersHorizontal} from "lucide-react";
import {useRouter} from "next/navigation";
import {useReturnContext} from "@/hooks/useReturnContext";
import {NotificationInboxExperience} from "@/components/notifications/NotificationInboxExperience";
function InboxPage(){
 const router=useRouter(),{backTarget}=useReturnContext("/mais");
 return <main className="min-h-dvh bg-void px-4 pb-28 pt-4 text-ink-primary vault-adaptive-tail">
 <header className="mx-auto mb-5 flex max-w-xl items-center gap-3"><button type="button" onClick={()=>router.replace(backTarget)} aria-label="Voltar" className="grid size-11 shrink-0 place-items-center rounded-[15px] border border-surface-border bg-surface"><ArrowLeft size={20}/></button><div className="min-w-0 flex-1"><p className="text-[10px] font-semibold uppercase tracking-wider text-ice">VAULT INBOX</p><h1 className="break-words font-display text-2xl font-semibold">Notificações</h1></div><button type="button" aria-label="Preferências de notificações" onClick={()=>router.push("/saude/lembretes?view=preferences&return_to=%2Fsaude%2Fnotificacoes")} className="grid size-11 shrink-0 place-items-center rounded-[15px] border border-surface-border bg-surface"><SlidersHorizontal size={19}/></button></header>
 <NotificationInboxExperience/>
 </main>;
}
export default function NotificationInboxPage(){return <Suspense fallback={<div className="min-h-dvh bg-void"/>}><InboxPage/></Suspense>;}
