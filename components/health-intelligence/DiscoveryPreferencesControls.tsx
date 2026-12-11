"use client";
import {useState} from "react";
import {BrainCircuit} from "lucide-react";
import {useVaultDiscoveryPreferences} from "@/hooks/useVaultDiscoveryPreferences";
import {useAuth} from "@/hooks/useAuth";
import {useActivePersonId} from "@/hooks/useActivePersonId";
import {useHapticFeedback} from "@/lib/haptics";
export function DiscoveryPreferencesControls(){
 const {user}=useAuth(),{activePersonId}=useActivePersonId();
 const uid=user?.id??"",pid=activePersonId??"";
 const scope=JSON.stringify([uid,pid]);
 return uid&&pid?<ScopedControls key={scope} uid={uid} pid={pid}/>:null;
}
function ScopedControls({uid,pid}:{uid:string;pid:string}){
 const prefs=useVaultDiscoveryPreferences(uid,pid),{trigger}=useHapticFeedback();
 const [error,setError]=useState(false);
 return <section aria-label="Preferências de descoberta" className="space-y-2 rounded-[18px] border border-surface-border bg-surface p-3">
 <h3 className="flex items-center gap-2 text-sm font-semibold"><BrainCircuit size={18} className="shrink-0 text-violet-300" aria-hidden="true"/> Descoberta do Brain</h3>
 {([{key:"brain",label:"Oportunidades na Central",description:"Mostra sugestões opcionais baseadas no contexto."},{key:"home",label:"Destaques na página inicial",description:"Mostra convites de descoberta e continuidade; não altera a rotina."}] as const).map(item=><button key={item.key} type="button" role="switch" aria-label={item.label} aria-checked={prefs.values[item.key]} disabled={!prefs.ready} onClick={()=>{const ok=prefs.change(item.key,!prefs.values[item.key]);setError(!ok);if(ok)trigger("light");}} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-surface-border px-3 py-2 text-left disabled:opacity-60 focus-visible:outline focus-visible:outline-ice"><span className="min-w-0 flex-1"><strong className="block text-xs">{item.label}</strong><span className="mt-1 block text-[11px] leading-relaxed text-ink-muted">{item.description}</span></span><span aria-hidden="true" className={"relative h-6 w-10 shrink-0 rounded-full border "+(prefs.values[item.key]?"border-violet-300/50 bg-violet-400/30":"border-surface-border bg-void")}><span className={"absolute top-0.5 size-4 rounded-full bg-ink-primary "+(prefs.values[item.key]?"right-0.5":"left-0.5")}/></span></button>)}
 {error&&<p role="alert" className="text-xs text-coral">Não foi possível salvar a escolha neste dispositivo.</p>}
 <p className="text-[11px] leading-relaxed text-ink-muted">Escolhas desta pessoa, salvas neste aparelho. Não afetam alertas importantes, lembretes ou tratamentos. A exploração voluntária permanece disponível.</p>
 </section>;
}
