"use client";

import { CheckCircle2 } from "lucide-react";
import { DOSE_UNITS, readDoseUnit, type DoseUnitFields } from "@/lib/dose-premium/historical-unit";

export function formatRecognizedUnitLabel(unit: DoseUnitFields): string {
  const parsed = readDoseUnit(unit);
  if (parsed.state !== "known" || !parsed.fields.unidade_dose) return "Unidade não informada";
  const code = parsed.fields.unidade_dose;
  return code === "custom"
    ? (parsed.fields.unidade_dose_rotulo ?? "Outra unidade")
    : DOSE_UNITS[code][0];
}

export function RecognizedUnitCard({
  unit,
  source,
  disabled = false,
  onChangeRequest,
}: {
  unit: DoseUnitFields;
  source: "cadastro" | "aparelho";
  disabled?: boolean;
  onChangeRequest: () => void;
}) {
  const unitLabel = formatRecognizedUnitLabel(unit);

  return (
    <div
      className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.06] px-3 py-2.5"
      aria-label="Unidade reconhecida"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-300">
          <CheckCircle2 size={16} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-emerald-300">Unidade reconhecida</p>
          <p className="truncate text-sm font-semibold text-ink-primary">Unidade: {unitLabel}</p>
          <p className="text-[10px] text-ink-muted">
            {source === "cadastro" ? "Preferência salva no cadastro" : "Lembrada neste aparelho"}
          </p>
        </div>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={onChangeRequest}
        className="min-h-11 shrink-0 rounded-xl border border-surface-border bg-surface px-3 text-xs font-semibold text-ice disabled:opacity-40"
      >
        Alterar
      </button>
    </div>
  );
}
