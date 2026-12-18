"use client";

import { useCallback, useEffect, useRef } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import {
  readViewState,
  saveViewState,
  type ContinuityViewState,
} from "@/lib/navigation/vault-continuity";

type HandlerEntry = { id: symbol; close: () => void };

const overlayStack: HandlerEntry[] = [];
const routeGuardStack: HandlerEntry[] = [];

export function registerOverlayCloseHandler(close: () => void): () => void {
  const id = Symbol("vault-overlay");
  overlayStack.push({ id, close });
  return () => {
    const idx = overlayStack.findIndex((entry) => entry.id === id);
    if (idx >= 0) overlayStack.splice(idx, 1);
  };
}

export function closeTopContinuityOverlay(): boolean {
  const top = overlayStack.at(-1);
  if (!top) return false;
  top.close();
  return true;
}

export function registerRouteBackGuard(handler: () => void): () => void {
  const id = Symbol("vault-route-guard");
  routeGuardStack.push({ id, close: handler });
  return () => {
    const idx = routeGuardStack.findIndex((entry) => entry.id === id);
    if (idx >= 0) routeGuardStack.splice(idx, 1);
  };
}

export function runTopRouteBackGuard(): boolean {
  const top = routeGuardStack.at(-1);
  if (!top) return false;
  top.close();
  return true;
}

export function useRouteContinuityState(routeKey: string) {
  const { user } = useAuth();
  const { activePersonId } = useActivePersonId();
  const scope = { userId: user?.id, personId: activePersonId };
  const restoredFor = useRef<string>("");

  const readSaved = useCallback((): ContinuityViewState | null => {
    if (typeof window === "undefined" || !user?.id || !activePersonId) return null;
    return readViewState({ userId: user.id, personId: activePersonId }, routeKey, window.localStorage);
  }, [user?.id, activePersonId, routeKey]);

  const savePatch = useCallback(
    (patch: Partial<ContinuityViewState>) => {
      if (typeof window === "undefined" || !user?.id || !activePersonId) return;
      saveViewState({ userId: user.id, personId: activePersonId }, routeKey, patch, window.localStorage);
    },
    [user?.id, activePersonId, routeKey]
  );

  useEffect(() => {
    if (typeof window === "undefined" || !user?.id || !activePersonId) return;
    const scopeKey = `${user.id}:${activePersonId}:${routeKey}`;

    if (restoredFor.current !== scopeKey) {
      restoredFor.current = scopeKey;
      const saved = readViewState(scope, routeKey, window.localStorage);
      if (saved?.scrollY && saved.scrollY > 0) {
        window.requestAnimationFrame(() => {
          window.scrollTo({ top: saved.scrollY, behavior: "auto" });
        });
      }
    }

    let timer: number | undefined;
    const flushScroll = () => {
      saveViewState(
        { userId: user.id, personId: activePersonId },
        routeKey,
        { scrollY: Math.max(0, Math.round(window.scrollY)) },
        window.localStorage
      );
    };
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(flushScroll, 180);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushScroll();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", flushScroll);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      window.clearTimeout(timer);
      flushScroll();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", flushScroll);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [user?.id, activePersonId, routeKey]);

  return { readSaved, savePatch };
}
