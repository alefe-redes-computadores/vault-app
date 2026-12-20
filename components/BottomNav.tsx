// components/BottomNav.tsx
"use client";
import { getComposeOptions, getOptionColorClass, getIa20CreateAccent, type ComposeOption } from "@/lib/navigation/bottom-nav-compose";
import {groupExperienceCompose} from "@/lib/navigation/experience-compose-groups";
import { withReturnTarget } from "@/lib/navigation/return-context";
import { ia20ActiveRoot, ia20IsCareflowOverview } from "@/lib/navigation/ia20-root-navigation";
import { ia20P2HeaderOwnsCreate, ia20P3SuppressFallbackCompose } from "@/lib/navigation/ia20-p2-create";
// VAULT_INTELLIGENCE_NAV_CONTEXT_V65
// VAULT_BOTTOM_NAV_POLISH_V70
// VAULT_CONTEXTUAL_FAB_PATH_NORMALIZATION_V44: a rota é normalizada antes do catálogo M6.

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Home, LayoutGrid, Plus, Clock, BrainCircuit, HeartPulse } from "lucide-react";
import { useHapticFeedback } from "@/lib/haptics";
import { useState, useEffect, useRef } from "react";
import { registerOverlayCloseHandler } from "@/lib/navigation/overlay-stack";
import { motion, AnimatePresence } from "framer-motion";

interface NavItem {
  id: string;
  icon: typeof Home;
  label: string;
  path: string;
}

const navItems: NavItem[] = [
  { id: "home", icon: Home, label: "Início", path: "/" },
  { id: "hoje", icon: Clock, label: "Hoje", path: "/hoje" },
  { id: "saude", icon: HeartPulse, label: "Saúde", path: "/saude/minha-saude" },
  {
    id: "brain",
    icon: BrainCircuit,
    label: "Brain",
    path: "/inteligencia",
  },
  { id: "mais", icon: LayoutGrid, label: "Mais", path: "/mais" },
];

// VAULT M6: tabela de ações extraída; normalização continua na borda da navegação.

const ALLOWED_NAV_PATHS = [
  "/",
  "/hoje",
  "/documentos",
  "/saude/documentos",
  "/mais",
  "/recuperacao", // P0: security/recovery is an authenticated hub, not a form
  "/pessoas",
  "/cartoes",
  "/contas",
  "/vaults",
  "/senhas",
  "/favoritos",
  "/saude",
  "/saude/medicamentos",
  "/saude/medicos",
  "/saude/farmacias",
  "/saude/tratamentos",
  "/saude/retiradas",
  "/saude/fornecimento",
  "/saude/hospitais",
  "/saude/locais",
  "/saude/renovacao",
  "/saude/exames",
  "/saude/consultas",
  "/saude/cirurgias",
  "/saude/cids",
  "/saude/rede",
  "/saude/registros",
  "/saude/central-m144", // M148 P3: Central e area autenticada, barra inferior permanece
  "/ajuda", // R3: ajuda contextual mantem BottomNav e retorno a origem
  "/saude/mapa", // M150: mapa de descoberta mantém a barra global
  "/saude/careflow", // D3: hub intermediário, não formulário
  // M150 P2: explorações são destinos principais; apenas formulários escondem a barra.
  "/saude/minha-saude",
  "/inteligencia",
  "/inteligencia/alertas",
  "/inteligencia/evolucoes",
  "/saude/fenix", // IA 2.0 P4: perfil detalhado mantem barra de cinco abas
  "/saude/brain-v7",
  "/saude/visual-studio",
  "/saude/pharmalens",
  "/saude/supply-shield",
  "/saude/plano-seguranca",
  "/saude/registros/relatorio",
];

// VAULT_NORMALIZE_PATHNAME_V40
function normalizeNavPathname(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  const clean = pathname.split(/[?#]/, 1)[0] || "/";
  const route = clean.replace(/\/+$/, "") || "/";
  if (route === "/index.html") return "/";
  if (route === "/recuperacao/index.html") return "/recuperacao";
  if (route === "/hoje/index.html") return "/hoje";
  return route;
}

function shouldShowNav(
  pathname: string
): boolean {
  const normalizedPathname = normalizeNavPathname(pathname);
  if (
    normalizedPathname.includes("/novo") ||
    normalizedPathname.includes("/editar") ||
    normalizedPathname.includes("/nova")
  ) {
    return false;
  }

  // M153 P5: detalhes de leitura nao sao formularios; o menu e o Voltar
  // permanecem disponiveis sem alterar rotas nem pessoa ativa.
  const readOnlyClinicalDetails = /^\/saude\/(?:medicamentos|tratamentos|retiradas|renovacao|fornecimento|exames|consultas|cirurgias|medicos|farmacias|rede|cids|hospitais|locais)\/detalhes$/.test(normalizedPathname);
  const readOnlyDocumentDetails = /^\/(?:documentos|saude\/documentos)\/detalhes$/.test(normalizedPathname);
  return readOnlyClinicalDetails || readOnlyDocumentDetails || ia20IsCareflowOverview(normalizedPathname) || ALLOWED_NAV_PATHS.some(
    (path) => normalizedPathname === normalizeNavPathname(path)
  );
}

// VAULT M6: tons semânticos delegados a catálogo puro.

export function BottomNav() {
  const { trigger } =
    useHapticFeedback();

  const pathname = normalizeNavPathname(usePathname());

  const router =
    useRouter();

  const searchParams =
    useSearchParams();

  const [
    isComposeMenuOpen,
    setIsComposeMenuOpen,
  ] = useState(false);
  const [composeGroup,setComposeGroup]=useState<string|null>(null);
  const composeButtonRef = useRef<HTMLButtonElement>(null);
  const composeMenuRef = useRef<HTMLDivElement>(null);
  const homeFallbackRef = useRef<number | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const syncKeyboard = () => {
      const vv = window.visualViewport;
      setKeyboardOpen(vv ? window.innerHeight - vv.height > 140 : false);
    };
    syncKeyboard();
    window.visualViewport?.addEventListener("resize", syncKeyboard);
    return () => window.visualViewport?.removeEventListener("resize", syncKeyboard);
  }, []);
  // M53: the action sheet is a true keyboard-accessible dialog.
  useEffect(() => {
    if (!isComposeMenuOpen) {setComposeGroup(null);return;}
    const unregisterOverlay = registerOverlayCloseHandler(() => {
      setIsComposeMenuOpen(false);
      composeButtonRef.current?.focus();
    });
    const frame = requestAnimationFrame(() => {
      composeMenuRef.current?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setIsComposeMenuOpen(false);
      composeButtonRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      unregisterOverlay();
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isComposeMenuOpen]);

  // VAULT_BOTTOM_NAV_BIOMETRIC_V66
  // O Vault não possui mais lock biométrico global.
  // A barra inferior permanece disponível na navegação normal;
  // autenticação pertence exclusivamente às ações sensíveis.

  useEffect(() => {
    setIsComposeMenuOpen(false);
    // Qualquer transição de rota ou desmontagem cancela o fallback anterior.
    return () => {
      if (homeFallbackRef.current !== null) {
        window.clearTimeout(homeFallbackRef.current);
        homeFallbackRef.current = null;
      }
    };
  }, [pathname]);
  const handleNavigate = (
    path: string
  ) => {
    if (
      normalizeNavPathname(path) ===
      normalizeNavPathname(pathname)
    ) {
      setIsComposeMenuOpen(false);
      return;
    }

    setIsComposeMenuOpen(false);
    trigger("vibrate");
    // VAULT_HOME_NAV_FALLBACK_V37
    // A navegação normal continua sendo client-side e usando replace,
    // preservando o contrato V33.1 sem acumular histórico entre abas.
    router.replace(path);
// Em alguns WebViews/APKs o roteador pode, raramente, não concluir
    // a transição para a raiz. Só nesse caso fazemos um fallback real.
    // Não recarrega quando a navegação funcionou normalmente.
    if (path === "/" && typeof window !== "undefined") {
      const initialRoute = normalizeNavPathname(window.location.pathname);
      if (homeFallbackRef.current !== null) window.clearTimeout(homeFallbackRef.current);
      homeFallbackRef.current = window.setTimeout(() => {
        homeFallbackRef.current = null;
        // Só recarrega quando o router realmente não saiu da rota inicial.
        // Nunca tratar uma transição lenta de 450ms como travamento do app.
        if (
          document.visibilityState === "visible" &&
          initialRoute !== "/" &&
          normalizeNavPathname(window.location.pathname) === initialRoute
        ) {
          window.location.assign("/");
        }
      }, 5000);
    }
  };

  const isActive = (path: string) =>
    ia20ActiveRoot(pathname) !== null &&
    ia20ActiveRoot(pathname) === ia20ActiveRoot(path);

  const composeOptions =
    getComposeOptions(
      normalizeNavPathname(pathname),
      searchParams
    );

  // P2: 19 listas recebem CTA no cabecalho; o FAB sobrevive nos demais hubs.
  const showCompose =
    composeOptions.length > 0 && !ia20P2HeaderOwnsCreate(pathname, composeOptions.length, searchParams)
      && !ia20P3SuppressFallbackCompose(pathname);

  // IA 2.0: one existing destination shows its own icon/label; multiple actions open
  // the same accessible Compose sheet. Clinical forms still own data creation.
  const composeGroups=groupExperienceCompose(composeOptions);
  const visibleComposeOptions=composeGroups.length===1?composeOptions:composeGroups.find(group=>group.id===composeGroup)?.options??[];
  const ComposeIcon = composeOptions.length === 1 ? composeOptions[0].icon : Plus;
  const createTitle = composeOptions.length === 1 ? composeOptions[0].label : "Adicionar";
  const createAccent = getIa20CreateAccent(composeOptions.length === 1 ? composeOptions[0].id : "multi");
  const composeReturnTo = `${normalizeNavPathname(pathname)}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;

  // V31.2: a rota decide se a navegação existe.
  // A biometria apenas oculta visualmente a barra enquanto o lock estiver ativo.
  // R6: editor clínico com teclado tem foco exclusivo; barra reaparece na lista.
  const isFocusedClinicalEditor = /^\/saude\/careflow\/(?:exames|sintomas|pressao)\/?$/.test(pathname)
    && (searchParams.has("novo") || searchParams.has("plano") || searchParams.has("consulta"));
  if (!shouldShowNav(pathname) || isFocusedClinicalEditor) {
    return null;
  }

  const handleComposePress =
    () => {
      if (!showCompose) {
        return;
      }

      if (
        composeOptions.length === 1
      ) {
        trigger("success");

        router.push(
          withReturnTarget(composeOptions[0].path, composeReturnTo)
        );

        return;
      }

      trigger("vibrate");

      setIsComposeMenuOpen(
        (prev) => !prev
      );
    };

  const handleComposeOptionPress =
    (
      option: ComposeOption
    ) => {
      trigger("success");

      setIsComposeMenuOpen(
        false
      );

      router.push(
        withReturnTarget(option.path, composeReturnTo)
      );
    };
  const handleQuickComposePress = (option: ComposeOption) => {
    handleComposeOptionPress(option);
  };

  // IA 2.0: cinco raízes permanecem visíveis mesmo quando Compose está ativo.
  // O botão + é flutuante, acima da barra, e não oculta a aba Saúde.
  const composeInTodayNav = showCompose && normalizeNavPathname(pathname) === "/hoje";
  const gridClass = "grid-cols-5";

  // UX360 P0: um único Compose, integrado ao rodapé na Home, flutuante onde necessário.
  const renderComposeButton = (embedded: boolean) => (
    <button
                ref={composeButtonRef}
                type="button"
                onClick={handleComposePress}
                aria-haspopup={composeOptions.length > 1 ? "dialog" : undefined}
                aria-expanded={composeOptions.length > 1 ? isComposeMenuOpen : undefined}
                aria-label={
                  composeOptions.length >
                  1
                    ? "Adicionar"
                    : composeOptions[0]
                        .label
                }
                className={`${composeInTodayNav ? "relative z-10 size-11 !px-0" : embedded ? "relative z-10" : "absolute -top-12 right-2 z-10"} ${!embedded && !composeInTodayNav && keyboardOpen ? "pointer-events-none opacity-0" : ""} flex min-h-11 max-w-[min(55vw,190px)] items-center justify-center gap-2 rounded-full border px-3.5 py-2 text-xs font-bold shadow-lg shadow-black/35 ring-1 ring-white/10 transition-all duration-200 active:scale-95 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${createAccent}`}
              >
                <motion.div
                  animate={{
                    rotate:
                      isComposeMenuOpen
                        ? 45
                        : 0,
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 300,
                    damping: 20,
                  }}
                >
                  <ComposeIcon size={20} strokeWidth={2.4} aria-hidden="true"/>
                </motion.div>
                <span className={composeInTodayNav ? "sr-only" : "min-w-0 truncate"}>{createTitle}</span>
              </button>
  );

  return (
    <>
      <AnimatePresence>
        {isComposeMenuOpen &&
          showCompose && (
            <>
              <motion.div
                initial={{
                  opacity: 0,
                }}
                animate={{
                  opacity: 1,
                }}
                exit={{
                  opacity: 0,
                }}
                transition={{
                  duration: 0.15,
                }}
                onClick={() =>
                  setIsComposeMenuOpen(
                    false
                  )
                }
                className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
                aria-hidden="true"
              />

              <motion.div
                initial={{
                  opacity: 0,
                  y: 30,
                  scale: 0.95,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: 1,
                }}
                exit={{
                  opacity: 0,
                  y: 20,
                  scale: 0.95,
                }}
                transition={{
                  type: "spring",
                  damping: 25,
                  stiffness: 300,
                }}
                ref={composeMenuRef}
                role="dialog"
                aria-modal="true"
                aria-label="Adicionar novo registro"
                onKeyDown={(event) => {
                  if (event.key !== "Tab") return;
                  const actions = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
                  const first = actions[0], last = actions[actions.length - 1];
                  if (!first || !last) return;
                  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
                  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
                }}
                className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom,0px))] left-4 right-4 z-50 mx-auto max-w-sm overflow-hidden rounded-[24px] border border-surface-border/80 bg-surface/95 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-xl"
              >
                <div className="flex items-center justify-between px-4 pb-1 pt-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-ink-muted">
                    Adicionar novo
                  </p>
                  <button type="button" aria-label="Fechar opções de criação" onClick={()=>{setIsComposeMenuOpen(false);composeButtonRef.current?.focus();}} className="min-h-11 px-3 text-xs font-semibold text-ink-muted focus-visible:outline">Fechar</button>
                </div>

                <div className="scrollbar-hide max-h-[min(65dvh,550px)] overflow-y-auto overscroll-contain px-3 pb-4 pt-1">
                  {composeGroups.length>1&&composeGroup===null&&composeOptions.length>0&&(
                    <div className="mb-3" data-vault-quick-actions>
                      <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wide text-ink-muted">Ações rápidas</p>
                      <div className="grid grid-cols-2 gap-2">
                        {composeOptions.slice(0,4).map(option=>{
                          const Icon=option.icon;
                          const colorClass=getOptionColorClass(option.id);
                          return <button key={`quick-${option.id}`} type="button" onClick={()=>handleQuickComposePress(option)} className="flex min-h-12 items-center gap-2.5 rounded-xl border border-surface-border/40 bg-surface-raised/40 p-2.5 text-left transition-all hover:bg-surface-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 active:scale-95"><div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${colorClass}`}><Icon size={15}/></div><span className="line-clamp-2 text-[11px] font-medium leading-tight text-ink-primary">{option.label}</span></button>;
                        })}
                      </div>
                    </div>
                  )}
                  {composeGroups.length>1&&<div className="mb-2.5 flex flex-wrap gap-1.5" aria-label="Categorias de criação">{composeGroups.map(group=><button key={group.id} type="button" aria-expanded={composeGroup===group.id} aria-controls="vault-compose-destinations" onClick={()=>setComposeGroup(current=>current===group.id?null:group.id)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300 ${composeGroup===group.id?"border-emerald-400/40 bg-emerald-400/12 text-emerald-200":"border-surface-border bg-surface-raised/60 text-ink-muted hover:text-ink-primary"}`}><span>{group.label}</span><span className="text-[10px] opacity-75">{group.options.length} {group.options.length===1?"destino":"destinos"}</span></button>)}</div>}
                  <div id="vault-compose-destinations" className="grid grid-cols-2 gap-2">
                    {visibleComposeOptions.map(
                      (
                        option
                      ) => {
                        const Icon =
                          option.icon;

                        const colorClass =
                          getOptionColorClass(
                            option.id
                          );

                        return (
                          <button
                            key={
                              option.id
                            }
                            type="button"
                            onClick={() =>
                              handleComposeOptionPress(
                                option
                              )
                            }
                            className="flex min-h-12 items-center gap-2.5 rounded-xl border border-surface-border/40 bg-surface-raised/40 p-2.5 text-left transition-all hover:bg-surface-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400 active:scale-95"
                          >
                            <div
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${colorClass}`}
                            >
                              <Icon
                                size={
                                  15
                                }
                              />
                            </div>

                            <span className="line-clamp-2 text-[11px] font-medium leading-tight text-ink-primary">
                              {
                                option.label
                              }
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>
                </div>
              </motion.div>
            </>
          )}
      </AnimatePresence>
      <nav
        aria-label="Navegação principal"
        className="vault-bottom-nav fixed inset-x-0 bottom-0 z-50 bg-surface transition-opacity visible opacity-100"
      >
        <div className="border-t border-surface-border/40 bg-surface/95 px-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pt-1 backdrop-blur-xl">
          {showCompose && pathname === "/" && (
            <div data-vault-home-compose className="absolute bottom-full right-2 mb-1 flex max-w-[min(55vw,190px)] justify-end pointer-events-none [&>button]:pointer-events-auto">
              {renderComposeButton(true)}
            </div>
          )}
          <div
            className={`relative mx-auto grid max-w-md ${composeInTodayNav ? "grid-cols-6" : gridClass} items-end justify-items-center`}
          >
            {navItems.map(
              (
                item
              ) => {
                const Icon =
                  item.icon;

                const active =
                  isActive(
                    item.path
                  );

                return (
                  <button
                    key={
                      item.id
                    }
                    type="button"
                    onClick={() =>
                      handleNavigate(
                        item.path
                      )
                    }
                    aria-current={active ? "page" : undefined}
                    aria-label={item.label}
                    className={`
                      relative isolate flex min-h-11 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-xl px-0.5 min-[360px]:px-2 py-1 transition-all duration-200 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300 motion-reduce:transition-none
                      ${
                        active
                          ? item.id === "brain" ? "text-violet-300" : "text-ink-primary"
                          : "text-ink-muted/85 hover:text-ink-primary"
                      }
                    `}
                  >
                    {active && (
                      <motion.div
                        className={`pointer-events-none absolute inset-x-2 bottom-0 h-0.5 rounded-full ${item.id === "brain" ? "bg-violet-400/75" : "bg-emerald-400/70"}`}
                        transition={{
                          type: "spring",
                          stiffness: 320,
                          damping: 28,
                        }}
                      />
                    )}

                    <div className="relative z-[1] flex flex-col items-center gap-1">
                      <Icon
                        size={
                          22
                        }
                        strokeWidth={
                          active
                            ? 2.4
                            : 2
                        }
                      />

                      <span
                        className={`text-[9px] min-[360px]:text-[10px] font-medium ${
                          active
                            ? item.id === "brain" ? "text-violet-300" : "text-ink-primary"
                            : "text-ink-muted/85"
                        }`}
                      >
                        {
                          item.label
                        }
                      </span>
                    </div>
                  </button>
                );
              }
            )}

            {showCompose && pathname !== "/" && renderComposeButton(false)}
          </div>
        </div>
      </nav>
    </>
  );
}
