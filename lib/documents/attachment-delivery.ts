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
  method: "documents" | "cache-share" | "share" | "browser" | "external";
  uri?: string;
  path?: string;
};

export async function deliverAttachmentFile({
  blob,
  url,
  filename,
  mode = "download",
}: {
  blob?: Blob | null;
  url?: string | null;
  filename: string;
  mode?: "download" | "share" | "external";
}): Promise<DeliveryOutcome> {
  const targetFilename = safeFilename(filename);

  if (mode === "external") {
    if (!url) throw new Error("Arquivo indisponível para abertura externa.");
    window.open(url, "_blank", "noopener,noreferrer");
    return { method: "external" };
  }

  let resolvedBlob = blob ?? null;
  if (!resolvedBlob && url) {
    const response = await fetch(url, { credentials: "same-origin" });
    if (!response.ok) {
      throw new Error("Não foi possível obter o arquivo para exportação.");
    }
    resolvedBlob = await response.blob();
  }
  if (!resolvedBlob) {
    throw new Error("Arquivo indisponível neste momento.");
  }

  if (Capacitor.isNativePlatform()) {
    const base64 = await blobToBase64(resolvedBlob);
    if (mode === "download") {
      const targetPath = `VAULT/${targetFilename}`;
      try {
        const written = await Filesystem.writeFile({
          path: targetPath,
          data: base64,
          directory: Directory.Documents,
          recursive: true,
        });
        const stat = await Filesystem.stat({
          path: targetPath,
          directory: Directory.Documents,
        });
        if (stat.size <= 0) {
          throw new Error("Arquivo vazio ao gravar em Documentos/VAULT.");
        }
        return { method: "documents", uri: written.uri, path: targetPath };
      } catch {
        // Fallback to cache + native share sheet only if scoped Documents write is unavailable
      }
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
