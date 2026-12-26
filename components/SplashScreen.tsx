"use client";

import { Suspense,type ReactNode } from "react";
import { AlertCircle, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { BrandOpening } from "@/components/brand/BrandOpening";
import { HmlEnvironmentBadge } from "@/components/brand/HmlEnvironmentBadge";
import { classifyStartupError } from "@/lib/sync/startup-diagnostics";

type StartupPhase = "session" | "local" | "cloud" | "offline" | "error" | "profile" | "entry";

/** Render real readiness, never a timed splash or fabricated progress bar.
 * This surface is only used by the existing session/profile gate. */
export function VaultStartupState({
  phase,
  slow = false,
  errorMessage,
  onRetry,
}: {
  phase: StartupPhase;
  slow?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
}) {
  const unavailable = phase === "offline" || phase === "error";
  const Icon = phase === "error" ? AlertCircle : WifiOff;
  const diagnosis = phase === "error" ? classifyStartupError(errorMessage) : null;
  const message = phase === "offline" ? "Conecte-se para abrir seu espaço"
    : phase === "error" ? (diagnosis?.title ?? "Não foi possível abrir seu espaço")
    : slow && phase === "cloud" ? "Ainda estamos conferindo seu acesso"
    : "Preparando seu espaço";
  return <main className="vault-auth-surface relative flex min-h-[100dvh] items-center justify-center bg-void px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-ink-primary">
    <section className="w-full max-w-[360px] text-center">
      <BrandOpening size={144} loading={!unavailable} className="mx-auto mb-5 text-[#9180FF]" />
      <p className="font-display text-3xl font-medium tracking-[.22em] text-ink-primary">ONE VAULT</p>
      <div className="mt-2 flex justify-center"><HmlEnvironmentBadge /></div>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">Sua saúde. Sua história. Sua vida.</p>
      <div role={phase === "error" ? "alert" : "status"} className="mt-10 flex flex-col items-center gap-3">
        {unavailable && <Icon size={24} className={phase === "error" ? "text-coral" : "text-amber-300"} aria-hidden="true" />}
        <h1 className="text-base font-medium text-ink-secondary">{message}</h1>
        {diagnosis && (
          <>
            <p className="text-xs leading-relaxed text-ink-muted">{diagnosis.guidance}</p>
            <span
              data-testid="vault-startup-error-code"
              className="rounded-full border border-surface-border/70 bg-surface/60 px-2.5 py-0.5 font-mono text-[11px] text-ink-muted"
            >
              {diagnosis.code}
            </span>
          </>
        )}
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
