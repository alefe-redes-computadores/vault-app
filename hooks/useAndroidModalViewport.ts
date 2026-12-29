"use client";

import { useCallback, useSyncExternalStore } from "react";
import {getTopVaultModalElement} from "@/hooks/useModalGuard";
import {resolveModalViewport} from "@/lib/ui/modal-viewport";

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

  const editable='input:not([disabled]):not([readonly]):not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="button"]):not([type="submit"]), textarea:not([disabled]):not([readonly]), [contenteditable="true"]';
  function revealActive(){
    window.clearTimeout(focusTimer);
    const target=document.activeElement;
    if(!snapshot.keyboardOpen||!(target instanceof HTMLElement)||!target.matches(editable))return;
    const dialog=getTopVaultModalElement()??target.closest<HTMLElement>('[role="dialog"][aria-modal="true"]');
    if(!dialog?.contains(target))return;
    focusTimer=window.setTimeout(()=>{
      const top=getTopVaultModalElement()??target.closest<HTMLElement>('[role="dialog"][aria-modal="true"]');
      if(!snapshot.keyboardOpen||top!==dialog||!target.isConnected||document.activeElement!==target||!dialog.contains(target))return;
      for(let node:HTMLElement|null=target.parentElement;node&&dialog.contains(node);node=node.parentElement){
        if(!/^(auto|scroll)$/.test(getComputedStyle(node).overflowY)||node.scrollHeight<=node.clientHeight)continue;
        const field=target.getBoundingClientRect(),frame=node.getBoundingClientRect();
        if(field.top<frame.top||field.bottom>frame.bottom)node.scrollTo({top:node.scrollTop+(field.top+field.bottom-frame.top-frame.bottom)/2,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
        break;
      }
    },80);
  }
  function update() {
    const {height:nextHeight,top:nextTop,keyboardOpen}=resolveModalViewport({layoutHeight:window.innerHeight,visualHeight:viewport?.height,offsetTop:viewport?.offsetTop,scale:viewport?.scale});
    if (height === nextHeight && offsetTop === nextTop && snapshot.keyboardOpen === keyboardOpen) return;

    height = nextHeight;
    offsetTop = nextTop;
    snapshot = {
      keyboardOpen,
      layerStyle: { height: `${height}px`, top: `${offsetTop}px`, bottom: "auto" },
    };
    listeners.forEach(notify => notify());
    revealActive();
  }

  function onFocusIn(){revealActive();}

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
