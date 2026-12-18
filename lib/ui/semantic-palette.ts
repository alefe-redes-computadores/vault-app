export type SemanticDomain =
  | "brain"
  | "saude"
  | "documentos"
  | "medicamentos"
  | "consultas"
  | "profissionais"
  | "farmacias"
  | "exames"
  | "registros"
  | "seguranca";

export type SemanticStateTone = "success" | "attention" | "error" | "info" | "neutral";

export interface DomainPaletteTokens {
  domain: SemanticDomain;
  label: string;
  icon: string;
  badge: string;
  surface: string;
  accentButton: string;
}

export const SEMANTIC_DOMAIN_PALETTE: Record<SemanticDomain, DomainPaletteTokens> = {
  brain: {
    domain: "brain",
    label: "Brain",
    icon: "text-violet-300",
    badge: "border-violet-400/30 bg-violet-500/12 text-violet-200",
    surface: "border-violet-400/25 bg-violet-500/[0.08] focus-visible:outline-violet-300",
    accentButton: "border-violet-200/50 bg-violet-300 text-slate-950 shadow-violet-950/25",
  },
  saude: {
    domain: "saude",
    label: "Saúde",
    icon: "text-emerald-300",
    badge: "border-emerald-400/30 bg-emerald-500/12 text-emerald-200",
    surface: "border-emerald-300/25 bg-emerald-300/[0.07] focus-visible:outline-emerald-300",
    accentButton: "border-emerald-200/50 bg-emerald-300 text-slate-950 shadow-emerald-950/25",
  },
  documentos: {
    domain: "documentos",
    label: "Documentos",
    icon: "text-ink-primary",
    badge: "border-surface-border bg-surface-raised text-ink-primary",
    surface: "border-surface-border/70 bg-surface-raised/80 focus-visible:outline-white",
    accentButton: "border-slate-200/50 bg-slate-200 text-slate-950 shadow-slate-950/25",
  },
  medicamentos: {
    domain: "medicamentos",
    label: "Medicamentos",
    icon: "text-amber-300",
    badge: "border-amber-400/30 bg-amber-400/10 text-amber-200",
    surface: "border-amber-400/25 bg-amber-400/[0.08] focus-visible:outline-amber-300",
    accentButton: "border-amber-200/50 bg-amber-300 text-slate-950 shadow-amber-950/25",
  },
  consultas: {
    domain: "consultas",
    label: "Consultas",
    icon: "text-sky-300",
    badge: "border-sky-400/30 bg-sky-400/10 text-sky-200",
    surface: "border-sky-400/25 bg-sky-400/[0.08] focus-visible:outline-sky-300",
    accentButton: "border-sky-200/50 bg-sky-300 text-slate-950 shadow-sky-950/25",
  },
  profissionais: {
    domain: "profissionais",
    label: "Profissionais",
    icon: "text-sky-300",
    badge: "border-sky-400/30 bg-sky-400/10 text-sky-200",
    surface: "border-sky-400/25 bg-sky-400/[0.08] focus-visible:outline-sky-300",
    accentButton: "border-sky-200/50 bg-sky-300 text-slate-950 shadow-sky-950/25",
  },
  farmacias: {
    domain: "farmacias",
    label: "Farmácias",
    icon: "text-emerald-300",
    badge: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
    surface: "border-emerald-400/25 bg-emerald-400/[0.08] focus-visible:outline-emerald-300",
    accentButton: "border-emerald-200/50 bg-emerald-300 text-slate-950 shadow-emerald-950/25",
  },
  exames: {
    domain: "exames",
    label: "Exames",
    icon: "text-cyan-300",
    badge: "border-cyan-400/30 bg-cyan-400/10 text-cyan-200",
    surface: "border-cyan-400/25 bg-cyan-400/[0.08] focus-visible:outline-cyan-300",
    accentButton: "border-cyan-200/50 bg-cyan-300 text-slate-950 shadow-cyan-950/25",
  },
  registros: {
    domain: "registros",
    label: "Registros",
    icon: "text-rose-300",
    badge: "border-rose-400/30 bg-rose-400/10 text-rose-200",
    surface: "border-rose-400/25 bg-rose-400/[0.08] focus-visible:outline-rose-300",
    accentButton: "border-rose-200/50 bg-rose-300 text-slate-950 shadow-rose-950/25",
  },
  seguranca: {
    domain: "seguranca",
    label: "Segurança",
    icon: "text-ink-secondary",
    badge: "border-surface-border bg-surface-raised text-ink-secondary",
    surface: "border-surface-border/70 bg-surface/80 focus-visible:outline-white",
    accentButton: "border-slate-200/50 bg-slate-300 text-slate-950 shadow-slate-950/25",
  },
};

export const SEMANTIC_STATE_PALETTE: Record<SemanticStateTone, { text: string; badge: string }> = {
  success: {
    text: "text-emerald-300",
    badge: "border-emerald-400/30 bg-emerald-500/12 text-emerald-200",
  },
  attention: {
    text: "text-amber-300",
    badge: "border-amber-400/30 bg-amber-500/12 text-amber-200",
  },
  error: {
    text: "text-rose-300",
    badge: "border-rose-400/30 bg-rose-500/12 text-rose-200",
  },
  info: {
    text: "text-sky-300",
    badge: "border-sky-400/30 bg-sky-500/12 text-sky-200",
  },
  neutral: {
    text: "text-ink-secondary",
    badge: "border-surface-border bg-surface-raised text-ink-secondary",
  },
};

export function getDomainPalette(domain: SemanticDomain): DomainPaletteTokens {
  return SEMANTIC_DOMAIN_PALETTE[domain];
}
