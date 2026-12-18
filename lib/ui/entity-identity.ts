import type { SemanticDomain } from "@/lib/ui/semantic-palette";

export type CanonicalEntityKind =
  | "person"
  | "medicamento"
  | "tratamento"
  | "medico"
  | "farmacia"
  | "consulta"
  | "exame"
  | "cirurgia"
  | "documento"
  | "local_saude"
  | "cid"
  | "hospital"
  | "unknown";

export interface CanonicalEntityAvatar {
  type:
    | "medication"
    | "treatment"
    | "person"
    | "doctor"
    | "pharmacy"
    | "document"
    | "exam"
    | "consulta"
    | "surgery"
    | "location"
    | "icon";
  formato?: string | null;
  cores?: string[] | null;
  icone?: string | null;
  cor?: string | null;
  initials?: string;
  photoUrl?: string | null;
}

export interface CanonicalEntityIdentity {
  id: string;
  kind: CanonicalEntityKind;
  name: string;
  subtitle?: string;
  semanticDomain: SemanticDomain;
  personId?: string;
  avatar: CanonicalEntityAvatar;
}

function initialsOf(name: string | null | undefined, fallback = "?"): string {
  const clean = (name ?? "").trim();
  if (!clean) return fallback;
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function resolvePersonIdentity(
  person: { id?: string; nome?: string | null; cor?: string | null; foto_url?: string | null } | null | undefined
): CanonicalEntityIdentity {
  if (!person?.id || !person.nome?.trim()) {
    return {
      id: person?.id ?? "",
      kind: "person",
      name: "Pessoa não identificada",
      semanticDomain: "saude",
      avatar: { type: "person", initials: "?" },
    };
  }
  return {
    id: person.id,
    kind: "person",
    name: person.nome.trim(),
    semanticDomain: "saude",
    personId: person.id,
    avatar: {
      type: "person",
      initials: initialsOf(person.nome),
      cor: person.cor ?? null,
      photoUrl: person.foto_url ?? null,
    },
  };
}

export function resolveMedicationIdentity(
  med: {
    id?: string;
    nome?: string | null;
    dosagem?: string | null;
    forma_farmaceutica?: string | null;
    formato?: string | null;
    cores?: string[] | null;
    person_id?: string;
  } | null | undefined
): CanonicalEntityIdentity {
  if (!med?.id || !med.nome?.trim()) {
    return {
      id: med?.id ?? "",
      kind: "medicamento",
      name: "Vínculo não encontrado",
      semanticDomain: "medicamentos",
      avatar: { type: "medication" },
    };
  }
  const subtitle = [med.dosagem?.trim(), med.forma_farmaceutica?.trim()].filter(Boolean).join(" · ") || undefined;
  return {
    id: med.id,
    kind: "medicamento",
    name: med.nome.trim(),
    subtitle,
    semanticDomain: "medicamentos",
    personId: med.person_id,
    avatar: {
      type: "medication",
      formato: med.formato ?? null,
      cores: med.cores ?? null,
    },
  };
}

export function resolveTreatmentIdentity(
  treatment: {
    id?: string;
    nome?: string | null;
    titulo?: string | null;
    icone?: string | null;
    cor?: string | null;
    person_id?: string;
  } | null | undefined
): CanonicalEntityIdentity {
  const label = treatment?.nome?.trim() || treatment?.titulo?.trim();
  if (!treatment?.id || !label) {
    return {
      id: treatment?.id ?? "",
      kind: "tratamento",
      name: "Vínculo não encontrado",
      semanticDomain: "saude",
      avatar: { type: "treatment" },
    };
  }
  return {
    id: treatment.id,
    kind: "tratamento",
    name: label,
    semanticDomain: "saude",
    personId: treatment.person_id,
    avatar: {
      type: "treatment",
      icone: treatment.icone ?? null,
      cor: treatment.cor ?? null,
    },
  };
}

export function resolveDoctorIdentity(
  doctor: { id?: string; nome?: string | null; especialidade?: string | null; crm?: string | null } | null | undefined
): CanonicalEntityIdentity {
  if (!doctor?.id || !doctor.nome?.trim()) {
    return {
      id: doctor?.id ?? "",
      kind: "medico",
      name: "Vínculo não encontrado",
      semanticDomain: "profissionais",
      avatar: { type: "doctor", initials: "M" },
    };
  }
  const subtitle = [doctor.especialidade?.trim(), doctor.crm?.trim() ? `CRM ${doctor.crm.trim()}` : ""].filter(Boolean).join(" · ") || undefined;
  return {
    id: doctor.id,
    kind: "medico",
    name: doctor.nome.trim(),
    subtitle,
    semanticDomain: "profissionais",
    avatar: {
      type: "doctor",
      initials: initialsOf(doctor.nome, "M"),
    },
  };
}

export function resolvePharmacyIdentity(
  pharmacy: { id?: string; nome?: string | null; bairro?: string | null; cidade?: string | null; endereco?: string | null } | null | undefined
): CanonicalEntityIdentity {
  if (!pharmacy?.id || !pharmacy.nome?.trim()) {
    return {
      id: pharmacy?.id ?? "",
      kind: "farmacia",
      name: "Vínculo não encontrado",
      semanticDomain: "farmacias",
      avatar: { type: "pharmacy", initials: "F" },
    };
  }
  const subtitle =
    [pharmacy.bairro?.trim(), pharmacy.cidade?.trim()].filter(Boolean).join(" · ") ||
    pharmacy.endereco?.trim() ||
    undefined;
  return {
    id: pharmacy.id,
    kind: "farmacia",
    name: pharmacy.nome.trim(),
    subtitle,
    semanticDomain: "farmacias",
    avatar: {
      type: "pharmacy",
      initials: initialsOf(pharmacy.nome, "F"),
    },
  };
}

export function resolveDocumentIdentity(
  doc: { id?: string; title?: string | null; type?: string | null; person_id?: string } | null | undefined
): CanonicalEntityIdentity {
  if (!doc?.id) {
    return {
      id: "",
      kind: "documento",
      name: "Documento",
      semanticDomain: "documentos",
      avatar: { type: "document" },
    };
  }
  return {
    id: doc.id,
    kind: "documento",
    name: doc.title?.trim() || "Documento",
    subtitle: doc.type?.trim() || undefined,
    semanticDomain: "documentos",
    personId: doc.person_id,
    avatar: { type: "document" },
  };
}
