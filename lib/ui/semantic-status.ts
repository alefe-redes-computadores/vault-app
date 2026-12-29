export type SemanticStatusKind =
  | "canceled"
  | "partial"
  | "completed"
  | "scheduled"
  | "not_applicable"
  | "not_informed";

export interface SemanticStatusMeta {
  kind: SemanticStatusKind;
  selectedClasses: string;
  idleClasses: string;
  badgeClasses: string;
  iconTone: string;
}

const SEMANTIC_STATUS_META: Record<SemanticStatusKind, SemanticStatusMeta> = {
  canceled: {
    kind: "canceled",
    selectedClasses: "border-rose-400/55 bg-rose-500/15 text-rose-100",
    idleClasses: "border-surface-border bg-surface text-ink-secondary hover:border-rose-400/30",
    badgeClasses: "border-rose-400/35 bg-rose-500/12 text-rose-200",
    iconTone: "text-rose-300",
  },
  partial: {
    kind: "partial",
    selectedClasses: "border-amber-400/55 bg-amber-500/15 text-amber-100",
    idleClasses: "border-surface-border bg-surface text-ink-secondary hover:border-amber-400/30",
    badgeClasses: "border-amber-400/35 bg-amber-500/12 text-amber-200",
    iconTone: "text-amber-300",
  },
  completed: {
    kind: "completed",
    selectedClasses: "border-emerald-400/55 bg-emerald-500/15 text-emerald-100",
    idleClasses: "border-surface-border bg-surface text-ink-secondary hover:border-emerald-400/30",
    badgeClasses: "border-emerald-400/35 bg-emerald-500/12 text-emerald-200",
    iconTone: "text-emerald-300",
  },
  scheduled: {
    kind: "scheduled",
    selectedClasses: "border-sky-400/55 bg-sky-500/15 text-sky-100",
    idleClasses: "border-surface-border bg-surface text-ink-secondary hover:border-sky-400/30",
    badgeClasses: "border-sky-400/35 bg-sky-500/12 text-sky-200",
    iconTone: "text-sky-300",
  },
  not_applicable: {
    kind: "not_applicable",
    selectedClasses: "border-white/30 bg-white/[0.09] text-ink-primary",
    idleClasses: "border-surface-border bg-surface text-ink-muted hover:border-white/20",
    badgeClasses: "border-white/25 bg-white/[0.08] text-ink-primary",
    iconTone: "text-ink-secondary",
  },
  not_informed: {
    kind: "not_informed",
    selectedClasses: "border-dashed border-white/25 bg-surface-raised text-ink-secondary",
    idleClasses: "border-surface-border bg-surface text-ink-muted hover:border-white/20",
    badgeClasses: "border-dashed border-surface-border bg-surface-raised text-ink-muted",
    iconTone: "text-ink-muted",
  },
};

export function resolveSemanticStatusKind(value: string | null | undefined): SemanticStatusKind {
  const normalized = (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

  if (
    normalized === "cancelada" ||
    normalized === "cancelado" ||
    normalized === "suspenso" ||
    normalized === "descontinuado"
  ) {
    return "canceled";
  }

  if (
    normalized === "parcial" ||
    normalized === "parcial informada" ||
    normalized === "em_andamento" ||
    normalized === "pendente"
  ) {
    return "partial";
  }

  if (
    normalized === "utilizada informada" ||
    normalized === "realizada" ||
    normalized === "concluido" ||
    normalized === "ativo"
  ) {
    return "completed";
  }

  if (normalized === "agendada" || normalized === "agendado") {
    return "scheduled";
  }

  if (
    normalized === "nao reutilizavel" ||
    normalized === "nao_aplicavel" ||
    normalized === "nao aplicavel"
  ) {
    return "not_applicable";
  }

  return "not_informed";
}

export function getSemanticStatusMeta(valueOrKind: string | null | undefined): SemanticStatusMeta {
  const kind =
    valueOrKind && valueOrKind in SEMANTIC_STATUS_META
      ? (valueOrKind as SemanticStatusKind)
      : resolveSemanticStatusKind(valueOrKind);
  return SEMANTIC_STATUS_META[kind];
}
