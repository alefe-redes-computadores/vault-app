"use client";
import {VaultSearchField} from "@/components/ui/VaultSearchField";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { createPortal } from "react-dom";
import { Activity, ArrowUpRight, BrainCircuit, CalendarDays, CalendarCheck, ChevronRight, FileText, HeartPulse, Hospital, KeyRound, LockKeyhole, Pill, Search, SearchX, ShieldCheck, SlidersHorizontal, Store, User, X, CreditCard, FlaskConical, Globe, Settings, Bell, Database, HardDrive, Palette, Fingerprint } from "lucide-react";
import { VaultBrainVoiceInput } from "@/components/health-intelligence/VaultBrainVoiceInput";
import { usePrivacyMode } from "@/hooks/usePrivacyMode";
import { buildVaultSearchIndex,queryVaultSearchIndex,parseVaultBrainCommand,searchVaultBrainCommands,VAULT_SEARCH_SCOPE,type VaultSearchScope,type VaultBrainCommandData,type VaultBrainCommandItem } from "@/lib/health-intelligence/vault-brain-commands";

import { EmptyState } from "@/components/EmptyState";
import { FilterSheet } from "@/components/ui/FilterSheet";
import { Button } from "@/components/ui/Button";
import { TreatmentIdentityIconR03 } from "@/components/saude/TreatmentIdentityR03";
import { VaultEntityAvatar } from "@/components/ui/VaultEntityAvatar";
import {requestVaultContextSearch} from "@/lib/navigation/vault-context-search";
import {withReturnTarget} from "@/lib/navigation/return-context";
import {useHapticFeedback} from "@/lib/haptics";
import {useModalGuard} from "@/hooks/useModalGuard";
import {useAndroidModalViewport} from "@/hooks/useAndroidModalViewport";

type SearchFilter={label:string;kinds?:VaultBrainCommandItem["kind"][];categoryGroups?:string[]};
const globalFilters:SearchFilter[] = [
  { label: "Todos", kinds: undefined },
  { label: "Pessoas", kinds: ["person"] },
  { label: "Documentos", kinds: ["document"] },
  { label: "Medicamentos", kinds: ["medication"] },
  { label: "Tratamentos", kinds: ["treatment"] },
  { label: "Consultas", kinds: ["appointment"] },
  { label: "Rede de saúde", kinds: ["provider"] },
  { label: "Exames", kinds: ["exam"] },
  { label: "Receitas", kinds: ["prescription"] },
  { label: "Registros", kinds: ["record","cid","dose"] },
  { label: "Cirurgias e retiradas", kinds: ["surgery","withdrawal"] },
  { label: "Fornecimento", kinds: ["supply"] },
  { label: "Brain", kinds: ["brain"] },
  { label: "Configurações", kinds: ["navigate"] },
  { label: "Pessoal e financeiro", kinds: ["card", "vault"] },
];

const contextualFilters:Partial<Record<VaultSearchScope,SearchFilter[]>>={
 medications:[{label:"Todas"},{label:"Medicamentos",kinds:["medication"]},{label:"Receitas",kinds:["prescription"]},{label:"Documentos",kinds:["document"]},{label:"Relacionados",kinds:["provider","withdrawal","record"]}],
 more:[{label:"Todos"},{label:"Preferências",categoryGroups:["Preferências"]},{label:"Gerenciamento",categoryGroups:["Gerenciamento"]}],
 today:[{label:"Todos"},{label:"Agenda",kinds:["appointment","exam","surgery","withdrawal"]},{label:"Registros",kinds:["record","dose"]},{label:"Doses",kinds:["dose"]}],
 documents:[{label:"Todos"},{label:"Documentos",kinds:["document"]},{label:"Receitas",categoryGroups:["Receitas"]},{label:"Laudos",categoryGroups:["Laudos"]}],
 treatments:[{label:"Todos"},{label:"Tratamentos",kinds:["treatment"]},{label:"Medicamentos",kinds:["medication"]},{label:"Documentos",kinds:["document"]}],
 appointments:[{label:"Todas"},{label:"Consultas",kinds:["appointment"]},{label:"Profissionais e locais",kinds:["provider"]},{label:"Documentos",kinds:["document"]}],
 exams:[{label:"Todos"},{label:"Exames",kinds:["exam"]},{label:"Documentos",kinds:["document"]}],
 brain:[{label:"Todas"},{label:"Observações",kinds:["brain"]}],
 renewals:[{label:"Todas"},{label:"Receitas",kinds:["prescription","document"]}],
 conditions:[{label:"Todos"},{label:"Diagnósticos",kinds:["cid"]}],
 timeline:[{label:"Todos"},{label:"Consultas",kinds:["appointment"]},{label:"Exames",kinds:["exam"]},{label:"Registros",kinds:["record","cid"]},{label:"Cirurgias",kinds:["surgery"]},{label:"Doses",kinds:["dose"]},{label:"Tratamentos",kinds:["treatment"]},{label:"Receitas",kinds:["prescription"]},{label:"Retiradas",kinds:["withdrawal"]}],
 providers:[{label:"Todos"},{label:"Rede",kinds:["provider"]}],
 doctors:[{label:"Todos"},{label:"Médicos",kinds:["provider"]}],
 pharmacies:[{label:"Todas"},{label:"Farmácias",kinds:["provider"]}],
 hospitals:[{label:"Todos"},{label:"Hospitais",kinds:["provider"]}],
 careLocations:[{label:"Todos"},{label:"Locais",kinds:["provider"]}],
 cards:[{label:"Todos"},{label:"Cartões",kinds:["card"]}],
 accounts:[{label:"Todas"},{label:"Contas",kinds:["card"]}],
 withdrawals:[{label:"Todas"},{label:"Retiradas",kinds:["withdrawal"]}],
 surgeries:[{label:"Todas"},{label:"Cirurgias",kinds:["surgery"]}],
 records:[{label:"Todos"},{label:"Registros",kinds:["record"]}],
 supply:[{label:"Todos"},{label:"Fornecimento",kinds:["supply"]}],
 vaults:[{label:"Todos"},{label:"Cofres",kinds:["vault"]}],
};
export type VaultSearchContinuation={query:string;expanded:boolean;filter:number;contextFilter:number;resultScroll:number};
export type VaultSearchSession={origin:string;initialScope:VaultSearchScope;personLabel?:string;initial?:VaultSearchContinuation;loading?:boolean;loadError?:boolean;onApplyLocal?:(query:string)=>void;onClose:()=>void;onNavigate:(href:string,state:VaultSearchContinuation)=>void};

function resultIdentity(item: VaultBrainCommandItem) {
  if(item.categoryGroup==="Preferências"||item.categoryGroup==="Gerenciamento"){
    if(item.id==="navigate:more:preferencias")return {Icon:Palette,label:item.categoryGroup,tone:"text-violet-300"};
    if(item.id==="navigate:more:notificacoes")return {Icon:Bell,label:item.categoryGroup,tone:"text-emerald-300"};
    if(item.id==="navigate:more:seguranca")return {Icon:Fingerprint,label:item.categoryGroup,tone:"text-sky-300"};
    if(item.id==="navigate:more:dados")return {Icon:Database,label:item.categoryGroup,tone:"text-sky-300"};
    if(item.id==="navigate:more:backup")return {Icon:HardDrive,label:item.categoryGroup,tone:"text-amber-300"};
    return {Icon:Settings,label:item.categoryGroup,tone:"text-violet-300"};
  }
  if(item.kind==="person")return {Icon:User,label:"Pessoa",tone:"text-ice"};
  if(item.kind==="dose")return {Icon:Pill,label:"Registro de dose",tone:"text-amber-300"};
  if(item.kind==="cid"||item.kind==="record")return {Icon:Activity,label:item.kind==="cid"?"Diagnóstico":"Registro",tone:"text-sky-300"};
  if (item.href.startsWith("/inteligencia")) return { Icon: BrainCircuit, label: "VAULT Brain", tone: "text-violet-300" };
  if (item.href.startsWith("/hoje")) return { Icon: CalendarDays, label: "Rotina", tone: "text-emerald-300" };
  if (item.href.startsWith("/saude/farmacias") || item.id.startsWith("provider:farmacia:")) return { Icon: Store, label: "Farmácia", tone: "text-emerald-300" };
  if (item.id.startsWith("provider:medico:")) return { Icon: CalendarCheck, label: "Médico", tone: "text-sky-300" };
  if (item.kind === "treatment") return { Icon: Activity, label: "Tratamento", tone: "text-emerald-300" };
  if (item.kind === "appointment") return { Icon: CalendarCheck, label: "Consulta", tone: "text-sky-300" };
  if (item.kind === "exam") return { Icon: FlaskConical, label: "Exame", tone: "text-cyan-300" };
  if (item.kind === "medication" || item.href.startsWith("/saude/medicamentos")) return { Icon: Pill, label: "Medicamento", tone: "text-amber-300" };
  if (item.kind === "provider") return { Icon: Hospital, label: "Rede de saúde", tone: "text-emerald-300" };
  if (item.kind === "credential") return { Icon: KeyRound, label: "Pessoal", tone: "text-ink-secondary" };
  if (item.kind === "card") return { Icon: CreditCard, label: "Financeiro", tone: "text-emerald-300" };
  if (item.kind === "vault") return { Icon: LockKeyhole, label: "Cofre", tone: "text-ink-secondary" };
  if (item.kind === "surgery" || item.kind === "withdrawal" || item.kind === "supply") return { Icon: HeartPulse, label: item.kind === "surgery" ? "Cirurgia" : item.kind === "withdrawal" ? "Retirada" : "Fornecimento", tone: item.kind === "surgery" ? "text-rose-300" : "text-emerald-300" };
  return { Icon: FileText, label: item.kind === "prescription" ? "Receita" : item.kind === "document" ? "Documento" : item.section ?? "Saúde", tone: "text-ink-primary" };
}

/** M44: one discreet entry in the Home header; no second floating assistant. */
export function VaultBrainCommand({ data,session }: { data: VaultBrainCommandData;session?:VaultSearchSession }) {
  const router = useRouter();
  const {trigger:triggerHaptic}=useHapticFeedback();
  const { isPrivate } = usePrivacyMode();
  const [openedScope, setOpenedScope] = useState<string | null>(null);
  const scope = JSON.stringify([data.userId, data.personId]);
  const open = Boolean(session)||openedScope === scope;
  const initialScope=session?.initialScope??"global";
  const [expanded,setExpanded]=useState(session?.initial?.expanded??false);
  const searchScope=expanded?"global":initialScope;
  const filters=searchScope==="global"?globalFilters:contextualFilters[searchScope]??[{label:"Todos"}];
  const contextFilter=useRef(session?.initial?.contextFilter??0);
  const resultsRef=useRef<HTMLDivElement>(null);
  const dialogRef=useRef<HTMLElement>(null);
  useModalGuard({open,dialogRef,onClose:()=>close()});
  const {layerStyle,keyboardOpen}=useAndroidModalViewport(open);
  const setOpen = (value: boolean) => setOpenedScope(value ? scope : null);
  const [query, setQuery] = useState(session?.initial?.query??"");
  const [filter, setFilter] = useState(session?.initial?.filter??0);
  const [limit,setLimit]=useState(18);
  const [draftFilter, setDraftFilter] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query);
  const queryBusy = deferredQuery !== query;
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Load private metadata only while the search is open; never access encrypted fields.
  const personalSnapshot = useLiveQuery(async () => {
    if (!open || !data.userId || !data.personId || isPrivate || !["global","finance","cards","accounts","vaults"].includes(searchScope)) return null;
    const userId=data.userId, personId=data.personId;
    const [bankCards,vaults]=await Promise.all([
      db.bankCards.where("[user_id+person_id]").equals([userId,personId]).toArray(),
      db.vaults.where("person_id").equals(personId).toArray(),
    ]);
    return {userId,personId,bankCards,vaults:vaults.filter(v=>v.user_id===userId&&v.person_id===personId)};
  }, [open,data.userId,data.personId,searchScope,isPrivate]);
  const personsSnapshot = useLiveQuery(async () => {
    if (!open || !data.userId || searchScope !== "global") return null;
    const rows = await db.persons.where("user_id").equals(data.userId).toArray();
    return { userId: data.userId, rows: rows.filter((p) => p.user_id === data.userId && p.id && p.name) };
  }, [open, data.userId, searchScope]);
  const hospitalsSnapshot = useLiveQuery(async () => {
    if (!open || !data.userId || searchScope !== "global") return null;
    const rows = await db.hospitais.where("user_id").equals(data.userId).toArray();
    return { userId: data.userId, rows: rows.filter((h) => h.user_id === data.userId && h.id && h.nome) };
  }, [open, data.userId, searchScope]);
  const indexedPersons = data.persons ?? (personsSnapshot && personsSnapshot.userId === data.userId ? personsSnapshot.rows : []);
  const indexedHospitals = data.hospitals && data.hospitals.length > 0
    ? data.hospitals
    : (hospitalsSnapshot && hospitalsSnapshot.userId === data.userId ? hospitalsSnapshot.rows : []);
  const privateReady = Boolean(!isPrivate && open && personalSnapshot && personalSnapshot.userId === data.userId && personalSnapshot.personId === data.personId);
  const searchData=useMemo<VaultBrainCommandData>(()=>({
    ...data,persons:indexedPersons,hospitals:indexedHospitals,credentials:[],bankCards:privateReady?personalSnapshot!.bankCards:[],vaults:privateReady?personalSnapshot!.vaults:[],
  }),[data.userId,data.personId,indexedPersons,indexedHospitals,data.medications,data.documents,data.treatments,data.appointments,data.exams,data.renewals,data.withdrawals,data.surgeries,data.doctors,data.pharmacies,data.careLocations,data.supplyProcesses,data.healthRecords,data.conditions,data.brainObservations,data.timelineDoses,data.documentedMedicationTerms,privateReady,personalSnapshot]);
  const index=useMemo(()=>open?buildVaultSearchIndex(searchData):null,[open,searchData]);
  const resultSet=useMemo(()=>{
    if(!index||!open)return {items:[],total:0};
    const kinds=filters[filter]?.kinds;
    const categoryGroups=filters[filter]?.categoryGroups;
    if(searchScope==="global"&&filter===0){
      const intent=parseVaultBrainCommand(deferredQuery);
      if(!deferredQuery.trim()||intent.kind!=="search"){
        const items=searchVaultBrainCommands(deferredQuery,searchData,undefined,{index});
        return {items,total:items.length};
      }
      return queryVaultSearchIndex(index,intent.term,searchScope,kinds,limit,categoryGroups);
    }
    return queryVaultSearchIndex(index,deferredQuery,searchScope,kinds,limit,categoryGroups);
  },[index,open,filter,deferredQuery,searchScope,limit,searchData]);
  const results=resultSet.items;
  const searchTitle=VAULT_SEARCH_SCOPE[searchScope].title;
  const toggleScope=()=>{
    triggerHaptic("light");
    if(expanded){setExpanded(false);setFilter(contextFilter.current);}else{contextFilter.current=filter;setExpanded(true);setFilter(0);}
    setFiltersOpen(false);setLimit(18);setSelected(0);
    requestAnimationFrame(()=>inputRef.current?.focus({preventScroll:true}));
  };

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus({preventScroll:true});
      if(session?.initial&&resultsRef.current)resultsRef.current.scrollTop=session.initial.resultScroll;
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);
  useEffect(() => {setSelected(0);setLimit(18);}, [query, filter, searchScope]);

  // Identity change closes the dialog and discards even a partially dictated command.
  useEffect(() => {
    if(session)return;
    setOpenedScope(null); setQuery(""); setSelected(0); setFilter(0); setFiltersOpen(false);
  }, [data.userId, data.personId]);

  function close() {
    if(session){session.onClose();return;}
    setOpen(false);
    setQuery("");
    setFilter(0);
    setFiltersOpen(false);
    setSelected(0);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }
  function navigate(href: string) {
    // Hrefs come exclusively from a fixed local route catalog or encoded record IDs.
    if (!href.startsWith("/") || href.startsWith("//") || href.includes("\\")) return;
    setOpen(false);
    setQuery("");
    setFilter(0);
    setFiltersOpen(false);
    setSelected(0);
    if(session){
      const state={query,expanded,filter,contextFilter:contextFilter.current,resultScroll:resultsRef.current?.scrollTop??0};
      session.onNavigate(href,state);
      // Native fragment navigation fires More's existing disclosure contract.
      if(href.startsWith("/mais#")&&window.location.pathname.replace(/\/$/,"")==="/mais")window.location.hash=href.slice(href.indexOf("#"));
      else router.push(href.startsWith("/mais#")?href:withReturnTarget(href,session.origin));
    }else router.push(href);
  }

  return <>
    {!session&&<button ref={triggerRef} type="button" onClick={() => {triggerHaptic("light");if(!requestVaultContextSearch())setOpen(true);}}
      aria-label="Buscar no VAULT" aria-haspopup="dialog" aria-expanded={open}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-surface-border/50 bg-surface text-ink-secondary transition-colors motion-reduce:transition-none hover:border-violet-300/40 hover:text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
      <Search size={17} aria-hidden="true" />
    </button>}
    {open && typeof document !== "undefined" && createPortal(<div data-keyboard-open={keyboardOpen?"true":"false"} style={layerStyle} className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/75 px-3 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-[max(env(safe-area-inset-top),1rem)] backdrop-blur-sm"
      role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="vault-brain-command-title"
        className="w-full max-w-lg overflow-hidden rounded-[26px] border border-violet-300/25 bg-void shadow-2xl shadow-black/60">
        <div className="flex items-center justify-between border-b border-surface-border/50 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2 text-violet-200">
            <Search size={21} aria-hidden="true" />
            <h2 id="vault-brain-command-title" className="text-xl font-medium tracking-tight text-ink-primary">{searchTitle}</h2>
          </div>
          <button type="button" onClick={close} aria-label="Fechar busca" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-muted hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><X size={18}/></button>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <VaultSearchField inputRef={inputRef}
              aria-label="Pesquisar ou escrever um comando"
              placeholder={searchScope==="global"?"Buscar no seu espaço…":"Buscar em "+VAULT_SEARCH_SCOPE[searchScope].label+"…"}

              value={query} maxLength={160} onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
                else if (e.key === "ArrowDown") { e.preventDefault(); setSelected(i => Math.max(0, Math.min(i + 1, results.length - 1))); }
                else if (e.key === "ArrowUp") { e.preventDefault(); setSelected(i => Math.max(0, i - 1)); }
                else if (e.key === "Enter" && !queryBusy && results[selected]) { e.preventDefault(); navigate(results[selected].href); }
              }}/>
          <VaultBrainVoiceInput key={`${data.userId ?? ""}:${data.personId ?? ""}`} onTranscript={text => {
            setQuery(text);
            setSelected(0);
            requestAnimationFrame(() => inputRef.current?.focus());
          }} />
          <button type="button" aria-label="Filtros da busca" onClick={() => { setDraftFilter(filter); setFiltersOpen(true); }}
            className="grid size-11 place-items-center rounded-xl border border-surface-border bg-surface-raised text-ink-secondary focus-visible:outline focus-visible:outline-ice">
            <SlidersHorizontal size={18} aria-hidden="true" />
          </button>
        </div>
        <p className="flex items-center gap-2 px-4 text-xs text-ink-muted"><ShieldCheck size={14} aria-hidden="true" />{session?.personLabel&&!isPrivate?session.personLabel:"Pesquisa no contexto da pessoa selecionada"}</p>
        {initialScope!=="global"&&<div className="px-4 pt-2"><span className={`rounded-full border px-3 py-1 text-xs ${searchScope==="brain"?"border-violet-300/25 bg-violet-300/10 text-violet-200":"border-surface-border bg-surface-raised text-ink-secondary"}`}>Escopo: {VAULT_SEARCH_SCOPE[searchScope].label}</span></div>}
        {query&&<div className="flex justify-end px-4"><button type="button" onClick={()=>{setQuery("");setSelected(0);inputRef.current?.focus({preventScroll:true});}} className="min-h-11 rounded-xl px-3 text-xs text-ink-secondary">Limpar consulta</button></div>}
        <div className="flex gap-2 overflow-x-auto px-4 py-3" role="group" aria-label="Categorias da busca">
          {filters.map(({label}, index) => <button key={label} type="button" aria-pressed={filter === index}
            onClick={() => setFilter(index)} className="min-h-11 shrink-0 rounded-full border border-surface-border bg-surface px-3 text-xs text-ink-secondary aria-pressed:border-emerald-300/40 aria-pressed:bg-emerald-300/10 aria-pressed:text-emerald-300">{label}</button>)}
        </div>
        <div ref={resultsRef} className="max-h-[min(48dvh,420px)] overflow-y-auto overscroll-contain px-4 pb-3" aria-busy={queryBusy||session?.loading}>
          <p role="status" className="mb-2 flex justify-between text-xs text-ink-muted">
            <span>{query.trim() || filter ? "Resultados" : "Comandos"}</span>
            <span>{queryBusy||session?.loading ? "Atualizando…" : query.trim() || filter ? `${resultSet.total} ${resultSet.total===1?"resultado":"resultados"}` : "Acessos rápidos"}</span>
          </p>
          {session?.loadError&&<p role="alert" className="mb-2 rounded-xl border border-amber-300/25 p-2 text-xs text-amber-200">Não foi possível consultar os registros locais. A busca pode estar incompleta.</p>}
          {results.length ? <ul className="space-y-2" aria-label="Resultados da busca">
            {results.map((item, index) => {
              const { Icon, label, tone } = resultIdentity(item);
              const shortcut = item.kind === "navigate" || item.kind === "prepare";
              const masked = isPrivate && (item.kind === "credential" || item.kind === "card" || item.kind === "vault");
              const EndIcon = shortcut ? ArrowUpRight : ChevronRight;
              return <li key={item.id} data-vault-search-result-id={item.id} className="overflow-hidden rounded-2xl border border-surface-border bg-surface">
                <button type="button" disabled={queryBusy} onMouseEnter={() => setSelected(index)} onClick={() => navigate(item.href)}
                  className={`flex min-h-16 w-full items-center gap-3 px-3 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${selected === index ? "bg-surface-raised" : "hover:bg-surface-raised"}`}>
                  {item.entity ? (
                    <VaultEntityAvatar entity={item.entity} size="md" />
                  ) : (
                    <span className={`grid size-10 shrink-0 place-items-center rounded-xl bg-surface-raised ${tone}`} aria-hidden="true">
                      {item.treatment ? <TreatmentIdentityIconR03 entity={item.treatment} size={20} /> : <Icon size={20} />}
                    </span>
                  )}
                  <span className="min-w-0 flex-1 break-words">
                    {(!shortcut||item.categoryLabel) && <span className={`block text-xs ${tone}`}>{item.categoryLabel ?? label}</span>}
                    <strong className="block text-sm font-medium text-ink-primary">{masked ? "Item protegido" : item.title}</strong>
                    <span className="block text-xs text-ink-muted">{masked ? "Informação oculta no modo privado" : item.detail}</span>
                    {item.relatedTreatment && <span className="block text-xs text-ink-muted">Vinculado ao tratamento {item.relatedTreatment}</span>}
                  </span>
                  <EndIcon size={17} className="shrink-0 text-ink-muted" aria-hidden="true" />
                </button>
              </li>;
            })}
          </ul> : !queryBusy && !session?.loading && !session?.loadError && <EmptyState compact variant="no-results" icon={SearchX} title="Nenhum resultado"
            description={searchScope==="global"?"Tente outro termo ou revise os filtros selecionados.":"Nenhum registro neste contexto. Experimente outro termo ou amplie a busca."} actionLabel="Limpar busca e filtros"
            onAction={() => { setQuery(""); setFilter(0); inputRef.current?.focus(); }} />}
          {resultSet.total>results.length&&limit<100&&<button type="button" className="mt-2 min-h-11 w-full rounded-xl border border-surface-border text-xs text-ink-secondary" onClick={()=>setLimit(n=>Math.min(100,n+18))}>Mostrar mais resultados</button>}
        </div>
        {initialScope!=="global"&&<div className="border-t border-surface-border/45 p-3 space-y-2">
          {!expanded&&session?.onApplyLocal&&<button type="button" onClick={()=>session.onApplyLocal?.(query)} className="min-h-11 w-full rounded-xl border border-surface-border px-3 text-xs font-semibold text-ink-secondary">Filtrar nesta lista</button>}
          <button type="button" onClick={toggleScope} className="flex min-h-12 w-full items-center gap-3 rounded-2xl border border-emerald-300/30 bg-emerald-300/[.07] px-3 text-left text-emerald-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300">
          <Globe size={18} className="shrink-0" aria-hidden="true"/><span className="min-w-0 flex-1"><strong className="block text-sm font-semibold">{expanded?"Voltar a "+VAULT_SEARCH_SCOPE[initialScope].label:"Pesquisar em todo o VAULT"}</strong><span className="block text-xs text-ink-muted">{expanded?"Retomar a pesquisa contextual":"Ampliar para todas as áreas autorizadas"}</span></span><ChevronRight size={16} className="shrink-0" aria-hidden="true"/>
        </button></div>}
        <p className="flex items-center gap-2 border-t border-surface-border/45 px-4 py-3 text-xs text-ink-muted"><LockKeyhole size={14} aria-hidden="true" />Busca local e privada. Credenciais e segredos não são indexados.</p>
      </section>
    </div>, document.body)}
    {open && filtersOpen && <FilterSheet onClose={() => setFiltersOpen(false)} onClear={() => setDraftFilter(0)}
      onApply={() => { setFilter(draftFilter); setFiltersOpen(false); }}>
      <fieldset><legend className="mb-2 text-sm font-medium">Categoria</legend>
        <div className="flex flex-wrap gap-2">{filters.map(({ label }, index) =>
          <Button key={label} variant={draftFilter === index ? "primary" : "secondary"} aria-pressed={draftFilter === index}
            onClick={() => setDraftFilter(index)}>{label}</Button>)}</div>
      </fieldset>
    </FilterSheet>}
  </>;
}
