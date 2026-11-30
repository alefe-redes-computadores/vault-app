import type { HealthInsightContext } from "../health-insights";
import type { BrainV5Alert } from "./brain-v5";

const DAY_MS = 86_400_000;

function timestamp(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const civil = value.slice(0, 10);
  const day = Date.parse(civil + "T00:00:00Z");
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== civil) return null;
  const result = Date.parse(value);
  return Number.isFinite(result) ? result : null;
}

/** Material change in the ledger is distinct from clinical event time and source review. */
export function brainAnalysisAgeDays(changedAt: string, asOf: string): number | null {
  const change = timestamp(changedAt);
  const now = timestamp(asOf);
  return change === null || now === null || change > now ? null : (now - change) / DAY_MS;
}

const entityLabels = {
  medicamento: "Medicamento",
  tratamento: "Tratamento",
  consulta: "Consulta",
  exame: "Exame",
  cirurgia: "Cirurgia",
  registro: "Registro de saúde",
  retirada: "Retirada",
} as const;

type EntityKind = keyof typeof entityLabels;
type ScopedName = { id?: string; user_id?: string; person_id?: string; label?: string | null };

export type BrainEvidenceContext = {
  analysisAgeDays: number | null;
  windowDays: number | null;
  limitations: "has_material" | "insufficient";
  relations: Array<{ kind: EntityKind; id: string; label: string; kindLabel: string }>;
};

export function projectBrainEvidenceContext(
  alert: BrainV5Alert,
  scope: { userId?: string; personId?: string | null },
  context: HealthInsightContext | null | undefined,
  asOf: string,
): BrainEvidenceContext | null {
  const { userId, personId } = scope;
  if (!userId || !personId || alert.person_id !== personId ||
      context?.userId !== userId || context.personId !== personId) return null;

  const { snapshot } = alert;
  const sources: Record<EntityKind, () => ScopedName[]> = {
    medicamento: () => context.medicamentos.map(row => ({ ...row, label: row.nome })),
    tratamento: () => context.tratamentos.map(row => ({ ...row, label: row.nome })),
    consulta: () => context.consultas.map(row => ({ ...row, label: row.especialidade })),
    exame: () => context.exames.map(row => ({ ...row, label: row.nome })),
    cirurgia: () => context.cirurgias.map(row => ({ ...row, label: row.procedimento })),
    registro: () => context.registrosSaude.map(row => ({ ...row, label: row.nome })),
    retirada: () => context.retiradas.map(row => ({ ...row, label: row.medicamento_nome })),
  };
  const kind = snapshot.entidade_tipo;
  const refs = [
    ...[snapshot.entidade_id, ...(snapshot.entidade_ids ?? [])].map(id => ({ tipo: kind, id })),
    ...(snapshot.relacoes_contextuais ?? []),
  ];
  const indexes = new Map<EntityKind, Map<string, ScopedName | null>>();
  const relations: BrainEvidenceContext["relations"] = [];
  const seen = new Set<string>();
  for (const ref of refs) {
    if (!ref?.tipo || typeof ref.id !== "string" || !ref.id.trim() ||
        !Object.prototype.hasOwnProperty.call(sources, ref.tipo)) continue;
    const type = ref.tipo as EntityKind;
    const key = JSON.stringify([type, ref.id]);
    if (seen.has(key)) continue;
    seen.add(key);

    let index = indexes.get(type);
    if (!index) {
      index = new Map();
      for (const row of sources[type]()) {
        if (!row.id || row.user_id !== userId || row.person_id !== personId) continue;
        index.set(row.id, index.has(row.id) ? null : row);
      }
      indexes.set(type, index);
    }
    const row = index.get(ref.id);
    if (row) relations.push({ kind: type, id: ref.id, kindLabel: entityLabels[type], label: row.label?.trim() || entityLabels[type] });
  }

  const hasEvidence = snapshot.evidencias.some(item => item.trim()) ||
    snapshot.fontes_internas.some(item => item.trim()) || snapshot.fontes_externas.length > 0;
  return {
    analysisAgeDays: brainAnalysisAgeDays(alert.last_detected_at, asOf),
    windowDays: typeof snapshot.periodo_dias === "number" && Number.isInteger(snapshot.periodo_dias) &&
      snapshot.periodo_dias > 0 ? snapshot.periodo_dias : null,
    limitations: hasEvidence && snapshot.kind !== "data_quality" ? "has_material" : "insufficient",
    relations,
  };
}
