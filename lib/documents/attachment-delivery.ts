import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

function safeFilename(raw: string): string {
  const clean = raw
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return clean || "documento-vault";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    reader.readAsDataURL(blob);
  });
}

export type DeliveryOutcome = {
  method: "documents" | "downloads" | "cache-share" | "share" | "browser" | "external";
  uri?: string;
  path?: string;
  errorDetail?: string;
};

export type DeliveryPhase = "fetching" | "saving" | "verifying";

export async function deliverAttachmentFile({
  blob,
  url,
  filename,
  mode = "download",
  onProgress,
}: {
  blob?: Blob | null;
  url?: string | null;
  filename: string;
  mode?: "download" | "share" | "external";
  onProgress?: (phase: DeliveryPhase) => void;
}): Promise<DeliveryOutcome> {
  const targetFilename = safeFilename(filename);

  if (mode === "external") {
    if (!url) throw new Error("Arquivo indisponível para abertura externa.");
    const { downloadAuthorizedAttachmentIfPrivate } = await import("@/lib/supabase/storage");
    const privateBlob = await downloadAuthorizedAttachmentIfPrivate(url);
    if (privateBlob) {
      const objectUrl = URL.createObjectURL(privateBlob);
      window.open(objectUrl, "_blank", "noopener,noreferrer");
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      return { method: "external", uri: objectUrl };
    }
    window.open(url, "_blank", "noopener,noreferrer");
    return { method: "external" };
  }

  let resolvedBlob = blob ?? null;
  if (!resolvedBlob && url) {
    onProgress?.("fetching");
    const { downloadAuthorizedAttachmentIfPrivate } = await import("@/lib/supabase/storage");
    resolvedBlob = await downloadAuthorizedAttachmentIfPrivate(url);
    if (!resolvedBlob) {
      // Supabase Storage signed URLs are cross-origin from Capacitor localhost WebView.
      // Omit same-origin credentials for cross-origin URLs so CORS succeeds cleanly.
      let sameOrigin = false;
      try {
        sameOrigin = new URL(url, window.location.href).origin === window.location.origin;
      } catch {
        sameOrigin = false;
      }
      const response = await fetch(url, sameOrigin ? { credentials: "same-origin" } : undefined);
      if (!response.ok) {
        throw new Error("Não foi possível obter o arquivo para exportação.");
      }
      resolvedBlob = await response.blob();
    }
  }
  if (!resolvedBlob) {
    throw new Error("Arquivo indisponível neste momento.");
  }

  if (Capacitor.isNativePlatform()) {
    onProgress?.("saving");
    const base64 = await blobToBase64(resolvedBlob);
    if (mode === "download") {
      const candidates: Array<{
        directory: Directory;
        path: string;
        method: "documents" | "downloads";
      }> = [
        { directory: Directory.Documents, path: `VAULT/${targetFilename}`, method: "documents" },
        { directory: Directory.ExternalStorage, path: `Download/VAULT/${targetFilename}`, method: "downloads" },
      ];
      let lastError = "";
      for (const candidate of candidates) {
        try {
          const written = await Filesystem.writeFile({
            path: candidate.path,
            data: base64,
            directory: candidate.directory,
            recursive: true,
          });
          onProgress?.("verifying");
          const stat = await Filesystem.stat({
            path: candidate.path,
            directory: candidate.directory,
          });
          if (stat.size <= 0) {
            throw new Error(`Arquivo vazio em ${candidate.path}.`);
          }
          return { method: candidate.method, uri: written.uri, path: candidate.path };
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err);
        }
      }
      // Fallback to cache + native share sheet so user can still save to Files/Downloads
      const saved = await Filesystem.writeFile({
        path: targetFilename,
        data: base64,
        directory: Directory.Cache,
      });
      await Share.share({
        title: targetFilename.replace(/\.[a-z0-9]{1,8}$/i, ""),
        files: [saved.uri],
      });
      return { method: "cache-share", uri: saved.uri, path: targetFilename, errorDetail: lastError || undefined };
    }
    const saved = await Filesystem.writeFile({
      path: targetFilename,
      data: base64,
      directory: Directory.Cache,
    });
    await Share.share({
      title: targetFilename.replace(/\.[a-z0-9]{1,8}$/i, ""),
      files: [saved.uri],
    });
    return { method: "cache-share", uri: saved.uri, path: targetFilename };
  }

  if (mode === "share" && typeof navigator !== "undefined" && typeof navigator.share === "function") {
    const file = new File([resolvedBlob], targetFilename, {
      type: resolvedBlob.type || "application/octet-stream",
    });
    if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: targetFilename.replace(/\.[a-z0-9]{1,8}$/i, ""),
        files: [file],
      });
      return { method: "share" };
    }
  }

  const objectUrl = URL.createObjectURL(resolvedBlob);
  try {
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = targetFilename;
    anchor.rel = "noopener noreferrer";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    return { method: "browser" };
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }
}
