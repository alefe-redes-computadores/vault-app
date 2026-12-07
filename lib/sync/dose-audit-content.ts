import { sameClinicalInstant } from "@/lib/dose-premium/compatibility";

const fields = ["id", "user_id", "person_id", "medicamento_id", "data", "horario", "dose_kind", "motivo"] as const;

export function compareDoseAuditContent(local: Record<string, unknown>, remote: Record<string, unknown>): boolean {
  const quantity = (value: unknown) => value == null ? null : Number(value);
  return fields.every(field => (local[field] ?? null) === (remote[field] ?? null))
    && quantity(local.quantidade) === quantity(remote.quantidade)
    && sameClinicalInstant(local.tomado_em, remote.tomado_em)
    && sameClinicalInstant(local.ignorado_em, remote.ignorado_em);
}
