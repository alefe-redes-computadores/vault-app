"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Bell, ChevronDown, CircleHelp, Database, Heart, Search, Settings, Shield, Users } from "lucide-react";

const sections = [
  { id: "conta", label: "Conta e pessoas", terms: "perfil pessoa ativa", Icon: Users, tone: "text-ice" },
  { id: "cuidado", label: "Cuidado e inteligência", terms: "saúde brain mapa", Icon: Heart, tone: "text-coral" },
  { id: "cofre", label: "Cofre pessoal", terms: "ferramentas registros documentos", Icon: Shield, tone: "text-sky-300" },
  { id: "preferencias", label: "Preferências", terms: "notificações configuração categorias tema aparência biometria lembretes", Icon: Settings, tone: "text-violet-300" },
  { id: "dados", label: "Dados e nuvem", terms: "sincronização backup exportação privacidade recuperação diagnóstico", Icon: Database, tone: "text-emerald-300" },
  { id: "atualizacoes", label: "Atualizações", terms: "versão apk", Icon: Bell, tone: "text-amber-300" },
  { id: "ajuda", label: "Ajuda", terms: "suporte guias", Icon: CircleHelp, tone: "text-cyan-300" },
];

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
}

export function MoreArea({id, children, preview, accessibleLabel, defaultOpen = false}: {
  id: typeof sections[number]["id"]; children: ReactNode; preview: ReactNode; accessibleLabel?: string; defaultOpen?: boolean;
}) {
  const descriptor = sections.find(section => section.id === id);
  if (!descriptor) throw new Error("Seção de Mais inválida");
  const {label, Icon, tone} = descriptor;
  return <details id={`mais-${id}`} open={defaultOpen} aria-label={accessibleLabel} tabIndex={-1} data-vault-remember-r2={id === "preferencias" ? "preferences" : `area-${id}`}
    data-vault-default-open={defaultOpen ? "1" : "0"} className="group/area min-w-0 scroll-mt-24 rounded-[22px] border border-surface-border/60 bg-surface/50">
    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-[22px] px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
      <Icon size={20} className={`shrink-0 ${tone}`} aria-hidden="true"/>
      <span className="min-w-0 flex-1"><strong className="block text-sm text-ink-primary">{label}</strong><span className="block break-words text-xs text-ink-muted">{preview}</span></span>
      <ChevronDown size={18} className="shrink-0 text-ink-muted group-open/area:rotate-180" aria-hidden="true"/>
    </summary>
    <div className="min-w-0 space-y-3 border-t border-surface-border/40 p-2.5">{children}</div>
  </details>;
}

type MoreSearchTarget = { id: string; label: string; terms: string; area: string };
function readMoreTargets(): MoreSearchTarget[] {
  return Array.from(document.querySelectorAll<HTMLElement>("#mais-workspace [data-more-search][id]")).flatMap(target => {
    const area = target.closest<HTMLElement>('details[id^="mais-"], #mais-conta');
    const label = target.dataset.moreSearch;
    return area && label ? [{id:target.id, label, terms:target.dataset.moreTerms ?? "", area:area.id}] : [];
  });
}
function revealMoreTarget(id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  for (let node: HTMLElement | null = target; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) node.open = true;
  }
  if (target.tabIndex < 0 && !target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus({preventScroll:true});
  target.scrollIntoView({block:"start"});
}

export function MoreSectionIndex() {
  const [query, setQuery] = useState("");
  const [targets, setTargets] = useState<MoreSearchTarget[]>([]);
  useEffect(() => {
    if (!query.trim()) return;
    const root = document.getElementById("mais-workspace");
    if (!root) return;
    const update = () => {
      const next = readMoreTargets();
      setTargets(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next);
    };
    update();
    // The DOM is the authority for what the current profile can see.
    const observer = new MutationObserver(update);
    observer.observe(root, {childList:true, subtree:true});
    return () => observer.disconnect();
  }, [query]);
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  const groups = sections.filter(({label, terms}) => {
    const searchable = normalize(`${label} ${terms}`);
    return words.every(word => searchable.includes(word));
  });

  const matches = words.length ? targets.filter(({label, terms}) => {
    const searchable = normalize(`${label} ${terms}`);
    return words.every(word => searchable.includes(word));
  }) : [];
  const renderedActions = matches;
  const visible = !words.length || renderedActions.length ? [] : groups;
  return (
    <nav aria-label="Seções de Mais" className="space-y-2">
      <label className="flex min-h-14 items-center gap-3 rounded-2xl border border-surface-border bg-surface-raised px-4 focus-within:border-ice focus-within:ring-2 focus-within:ring-ice/20">
        <Search size={20} className="shrink-0 text-ink-muted" aria-hidden="true"/>
        <span className="sr-only">Buscar seção de Mais</span>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          placeholder="Buscar recurso ou seção" className="min-w-0 flex-1 bg-transparent text-base text-ink-primary outline-none"/>
      </label>
      {renderedActions.length > 0 && <ul aria-label="Recursos encontrados" className="grid gap-1.5">
        {renderedActions.map(target => {
          const area = sections.find(section => `mais-${section.id}` === target.area);
          const Icon = area?.Icon ?? Settings;
          return <li key={target.id}>
            <a href={`#${target.id}`} onClick={event => {
              if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              revealMoreTarget(target.id);
            }} className="flex min-h-12 items-center gap-2 rounded-xl border border-surface-border/65 px-2.5 text-sm text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
              <Icon size={17} className={`shrink-0 ${area?.tone ?? "text-ink-muted"}`} aria-hidden="true"/>
              <span className="min-w-0 break-words">
                <strong className="block text-xs">{target.label}</strong>
                {area && <span className="block text-[11px] text-ink-muted">{area.label}</span>}
              </span>
            </a>
          </li>;
        })}
      </ul>}
      {visible.length>0&&<ul className="flex flex-wrap gap-1.5">
        {visible.map(({id, label, Icon, tone}) => (
          <li key={id} className="min-w-0">
            <a href={`#mais-${id}`} onClick={() => {
              const area = document.getElementById(`mais-${id}`);
              if (area instanceof HTMLDetailsElement) area.open = true;
            }} className="flex min-h-11 items-center gap-2 rounded-xl border border-surface-border/60 px-2 text-xs text-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
              <Icon size={15} className={`shrink-0 ${tone}`} aria-hidden="true"/>
              {label}
            </a>
          </li>
        ))}
      </ul>}
      {words.length>0 && visible.length === 0 && renderedActions.length === 0 && <p role="status" className="px-2 text-sm text-ink-muted">Nenhuma seção encontrada.</p>}
    </nav>
  );
}
