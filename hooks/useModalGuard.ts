"use client";

import { useEffect, useRef, type RefObject } from "react";

/** Shared guard for presentation-only dialogs. Never commits application data. */
const layers: symbol[] = [];
const dismissals=new Map<symbol,()=>void>();
const dialogs=new Map<symbol,HTMLElement|null>();
const origins=new Map<symbol,HTMLElement|null>();
export function getTopVaultModalElement():HTMLElement|null{
 const token=layers.at(-1);
 return token?dialogs.get(token)??null:null;
}
/** Native Back may ask the top modal only. A protected editor consumes Back without losing its draft. */
export function requestTopModalDismiss():boolean{
 const token=layers.at(-1);if(!token)return false;
 dismissals.get(token)?.();return true;
}
let previousBodyOverflow = "";
const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', 'summary', '[tabindex]:not([tabindex="-1"])',
].join(',');

interface ModalGuardArgs {
  open: boolean;
  dialogRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  /** Optional visual root; preserves baseline stacking when no parent is open. */
  layerRef?: RefObject<HTMLElement | null>;
  backdropRef?: RefObject<HTMLElement | null>;
  canDismiss?: boolean;
  initialFocus?: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
}

export function useModalGuard({ open, dialogRef, onClose, initialFocus, returnFocus, layerRef, backdropRef, canDismiss = true }: ModalGuardArgs) {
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
      document.body.setAttribute?.("data-vault-modal-open", "true");
    }
    const visualLayer=layerRef?.current;
    const backdrop=backdropRef?.current;
    const oldZ=visualLayer?.style.zIndex;
    const oldBackdropZ=backdrop?.style.zIndex;
    // Raise opted-in nested roots above older dialogs, including portals.
    if(visualLayer&&layers.length){
      const effectiveZ=(node:HTMLElement|null|undefined)=>{
        let z=0;
        for(let n=node;n&&n!==document.body;n=n.parentElement){
          const value=Number(window.getComputedStyle(n).zIndex);
          if(Number.isFinite(value))z=Math.max(z,value);
        }
        return z;
      };
      const priorZ=Math.max(...layers.map(key=>effectiveZ(dialogs.get(key))));
      const nextZ=Math.max(effectiveZ(visualLayer),priorZ+2);
      visualLayer.style.zIndex=String(nextZ);
      if(backdrop)backdrop.style.zIndex=String(nextZ-1);
    }
    layers.push(token);
    dialogs.set(token,dialogRef.current);origins.set(token,previousFocus);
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
      const origin=origins.get(token)??null;
      const removed=dialogs.get(token);
      // Transfer an upper layer's return target when the lower layer disappears.
      if(index!==-1){
        for(const upper of layers.slice(index+1)){
          const target=origins.get(upper);
          if(target&&removed?.contains(target))origins.set(upper,origin);
        }
        layers.splice(index,1);
      }
      dismissals.delete(token);dialogs.delete(token);origins.delete(token);
      if(visualLayer&&oldZ!==undefined)visualLayer.style.zIndex=oldZ;
      if(backdrop&&oldBackdropZ!==undefined)backdrop.style.zIndex=oldBackdropZ;
      if (layers.length === 0) {
        document.body.style.overflow = previousBodyOverflow;
        document.body.removeAttribute?.("data-vault-modal-open");
      }
      if(wasTop){
        const top=getTopVaultModalElement();
        const target=origin?.isConnected&&(!top||top.contains(origin))?origin:top?.isConnected?top:null;
        if(target)target.focus({preventScroll:true});
        else if(!top){
          const main=document.querySelector<HTMLElement>("main");
          if(main){const old=main.getAttribute("tabindex");main.setAttribute("tabindex","-1");main.focus({preventScroll:true});if(old===null)main.removeAttribute("tabindex");else main.setAttribute("tabindex",old);}
        }
      }
    };
  }, [open, dialogRef, returnFocus, layerRef, backdropRef]);
}
