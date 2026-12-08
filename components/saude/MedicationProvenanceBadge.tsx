import { Factory } from "lucide-react";
import { manufacturerIdentity } from "@/lib/medications/manufacturer-experience";
import { recognizedManufacturerM129 } from "@/lib/medications/manufacturer-catalog-m129";

type Source = "etiqueta" | "ultima_aquisicao";
/**
 * M149 — visual comum, nome curto como na etiqueta compacta já existente.
 * Origem fica no ícone, tooltip e aria-label, nunca é inferida.
 * Nenhuma marca aqui prova a fabricante das embalagens físicas em uso.
 */
export function MedicationProvenanceBadge({ name, source, listEvidence }: { name?: string | null; source: Source; listEvidence?: string }) {
  const raw = (name || "").trim();
  if (!raw || /^(?:n[aã]o informad[oa]|desconhecid[oa]|n[aã]o identificad[oa])$/i.test(raw)) return null;
  const recognized = recognizedManufacturerM129(raw);
  const identity = recognized
    ? { label: recognized.label, color: recognized.color }
    : manufacturerIdentity(raw);
  const latest = source==="ultima_aquisicao";
  const detail = latest
    ? `Fabricante informado na última aquisição registrada: ${identity.label}. Não identifica automaticamente o estoque físico atual.`
    : `Laboratório declarado na etiqueta cadastrada: ${identity.label}. Não comprova fabricação da última aquisição.`;
  const Icon = Factory; // A35: mesmo desenho de referência; aria-label mantém a fonte real.

  return (
    <span
      data-provenance={source}
      {...(listEvidence!==undefined?{"data-vault-h01-manufacturer":true,"data-vault-guardian-laboratory-badge":"true","data-vault-r5-context":"fabricante"}:{})}
      title={listEvidence??detail}
      aria-label={detail}
      className={listEvidence!==undefined?"font-medium text-ink-secondary":"inline-flex min-h-6 max-w-full items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold leading-snug"}
      style={{ color: identity.color, borderColor: `${identity.color}55`, backgroundColor: `${identity.color}13` }}
    >
      <Icon size={12} className="shrink-0" style={{ color: identity.color }} aria-hidden="true" data-vault-guardian-factory="true" />
      {listEvidence!==undefined?identity.label:<span className="min-w-0 truncate">{identity.label}</span>}
    </span>
  );
}
