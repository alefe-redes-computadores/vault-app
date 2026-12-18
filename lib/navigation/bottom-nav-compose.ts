// VAULT M6 — ações contextuais puras da navegação inferior.
// Opções, ícones e tons sem estado de UI, consulta remota ou operações clínicas.
import { Plus, Pill, HeartPulse, RefreshCw, Stethoscope, Hospital, MapPin, FlaskConical, CalendarCheck, Scissors, FileText, Activity, Syringe, ClipboardList, Droplets, Bell, PackageCheck, Dumbbell, Utensils, type LucideIcon } from "lucide-react";

const SEMANTIC_DOMAIN_PALETTE = {
  saude: {
    icon: "text-[#5EEAD4]",
    badge: "border-[#5EEAD4]/30 bg-[#5EEAD4]/10 text-[#99F6E4]",
    surface: "border-[#5EEAD4]/25 bg-[#5EEAD4]/[0.07] focus-visible:outline-[#5EEAD4]",
    accentButton: "border-[#99F6E4]/50 bg-[#5EEAD4] text-slate-950 shadow-teal-950/25",
  },
  documentos: {
    icon: "text-slate-200",
    badge: "border-surface-border bg-surface-raised text-ink-primary",
    surface: "border-slate-300/25 bg-slate-200/[0.06] focus-visible:outline-slate-200",
    accentButton: "border-slate-200/60 bg-slate-100 text-slate-950 shadow-black/25",
  },
  medicamentos: {
    icon: "text-amber-300",
    badge: "border-amber-400/25 bg-amber-400/10 text-amber-300",
    surface: "border-amber-400/25 bg-amber-400/[0.07] focus-visible:outline-amber-300",
    accentButton: "border-amber-200/50 bg-amber-300 text-slate-950 shadow-amber-950/25",
  },
  consultas: {
    icon: "text-sky-300",
    badge: "border-sky-400/25 bg-sky-400/10 text-sky-300",
    surface: "border-sky-400/25 bg-sky-400/[0.07] focus-visible:outline-sky-300",
    accentButton: "border-sky-200/50 bg-sky-300 text-slate-950 shadow-sky-950/25",
  },
  farmacias: {
    icon: "text-emerald-300",
    badge: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
    surface: "border-emerald-400/25 bg-emerald-400/[0.07] focus-visible:outline-emerald-300",
    accentButton: "border-emerald-200/50 bg-emerald-300 text-slate-950 shadow-emerald-950/25",
  },
  exames: {
    icon: "text-cyan-300",
    badge: "border-cyan-400/25 bg-cyan-400/10 text-cyan-300",
    surface: "border-cyan-400/25 bg-cyan-400/[0.07] focus-visible:outline-cyan-300",
    accentButton: "border-cyan-200/50 bg-cyan-300 text-slate-950 shadow-cyan-950/25",
  },
  registros: {
    icon: "text-rose-300",
    badge: "border-rose-400/25 bg-rose-400/10 text-rose-300",
    surface: "border-rose-400/25 bg-rose-400/[0.07] focus-visible:outline-rose-300",
    accentButton: "border-rose-200/50 bg-rose-300 text-slate-950 shadow-rose-950/25",
  },
  seguranca: {
    icon: "text-slate-200",
    badge: "border-slate-400/30 bg-slate-400/10 text-slate-100",
    surface: "border-slate-400/25 bg-slate-400/[0.06] focus-visible:outline-slate-300",
    accentButton: "border-slate-200/50 bg-slate-200 text-slate-950 shadow-black/25",
  },
} as const;

export interface ComposeOption {
  id: string;
  label: string;
  icon: LucideIcon;
  path: string;
}

const SAUDE_COMPOSE_OPTIONS: ComposeOption[] = [
  {id:"vital-treino",label:"Treino",icon:Dumbbell,path:"/saude/vital/treinos?action=new"},
  {id:"vital-refeicao",label:"Refeição",icon:Utensils,path:"/saude/vital/nutricao?action=new"},
  {
    id: "medicamento",
    label: "Medicamento",
    icon: Pill,
    path: "/saude/medicamentos/novo",
  },
  {
    id: "tratamento",
    label: "Tratamento",
    icon: HeartPulse,
    path: "/saude/tratamentos/novo",
  },
  {
    id: "renovacao",
    label: "Renovação",
    icon: RefreshCw,
    path: "/saude/renovacao/nova",
  },
  {
    id: "medico",
    label: "Médico",
    icon: Stethoscope,
    path: "/saude/medicos/novo",
  },
  {
    id: "farmacia",
    label: "Farmácia",
    icon: Hospital,
    path: "/saude/farmacias/novo",
  },
  {
    id: "hospital",
    label: "Hospital",
    icon: Hospital,
    path: "/saude/hospitais/novo",
  },
  {
    id: "local",
    label: "Posto / Local",
    icon: MapPin,
    path: "/saude/locais/novo",
  },
  {
    id: "exame",
    label: "Exame",
    icon: FlaskConical,
    path: "/saude/exames/novo",
  },
  {
    id: "consulta",
    label: "Consulta",
    icon: CalendarCheck,
    path: "/saude/consultas/nova",
  },
  {
    id: "cirurgia",
    label: "Cirurgia",
    icon: Scissors,
    path: "/saude/cirurgias/nova",
  },
  {
    id: "cid",
    label: "CID",
    icon: FileText,
    path: "/saude/cids/novo",
  },
  {
    id: "sintoma",
    label: "Sintoma / Medição",
    icon: Activity,
    path: "/saude/registros/novo",
  },
  // B09: destinations use existing canonical editors, never parallel writers.
  {id:"vacina",label:"Vacinação",icon:Syringe,path:"/saude/vacinas"},
  {id:"procedimento",label:"Procedimento",icon:ClipboardList,path:"/saude/procedimentos"},
  {id:"hidratacao",label:"Hidratação",icon:Droplets,path:"/saude/hidratacao"},
  {id:"lembrete",label:"Lembrete",icon:Bell,path:"/saude/lembretes"},
  {id:"documento",label:"Documento / Receita",icon:FileText,path:"/saude/documentos/novo"},
  {id:"retirada",label:"Retirada",icon:PackageCheck,path:"/saude/retiradas/nova"},
  {id:"alergia",label:"Alergia / Reação",icon:Activity,path:"/saude/reacoes"},
  {id:"dose-rapida",label:"Dose rápida",icon:Pill,path:"/hoje?action=dose"},
];

const SAUDE_DOCUMENTOS_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-documento-saude",
    label: "Novo documento",
    icon: Plus,
    path: "/saude/documentos/novo",
  },
];

const HOJE_COMPOSE_OPTIONS: ComposeOption[] = [
  {id:"vital-treino",label:"Treino",icon:Dumbbell,path:"/saude/vital/treinos?action=new"},
  {id:"vital-refeicao",label:"Refeição",icon:Utensils,path:"/saude/vital/nutricao?action=new"},
  {
    id: "dose-unica",
    label: "Dose Única",
    icon: Plus,
    path: "/hoje?action=dose",
  },
  {
    id: "sintoma",
    label: "Novo Sintoma",
    icon: Plus,
    path: "/saude/registros/novo",
  },
];

const DOCUMENTOS_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-documento",
    label: "Novo documento",
    icon: Plus,
    path: "/documentos/novo",
  },
];

const MEDICOS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-medico",
    label: "Novo Médico",
    icon: Plus,
    path: "/saude/medicos/novo",
  },
];

const MEDICAMENTOS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-medicamento",
    label: "Novo Medicamento",
    icon: Plus,
    path: "/saude/medicamentos/novo",
  },
];

const FARMACIAS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "nova-farmacia",
    label: "Nova Farmácia",
    icon: Plus,
    path: "/saude/farmacias/novo",
  },
];

const TRATAMENTOS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-tratamento",
    label: "Novo Tratamento",
    icon: Plus,
    path: "/saude/tratamentos/novo",
  },
];

const HOSPITAIS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-hospital",
    label: "Novo Hospital",
    icon: Plus,
    path: "/saude/hospitais/novo",
  },
];

const LOCAIS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-local",
    label: "Novo Local",
    icon: Plus,
    path: "/saude/locais/novo",
  },
];

const RENOVACOES_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "nova-renovacao",
    label: "Nova Renovação",
    icon: Plus,
    path: "/saude/renovacao/nova",
  },
];

const EXAMES_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-exame",
    label: "Novo Exame",
    icon: Plus,
    path: "/saude/exames/novo",
  },
];

const CONSULTAS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "nova-consulta",
    label: "Nova Consulta",
    icon: Plus,
    path: "/saude/consultas/nova",
  },
];

const CIRURGIAS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "nova-cirurgia",
    label: "Nova Cirurgia",
    icon: Plus,
    path: "/saude/cirurgias/nova",
  },
];

const CIDS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-cid",
    label: "Novo CID",
    icon: Plus,
    path: "/saude/cids/novo",
  },
];

const REGISTROS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-registro",
    label: "Novo Registro",
    icon: Plus,
    path: "/saude/registros/novo",
  },
];

const RETIRADAS_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "nova-retirada",
    label: "Nova Retirada",
    icon: Plus,
    path: "/saude/retiradas/nova",
  },
];

const SUPPLY_LIST_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-fornecimento",
    label: "Novo fornecimento",
    icon: Plus,
    path: "/saude/fornecimento?action=novo",
  },
];

const CARDS_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "cartao",
    label: "Novo cartão",
    icon: Plus,
    path: "/cartoes/novo",
  },
];

const CONTAS_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "conta",
    label: "Nova conta bancária",
    icon: Plus,
    path: "/contas/novo",
  },
];

const VAULTS_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "novo-cofre",
    label: "Novo cofre",
    icon: Plus,
    path: "/vaults/novo",
  },
];

const SENHAS_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "nova-senha",
    label: "Nova senha",
    icon: Plus,
    path: "/senhas/novo",
  },
];

const PESSOAS_COMPOSE_OPTIONS: ComposeOption[] = [
  {
    id: "nova-pessoa",
    label: "Nova Pessoa",
    icon: Plus,
    path: "/pessoas/novo",
  },
];

export function getComposeOptions(
  pathname: string,
  searchParams: URLSearchParams
): ComposeOption[] {
  // VAULT_CONTEXTUAL_FAB_PATH_NORMALIZATION_V44
  const normalizedPathname = pathname;

  if (normalizedPathname === "/") return SAUDE_COMPOSE_OPTIONS;
  if (["/saude", "/saude/minha-saude", "/saude/mapa", "/saude/careflow"].includes(normalizedPathname)) return SAUDE_COMPOSE_OPTIONS;
  // Episode overview creates a canonical consultation, never a second episode.
  if (normalizedPathname === "/saude/careflow/episodios") return CONSULTAS_LIST_COMPOSE_OPTIONS;
  if (normalizedPathname === "/documentos") return DOCUMENTOS_COMPOSE_OPTIONS;
  if (normalizedPathname === "/saude/documentos") {
    return SAUDE_DOCUMENTOS_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/hoje") return HOJE_COMPOSE_OPTIONS;
  if ((normalizedPathname === "/mais" || normalizedPathname.startsWith("/inteligencia"))) return [];

  if (normalizedPathname === "/pessoas") return PESSOAS_COMPOSE_OPTIONS;
  if (normalizedPathname === "/cartoes") return CARDS_COMPOSE_OPTIONS;
  if (normalizedPathname === "/contas") return CONTAS_COMPOSE_OPTIONS;
  if (normalizedPathname === "/vaults") return VAULTS_COMPOSE_OPTIONS;
  if (normalizedPathname === "/senhas") return SENHAS_COMPOSE_OPTIONS;
  if (normalizedPathname === "/favoritos") return [];

  if (normalizedPathname === "/saude/medicos") {
    return MEDICOS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/medicamentos") {
    return MEDICAMENTOS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/farmacias") {
    return FARMACIAS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/tratamentos") {
    return TRATAMENTOS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/hospitais") {
    return HOSPITAIS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/locais") {
    return LOCAIS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/renovacao") {
    return RENOVACOES_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/exames") {
    return EXAMES_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/consultas") {
    return CONSULTAS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/cirurgias") {
    return CIRURGIAS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/cids") {
    return CIDS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/registros") {
    return REGISTROS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/retiradas") {
    return RETIRADAS_LIST_COMPOSE_OPTIONS;
  }
  if (normalizedPathname === "/saude/fornecimento") {
    return SUPPLY_LIST_COMPOSE_OPTIONS;
  }

  if (normalizedPathname === "/saude/rede") {
    const tab = searchParams.get("tab");

    if (tab === "medicos") return MEDICOS_LIST_COMPOSE_OPTIONS;
    if (tab === "farmacias") return FARMACIAS_LIST_COMPOSE_OPTIONS;
    if (tab === "locais") return LOCAIS_LIST_COMPOSE_OPTIONS;
    if (tab === "consultas") return CONSULTAS_LIST_COMPOSE_OPTIONS;
    if (tab === "hospitais") return HOSPITAIS_LIST_COMPOSE_OPTIONS;
    if (tab === "tratamentos") return TRATAMENTOS_LIST_COMPOSE_OPTIONS;
    if (tab === "cids") return CIDS_LIST_COMPOSE_OPTIONS;

    return SAUDE_COMPOSE_OPTIONS;
  }

  return [];
}

/** P2: icon/surface semantics never conflate entity identity with warning status. */
export function getOptionColorClass(id: string): string {
  if(id==="vital-treino")return SEMANTIC_DOMAIN_PALETTE.consultas.badge;
  if(id==="vital-refeicao")return SEMANTIC_DOMAIN_PALETTE.farmacias.badge;
  if (["medicamento","novo-medicamento","dose-unica","dose-rapida"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.medicamentos.badge;
  if (["farmacia","nova-farmacia","hospital","novo-hospital","local","novo-local","retirada","nova-retirada","fornecimento","novo-fornecimento","tratamento","novo-tratamento","vacina","procedimento","conta"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.farmacias.badge;
  if (["medico","novo-medico","consulta","nova-consulta"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.consultas.badge;
  if (["exame","novo-exame","hidratacao"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.exames.badge;
  if (["cirurgia","nova-cirurgia","sintoma","novo-registro","alergia","cartao"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.registros.badge;
  if (["renovacao","nova-renovacao","novo-documento","novo-documento-saude","cid","documento"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.documentos.badge;
  if (id === "lembrete") return SEMANTIC_DOMAIN_PALETTE.medicamentos.badge;
  return "bg-surface-raised/55 text-ink-secondary border-surface-border/50";
}

export function getIa20CreateAccent(id: string): string {
  if (["medico","novo-medico","consulta","nova-consulta"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.consultas.accentButton;
  if (["medicamento","novo-medicamento","dose-unica"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.medicamentos.accentButton;
  if (["farmacia","nova-farmacia","hospital","novo-hospital","local","novo-local","nova-retirada","novo-fornecimento","tratamento","novo-tratamento"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.farmacias.accentButton;
  if (["exame","novo-exame"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.exames.accentButton;
  if (["renovacao","nova-renovacao","novo-documento","novo-documento-saude"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.documentos.accentButton;
  if (["novo-registro","sintoma","cirurgia","nova-cirurgia","cartao"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.registros.accentButton;
  if (["nova-senha","novo-cofre"].includes(id))
    return SEMANTIC_DOMAIN_PALETTE.seguranca.accentButton;
  return SEMANTIC_DOMAIN_PALETTE.saude.accentButton;
}

/** Shared colors for Saúde quick access and the same Compose visual language. */
export function getIa20ShortcutTone(href: string): {surface:string;icon:string} {
  if (href==="/saude/medicamentos")
    return {surface:SEMANTIC_DOMAIN_PALETTE.medicamentos.surface,icon:SEMANTIC_DOMAIN_PALETTE.medicamentos.icon};
  if (href==="/saude/retiradas" || href==="/saude/fornecimento")
    return {surface:SEMANTIC_DOMAIN_PALETTE.farmacias.surface,icon:SEMANTIC_DOMAIN_PALETTE.farmacias.icon};
  if (href==="/saude/consultas" || href==="/saude/rede")
    return {surface:SEMANTIC_DOMAIN_PALETTE.consultas.surface,icon:SEMANTIC_DOMAIN_PALETTE.consultas.icon};
  if (href==="/saude/exames" || href==="/saude/careflow/pressao")
    return {surface:SEMANTIC_DOMAIN_PALETTE.exames.surface,icon:SEMANTIC_DOMAIN_PALETTE.exames.icon};
  if (href==="/saude/careflow/sintomas")
    return {surface:SEMANTIC_DOMAIN_PALETTE.registros.surface,icon:SEMANTIC_DOMAIN_PALETTE.registros.icon};
  return {surface:"border-surface-border/70 bg-surface/75 focus-visible:outline-white",icon:"text-ink-secondary"};
}
