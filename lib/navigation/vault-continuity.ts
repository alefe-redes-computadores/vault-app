import { safeReturnTarget } from "@/lib/navigation/return-context";

export const CONTINUITY_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_STACK = 24;
const MAX_VIEWS = 20;

export interface ContinuityScope {
  userId?: string | null;
  personId?: string | null;
}

export interface ContinuityViewState {
  scrollY?: number;
  tab?: string;
  search?: string;
  filters?: Record<string, unknown>;
  accordions?: Record<string, boolean>;
  updatedAt?: number;
}

export interface ContinuitySnapshot {
  stack: string[];
  lastRoute: string;
  updatedAt: number;
  views: Record<string, ContinuityViewState>;
}

const ROOT_ROUTES = new Set(["/", "/hoje", "/saude/minha-saude", "/documentos", "/mais"]);
const AUTH_PREFIXES = ["/login", "/auth", "/cadastro"];

export function continuityStorageKey(scope: ContinuityScope): string | null {
  const uid = scope.userId?.trim();
  const pid = scope.personId?.trim();
  if (!uid || !pid) return null;
  return `vault:continuity:v1:${uid}:${pid}`;
}

export function normalizeVaultHref(href: string | null | undefined): string | null {
  if (!href) return null;
  let candidate = String(href).trim();
  if (candidate === "/index.html" || candidate === "index.html") candidate = "/";
  else if (candidate.startsWith("/index.html?")) candidate = "/" + candidate.slice("/index.html".length);
  else if (candidate.startsWith("/index.html#")) candidate = "/" + candidate.slice("/index.html".length);

  const safe = safeReturnTarget(candidate, "");
  if (!safe) return null;
  const [pathAndQuery, hash = ""] = safe.split("#", 2);
  const [rawPath, query = ""] = pathAndQuery.split("?", 2);
  const cleanPath = rawPath.length > 1 ? rawPath.replace(/\/+$/, "") || "/" : rawPath;
  if (AUTH_PREFIXES.some((prefix) => cleanPath === prefix || cleanPath.startsWith(prefix + "/"))) {
    return null;
  }
  return `${cleanPath}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
}

function stripQuery(href: string): string {
  return href.split(/[?#]/, 1)[0] || "/";
}

function readSnapshot(
  scope: ContinuityScope,
  storage?: Pick<Storage, "getItem"> | null,
  nowMs = Date.now()
): ContinuitySnapshot | null {
  const key = continuityStorageKey(scope);
  if (!key || !storage) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw || raw.length > 64000) return null;
    const parsed = JSON.parse(raw) as Partial<ContinuitySnapshot>;
    if (!parsed || typeof parsed !== "object") return null;
    if (typeof parsed.updatedAt !== "number" || nowMs - parsed.updatedAt > CONTINUITY_TTL_MS) {
      return null;
    }
    const stack = Array.isArray(parsed.stack)
      ? parsed.stack
          .map((item) => normalizeVaultHref(typeof item === "string" ? item : ""))
          .filter((item): item is string => Boolean(item))
          .slice(-MAX_STACK)
      : [];
    const lastRoute = normalizeVaultHref(parsed.lastRoute) ?? "/";
    const views = parsed.views && typeof parsed.views === "object" ? parsed.views : {};
    return { stack, lastRoute, updatedAt: parsed.updatedAt, views };
  } catch {
    return null;
  }
}

function writeSnapshot(
  scope: ContinuityScope,
  snapshot: ContinuitySnapshot,
  storage?: Pick<Storage, "setItem"> | null
): void {
  const key = continuityStorageKey(scope);
  if (!key || !storage) return;
  try {
    storage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // Best effort; never break navigation if storage quota is full.
  }
}

export function clearContinuitySnapshot(
  scope: ContinuityScope,
  storage?: Pick<Storage, "removeItem"> | null
): void {
  const key = continuityStorageKey(scope);
  if (!key || !storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // ignore
  }
}

export function recordRouteTransition(
  scope: ContinuityScope,
  fromHref: string | null | undefined,
  toHref: string | null | undefined,
  storage?: Pick<Storage, "getItem" | "setItem"> | null,
  nowMs = Date.now()
): void {
  const to = normalizeVaultHref(toHref);
  if (!to) return;
  const from = normalizeVaultHref(fromHref);
  const current = readSnapshot(scope, storage, nowMs) ?? {
    stack: [],
    lastRoute: to,
    updatedAt: nowMs,
    views: {},
  };

  let nextStack = [...current.stack];
  if (from && from !== to) {
    const toPath = stripQuery(to);
    if (toPath === "/" && ROOT_ROUTES.has(stripQuery(from))) {
      nextStack = [];
    } else if (nextStack[nextStack.length - 1] !== from) {
      const existingIdx = nextStack.lastIndexOf(to);
      if (existingIdx >= 0 && existingIdx === nextStack.length - 1) {
        nextStack = nextStack.slice(0, existingIdx);
      } else {
        nextStack.push(from);
      }
    }
  }

  writeSnapshot(
    scope,
    {
      ...current,
      stack: nextStack.slice(-MAX_STACK),
      lastRoute: to,
      updatedAt: nowMs,
    },
    storage
  );
}

export function resolveContextualBack(
  scope: ContinuityScope,
  currentHref: string | null | undefined,
  explicitReturnTo: string | null | undefined,
  fallbackHref: string,
  storage?: Pick<Storage, "getItem"> | null,
  nowMs = Date.now()
): string {
  const current = normalizeVaultHref(currentHref) ?? "/";
  const safeFallback = normalizeVaultHref(fallbackHref) ?? "/";
  const explicit = normalizeVaultHref(explicitReturnTo);
  if (explicit && explicit !== current) {
    return explicit;
  }

  const snapshot = readSnapshot(scope, storage, nowMs);
  if (snapshot) {
    for (let i = snapshot.stack.length - 1; i >= 0; i--) {
      const candidate = snapshot.stack[i];
      if (candidate && candidate !== current) {
        return candidate;
      }
    }
  }

  return safeFallback;
}

export function popContextualBack(
  scope: ContinuityScope,
  currentHref: string | null | undefined,
  explicitReturnTo: string | null | undefined,
  fallbackHref: string,
  storage?: Pick<Storage, "getItem" | "setItem"> | null,
  nowMs = Date.now()
): string {
  const target = resolveContextualBack(scope, currentHref, explicitReturnTo, fallbackHref, storage, nowMs);
  const snapshot = readSnapshot(scope, storage, nowMs);
  if (snapshot) {
    const idx = snapshot.stack.lastIndexOf(target);
    const nextStack = idx >= 0 ? snapshot.stack.slice(0, idx) : snapshot.stack;
    writeSnapshot(
      scope,
      {
        ...snapshot,
        stack: nextStack,
        lastRoute: target,
        updatedAt: nowMs,
      },
      storage
    );
  }
  return target;
}

export function readContinuityResumeTarget(
  scope: ContinuityScope,
  currentHref: string | null | undefined,
  storage?: Pick<Storage, "getItem"> | null,
  nowMs = Date.now()
): string | null {
  const current = normalizeVaultHref(currentHref) ?? "/";
  if (current !== "/") return null;
  const snapshot = readSnapshot(scope, storage, nowMs);
  if (!snapshot) return null;
  const candidate = normalizeVaultHref(snapshot.lastRoute);
  if (!candidate || candidate === "/") return null;
  return candidate;
}

export function saveViewState(
  scope: ContinuityScope,
  routeKey: string,
  patch: Partial<ContinuityViewState>,
  storage?: Pick<Storage, "getItem" | "setItem"> | null,
  nowMs = Date.now()
): void {
  const cleanKey = stripQuery(normalizeVaultHref(routeKey) ?? routeKey);
  if (!cleanKey) return;
  const snapshot = readSnapshot(scope, storage, nowMs) ?? {
    stack: [],
    lastRoute: cleanKey,
    updatedAt: nowMs,
    views: {},
  };
  const nextViews: Record<string, ContinuityViewState> = {
    ...snapshot.views,
    [cleanKey]: {
      ...(snapshot.views[cleanKey] ?? {}),
      ...patch,
      updatedAt: nowMs,
    },
  };
  const entries = Object.entries(nextViews);
  if (entries.length > MAX_VIEWS) {
    entries.sort((a, b) => (a[1].updatedAt ?? 0) - (b[1].updatedAt ?? 0));
    while (entries.length > MAX_VIEWS) entries.shift();
  }
  writeSnapshot(
    scope,
    {
      ...snapshot,
      updatedAt: nowMs,
      views: Object.fromEntries(entries),
    },
    storage
  );
}

export function readViewState(
  scope: ContinuityScope,
  routeKey: string,
  storage?: Pick<Storage, "getItem"> | null,
  nowMs = Date.now()
): ContinuityViewState | null {
  const cleanKey = stripQuery(normalizeVaultHref(routeKey) ?? routeKey);
  const snapshot = readSnapshot(scope, storage, nowMs);
  if (!snapshot || !cleanKey) return null;
  return snapshot.views[cleanKey] ?? null;
}
