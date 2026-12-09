"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Browser } from "@capacitor/browser";
import { ChevronDown, Clock3, ExternalLink, Loader2 } from "lucide-react";
import { VAULT_REPO } from "@/lib/updates/release-registry";
import { getVaultReleaseHistoryXIX,getVaultReleaseHistoryServerXIX,subscribeVaultReleaseHistoryXIX,loadVaultReleaseHistoryXIX } from "@/lib/updates/release-history-xix";
/** Public GitHub releases only; no authentication, no clinical data, no background polling. */
export function VaultUpdateHistory({installedBuild = null}: {installedBuild?: number | null} = {}) {
  const [opened, setOpened] = useState(false);
  const {phase,rows,nextPage}=useSyncExternalStore(subscribeVaultReleaseHistoryXIX,getVaultReleaseHistoryXIX,getVaultReleaseHistoryServerXIX);
  useEffect(() => {if(opened)void loadVaultReleaseHistoryXIX();},[opened]);
  const versionsSinceInstalled = installedBuild === null ? rows : rows.filter(item => item.build > installedBuild);
  const historicalRows=rows.filter(item=>installedBuild!==null&&item.build<=installedBuild).sort((a,b)=>b.build-a.build);
  return <details className="mt-3 rounded-xl border border-surface-border/50 bg-surface-raised/30" onToggle={event => setOpened(event.currentTarget.open)}>
    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-xs font-semibold text-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"><span className="flex items-center gap-2"><Clock3 size={15}/> Histórico de versões e changelog</span><ChevronDown size={15} className="text-ink-muted"/></summary>
    <div className="space-y-2 border-t border-surface-border/40 p-3">
      {phase === "loading" && <p role="status" className="flex items-center gap-2 text-xs text-ink-muted"><Loader2 size={14} className="animate-spin motion-reduce:animate-none"/>Consultando versões certificadas…</p>}
      {phase === "error" && <button type="button" className="min-h-11 text-xs text-amber-200" onClick={() => void loadVaultReleaseHistoryXIX("retry")}>Não foi possível consultar. Tentar novamente.</button>}
      {phase === "ready" && rows.length === 0 && <p className="text-xs text-ink-muted">Nenhuma versão certificada identificada.</p>}
      {phase === "ready" && installedBuild !== null && versionsSinceInstalled.length === 0 && <p className="text-xs text-ink-muted">Nenhuma release posterior ao Build {installedBuild} foi identificada neste histórico recente.</p>}
      {phase === "ready" && installedBuild !== null && versionsSinceInstalled.length > 0 && <p className="text-xs font-semibold text-ink-primary">Releases certificadas posteriores ao Build {installedBuild}</p>}
      <p className="text-[10px] text-ink-muted">Histórico de releases públicas verificadas nesta consulta, sem Actions não distribuídas.</p>
      <button type="button" className="min-h-11 text-[11px] font-semibold text-ice" onClick={() => void Browser.open({url:`https://github.com/${VAULT_REPO}/releases`})}>Ver histórico integral no GitHub</button>
      {[...versionsSinceInstalled,...historicalRows].map(release => <div key={release.tag} className="rounded-xl border border-surface-border/40 bg-surface p-2.5">
        <div className="flex items-center justify-between gap-2"><strong className="text-xs text-ink-primary">v{release.version} · Build {release.build}{installedBuild===release.build?" · Mesmo número de build":""}</strong><button type="button" onClick={() => void Browser.open({url:release.releaseUrl})} className="flex min-h-10 items-center gap-1 text-[11px] font-semibold text-ice"><ExternalLink size={13}/> Release</button></div>
        <p className="text-[10px] text-ink-muted">{new Date(release.publishedAt).toLocaleDateString("pt-BR")}</p>
        {release.highlights.map((note,index) => <p key={index} className="mt-1 text-[11px] leading-snug text-ink-secondary">• {note}</p>)}
      </div>)}
      {phase==="ready"&&nextPage!==null&&<button type="button" className="min-h-11 w-full rounded-xl border border-surface-border px-3 text-xs font-semibold text-ink-primary" onClick={()=>void loadVaultReleaseHistoryXIX("more")}>Carregar versões anteriores</button>}
    </div>
  </details>;
}
