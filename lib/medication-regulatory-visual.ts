import type { Medicamento, TipoReceita } from "@/lib/types";
import type {
  MedicationReference,
  MedicationRegulatoryPrescriptionModelCode,
} from "@/lib/medication-intelligence/types";
import { isMedicationRegulatoryRuleActive } from "@/lib/medication-catalog/regulatory";
import { documentedSaleExemptionH03 } from "@/lib/medication-catalog/sale-exemption-h03";

export type MedicationRegulatoryTone =
  | "neutral"
  | "red"
  | "black"
  | "blue"
  | "yellow"
  | "unknown";

/** A class evidenced by the catalog is descriptive, not a patient-specific prescription.
 * Applicability and product/presentation confidence remain independent. */
export type MedicationRegulatoryClassEvidence = {
  label: string;
  modelCode: MedicationRegulatoryPrescriptionModelCode | "isento_prescricao";
  sourceLabel: string;
  scope: "product" | "substance" | "reference";
  railColor: string;
  declaredType?: TipoReceita;
  regulatoryClass?: string;
  verifiedAt?: string;
};
export type MedicationRegulatoryVisual = {
  tone: MedicationRegulatoryTone;
  label: string;
  detail: string;
  verified: boolean;
  sourceLabel?: string;
  classEvidence?: MedicationRegulatoryClassEvidence;
  reviewReasons?: readonly string[];
  identifiedIngredients?: readonly string[];
  referenceIdentity?: "confirmed" | "compatible" | "possible_divergence" | "unvalidated";
  accent: string;
  badgeClass: string;
};

export type MedicationRegulatorySurface = {
  accent: string;
  rail: string;
  badgeClass: string;
  iconClass: string;
  dotClass: string;
  glowClass: string;
};

/** M109 R2 — abreviação visual; nunca altera a classificação regulatória. */
export function medicationRegulatoryShortLabel(
  profile?: Pick<MedicationRegulatoryVisual, "label" | "verified"> | null,
  fallback?: string | null
): string {
  if (profile?.verified === false) return "Receita n/c";
  const label = `${profile?.label || fallback || "Receita"}`.trim();
  if (/notifica[cç][aã]o\s+b2/i.test(label)) return "Notif. B2";
  if (/notifica[cç][aã]o\s+b/i.test(label)) return "Notif. B";
  if (/notifica[cç][aã]o\s+a/i.test(label)) return "Notif. A";
  if (/isento de prescri[cç][aã]o/i.test(label)) return "Isento";
  if (/receita comum/i.test(label)) return "Comum";
  if (/especial|controle/i.test(label)) return "Especial";
  return "Receita";
}

// VAULT_REGULATORY_IDENTITY_V59
const UNKNOWN: MedicationRegulatoryVisual = {
  tone: "unknown",
  label: "Classificação não confirmada",
  detail:
    "O Vault ainda não confirmou uma classificação regulatória para este medicamento.",
  verified: false,
  accent: "#64748b",
  badgeClass:
    "border-slate-500/30 bg-slate-500/10 text-slate-300",
};

export function medicationRegulatoryListIdentity(profile?: Pick<MedicationRegulatoryVisual, "label" | "verified" | "classEvidence"> | null) {
  const classes: Readonly<Record<string,{label:string;color:string}>> = {
    "Receita comum": {label:"Comum",color:"#94a3b8"},
    "Isento de prescrição": {label:"Isento",color:"#94a3b8"},
    "Controle especial": {label:"Especial",color:"#cbd5e1"},
    "Notificação A": {label:"Amarela",color:"#eab308"},
    "Notificação B": {label:"Azul B",color:"#3b82f6"},
    "Notificação B2": {label:"Azul B2",color:"#3b82f6"},
    "Notificação especial": {label:"Especial",color:"#fb7185"},
  };
  const label = profile?.classEvidence?.label || (profile?.verified ? profile.label : undefined);
  return label && Object.prototype.hasOwnProperty.call(classes,label) ? classes[label] : null;
}

function visualForModel(
  code?: MedicationRegulatoryPrescriptionModelCode,
  model?: string
): MedicationRegulatoryVisual | null {
  const source = "Catálogo regulatório";

  switch (code) {
    case "notificacao_b":
      return {
        tone: "blue",
        label: "Notificação B",
        detail: model || "Receituário de controle especial",
        verified: true,
        sourceLabel: source,
        accent: "#60a5fa",
        badgeClass:
          "border-sky-400/35 bg-sky-400/10 text-sky-200",
      };

    case "notificacao_b2":
      return {
        tone: "blue",
        label: "Notificação B2",
        detail: model || "Receituário de controle especial",
        verified: true,
        sourceLabel: source,
        accent: "#60a5fa",
        badgeClass:
          "border-sky-400/35 bg-sky-400/10 text-sky-200",
      };

    case "notificacao_a":
      return {
        tone: "yellow",
        label: "Notificação A",
        detail: model || "Receituário de controle especial",
        verified: true,
        sourceLabel: source,
        accent: "#facc15",
        badgeClass:
          "border-yellow-400/35 bg-yellow-400/10 text-yellow-300",
      };

    case "notificacao_retinoides":
      return {
        tone: "red",
        label: "Notificação especial",
        detail: model || "Retinoides de uso sistêmico",
        verified: true,
        sourceLabel: source,
        accent: "#fb7185",
        badgeClass:
          "border-rose-400/35 bg-rose-400/10 text-rose-300",
      };

    case "notificacao_talidomida":
      return {
        tone: "red",
        label: "Notificação especial",
        detail: model || "Talidomida",
        verified: true,
        sourceLabel: source,
        accent: "#fb7185",
        badgeClass:
          "border-rose-400/35 bg-rose-400/10 text-rose-300",
      };

    case "receita_controle_especial":
      return {
        tone: "neutral",
        label: "Controle especial",
        detail: model || "Receita de controle especial",
        verified: true,
        sourceLabel: source,
        accent: "#cbd5e1",
        badgeClass:
          "border-slate-300/35 bg-slate-300/10 text-slate-100",
      };

    case "receita_comum":
      return {
        tone: "neutral",
        label: "Receita comum",
        detail: model || "Venda sob prescrição",
        verified: true,
        sourceLabel: source,
        accent: "#cbd5e1",
        badgeClass:
          "border-slate-300/25 bg-slate-300/10 text-slate-200",
      };

    default:
      return null;
  }
}

function visualForLegacy(
  type?: TipoReceita
): MedicationRegulatoryVisual {
  // VAULT_REGULATORY_FALLBACK_V70
  if (!type) return UNKNOWN;
  if (type === "comum") return {tone:"neutral",label:"Receita informada",detail:"Classificação registrada no cadastro; o catálogo não confirmou este regime.",verified:false,sourceLabel:"Cadastro do Vault",accent:"#94a3b8",badgeClass:"border-slate-400/25 bg-slate-400/[0.07] text-slate-300"};

  const values: Record<
    Exclude<TipoReceita, "comum">,
    MedicationRegulatoryVisual
  > = {
    amarela: {
      tone: "yellow",
      label: "Receita amarela informada",
      detail:
        "Classificação registrada no cadastro; o catálogo não confirmou este regime.",
      verified: false,
      accent: "#facc15",
      badgeClass:
        "border-yellow-400/30 bg-yellow-400/10 text-yellow-300",
    },
    azul: {
      tone: "blue",
      label: "Receita azul informada",
      detail:
        "Classificação registrada no cadastro; o catálogo não confirmou este regime nem a tarja da embalagem.",
      verified: false,
      accent: "#60a5fa",
      badgeClass:
        "border-sky-400/30 bg-sky-400/10 text-sky-200",
    },
    branca: {
      tone: "neutral",
      label: "Controle informado",
      detail:
        "Classificação registrada no cadastro; o catálogo não confirmou controle especial para esta referência.",
      verified: false,
      accent: "#cbd5e1",
      badgeClass:
        "border-slate-300/30 bg-slate-300/10 text-slate-200",
    },
  };

  return values[type];
}

export function resolveMedicationRegulatoryVisual(
  medication: Medicamento,
  reference?: MedicationReference | null,
  at = new Date()
): MedicationRegulatoryVisual {
  const rules = (
    reference?.regulatoryRules || []
  ).filter((rule) =>
    isMedicationRegulatoryRuleActive(rule, at)
  );

  if (rules.length) {
    const safeRules = rules.filter(
      (rule) =>
        !rule.hasMalformedExceptions &&
        (rule.exceptions?.length || 0) === 0
    );

    const visuals = safeRules
      .map((rule) =>
        visualForModel(
          rule.prescriptionModelCode,
          rule.prescriptionModel
        )
      )
      .filter(
        (
          item
        ): item is MedicationRegulatoryVisual =>
          Boolean(item)
      );

    const unique = new Map(
      visuals.map((item) => [
        `${item.tone}:${item.label}`,
        item,
      ])
    );

    // A single remaining visual is not proof if another active rule is
    // conditional, malformed, unsupported or lacks an official source.
    // The descriptive lane must not silently ignore such a rule.
    if (unique.size === 1 && safeRules.length === rules.length &&
      visuals.length === rules.length &&
      rules.every(rule=>rule.sources?.some(source=>(source.authority==="anvisa"||source.authority==="ministerio_saude")&&source.active!==false)) &&
      rules.every(rule=>rule.prescriptionModelCode===safeRules[0]?.prescriptionModelCode)) {
      const visual =
        [...unique.values()][0];

      const sourceLabel = rules
        .flatMap((rule) => rule.sources || [])
        .map((source) => source.label)
        .filter(Boolean)[0];

      const rule = safeRules[0];
      const classEvidence = safeRules.length === rules.length && visuals.length === rules.length &&
        rule?.prescriptionModelCode &&
        rules.every(r => r.sources?.some(source => (source.authority === "anvisa" || source.authority === "ministerio_saude")&&source.active!==false)) &&
        rules.every(r => r.prescriptionModelCode === rule.prescriptionModelCode)
        ? {
            label: visual.label,
            modelCode: rule.prescriptionModelCode,
            sourceLabel: rules.flatMap(r=>r.sources||[]).find(s=>(s.authority==="anvisa"||s.authority==="ministerio_saude")&&s.active!==false)?.label || visual.sourceLabel || "Catálogo regulatório",
            declaredType: rule.vaultPrescriptionType && rules.every(r=>r.vaultPrescriptionType===rule.vaultPrescriptionType) ? rule.vaultPrescriptionType : undefined,
            regulatoryClass: rule.regulatoryClass && rules.every(r=>r.regulatoryClass===rule.regulatoryClass) ? rule.regulatoryClass : undefined,
            verifiedAt: rules.every(r=>r.verifiedAt) ? rules.map(r=>r.verifiedAt!).sort()[0] : undefined,
            scope: rule.subjectId ? "substance" : reference?.regulatoryIdentity?.referenceType || "reference",
            railColor: visual.label === "Receita comum" ? "#94a3b8" : getMedicationRegulatorySurface(visual).rail,
          } satisfies MedicationRegulatoryClassEvidence
        : undefined;
      return {
        ...visual,
        sourceLabel:
          sourceLabel ||
          visual.sourceLabel,
        ...(classEvidence ? {classEvidence} : {}),
      };
    }

    // Regra ANVISA ambígua/excepcionada não autoriza
    // inventar classificação. Preserva o tipo manual.
    return visualForLegacy(
      medication.tipo_receita
    );
  }

  // An exemption from the exact association is descriptive, never a patient
  // prescription or permission to replace a declared clinical record.
  const exemption=documentedSaleExemptionH03(medication,reference,at);
  if(exemption)return {tone:"neutral",label:exemption.label,detail:"Classificação de venda da apresentação confirmada; não altera a receita ou a orientação registrada.",verified:true,sourceLabel:exemption.sourceLabel,accent:"#94a3b8",badgeClass:"border-slate-300/25 bg-slate-300/10 text-slate-200",classEvidence:{label:exemption.label,modelCode:"isento_prescricao",sourceLabel:exemption.sourceLabel,scope:"product",railColor:"#94a3b8",verifiedAt:exemption.verifiedAt}};
  return visualForLegacy(
    medication.tipo_receita
  );
}

export function getMedicationRegulatorySurface(
  profile?: MedicationRegulatoryVisual | null,
  fallbackAccent?: string | null
): MedicationRegulatorySurface {
  const tone =
    profile?.tone || "unknown";

  // VAULT_REGULATORY_CONFIDENCE_V95_2
  if (profile && !profile.verified) {
    // Exibe a COR DECLARADA, mas os textos/ícones nunca afirmam verificação.
    const declared = profile.tone !== "unknown";
    const accent = declared ? (profile.accent || fallbackAccent || "#64748b") : "#64748b";
    return {
      accent,
      rail: accent,
      badgeClass: profile.badgeClass,
      iconClass: "border-slate-500/25 bg-slate-500/[0.08] text-slate-300",
      dotClass: "border-slate-400/25",
      glowClass: "",
    };
  }

  if (tone === "blue") {
    return {
      accent: profile?.accent || "#60a5fa",
      rail: "#3b82f6",
      badgeClass: profile?.badgeClass || "border-sky-400/35 bg-sky-400/10 text-sky-200",
      iconClass: "border-sky-400/25 bg-sky-400/10 text-sky-200",
      dotClass: "border-sky-300/30",
      glowClass: "",
    };
  }

  if (tone === "black") {
    return {
      accent: "#cbd5e1",
      rail: "#94a3b8",
      badgeClass:
        "border-slate-300/35 bg-black/70 text-slate-100 ring-1 ring-inset ring-white/10",
      iconClass:
        "border-slate-300/30 bg-black/65 text-slate-100 ring-1 ring-inset ring-white/10",
      dotClass:
        "border-slate-200/45",
      glowClass:
        "shadow-[0_0_0_1px_rgba(148,163,184,0.12)]",
    };
  }

  if (tone === "yellow") {
    return {
      accent:
        profile?.accent || "#facc15",
      rail: "#eab308",
      badgeClass:
        profile?.badgeClass ||
        "border-yellow-400/30 bg-yellow-400/10 text-yellow-300",
      iconClass:
        "border-yellow-400/25 bg-yellow-400/10 text-yellow-300",
      dotClass:
        "border-yellow-200/30",
      glowClass: "",
    };
  }

  if (tone === "red") {
    return {
      accent:
        profile?.accent || "#fb7185",
      rail:
        profile?.accent || "#f43f5e",
      badgeClass:
        profile?.badgeClass ||
        "border-rose-400/30 bg-rose-400/10 text-rose-300",
      iconClass:
        "border-rose-400/25 bg-rose-400/10 text-rose-300",
      dotClass:
        "border-rose-200/30",
      glowClass: "",
    };
  }

  if (tone === "neutral") {
    return {
      accent:
        profile?.accent || "#e2e8f0",
      rail: "#cbd5e1",
      badgeClass:
        profile?.badgeClass ||
        "border-slate-300/25 bg-slate-300/10 text-slate-200",
      iconClass:
        "border-slate-200/25 bg-slate-100/10 text-slate-100",
      dotClass:
        "border-slate-200/30",
      glowClass: "",
    };
  }

  const accent =
    profile?.accent ||
    fallbackAccent ||
    "#64748b";

  return {
    accent,
    rail: accent,
    badgeClass:
      profile?.badgeClass ||
      "border-slate-500/30 bg-slate-500/10 text-slate-300",
    iconClass:
      "border-slate-500/25 bg-slate-500/10 text-slate-300",
    dotClass:
      "border-slate-400/25",
    glowClass: "",
  };
}
