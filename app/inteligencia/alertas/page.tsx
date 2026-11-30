"use client";
import { BRAIN_NAME } from "@/lib/health-intelligence/version";
import { useEffect,useMemo,useRef,useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle,BrainCircuit,CalendarClock,ChevronLeft,ChevronRight,CircleCheck,Database,Filter,Gauge,Pill,Search,ShieldAlert,Sparkles,TrendingUp,X } from "lucide-react";
import { PageTransition } from "@/components/PageTransition";
import { BrainV5DetailSheet } from "@/components/vault-intelligence/BrainV5DetailSheet";
import { BrainChangeSummary } from "@/components/vault-intelligence/BrainChangeSummary";
import { CareEpisodesPreview } from "@/components/vault-intelligence/CareEpisodesPreview";
import { CareCrossCorrelationPreview } from "@/components/vault-intelligence/CareCrossCorrelationPreview";
import { PatternAndSafetyM113 } from "@/components/vault-intelligence/PatternAndSafetyM113";
import { withReturnTarget } from "@/lib/navigation/return-context";
import { useReturnContext } from "@/hooks/useReturnContext";
import { useBrainV5Alerts } from "@/hooks/useBrainV5Alerts";
import { brainV5IsSnoozed, brainV5JourneyKey, brainV5Lane, brainV5Presentation, brainV5PriorityReason, brainV5RequiresAttention } from "@/lib/health-intelligence/brain-v5";
import type { BrainV5Alert,BrainV5Family,BrainV5State } from "@/lib/health-intelligence/brain-v5";
import type { BrainDecisionLane } from "@/lib/health-intelligence/brain-next";
import { createLocalSearchIndex, filterLocalSearchIndex } from "@/lib/local-search";
import { brainAnalysisAgeDays } from "@/lib/health-intelligence/brain-evidence-context";
import { MedicationSafetyCoverage } from "@/components/saude/MedicationSafetyCoverage";
const meta:Record<BrainV5Family,{label:string;icon:typeof BrainCircuit}>={now:{label:"Agora",icon:AlertTriangle},medication:{label:"Medicamentos",icon:Pill},interaction:{label:"Interações e segurança",icon:ShieldAlert},pattern:{label:"Padrões",icon:TrendingUp},data_quality:{label:"Qualidade dos dados",icon:Database},other:{label:"Outros",icon:Sparkles}};
const stateLabel:Record<BrainV5State,string>={active:"Ativo",acknowledged:"Visto",monitoring:"Acompanhando",resolved:"Resolvido"};
const laneMeta:Record<BrainDecisionLane,{label:string;description:string;icon:typeof BrainCircuit;tone:string}>={
 now:{label:"Agora",description:"Revisão humana prioritária",icon:AlertTriangle,tone:"text-rose-300"},
 next:{label:"Próximos dias",description:"Prazos e ações organizáveis",icon:CalendarClock,tone:"text-amber-300"},
 follow_up:{label:"Acompanhar",description:"Padrões e mudanças",icon:TrendingUp,tone:"text-emerald-300"},
 review_data:{label:"Revisar dados",description:"Lacunas e baixa cobertura",icon:Database,tone:"text-cyan-300"},
};
const formatAnalysisDate=(iso:string)=>{const date=new Date(iso);return Number.isFinite(date.getTime())?date.toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"}):"Data indisponível";};

export default function BrainV5Central(){
 const router=useRouter(),brain=useBrainV5Alerts();
 const {backTarget,preserveReturn}=useReturnContext("/inteligencia");
 const [q,setQ]=useState(""),[lane,setLane]=useState<BrainDecisionLane|"all">("all"),[family,setFamily]=useState<BrainV5Family|"all">("all"),[state,setState]=useState<BrainV5State|"open"|"snoozed"|"all">("open"),[severity,setSeverity]=useState<"all"|"attention">("all"),[period,setPeriod]=useState<"all"|"7"|"30">("all"),[selectedKey,setSelectedKey]=useState<string|null>(null),[filtersOpen,setFiltersOpen]=useState(false);
 const openedInsight=useRef<string|null>(null);
 const [selectedScope,setSelectedScope]=useState<string|null>(null);
 const deepLinkScope=useRef<string|null>(null);
 const pendingScroll=useRef<{scope:string;insight:string;y:number}|null>(null);
 const restoredScroll=useRef<string|null>(null);
 useEffect(()=>{setSelectedKey(null);setSelectedScope(null);},[brain.scopeKey]);
 const [shown,setShown]=useState(8);
 // One-time return receipt; scope and signal must match. Only numeric UI state, no clinical text.
 const returnStorageKey="vault:brain-central-return:v1";
 useEffect(()=>{
  if(!brain.scopeKey||brain.isLoading||typeof window==="undefined")return;
  const insight=new URLSearchParams(window.location.search).get("insight");
  if(!insight||restoredScroll.current===brain.scopeKey+insight)return;
  restoredScroll.current=brain.scopeKey+insight;
  try{const raw=sessionStorage.getItem(returnStorageKey);if(!raw)return;sessionStorage.removeItem(returnStorageKey);const saved=JSON.parse(raw);
   if(saved.scope!==brain.scopeKey||saved.insight!==insight||!Number.isFinite(saved.y)||saved.y<0||saved.y>1000000)return;
   if(Number.isInteger(saved.shown)&&saved.shown>=8&&saved.shown<=1200)setShown(saved.shown);
   pendingScroll.current={scope:saved.scope,insight,y:saved.y};
  }catch{/* unavailable session storage is not a clinical failure */}
 },[brain.scopeKey,brain.isLoading]);
 useEffect(()=>setShown(8),[q,lane,family,state,severity,period]);
 const selected=useMemo(()=>brain.scopeKey && selectedScope===brain.scopeKey ? brain.records.find(x=>x.key===selectedKey)??null : null,[brain.records,brain.scopeKey,selectedKey,selectedScope]);
 const selectedJourney=useMemo(()=>selected?brain.journeys.find(item=>item.key===brainV5JourneyKey(selected))??null:null,[brain.journeys,selected]);
 const selectedJourneyKeys=useMemo(()=>selectedJourney?[selectedJourney.primary,...selectedJourney.supporting].map(item=>item.key):selected?[selected.key]:[],[selectedJourney,selected]);
 const selectedRelated=useMemo(()=>selectedJourney?[selectedJourney.primary,...selectedJourney.supporting].filter(item=>item.key!==selected?.key):[],[selectedJourney,selected]);
 useEffect(()=>{if(typeof window==="undefined"||brain.isLoading)return;const id=new URLSearchParams(window.location.search).get("insight");if(!id||!brain.scopeKey)return;if(!deepLinkScope.current)deepLinkScope.current=brain.scopeKey;if(deepLinkScope.current!==brain.scopeKey)return;const hit=brain.records.find(x=>x.insight_id===id);if(hit&&brain.scopeKey&&openedInsight.current!==JSON.stringify([brain.scopeKey,hit.key])){openedInsight.current=JSON.stringify([brain.scopeKey,hit.key]);setSelectedScope(brain.scopeKey);setSelectedKey(hit.key);void brain.seen(hit.key);}},[brain.isLoading,brain.records,brain.seen,brain.scopeKey]);
 const searchIndex=useMemo(()=>createLocalSearchIndex(brain.ranked,x=>[x.snapshot.titulo,x.snapshot.mensagem,x.snapshot.categoria,...x.snapshot.evidencias,...x.snapshot.fontes_internas]),[brain.ranked]);
 const list=useMemo(()=>{const asOf=new Date().toISOString();const filtered=filterLocalSearchIndex(searchIndex,q).filter(x=>{if(state==="open"&&(x.state==="resolved"||brainV5IsSnoozed(x)))return false;if(state==="snoozed"&&!brainV5IsSnoozed(x))return false;if(state!=="all"&&state!=="open"&&state!=="snoozed"&&x.state!==state)return false;if(lane!=="all"&&brainV5Lane(x)!==lane)return false;if(family!=="all"&&x.family!==family)return false;if(severity==="attention"&&!brainV5RequiresAttention(x))return false;if(period!=="all"){const age=brainAnalysisAgeDays(x.last_detected_at,asOf);if(age===null||age>Number(period))return false;}return true;});const seen=new Set<string>();return filtered.filter(item=>{if(item.state==="resolved")return true;const key=brainV5JourneyKey(item);if(seen.has(key))return false;seen.add(key);return true;});},[searchIndex,q,lane,family,state,severity,period]);
 const journeySize=useMemo(()=>new Map(brain.journeys.map(item=>[item.key,item.total])),[brain.journeys]);
 const laneCounts=brain.portfolio.lanes;
 const closeDetail=()=>{setSelectedKey(null);const saved=pendingScroll.current;pendingScroll.current=null;if(saved?.scope===brain.scopeKey)requestAnimationFrame(()=>requestAnimationFrame(()=>window.scrollTo({top:saved.y,behavior:"instant"})));};
 const navigateContext=(href:string,alert:BrainV5Alert)=>{if(brain.scopeKey){try{sessionStorage.setItem(returnStorageKey,JSON.stringify({scope:brain.scopeKey,insight:alert.insight_id,y:pendingScroll.current?.scope===brain.scopeKey?pendingScroll.current.y:window.scrollY,shown}));}catch{/* navigation still works */}}router.push(withReturnTarget(href, `/inteligencia/alertas?insight=${encodeURIComponent(alert.insight_id)}`));};
 const open=(x:BrainV5Alert)=>{const journey=brain.journeys.find(item=>item.key===brainV5JourneyKey(x));setSelectedScope(brain.scopeKey);setSelectedKey(x.key);void brain.seenMany(journey?[journey.primary,...journey.supporting].map(item=>item.key):[x.key]);};
 const activeFilterCount=(lane!=="all"?1:0)+(family!=="all"?1:0)+(state!=="open"?1:0)+(severity!=="all"?1:0)+(period!=="all"?1:0);
 const clearFilters=()=>{setLane("all");setFamily("all");setState("open");setSeverity("all");setPeriod("all");};
 // V97 compatibilidade: severity_rank>=700 era o limiar antigo; agora a gravidade é explícita.
 const severityTone=(x:BrainV5Alert)=>brainV5Presentation(x).tone;
 const iconTone=(x:BrainV5Alert)=>brainV5Presentation(x).tone;
 return <PageTransition><main className="min-h-screen bg-void px-4 pb-32 pt-5 header-safe-top text-ink-primary vault-adaptive-tail">
  <header className="mx-auto flex max-w-2xl items-start gap-3"><button aria-label="Voltar" onClick={()=>router.replace(backTarget)} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-surface-border bg-surface"><ChevronLeft size={20}/></button><div className="min-w-0"><p className="font-mono text-xs uppercase tracking-[.25em] text-violet-300">VAULT Brain</p><h1 className="break-words text-2xl font-bold">Alertas e evidências</h1><p className="mt-1 text-xs text-ink-muted">{BRAIN_NAME} · Sinais priorizados, evidências e histórico.</p></div></header>
  {brain.error && <p role="alert" className="mx-auto mt-3 max-w-2xl rounded-xl border border-coral/30 p-3 text-xs text-coral">{brain.error}</p>}
  {!brain.isLoading&&<section aria-label="Briefing decisório" className="mx-auto mt-4 max-w-2xl rounded-[22px] border border-emerald-400/20 bg-gradient-to-br from-emerald-400/[.07] via-surface to-surface p-4"><div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/20 bg-emerald-400/10 text-emerald-300"><BrainCircuit size={17}/></span><div className="min-w-0 flex-1"><div className="flex items-center justify-between gap-2"><p className="text-xs font-bold uppercase tracking-[.16em] text-emerald-300">Plano de foco</p>{brain.portfolio.confidenceScore!==null&&<span className="rounded-full border border-emerald-400/15 bg-emerald-400/[.06] px-2 py-1 font-mono text-[8px] text-emerald-200">Evidência {brain.portfolio.confidenceScore}/100</span>}</div><h2 className="mt-1 text-sm font-bold text-ink-primary">{brain.portfolio.headline}</h2><p className="mt-1 text-xs leading-relaxed text-ink-muted">{brain.portfolio.summary}</p></div></div>{brain.portfolio.focus.length>0&&<div className="mt-3 space-y-2">{brain.portfolio.focus.map(({journey,reason},index)=><button key={journey.key} type="button" onClick={()=>open(journey.primary)} className="flex w-full items-center gap-3 rounded-2xl border border-surface-border/70 bg-black/10 p-3 text-left active:scale-[.99]"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-400/10 text-[10px] font-black text-emerald-300">{index+1}</span><span className="min-w-0 flex-1"><strong className="block line-clamp-1 text-xs text-ink-primary">{brain.contextTitle(journey.primary)}</strong><span className="mt-0.5 block line-clamp-1 text-[9px] text-ink-muted">{reason}{journey.supporting.length?` · +${journey.supporting.length} ${journey.supporting.length===1?'relacionado':'relacionados'}`:""}</span></span><ChevronRight size={14} className="shrink-0 text-emerald-300"/></button>)}</div>}{brain.portfolio.hiddenByFocusLimit>0&&<p className="mt-2 px-1 text-xs text-ink-faint">Mais {brain.portfolio.hiddenByFocusLimit} {brain.portfolio.hiddenByFocusLimit===1?'jornada permanece':'jornadas permanecem'} na Central completa.</p>}</section>}
   {!brain.isLoading&&<BrainChangeSummary records={brain.records} onOpen={open}/> }
   {!brain.isLoading&&<CareEpisodesPreview episodes={brain.careEpisodes} onOpenSignal={key=>{const match=brain.records.find(item=>item.key===key);if(match)open(match);}}/>}
   {!brain.isLoading&&<CareCrossCorrelationPreview correlations={brain.careCorrelations} onOpenHistory={id=>router.push(preserveReturn(`/saude/medicamentos/historico?id=${encodeURIComponent(id)}`))}/>}
   {!brain.isLoading&&<PatternAndSafetyM113 timeline={brain.patternTimeline} onOpen={href=>router.push(preserveReturn(href))}/>}
  {!brain.isLoading&&<details className="group mx-auto mt-3 max-w-2xl rounded-[20px] border border-cyan-300/15 bg-cyan-300/[.035] p-3.5"><summary className="flex cursor-pointer list-none items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-300/10 text-cyan-300"><Gauge size={17}/></span><span className="min-w-0 flex-1"><span className="block text-[9px] font-bold uppercase tracking-[.15em] text-cyan-300">Cobertura e qualidade</span><strong className="mt-1 block truncate text-xs">{brain.calibration.label} · {brain.portfolio.visibleJourneys} jornadas</strong></span>{brain.calibration.score!==null&&<span className="font-mono text-[9px] text-cyan-200">{brain.calibration.score}/100</span>}<ChevronRight size={15} className="text-ink-muted transition group-open:rotate-90"/></summary><div className="mt-3 border-t border-cyan-300/10 pt-3"><p className="text-xs leading-relaxed text-ink-muted">{brain.calibration.explanation}</p><div className="mt-3 flex flex-wrap gap-2 pb-1" aria-label="Filtrar por momento da decisão">{(Object.keys(laneMeta) as BrainDecisionLane[]).map(key=>{const item=laneMeta[key],Icon=item.icon;return <button type="button" key={key} aria-pressed={lane===key} onClick={()=>{setLane(lane===key?"all":key);setState("open");}} className={"flex min-w-fit items-center gap-2 rounded-full border px-3 py-2 text-[10px] font-bold "+(lane===key?"border-violet-400/50 bg-violet-400/10":"border-surface-border bg-surface")}><Icon size={14} className={item.tone}/>{item.label}<strong className={item.tone}>{laneCounts[key]}</strong></button>;})}</div>{brain.calibration.stale>0&&<p className="mt-2 rounded-xl border border-amber-300/15 bg-amber-300/[.04] px-3 py-2 text-xs text-amber-200">{brain.calibration.stale} {brain.calibration.stale===1?'jornada antiga permanece':'jornadas antigas permanecem'} no histórico sem prioridade artificial.</p>}{brain.safetyCoverage&&<div className="mt-3"><MedicationSafetyCoverage coverage={brain.safetyCoverage}/></div>}</div></details>}
  {/* VAULT_INTELLIGENCE_EXPERIENCE_V97_R1 */}
  <section className="mx-auto mt-4 max-w-2xl space-y-2">
   <div className="flex items-center gap-2">
    <div className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl border border-surface-border bg-surface px-3"><Search size={15}/><input aria-label="Pesquisar na Central de Inteligência" value={q} onChange={e=>setQ(e.target.value)} placeholder="Pesquisar insight, medicamento ou evidência" className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"/>{q&&<button aria-label="Limpar pesquisa" onClick={()=>setQ("")}><X size={14}/></button>}</div>
    <button type="button" aria-expanded={filtersOpen} aria-haspopup="dialog" onClick={()=>setFiltersOpen(true)} className={"relative flex h-[46px] shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-bold "+(activeFilterCount?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border bg-surface text-ink-muted")}><Filter size={16}/><span className="inline">Filtros</span>{activeFilterCount>0&&<span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-violet-400 px-1.5 text-[9px] font-black text-void">{activeFilterCount}</span>}</button>
   </div>
   <div className="flex items-center justify-between px-1"><p className="text-xs text-ink-faint">{list.length} insight{list.length===1?"":"s"} nesta visão</p>{activeFilterCount>0&&<button onClick={clearFilters} className="text-[10px] font-semibold text-violet-300">Limpar filtros</button>}</div>
  </section>
  {filtersOpen&&<div className="fixed inset-0 z-[95] flex items-end bg-black/65 backdrop-blur-sm" onClick={()=>setFiltersOpen(false)}><div role="dialog" aria-modal="true" aria-labelledby="brain-filters-title" className="max-h-[92dvh] w-full overflow-y-auto overscroll-contain rounded-t-[28px] border border-surface-border bg-surface p-5 pb-[calc(20px+env(safe-area-inset-bottom))]" onClick={e=>e.stopPropagation()}>
   <div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-violet-300">Refinar Central</p><h2 id="brain-filters-title" className="mt-1 text-lg font-bold">Filtros</h2></div><button type="button" aria-label="Fechar filtros" onClick={()=>setFiltersOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-xl border border-surface-border"><X size={18}/></button></div>
   <div className="mt-4 space-y-4">
    <div><p className="mb-2 text-xs font-bold uppercase text-ink-faint">Momento da decisão</p><div className="flex flex-wrap gap-2">{(["all",...Object.keys(laneMeta)] as Array<"all"|BrainDecisionLane>).map(k=><button key={k} onClick={()=>setLane(k)} className={"rounded-full border px-3 py-2 text-[10px] "+(lane===k?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>{k==="all"?"Todos":laneMeta[k].label}</button>)}</div></div>
    <div><p className="mb-2 text-xs font-bold uppercase text-ink-faint">Área</p><div className="flex flex-wrap gap-2">{(["all",...Object.keys(meta)] as Array<"all"|BrainV5Family>).map(k=><button key={k} onClick={()=>setFamily(k)} className={"rounded-full border px-3 py-2 text-[10px] "+(family===k?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>{k==="all"?"Todas":meta[k].label}</button>)}</div></div>
    <div><p className="mb-2 text-xs font-bold uppercase text-ink-faint">Estado</p><div className="flex flex-wrap gap-2"><button onClick={()=>setState("open")} className={"rounded-full border px-3 py-2 text-[10px] "+(state==="open"?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>Em aberto</button><button onClick={()=>setState("snoozed")} className={"rounded-full border px-3 py-2 text-[10px] "+(state==="snoozed"?"border-amber-400/40 bg-amber-400/10 text-amber-300":"border-surface-border text-ink-muted")}>Programados</button><button onClick={()=>setState("all")} className={"rounded-full border px-3 py-2 text-[10px] "+(state==="all"?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>Todos</button><button onClick={()=>setState("monitoring")} className={"rounded-full border px-3 py-2 text-[10px] "+(state==="monitoring"?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>Acompanhando</button><button onClick={()=>setState("resolved")} className={"rounded-full border px-3 py-2 text-[10px] "+(state==="resolved"?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>Resolvidos</button></div></div>
    <div><p className="mb-2 text-xs font-bold uppercase text-ink-faint">Prioridade</p><div className="flex gap-2"><button onClick={()=>setSeverity("all")} className={"rounded-full border px-3 py-2 text-[10px] "+(severity==="all"?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>Todas</button><button onClick={()=>setSeverity("attention")} className={"rounded-full border px-3 py-2 text-[10px] "+(severity==="attention"?"border-amber-400/40 bg-amber-400/10 text-amber-300":"border-surface-border text-ink-muted")}>Requer atenção</button></div></div>
    <div><p className="mb-2 text-xs font-bold uppercase text-ink-faint">Período</p><div className="flex gap-2">{(["all","7","30"] as const).map(v=><button key={v} onClick={()=>setPeriod(v)} className={"rounded-full border px-3 py-2 text-[10px] "+(period===v?"border-violet-400/40 bg-violet-400/10 text-violet-300":"border-surface-border text-ink-muted")}>{v==="all"?"Todo período":v+" dias"}</button>)}</div></div>
   </div>
   <div className="mt-5 grid grid-cols-2 gap-2"><button onClick={clearFilters} className="rounded-2xl border border-surface-border p-3 text-sm text-ink-muted">Limpar</button><button onClick={()=>setFiltersOpen(false)} className="rounded-2xl bg-violet-400 p-3 text-sm font-bold text-void">Ver {list.length}</button></div>
  </div></div>}
  <section className="mx-auto mt-4 max-w-2xl space-y-2.5">{brain.isLoading?<div className="rounded-2xl border border-surface-border bg-surface p-5 text-sm text-ink-muted">Organizando o histórico…</div>:!list.length?<div className="rounded-2xl border border-emerald-400/15 bg-emerald-400/5 p-5 text-sm text-emerald-300"><CircleCheck size={17} className="mr-2 inline"/>Nada nesta visão.</div>:list.slice(0,shown).map(x=>{const I=meta[x.family].icon,laneInfo=laneMeta[brainV5Lane(x)],related=(journeySize.get(brainV5JourneyKey(x))||1)-1;return <button type="button" key={x.key} data-brain-central-record={x.insight_id} onClick={()=>open(x)} style={{contentVisibility:"auto",containIntrinsicSize:"96px"}} className={"flex w-full items-center gap-3 rounded-[20px] border p-3.5 text-left "+severityTone(x)}><div className={"flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border "+iconTone(x)}><I size={18}/></div><div className="min-w-0 flex-1"><div className="flex gap-2"><p className="line-clamp-2 break-words text-sm font-bold">{brain.contextTitle(x)}</p>{!x.last_seen_at&&<span className="shrink-0 text-[10px] text-ice">NÃO VISTO</span>}</div><p className="mt-1 line-clamp-2 text-xs text-ink-muted">{x.snapshot.mensagem}</p><p className={`mt-2 break-words text-[11px] leading-relaxed font-semibold ${laneInfo.tone}`}>{laneInfo.label} · {brainV5PriorityReason(x)}{related>0?` · +${related} relacionado${related===1?"":"s"}`:""}</p><p className="mt-1 font-mono text-[11px] uppercase leading-relaxed text-ink-muted">{brainV5Presentation(x).label} · Confiança {x.snapshot.confianca} · {stateLabel[x.state]} · {formatAnalysisDate(x.last_detected_at)}</p></div><ChevronRight size={16} className="shrink-0"/></button>})}</section>
  {list.length>shown&&<button type="button" onClick={()=>setShown(value=>value+8)} className="mx-auto mt-3 block w-full max-w-2xl rounded-2xl border border-violet-400/25 bg-violet-400/5 p-3 text-xs font-semibold text-violet-300">Mostrar mais {Math.min(8,list.length-shown)} · {shown} de {list.length}</button>}
  {selected && <BrainV5DetailSheet
    alert={selected}
    evidenceContext={brain.evidenceContext(selected,new Date().toISOString())}
    contextTitle={brain.contextTitle}
    related={selectedRelated}
    familyLabel={meta[selected.family].label}
    stateLabel={stateLabel[selected.state]}
    onClose={closeDetail}
    onContext={href => navigateContext(href,selected)}
    onSelectRelated={item => setSelectedKey(item.key)}
    onFeedback={value => void brain.feedbackMany(selectedJourneyKeys, value)}
    onSnooze={days => { const until=new Date();until.setDate(until.getDate()+days);void brain.snoozeMany(selectedJourneyKeys,until.toISOString());setSelectedKey(null); }}
    onToggleResolved={() => void brain.stateMany(selectedJourneyKeys, selected.state === "resolved" ? "active" : "resolved")}
  />}
 </main></PageTransition>;
}
