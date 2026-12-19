"use client";
import {useMemo,useState} from "react";
import {BrainCircuit,ChevronRight,Compass,FileText,HeartPulse,Package,Pill} from "lucide-react";
import {ClinicalDisclosure} from "@/components/saude/ClinicalDisclosure";
import {useCareOpportunityDismissal,useCareOpportunityDismissals} from "@/lib/care-continuity/discovery";
import {FEATURE_GROUPS,sharedFeatureOpportunities,visibleFeatureOpportunities,type DiscoveryTone,type FeatureOpportunity} from "@/lib/health-intelligence/feature-discovery";
import type {HealthInsightContext} from "@/lib/health-insights";
import {useAuth} from "@/hooks/useAuth";
import {useActivePersonId} from "@/hooks/useActivePersonId";
import {useHapticFeedback} from "@/lib/haptics";
import {useExperiencePreferences} from "@/components/ExperiencePreferencesProvider";
import {useVaultDiscoveryPreferences} from "@/hooks/useVaultDiscoveryPreferences";
import {DiscoveryPreferencesControls} from "./DiscoveryPreferencesControls";
type Scope={user_id:string;person_id:string};
const visuals={routine:{Icon:Pill,color:"text-emerald-300"},supply:{Icon:Package,color:"text-emerald-300"},document:{Icon:FileText,color:"text-sky-300"},record:{Icon:HeartPulse,color:"text-emerald-300"},brain:{Icon:BrainCircuit,color:"text-violet-300"}} as const;
function FeatureIcon({tone}:{tone:DiscoveryTone}){const {Icon,color}=visuals[tone];return <span className={"grid size-9 shrink-0 place-items-center rounded-xl border border-surface-border bg-surface-raised "+color}><Icon size={17} aria-hidden="true"/></span>}
function Opportunity({item,scope,onNavigate,compact=false}:{item:FeatureOpportunity;scope:Scope;onNavigate:(href:string)=>void;compact?:boolean}){
 const state=useCareOpportunityDismissal(scope,item.signature,item.id);
 return state.ready&&!state.dismissed?<OpportunityCard item={item} onNavigate={onNavigate} onDismiss={state.dismiss} compact={compact}/>:null;
}
function OpportunityCard({item,onNavigate,onDismiss,compact=false}:{item:FeatureOpportunity;onNavigate:(href:string)=>void;onDismiss:()=>void;compact?:boolean}){
 const {trigger}=useHapticFeedback();
 return <article className="rounded-xl border border-surface-border bg-surface px-3 py-2" data-feature-opportunity={item.id}>
  <div className="flex items-center gap-2.5"><FeatureIcon tone={item.tone}/><button type="button" onClick={()=>{trigger("light");onNavigate(item.href)}} className="min-w-0 flex-1 text-left"><span className="flex items-center gap-1.5 text-[10px] font-semibold text-violet-300"><BrainCircuit size={11} aria-hidden="true"/>Oportunidade{item.entityName?<span className="truncate font-normal text-ink-secondary">· {item.entityName}</span>:null}</span><h3 className="mt-0.5 truncate text-xs font-semibold text-ink-primary">{item.label}</h3></button><ChevronRight size={15} className="shrink-0 text-ink-muted" aria-hidden="true"/></div>
  {compact?<p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{item.reason}</p>:<details className="mt-1 text-[11px] text-ink-muted"><summary className="cursor-pointer py-1">Por que estou vendo isso?</summary><p className="pb-1 leading-relaxed">{item.reason}</p></details>}
  <div className="mt-1 flex items-center gap-2 border-t border-surface-border/50 pt-1"><button type="button" onClick={()=>{trigger("light");onNavigate(item.href)}} className="flex min-h-9 flex-1 items-center justify-between gap-2 rounded-lg bg-surface-raised px-2.5 text-left text-[11px] font-semibold text-ink-primary">Consultar<ChevronRight size={14}/></button><button type="button" onClick={()=>{trigger("light");onDismiss()}} className="min-h-9 rounded-lg px-2.5 text-[11px] text-ink-muted">Agora não</button></div>
 </article>;
}
export function BrainFeatureDiscovery({context,ready,onNavigate}:{context:HealthInsightContext|null;ready:boolean;onNavigate:(href:string)=>void}){
 const {user}=useAuth(),{activePersonId}=useActivePersonId(),{values}=useExperiencePreferences();
 const uid=user?.id??"",pid=activePersonId??"";
 const scope=useMemo(()=>({user_id:uid,person_id:pid}),[uid,pid]);
 const prefs=useVaultDiscoveryPreferences(uid,pid);
 const opportunities=useMemo(()=>ready&&prefs.ready&&prefs.values.brain?sharedFeatureOpportunities(context,scope):[],[context,scope,ready,prefs.ready,prefs.values.brain]);
 const scopeKey=JSON.stringify([uid,pid]),[expandedScope,setExpandedScope]=useState<string|null>(null);
 const expanded=expandedScope===scopeKey;
 const dismissals=useCareOpportunityDismissals(scope,opportunities);
 const eligible=useMemo(()=>dismissals.ready?visibleFeatureOpportunities(opportunities,dismissals.dismissed,true):[],[opportunities,dismissals.ready,dismissals.dismissed]);
 const visible=expanded?eligible:eligible.slice(0,3);
 if(!uid||!pid||!ready||context?.userId!==uid||context.personId!==pid)return null;
 return <div className="mx-auto mt-3 max-w-2xl space-y-3" key={JSON.stringify([uid,pid])}>
 {prefs.ready&&prefs.values.brain&&eligible.length>0&&<ClinicalDisclosure id="insight-opportunities" defaultOpen title="Oportunidades" description="Recursos relacionados aos seus registros, sem prioridade clínica." icon={<BrainCircuit size={19}/>} iconClassName="text-violet-300">{()=> <div className="space-y-2"><p className="text-xs text-ink-muted">Sugestões opcionais. Dispensar não altera os registros.</p>{visible.map(item=><OpportunityCard key={item.signature} item={item} onNavigate={onNavigate} onDismiss={()=>dismissals.dismiss(item.id)}/>)}{eligible.length>3&&<button type="button" aria-expanded={expanded} onClick={()=>setExpandedScope(expanded?null:scopeKey)} className="min-h-11 w-full rounded-xl border border-surface-border text-xs font-semibold text-violet-300">{expanded?"Mostrar menos":"Ver outras oportunidades"}</button>}</div>}</ClinicalDisclosure>}
 <ClinicalDisclosure id="insight-explore" title="Explore seu VAULT" description="Descubra recursos por finalidade, no seu ritmo." icon={<Compass size={19}/>} iconClassName="text-violet-300">
 {()=> <><p className="text-xs leading-relaxed text-ink-muted">Escolha o que deseja fazer. Estes recursos não são tarefas obrigatórias nem alertas clínicos.</p>
 <div className="space-y-2">{FEATURE_GROUPS.map(group=><details key={group.id} className="group rounded-[15px] border border-surface-border bg-surface"><summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-semibold"><span>{group.title}</span><ChevronRight size={16} className="shrink-0 text-ink-muted group-open:rotate-90"/></summary><div className="divide-y divide-surface-border border-t border-surface-border px-3">{group.items.map(item=><button key={item.id} type="button" onClick={()=>onNavigate(item.href)} className={"flex w-full items-center gap-3 text-left focus-visible:outline focus-visible:outline-ice "+(values.medication_density==="comfortable"?"min-h-20 py-3":"min-h-14 py-2")}><FeatureIcon tone={item.tone}/><span className="min-w-0 flex-1"><strong className="block break-words text-xs">{item.label}</strong><span className="mt-1 block text-[11px] leading-relaxed text-ink-muted">{item.purpose}</span></span><ChevronRight size={15} className="shrink-0 text-ink-muted"/></button>)}</div></details>)}</div>
 <ClinicalDisclosure id="insight-discovery-preferences" title="Preferências de descoberta" description="Escolha onde receber sugestões opcionais." icon={<BrainCircuit size={17}/>} iconClassName="text-violet-300">{()=> <DiscoveryPreferencesControls/>}</ClinicalDisclosure></>}
 </ClinicalDisclosure></div>;
}

/** One optional Home card, after existing priority attention. Same projection,
 * scope and material dismissal as the Central; no notification receipt. */
export function HomeFeatureOpportunity({context,ready,onNavigate,excludedHref}:{context:HealthInsightContext|null;ready:boolean;onNavigate:(href:string)=>void;excludedHref?:string}){
 const {user}=useAuth(),{activePersonId}=useActivePersonId(),{values}=useExperiencePreferences();
 const uid=user?.id??"",pid=activePersonId??"",scope=useMemo(()=>({user_id:uid,person_id:pid}),[uid,pid]);
 const prefs=useVaultDiscoveryPreferences(uid,pid);
 const item=useMemo(()=>ready&&prefs.ready&&prefs.values.home&&values.home_mode!=="essential"?sharedFeatureOpportunities(context,scope).find(x=>x.id==="visit-document"&&x.href!==excludedHref):undefined,[ready,prefs.ready,prefs.values.home,values.home_mode,context,scope,excludedHref]);
 // Home intentionally limits its new highlight to a documented consultation
 // resource; routine, stock, recipes, treatment and measurement have own rails.
 return item?<Opportunity key={JSON.stringify([uid,pid,item.id])} item={item} scope={scope} onNavigate={onNavigate} compact/>:null;
}
