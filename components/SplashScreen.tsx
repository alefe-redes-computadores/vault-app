"use client";

import type { ReactNode } from "react";
import { CloudDownload, Database, Loader2, ShieldCheck, WifiOff, AlertCircle, RefreshCw } from "lucide-react";

type StartupPhase = "session" | "local" | "cloud" | "offline" | "error" | "profile" | "entry";
const phaseCopy: Record<StartupPhase,{title:string;detail:string;icon:typeof ShieldCheck;working:boolean}> = {
  session:{title:"Abrindo seu VAULT",detail:"Preparando o acesso aos seus registros.",icon:ShieldCheck,working:true},
  local:{title:"Seus dados neste aparelho",detail:"Carregando os registros disponíveis localmente.",icon:Database,working:true},
  cloud:{title:"Preparando seu perfil",detail:"Este aparelho ainda precisa conferir o perfil existente na nuvem.",icon:CloudDownload,working:true},
  offline:{title:"Sem conexão",detail:"Conecte-se à internet para conferir se sua conta já possui um perfil. Seus dados locais serão preservados.",icon:WifiOff,working:false},
  error:{title:"Conferência não concluída",detail:"Não foi possível conferir seus dados na nuvem. Tente novamente antes de criar um perfil.",icon:AlertCircle,working:false},
  profile:{title:"Preparando seus perfis",detail:"Organizando o acesso à pessoa selecionada.",icon:ShieldCheck,working:true},
  entry:{title:"Abrindo o acesso seguro",detail:"Preparando a próxima tela.",icon:ShieldCheck,working:true},
};

/** Render real readiness, never a timed splash or fabricated progress bar.
 * This surface is only used by the existing session/profile gate. */
export function VaultStartupState({phase,slow=false,onRetry}:{phase:StartupPhase;slow?:boolean;onRetry?:()=>void}){
  const copy=phaseCopy[phase],Icon=copy.icon;
  return <main className="vault-auth-surface relative flex min-h-[100dvh] items-center justify-center bg-void px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-ink-primary">
    <section className="w-full max-w-[360px] text-center">
      <div className="relative mx-auto mb-6 grid size-24 place-items-center">
        <span className="absolute inset-0 rounded-full bg-ice/[.08] blur-2xl" aria-hidden="true"/>
        <img src="/icon-v2-192x192.png" alt="" width={88} height={88} className="relative size-[88px] object-contain" aria-hidden="true"/>
      </div>
      <p className="mb-5 font-display text-xl font-semibold tracking-[.18em] text-ink-primary">VAULT</p>
      <div role={phase==="error"?"alert":"status"} aria-live="polite" aria-busy={copy.working} className="rounded-[24px] border border-surface-border/70 bg-surface p-5 shadow-vault">
        <div className={`mx-auto mb-3 grid size-11 place-items-center rounded-2xl ${phase==="error"||phase==="offline"?"bg-amber-400/10 text-amber-300":"bg-ice/10 text-ice"}`}><Icon size={22} aria-hidden="true"/></div>
        <h1 className="font-display text-lg font-semibold">{copy.title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">{slow&&phase==="cloud"?"A conferência está demorando mais que o habitual. Nenhum registro será alterado enquanto o perfil não for identificado.":copy.detail}</p>
        {copy.working&&<span className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-ink-secondary"><Loader2 size={15} className="motion-safe:animate-spin text-ice" aria-hidden="true"/>Em andamento</span>}
      </div>
      {onRetry&&<button type="button" onClick={onRetry} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ice px-4 text-sm font-semibold text-void"><RefreshCw size={17}/>Tentar novamente</button>}
      <p className="mt-5 flex items-center justify-center gap-2 text-xs text-ink-muted"><ShieldCheck size={15} className="shrink-0 text-ice" aria-hidden="true"/>Seus registros permanecem protegidos.</p>
    </section>
  </main>;
}

/** Legacy layout wrapper. The actual readiness gate above owns startup. */
export function SplashScreen({children}:{children:ReactNode}){return <>{children}</>;}
