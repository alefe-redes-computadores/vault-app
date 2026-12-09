"use client";

import { useCallback, useSyncExternalStore } from "react";

const INITIAL: {
  keyboardOpen: boolean;
  layerStyle: { height: string; top: string; bottom: string } | undefined;
} = { keyboardOpen: false, layerStyle: undefined };
let snapshot = INITIAL;
let stopObserving: (() => void) | undefined;
const listeners = new Set<() => void>();

function observeViewport() {
  const viewport = window.visualViewport;
  let height: number | undefined;
  let offsetTop: number | undefined;
  let focusTimer: number | undefined;

  function update() {
    const nextHeight = Math.max(240, Math.round(viewport?.height ?? window.innerHeight));
    const nextTop = Math.max(0, Math.round(viewport?.offsetTop ?? 0));
    const keyboardOpen = window.innerHeight - nextHeight > 120;
    if (height === nextHeight && offsetTop === nextTop && snapshot.keyboardOpen === keyboardOpen) return;

    height = nextHeight;
    offsetTop = nextTop;
    snapshot = {
      keyboardOpen,
      layerStyle: { height: `${height}px`, top: `${offsetTop}px`, bottom: "auto" },
    };
    listeners.forEach(notify => notify());
  }

  function onFocusIn(event: FocusEvent) {
    window.clearTimeout(focusTimer);
    const target = event.target;
    if (!(target instanceof HTMLElement) || !target.matches("input, textarea, [contenteditable='true']")) return;
    focusTimer = window.setTimeout(() => {
      if (!target.isConnected || document.activeElement !== target) return;
      target.scrollIntoView({
        block: "center",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }, 80);
  }

  viewport?.addEventListener("resize", update);
  viewport?.addEventListener("scroll", update);
  window.addEventListener("resize", update);
  window.addEventListener("orientationchange", update);
  document.addEventListener("focusin", onFocusIn);
  update();

  return () => {
    viewport?.removeEventListener("resize", update);
    viewport?.removeEventListener("scroll", update);
    window.removeEventListener("resize", update);
    window.removeEventListener("orientationchange", update);
    document.removeEventListener("focusin", onFocusIn);
    window.clearTimeout(focusTimer);
    snapshot = INITIAL;
  };
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  stopObserving ??= observeViewport();
  return () => {
    listeners.delete(notify);
    if (listeners.size === 0) {
      stopObserving?.();
      stopObserving = undefined;
    }
  };
}

function getServerSnapshot() {
  return INITIAL;
}

/** Gavetas abertas compartilham a mesma geometria do teclado, inclusive quando aninhadas. */
export function useAndroidModalViewport(open: boolean) {
  const subscribeIfOpen = useCallback((notify: () => void) => {
    return open ? subscribe(notify) : () => {};
  }, [open]);
  return useSyncExternalStore(subscribeIfOpen, () => open ? snapshot : INITIAL, getServerSnapshot);
}
