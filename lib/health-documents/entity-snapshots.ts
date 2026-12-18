import type { CanonicalEntityKind } from "@/lib/ui/entity-identity";

export const ENTITY_SNAPSHOTS_META_KEY = "_entity_snapshots_v1";

export interface DocumentEntitySnapshot {
  kind: CanonicalEntityKind;
  id: string;
  name: string;
  subtitle?: string;
  capturedAt: string;
}

export type DocumentEntitySnapshotMap = Record<string, DocumentEntitySnapshot>;

export function readEntitySnapshotsFromMetadata(
  metadata: Record<string, unknown> | null | undefined
): DocumentEntitySnapshotMap {
  if (!metadata) return {};
  const raw = metadata[ENTITY_SNAPSHOTS_META_KEY];
  if (!raw || typeof raw !== "string") {
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return raw as DocumentEntitySnapshotMap;
    }
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as DocumentEntitySnapshotMap)
      : {};
  } catch {
    return {};
  }
}

export function serializeEntitySnapshots(snapshots: DocumentEntitySnapshotMap): string {
  return JSON.stringify(snapshots);
}

export function reconcileDocumentEntityDisplay({
  snapshot,
  liveName,
  liveSubtitle,
}: {
  snapshot?: DocumentEntitySnapshot | null;
  liveName?: string | null;
  liveSubtitle?: string | null;
}): {
  displayName: string;
  displaySubtitle?: string;
  source: "current" | "historical" | "unresolved";
  catalogChanged: boolean;
  currentCatalogName?: string;
} {
  const cleanLive = liveName?.trim();
  const cleanSnap = snapshot?.name?.trim();

  if (cleanSnap && cleanLive) {
    const changed = cleanSnap !== cleanLive;
    return {
      displayName: cleanSnap,
      displaySubtitle: snapshot?.subtitle ?? liveSubtitle ?? undefined,
      source: changed ? "historical" : "current",
      catalogChanged: changed,
      currentCatalogName: changed ? cleanLive : undefined,
    };
  }

  if (cleanLive) {
    return {
      displayName: cleanLive,
      displaySubtitle: liveSubtitle ?? undefined,
      source: "current",
      catalogChanged: false,
    };
  }

  if (cleanSnap) {
    return {
      displayName: cleanSnap,
      displaySubtitle: snapshot?.subtitle,
      source: "historical",
      catalogChanged: false,
    };
  }

  return {
    displayName: "Vínculo não encontrado",
    source: "unresolved",
    catalogChanged: false,
  };
}
