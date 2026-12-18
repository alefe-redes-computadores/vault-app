import { documentsRepository } from "@/lib/repositories/documents";

export interface SimilarExistingDocumentDetail {
  id: string;
  title: string;
  categoryId?: string;
  type?: string;
  description?: string;
  metadataEntries: ReadonlyArray<{ key: string; value: string }>;
  attachments: ReadonlyArray<{
    id: string;
    label: string;
    type: "image" | "pdf";
    uploadedAt?: string;
  }>;
  updatedAt?: string;
}

const formatMetadataValue = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? "Sim" : "Não";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed.slice(0, 160) : null;
  }
  if (Array.isArray(value) || typeof value === "object") {
    try {
      const encoded = JSON.stringify(value);
      return encoded && encoded !== "{}" && encoded !== "[]" ? encoded.slice(0, 160) : null;
    } catch {
      return null;
    }
  }
  return null;
};

/**
 * Loads full read-only document details strictly within the active owner/person scope.
 * Never mutates IndexedDB or synchronization state.
 */
export async function loadScopedSimilarDocument(
  candidateId: string,
  userId?: string | null,
  personId?: string | null
): Promise<SimilarExistingDocumentDetail | null> {
  const safeId = typeof candidateId === "string" ? candidateId.trim() : "";
  const safeUserId = typeof userId === "string" ? userId.trim() : "";
  const safePersonId = typeof personId === "string" ? personId.trim() : "";
  if (!safeId || !safeUserId || !safePersonId) return null;

  const doc = await documentsRepository.getById(safeId, safePersonId);
  if (!doc || doc.id !== safeId || doc.user_id !== safeUserId || doc.person_id !== safePersonId) {
    return null;
  }
  if ((doc as { deleted_at?: unknown }).deleted_at) {
    return null;
  }

  const rawMeta = doc.metadata && typeof doc.metadata === "object" ? doc.metadata : {};
  const metadataEntries = Object.keys(rawMeta)
    .sort()
    .slice(0, 24)
    .map((key) => {
      const formatted = formatMetadataValue(rawMeta[key]);
      return formatted ? { key: key.replace(/_/g, " "), value: formatted } : null;
    })
    .filter((entry): entry is { key: string; value: string } => entry !== null);

  const attachments = Array.isArray(doc.attachments)
    ? doc.attachments.map((att, index) => ({
        id: typeof att.id === "string" && att.id.trim() ? att.id : `att-${index}`,
        label:
          (typeof att.display_name === "string" && att.display_name.trim()) ||
          (typeof att.original_name === "string" && att.original_name.trim()) ||
          (typeof att.name === "string" && att.name.trim()) ||
          `Anexo ${index + 1}`,
        type: att.type === "pdf" ? ("pdf" as const) : ("image" as const),
        uploadedAt: typeof att.uploaded_at === "string" ? att.uploaded_at : undefined,
      }))
    : [];

  return {
    id: doc.id,
    title: typeof doc.title === "string" && doc.title.trim() ? doc.title.trim() : "Documento sem título",
    categoryId: typeof doc.category_id === "string" ? doc.category_id : undefined,
    type: typeof doc.type === "string" ? doc.type : undefined,
    description:
      typeof doc.description === "string" && doc.description.trim()
        ? doc.description.trim().slice(0, 240)
        : undefined,
    metadataEntries,
    attachments,
    updatedAt: typeof doc.updated_at === "string" ? doc.updated_at : undefined,
  };
}
