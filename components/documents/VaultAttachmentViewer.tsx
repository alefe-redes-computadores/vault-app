"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  RotateCcw,
  Share2,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useModalGuard } from "@/hooks/useModalGuard";
import { useAndroidModalViewport } from "@/hooks/useAndroidModalViewport";
import { deliverAttachmentFile, type DeliveryOutcome, type DeliveryPhase } from "@/lib/documents/attachment-delivery";
import { loadPdfDocumentFromBytes, renderPdfPageToCanvas } from "@/lib/documents/pdf-canvas-renderer";
import { isGenericAttachmentName } from "@/lib/health-documents/attachment-presentation-names";
import { useToast } from "@/components/ToastProvider";

export interface VaultViewerItem {
  id: string;
  label: string;
  filename: string;
  url: string;
  mimeType?: string;
}

function isPdfItem(item: VaultViewerItem): boolean {
  if (item.mimeType?.toLowerCase().includes("pdf")) return true;
  if (/\.pdf(?:[?#]|$)/i.test(item.filename) || /\.pdf(?:[?#]|$)/i.test(item.url)) return true;
  return false;
}

export function VaultAttachmentViewer({
  open,
  items,
  initialIndex = 0,
  onClose,
}: {
  open: boolean;
  items: readonly VaultViewerItem[];
  initialIndex?: number;
  onClose: () => void;
}) {
  const [portalReady, setPortalReady] = useState(false);
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(1);
  const [pdfReadyVersion, setPdfReadyVersion] = useState(0);
  const [resolvedImageUrl, setResolvedImageUrl] = useState<string | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<"download" | "share" | null>(null);
  const [deliveryPhase, setDeliveryPhase] = useState<DeliveryPhase | null>(null);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [downloadedOutcomes, setDownloadedOutcomes] = useState<Record<string, DeliveryOutcome>>({});
  const [confirmExternal, setConfirmExternal] = useState(false);
  const pdfDocRef = useRef<Awaited<ReturnType<typeof loadPdfDocumentFromBytes>> | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    setPortalReady(true);
  }, []);

  useEffect(() => {
    if (open) {
      setIndex(Math.min(Math.max(0, initialIndex), Math.max(0, items.length - 1)));
      setZoom(1);
      setPageNum(1);
      setErrorMsg(null);
      setDeliveryError(null);
      setDeliveryPhase(null);
      setConfirmExternal(false);
    }
  }, [open, initialIndex, items.length]);

  useModalGuard({ open: open && portalReady, dialogRef, layerRef, onClose });
  const { layerStyle } = useAndroidModalViewport(open && portalReady);

  const current = items[index] ?? null;
  const pdfMode = current ? isPdfItem(current) : false;

  useEffect(() => {
    if (!open || !current || pdfMode) {
      setResolvedImageUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setResolvedImageUrl(null);
    setErrorMsg(null);
    void (async () => {
      try {
        const { downloadAuthorizedAttachmentIfPrivate } = await import("@/lib/supabase/storage");
        const privateBlob = await downloadAuthorizedAttachmentIfPrivate(current.url);
        if (cancelled) return;
        if (privateBlob) {
          objectUrl = URL.createObjectURL(privateBlob);
          setResolvedImageUrl(objectUrl);
        } else {
          setResolvedImageUrl(current.url);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Imagem protegida indisponível.");
        }
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, current?.id, current?.url, pdfMode]);

  useEffect(() => {
    if (!open || !current || !pdfMode) {
      pdfDocRef.current = null;
      return;
    }
    let cancelled = false;
    setLoadingPdf(true);
    setErrorMsg(null);
    setPageNum(1);
    setNumPages(1);

    void (async () => {
      try {
        const { downloadAuthorizedAttachmentIfPrivate } = await import("@/lib/supabase/storage");
        const privateBlob = await downloadAuthorizedAttachmentIfPrivate(current.url);
        let buffer: ArrayBuffer;
        if (privateBlob) {
          buffer = await privateBlob.arrayBuffer();
        } else {
          let sameOrigin = false;
          try { sameOrigin = new URL(current.url, window.location.href).origin === window.location.origin; } catch { sameOrigin = false; }
          const res = await fetch(current.url, sameOrigin ? { credentials: "same-origin" } : undefined);
          if (!res.ok) throw new Error("Não foi possível carregar o PDF protegido.");
          buffer = await res.arrayBuffer();
        }
        if (cancelled) return;
        const pdf = await loadPdfDocumentFromBytes(buffer);
        if (cancelled) {
          void pdf.destroy?.();
          return;
        }
        pdfDocRef.current = pdf;
        setNumPages(pdf.numPages || 1);
        setPdfReadyVersion((v) => v + 1);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : "Não foi possível renderizar o PDF.");
        }
      } finally {
        if (!cancelled) setLoadingPdf(false);
      }
    })();

    return () => {
      cancelled = true;
      const doc = pdfDocRef.current;
      pdfDocRef.current = null;
      if (doc) void doc.destroy?.();
    };
  }, [open, current?.id, current?.url, pdfMode]);

  // Strict background scroll lock for Android WebView (prevents scroll leak behind viewer)
  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevOverscroll = body.style.overscrollBehavior;
    const scrollY = window.scrollY;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    body.style.overscrollBehavior = "none";
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevOverscroll;
      window.scrollTo({ top: scrollY, behavior: "instant" as ScrollBehavior });
    };
  }, [open]);

  useEffect(() => {
    if (!open || !portalReady) return;
    const node = scrollContainerRef.current;
    if (!node) return;
    const update = () => setViewportWidth(node.clientWidth);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => update());
    ro.observe(node);
    return () => ro.disconnect();
  }, [open, portalReady]);

  useEffect(() => {
    if (!open || !pdfMode || loadingPdf || errorMsg || !pdfDocRef.current || !canvasRef.current) return;
    let cancelled = false;
    void (async () => {
      try {
        const pdf = pdfDocRef.current;
        const canvas = canvasRef.current;
        if (!pdf || !canvas) return;
        const container = scrollContainerRef.current;
        const page = await pdf.getPage(pageNum);
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const availW = Math.max(240, (container?.clientWidth || viewportWidth || 900) - 32);
        const availH = Math.max(300, (container?.clientHeight || 680) - 32);
        // At zoom=1 (100%), fit cleanly inside the visible viewport so neither the top nor edges clip.
        // At 150%+ zoom, scale linearly from the fit baseline with full reachable scrollbars from (0, 0).
        const fitScale = Math.min(availW / Math.max(1, baseViewport.width), availH / Math.max(1, baseViewport.height), 1.6);
        const targetScale = Math.max(0.5, Math.min(3.5, fitScale * zoom));
        await renderPdfPageToCanvas({
          pdf,
          pageNumber: pageNum,
          canvas,
          scale: targetScale,
        });
        if (!cancelled && container && zoom === 1) {
          container.scrollTop = 0;
          container.scrollLeft = 0;
        }
      } catch (err) {
        if (err && typeof err === "object" && (err as { name?: string }).name === "RenderingCancelledException") {
          return;
        }
        if (!cancelled) setErrorMsg("Não foi possível exibir esta página do PDF.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, pdfMode, loadingPdf, errorMsg, pageNum, zoom, numPages, pdfReadyVersion, viewportWidth]);

  if (!open || !portalReady || !current) return null;

  const itemKey = `${current.id}:${current.url}`;
  const savedOutcome = downloadedOutcomes[itemKey] ?? null;

  const openSavedOutcome = (outcome: DeliveryOutcome) => {
    if ((outcome.method === "documents" || outcome.method === "downloads") && outcome.uri) {
      void import("@capacitor/share")
        .then(({ Share }) => Share.share({ title: current.label, files: [outcome.uri!] }))
        .catch(() => {
          void deliverAttachmentFile({ url: current.url, filename: current.filename, mode: "external" });
        });
      return;
    }
    if (current.url) {
      void deliverAttachmentFile({ url: current.url, filename: current.filename, mode: "external" });
    }
  };

  const describeOutcome = (outcome: DeliveryOutcome): string => {
    if (outcome.method === "documents") return `Salvo em Documentos/${outcome.path || `VAULT/${current.filename}`}`;
    if (outcome.method === "downloads") return `Salvo em ${outcome.path || `Download/VAULT/${current.filename}`}`;
    if (outcome.method === "cache-share") return "Escolha onde salvar o arquivo no aparelho.";
    return "Download enviado ao navegador.";
  };

  const handleDeliver = async (mode: "download" | "share") => {
    if (busyAction) return;
    setBusyAction(mode);
    setDeliveryError(null);
    setDeliveryPhase("fetching");
    try {
      const outcome = await deliverAttachmentFile({
        url: current.url,
        filename: current.filename,
        mode,
        onProgress: setDeliveryPhase,
      });
      if (mode === "download") {
        if (outcome.method === "documents" || outcome.method === "downloads" || outcome.method === "browser") {
          setDownloadedOutcomes((prev) => ({ ...prev, [itemKey]: outcome }));
        }
        const canOpen = outcome.method === "documents" || outcome.method === "downloads" || (outcome.method === "browser" && Boolean(current.url));
        showToast(
          describeOutcome(outcome),
          "success",
          6000,
          canOpen ? { label: "Abrir arquivo", onClick: () => openSavedOutcome(outcome) } : undefined
        );
      } else {
        showToast("Compartilhamento pronto.", "success");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Não foi possível concluir a ação.";
      setDeliveryError(msg);
      showToast(msg, "error");
    } finally {
      setDeliveryPhase(null);
      setBusyAction(null);
    }
  };

  const deliveryPhaseLabel =
    deliveryPhase === "verifying"
      ? "Confirmando gravação…"
      : deliveryPhase === "saving"
        ? "Salvando no aparelho…"
        : busyAction === "share"
          ? "Preparando compartilhamento…"
          : "Obtendo arquivo…";

  return createPortal(
    <div
      ref={layerRef}
      style={layerStyle}
      role="presentation"
      className="fixed inset-0 z-[120] flex flex-col overscroll-none bg-void/98 text-ink-primary backdrop-blur-md"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={current.label}
        className="flex h-full min-h-0 flex-col outline-none"
      >
        <header className="flex items-center gap-2 border-b border-surface-border/60 bg-surface/95 px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar visualizador"
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-surface-border bg-surface-raised text-ink-primary"
          >
            <X size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink-primary">
              {(() => {
                const rawLabel = (current.label || "").trim();
                const cleanFile = (current.filename || "").replace(/\.[a-z0-9]{1,8}$/i, "").trim();
                if (rawLabel && !isGenericAttachmentName(rawLabel)) return rawLabel.replace(/\.[a-z0-9]{1,8}$/i, "");
                if (cleanFile && !isGenericAttachmentName(cleanFile)) return cleanFile;
                return pdfMode ? "Documento protegido" : "Imagem protegida";
              })()}
            </p>
            <p className="text-[11px] text-ink-muted">
              {items.length > 1 ? `Anexo ${index + 1} de ${items.length}` : pdfMode ? `PDF · Página ${pageNum} de ${numPages}` : "Imagem"}
            </p>
          </div>
          <button
            type="button"
            aria-label={savedOutcome ? "Arquivo já salvo nesta sessão — baixar novamente" : "Baixar arquivo"}
            disabled={busyAction !== null}
            onClick={() => void handleDeliver("download")}
            className={`grid size-11 shrink-0 place-items-center rounded-xl border disabled:opacity-45 ${
              savedOutcome
                ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200"
                : "border-surface-border bg-surface-raised text-ink-secondary"
            }`}
          >
            {busyAction === "download" ? (
              <Loader2 size={17} className="animate-spin" />
            ) : savedOutcome ? (
              <Check size={17} />
            ) : (
              <Download size={17} />
            )}
          </button>
          <button
            type="button"
            aria-label="Compartilhar arquivo"
            disabled={busyAction !== null}
            onClick={() => void handleDeliver("share")}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-surface-border bg-surface-raised text-ink-secondary disabled:opacity-45"
          >
            {busyAction === "share" ? <Loader2 size={17} className="animate-spin" /> : <Share2 size={17} />}
          </button>
          <button
            type="button"
            aria-label="Abrir fora do VAULT"
            onClick={() => setConfirmExternal((v) => !v)}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-surface-border bg-surface-raised text-ink-muted"
          >
            <ExternalLink size={16} />
          </button>
        </header>

        {busyAction && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 border-b border-ice/25 bg-ice/10 px-4 py-2 text-xs text-ice"
          >
            <Loader2 size={14} className="shrink-0 animate-spin" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{deliveryPhaseLabel}</span>
          </div>
        )}

        {!busyAction && deliveryError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-coral/30 bg-coral/10 px-4 py-2 text-xs text-coral"
          >
            <span className="min-w-0 flex-1">{deliveryError}</span>
            <button
              type="button"
              onClick={() => void handleDeliver("download")}
              className="min-h-9 shrink-0 rounded-lg border border-coral/40 px-2.5 font-semibold text-coral"
            >
              Tentar novamente
            </button>
          </div>
        )}

        {!busyAction && !deliveryError && savedOutcome && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-400/25 bg-emerald-400/10 px-4 py-2 text-xs text-emerald-100"
          >
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <Check size={14} className="shrink-0 text-emerald-300" aria-hidden="true" />
              <span className="truncate">{describeOutcome(savedOutcome)}</span>
            </span>
            <button
              type="button"
              onClick={() => openSavedOutcome(savedOutcome)}
              className="min-h-9 shrink-0 rounded-lg bg-emerald-400/20 px-2.5 font-semibold text-emerald-100"
            >
              Abrir arquivo
            </button>
          </div>
        )}

        {confirmExternal && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-400/25 bg-amber-500/10 px-4 py-2 text-xs text-amber-100">
            <span>Abrir fora do VAULT interrompe a visualização protegida.</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmExternal(false)}
                className="min-h-9 rounded-lg border border-surface-border px-3 font-semibold text-ink-primary"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExternal(false);
                  void deliverAttachmentFile({ url: current.url, filename: current.filename, mode: "external" });
                }}
                className="min-h-9 rounded-lg bg-amber-400 px-3 font-semibold text-void"
              >
                Confirmar abertura
              </button>
            </div>
          </div>
        )}

        <div
          ref={scrollContainerRef}
          data-vault-viewer-scroll="true"
          className="relative flex min-h-0 flex-1 items-start justify-start overflow-auto overscroll-contain touch-pan-x touch-pan-y p-3"
        >
          {errorMsg ? (
            <div className="m-auto max-w-sm space-y-3 rounded-2xl border border-surface-border bg-surface p-5 text-center">
              <p className="text-sm font-semibold text-ink-primary">Não foi possível exibir este anexo</p>
              <p className="text-xs text-ink-muted">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void handleDeliver("download")}
                className="min-h-11 w-full rounded-xl bg-ice px-4 text-xs font-semibold text-void"
              >
                Baixar para conferir ({current.filename})
              </button>
            </div>
          ) : pdfMode ? (
            loadingPdf ? (
              <div className="m-auto flex items-center gap-2 text-sm text-ink-muted">
                <Loader2 size={18} className="animate-spin text-emerald-300" />
                Carregando documento...
              </div>
            ) : (
              <div className="m-auto flex shrink-0 items-start justify-center p-1">
                <canvas
                  ref={canvasRef}
                  data-vault-pdf-canvas="true"
                  className="block max-w-none rounded-lg bg-white shadow-xl"
                />
              </div>
            )
          ) : resolvedImageUrl ? (
            <img
              src={resolvedImageUrl}
              alt={current.label}
              onError={() => setErrorMsg("Imagem indisponível offline ou expirada.")}
              style={zoom > 1 ? { width: `${Math.round(zoom * 100)}%`, maxWidth: "none", maxHeight: "none" } : undefined}
              className={zoom > 1 ? "m-auto block h-auto shrink-0 rounded-lg object-contain" : "m-auto block max-h-full max-w-full rounded-lg object-contain"}
            />
          ) : (
            <div className="m-auto flex items-center gap-2 text-sm text-ink-muted">
              <Loader2 size={18} className="animate-spin text-emerald-300" />
              Carregando imagem...
            </div>
          )}
        </div>

        <footer className="space-y-2 border-t border-surface-border/60 bg-surface/95 px-3 py-2 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Diminuir zoom"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                className="grid size-10 place-items-center rounded-xl border border-surface-border bg-surface-raised text-ink-secondary"
              >
                <ZoomOut size={16} />
              </button>
              <span className="min-w-[3.25rem] text-center text-xs font-semibold tabular-nums text-ink-primary">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Aumentar zoom"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                className="grid size-10 place-items-center rounded-xl border border-surface-border bg-surface-raised text-ink-secondary"
              >
                <ZoomIn size={16} />
              </button>
              {zoom !== 1 && (
                <button
                  type="button"
                  aria-label="Ajustar zoom"
                  onClick={() => setZoom(1)}
                  className="grid size-10 place-items-center rounded-xl border border-surface-border bg-surface-raised text-ink-muted"
                >
                  <RotateCcw size={15} />
                </button>
              )}
            </div>

            {pdfMode && numPages > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Página anterior"
                  disabled={pageNum <= 1}
                  onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                  className="grid size-10 place-items-center rounded-xl border border-surface-border bg-surface-raised disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="px-2 text-xs tabular-nums text-ink-secondary">
                  {pageNum}/{numPages}
                </span>
                <button
                  type="button"
                  aria-label="Próxima página"
                  disabled={pageNum >= numPages}
                  onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
                  className="grid size-10 place-items-center rounded-xl border border-surface-border bg-surface-raised disabled:opacity-40"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            {items.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Anexo anterior"
                  disabled={index <= 0}
                  onClick={() => {
                    setIndex((i) => Math.max(0, i - 1));
                    setZoom(1);
                    setErrorMsg(null);
                  }}
                  className="grid size-10 place-items-center rounded-xl border border-surface-border bg-surface-raised disabled:opacity-40"
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Próximo anexo"
                  disabled={index >= items.length - 1}
                  onClick={() => {
                    setIndex((i) => Math.min(items.length - 1, i + 1));
                    setZoom(1);
                    setErrorMsg(null);
                  }}
                  className="grid size-10 place-items-center rounded-xl border border-surface-border bg-surface-raised disabled:opacity-40"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>

          <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-300/90">
            <ShieldCheck size={14} aria-hidden="true" />
            Visualização protegida dentro do VAULT
          </p>
        </footer>
      </div>
    </div>,
    document.body
  );
}
