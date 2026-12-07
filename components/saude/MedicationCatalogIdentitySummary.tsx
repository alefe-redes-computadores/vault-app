"use client";

import { memo } from "react";

type Props = {
  canonicalName: string;
  activeIngredients?: readonly string[] | null;
  activeIngredient?: string | null;
  authorityLabel: string;
  divergent: boolean;
  referenceType?: 'product'|'substance';
  manufacturer?: string;
  registrationNumber?: string;
  presentations?: readonly string[];
  officialForm?: string;
  regulatoryEvidence?: {label:string;classification?:string;source?:string;verified:boolean};
};

/** Mostra a origem da referência sem concluir validade da receita ou identificação clínica. */
export const MedicationCatalogIdentitySummary = memo(function MedicationCatalogIdentitySummary({canonicalName,activeIngredients,activeIngredient,authorityLabel,divergent,referenceType,manufacturer,registrationNumber,presentations,officialForm,regulatoryEvidence}:Props) {
  const ingredient = activeIngredients?.join(" + ") || activeIngredient;
  return <div className="min-w-0" aria-label="Identidade da referência selecionada">
    <div className="flex flex-wrap items-center gap-2">
      <p className="text-[9px] font-bold uppercase tracking-[0.14em] text-violet-300">Referência selecionada</p>
      <span className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold ${divergent ? "border-amber-400/25 bg-amber-400/10 text-amber-300" : "border-sky-400/20 bg-sky-400/[0.07] text-sky-200"}`}>{authorityLabel}</span>
    </div>
    <p className="mt-1.5 break-words text-sm font-semibold text-ink-primary">{canonicalName}</p>
    <p className="mt-1 text-xs text-ink-muted">{referenceType==='product'?'Produto identificado no catálogo':referenceType==='substance'?'Referência geral por princípio ativo':'Referência farmacêutica'}</p>
    {manufacturer&&<p className="mt-1 break-words text-xs text-ink-primary">Fabricante no registro: {manufacturer}</p>}
    {registrationNumber&&<p className="mt-1 break-words text-xs text-ink-muted">Registro: {registrationNumber}</p>}
    {ingredient ? <p className="mt-1 break-words text-[11px] leading-relaxed text-ink-muted"><span className="text-ink-faint">Composição conhecida na referência: </span>{ingredient}<span className="mt-1 block text-[10px] text-ink-muted">Completude da composição não certificada.</span></p> : null}
    {officialForm && <p className="mt-1 break-words text-xs text-ink-muted">Forma na referência: {officialForm}</p>}
    {Boolean(presentations?.length) && <details className="mt-2 rounded-lg border border-surface-border/60 p-2"><summary className="text-xs font-semibold text-ink-primary">Concentrações e apresentações da fonte ({presentations!.length})</summary><ul className="mt-2 space-y-1 text-[11px] text-ink-muted">{presentations!.map((label,index)=><li key={index} className="break-words">{label}</li>)}</ul><p className="mt-2 text-[10px] text-ink-muted">Via de administração: somente quando consta explicitamente na apresentação. Não inferida pelo formato.</p></details>}
    {regulatoryEvidence && <div className="mt-2 border-t border-surface-border/60 pt-2 text-xs text-ink-muted"><p>{regulatoryEvidence.verified ? "Modelo de receita confirmado na referência" : "Classificação a conferir"}: {regulatoryEvidence.label}</p>{regulatoryEvidence.classification && <p>Classe na fonte: {regulatoryEvidence.classification}</p>}{regulatoryEvidence.source && <p className="text-[10px]">Fonte: {regulatoryEvidence.source}</p>}</div>}
    <p className="mt-1 text-[10px] leading-relaxed text-ink-muted">Referência consultada não substitui a receita individual. Classificação declarada e confirmação regulatória oficial são informações diferentes; a falta de evidência não prova ausência de controle.</p>
    {divergent && <p className="mt-2 rounded-lg border border-amber-400/20 bg-amber-400/[0.045] px-2 py-1.5 text-[11px] leading-relaxed text-amber-300">Confira a referência selecionada antes de salvar. Este aviso não avalia a prescrição nem altera o medicamento.</p>}
  </div>;
});
