"use client";

import { CheckCircle2, Circle, Package, MinusCircle, Clock3, AlertTriangle } from "lucide-react";

type StockTone = "empty" | "low" | "known" | "unknown";
type DoseOutcome = "ignored" | "completed" | "unconfirmed";
type Props = {
  today: { label: string; detail: string; tone: string };
  stockLabel: string;
  stockDetail: string;
  stockTone: StockTone;
  doseOutcome: DoseOutcome;
  compact?: boolean;
  flowLayoutH01?: boolean;
  alignedH01?: boolean;
  completedBadgeH01?: boolean;
  stockDivergenceAlertH01?: boolean;
  stockReminderQuiet?: boolean;
  onLowStockReview?: ()=>void;
};

/** P14 R6 — UI-only summary: never interprets a dose as taken or changes stock. */
export function MedicationOperationalStrip({today,stockLabel,stockDetail,stockTone,doseOutcome,compact=false,flowLayoutH01=false,alignedH01=false,completedBadgeH01=false,stockDivergenceAlertH01=false,stockReminderQuiet=false,onLowStockReview}:Props) {
  const tone=stockReminderQuiet&&(stockTone==="empty"||stockTone==="low")?"text-ink-secondary":stockTone==="empty"?"text-coral":stockTone==="low"?"text-amber-400":stockTone==="unknown"?"text-ink-muted":"text-emerald-400";
  const redundantEmptyDetail = stockTone === "empty" && /^(?:[≈~=]\s*)?0\s+(?:dose|doses|unidade|unidades)\b/i.test(stockDetail.trim());
  const repeatedEmptyStatusH01 = flowLayoutH01 && stockTone === "empty" && /^(?:sem estoque|estoque zerado|saldo registrado zerado)[.!]?$/i.test(stockDetail.trim());
  const showStockDetail = !compact && !redundantEmptyDetail && !repeatedEmptyStatusH01 && (stockTone === "empty" || stockTone === "unknown" || stockTone === "low") && !!stockDetail.trim() && stockDetail.trim() !== stockLabel.trim();
  // H01 final: display projection only. Do not derive a dose or stock quantity.
  if (flowLayoutH01 && alignedH01) {
    const clock = today.label.match(/^(Próxima dose|Tomado) às (\d{2}:\d{2})$/i);
    const isFuture = clock?.[1] === "Próxima dose";
    const shortDose = clock ? (completedBadgeH01 && !isFuture ? clock[2] : `${isFuture ? "Próx." : "Tomada"} ${clock[2]}`) : doseOutcome==="ignored" && /^Dose ignorada$/i.test(today.label) ? "Ignorada" : today.label;
    const compactDose = shortDose === "Quando necessário" ? "Se necessário" : shortDose === "Sem dose prevista" ? "Sem previsão" : shortDose;
    const doseHeading = clock ? (isFuture ? "Próxima dose" : "Dose tomada") : "Dose de hoje";
    const narrowDoseHeading = clock ? (isFuture ? "Próxima" : "Tomada") : "Hoje";
    const visibleStock = compact && stockDivergenceAlertH01 ? stockLabel.replace(/^Saldo divergente:\s*(?=-\d)/i,"") : stockLabel;
    const shortStock = (stockTone === "unknown" ? "—" : visibleStock).replace(/\bcomprimidos?\b/gi,"comp.").replace(/\bcápsulas?\b/gi,"cáps.");
    const StockElement = onLowStockReview && compact ? 'button' : 'span';
    const StatusIcon = doseOutcome === "ignored" ? MinusCircle : doseOutcome === "completed" ? CheckCircle2 : isFuture ? Clock3 : Circle;
    return <div data-vault-h01-operational-strip="true" data-vault-h01-aligned-strip="true"
      aria-label={`Hoje: ${today.label}. Estoque: ${stockLabel}. ${stockDetail}`} title={`${today.detail} · ${stockDetail}`}>
      <span data-vault-h01-dose="true" data-vault-h01-ordinary={clock || doseOutcome==="ignored" ? "true" : undefined} className={`min-w-0 font-semibold ${today.tone}`} title={today.label}>
        {compact ? <><StatusIcon size={12} aria-hidden="true" className="shrink-0"/><span>{compactDose}</span></> : <><span data-vault-h01-fact-label title={doseHeading}><span data-vault-h01-heading-full>{doseHeading}</span><span data-vault-h01-heading-short aria-hidden="true">{narrowDoseHeading}</span></span><span data-vault-h01-fact-value>{clock ? clock[2] : shortDose}</span></>}
      </span>
      <StockElement {...(onLowStockReview && compact ? {type:"button" as const,onClick:(event:React.MouseEvent)=>{event.stopPropagation();onLowStockReview();},"aria-label":`Estoque baixo: ${stockLabel}. Conferir saldo`,className:`min-w-0 font-semibold ${tone} focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber-300`} : {className:`min-w-0 font-semibold ${tone}`})} data-vault-h01-stock="true" data-vault-h01-ordinary={/^\d+\s+\S+$/u.test(shortStock) ? "true" : undefined} title={stockLabel}>
        {compact ? <>{onLowStockReview ? <AlertTriangle size={12} aria-hidden="true" className="shrink-0"/> : <Package size={12} aria-hidden="true" className="shrink-0"/>}<span>{shortStock}</span></> : <><span data-vault-h01-fact-label>Estoque</span><span data-vault-h01-stock-values><span data-vault-h01-fact-value title={stockLabel}>{shortStock}</span>{(!redundantEmptyDetail && (showStockDetail && stockTone !== "unknown" || /^≈\s*\d/.test(stockDetail.trim()))) && <span data-vault-h01-stock-note role="note" className="text-ink-muted text-[10px] leading-snug">{stockDetail}</span>}</span></>}
      </StockElement>
    </div>;
  }
  return <div data-vault-h01-operational-strip={flowLayoutH01?"true":undefined} className={flowLayoutH01 ? (compact ? "mt-0 grid min-w-0 gap-0 text-[11px] leading-tight" : "mt-0 grid min-w-0 gap-1 text-xs leading-snug") : (compact ? "mt-0 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0 border-t-0 pt-0 text-[10px] leading-[1.05rem]" : "mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0 border-t-0 pt-0 text-[10px] leading-snug")}
    aria-label={`Hoje: ${today.label}. Estoque: ${stockLabel}. ${stockDetail}`}
    title={`${today.detail} · ${stockDetail}`}>
    <span data-vault-h01-dose={flowLayoutH01?"true":undefined} className={`flex min-w-0 items-center gap-1 font-semibold ${compact ? "min-h-[18px]" : "min-h-6"} ${today.tone}`}>
      {doseOutcome==="ignored"?<MinusCircle size={12} className="shrink-0"/>:doseOutcome==="completed"?<CheckCircle2 size={12} className="shrink-0"/>:<Circle size={11} className="shrink-0"/>}
      <span className="min-w-0 whitespace-normal break-words">{today.label}</span>
    </span>
    {!flowLayoutH01 && !compact && <span aria-hidden="true" className="h-3 w-px bg-surface-border/60" />}
    <span data-vault-h01-stock={flowLayoutH01?"true":undefined} className={`flex min-w-0 items-center gap-1 font-semibold ${compact ? "min-h-[18px]" : "min-h-6"} ${tone}`}>
      <Package size={12} className="shrink-0"/>
      <span className="min-w-0 whitespace-normal break-words">{stockLabel}{flowLayoutH01 && showStockDetail ? <span className="block font-normal text-[10px] text-ink-muted" role="note">{stockDetail}</span> : null}</span>
      {!flowLayoutH01 && showStockDetail ? <span className="min-w-0 whitespace-normal break-words text-[10px] font-normal text-ink-muted" role="note">· {stockDetail}</span> : null}
    </span>
  </div>;
}
