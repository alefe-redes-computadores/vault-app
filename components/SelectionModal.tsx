"use client";

import { useState, useMemo, useEffect, useLayoutEffect, useRef } from "react";
import { useModalGuard,getTopVaultModalElement } from "@/hooks/useModalGuard";
import { filterSelectionItems } from "@/lib/forms/selection-search";
import { motion, AnimatePresence } from "framer-motion";
import { X, Plus, Loader2, Search, Check, Layers } from "lucide-react";
import { Input } from "./ui/Input";
import { Button } from "./ui/Button";
import { useHapticFeedback } from "@/lib/haptics";

export interface SelectionTab {
  id: string;
  label: string;
  activeColor?: string; // Ex: 'bg-coral text-void'
  inactiveColor?: string; // Ex: 'text-ink-muted border-surface-border'
}

interface SelectionModalProps<T> {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (item: T) => void;
  items: T[];
  title: string;
  placeholder?: string;
  searchable?: boolean;
  renderItem: (item: T) => React.ReactNode;
  getItemId: (item: T) => string;
  getItemLabel: (item: T) => string;
  
  // 🔥 NOVO: Suporte a Abas Categorizadas
  tabs?: SelectionTab[];
  activeTab?: string;
  onTabChange?: (tabId: string) => void;

  // 🔥 NOVO: Suporte a Cadastro-Relâmpago Inline (Opcional)
  enableQuickCreate?: boolean;
  quickCreatePlaceholder?: string;
  onQuickCreate?: (name: string, currentTabId?: string) => Promise<T | string | void>;
  
  onCreateNew?: () => void;
  createNewLabel?: string;
  loading?: boolean;
  notice?: string;
  /** Explicit owner/form context of quick-create callers. */
  scopeKey?: string;
}

export function SelectionModal<T>({
  isOpen,
  onClose,
  onSelect,
  items,
  title,
  placeholder = "Buscar...",
  searchable = true,
  renderItem,
  getItemId,
  getItemLabel,
  tabs,
  activeTab,
  onTabChange,
  enableQuickCreate = false,
  quickCreatePlaceholder = "Digite o nome completo...",
  onQuickCreate,
  onCreateNew,
  createNewLabel = "Criar novo",
  loading = false,
  notice,
  scopeKey = "unscoped",
}: SelectionModalProps<T>) {
  const { trigger } = useHapticFeedback();
  const dialogRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  type Lifetime={open:boolean;scope:string;tab:string|undefined};
  const lifeRef=useRef<Lifetime|null>({open:isOpen,scope:scopeKey,tab:activeTab});
  const quickSubmitLock=useRef(new Map<string,symbol>());
  const [,setQuickRevision]=useState(0);
  useLayoutEffect(()=>{
    const life={open:isOpen,scope:scopeKey,tab:activeTab};
    lifeRef.current=life;
    return()=>{if(lifeRef.current===life)lifeRef.current=null;};
  },[isOpen,scopeKey,activeTab]);
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(24);
  const [quickCreateError, setQuickCreateError] = useState("");
  
  // Estados do Cadastro-Relâmpago Inline
  const [isCreatingMode, setIsCreatingMode] = useState(false);
  const [quickName, setQuickName] = useState("");
  const isSubmittingQuick=quickSubmitLock.current.has(scopeKey);
  const previousScope=useRef(scopeKey);

  useModalGuard({ open: isOpen, dialogRef, onClose, canDismiss: !(isSubmittingQuick&&isCreatingMode) });

  useEffect(() => {
    const changed=previousScope.current!==scopeKey;
    previousScope.current=scopeKey;
    if (!isOpen||changed) {
      setSearchQuery("");
      setIsCreatingMode(false);
      setQuickName("");
      setQuickCreateError("");
    }
  }, [isOpen,scopeKey]);

  useEffect(() => {
    if (!isOpen || isCreatingMode || !searchable) return;
    const frame = window.requestAnimationFrame(() => {if(getTopVaultModalElement()===dialogRef.current)searchInputRef.current?.focus({ preventScroll: true });});
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, isCreatingMode, searchable]);

  useEffect(() => { setVisibleCount(24); }, [searchQuery, activeTab, isOpen]);

  const filteredItems = useMemo(
    () => filterSelectionItems(items, searchable ? searchQuery : "", getItemLabel),
    [items, getItemLabel, searchQuery, searchable]
  );
  const visibleItems = useMemo(() => filteredItems.slice(0, visibleCount), [filteredItems, visibleCount]);

  const handleSelect = (item: T) => {
    trigger("vibrate");
    onSelect(item);
    onClose();
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const life=lifeRef.current;
    if (!quickName.trim() || !onQuickCreate || quickSubmitLock.current.has(scopeKey) || !life?.open || life.scope!==scopeKey || life.tab!==activeTab) return;
    const token=Symbol();
    const current=()=>lifeRef.current===life&&life.open;
    quickSubmitLock.current.set(scopeKey,token);
    setQuickCreateError("");
    setQuickRevision(n=>n+1);
    trigger("vibrate");

    try {
      // Passa a aba ativa para o criador saber QUAL tipo de item está criando
      const createdItem = await onQuickCreate(quickName.trim(), activeTab);
      // A persisted result belongs to its original repository scope, not a
      // newly opened form. Its live list will reconcile it; never delete it.
      if(!current())return;
      if (createdItem && typeof createdItem !== "string") {
        onSelect(createdItem as T);
      }
      onClose();
    } catch {
      // Remain in the form and preserve what the person typed for retry.
      if(current())setQuickCreateError("Não foi possível salvar. Confira os dados e tente novamente.");
    } finally {
      if(quickSubmitLock.current.get(scopeKey)===token)quickSubmitLock.current.delete(scopeKey);
      if(lifeRef.current)setQuickRevision(n=>n+1);
    }
  };

  const handleCreateNew = () => {
    if(quickSubmitLock.current.has(scopeKey))return;
    trigger("vibrate");
    if (enableQuickCreate && onQuickCreate) {
      setQuickCreateError("");
      setIsCreatingMode(true);
    } else {
      onCreateNew?.();
    }
  };

  const handleTabClick = (tabId: string) => {
    trigger("vibrate");
    if (onTabChange) onTabChange(tabId);
  };

  const handleBackdropClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!(isSubmittingQuick&&isCreatingMode) && event.target === event.currentTarget) {
      onClose();
    }
  };

  const activeTabConfig = tabs?.find(t => t.id === activeTab);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={handleBackdropClick}
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex max-h-[min(90dvh,800px)] w-full max-w-md flex-col overflow-hidden rounded-[28px] border border-surface-border/60 bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-vault"
            onMouseDown={(event) => {
              event.stopPropagation();
            }}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] uppercase tracking-[0.22em] text-ink-faint">
                  Seleção
                </p>
                <h3 className="mt-1 font-display text-lg font-semibold text-ink-primary">
                  {isCreatingMode ? `Cadastrar novo` : title}
                </h3>
              </div>

              <button
                type="button"
                onClick={onClose}
                disabled={isSubmittingQuick&&isCreatingMode}
                aria-label="Fechar modal"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink-primary"
              >
                <X size={18} />
              </button>
            </div>

            {notice&&<p role="status" className="mb-3 rounded-xl border border-surface-border/60 p-2.5 text-xs text-ink-muted">{notice}</p>}
            {isSubmittingQuick&&!isCreatingMode&&<p role="status" className="mb-2 text-xs text-ink-muted">Um cadastro anterior está em andamento. Confira as opções quando concluir.</p>}
            {/* FLUXO DINÂMICO: Modo de Criação Rápida */}
            {isCreatingMode ? (
              <form onSubmit={handleQuickSubmit} className="space-y-4 py-2">
                {tabs && activeTabConfig && (
                  <div className="flex items-center gap-2 rounded-xl bg-surface-raised p-3 border border-surface-border/50">
                    <Layers size={16} className="text-ink-muted" />
                    <p className="text-xs font-medium text-ink-muted">Salvando na categoria:</p>
                    <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${activeTabConfig.activeColor || 'bg-ice text-void'}`}>
                      {activeTabConfig.label}
                    </span>
                  </div>
                )}

                <div>
                  <Input
                    label="Nome / Descrição Principal"
                    placeholder={quickCreatePlaceholder}
                    value={quickName}
                    onChange={(e) => { setQuickName(e.target.value); setQuickCreateError(""); }}
                    error={quickCreateError || undefined}
                    autoFocus
                    className="w-full"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    fullWidth
                    onClick={() => {
                      setIsCreatingMode(false);
                      setQuickName("");
                      setQuickCreateError("");
                    }}
                    disabled={isSubmittingQuick}
                  >
                    Voltar
                  </Button>
                  <Button
                    type="submit"
                    fullWidth
                    disabled={!quickName.trim() || isSubmittingQuick}
                    className="flex items-center justify-center gap-2"
                  >
                    {isSubmittingQuick ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      <>
                        <Check size={16} />
                        Salvar e Selecionar
                      </>
                    )}
                  </Button>
                </div>
              </form>
            ) : (
              <>
                {/* 🔥 RENDERIZAÇÃO DAS ABAS (TABS) */}
                {tabs && tabs.length > 0 && (
                  <div className="mb-4 flex gap-2 overflow-x-auto pb-1 hide-scrollbar">
                    {tabs.map((tab) => {
                      const isActive = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => handleTabClick(tab.id)}
                          className={`whitespace-nowrap rounded-full px-4 py-2.5 text-xs font-bold transition-all border ${
                            isActive
                              ? tab.activeColor || "bg-ice text-void border-transparent"
                              : tab.inactiveColor || "bg-surface-raised text-ink-muted border-surface-border/50 hover:border-ice/30"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {searchable && <div className="relative mb-4">
                  <Search
                    size={16}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
                  />
                  <Input
                    ref={searchInputRef}
                    aria-label={`Buscar em ${title}`}
                    placeholder={placeholder}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={`w-full pl-9 ${searchQuery ? "pr-12" : ""}`}
                  />
                  {searchQuery ? <button type="button" aria-label="Limpar busca" onClick={() => { setSearchQuery(""); searchInputRef.current?.focus(); }} className="absolute right-1 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-xl text-ink-muted hover:text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"><X size={15}/></button> : null}
                </div>}

                <p className="mb-2 text-[11px] text-ink-muted" role="status" aria-live="polite">{loading ? "Carregando opções…" : `${filteredItems.length} opç${filteredItems.length === 1 ? "ão encontrada" : "ões encontradas"}`}</p>
                <div className="min-h-[120px] flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1">
                  {loading ? (
                    <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                      <Loader2 size={24} className="animate-spin text-ice" />
                      <p className="mt-3 text-sm text-ink-muted">
                        Carregando itens...
                      </p>
                    </div>
                  ) : filteredItems.length === 0 ? (
                    <div className="rounded-[24px] border border-surface-border/50 bg-surface-raised px-5 py-10 text-center">
                      <p className="font-display text-base font-semibold text-ink-primary">
                        Nenhum item encontrado
                      </p>
                      <p className="mt-1 text-sm text-ink-muted">
                        Tente outro termo de busca ou cadastre um novo agora.
                      </p>

                      {(onCreateNew || enableQuickCreate) && (
                        <button
                          type="button"
                          disabled={isSubmittingQuick}
                          onClick={handleCreateNew}
                          className="mt-4 inline-flex items-center gap-2 rounded-full bg-ice/12 px-4 py-2 text-sm font-medium text-ice transition-all active:scale-95 hover:bg-ice/16"
                        >
                          <Plus size={16} />
                          {createNewLabel}
                        </button>
                      )}
                    </div>
                  ) : (
                    visibleItems.map((item) => (
                      <button
                        key={getItemId(item)}
                        type="button"
                        onClick={() => handleSelect(item)}
                        className="w-full rounded-[22px] border border-surface-border/50 bg-surface-raised p-3 text-left transition-all active:scale-[0.985] hover:border-ice/20 hover:bg-surface-border/50"
                      >
                        {renderItem(item)}
                      </button>
                    ))
                  )}
                  {!loading && visibleItems.length < filteredItems.length ? <button type="button" onClick={() => setVisibleCount(previous => previous + 24)} className="flex min-h-11 w-full items-center justify-center rounded-xl border border-surface-border/60 bg-surface-raised px-3 py-2 text-xs font-semibold text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice" aria-label={`Mostrar mais opções, ${filteredItems.length - visibleItems.length} restantes`}>Ver mais opções ({filteredItems.length - visibleItems.length})</button> : null}
                </div>

                {(onCreateNew || enableQuickCreate) && filteredItems.length > 0 && (
                  <div className="mt-4 border-t border-surface-border/50 pt-4">
                    <Button
                      type="button"
                      disabled={isSubmittingQuick}
                      variant="secondary"
                      fullWidth
                      onClick={handleCreateNew}
                      className="flex items-center justify-center gap-2"
                    >
                      <Plus size={16} />
                      {createNewLabel}
                    </Button>
                  </div>
                )}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
