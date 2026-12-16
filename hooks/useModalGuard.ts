"use client";

import { useEffect, useRef, type RefObject } from "react";

/** Shared guard for presentation-only dialogs. Never commits application data. */
const layers: symbol[] = [];
const dismissals=new Map<symbol,()=>void>();
/** Native Back may ask the top modal only. A protected editor consumes Back without losing its draft. */
export function requestTopModalDismiss():boolean{
 const token=layers.at(-1);if(!token)return false;
 dismissals.get(token)?.();return true;
}
let previousBodyOverflow = "";
const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])',
].join(',');

interface ModalGuardArgs {
  open: boolean;
  dialogRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  canDismiss?: boolean;
  initialFocus?: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
}

export function useModalGuard({ open, dialogRef, onClose, initialFocus, returnFocus, canDismiss = true }: ModalGuardArgs) {
  const focusRef = useRef(initialFocus);
  focusRef.current = initialFocus;
  const closeRef = useRef(onClose);
  const dismissRef = useRef(canDismiss);
  closeRef.current = onClose;
  dismissRef.current = canDismiss;

  useEffect(() => {
    if (!open) return;
    const token = Symbol("vault-modal");
    const previousFocus = returnFocus?.current ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    if (layers.length === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    layers.push(token);
    dismissals.set(token,()=>{if(dismissRef.current)closeRef.current();});
    const onTop = () => layers[layers.length - 1] === token;
    const frame = window.requestAnimationFrame(() => {
      if (!onTop()) return;
      if (focusRef.current) focusRef.current();
      else dialogRef.current?.focus({ preventScroll: true });
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (!onTop() || event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (dismissRef.current) closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = dialogRef.current;
      if (!dialog) return;
      const stops = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) =>
        item.tabIndex >= 0 && !item.hasAttribute("hidden") && item.getAttribute("aria-hidden") !== "true" &&
        (typeof item.getClientRects !== "function" || item.getClientRects().length > 0)
      );
      const first = stops[0];
      const last = stops[stops.length - 1];
      const active = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
        dialog.focus({ preventScroll: true });
      } else if (event.shiftKey && (active === first || active === dialog || !dialog.contains(active))) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && (active === last || active === dialog || !dialog.contains(active))) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.cancelAnimationFrame(frame);
      const wasTop = onTop();
      const index = layers.indexOf(token);
      if (index !== -1) layers.splice(index, 1);
      dismissals.delete(token);
      if (layers.length === 0) document.body.style.overflow = previousBodyOverflow;
      if (wasTop && previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [open, dialogRef, returnFocus]);
}
