"use client";

import { useEffect, useState } from "react";

const APP_VERSION = "1.4.0";

function isHmlRuntime(): boolean {
  if (process.env.NEXT_PUBLIC_VAULT_HML_BADGE === "1") return true;
  if ((process.env.NEXT_PUBLIC_SUPABASE_URL || "").includes("hnjcjleecmczclhfbccr")) return true;
  if (typeof window !== "undefined") {
    return window.location.hostname === "vault-hml.vercel.app" || window.location.hostname.startsWith("vault-hml-");
  }
  return false;
}

/**
 * VLT-G01: Subtle, non-intrusive environment badge rendered ONLY in HML.
 * Respects AGENTS.md 11px minimum typography floor and stays completely invisible in production.
 */
export function HmlEnvironmentBadge({ className = "" }: { className?: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(isHmlRuntime());
  }, []);

  if (!visible) return null;

  const sha = (process.env.NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT || "").trim();
  const shortSha = sha ? sha.slice(0, 8) : "local";

  return (
    <span
      data-testid="vault-hml-badge"
      aria-label={`Ambiente de homologação HML versão ${APP_VERSION} build ${shortSha}`}
      className={`inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium tracking-[0.04em] text-amber-200 ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" />
      <span>HML</span>
      <span className="text-amber-300/60" aria-hidden="true">·</span>
      <span>v{APP_VERSION}</span>
      <span className="text-amber-300/60" aria-hidden="true">·</span>
      <span className="font-mono">{shortSha}</span>
    </span>
  );
}
