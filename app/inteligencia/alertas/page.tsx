"use client";
import {VaultSearchField} from "@/components/ui/VaultSearchField";
import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";
import { useEffect,useMemo,useRef,useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight,ScanEye,Package,Boxes,FileClock,GitCompareArrows,AlertTriangle,BrainCircuit,CalendarClock,ChevronLeft,ChevronRight,CircleCheck,Database,Filter,Gauge,Pill,Search,ShieldAlert,Sparkles,TrendingUp,X } from "lucide-react";
import { PageTransition } from "@/components/PageTransition";
import {brainPrioritySurface} from "@/lib/ui/brain-priority-surface";
import { BrainV5DetailSheet } from "@/components/vault-intelligence/BrainV5DetailSheet";
import { BrainChangeSummary } from "@/components/vault-intelligence/BrainChangeSummary";
import { CareEpisodesPreview } from "@/components/vault-intelligence/CareEpisodesPreview";
import { CareCrossCorrelationPreview } from "@/components/vault-intelligence/CareCrossCorrelationPreview";
import { PatternAndSafetyM113 } from "@/components/vault-intelligence/PatternAndSafetyM113";
import { withReturnTarget } from "@/lib/navigation/return-context";
import { useReturnContext } from "@/hooks/useReturnContext";
import { registerOverlayCloseHandler, useRouteContinuityState } from "@/hooks/useVaultContinuity";
import { useBrainV5Alerts } from "@/hooks/useBrainV5Alerts";
import { brainV5IsSnoozed, brainV5JourneyKey, brainV5Lane, brainV5Presentation, brainV5PriorityReason, brainV5RequiresAttention, brainV5ProtectsCondition, brainExactAnalysisHref } from "@/lib/health-intelligence/brain-v5";
import type { BrainV5Alert,BrainV5Family,BrainV5State } from "@/lib/health-intelligence/brain-v5";
import type { BrainDecisionLane } from "@/lib/health-intelligence/brain-next";
import { createLocalSearchIndex, filterLocalSearchIndex } from "@/lib/local-search";
import { brainAnalysisAgeDays } from "@/lib/health-intelligence/brain-evidence-context";
import { MedicationSafetyCoverage } from "@/components/saude/MedicationSafetyCoverage";
const meta:Record<BrainV5Family,{label:string;icon:typeof BrainCircuit}>={now:{label:"Agora",icon:AlertTriangle},medication:{label:"Medicamentos",icon:Pill},interaction:{label:"Interações e segurança",icon:ShieldAlert},pattern:{label:"Padrões",icon:TrendingUp},data_quality:{label:"Qualidade dos dados",icon:Database},other:{label:"Outros",icon:Sparkles}};
function observationSection(alert: BrainV5Alert) {
  if (alert.state === "resolved") return "Histórico de observações";
  if (brainV5RequiresAttention(alert) || alert.family === "interaction" || alert.snapshot.gravidade_seguranca === "atencao") return "Segurança e acompanhamento";
  if (alert.domain === "care" || ["estoque", "renovacao", "agenda"].includes(alert.snapshot.categoria)) return "Continuidade do cuidado";
  return "Observações complementares";
}

const stateLabel:Record<BrainV5State,string>={active:"Ativo",acknowledged:"Revisado",monitoring:"Acompanhando",resolved:"Histórico"};
const laneMeta:Record<BrainDecisionLane,{label:string;description:string;icon:typeof BrainCircuit;tone:string}>={
 now:{label:"Agora",description:"Revisão humana prioritária",icon:AlertTriangle,tone:"text-rose-300"},
 next:{label:"Próximos dias",description:"Prazos e ações organizáveis",icon:CalendarClock,tone:"text-amber-300"},
 follow_up:{label:"Acompanhar",description:"Padrões e mudanças",icon:TrendingUp,tone:"text-emerald-300"},
 review_data:{label:"Revisar dados",description:"Lacunas e baixa cobertura",icon:Database,tone:"text-cyan-300"},
};


let brainReturnSearch:{scope:string;key:string;at:number;q:string}|null=null;
export default function BrainV5Central(){
 const router=useRouter(),brain=useBrainV5Alerts();
 const {backTarget,goBack,preserveReturn}=useReturnContext("/inteligencia");
 useRouteContinuityState("/inteligencia/alertas");
 const [q,setQ]=useState(""),[lane,setLane]=useState<BrainDecisionLane|"all">("all"),[family,setFamily]=useState<BrainV5Family|"all">("all"),[state,setState]=useState<BrainV5State|"open"|"snoozed"|"all">("open"),[severity,setSeverity]=useState<"all"|"attention">("all"),[period,setPeriod]=useState<"all"|"7"|"30">("all"),[selectedKey,setSelectedKey]=useState<string|null>(null),[filtersOpen,setFiltersOpen]=useState(false);
 useEffect(()=>{if(!filtersOpen)return;return registerOverlayCloseHandler(()=>setFiltersOpen(false));},[filtersOpen]);
 const openedInsight=useRef<string|null>(null);
 const [selectedScope,setSelectedScope]=useState<string|null>(null);
 const deepLinkScope=useRef<string|null>(null);
 const pendingScroll=useRef<{scope:string;insight:string;y:number}|null>(null);
 const restoredScroll=useRef<string|null>(null);
 const restoredShown=useRef<number|null>(null);
 useEffect(()=>{setSelectedKey(null);setSelectedScope(null);},[brain.scopeKey]);
 const [shown,setShown]=useState(8);
 // One-time, scoped return receipt. Search text stays in memory only; no clinical text in URLs or persistent storage.
 const returnStorageKey="vault:brain-central-return:v1";
 useEffect(()=>{
  if(!brain.scopeKey||brain.isLoading||typeof window==="undefined")return;
  const insight=new URLSearchParams(window.location.search).get("insight");
  const restorationKey=JSON.stringify([brain.scopeKey,insight]);
  if(restoredScroll.current===restorationKey)return;
  restoredScroll.current=restorationKey;
  try{const raw=sessionStorage.getItem(returnStorageKey);if(!raw)return;sessionStorage.removeItem(returnStorageKey);const saved=JSON.parse(raw);
   if(saved.scope!==brain.scopeKey||(insight&&saved.insight!==insight)||!Number.isFinite(saved.at)||Date.now()-saved.at>30*60*1000||saved.at>Date.now()||!Number.isFinite(saved.y)||saved.y<0||saved.y>1000000)return;
   const alert=brain.records.find(a=>a.key===saved.key&&a.insight_id===saved.insight&&(a.episode??1)===saved.episode);
   if(!alert)return;
   const f=saved.filters;
   if(f){
    if(f.lane==="all"||Object.hasOwn(laneMeta,f.lane))setLane(f.lane);
    if(f.family==="all"||Object.hasOwn(meta,f.family))setFamily(f.family);
    if(["open","snoozed","all","monitoring","resolved"].includes(f.state))setState(f.state);
    if(["all","attention"].includes(f.severity))setSeverity(f.severity);
    if(["all","7","30"].includes(f.period))setPeriod(f.period);
   }
   const transient=brainReturnSearch;brainReturnSearch=null;
   if(transient!==null&&transient.scope===brain.scopeKey&&transient.scope===saved.scope&&transient.key===alert.key&&transient.key===saved.key&&transient.at===saved.at)setQ(transient.q);
   if(Number.isInteger(saved.shown)&&saved.shown>=8&&saved.shown<=1200){restoredShown.current=saved.shown;setShown(saved.shown);}
   pendingScroll.current={scope:saved.scope,insight:alert.insight_id,y:saved.y};
   openedInsight.current=JSON.stringify([saved.scope,alert.key]);setSelectedScope(saved.scope);setSelectedKey(alert.key);
  }catch{/* unavailable session storage is not a clinical failure */}
 },[brain.scopeKey,brain.isLoading]);
 useEffect(()=>{if(restoredShown.current!==null){setShown(restoredShown.current);restoredShown.current=null;}else setShown(8);},[q,lane,family,state,severity,period]);
 const selected=useMemo(()=>brain.scopeKey && selectedScope===brain.scopeKey ? brain.records.find(x=>x.key===selectedKey)??null : null,[brain.records,brain.scopeKey,selectedKey,selectedScope]);
 const selectedJourney=useMemo(()=>selected?brain.journeys.find(item=>item.key===brainV5JourneyKey(selected))??null:null,[brain.journeys,selected]);

 const selectedRelated=useMemo(()=>selectedJourney?[selectedJourney.primary,...selectedJourney.supporting].filter(item=>item.key!==selected?.key):[],[selectedJourney,selected]);
 useEffect(()=>{if(typeof window==="undefined"||brain.isLoading)return;const id=new URLSearchParams(window.location.search).get("insight");if(!id||!brain.scopeKey)return;if(!deepLinkScope.current)deepLinkScope.current=brain.scopeKey;if(deepLinkScope.current!==brain.scopeKey)return;const search=new URLSearchParams(window.location.search);const alertKey=search.get("alert_key"),episode=search.get("episode");const hit=brain.records.find(x=>x.insight_id===id&&(!alertKey||x.key===alertKey)&&(!episode||String(x.episode??1)===episode));if(hit&&brain.scopeKey&&openedInsight.current!==JSON.stringify([brain.scopeKey,hit.key])){openedInsight.current=JSON.stringify([brain.scopeKey,hit.key]);setSelectedScope(brain.scopeKey);setSelectedKey(hit.key);void brain.seen(hit.key);}},[brain.isLoading,brain.records,brain.seen,brain.scopeKey]);
 const exactLinkUnavailable=useMemo(()=>{if(brain.isLoading||!brain.scopeKey||typeof window==="undefined")return false;const params=new URLSearchParams(window.location.search),id=params.get("insight"),key=params.get("alert_key"),episode=params.get("episode");if(!id||!key||!episode)return false;return !brain.records.some(row=>row.insight_id===id&&row.key===key&&String(row.episode||1)===episode);},[brain.isLoading,brain.scopeKey,brain.records]);
 const searchIndex=useMemo(()=>createLocalSearchIndex(brain.ranked,x=>[x.snapshot.titulo,x.snapshot.mensagem,x.snapshot.categoria,...x.snapshot.evidencias,...x.snapshot.fontes_internas]),[brain.ranked]);
 const list=useMemo(()=>{const asOf=new Date().toISOString();const filtered=filterLocalSearchIndex(searchIndex,q).filter(x=>{if(state==="open"&&(x.state==="resolved"||brainV5IsSnoozed(x)))return false;if(state==="snoozed"&&!brainV5IsSnoozed(x))return false;if(state!=="all"&&state!=="open"&&state!=="snoozed"&&x.state!==state)return false;if(lane!=="all"&&brainV5Lane(x)!==lane)return false;if(family!=="all"&&x.family!==family)return false;if(severity==="attention"&&!brainV5ProtectsCondition(x))return false;if(period!=="all"){const age=brainAnalysisAgeDays(x.last_detected_at,asOf);if(age===null||age>Number(period))return false;}return true;});const seen=new Set<string>();return filtered.filter(item=>{if(item.state==="resolved")return true;const key=brainV5JourneyKey(item);if(seen.has(key))return false;seen.add(key);return true;});},[searchIndex,q,lane,family,state,severity,period]);
 const journeySize=useMemo(()=>new Map(brain.journeys.map(item=>[item.key,item.total])),[brain.journeys]);
 const laneCounts=brain.portfolio.lanes;
 const closeDetail=()=>{const saved=pendingScroll.current;pendingScroll.current=null;const currentScope=brain.scopeKey;const fromScopedDeepLink=Boolean(currentScope&&selectedScope===currentScope&&selectedKey&&openedInsight.current===JSON.stringify([currentScope,selectedKey]));setSelectedKey(null);if(fromScopedDeepLink&&backTarget!=="/inteligencia"&&saved?.scope!==currentScope){router.replace(backTarget);return;}if(saved&&saved.scope===currentScope)requestAnimationFrame(()=>requestAnimationFrame(()=>window.scrollTo({top:saved.y,behavior:"instant"})));};
 const navigateContext=(href:string,alert:BrainV5Alert)=>{if(brain.scopeKey){try{const at=Date.now();brainReturnSearch={scope:brain.scopeKey,key:alert.key,at,q};sessionStorage.setItem(returnStorageKey,JSON.stringify({scope:brain.scopeKey,key:alert.key,episode:alert.episode??1,insight:alert.insight_id,at,y:pendingScroll.current?.scope===brain.scopeKey?pendingScroll.current.y:window.scrollY,shown,filters:{lane,family,state,severity,period}}));}catch{/* navigation still works */}}router.push(withReturnTarget(href,brainExactAnalysisHref(alert)));};
 const open=(x:BrainV5Alert)=>{if(brain.scopeKey)pendingScroll.current={scope:brain.scopeKey,insight:x.insight_id,y:window.scrollY};setSelectedScope(brain.scopeKey);setSelectedKey(x.key);void brain.seen(x.key);};
 const activeFilterCount=(lane!=="all"?1:0)+(family!=="all"?1:0)+(state!=="open"?1:0)+(severity!=="all"?1:0)+(period!=="all"?1:0);
 const clearFilters=()=>{setLane("all");setFamily("all");setState("open");setSeverity("all");setPeriod("all");};
 // V97 compatibilidade: severity_rank>=700 era o limiar antigo; agora a gravidade é explícita.
 const severityTone=(x:BrainV5Alert)=>brainV5Presentation(x).tone;
 const iconTone=(x:BrainV5Alert)=>brainV5Presentation(x).tone;
 return <PageTransition><main className="min-h-screen bg-void px-4 pb-32 pt-5 header-safe-top text-ink-primary vault-adaptive-tail">
  <header className="mx-auto flex max-w-2xl items-start gap-3"><button aria-label="Voltar" onClick={goBack} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-surface-border bg-surface"><ChevronLeft size={20}/></button><div className="min-w-0"><p className="text-xs font-medium uppercase tracking-wide text-violet-300">VAULT Brain</p><h1 className="break-words text-2xl font-bold">Alertas e evidências</h1></div><BrainCircuit aria-hidden="true" size={26} className="ml-auto shrink-0 self-center text-violet-300"/></header>
  {brain.error && <p role="alert" className="mx-auto mt-3 max-w-2xl rounded-xl border border-coral/30 p-3 text-xs text-coral">{brain.error}</p>}
  {exactLinkUnavailable&&<p role="status" className="mx-auto mt-3 max-w-2xl rounded-xl border border-surface-border bg-surface p-3 text-xs leading-relaxed text-ink-muted">A análise indicada não está disponível neste contexto ou episódio. Consulte as observações atuais; isso não comprova que uma condição tenha sido resolvida.</p>}
  {/* VAULT_INTELLIGENCE_EXPERIENCE_V97_R1 */}
  <section className="mx-auto mt-4 max-w-2xl space-y-2">
   <div className="flex items-center gap-2">
    <div className="relative flex min-w-0 flex-1 items-center gap-2"><VaultSearchField contextualSearch containerClassName="min-w-0 flex-1" aria-label="Pesquisar na Central de Inteligência" value={q} onChange={e=>setQ(e.target.value)} placeholder="Pesquisar alertas" />{q&&<button aria-label="Limpar pesquisa" onClick={()=>setQ("")}><X size={14}/></button>}</div>
    <button type="button" aria-expanded={filtersOpen} aria-haspopup="dialog" onClick={()=>setFiltersOpen(true)} className={"relative flex h-[46px] shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-bold "+(activeFilterCount?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border bg-surface text-ink-muted")}><Filter size={16}/><span className="inline">Filtros</span>{activeFilterCount>0&&<span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-violet-400 px-1.5 text-[9px] font-black text-void">{activeFilterCount}</span>}</button>
   </div>
   <div className="flex items-center justify-between px-1"><p className="text-xs text-ink-faint">{list.length} insight{list.length===1?"":"s"} nesta visão</p>{activeFilterCount>0&&<button onClick={clearFilters} className="text-[10px] font-semibold text-violet-300">Limpar filtros</button>}</div>
  </section>
  {filtersOpen&&<div className="fixed inset-0 z-[95] flex items-end bg-black/65 backdrop-blur-sm" onClick={()=>setFiltersOpen(false)}><div role="dialog" aria-modal="true" aria-labelledby="brain-filters-title" className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[28px] border border-surface-border bg-surface p-5 pb-[calc(20px+env(safe-area-inset-bottom))]" onClick={e=>e.stopPropagation()}>
   <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-violet-300">Refinar Central</p><h2 id="brain-filters-title" className="mt-1 text-lg font-bold">Filtros</h2></div><button type="button" aria-label="Fechar filtros" onClick={()=>setFiltersOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-xl border border-surface-border"><X size={18}/></button></div>
   <div className="mt-4 space-y-4">
    <div><p className="mb-2 text-xs font-bold uppercase text-ink-faint">Momento da decisão</p><div className="flex flex-wrap gap-2">{(["all",...Object.keys(laneMeta)] as Array<"all"|BrainDecisionLane>).map(k=><button key={k} onClick={()=>setLane(k)} className={"rounded-full border px-3 py-2 text-[10px] "+(lane===k?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>{k==="all"?"Todos":laneMeta[k].label}</button>)}</div></div>
    <div><p className="mb-2 text-xs font-bold uppercase text-ink-faint">Área</p><div className="flex flex-wrap gap-2">{(["all",...Object.keys(meta)] as Array<"all"|BrainV5Family>).map(k=><button key={k} onClick={()=>setFamily(k)} className={"rounded-full border px-3 py-2 text-[10px] "+(family===k?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>{k==="all"?"Todas":meta[k].label}</button>)}</div></div>
    <div><p className="mb-2 text-xs font-bold uppercase text-ink-faint">Estado</p><div className="flex flex-wrap gap-2"><button onClick={()=>setState("open")} className={"rounded-full border px-3 py-2 text-[10px] "+(state==="open"?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>Em aberto</button><button onClick={()=>setState("snoozed")} className={"rounded-full border px-3 py-2 text-[10px] "+(state==="snoozed"?"border-amber-400/40 bg-amber-400/10 text-amber-300":"border-surface-border text-ink-muted")}>Programados</button><button onClick={()=>setState("all")} className={"rounded-full border px-3 py-2 text-[10px] "+(state==="all"?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>Todos</button><button onClick={()=>setState("monitoring")} className={"rounded-full border px-3 py-2 text-[10px] "+(state==="monitoring"?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>Acompanhando</button><button onClick={()=>setState("resolved")} className={"rounded-full border px-3 py-2 text-[10px] "+(state==="resolved"?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>Histórico</button></div></div>
    <div><p className="mb-2 text-xs font-bold uppercase text-ink-faint">Prioridade</p><div className="flex gap-2"><button onClick={()=>setSeverity("all")} className={"rounded-full border px-3 py-2 text-[10px] "+(severity==="all"?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>Todas</button><button onClick={()=>setSeverity("attention")} className={"rounded-full border px-3 py-2 text-[10px] "+(severity==="attention"?"border-amber-400/40 bg-amber-400/10 text-amber-300":"border-surface-border text-ink-muted")}>Requer atenção</button></div></div>
    <div><p className="mb-2 text-xs font-bold uppercase text-ink-faint">Período</p><div className="flex gap-2">{(["all","7","30"] as const).map(v=><button key={v} onClick={()=>setPeriod(v)} className={"rounded-full border px-3 py-2 text-[10px] "+(period===v?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>{v==="all"?"Todo período":v+" dias"}</button>)}</div></div>
   </div>
   <div className="mt-5 grid grid-cols-2 gap-2"><button onClick={clearFilters} className="rounded-2xl border border-surface-border p-3 text-sm text-ink-muted">Limpar</button><button onClick={()=>setFiltersOpen(false)} className="rounded-2xl bg-violet-400 p-3 text-sm font-bold text-void">Ver {list.length}</button></div>
  </div></div>}
  {!brain.isLoading && <section className="mx-auto mt-4 max-w-2xl rounded-3xl bg-surface p-4" aria-labelledby="brain-focus">
    <h2 id="brain-focus" aria-label="Plano de foco" className="flex items-center gap-2 text-lg font-semibold"><ScanEye size={19} className="text-ice"/>Seu plano de foco</h2>
    <p className="mt-1 text-sm text-ink-muted">{brain.portfolio.headline}</p>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <button type="button" aria-pressed={severity==="attention"} onClick={()=>{clearFilters();setSeverity(severity==="attention"?"all":"attention");}} className="min-w-0 rounded-2xl bg-coral/10 p-3 text-left text-sm font-semibold text-coral"><ShieldAlert size={18} className="mb-2"/>Segurança<span className="mt-1 block text-xs font-normal text-ink-muted">Sinais que merecem atenção</span></button>
      <button type="button" aria-pressed={lane==="next"} onClick={()=>{clearFilters();setLane(lane==="next"?"all":"next");}} className="min-w-0 rounded-2xl bg-amber-400/10 p-3 text-left text-sm font-semibold text-amber-300"><CalendarClock size={18} className="mb-2"/>Pendências<span className="mt-1 block text-xs font-normal text-ink-muted">Ações de continuidade</span></button>
    </div>
    {brain.portfolio.focus.length>0 && <details className="mt-3 rounded-2xl border border-surface-border px-3">
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">Revisar prioridades
        {brain.portfolio.confidenceScore!==null && <span className="text-xs text-ink-muted">Evidência {brain.portfolio.confidenceScore}/100</span>}
      </summary>
      {brain.portfolio.focus.map(({journey})=><button type="button" key={journey.key} onClick={()=>open(journey.primary)} className="flex min-h-12 w-full items-center justify-between gap-2 border-t border-surface-border py-2 text-left">
        <span className="min-w-0 break-words text-sm">{brain.contextTitle(journey.primary)}<span className="block text-xs text-ink-muted">{brainV5PriorityReason(journey.primary)}</span></span>
        <ChevronRight size={16} className="shrink-0 text-ice"/>
      </button>)}
    </details>}
  </section>}
  <section className="mx-auto mt-4 max-w-2xl space-y-2.5" aria-labelledby="brain-observations">
    <h2 id="brain-observations" className="sr-only">Observações do Brain</h2>
    {brain.isLoading ? <p className="rounded-2xl bg-surface p-4 text-sm text-ink-muted">Organizando as observações…</p> : !list.length
      ? <p className="rounded-2xl bg-surface p-4 text-sm text-ink-muted"><CircleCheck size={17} className="mr-2 inline"/>Nenhuma observação nesta visão.</p>
      : ["Segurança e acompanhamento", "Continuidade do cuidado", "Observações complementares", "Histórico de observações"].map(section => {
        const records = list.slice(0, shown).filter(alert => observationSection(alert) === section);
        if (!records.length) return null;
        return <section key={section} className="space-y-2.5">
          <h3 className="mb-3 mt-5 text-lg font-semibold">{section}</h3>
          {records.map(alert => {
          const continuity = section === "Continuidade do cuidado";
          const comparison = alert.snapshot.comparacao;
                    const medications = comparison || alert.snapshot.entidade_ids?.length
            ? brain.evidenceContext(alert, new Date().toISOString())?.relations.filter(entity => entity.kind === "medicamento") ?? []
            : [];
          const Icon = continuity ? alert.snapshot.categoria === "estoque" ? Boxes
            : alert.snapshot.categoria === "renovacao" ? FileClock : Package : meta[alert.family].icon;
          const presentation = brainV5Presentation(alert);
          const related = (journeySize.get(brainV5JourneyKey(alert)) || 1) - 1;
          const historical = alert.state === "resolved";
          const protectedCondition=!historical&&brainV5ProtectsCondition(alert);
          const prominent = !continuity && !historical && (comparison || medications.length > 1);
          return <button type="button" key={alert.key} data-brain-central-record={alert.insight_id} onClick={()=>open(alert)} style={{contentVisibility:"auto",containIntrinsicSize:"auto 150px"}} className={`block w-full rounded-[22px] border p-3 text-left ${historical?"border-surface-border bg-surface":brainPrioritySurface(alert).card}`}>
            <span className="flex items-start gap-3">
              <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${continuity ? "border-amber-400/20 bg-amber-400/10 text-amber-300" : presentation.tone}`}><Icon size={19}/></span>
              <span className="min-w-0 flex-1">
                {!continuity && <span className="block text-xs text-ink-muted">{historical ? stateLabel.resolved : presentation.label}</span>}
                <strong className="block break-words text-sm leading-snug text-ink-primary">{comparison && medications.length === 1 ? medications[0].label : brain.contextTitle(alert)}</strong>
                {continuity && <span className="mt-1 block break-words text-sm leading-relaxed text-ink-muted">{alert.snapshot.mensagem}</span>}
              </span>
              {continuity ? <ChevronRight size={17} className="mt-2 shrink-0 text-amber-300"/> :
                <ChevronRight size={17} aria-hidden="true" className="mt-2 shrink-0 text-ink-muted"/>}
            </span>
            {protectedCondition&&!continuity&&<span className="mt-3 inline-flex rounded-lg border border-current/20 px-2 py-1 text-xs font-medium text-ink-secondary">Em acompanhamento</span>}
            {comparison && <span className="mt-2.5 block">
              <strong className="block text-base leading-snug text-ink-primary">{alert.snapshot.titulo}</strong>
              <span className="mt-2 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <span><span className="block text-xs text-ink-muted">{comparison.janelaAnterior}</span><span className="block text-xl tabular-nums text-ink-primary">{comparison.valorAnterior}</span></span>
                <ArrowRight aria-hidden="true" size={16} className="text-ink-muted"/>
                <span><span className="block text-xs text-ink-muted">{comparison.janelaAtual}</span><span className={`block text-xl tabular-nums ${presentation.tone.split(" ").at(-1)}`}>{comparison.valorAtual}</span></span>
              </span>
            </span>}
            {medications.length > 1 && <span className="mt-3 flex flex-wrap items-stretch gap-2">
              {medications.map((entity, index) => <span key={entity.id} className="contents">
                {index > 0 && <GitCompareArrows aria-hidden="true" size={14} className="self-center text-violet-300"/>}
                <span className="flex min-w-[5rem] flex-1 flex-col gap-2 break-words rounded-xl bg-violet-400/10 p-2 text-xs text-ink-primary"><MedicationFormatIcon formato={entity.format} cores={entity.colors} size={20}/>{entity.label}</span>
              </span>)}
            </span>}
            {!continuity && <span className="mt-2 block line-clamp-2 break-words text-xs leading-relaxed text-ink-muted">{alert.snapshot.mensagem}</span>}
            {!continuity && <span className="mt-2 flex items-center justify-between gap-2 border-t border-surface-border pt-2 text-xs font-semibold text-ice">{historical ? "Consultar episódio" : medications.length > 1 ? "Analisar medicamentos envolvidos" : "Consultar análise e evidências"} <ChevronRight size={16} className="shrink-0"/></span>}
            {related>0 && <span className="mt-2 block text-xs text-ink-muted">{related} {related===1?"sinal relacionado":"sinais relacionados"}</span>}
          </button>;
          })}
        </section>;
      })}
  </section>
  {list.length>shown&&<button type="button" onClick={()=>setShown(value=>value+8)} className="mx-auto mt-3 block w-full max-w-2xl rounded-2xl border border-violet-400/25 bg-violet-400/5 p-3 text-xs font-semibold text-violet-300">Mostrar mais {Math.min(8,list.length-shown)} · {shown} de {list.length}</button>}
   {!brain.isLoading&&<BrainChangeSummary records={brain.records} onOpen={open}/> }
   {!brain.isLoading&&<CareEpisodesPreview episodes={brain.careEpisodes} onOpenSignal={key=>{const match=brain.records.find(item=>item.key===key);if(match)open(match);}}/>}
   {!brain.isLoading&&<CareCrossCorrelationPreview correlations={brain.careCorrelations} onOpenHistory={id=>router.push(preserveReturn(`/saude/medicamentos/historico?id=${encodeURIComponent(id)}`))}/>}
   {!brain.isLoading&&<PatternAndSafetyM113 timeline={brain.patternTimeline} onOpen={href=>router.push(preserveReturn(href))}/>}
  {!brain.isLoading&&<details className="group mx-auto mt-3 max-w-2xl rounded-[20px] border border-cyan-300/15 bg-cyan-300/[.035] p-3.5"><summary className="flex cursor-pointer list-none items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-300/10 text-cyan-300"><Gauge size={17}/></span><span className="min-w-0 flex-1"><span className="block text-[9px] font-bold uppercase tracking-[.15em] text-cyan-300">Cobertura e qualidade</span><strong className="mt-1 block truncate text-xs">{brain.calibration.label} · {brain.portfolio.visibleJourneys} jornadas</strong></span>{brain.calibration.score!==null&&<span className="font-mono text-[9px] text-cyan-200">{brain.calibration.score}/100</span>}<ChevronRight size={15} className="text-ink-muted transition group-open:rotate-90"/></summary><div className="mt-3 border-t border-cyan-300/10 pt-3"><p className="text-xs leading-relaxed text-ink-muted">{brain.calibration.explanation}</p><div className="mt-3 flex flex-wrap gap-2 pb-1" aria-label="Filtrar por momento da decisão">{(Object.keys(laneMeta) as BrainDecisionLane[]).map(key=>{const item=laneMeta[key],Icon=item.icon;return <button type="button" key={key} aria-pressed={lane===key} onClick={()=>{setLane(lane===key?"all":key);setState("open");}} className={"flex min-w-fit items-center gap-2 rounded-full border px-3 py-2 text-[10px] font-bold "+(lane===key?"border-violet-400/50 bg-violet-400/10":"border-surface-border bg-surface")}><Icon size={14} className={item.tone}/>{item.label}<strong className={item.tone}>{laneCounts[key]}</strong></button>;})}</div>{brain.calibration.stale>0&&<p className="mt-2 rounded-xl border border-amber-300/15 bg-amber-300/[.04] px-3 py-2 text-xs text-amber-200">{brain.calibration.stale} {brain.calibration.stale===1?'jornada antiga permanece':'jornadas antigas permanecem'} no histórico sem prioridade artificial.</p>}{brain.safetyCoverage&&<div className="mt-3"><MedicationSafetyCoverage coverage={brain.safetyCoverage}/></div>}</div></details>}
  {selected && <BrainV5DetailSheet
    key={selected.key}
    returnScope={brain.scopeKey?`central:${brain.scopeKey}`:null}
    alert={selected}
    evidenceContext={brain.evidenceContext(selected,new Date().toISOString())}
    contextTitle={brain.contextTitle}
    related={selectedRelated}
    familyLabel={meta[selected.family].label}
    stateLabel={stateLabel[selected.state]}
    onClose={closeDetail}
    onContext={href => navigateContext(href,selected)}
    onSelectRelated={item => setSelectedKey(item.key)}
    onFeedback={value => void brain.feedback(selected.key, value)}
    onSnooze={days => { const until=new Date();until.setDate(until.getDate()+days);void brain.snoozeMany([selected.key],until.toISOString());setSelectedKey(null); }}
    onReview={() => void brain.review(selected)}
  />}
 </main></PageTransition>;
}
