"use client";
import {VaultSearchField} from "@/components/ui/VaultSearchField";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Bell, ChevronRight, CircleHelp, Database, Heart, Search, Settings, Shield, Users, UserRound, HardDrive, Fingerprint, Wrench } from "lucide-react";

const sections = [
  { id: "minha-conta", label: "Minha conta", terms: "perfil informações pessoais sair", Icon: UserRound, tone: "text-ice" },
  { id: "pessoas", label: "Pessoas", terms: "perfil pessoa ativa gerenciar vinculados", Icon: Users, tone: "text-ice", href: "/pessoas" },
  { id: "cuidado", label: "Cuidado e inteligência", terms: "saúde brain mapa", Icon: Heart, tone: "text-coral" },
  { id: "cofre", label: "Cofre pessoal", terms: "ferramentas registros documentos", Icon: Shield, tone: "text-sky-300" },
  { id: "preferencias", label: "Aparência e experiência", terms: "preferências configuração tema aparência personalização densidade", Icon: Settings, tone: "text-violet-300" },
  { id: "notificacoes", label: "Notificações e lembretes", terms: "comunicações preferências alarmes categorias permissões", Icon: Bell, tone: "text-emerald-300" },
  { id: "seguranca", label: "Segurança e privacidade", terms: "biometria proteção digital autenticação", Icon: Fingerprint, tone: "text-sky-300" },
  { id: "dados", label: "Dados e sincronização", terms: "sincronização exportação estado fila diagnóstico", Icon: Database, tone: "text-emerald-300" },
  { id: "backup", label: "Backup e recuperação", terms: "proteção cópia restaurar segurança", Icon: HardDrive, tone: "text-sky-300", href: "/recuperacao" },
  { id: "atualizacoes", label: "Atualizações", terms: "versão apk", Icon: Bell, tone: "text-amber-300" },
  { id: "ajuda", label: "Ajuda e guias", terms: "suporte guias", Icon: CircleHelp, tone: "text-cyan-300" },
  { id: "avancadas", label: "Ferramentas avançadas", terms: "diagnóstico manutenção logs limpeza", Icon: Wrench, tone: "text-ink-muted" },
];

function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR");
}

export function MoreRouteEntry({id,preview,onNavigate}: {id: "pessoas" | "backup";preview: ReactNode;onNavigate:()=>void}) {
  const descriptor = sections.find(section => section.id === id);
  if (!descriptor?.href) throw Error("Destino de Mais inválido");
  const {label,Icon,tone,href}=descriptor;
  return <article id={`mais-destino-${id}`} data-more-route={href} className="min-w-0">
    <a id={`mais-recurso-${id}`} data-more-search={label} data-more-terms={descriptor.terms} href={href} onClick={event=>{
      if(event.button!==0||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.defaultPrevented)return;
      event.preventDefault();onNavigate();
    }} data-more-entry className="flex min-h-14 items-center gap-3 rounded-[18px] border border-surface-border/60 bg-surface px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-raised"><Icon size={20} className={tone} aria-hidden="true"/></span>
      <span className="min-w-0 flex-1"><strong className="block text-sm text-ink-primary">{label}</strong><span className="block break-words text-xs text-ink-muted">{preview}</span></span>
      <ChevronRight size={18} className="shrink-0 text-ink-muted" aria-hidden="true"/>
    </a>
  </article>;
}

export function MoreArea({id, children, preview, accessibleLabel, defaultOpen = false,onLeave}: {
  id: typeof sections[number]["id"]; children: ReactNode; preview: ReactNode; accessibleLabel?: string; defaultOpen?: boolean; onLeave?:()=>void;
}) {
  const descriptor = sections.find(section => section.id === id);
  const regionRef = useRef<HTMLDetailsElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const destination = `mais-destino-${id}`;

  const leaveRef=useRef(onLeave);leaveRef.current=onLeave;
  const previousOpen = useRef<boolean | undefined>(undefined);
  const entryRef = useRef<HTMLAnchorElement>(null);
  const entryScroll = useRef<number | undefined>(undefined);
  const openDestination = useCallback(() => {
    const region = regionRef.current;
    if (!region) return;
    previousOpen.current ??= region.open;
    // Explicit navigation must win over the scoped disclosure memory.
    region.dataset.vaultContextOpen = "1";
    region.parentElement?.setAttribute("data-more-active", "true");
    region.open = true;
  }, []);

  useEffect(() => {
    const reveal = () => {
      const region = regionRef.current;
      if (!region) return;
      if (window.location.hash === `#${destination}`) {
        openDestination();
        headingRef.current?.focus({ preventScroll: true });
      } else {
        region.parentElement?.removeAttribute("data-more-active");
        if (previousOpen.current === undefined) return;
        const wasOpen = previousOpen.current;
        previousOpen.current = undefined;
        leaveRef.current?.();
        region.querySelectorAll<HTMLDetailsElement>("details[data-more-close-on-leave]").forEach(detail=>{detail.open=false;});
        if (window.location.hash === "" || window.location.hash === "#mais-workspace") {
          entryRef.current?.focus({ preventScroll: true });
          if (entryScroll.current !== undefined) window.scrollTo(0, entryScroll.current);
        }
        entryScroll.current = undefined;
        delete region.dataset.vaultContextOpen;
        region.open = wasOpen;
      }
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [destination, openDestination]);

  if (!descriptor) throw new Error("Seção de Mais inválida");
  const {label, Icon, tone} = descriptor;
  return (
    <article id={destination} data-more-destination className="group/destination min-w-0 scroll-mt-24">
      <a ref={entryRef} data-more-entry href={`#${destination}`} onClick={event => {
        if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        entryScroll.current = window.scrollY;
        // Open before native fragment navigation so its content is ready.
        openDestination();
      }}
        className="flex min-h-14 items-center gap-3 rounded-[18px] border border-surface-border/60 bg-surface px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice group-target/destination:hidden">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-raised"><Icon size={20} className={tone} aria-hidden="true" /></span>
        <span className="min-w-0 flex-1"><strong className="block text-sm text-ink-primary">{label}</strong><span className="block break-words text-xs text-ink-muted">{preview}</span></span>
        <ChevronRight size={18} className="shrink-0 text-ink-muted" aria-hidden="true" />
      </a>
      <header data-more-header className="mb-3 hidden flex-wrap items-center gap-3 group-target/destination:flex">
        <a href="#mais-workspace" aria-label="Voltar para Mais"
          className="grid size-11 place-items-center rounded-xl border border-surface-border focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
          <ArrowLeft size={18} aria-hidden="true" />
        </a>
        <h2 ref={headingRef} tabIndex={-1} className="font-display text-xl font-semibold text-ink-primary">{label}</h2>
      </header>
      <details ref={regionRef} id={`mais-${id}`} open={defaultOpen} aria-label={accessibleLabel ?? label}
        tabIndex={-1} data-vault-remember-r2={id === "preferencias" ? "preferences" : `area-${id}`}
        data-vault-default-open={defaultOpen ? "1" : "0"}
        className="hidden min-w-0 scroll-mt-24 open:block group-target/destination:block">
        <summary className="sr-only">{label}</summary>
        <div className="min-w-0 space-y-3 rounded-[18px] border border-surface-border/60 bg-surface p-3">{children}</div>
      </details>
    </article>
  );
}

type MoreSearchTarget = { id: string; label: string; terms: string; area: string; href?: string };
function readMoreTargets(): MoreSearchTarget[] {
  return Array.from(document.querySelectorAll<HTMLElement>("#mais-workspace [data-more-search][id]")).flatMap(target => {
    const route = target.closest<HTMLElement>("[data-more-route]");
    const area = target.closest<HTMLElement>("[data-more-destination]")?.querySelector<HTMLElement>(":scope > details") ?? target.closest<HTMLElement>("#mais-conta");
    const label = target.dataset.moreSearch;
    const areaId = area?.id ?? route?.id.replace("mais-destino-","mais-");
    return areaId && label ? [{id:target.id, label, terms:target.dataset.moreTerms ?? "", area:areaId, ...(route?.dataset.moreRoute ? {href:route.dataset.moreRoute} : {})}] : [];
  });
}
export function revealMoreTarget(id: string, contextual = false) {
  const target = document.getElementById(id);
  if (!target) return;
  for (let node: HTMLElement | null = target; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) {
      if (contextual) node.dataset.vaultContextOpen = "1";
      node.open = true;
    }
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
  }, [Boolean(query.trim())]);
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  const groups = sections.filter(({id,label, terms}) => {
    if (!targets.some(target=>target.area===`mais-${id}`)) return false;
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
      <VaultSearchField aria-label="Buscar seção de Mais" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Buscar configuração ou recurso"/>
      {renderedActions.length > 0 && <ul aria-label="Recursos encontrados" className="grid gap-1.5">
        {renderedActions.map(target => {
          const area = sections.find(section => `mais-${section.id}` === target.area);
          const Icon = area?.Icon ?? Settings;
          return <li key={target.id}>
            <a href={target.href ?? `#${target.id}`} onClick={event => {
              if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              if(target.href){document.getElementById(target.id)?.click();return;}
              revealMoreTarget(target.id);
            }} className="flex min-h-12 items-center gap-2 rounded-xl border border-surface-border/65 px-2.5 text-sm text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
              <Icon size={17} className={`shrink-0 ${area?.tone ?? "text-ink-muted"}`} aria-hidden="true"/>
              <span className="min-w-0 break-words">
                <strong className="block text-xs">{target.label}</strong>
                {area && area.label!==target.label && <span className="block text-[11px] text-ink-muted">{area.label}</span>}
              </span>
            </a>
          </li>;
        })}
      </ul>}
      {visible.length>0&&<ul className="flex flex-wrap gap-1.5">
        {visible.map(({id, label, Icon, tone,href}) => (
          <li key={id} className="min-w-0">
            <a href={href ?? `#mais-destino-${id}`} className="flex min-h-11 items-center gap-2 rounded-xl border border-surface-border/60 px-2 text-xs text-ink-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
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
