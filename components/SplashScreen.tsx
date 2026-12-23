"use client";

import { Suspense,type ReactNode } from "react";
import { AlertCircle, Loader2, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/Button";

type StartupPhase = "session" | "local" | "cloud" | "offline" | "error" | "profile" | "entry";

/** Render real readiness, never a timed splash or fabricated progress bar.
 * This surface is only used by the existing session/profile gate. */
export function VaultStartupState({phase,slow=false,onRetry}:{phase:StartupPhase;slow?:boolean;onRetry?:()=>void}){
  const unavailable = phase === "offline" || phase === "error";
  const Icon = phase === "error" ? AlertCircle : phase === "offline" ? WifiOff : Loader2;
  const message = phase === "offline" ? "Conecte-se para abrir seu espaço"
    : phase === "error" ? "Não foi possível abrir seu espaço"
    : slow && phase === "cloud" ? "Ainda estamos conferindo seu acesso"
    : "Preparando seu espaço";
  return <main className="vault-auth-surface relative flex min-h-[100dvh] items-center justify-center bg-void px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-ink-primary">
    <section className="w-full max-w-[360px] text-center">
      <div className="relative mx-auto mb-7 grid size-36 place-items-center">
        <span className="absolute inset-0 rounded-full border border-ice/10" aria-hidden="true"/>
        <span className="absolute inset-3 rounded-full border border-ice/15" aria-hidden="true"/>
        <span className="absolute inset-6 rounded-full bg-ice/[.09]" aria-hidden="true"/>
        <img src="/icon-v2-192x192.png?v=r06" alt="" width={96} height={96} className="relative size-24 object-contain" aria-hidden="true"/>
      </div>
      <p className="font-display text-3xl font-medium tracking-[.22em] text-ink-primary">VAULT</p>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">Sua saúde. Sua história. Sua vida.</p>
      <div role={phase === "error" ? "alert" : "status"} className="mt-12 flex flex-col items-center gap-4">
        <Icon size={24} className={phase === "error" ? "text-coral" : unavailable ? "text-amber-300" : "text-ice motion-safe:animate-spin"} aria-hidden="true" />
        <h1 className="text-base font-medium text-ink-secondary">{message}</h1>
      </div>
      {onRetry && <Button variant="secondary" onClick={onRetry} className="mt-5">Tentar novamente</Button>}
      <p className="mt-9 text-xs leading-relaxed text-ink-muted">Tudo o que importa, protegido e conectado em um só lugar.</p>
    </section>
  </main>;
}

/** Entry and onboarding readiness share the same real suspense surface.
 * No fixed delay, second overlay, session bypass or artificial progress. */
export function VaultEntrySuspense({children,phase}:{children:ReactNode;phase:"entry"|"profile"}){
  return <Suspense fallback={<VaultStartupState phase={phase}/>}>{children}</Suspense>;
}

/** Legacy layout wrapper. The actual readiness gate above owns startup. */
export function SplashScreen({children}:{children:ReactNode}){return <>{children}</>;}
