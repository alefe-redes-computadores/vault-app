"use client";

let workerConfigured = false;
const activeRenderTasks = new WeakMap<HTMLCanvasElement, { cancel: () => void }>();

export async function loadPdfDocumentFromBytes(data: ArrayBuffer) {
  const pdfjs = await import("pdfjs-dist");
  if (!workerConfigured && typeof window !== "undefined") {
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    workerConfigured = true;
  }
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(data),
    useSystemFonts: true,
    isEvalSupported: false,
  });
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
  const previous = activeRenderTasks.get(canvas);
  if (previous) {
    try {
      previous.cancel();
    } catch {
      // ignore cancellation race
    }
    activeRenderTasks.delete(canvas);
  }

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

  // Paint solid white backing in raw pixel space so transparent PDF streams render crisply
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const renderTask = page.render({
    canvasContext: ctx,
    viewport: renderViewport,
    background: "#FFFFFF",
  });
  activeRenderTasks.set(canvas, renderTask);
  try {
    await renderTask.promise;
  } finally {
    if (activeRenderTasks.get(canvas) === renderTask) {
      activeRenderTasks.delete(canvas);
    }
  }
  return { numPages: pdf.numPages };
}
