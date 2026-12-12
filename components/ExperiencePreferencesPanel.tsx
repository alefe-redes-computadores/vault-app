"use client";
import {House,Pill} from "lucide-react";
import {DiscoveryPreferencesControls} from "@/components/health-intelligence/DiscoveryPreferencesControls";
import {useExperiencePreferences} from "@/components/ExperiencePreferencesProvider";
import type {ExperienceKey,ExperienceValue} from "@/lib/preferences/experience";
export function ExperiencePreferencesPanel(){
  const {values,ready,busy,change}=useExperiencePreferences();
  function choices<K extends ExperienceKey>(key:K,label:string,options:readonly {value:ExperienceValue<K>;label:string}[]){
    return <div role="group" aria-label={label} className="grid grid-cols-2 gap-1 rounded-xl border border-surface-border/60 bg-void/40 p-1">
      {options.map(option=><button key={option.value} type="button" disabled={!ready||busy.includes(key)} aria-pressed={values[key]===option.value} onClick={()=>void change(key,option.value)} className={`min-h-11 rounded-lg px-2 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice disabled:opacity-60 ${values[key]===option.value?"bg-emerald-300/10 text-emerald-200":"text-ink-secondary"}`}>{option.label}</button>)}
    </div>;
  }
  return <section aria-label="Aparência e experiência" className="space-y-3">
    <div id="mais-recurso-visual-home" data-more-search="Visualização da Home" data-more-terms="essencial completo página inicial aparência" className="space-y-2 rounded-[18px] border border-surface-border/60 bg-surface p-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-primary"><House size={18} className="text-ice" aria-hidden="true"/>Página inicial</h3>
      {choices("home_mode","Visualização da Home",[{value:"essential",label:"Essencial"},{value:"complete",label:"Completo"}])}
    </div>
    <div id="mais-recurso-visual-medicamentos" data-more-search="Visualização de medicamentos" data-more-terms="compacto conforto densidade lista grupos aparência" className="space-y-2 rounded-[18px] border border-surface-border/60 bg-surface p-3">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink-primary"><Pill size={18} className="text-emerald-300" aria-hidden="true"/>Medicamentos</h3>
      <p className="text-xs text-ink-muted">Densidade dos cartões</p>
      {choices("medication_density","Escolher densidade dos cartões",[{value:"compact",label:"Compactos"},{value:"comfortable",label:"Conforto"}])}
      <p className="text-xs text-ink-muted">Organização padrão</p>
      {choices("medication_layout","Exibição dos medicamentos",[{value:"list",label:"Lista"},{value:"groups",label:"Grupos"}])}
    </div>
    <DiscoveryPreferencesControls/>
    <p className="text-xs leading-relaxed text-ink-muted">As escolhas de aparência são compartilhadas com os controles das páginas. As alterações são salvas neste dispositivo e seguem a sincronização do Vault.</p>
  </section>;
}
