"use client";

let workerConfigured = false;

export async function loadPdfDocumentFromBytes(data: ArrayBuffer) {
  const pdfjs = await import("pdfjs-dist");
  if (!workerConfigured && typeof window !== "undefined") {
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    workerConfigured = true;
  }
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(data) });
  return loadingTask.promise;
}

export async function renderPdfPageToCanvas({
  pdf,
  pageNumber,
  canvas,
  scale = 1.25,
}: {
  pdf: Awaited<ReturnType<typeof loadPdfDocumentFromBytes>>;
  pageNumber: number;
  canvas: HTMLCanvasElement;
  scale?: number;
}) {
  const page = await pdf.getPage(pageNumber);
  const dpr = typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2.5) : 1;
  const viewport = page.getViewport({ scale });
  const renderViewport = page.getViewport({ scale: scale * dpr });

  canvas.width = Math.max(1, Math.floor(renderViewport.width));
  canvas.height = Math.max(1, Math.floor(renderViewport.height));
  canvas.style.width = `${Math.floor(viewport.width)}px`;
  canvas.style.height = `${Math.floor(viewport.height)}px`;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Contexto gráfico indisponível.");

  const renderTask = page.render({
    canvasContext: ctx,
    viewport: renderViewport,
  });
  await renderTask.promise;
  return { numPages: pdf.numPages };
}
