"use client";

import { useEffect, useRef, useState, type ElementType } from "react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Loader2, X } from "lucide-react";

export type ToastType = "success" | "error" | "info" | "warning" | "loading";

interface ToastProps {
  message: string;
  type?: ToastType;
  duration?: number;
  onClose: () => void;
  onDetails?: () => void;
  action?: { label: string; onClick: () => void };
  icon?: ElementType;
}

const presentation = {
  success: [CheckCircle2, "text-emerald-300"],
  error: [AlertCircle, "text-coral"],
  info: [Info, "text-ice"],
  warning: [AlertTriangle, "text-amber-200"],
  loading: [Loader2, "text-ice"],
} as const;

export function Toast({
  message, type = "info", duration = 3000, onClose, onDetails, action, icon: CustomIcon,
}: ToastProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (type === "loading" || duration <= 0 || hovered || focused) return;
    const timer = setTimeout(() => closeRef.current(), duration);
    return () => clearTimeout(timer);
  }, [duration, focused, hovered, message, type]);

  const [DefaultIcon, accent] = presentation[type];
  const Icon = CustomIcon ?? DefaultIcon;
  const details = type === "error" && onDetails;
  return (
    <div
      className="pointer-events-auto mx-auto flex min-h-11 w-fit max-w-full items-center gap-2 rounded-[24px] border border-surface-border bg-surface-raised pl-3 pr-1 shadow-lg"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
    >
      <Icon size={18} aria-hidden="true" className={`shrink-0 ${accent} ${type === "loading" && !CustomIcon ? "motion-safe:animate-spin" : ""}`} />
      <p role={type === "error" ? "alert" : "status"} className="min-w-0 break-words py-2 text-sm leading-snug text-ink-primary">
        {details ? "Falha na operação" : message}
      </p>
      {(details || action) && (
        <button type="button" className={`min-h-11 shrink-0 rounded-lg px-1.5 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${accent}`}
          onClick={details || (() => { action?.onClick(); onClose(); })}>
          {details ? "Detalhes" : action?.label}
        </button>
      )}
      {type !== "loading" && (
        <button type="button" onClick={onClose} aria-label="Fechar toast"
          className="grid size-11 shrink-0 place-items-center rounded-full text-ink-muted hover:text-ink-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
