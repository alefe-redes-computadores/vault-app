"use client";

export interface FormStepHeaderProps {
  step: number;
  total: number;
  label?: string;
  className?: string;
}

export function FormStepHeader({ step, total, label, className = "" }: FormStepHeaderProps) {
  const safeTotal = Math.max(1, total);
  const safeStep = Math.min(safeTotal, Math.max(1, step));
  const percent = Math.round((safeStep / safeTotal) * 100);

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-ink-secondary">{label ?? "Etapa do preenchimento"}</span>
        <span className="font-semibold tabular-nums text-ink-primary">
          {safeStep} de {safeTotal}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label ? `${label}: ${safeStep} de ${safeTotal}` : `Etapa ${safeStep} de ${safeTotal}`}
        aria-valuemin={1}
        aria-valuemax={safeTotal}
        aria-valuenow={safeStep}
        className="h-1.5 overflow-hidden rounded-full bg-surface-raised"
      >
        <div
          className="h-full rounded-full bg-emerald-400 transition-[width] duration-200 motion-reduce:transition-none"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
