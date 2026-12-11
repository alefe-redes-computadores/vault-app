"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUpRight, BrainCircuit, ChevronDown, History, RefreshCw, ShieldCheck, Sparkles, Zap, LayoutGrid } from "lucide-react";
import { EVOLUTION_CATEGORIES_XIX, evolutionHistoryXIX, filterEvolutionXIX, resolveInstalledEvolutionXIX, type EvolutionCategoryXIX, type CuratedDelivery } from "@/lib/updates/evolution-xix";
import { getVaultUpdateServerSnapshot, getVaultUpdateSnapshot, subscribeVaultUpdates, checkVaultUpdates } from "@/lib/updates/client";
import { releaseExperienceXIX, releaseExperienceLabelsXIX } from "@/lib/updates/release-experience-xix";
import {eligibleEvolutionXX,evolutionReceiptKeyXX,evolutionStorageXX,markEvolutionReadXX,EVOLUTION_READ_EVENT_XX} from "@/lib/updates/evolution-read-xx";
import { useRouter } from "next/navigation";
import { openVaultUpdateDestinationM117 } from "@/lib/updates/update-navigation-m117";
import {getVaultReleaseHistoryXIX,getVaultReleaseHistoryServerXIX,subscribeVaultReleaseHistoryXIX,loadVaultReleaseHistoryXIX} from "@/lib/updates/release-history-xix";
const visual={
  "Desempenho":{Icon:Zap,tone:"text-amber-300",bg:"bg-amber-300/10"},
  "Experiência":{Icon:LayoutGrid,tone:"text-sky-300",bg:"bg-sky-300/10"},
  "Inteligência":{Icon:BrainCircuit,tone:"text-violet-300",bg:"bg-violet-300/10"},
  "Integridade":{Icon:ShieldCheck,tone:"text-emerald-300",bg:"bg-emerald-300/10"},
} as const;
function Benefits({delivery,category}:{delivery:CuratedDelivery;category:EvolutionCategoryXIX}){
  const benefits=filterEvolutionXIX(delivery.benefits,category);
  return <div className="space-y-2" aria-label="Melhorias desta entrega">
    {benefits.map(item=>{const {Icon,tone,bg}=visual[item.category];return <article key={item.id} data-evolution-benefit className="flex min-w-0 items-start gap-3 rounded-[18px] border border-surface-border/60 bg-surface-raised/45 p-3">
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone} ${bg}`}><Icon size={19} aria-hidden="true"/></span>
      <div className="min-w-0 flex-1"><p className={`text-[11px] font-semibold ${tone}`}>{item.category}</p><h3 className="mt-0.5 break-words text-sm font-semibold text-ink-primary">{item.title}</h3><p className="mt-1 break-words text-xs leading-relaxed text-ink-secondary">{item.description}</p></div>
    </article>})}
    {!benefits.length&&<p role="status" className="rounded-xl border border-surface-border p-3 text-xs text-ink-muted">Nenhuma evolução desta categoria foi documentada nesta entrega.</p>}
  </div>;
}
export function VaultEvolutionPanelXIX({accountId}:{accountId?:string|null}={}){
  const snapshot=useSyncExternalStore(subscribeVaultUpdates,getVaultUpdateSnapshot,getVaultUpdateServerSnapshot);
  const router=useRouter();
  const [category,setCategory]=useState<EvolutionCategoryXIX>("Todas");
  const [historyOpen,setHistoryOpen]=useState(false);
  const history=useSyncExternalStore(subscribeVaultReleaseHistoryXIX,getVaultReleaseHistoryXIX,getVaultReleaseHistoryServerXIX);
  useEffect(()=>{if(historyOpen)void loadVaultReleaseHistoryXIX()},[historyOpen]);
  const current=resolveInstalledEvolutionXIX({runtime:snapshot.runtime,version:snapshot.installedVersion,build:snapshot.installedBuild,embeddedCommit:process.env.NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT||null,confirmedRelease:snapshot.phase==="ready"?snapshot.release:null});
  const status=releaseExperienceXIX(snapshot);
  const known=evolutionHistoryXIX(snapshot.phase==="ready"?snapshot.release:null).slice().sort((a,b)=>b.build-a.build);
  // Prefer the eligible published delivery so the temporary banner always
  // opens the exact improvements it advertises; installed identity stays separate.
  const published=eligibleEvolutionXX(snapshot);
  const featured=published?.delivery??current??known[0];
  const featuredIsInstalled=!!featured&&current?.commit===featured.commit;
  const receiptKey=evolutionReceiptKeyXX(accountId,published?.identity);
  const featuredRef=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(!receiptKey||!published||featured?.commit!==published.delivery.commit)return;
    const item=featuredRef.current?.querySelector<HTMLElement>("[data-evolution-benefit]");
    if(!item)return;
    let frame=0,observer:IntersectionObserver|null=null,done=false;
    const verify=()=>{
      if(done||document.visibilityState!=="visible"||location.hash!=="#mais-destino-evolucoes"||!item.isConnected||!item.closest('[data-more-active="true"]'))return;
      const bounds=item.getBoundingClientRect(),style=getComputedStyle(item);
      if(style.visibility!=="visible"||style.display==="none"||bounds.width<=0||bounds.height<=0||bounds.bottom<=0||bounds.top>=innerHeight||bounds.right<=0||bounds.left>=innerWidth)return;
      // Only an actual visible benefit of the current exact release can
      // produce a receipt. Clicking, failed navigation and hidden mount cannot.
      if(markEvolutionReadXX(evolutionStorageXX(),receiptKey)){
        done=true;window.dispatchEvent(new Event(EVOLUTION_READ_EVENT_XX));observer?.disconnect();
      }
    };
    const schedule=()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(verify)};
    if(typeof IntersectionObserver!=="undefined"){observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))schedule()});observer.observe(item)}
    window.addEventListener("hashchange",schedule);window.addEventListener("scroll",schedule,{passive:true});
    document.addEventListener("visibilitychange",schedule);schedule();
    return ()=>{done=true;cancelAnimationFrame(frame);observer?.disconnect();window.removeEventListener("hashchange",schedule);window.removeEventListener("scroll",schedule);document.removeEventListener("visibilitychange",schedule)};
  },[receiptKey,featured?.commit,category]);
  const historyRows=evolutionHistoryXIX(snapshot.phase==="ready"?snapshot.release:null,history.rows).slice().sort((a,b)=>b.build-a.build);
  return <section id="mais-recurso-evolucoes" tabIndex={-1} data-more-search="Evoluções do VAULT" data-more-terms="novidades histórico versões desempenho experiência inteligência integridade evolução" className="min-w-0 space-y-3">
    <header className="min-w-0 rounded-[20px] border border-violet-300/20 bg-gradient-to-br from-violet-300/[.08] via-surface to-surface p-4">
      <Sparkles size={25} className="text-violet-300" aria-hidden="true"/>
      <p className="mt-2 text-[10px] font-semibold uppercase tracking-widest text-violet-300">Sua experiência</p>
      <h2 className="mt-1 break-words font-display text-lg font-semibold text-ink-primary">Mais integrado. Mais útil.</h2>
      <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{current?"Conheça as melhorias documentadas da sua versão instalada.":"Conheça as melhorias já publicadas no VAULT."}</p>
      <p className="mt-3 text-xs font-semibold text-ink-primary">{snapshot.phase==="idle"?"Identificando versão instalada…":snapshot.runtime==="android"?snapshot.installedBuild===null?"Build instalado não identificado":`${snapshot.installedVersion ? `Versão ${snapshot.installedVersion}` : "Versão não identificada"} · Android ${snapshot.installedBuild}`:`Versão ${snapshot.installedVersion} · Web`}</p>
      <p role="status" className="mt-1 text-xs text-ink-muted">{releaseExperienceLabelsXIX[status]}</p>
      {status==="available"?<button type="button" onClick={()=>openVaultUpdateDestinationM117(router.push)} className="mt-3 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-emerald-300/25 bg-emerald-400/10 px-3 text-sm font-semibold text-emerald-300">Ver atualização <ArrowUpRight size={17}/></button>:null}
    </header>
    <div role="group" aria-label="Filtrar evoluções" className="flex gap-1.5 overflow-x-auto pb-1">
      {EVOLUTION_CATEGORIES_XIX.map(item=><button type="button" key={item} aria-pressed={category===item} onClick={()=>setCategory(item)} className={`min-h-11 shrink-0 rounded-full border px-3 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${category===item?"border-emerald-300/35 bg-emerald-400/15 text-emerald-300":"border-surface-border/60 bg-surface-raised text-ink-secondary"}`}>{item}</button>)}
    </div>
    {featured&&<section ref={featuredRef} aria-label="Entrega em destaque" className="space-y-2"><h3 className="text-xs font-semibold text-ink-secondary">{featuredIsInstalled?"Sua entrega confirmada":published?"Última entrega publicada":"Entrega publicada no histórico"} · {featured.build}</h3>{!featuredIsInstalled&&<p className="text-[11px] text-ink-muted">{published?"Conhecer estas novidades não confirma sua instalação.":"Esta apresentação histórica não comprova que a entrega está instalada ou é a mais recente disponível."}</p>}<Benefits delivery={featured} category={category}/></section>}
    <details open={historyOpen} onToggle={event=>setHistoryOpen(event.currentTarget.open)} className="group min-w-0 rounded-[18px] border border-surface-border/60 bg-surface p-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-ink-secondary"><History size={17} className="shrink-0 text-emerald-300"/><span className="min-w-0 flex-1">Consultar versões anteriores e evoluções</span><ChevronDown size={16} className="shrink-0 group-open:rotate-180"/></summary>
      {historyOpen&&<div className="mt-2 space-y-4 border-t border-surface-border/50 pt-3">
        {historyRows.filter(delivery=>delivery.commit!==featured?.commit).map(delivery=><section key={delivery.commit} className="space-y-2"><h3 className="text-sm font-semibold text-ink-primary">Versão {delivery.version} · Entrega {delivery.build}</h3><p className="text-xs text-ink-muted">Publicada em {new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeZone:"America/Sao_Paulo"}).format(new Date(delivery.publishedAt))}</p><Benefits delivery={delivery} category={category}/></section>)}
        {history.phase==="loading"&&<p role="status" className="text-xs text-ink-muted">Consultando evoluções publicadas…</p>}
        {history.phase==="error"&&<button type="button" className="min-h-11 w-full rounded-xl border border-surface-border px-3 text-xs font-semibold text-amber-200" onClick={()=>void loadVaultReleaseHistoryXIX("retry")}>Não foi possível consultar o histórico. Tentar novamente.</button>}
        {history.phase==="ready"&&history.nextPage!==null&&<button type="button" className="min-h-11 w-full rounded-xl border border-surface-border px-3 text-xs font-semibold text-ink-secondary" onClick={()=>void loadVaultReleaseHistoryXIX("more")}>Carregar versões anteriores</button>}
        <p className="text-xs text-ink-muted">O histórico técnico completo permanece na central de atualizações.</p>
        <button type="button" onClick={()=>openVaultUpdateDestinationM117(router.push)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-surface-border px-3 text-xs font-semibold text-ink-secondary">Atualizações e histórico completo <ArrowUpRight size={16}/></button>
      </div>}
    </details>
    <button type="button" disabled={status==="checking"} onClick={()=>void checkVaultUpdates(true)} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-surface-border bg-surface text-xs font-semibold text-ink-secondary disabled:opacity-50"><RefreshCw size={16} className={status==="checking"?"animate-spin motion-reduce:animate-none":""}/>Verificar versão disponível</button>
  </section>;
}
