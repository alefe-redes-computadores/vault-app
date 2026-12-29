import { explicitStockUnit } from '@/lib/dose-premium/stock-cycle';
import { calculateBottleReference } from '@/lib/health-supply/bottle-reference';

/** SS7 — explicit physical package confirmation; no regulatory or pharmaceutical conversion inferred. */
export const PACKAGE_EVIDENCE_SS7 = '[VAULT:EMBALAGEM-CONFERIDA]';
export type PackageEvidenceSS7 = {
  medicationId: string;
  packages: number;
  unitsPerPackage: number;
  totalUnits: number;
  stockUnit: string;
  confirmedAt: string;
  liquid?: { mlPerBottle: number; dropsPerMl: number | null; provenance: "package-or-leaflet" | null };
};
const positiveInteger = (n: number, upper: number) => Number.isSafeInteger(n) && n > 0 && n <= upper;

export function calculatePackageUnitsSS7(packages: number, unitsPerPackage: number, unit: string) {
  const trimmed = unit.trim();
  if (!positiveInteger(packages, 500) || !positiveInteger(unitsPerPackage, 1000) || !trimmed || packages * unitsPerPackage > 100000) return null;
  const normalized = trimmed.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // Only discrete units. ML, drops, vials, containers and packages require another conversion workflow.
  if (!/^(?:comprimidos?|comprimido\(s\)|comp\.?|capsulas?|capsula\(s\)|caps\.?)$/.test(normalized)) return null;
  return { packages, unitsPerPackage, totalUnits: packages * unitsPerPackage, stockUnit: trimmed };
}

export function calculateLiquidPackageSS7(packages: number, mlPerBottle: number, dropsPerMl: number | null, stockUnit: string) {
  const unit = explicitStockUnit(stockUnit);
  if ((unit !== 'drop' && unit !== 'ml') || (unit === 'drop' && dropsPerMl == null)) return null;
  if (!positiveInteger(packages, 1000) || !Number.isFinite(mlPerBottle) || mlPerBottle <= 0 || mlPerBottle > 1000) return null;
  const total = unit === 'drop'
    ? calculateBottleReference(packages, mlPerBottle, dropsPerMl!, 1)?.totalDrops
    : packages * mlPerBottle;
  if (total == null) return null;
  const totalUnits = Number(total.toPrecision(15));
  if (!Number.isFinite(totalUnits) || totalUnits <= 0 || (unit === 'drop' && !Number.isSafeInteger(totalUnits))) return null;
  return {
    packages, unitsPerPackage: Number((totalUnits / packages).toPrecision(15)), totalUnits, stockUnit: stockUnit.trim(),
    liquid: {
      mlPerBottle, dropsPerMl: unit === 'drop' ? dropsPerMl : null,
      provenance: unit === 'drop' ? 'package-or-leaflet' as const : null,
    },
  };
}

function validatePackageEvidenceSS7(row: Partial<PackageEvidenceSS7>): boolean {
  if (typeof row.medicationId !== 'string' || !row.medicationId.trim() ||
      typeof row.stockUnit !== 'string' || !row.stockUnit.trim() ||
      typeof row.confirmedAt !== 'string' || !Number.isFinite(Date.parse(row.confirmedAt))) return false;
  const liquid = row.liquid;
  const result = liquid
    ? calculateLiquidPackageSS7(row.packages!, liquid.mlPerBottle, liquid.dropsPerMl, row.stockUnit)
    : calculatePackageUnitsSS7(row.packages!, row.unitsPerPackage!, row.stockUnit);
  return Boolean(result && row.totalUnits === result.totalUnits && row.unitsPerPackage === result.unitsPerPackage &&
    (!liquid || (explicitStockUnit(row.stockUnit) === 'drop'
      ? liquid.provenance === 'package-or-leaflet' : liquid.provenance === null && liquid.dropsPerMl === null)));
}

export function stripPackageEvidenceSS7(source?: string | null): string {
  return String(source ?? '').split(/\r?\n/).filter(line => !line.startsWith(PACKAGE_EVIDENCE_SS7)).join('\n').trim();
}
export function readPackageEvidenceSS7(source?: string | null): PackageEvidenceSS7 | null {
  const matches = String(source ?? '').split(/\r?\n/).filter(line => line.startsWith(PACKAGE_EVIDENCE_SS7));
  for (const line of matches.reverse()) {
    try {
      const row = JSON.parse(line.slice(PACKAGE_EVIDENCE_SS7.length)) as Partial<PackageEvidenceSS7>;
      if (!validatePackageEvidenceSS7(row)) continue;
      return row as PackageEvidenceSS7;
    } catch { /* invalid legacy note: never infer units */ }
  }
  return null;
}
export function writePackageEvidenceSS7(source: string | null | undefined, item: PackageEvidenceSS7): string {
  if (!validatePackageEvidenceSS7(item)) throw new Error('Conferência de embalagem inválida.');
  return [stripPackageEvidenceSS7(source), `${PACKAGE_EVIDENCE_SS7}${JSON.stringify(item)}`].filter(Boolean).join('\n');
}

/** Marker becomes invalid if the medication, unit or quantity changes. No stale stock proof. */
export function packageEvidenceMatchesSS7(source: string | null | undefined, medicationId: string, quantity: number, stockUnit: string): boolean {
  const evidence = readPackageEvidenceSS7(source);
  const hasMarker = String(source ?? '').split(/\r?\n/).some(line => line.startsWith(PACKAGE_EVIDENCE_SS7));
  return !hasMarker || (!!evidence && evidence.medicationId === medicationId && evidence.totalUnits === quantity && evidence.stockUnit === stockUnit.trim());
}

/** Human copy is independent of the receipt proof serialized at submission. */
export function describePackageEvidenceSS7(
  evidence: PackageEvidenceSS7,
  withdrawal: boolean,
  manufacturer?: string,
  presentation?: string,
): string {
  if (evidence.liquid) {
    const { mlPerBottle, dropsPerMl } = evidence.liquid;
    const action = withdrawal ? 'Retirada' : 'Compra';
    const fmt = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 8 });
    const received = `${action} de ${evidence.packages} ${evidence.packages === 1 ? 'frasco' : 'frascos'} de ${fmt(mlPerBottle)} mL.`;
    const inventory = dropsPerMl === null ? `Volume total: ${fmt(evidence.totalUnits)} mL.`
      : `Entrada nominal: ${fmt(evidence.totalUnits)} gotas, a ${fmt(dropsPerMl)} gotas/mL conforme embalagem ou bula.`;
    return [received, inventory, presentation?.trim() && `Apresentação: ${presentation.trim()}.`, manufacturer?.trim() && `Fabricante: ${manufacturer.trim()}.`].filter(Boolean).join(' ');
  }
  const unit = /^caps/.test(evidence.stockUnit.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase())
    ? 'cápsula' : 'comprimido';
  const units = (count: number) => `${count} ${unit}${count === 1 ? '' : 's'}`;
  const action = withdrawal ? 'Retirada' : 'Compra';
  const summary = evidence.packages === 1
    ? `${action} de 1 embalagem com ${units(evidence.unitsPerPackage)}.`
    : `${action} de ${evidence.packages} embalagens com ${units(evidence.unitsPerPackage)} cada, totalizando ${units(evidence.totalUnits)}.`;
  return [summary, presentation?.trim() && `Apresentação: ${presentation.trim()}.`, manufacturer?.trim() && `Fabricante: ${manufacturer.trim()}.`].filter(Boolean).join(' ');
}

export function certifiedBottleVolumeSS7(
  productId: string,
  presentations: readonly import('@/lib/medication-intelligence/types').MedicationPresentation[],
): number | null {
  const choices = presentations.filter(p => p.productId === productId &&
    p.sources?.some(source => source.authority === 'anvisa' && Boolean(source.verifiedAt)));
  if (choices.length !== 1) return null;
  const description = choices[0].packageDescription ?? '';
  if (!/\bfrasco\b/i.test(description)) return null;
  const volumes = [...description.matchAll(/\b(\d+(?:[.,]\d+)?)\s*mL\b/gi)];
  if (volumes.length !== 1 || /\/\s*(?:mL|L)\b/i.test(description)) return null;
  const value = Number(volumes[0][1].replace(',', '.'));
  return value > 0 && value <= 1000 ? value : null;
}

/** One contract for live form, final validation and stale proof rejection.
 * A numeric total is never a substitute for applying a scoped package proof. */
export function acquisitionQuantityValidationSS7(input:{mode:'units'|'packages';evidence:PackageEvidenceSS7|null;notes:string;medicationId:string;quantity:number|undefined;stockUnit:string}):string|undefined{
 const {mode,evidence,notes,medicationId,quantity,stockUnit}=input;
 if(!packageEvidenceMatchesSS7(notes,medicationId,quantity??NaN,stockUnit))return "A conferência da embalagem não corresponde ao medicamento, unidade ou quantidade atual. Revise a embalagem.";
 if(mode==='packages'&&(!evidence||!validatePackageEvidenceSS7(evidence)||evidence.medicationId!==medicationId||evidence.totalUnits!==quantity||evidence.stockUnit!==stockUnit.trim()||!String(notes).split(/\r?\n/).includes(PACKAGE_EVIDENCE_SS7+JSON.stringify(evidence))))return "Confira e aplique o total das embalagens.";
 if(quantity===undefined||!Number.isFinite(quantity)||quantity<=0)return mode==='packages'?"Confira e aplique o total das embalagens.":"Informe uma quantidade maior que zero";
 return undefined;
}
