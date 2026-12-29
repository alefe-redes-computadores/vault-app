"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Loader2, Maximize2, Minus, Plus } from "lucide-react";
import { loadPdfDocumentFromBytes, renderPdfPageToCanvas } from "@/lib/documents/pdf-canvas-renderer";

type Props = {
  url: string;
  fileType?: "image" | "pdf";
};

export function PrescriptionAttachmentViewerM143({
  url,
  fileType,
}: Props) {
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfNumPages, setPdfNumPages] = useState(1);
  const [pdfLoading, setPdfLoading] = useState(false);
  const pdfDocRef = useRef<Awaited<ReturnType<typeof loadPdfDocumentFromBytes>> | null>(null);
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const pinch = useRef<{distance:number;zoom:number}|null>(null);
  const pan = useRef<{
    x:number;y:number;left:number;top:number
  }|null>(null);

  useEffect(() => {
    setZoom(1);
    setFailed(false);
    setPdfPage(1);
    setPdfNumPages(1);
    pinch.current = null;
    pan.current = null;
  }, [url]);

  useEffect(() => {
    if (fileType === "image" || !url) {
      pdfDocRef.current = null;
      return;
    }
    let cancelled = false;
    setPdfLoading(true);
    setFailed(false);
    void (async () => {
      try {
        let sameOrigin = false;
        try { sameOrigin = new URL(url, window.location.href).origin === window.location.origin; } catch { sameOrigin = false; }
        const res = await fetch(url, sameOrigin ? { credentials: "same-origin" } : undefined);
        if (!res.ok) throw new Error("PDF unavailable");
        const buf = await res.arrayBuffer();
        if (cancelled) return;
        const pdf = await loadPdfDocumentFromBytes(buf);
        if (cancelled) {
          void pdf.destroy?.();
          return;
        }
        pdfDocRef.current = pdf;
        setPdfNumPages(pdf.numPages || 1);
      } catch {
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      const doc = pdfDocRef.current;
      pdfDocRef.current = null;
      if (doc) void doc.destroy?.();
    };
  }, [url, fileType]);

  useEffect(() => {
    if (fileType === "image" || pdfLoading || failed || !pdfDocRef.current || !pdfCanvasRef.current) return;
    let cancelled = false;
    void renderPdfPageToCanvas({
      pdf: pdfDocRef.current,
      pageNumber: pdfPage,
      canvas: pdfCanvasRef.current,
      scale: Math.max(0.9, zoom * 1.15),
    }).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [fileType, pdfLoading, failed, pdfPage, zoom, pdfNumPages]);

  const adjust = (value:number) => {
    setZoom(Math.min(4, Math.max(1, Math.round(value*10)/10)));
  };

  if (fileType !== "image") {
    return (
      <section className="space-y-2" aria-label="Visualizador PDF da receita">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-xs font-semibold text-ink-secondary">
            <FileText size={15} /> Receita PDF {pdfNumPages > 1 ? `· Página ${pdfPage} de ${pdfNumPages}` : ""}
          </span>
          <div className="flex items-center gap-1">
            <button type="button" disabled={zoom <= 1} onClick={() => adjust(zoom - 0.5)} className="grid size-9 place-items-center rounded-lg border border-surface-border bg-surface disabled:opacity-40" aria-label="Diminuir zoom PDF"><Minus size={14} /></button>
            <button type="button" disabled={zoom >= 4} onClick={() => adjust(zoom + 0.5)} className="grid size-9 place-items-center rounded-lg border border-surface-border bg-surface disabled:opacity-40" aria-label="Aumentar zoom PDF"><Plus size={14} /></button>
            {pdfNumPages > 1 && (
              <>
                <button type="button" disabled={pdfPage <= 1} onClick={() => setPdfPage((p) => Math.max(1, p - 1))} className="grid size-9 place-items-center rounded-lg border border-surface-border bg-surface disabled:opacity-40" aria-label="Página anterior"><ChevronLeft size={14} /></button>
                <button type="button" disabled={pdfPage >= pdfNumPages} onClick={() => setPdfPage((p) => Math.min(pdfNumPages, p + 1))} className="grid size-9 place-items-center rounded-lg border border-surface-border bg-surface disabled:opacity-40" aria-label="Próxima página"><ChevronRight size={14} /></button>
              </>
            )}
          </div>
        </div>
        <div className="flex h-[min(60dvh,560px)] items-center justify-center overflow-auto rounded-2xl border border-surface-border bg-black/20 p-2">
          {pdfLoading ? (
            <span className="flex items-center gap-2 text-xs text-ink-muted"><Loader2 size={16} className="animate-spin" />Carregando PDF...</span>
          ) : failed ? (
            <p className="px-4 text-center text-xs text-ink-muted">Não foi possível exibir o PDF internamente. Utilize Abrir externamente.</p>
          ) : (
            <canvas ref={pdfCanvasRef} className="max-w-none rounded-lg" />
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-2.5" aria-label="Visualizador da imagem da receita">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold text-ink-secondary">
          <FileText size={15}/> Receita anexada
        </span>
        <span role="status" className="text-xs tabular-nums text-ink-muted">
          {Math.round(zoom*100)}%
        </span>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Zoom da receita">
        <button type="button" disabled={zoom<=1}
          onClick={()=>adjust(zoom-.5)}
          className="flex min-h-11 items-center gap-1 rounded-xl border border-surface-border px-3 text-xs text-ink-primary disabled:opacity-40">
          <Minus size={15}/> Reduzir
        </button>
        <button type="button" disabled={zoom>=4}
          onClick={()=>adjust(zoom+.5)}
          className="flex min-h-11 items-center gap-1 rounded-xl border border-surface-border px-3 text-xs text-ink-primary disabled:opacity-40">
          <Plus size={15}/> Ampliar
        </button>
        <button type="button" onClick={()=>adjust(1)}
          className="flex min-h-11 items-center gap-1 rounded-xl border border-emerald-300/25 bg-emerald-300/[.07] px-3 text-xs font-semibold text-emerald-200">
          <Maximize2 size={15}/> Ajustar à tela
        </button>
      </div>

      <div ref={viewport}
        className="h-[min(60dvh,560px)] w-full overflow-auto overscroll-contain rounded-2xl border border-surface-border bg-black/25"
        style={{touchAction:"none"}}
        onTouchStart={event=>{
          if(event.touches.length===2){
            const a=event.touches[0],b=event.touches[1];
            pinch.current={
              distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),
              zoom
            };
            pan.current=null;
          }else if(event.touches.length===1 && zoom>1 && viewport.current){
            const a=event.touches[0];
            pan.current={
              x:a.clientX,y:a.clientY,
              left:viewport.current.scrollLeft,
              top:viewport.current.scrollTop
            };
          }
        }}
        onTouchMove={event=>{
          if(event.touches.length===2 && pinch.current){
            const a=event.touches[0],b=event.touches[1];
            const distance=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
            if(pinch.current.distance>0)
              adjust(pinch.current.zoom*distance/pinch.current.distance);
          }else if(event.touches.length===1 && pan.current && viewport.current){
            const a=event.touches[0];
            viewport.current.scrollLeft=pan.current.left+pan.current.x-a.clientX;
            viewport.current.scrollTop=pan.current.top+pan.current.y-a.clientY;
          }
        }}
        onTouchEnd={()=>{pinch.current=null;pan.current=null;}}
        onTouchCancel={()=>{pinch.current=null;pan.current=null;}}
      >
        {failed ? (
          <div role="alert" className="flex h-full items-center justify-center p-4 text-center text-xs text-amber-200">
            Imagem indisponível neste visualizador. Use Abrir externamente.
          </div>
        ) : (
          <div className={zoom===1
            ? "flex h-full w-full items-center justify-center"
            : "min-h-full min-w-full"}>
            <img src={url}
              alt="Imagem completa da receita"
              draggable={false}
              onError={()=>setFailed(true)}
              className="mx-auto block select-none object-contain"
              style={zoom===1
                ? {maxWidth:"100%",maxHeight:"100%",width:"auto",height:"auto"}
                : {width:`${Math.round(zoom*100)}%`,maxWidth:"none",height:"auto"}}/>
          </div>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-ink-muted">
        A imagem começa ajustada à tela. Amplie ou use dois dedos
        para conferir detalhes. O anexo original não é modificado.
      </p>
    </section>
  );
}
