"use client";

import type { ReactNode } from "react";
import { CloudDownload, Database, Loader2, ShieldCheck, WifiOff, AlertCircle, RefreshCw, CheckCircle2, Sparkles } from "lucide-react";

type StartupPhase = "session" | "local" | "cloud" | "offline" | "error" | "profile" | "entry";
const phaseCopy: Record<StartupPhase,{title:string;detail:string;icon:typeof ShieldCheck;working:boolean}> = {
  session:{title:"Abrindo seu VAULT",detail:"Preparando o acesso aos seus registros.",icon:ShieldCheck,working:true},
  local:{title:"Seus dados neste aparelho",detail:"Carregando os registros disponíveis localmente.",icon:Database,working:true},
  cloud:{title:"Organizando sua história",detail:"Estamos conferindo suas informações na nuvem antes de abrir seu perfil.",icon:CloudDownload,working:true},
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
      <div className="relative mx-auto mb-7 grid size-36 place-items-center">
        <span className="absolute inset-0 rounded-full border border-ice/10" aria-hidden="true"/>
        <span className="absolute inset-3 rounded-full border border-ice/15" aria-hidden="true"/>
        <span className="absolute inset-6 rounded-full bg-ice/[.09]" aria-hidden="true"/>
        <img src="/icon-v2-192x192.png" alt="" width={96} height={96} className="relative size-24 object-contain" aria-hidden="true"/>
      </div>
      <p className="font-display text-3xl font-medium tracking-wide text-ink-primary">VAULT</p>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">Sua saúde. Sua história. Sua vida.</p>
      <div role={phase==="error"?"alert":"status"} aria-live="polite" aria-busy={copy.working} className="mt-10 text-center">
        <h1 className="font-display text-xl font-semibold leading-snug">{copy.title}</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">{slow&&phase==="cloud"?"A conferência está demorando mais que o habitual. Nenhum registro será alterado enquanto o perfil não for identificado.":copy.detail}</p>
        <div className="mt-7 space-y-4 text-left text-sm leading-snug">
          <div className="flex items-start gap-3 text-ink-secondary">{phase==="cloud"||phase==="offline"||phase==="error"||phase==="local"||phase==="profile"?<CheckCircle2 size={18} className="shrink-0 text-ice" aria-hidden="true"/>:<ShieldCheck size={18} className="shrink-0 text-ink-muted" aria-hidden="true"/>}<span>Preparar seu acesso</span></div>
          <div className="flex items-start gap-3 text-ink-secondary"><Icon size={18} className={`shrink-0 ${phase==="cloud"?"motion-safe:animate-pulse text-ice":phase==="offline"||phase==="error"?"text-amber-300":"text-ink-muted"}`} aria-hidden="true"/><span>{phase==="cloud"?"Conferir informações na nuvem":phase==="offline"?"Aguardando conexão":phase==="error"?"Conferência pendente":phase==="local"?"Carregar informações locais":"Informações do seu espaço"}</span></div>
          <div className="flex items-start gap-3 text-ink-muted"><Sparkles size={18} className="shrink-0" aria-hidden="true"/><span>Organizar sua rotina</span></div>
        </div>
        {copy.working&&<span className="mt-5 inline-flex items-center gap-2 text-xs text-ink-secondary"><Loader2 size={15} className="motion-safe:animate-spin text-ice" aria-hidden="true"/>Em andamento</span>}
      </div>
      {onRetry&&<button type="button" onClick={onRetry} className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-ice px-4 text-sm font-semibold text-void"><RefreshCw size={17}/>Tentar novamente</button>}
      <p className="mt-9 text-xs leading-relaxed text-ink-muted">Tudo o que importa, protegido e conectado em um só lugar.</p>
    </section>
  </main>;
}

/** Legacy layout wrapper. The actual readiness gate above owns startup. */
export function SplashScreen({children}:{children:ReactNode}){return <>{children}</>;}
