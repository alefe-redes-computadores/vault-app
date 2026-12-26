import { useEffect, useRef, useState } from "react";
import {useModalGuard} from "@/hooks/useModalGuard";
import { motion } from "framer-motion";
import { X, Share2, ExternalLink, Loader2 } from "lucide-react";
import type { GalleryItem } from "@/hooks/useGaleria";

interface DocumentViewerProps {
  item: GalleryItem;
  onClose: () => void;
  onShare: (item: GalleryItem) => void;
}

export function DocumentViewer({ item, onClose, onShare }: DocumentViewerProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useModalGuard({open:true,dialogRef:viewerRef,onClose,initialFocus:()=>closeRef.current?.focus({preventScroll:true})});

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setResolvedUrl(null);
    setLoadError(null);
    void (async () => {
      try {
        const { downloadAuthorizedAttachmentIfPrivate } = await import("@/lib/supabase/storage");
        const privateBlob = await downloadAuthorizedAttachmentIfPrivate(item.url);
        if (cancelled) return;
        if (privateBlob) {
          objectUrl = URL.createObjectURL(privateBlob);
          setResolvedUrl(objectUrl);
        } else {
          setResolvedUrl(item.url);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Não foi possível abrir o arquivo protegido.");
        }
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.url]);

  // Referências mutáveis (Bypass no React State para performance máxima de 60fps)
  const transform = useRef({ scale: 1, x: 0, y: 0 });
  const initialPinch = useRef({ dist: 0, scale: 1 });
  const lastPan = useRef({ x: 0, y: 0 });
  const isPanning = useRef(false);

  // Aplica as transformações diretas na GPU
  const applyTransform = () => {
    if (imgRef.current) {
      imgRef.current.style.transform = `translate3d(${transform.current.x}px, ${transform.current.y}px, 0) scale(${transform.current.scale})`;
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      isPanning.current = false;
      const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      initialPinch.current = { dist, scale: transform.current.scale };
    } else if (e.touches.length === 1 && transform.current.scale > 1) {
      isPanning.current = true;
      lastPan.current = {
        x: e.touches[0].clientX - transform.current.x,
        y: e.touches[0].clientY - transform.current.y
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && initialPinch.current.dist > 0) {
      const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      // Limita o zoom entre 1x e 4x
      const newScale = Math.min(Math.max(1, initialPinch.current.scale * (dist / initialPinch.current.dist)), 4);
      transform.current.scale = newScale;
      requestAnimationFrame(applyTransform);
    } else if (e.touches.length === 1 && isPanning.current) {
      // Arrastar (Pan) protegido pela GPU
      transform.current.x = e.touches[0].clientX - lastPan.current.x;
      transform.current.y = e.touches[0].clientY - lastPan.current.y;
      requestAnimationFrame(applyTransform);
    }
  };

  const handleTouchEnd = () => {
    initialPinch.current.dist = 0;
    isPanning.current = false;
    
    // Snap back: Se o usuário tirar muito o zoom, volta ao normal com transição suave e zera posição
    if (transform.current.scale < 1.05) {
      transform.current = { scale: 1, x: 0, y: 0 };
      if (imgRef.current) {
        imgRef.current.style.transition = 'transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)';
        applyTransform();
        setTimeout(() => { if (imgRef.current) imgRef.current.style.transition = 'none'; }, 300);
      }
    }
  };

  return (
    <motion.div
      ref={viewerRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={`Visualizar documento: ${item.title}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[100] flex flex-col bg-black/95 backdrop-blur-2xl"
    >
      {/* Header Interativo */}
      <div className="flex items-center justify-between p-5 pt-safe z-10">
        <button ref={closeRef} type="button" aria-label="Fechar documento" onClick={onClose} className="rounded-full bg-white/10 p-3 text-white backdrop-blur-md active:scale-90 transition-transform">
          <X size={22} />
        </button>
        <button type="button" onClick={() => onShare(item)} className="flex items-center gap-2 rounded-full bg-ice/20 px-5 py-3 text-sm font-bold text-ice active:scale-95 transition-transform backdrop-blur-md">
          <Share2 size={16} /> Compartilhar
        </button>
      </div>

      {/* Viewer Canvas */}
      <div className="flex-1 overflow-hidden flex items-center justify-center relative touch-none px-2">
        {loadError ? (
          <div className="max-w-sm rounded-2xl border border-white/15 bg-black/70 p-5 text-center text-sm text-white/90">
            {loadError}
          </div>
        ) : !resolvedUrl ? (
          <div className="flex items-center gap-2 text-sm text-white/70">
            <Loader2 size={18} className="animate-spin" aria-hidden="true" />
            Carregando arquivo protegido...
          </div>
        ) : item.file_type === "pdf" ? (
          <div className="flex h-full min-h-0 w-full flex-col gap-2 py-2">
            <p className="shrink-0 truncate px-2 text-center text-xs text-white/70">{item.title} · página ajustável, zoom no visualizador</p>
            <iframe src={resolvedUrl} title={`Prévia completa do PDF: ${item.title}`} className="min-h-0 w-full flex-1 rounded-xl border border-white/10 bg-white" loading="lazy" />
            <button type="button" onClick={() => {
              void import("@/lib/documents/attachment-delivery").then(({ deliverAttachmentFile }) =>
                deliverAttachmentFile({ url: item.url, filename: item.title || "documento.pdf", mode: "external" })
              );
            }}
              className="mx-auto flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-white/20 px-4 text-xs font-semibold text-white">
              <ExternalLink size={15}/> Abrir PDF externamente se necessário
            </button>
          </div>
        ) : (
          <div 
            className="w-full h-full flex items-center justify-center"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {/* Visualiza sempre a URL ORIGINAL em alta definição, nunca a thumb */}
            <img 
              ref={imgRef}
              src={resolvedUrl}
              alt={item.title} 
              className="max-h-full max-w-full object-contain origin-center select-none"
              draggable="false"
              style={{ willChange: 'transform' }} // Dica para o navegador usar a GPU
            />
          </div>
        )}
      </div>

      {/* Bottom Info */}
      <div className="bg-gradient-to-t from-black via-black/80 to-transparent p-6 pb-[calc(2rem+env(safe-area-inset-bottom))] z-10 pointer-events-none">
        <div className="flex items-center gap-3 mb-3">
          <span className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white uppercase tracking-widest backdrop-blur-md">{item.category}</span>
          <span className="text-xs font-semibold text-white/50">{new Date(item.date).toLocaleDateString("pt-BR", { day: '2-digit', month: 'long', year: 'numeric' })}</span>
        </div>
        {item.file_type !== "pdf" && <h2 className="text-2xl font-bold text-white leading-tight line-clamp-2">{item.title}</h2>}
      </div>
    </motion.div>
  );
}
