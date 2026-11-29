"use client";

import { useEffect, useState } from "react";
import { Layers3, Check, SlidersHorizontal } from "lucide-react";

/** One control at the start of Home, same preference and same HomeCommandCenter. */
const KEY = "vault:home:essential:v1";
const EVENT = "vault:home:essential-changed";

export function HomeEssentialToggleM118() {
  const [essential, setEssential] = useState(false);
  useEffect(() => {
    const sync = () => {
      let active = false;
      try { active = window.localStorage.getItem(KEY) === "1"; }
      catch { /* preferencia visual opcional */ }
      setEssential(active);
      document.documentElement.dataset.vaultHomeEssentialP6 = active ? "1" : "0";
    };
    sync();
    const complete = () => {
      try { window.localStorage.setItem(KEY, "0"); } catch { /* UI preference */ }
      setEssential(false);
      document.documentElement.dataset.vaultHomeEssentialP6 = "0";
      window.dispatchEvent(new Event(EVENT));
    };
    window.addEventListener(EVENT, sync);
    window.addEventListener("vault:home:request-complete", complete);
    return () => {window.removeEventListener(EVENT, sync);window.removeEventListener("vault:home:request-complete", complete);};
  }, []);

  const toggle = () => {
    const next = !essential;
    try { window.localStorage.setItem(KEY, next ? "1" : "0"); }
    catch { /* UI preference only; never blocks health tasks. */ }
    setEssential(next);
    document.documentElement.dataset.vaultHomeEssentialP6 = next ? "1" : "0";
    window.dispatchEvent(new Event(EVENT));
  };

  return <button type="button" aria-pressed={essential} onClick={toggle}
    data-vault-home-filter className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-surface-border bg-surface-raised/50 px-3 py-2 text-left transition-colors active:scale-[.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">
    <span className="flex min-w-0 items-center gap-2.5">
      <SlidersHorizontal size={17} className="shrink-0 text-emerald-300" aria-hidden="true"/>
      <span className="min-w-0"><strong className="block text-xs text-ink-primary">Visualização da Home</strong><span className="block text-[11px] text-ink-secondary">{essential?"Modo Essencial · prioridades e acessos principais":"Prioridades + acompanhamento complementar"}</span></span>
    </span>
    <span className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${essential?"bg-emerald-300 text-void":"bg-surface-raised text-ink-muted"}`}>
      {essential?<Check size={12} aria-hidden="true"/>:<Layers3 size={12} aria-hidden="true"/>}{essential?"ESSENCIAL":"COMPLETA"}
    </span>
  </button>;
}
