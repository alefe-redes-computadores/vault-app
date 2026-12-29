"use client";
import {useEffect,useLayoutEffect} from "react";
import {Layers3,Check} from "lucide-react";
import {useExperiencePreferences} from "@/components/ExperiencePreferencesProvider";

/** Home and Mais use the same account preference. A section jump is temporary. */
export function HomeEssentialToggleM118(){
  const {values,ready,busy,change,temporaryHomeComplete,revealHome,clearHomeReveal}=useExperiencePreferences();
  const essential=values.home_mode==="essential";
  const effective=essential&&!temporaryHomeComplete;
  useLayoutEffect(()=>{
    document.documentElement.dataset.vaultHomeEssentialP6=effective?"1":"0";
    return()=>{delete document.documentElement.dataset.vaultHomeEssentialP6;};
  },[effective]);
  useEffect(()=>{
    window.addEventListener("vault:home:request-complete",revealHome);
    return()=>{window.removeEventListener("vault:home:request-complete",revealHome);clearHomeReveal();};
  },[revealHome,clearHomeReveal]);
  const toggle=(next:boolean)=>void change("home_mode",next?"essential":"complete");
  return <div className="space-y-1">
    <div role="group" aria-label="Visualização da Home" data-vault-home-filter className="grid grid-cols-2 gap-1 rounded-full border border-surface-border bg-surface p-1">
      {([true,false] as const).map(mode=><button key={String(mode)} type="button" disabled={!ready||busy.includes("home_mode")} aria-pressed={essential===mode} onClick={()=>toggle(mode)} className={`flex min-h-11 items-center justify-center gap-1.5 rounded-full px-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice disabled:opacity-60 ${essential===mode?"bg-surface-raised text-ink-primary":"text-ink-muted"}`}>{essential===mode?<Check size={15} aria-hidden="true"/>:mode?null:<Layers3 size={15} aria-hidden="true"/>}{mode?"Essencial":"Completo"}</button>)}
    </div>
    {temporaryHomeComplete&&essential&&<p className="px-2 text-xs text-ink-muted">Organização aberta temporariamente.</p>}
  </div>;
}
