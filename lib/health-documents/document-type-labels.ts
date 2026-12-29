/**
 * Canonical zero-dependency authority for document type labels and search terms.
 * Unifies the labels presented in forms, details, and archive views with every
 * local/global search index without adding runtime bundle dependencies.
 */
import type { Document, DocumentType } from "@/lib/types";

export const CANONICAL_DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  rg: "RG",
  cpf: "CPF",
  cnh: "CNH",
  certidao_nascimento: "Certidão de Nascimento",
  titulo_eleitor: "Título de Eleitor",
  certificado: "Certificado",
  carteira_trabalho: "Carteira de Trabalho",
  passaporte: "Passaporte",
  dispensa_militar: "Dispensa Militar",
  receita: "Receita Médica",
  prontuario: "Prontuário Médico",
  documento_sus: "Documento de fornecimento SUS",
  lme: "LME — solicitação de medicamentos",
  laudo: "Laudo ou Parecer",
  encaminhamento: "Encaminhamento",
  consulta: "Documento de Consulta",
  cirurgia: "Documento de Cirurgia",
  exame_sangue: "Exame Laboratorial",
  exame_imagem: "Exame de Imagem",
  credencial: "Credencial",
  outro: "Outro Documento",
};

const COMPACT_DOCUMENT_TYPE_LABELS: Partial<Record<DocumentType, string>> = {
  receita: "Receita",
  prontuario: "Prontuário",
  documento_sus: "Fornecimento SUS",
  lme: "LME",
  laudo: "Laudo",
  encaminhamento: "Encaminhamento",
  consulta: "Consulta",
  cirurgia: "Cirurgia",
  exame_sangue: "Exame Laboratorial",
  exame_imagem: "Exame de Imagem",
};

export function getDocumentTypeSearchTerms(type: Document["type"]): string[] {
  const terms = new Set<string>();
  if (typeof type === "string" && type.trim()) {
    terms.add(type);
    terms.add(type.replace(/_/g, " "));
  }
  const compact = COMPACT_DOCUMENT_TYPE_LABELS[type];
  if (compact) terms.add(compact);
  const canonical = CANONICAL_DOCUMENT_TYPE_LABELS[type];
  if (canonical) terms.add(canonical);
  if (terms.size === 0) terms.add("Documento");
  return [...terms];
}
