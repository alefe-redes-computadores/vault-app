"use client";

import { CalendarClock, CheckCircle2, CircleDashed, Clock3, MinusCircle, XCircle } from "lucide-react";
import { getSemanticStatusMeta, resolveSemanticStatusKind, type SemanticStatusKind } from "@/lib/ui/semantic-status";

export function SemanticStatusIcon({
  kind,
  size = 15,
  className = "",
}: {
  kind: SemanticStatusKind;
  size?: number;
  className?: string;
}) {
  switch (kind) {
    case "canceled":
      return <XCircle size={size} className={className} aria-hidden="true" />;
    case "partial":
      return <Clock3 size={size} className={className} aria-hidden="true" />;
    case "completed":
      return <CheckCircle2 size={size} className={className} aria-hidden="true" />;
    case "scheduled":
      return <CalendarClock size={size} className={className} aria-hidden="true" />;
    case "not_applicable":
      return <MinusCircle size={size} className={className} aria-hidden="true" />;
    case "not_informed":
    default:
      return <CircleDashed size={size} className={className} aria-hidden="true" />;
  }
}

export function SemanticStatusOption({
  value,
  label,
  selected,
  disabled = false,
  onClick,
  kind,
  className = "",
}: {
  value: string;
  label: string;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  kind?: SemanticStatusKind;
  className?: string;
}) {
  const resolvedKind = kind ?? resolveSemanticStatusKind(value);
  const meta = getSemanticStatusMeta(resolvedKind);

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors disabled:opacity-45 ${
        selected ? meta.selectedClasses : meta.idleClasses
      } ${className}`}
    >
      <SemanticStatusIcon
        kind={resolvedKind}
        size={15}
        className={selected ? meta.iconTone : "text-ink-muted"}
      />
      <span className="min-w-0 break-words">{label}</span>
    </button>
  );
}
