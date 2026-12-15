'use client';

import { useEffect, useRef, useState } from 'react';
import { Calculator, Droplet, PackageCheck, ShieldCheck } from 'lucide-react';
import { explicitStockUnit } from '@/lib/dose-premium/stock-cycle';
import type { Medicamento } from '@/lib/types';
import { calculateLiquidPackageSS7, calculatePackageUnitsSS7, type PackageEvidenceSS7 } from '@/lib/health-supply/package-evidence-ss7';

export function MedicationPackageConversionSS7({ medication, onApply, onInvalidate, draftKey, suggestedVolume, onDraftApply, draftBalance = false, defaultOpen, applied }: {
  medication: Pick<Medicamento,'id'|'estoque_unidade_medida'> | null | undefined;
  onApply?: (evidence: PackageEvidenceSS7) => void;
  onDraftApply?: (evidence: Omit<PackageEvidenceSS7,'medicationId'|'confirmedAt'>) => void;
  draftBalance?: boolean;
  defaultOpen?: boolean;
  /** When supplied, the owning form is the authority for applied feedback. */
  applied?: boolean;
  onInvalidate?: () => void;
  draftKey?: string;
  suggestedVolume?: number | null;
}) {
  const [boxes, setBoxes] = useState('');
  const [unitsPerBox, setUnitsPerBox] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [feedback, setFeedback] = useState('');
  const unit = medication?.estoque_unidade_medida?.trim() || '';
  const [dropsPerMl, setDropsPerMl] = useState('');
  const stockUnit = explicitStockUnit(unit);
  const canApply = Boolean(onDraftApply || (medication?.id && onApply));
  const apply = (evidence: Omit<PackageEvidenceSS7,'medicationId'|'confirmedAt'>) => {
    if(onDraftApply) onDraftApply(evidence);
    else if(medication?.id && onApply) onApply({...evidence,medicationId:medication.id,confirmedAt:new Date().toISOString()});
  };
  const liquidStock = stockUnit === 'drop' || stockUnit === 'ml';
  useEffect(() => {
    if (!liquidStock || !draftKey) return;
    try {
      const draft: unknown = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null');
      if (Array.isArray(draft) && draft.length === 3 && draft.every(v => typeof v === 'string' && v.length <= 24)) {
        setBoxes(draft[0]); setUnitsPerBox(draft[1]); setDropsPerMl(draft[2]);
      }
    } catch { /* Storage is optional; edits still work in memory. */ }
  }, [draftKey,liquidStock]);
  const previousSuggestion = useRef<string | null>(null);
  useEffect(() => {
    if (!liquidStock) return;
    const previous = previousSuggestion.current;
    const next = suggestedVolume == null ? null : String(suggestedVolume);
    // Never silently replace a confirmed amount with a later catalogue suggestion.
    setUnitsPerBox(current => applied ? current : !current || current === previous ? (next ?? '') : current);
    previousSuggestion.current = next;
  }, [liquidStock,suggestedVolume,applied]);
  if (stockUnit === 'drop' || stockUnit === 'ml') {
    const numeric = (raw: string) => Number(raw.trim().replace(',', '.'));
    const factor = stockUnit === 'drop' && dropsPerMl.trim() ? numeric(dropsPerMl) : null;
    const liquid = calculateLiquidPackageSS7(numeric(boxes), numeric(unitsPerBox), factor, unit);
    const inputClass = 'mt-1 min-h-11 w-full rounded-xl border border-surface-border bg-surface-raised px-3 text-sm text-ink-primary';
    const edit = (field: 'bottles' | 'volume' | 'factor', value: string) => {
      const clipped = value.slice(0, 24);
      const draft = [boxes, unitsPerBox, dropsPerMl];
      const index = field === 'bottles' ? 0 : field === 'volume' ? 1 : 2;
      draft[index] = clipped;
      if (field === 'volume') previousSuggestion.current = null;
      [setBoxes, setUnitsPerBox, setDropsPerMl][index](clipped);
      if (draftKey) {
        try { sessionStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* Keep the in-memory draft. */ }
      }
      setFeedback('');
      onInvalidate?.();
    };
    return <details open={defaultOpen} className="mt-3 rounded-2xl border border-ice/20 bg-ice/[.04] p-3">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-ice"><Droplet size={16}/> Informar recebimento por frascos</summary>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="text-xs text-ink-muted">Frascos recebidos<input inputMode="numeric" value={boxes} onChange={e => edit('bottles',e.target.value)} className={inputClass}/></label>
        <label className="text-xs text-ink-muted">Volume por frasco (mL)<input inputMode="decimal" value={unitsPerBox} onChange={e => edit('volume',e.target.value)} className={inputClass}/></label>
      </div>
      {suggestedVolume != null && Number(unitsPerBox) === suggestedVolume && <p className="mt-2 text-xs text-ink-muted">Volume sugerido pela apresentação conferida. Você pode ajustar.</p>}
      {stockUnit === 'drop' && <label className="mt-3 block text-xs text-ink-muted">Gotas por mL conforme embalagem ou bula<input inputMode="decimal" value={dropsPerMl} onChange={e => edit('factor',e.target.value)} className={inputClass}/></label>}
      {liquid ? <p role="status" className="mt-3 rounded-xl bg-ice/10 p-3 text-xs text-ice">
        {stockUnit === 'drop' ? 'Entrada nominal no estoque' : 'Volume total recebido'} · <strong>{liquid.totalUnits.toLocaleString('pt-BR')} {stockUnit === 'drop' ? 'gotas' : 'mL'}</strong>
      </p> : stockUnit === 'drop' && boxes && unitsPerBox && !dropsPerMl ? <p role="status" className="mt-3 text-xs text-ink-muted">Conversão pendente. Confira a equivalência no frasco recebido ou informe diretamente o total em gotas.</p> : boxes && unitsPerBox ? <p role="status" className="mt-3 text-xs text-ink-muted">Confira a quantidade de frascos, o volume e a equivalência informados.</p> : null}
      <button type="button" disabled={!canApply || !liquid} onClick={() => {
        if (!canApply || !liquid) return;
        apply(liquid);
        setFeedback('Total aplicado à quantidade recebida.');
      }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-ice/10 text-xs font-bold text-ice disabled:opacity-40"><ShieldCheck size={15}/> Aplicar total conferido</button>
      {applied === undefined && feedback && <p role="status" className="mt-2 text-xs text-ice">{feedback}</p>}
    </details>;
  }
  if (stockUnit !== 'tablet' && stockUnit !== 'capsule') return null;
  const result = calculatePackageUnitsSS7(Number(boxes), Number(unitsPerBox), unit);
  const eligible = Boolean(canApply && result);
  return (
    <details open={defaultOpen} className="mt-3 rounded-2xl border border-emerald-400/20 bg-emerald-400/[.04] p-3">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-semibold text-emerald-200"><Calculator size={16}/> Informar por caixas fechadas (opcional)</summary>
      <p className="mt-2 text-xs leading-relaxed text-ink-muted">Informe o conteúdo real escrito na embalagem. O VAULT não presume 20, 30 ou outra quantidade por caixa. {draftBalance ? 'O cálculo apenas preenche o saldo informado. Não registra uma aquisição.' : 'Esta operação não modifica estoque até você confirmar e salvar a aquisição.'}</p>
      {medication && !unit ? <p role="status" className="mt-2 text-xs text-amber-300">Defina a unidade do estoque no cadastro antes de converter caixas.</p> : null}
      {medication && unit && !eligible && (boxes || unitsPerBox) && !result ? <p role="status" className="mt-2 text-xs text-amber-300">Confira números inteiros positivos e unidade compatível (comprimidos/cápsulas). Gotas, ml, frascos e caixas como unidade de saldo não são convertidos automaticamente.</p> : null}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="text-[11px] font-medium text-ink-muted">Caixas recebidas
          <input type="number" min="1" max="500" step="1" inputMode="numeric" value={boxes} onChange={e => {setBoxes(e.target.value);setConfirmed(false);setFeedback('');onInvalidate?.();}} placeholder="Ex.: 2" className="mt-1 min-h-11 w-full rounded-xl border border-surface-border bg-surface-raised px-3 text-sm text-ink-primary"/>
        </label>
        <label className="text-[11px] font-medium text-ink-muted">Unidades por caixa
          <input type="number" min="1" max="1000" step="1" inputMode="numeric" value={unitsPerBox} onChange={e => {setUnitsPerBox(e.target.value);setConfirmed(false);setFeedback('');onInvalidate?.();}} placeholder="Ex.: 20 ou 30" className="mt-1 min-h-11 w-full rounded-xl border border-surface-border bg-surface-raised px-3 text-sm text-ink-primary"/>
        </label>
      </div>
      {result ? <div className="mt-3 rounded-xl border border-ice/20 bg-ice/[.05] p-3 text-xs leading-relaxed text-ink-primary">
        <span className="flex items-center gap-1.5 font-bold"><PackageCheck size={15}/> Conferência de embalagem</span>
        <p className="mt-1">{result.packages} caixa(s) × {result.unitsPerPackage} {result.stockUnit} por caixa = <strong>{result.totalUnits} {result.stockUnit}</strong>{draftBalance ? ' de saldo informado.' : ' a adicionar.'}</p>
      </div> : null}
      <label className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-ink-secondary"><input type="checkbox" checked={confirmed} onChange={e=>{setConfirmed(e.target.checked);if(!e.target.checked){setFeedback('');onInvalidate?.();}}} className="mt-0.5 size-4 accent-emerald-400"/><span>Conferi a embalagem física e a unidade do cadastro. Quero usar esse total neste recebimento.</span></label>
      <button type="button" disabled={!eligible || !confirmed} onClick={() => {
        if (!canApply || !result) return;
        apply(result);
        setFeedback(draftBalance ? 'Saldo informado preenchido. Confira antes de salvar.' : 'Conversão aplicada à quantidade. Confira os demais dados antes de salvar a aquisição.');
      }} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 text-xs font-bold text-emerald-200 disabled:opacity-40"><ShieldCheck size={15}/> Aplicar total conferido</button>
      {applied === undefined && feedback ? <p role="status" className="mt-2 text-xs text-emerald-200">{feedback}</p> : null}
    </details>
  );
}
