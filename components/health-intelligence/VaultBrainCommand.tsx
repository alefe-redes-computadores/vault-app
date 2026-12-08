"use client";
import {VaultSearchField} from "@/components/ui/VaultSearchField";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { createPortal } from "react-dom";
import { Activity, ArrowUpRight, BrainCircuit, CalendarDays, CalendarCheck, ChevronRight, FileText, HeartPulse, Hospital, KeyRound, LockKeyhole, Pill, Search, SearchX, ShieldCheck, SlidersHorizontal, Store, X, CreditCard, FlaskConical } from "lucide-react";
import { VaultBrainVoiceInput } from "@/components/health-intelligence/VaultBrainVoiceInput";
import { usePrivacyMode } from "@/hooks/usePrivacyMode";
import { searchVaultBrainCommands, type VaultBrainCommandData, type VaultBrainCommandItem } from "@/lib/health-intelligence/vault-brain-commands";

import { EmptyState } from "@/components/EmptyState";
import { FilterSheet } from "@/components/ui/FilterSheet";
import { Button } from "@/components/ui/Button";
import { TreatmentIdentityIconR03 } from "@/components/saude/TreatmentIdentityR03";

const filters: { label: string; kinds?: VaultBrainCommandItem["kind"][] }[] = [
  { label: "Todos", kinds: undefined },
  { label: "Documentos", kinds: ["document"] },
  { label: "Medicamentos", kinds: ["medication"] },
  { label: "Tratamentos", kinds: ["treatment"] },
  { label: "Consultas", kinds: ["appointment"] },
  { label: "Rede de saúde", kinds: ["provider"] },
  { label: "Pessoal e financeiro", kinds: ["credential", "card", "vault"] },
];

function resultIdentity(item: VaultBrainCommandItem) {
  if (item.href.startsWith("/inteligencia")) return { Icon: BrainCircuit, label: "VAULT Brain", tone: "text-violet-300" };
  if (item.href.startsWith("/hoje")) return { Icon: CalendarDays, label: "Rotina", tone: "text-emerald-300" };
  if (item.href.startsWith("/saude/farmacias")) return { Icon: Store, label: "Farmácia", tone: "text-emerald-300" };
  if (item.kind === "treatment") return { Icon: Activity, label: "Tratamento", tone: "text-violet-300" };
  if (item.kind === "appointment") return { Icon: CalendarCheck, label: "Consulta", tone: "text-sky-300" };
  if (item.kind === "exam") return { Icon: FlaskConical, label: "Exame", tone: "text-ice" };
  if (item.kind === "medication" || item.href.startsWith("/saude/medicamentos")) return { Icon: Pill, label: "Medicamento", tone: "text-ice" };
  if (item.kind === "provider") return { Icon: Hospital, label: "Rede de saúde", tone: "text-ice" };
  if (item.kind === "credential") return { Icon: KeyRound, label: "Pessoal", tone: "text-violet-300" };
  if (item.kind === "card") return { Icon: CreditCard, label: "Financeiro", tone: "text-emerald-300" };
  if (item.kind === "vault") return { Icon: LockKeyhole, label: "Cofre", tone: "text-ice" };
  if (item.kind === "surgery" || item.kind === "withdrawal" || item.kind === "supply") return { Icon: HeartPulse, label: item.kind === "surgery" ? "Cirurgia" : item.kind === "withdrawal" ? "Retirada" : "Fornecimento", tone: "text-coral" };
  return { Icon: FileText, label: item.kind === "prescription" ? "Receita" : item.kind === "document" ? "Documento" : item.section ?? "Saúde", tone: "text-ice" };
}

/** M44: one discreet entry in the Home header; no second floating assistant. */
export function VaultBrainCommand({ data }: { data: VaultBrainCommandData }) {
  const router = useRouter();
  const { isPrivate } = usePrivacyMode();
  const [openedScope, setOpenedScope] = useState<string | null>(null);
  const scope = JSON.stringify([data.userId, data.personId]);
  const open = openedScope === scope;
  const setOpen = (value: boolean) => setOpenedScope(value ? scope : null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState(0);
  const [draftFilter, setDraftFilter] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query);
  const queryBusy = deferredQuery !== query;
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Load private metadata only while the search is open; never access encrypted fields.
  const personalSnapshot = useLiveQuery(async () => {
    if (!open || !data.userId || !data.personId) return null;
    const userId=data.userId, personId=data.personId;
    const [credentials,bankCards,vaults]=await Promise.all([
      db.credentials.where("[user_id+person_id]").equals([userId,personId]).toArray(),
      db.bankCards.where("[user_id+person_id]").equals([userId,personId]).toArray(),
      db.vaults.where("person_id").equals(personId).toArray(),
    ]);
    return {userId,personId,credentials,bankCards,vaults:vaults.filter(v=>v.user_id===userId&&v.person_id===personId)};
  }, [open,data.userId,data.personId]);
  const privateReady = Boolean(open && personalSnapshot && personalSnapshot.userId === data.userId && personalSnapshot.personId === data.personId);
  const results = useMemo(() => open ? searchVaultBrainCommands(deferredQuery, {
    ...data,
    credentials: privateReady ? personalSnapshot!.credentials : [],
    bankCards: privateReady ? personalSnapshot!.bankCards : [],
    vaults: privateReady ? personalSnapshot!.vaults : [],
  }, filters[filter].kinds).filter(item => filter === 0 || filters[filter].kinds?.includes(item.kind)) : [], [
    open, filter, deferredQuery, data.userId, data.personId, data.medications, data.documents,
    data.treatments, data.appointments, data.exams, data.renewals,
    data.withdrawals, data.surgeries, data.doctors, data.pharmacies,
    data.hospitals, data.careLocations, data.supplyProcesses, personalSnapshot, privateReady,
  ]);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);
  useEffect(() => setSelected(0), [query, filter]);
  // Identity change closes the dialog and discards even a partially dictated command.
  useEffect(() => {
    setOpenedScope(null); setQuery(""); setSelected(0); setFilter(0); setFiltersOpen(false);
  }, [data.userId, data.personId]);

  function close() {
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
    router.push(href);
  }

  return <>
    <button ref={triggerRef} type="button" onClick={() => setOpen(true)}
      aria-label="Buscar no VAULT" aria-haspopup="dialog" aria-expanded={open}
      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-surface-border/50 bg-surface text-ink-secondary transition-colors motion-reduce:transition-none hover:border-violet-300/40 hover:text-violet-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
      <Search size={17} aria-hidden="true" />
    </button>
    {open && typeof document !== "undefined" && createPortal(<div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/75 px-3 pb-[max(env(safe-area-inset-bottom),1.5rem)] pt-[max(env(safe-area-inset-top),1rem)] backdrop-blur-sm"
      role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="vault-brain-command-title"
        onKeyDown={e => {
          if (e.key === "Escape") { e.preventDefault(); close(); }
          if (e.key !== "Tab") return;
          const focusables = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'));
          const first = focusables[0]; const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first && last) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last && first) { e.preventDefault(); first.focus(); }
        }}
        className="w-full max-w-lg overflow-hidden rounded-[26px] border border-violet-300/25 bg-void shadow-2xl shadow-black/60">
        <div className="flex items-center justify-between border-b border-surface-border/50 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2 text-violet-200">
            <Search size={21} aria-hidden="true" />
            <h2 id="vault-brain-command-title" className="text-xl font-medium tracking-tight text-ink-primary">Buscar no VAULT</h2>
          </div>
          <button type="button" onClick={close} aria-label="Fechar busca" className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-ink-muted hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><X size={18}/></button>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <VaultSearchField inputRef={inputRef}
              aria-label="Pesquisar ou escrever um comando"
              placeholder="Buscar no seu espaço…"

              value={query} maxLength={160} onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Escape") { e.preventDefault(); close(); }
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
        <p className="flex items-center gap-2 px-4 text-xs text-ink-muted"><ShieldCheck size={14} aria-hidden="true" />Pesquisa no contexto da pessoa ativa</p>
        <div className="flex gap-2 overflow-x-auto px-4 py-3" role="group" aria-label="Categorias da busca">
          {filters.map(({label}, index) => <button key={label} type="button" aria-pressed={filter === index}
            onClick={() => setFilter(index)} className="min-h-11 shrink-0 rounded-full border border-surface-border bg-surface px-3 text-xs text-ink-secondary aria-pressed:border-emerald-300/40 aria-pressed:bg-emerald-300/10 aria-pressed:text-emerald-300">{label}</button>)}
        </div>
        <div className="max-h-[min(52dvh,420px)] overflow-y-auto overscroll-contain px-4 pb-3" aria-busy={queryBusy}>
          <p role="status" className="mb-2 flex justify-between text-xs text-ink-muted">
            <span>{query.trim() || filter ? "Resultados" : "Comandos"}</span>
            <span>{queryBusy ? "Atualizando…" : query.trim() || filter ? `${results.length} na lista` : "Acessos rápidos"}</span>
          </p>
          {results.length ? <ul className="divide-y divide-surface-border/60 overflow-hidden rounded-2xl border border-surface-border bg-surface" aria-label="Resultados da busca">
            {results.map((item, index) => {
              const { Icon, label, tone } = resultIdentity(item);
              const shortcut = item.kind === "navigate" || item.kind === "prepare";
              const masked = isPrivate && (item.kind === "credential" || item.kind === "card" || item.kind === "vault");
              const EndIcon = shortcut ? ArrowUpRight : ChevronRight;
              return <li key={item.id}>
                <button type="button" disabled={queryBusy} onMouseEnter={() => setSelected(index)} onClick={() => navigate(item.href)}
                  className={`flex min-h-16 w-full items-center gap-3 px-3 py-3 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${selected === index ? "bg-surface-raised" : "hover:bg-surface-raised"}`}>
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl bg-surface-raised ${tone}`} aria-hidden="true">
                    {item.treatment ? <TreatmentIdentityIconR03 entity={item.treatment} size={20} /> : <Icon size={20} />}
                  </span>
                  <span className="min-w-0 flex-1 break-words">
                    {!shortcut && <span className={`block text-xs ${tone}`}>{item.categoryLabel ?? label}</span>}
                    <strong className="block text-sm font-medium text-ink-primary">{masked ? "Item protegido" : item.title}</strong>
                    <span className="block text-xs text-ink-muted">{masked ? "Informação oculta no modo privado" : item.detail}</span>
                    {item.relatedTreatment && <span className="block text-xs text-ink-muted">Vinculado ao tratamento {item.relatedTreatment}</span>}
                  </span>
                  <EndIcon size={17} className="shrink-0 text-ink-muted" aria-hidden="true" />
                </button>
              </li>;
            })}
          </ul> : !queryBusy && <EmptyState compact variant="no-results" icon={SearchX} title="Nenhum resultado"
            description="Tente outro termo ou revise os filtros selecionados." actionLabel="Limpar busca e filtros"
            onAction={() => { setQuery(""); setFilter(0); inputRef.current?.focus(); }} />}
        </div>
        <p className="flex items-center gap-2 border-t border-surface-border/45 px-4 py-3 text-xs text-ink-muted"><LockKeyhole size={14} aria-hidden="true" />Informações secretas não são pesquisadas.</p>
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
