"use client";

import { useEffect, useState } from "react";
import { Layers3, Check } from "lucide-react";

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

  const toggle = (next: boolean) => {
    try { window.localStorage.setItem(KEY, next ? "1" : "0"); }
    catch { /* UI preference only; never blocks health tasks. */ }
    setEssential(next);
    document.documentElement.dataset.vaultHomeEssentialP6 = next ? "1" : "0";
    window.dispatchEvent(new Event(EVENT));
  };

  return <div role="group" aria-label="Visualização da Home" data-vault-home-filter className="grid grid-cols-2 gap-1 rounded-full border border-surface-border bg-surface p-1">
    {([true,false] as const).map(mode=><button key={String(mode)} type="button" aria-pressed={essential===mode} onClick={()=>toggle(mode)} className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${essential===mode?"bg-surface-raised text-ink-primary":"text-ink-muted"}`}>{essential===mode?<Check size={15} aria-hidden="true"/>:mode?null:<Layers3 size={15} aria-hidden="true"/>}{mode?"Essencial":"Completo"}</button>)}
  </div>;
}
