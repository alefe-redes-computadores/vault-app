"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import {
  createPortal,
} from "react-dom";

import {
  X,
} from "lucide-react";

import { useHapticFeedback } from "@/lib/haptics";
import { useModalGuard } from "@/hooks/useModalGuard";
import { useAndroidModalViewport } from "@/hooks/useAndroidModalViewport";

interface BottomSheetProps {
  isOpen: boolean;

  onClose: () => void;

  children:
    React.ReactNode;

  title?: string;
  titleIcon?: React.ReactNode;
  subtitle?: React.ReactNode;
  footer?: React.ReactNode;
  compact?: boolean;
  hideFooterWhileTyping?: boolean;
  /** Nested editors with an explicit save/discard flow may block outside dismissal. */
  dismissible?: boolean;

  height?:
    | "auto"
    | "half"
    | "full";
}

export function BottomSheet({
  isOpen,
  onClose,
  children,
  title,
  titleIcon,
  subtitle,
  footer,
  compact = false,
  hideFooterWhileTyping = false,
  height = "auto",
  dismissible = true,
}: BottomSheetProps) {
  const [portalReady, setPortalReady] = useState(false);
  const backdropPress=useRef<{id:number;x:number;y:number;released:boolean}|null>(null);
  useEffect(()=>{if(!isOpen||!dismissible)backdropPress.current=null;},[isOpen,dismissible]);

  useEffect(() => {
    setPortalReady(true);
  }, []);

  const {
    trigger,
  } =
    useHapticFeedback();

  const sheetRef =
    useRef<HTMLDivElement>(
      null
    );
  useModalGuard({ open: isOpen && portalReady, dialogRef: sheetRef, onClose, canDismiss: dismissible });
  const { layerStyle, keyboardOpen } = useAndroidModalViewport(isOpen && portalReady);

  useLayoutEffect(() => {
    if (!hideFooterWhileTyping || !keyboardOpen) return;
    const field = document.activeElement;
    if (field instanceof HTMLElement && sheetRef.current?.contains(field)) {
      field.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [hideFooterWhileTyping, keyboardOpen, layerStyle]);

  if (
    !isOpen ||
    !portalReady
  ) {
    return null;
  }

  const heights = {
    auto:
      "max-h-[90dvh]",

    half:
      "h-[50dvh]",

    full:
      "h-[90dvh]",
  };

  return createPortal(
    <div
      data-keyboard-open={keyboardOpen ? "true" : "false"}
      style={layerStyle}
      className="vault-modal-layer fixed inset-0 z-[100] flex items-end justify-center bg-black/75 px-0 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md animate-in fade-in duration-200 motion-reduce:animate-none sm:p-4"
      onPointerDownCapture={event=>{
        backdropPress.current=null;
        if(dismissible&&event.isPrimary&&event.button===0&&event.target===event.currentTarget){
          backdropPress.current={id:event.pointerId,x:event.clientX,y:event.clientY,released:false};
        }
      }}
      onPointerDown={event=>event.stopPropagation()}
      onPointerMoveCapture={event=>{
        const press=backdropPress.current;
        if(press?.id===event.pointerId&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>10)backdropPress.current=null;
      }}
      onPointerCancelCapture={()=>{backdropPress.current=null;}}
      onPointerUpCapture={event=>{
        const press=backdropPress.current;
        if(!press||press.id!==event.pointerId)return;
        // Implicit touch capture can retain the original target.
        press.released=event.target===event.currentTarget&&
          document.elementFromPoint(event.clientX,event.clientY)===event.currentTarget&&
          Math.hypot(event.clientX-press.x,event.clientY-press.y)<=10;
        if(!press.released)backdropPress.current=null;
      }}
      onClick={event=>{
        event.stopPropagation();
        const press=backdropPress.current;backdropPress.current=null;
        if(dismissible&&press?.released&&event.target===event.currentTarget&&event.detail>0)onClose();
      }}
    >
      <div
        ref={
          sheetRef
        }
        role="dialog"
        tabIndex={-1}
        aria-modal="true"
        aria-label={
          title ??
          "Painel"
        }
        onPointerDown={
          (
            event
          ) =>
            event.stopPropagation()
        }
        className={`
          relative flex w-full max-w-lg flex-col overflow-hidden rounded-t-[28px] sm:rounded-sheet
          border border-surface-border bg-surface-raised shadow-vault
          animate-in slide-in-from-bottom duration-300 motion-reduce:animate-none
          ${hideFooterWhileTyping && keyboardOpen ? "max-h-full" : heights[height]}
        `}
      >
        <div className={`relative flex items-center justify-between border-b border-surface-border px-4 ${compact?"py-2":"py-4"}`}>
          <div aria-hidden="true" className="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 rounded-full bg-surface-border" />

          {title && (titleIcon || subtitle ? <div className="flex min-w-0 flex-1 items-center gap-3">
            {titleIcon&&<span className="shrink-0 text-ice">{titleIcon}</span>}
            <div className="min-w-0 flex-1"><h2 className="break-words font-display text-lg font-semibold text-ink-primary">{title}</h2>{subtitle&&<div className="mt-0.5 text-xs text-ink-muted">{subtitle}</div>}</div>
          </div> : (
            <h2 className="min-w-0 flex-1 break-words font-display text-base font-semibold text-ink-primary sm:text-lg">{title}</h2>
          ))}

          <button
            type="button"
            aria-label="Fechar"
            disabled={!dismissible}
            onClick={
              () => {
                trigger(
                  "vibrate"
                );

                onClose();
              }
            }
            className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-ice/10 hover:text-ice"
          >
            <X
              size={
                20
              }
              className="text-ink-muted"
            />
          </button>
        </div>

        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 touch-pan-y ${compact?"pt-2":"pt-4"} ${footer?(compact?"pb-2":"pb-4"):"pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]"}`}>
          {
            children
          }
        </div>
        {footer&&<div data-vault-sheet-footer hidden={hideFooterWhileTyping && keyboardOpen} className="shrink-0 max-h-[40dvh] overflow-y-auto border-t border-surface-border bg-surface-raised px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.75rem)]">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}
