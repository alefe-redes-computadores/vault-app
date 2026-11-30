/** Versioned, additive metadata for the existing Brain snapshot. No new ledger or writer. */
export type ProducerEvidence = {
  version: 1;
  producer: string;
  kind: "fato_registrado" | "evidencia_documental" | "observacao_calculada" | "inferencia_sustentada" | "hipotese" | "conhecimento_externo" | "evidencia_insuficiente";
  label: string;
  limitation: string;
  refs: Array<{ kind: "medicamento" | "dose_log" | "documento" | "tratamento" | "consulta" | "exame" | "cirurgia" | "registro" | "retirada" | "renovacao" | "fornecimento" | "fornecimento_ciclo"; id: string }>;
  /** Civil observation date/window, not an invented clinical timestamp. */
  window?: { from: string; to: string };
};
