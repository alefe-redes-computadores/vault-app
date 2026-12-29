"use client";
import {ClinicalLongitudinalReportP6} from "@/components/saude/ClinicalLongitudinalReportP6";
import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, ArrowLeft, CalendarDays, Check, ClipboardCheck, Copy, FileDown, HeartPulse, Info, PackageSearch, Pill, Printer, Stethoscope, WalletCards } from "lucide-react";
import { PageTransition } from "@/components/PageTransition";
import { CardListSkeleton } from "@/components/loading/CardListSkeleton";
import { EmptyState } from "@/components/EmptyState";
import { useSharedHealthIntelligence as useHealthIntelligence } from "@/contexts/HealthIntelligenceContext";
import { buildClinicalReport, type ClinicalReportPeriod } from "@/lib/clinical-report";
import { CareRhythmPanel } from "@/components/saude/CareRhythmPanel";
import { buildConsultationBrief, formatConsultationBrief } from "@/lib/health-intelligence/consultation-brief";
import { useReturnContext } from "@/hooks/useReturnContext";
import { buildCareForecast, daysSinceLastCompletedConsultation } from "@/lib/health-intelligence/care-forecast";
import { buildPlannedRealizedSummary } from "@/lib/health-intelligence/planned-realized";
import { buildCautiousAssociations } from "@/lib/health-intelligence/cautious-associations";
import { ReportShareComposer } from "@/components/saude/ReportShareComposer";
import { buildCareReadiness } from "@/lib/health-intelligence/care-readiness";
import { CareReadinessSummary } from "@/components/saude/CareReadinessSummary";
import { buildMedicationSafetyCoverage } from "@/lib/health-intelligence/medication-safety-coverage";
import { MedicationSafetyCoverage } from "@/components/saude/MedicationSafetyCoverage";
import { buildCareDocumentReadiness } from "@/lib/health-intelligence/care-document-readiness";
import { CareDocumentReadiness } from "@/components/saude/CareDocumentReadiness";
import { CarePlanHistory } from "@/components/health-intelligence/CarePlanHistory";
import { formatCarePlanHistory, readCarePlanHistory } from "@/lib/health-intelligence/care-plan-memory";
import { formatBrainCarePlan } from "@/lib/health-intelligence/care-plan";

const periods: ClinicalReportPeriod[] = [7, 30, 90];
const displayDate = (value: string) => { const [year, month, day] = value.split("-"); return `${day}/${month}/${year}`; };
const deltaLabel = (value: number | null) => value === null ? "Sem base" : value === 0 ? "Estável" : `${value > 0 ? "+" : ""}${value}%`;
const formatMoney = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export default function ClinicalReportPage() {
  const router = useRouter();
  const { backTarget } = useReturnContext("/saude/registros");
  const intelligence = useHealthIntelligence();
  const [period, setPeriod] = useState<ClinicalReportPeriod | "since_consultation">(30);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "unavailable">("idle");
  const sinceConsultation = useMemo(() => intelligence.context ? daysSinceLastCompletedConsultation(intelligence.context) : null, [intelligence.context]);
  const selectedDays = period === "since_consultation" ? (sinceConsultation || 30) : period;
  const report = useMemo(() => intelligence.context ? buildClinicalReport(intelligence.context, intelligence.insights, selectedDays) : null, [intelligence.context, intelligence.insights, selectedDays]);
  const forecast = useMemo(() => intelligence.context ? buildCareForecast(intelligence.context) : null, [intelligence.context]);
  const planReality = useMemo(() => intelligence.context ? buildPlannedRealizedSummary(intelligence.context, selectedDays) : null, [intelligence.context, selectedDays]);
  const readiness = useMemo(() => intelligence.context ? buildCareReadiness(intelligence.context) : null, [intelligence.context]);
  const safetyCoverage = useMemo(() => intelligence.context ? buildMedicationSafetyCoverage(intelligence.context) : null, [intelligence.context]);
  const documentReadiness = useMemo(() => intelligence.context ? buildCareDocumentReadiness(intelligence.context) : null, [intelligence.context]);
  const associations = useMemo(() => intelligence.context ? buildCautiousAssociations({records:intelligence.context.registrosSaude,userId:intelligence.context.userId||"",personId:intelligence.context.personId||"",today:intelligence.context.hoje||new Date().toISOString().slice(0,10),days:selectedDays<=30?30:90}) : [], [intelligence.context, selectedDays]);
  const consultation = useMemo(() => report ? buildConsultationBrief(report) : null, [report]);
  const copyConsultation = async () => {
    if (!consultation || typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
      setCopyStatus("unavailable");return;
    }
    try { const plan=intelligence.careCommand?.plan;const changes=plan?formatCarePlanHistory(readCarePlanHistory(plan.ownerKey)):"";const currentPlan=plan?formatBrainCarePlan(plan):"";await navigator.clipboard.writeText([formatConsultationBrief(consultation),currentPlan,changes].filter(Boolean).join("\n\n"));setCopyStatus("copied"); }
    catch { setCopyStatus("unavailable"); }
  };

  if (intelligence.isLoading) return <CardListSkeleton />;
  if (!intelligence.hasPerson || !intelligence.context) return <EmptyState icon={Stethoscope} title="Pessoa não selecionada" description="Selecione uma pessoa para gerar o relatório clínico." />;
  if (!report) return null;
  const reportContext = intelligence.context;

  return <PageTransition><main className="min-h-screen bg-void pb-28 print:bg-white print:pb-0 print:text-black">
    <header className="sticky top-0 z-20 border-b border-surface-border/40 bg-void/90 px-5 pb-4 pt-4 header-safe-top backdrop-blur-xl print:static print:border-gray-300 print:bg-white">
<div className="flex items-center gap-3"><button type="button" onClick={() => router.replace(backTarget)} className="flex h-11 w-11 items-center justify-center rounded-full border border-surface-border bg-surface-raised print:hidden" aria-label="Voltar ao prontuário"><ArrowLeft size={18}/></button><div className="min-w-0 flex-1"><p className="font-mono text-[11px] uppercase tracking-[0.24em] text-emerald-300 print:text-gray-700">Prontuário clínico</p><h1 className="font-display text-xl font-semibold text-ink-primary print:text-black">Relatório do período</h1><p className="text-[11px] text-ink-muted print:text-gray-600">Síntese descritiva e explicável</p></div><button type="button" onClick={() => window.print()} className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-300 text-void print:hidden" aria-label="Imprimir ou salvar PDF"><Printer size={19}/></button></div>
      {intelligence.context&&<ClinicalLongitudinalReportP6 context={intelligence.context} days={selectedDays}/>}
      <button type="button" onClick={() => router.push("/saude/relatorios")} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-violet-400/25 bg-violet-400/[.05] text-xs font-semibold text-violet-300 print:hidden"><FileDown size={15}/>Central de Relatórios · exportar e compartilhar</button>
      <div className={`mt-4 grid gap-2 print:hidden ${sinceConsultation ? "grid-cols-4" : "grid-cols-3"}`}>{periods.map((days) => <button key={days} type="button" onClick={() => {setPeriod(days);setCopyStatus("idle");}} className={`rounded-xl border py-2 text-xs font-semibold ${period === days ? "border-emerald-300 bg-emerald-300/10 text-emerald-300" : "border-surface-border bg-surface-raised text-ink-muted"}`}>{days} dias</button>)}{sinceConsultation&&<button type="button" onClick={()=>{setPeriod("since_consultation");setCopyStatus("idle");}} className={`rounded-xl border px-1 py-2 text-[11px] font-semibold ${period==="since_consultation"?"border-emerald-300 bg-emerald-300/10 text-emerald-300":"border-surface-border bg-surface-raised text-ink-muted"}`}>Desde consulta</button>}</div>
    </header>
    <section className="space-y-4 px-5 pt-4 print:px-0">
      <div className="rounded-[26px] border border-emerald-300/20 bg-gradient-to-br from-emerald-300/[0.09] to-surface p-4 print:border-gray-300 print:bg-white"><div className="flex items-start justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-widest text-emerald-300 print:text-gray-700">{period==="since_consultation"?"Desde a última consulta":"Período analisado"}</p><h2 className="mt-1 text-lg font-semibold text-ink-primary print:text-black">{displayDate(report.current.start)} a {displayDate(report.current.end)}</h2><p className="mt-1 text-[11px] text-ink-muted print:text-gray-600">{report.coverage.currentDays} de {selectedDays} dias possuem dados. Ausência de registro não é interpretada como zero.</p></div><FileDown size={22} className="text-emerald-300"/></div></div>

      <section className="rounded-[24px] border border-surface-border bg-surface p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={Activity} title="Visão geral"/><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"><Metric label="Registros clínicos" value={report.totals.records}/><Metric label="Sintomas" value={report.totals.symptoms}/><Metric label="Doses programadas tomadas" value={report.totals.scheduledTaken}/><Metric label="SOS / extras tomadas" value={report.totals.sosTaken + report.totals.extraTaken}/><Metric label="Medições" value={report.totals.measurements}/><Metric label="Hidratação" value={report.totals.hydrationRecords}/><Metric label="Doses ignoradas" value={report.totals.ignored}/><Metric label="Tratamentos ativos" value={report.activeTreatments.length}/></div></section>

      {planReality&&<section className="rounded-[24px] border border-surface-border bg-surface p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={ClipboardCheck} title="Planejado × realizado"/><div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"><Metric label="Tomadas confirmadas" value={planReality.taken}/><Metric label="Ignoradas explicitamente" value={planReality.ignored}/><Metric label="Hoje sem desfecho" value={planReality.todayPending}/><Metric label="Passadas sem desfecho" value={planReality.unresolvedPast}/></div><p className="mt-3 text-[11px] text-ink-muted">{planReality.note} {planReality.future} {planReality.future === 1 ? "futura" : "futuras"} no horizonte · {planReality.conflicts} {planReality.conflicts === 1 ? "conflito legado" : "conflitos legados"}.</p>{planReality.documentedOutcomeRate!==null&&<p className="mt-1 text-[11px] font-semibold text-emerald-300">Entre os desfechos informados: {planReality.documentedOutcomeRate}% foram registrados como tomados.</p>}</section>}

      {associations.length>0&&<section className="rounded-[24px] border border-violet-300/20 bg-violet-300/[.035] p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={Activity} title="Associações temporais cautelosas"/><p className="mt-1 text-[11px] text-ink-muted">Somente dias que possuem os dois dados são comparados; são necessários pelo menos cinco dias pareados.</p><div className="mt-3 space-y-2">{associations.map(item=><div key={item.id} className="rounded-xl border border-surface-border bg-surface-raised p-3"><p className="text-[11px] font-medium text-ink-primary">{item.message}</p><p className="mt-1 text-[11px] text-ink-muted">{item.pairedDays} dias pareados · sinal {item.strength} · coeficiente {item.coefficient.toLocaleString("pt-BR")}. Associação temporal não prova causalidade.</p></div>)}</div></section>}

      <section className="rounded-[24px] border border-surface-border bg-surface p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={CalendarDays} title="Comparação equivalente"/><p className="mt-1 text-[11px] text-ink-muted print:text-gray-600">Comparação com {displayDate(report.previous.start)} a {displayDate(report.previous.end)}. Variação reflete registros disponíveis, não mudança clínica confirmada.</p><div className="mt-3 grid grid-cols-3 gap-2"><Comparison label="Registros" value={report.comparison.recordsDelta}/><Comparison label="Sintomas" value={report.comparison.symptomDelta}/><Comparison label="Uso conforme necessidade" value={report.comparison.sosExtraDelta}/></div><p className="mt-3 text-[11px] text-ink-faint print:text-gray-600">Cobertura: {report.coverage.currentDays}/{selectedDays} dias no período atual · {report.coverage.previousDays}/{selectedDays} no anterior.</p>{!report.dataQuality.comparable && <p className="mt-1 text-[11px] font-medium text-amber-300 print:text-gray-700">Uma das janelas não possui cobertura mínima; “Sem base” substitui um percentual artificial.</p>}</section>

      {report.symptoms.length > 0 && <section className="rounded-[24px] border border-surface-border bg-surface p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={HeartPulse} title="Sintomas registrados"/><div className="mt-3 divide-y divide-surface-border/50">{report.symptoms.map((item) => <div key={item.label} className="flex items-center justify-between gap-3 py-2.5"><div><p className="text-sm font-semibold text-ink-primary print:text-black">{item.label}</p><p className="text-[11px] text-ink-muted print:text-gray-600">{item.occurrences} {item.occurrences === 1 ? "ocorrência" : "ocorrências"} em {item.days} {item.days === 1 ? "dia" : "dias"}</p></div><span className="font-mono text-xs text-violet-300 print:text-black">{item.averageIntensity === null ? "Sem escala" : `Média ${item.averageIntensity}/10`}</span></div>)}</div></section>}

      {report.medications.length > 0 && <section className="rounded-[24px] border border-surface-border bg-surface p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={Pill} title="Doses registradas por medicamento"/><div className="mt-3 divide-y divide-surface-border/50">{report.medications.map((item) => {
        const medication = reportContext.userId ? reportContext.medicamentos.find(med => med.id === item.id && med.user_id === reportContext.userId && med.person_id === reportContext.personId) : undefined;
        const total = item.scheduledTaken + item.sosTaken + item.extraTaken;
        return <div key={item.id} className="flex min-w-0 items-start gap-2.5 py-2.5">
          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl border border-surface-border bg-surface-raised print:bg-white">{medication?.formato ? <MedicationFormatIcon formato={medication.formato} cores={medication.cores} size={20}/> : <Pill size={18} className="text-ink-secondary print:text-black"/>}</span>
          <div className="min-w-0 flex-1"><div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1"><p className="min-w-0 break-words text-sm font-semibold text-ink-primary print:text-black">{item.name} <span className="font-normal text-ink-secondary print:text-gray-700">{item.dosage}</span></p><span className="font-mono text-xs font-semibold text-ink-primary print:text-black">{total} {total === 1 ? "tomada" : "tomadas"}</span></div><p className="mt-1 break-words text-[11px] leading-relaxed text-ink-secondary print:text-gray-700">Programadas {item.scheduledTaken} · SOS {item.sosTaken} · Extras {item.extraTaken} · Ignoradas {item.ignored}</p></div>
        </div>;
      })}</div></section>}

      <section className="rounded-[24px] border border-surface-border bg-surface p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={ClipboardCheck} title="Linha de cuidado atual"/><p className="mt-1 text-[11px] text-ink-muted">Medicamentos declarados como ativos, separados do histórico de tomadas.</p><div className="mt-3 divide-y divide-surface-border/50">{report.medicationPlan.map(item=><div key={item.id} className="py-2.5"><div className="flex justify-between gap-3"><p className="text-sm font-semibold text-ink-primary">{item.name} <span className="font-normal text-ink-muted">{item.dosage}</span></p><span className="text-[11px] uppercase text-ink-faint">{item.use}</span></div><p className="mt-1 text-[11px] text-ink-muted">{item.schedules.length?`Horários: ${item.schedules.join(" · ")}`:"Horário não informado"} · {item.stock===null?"Estoque desconhecido":`Estoque registrado: ${item.stock}`}</p></div>)}</div><p className="mt-3 text-[11px] text-ink-muted">Consultas no período: {report.consultations.completed} · Próximas: {report.consultations.upcoming} · Documentos: {report.careDocuments.withAttachment}/{report.careDocuments.total} com anexo.</p></section>

      {forecast&&<section className="rounded-[24px] border border-cyan-300/20 bg-cyan-300/[.03] p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={WalletCards} title="Projeção de reposição e custo"/><p className="mt-1 text-[11px] text-ink-muted">Estimativa baseada no estoque e nos preços registrados. Valores ausentes continuam desconhecidos.</p><div className="mt-3 grid grid-cols-3 gap-2">{forecast.windows.map(window=><div key={window.days} className="rounded-xl border border-surface-border bg-surface-raised p-2.5"><p className="font-mono text-sm font-bold text-cyan-200">{window.days} dias</p><p className="mt-1 text-[11px] text-ink-muted">{window.stockRisk} {window.stockRisk === 1 ? "reposição provável" : "reposições prováveis"}</p><p className="text-[11px] text-ink-muted">{window.unknownStock} {window.unknownStock === 1 ? "estoque" : "estoques"} sem base</p><p className="mt-1 text-[11px] font-semibold text-ink-primary">Estimado: {formatMoney(window.expectedRefillCost)}</p><p className="text-[11px] text-ink-faint">Planejado com preço: {formatMoney(window.plannedKnownCost)}</p><p className="text-[11px] text-ink-faint">Cobertura de preço {window.expectedRefillCostCoverage}% · {window.plannedAcquisitions} {window.plannedAcquisitions === 1 ? "compra já planejada" : "compras já planejadas"}</p></div>)}</div></section>}

      {forecast&&forecast.withdrawals.length>0&&<section className="rounded-[24px] border border-surface-border bg-surface p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={PackageSearch} title="Prontidão para retiradas"/><p className="mt-1 text-[11px] text-ink-muted">O Brain antecipa pendências sem concluir nem cancelar retiradas automaticamente.</p><div className="mt-3 divide-y divide-surface-border/50">{forecast.withdrawals.slice(0,8).map(item=><div key={item.id} className="flex items-start justify-between gap-3 py-2.5"><div><p className="text-xs font-semibold text-ink-primary">{item.medicationName} · {displayDate(item.date)}</p><p className="mt-1 text-[11px] text-ink-muted">{item.missing.length?`Falta: ${item.missing.join(" e ")}`:"Documentos e local informados"}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-bold uppercase ${item.overdue?"bg-red-400/10 text-red-300":item.missing.length?"bg-amber-300/10 text-amber-300":"bg-emerald-300/10 text-emerald-300"}`}>{item.overdue?"Atrasada":item.missing.length?"Preparar":"Pronta"}</span></div>)}</div></section>}
      {readiness&&<CareReadinessSummary portfolio={readiness}/>}
      {documentReadiness&&<CareDocumentReadiness portfolio={documentReadiness}/>}
      {intelligence.careCommand?.plan&&<CarePlanHistory ownerKey={intelligence.careCommand.plan.ownerKey}/>}
      {safetyCoverage&&<MedicationSafetyCoverage coverage={safetyCoverage}/>}

      {consultation && <section className="rounded-[24px] border border-violet-400/20 bg-surface p-4 print:border-gray-300 print:bg-white" aria-label="Preparação para consulta">
        <div className="flex flex-wrap items-center justify-between gap-3"><SectionTitle icon={Stethoscope} title="Preparar consulta"/>
          <button type="button" onClick={() => void copyConsultation()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-400/10 px-3 text-xs font-semibold text-violet-200 print:hidden">
            {copyStatus==="copied"?<Check size={15}/>:<Copy size={15}/>}{copyStatus==="copied"?"Resumo copiado":"Copiar resumo"}
          </button></div>
        <p className="mt-1 text-[11px] text-ink-muted print:text-gray-600">Texto descritivo para compartilhar voluntariamente com o profissional. Não é enviado automaticamente.</p>
        {copyStatus==="unavailable" && <p role="status" className="mt-2 text-[11px] text-amber-300 print:hidden">Não foi possível copiar neste dispositivo. Use Imprimir ou salvar em PDF.</p>}
        <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-ink-muted print:text-gray-700">Informações para discutir</p>
        <ul className="mt-1 space-y-1.5">{consultation.focus.map((line,index) => <li key={`focus-${index}`} className="text-[11px] leading-relaxed text-ink-primary print:text-black">• {line}</li>)}</ul>
        <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-ink-muted print:text-gray-700">Perguntas para o atendimento</p>
        <ul className="mt-1 space-y-1.5">{consultation.questions.map((line,index) => <li key={`question-${index}`} className="text-[11px] leading-relaxed text-ink-primary print:text-black">• {line}</li>)}</ul>
        <p className="mt-3 text-[11px] text-ink-muted print:text-gray-600">{consultation.limitations.join(" ")}</p>
      </section>}
      <ReportShareComposer report={report}/>

      {/* V225: timeline of recorded sleep, movement, symptoms and mood. */}
      <CareRhythmPanel summary={report.rhythm} />
      {report.insights.length > 0 && <section className="rounded-[24px] border border-violet-400/20 bg-violet-400/[0.04] p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={Activity} title="Padrões percebidos"/><p className="mt-1 text-[11px] text-ink-muted print:text-gray-600">Somente padrões compatíveis com esta janela e com confiança média ou alta. Associação temporal não significa causalidade.</p><div className="mt-3 space-y-2">{report.insights.map((insight) => <div key={insight.id} className="rounded-2xl border border-violet-400/15 bg-surface-raised p-3 print:border-gray-300 print:bg-white"><div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold text-ink-primary print:text-black">{insight.titulo}</p><span className="shrink-0 font-mono text-[11px] uppercase text-violet-300 print:text-gray-700">{insight.confianca}{insight.periodoDias ? ` · ${insight.periodoDias}d` : ""}</span></div><p className="mt-1 text-[11px] leading-relaxed text-ink-muted print:text-gray-600">{insight.mensagem}</p>{insight.acaoSegura && <p className="mt-2 text-[11px] font-medium text-emerald-300 print:text-black">Próximo passo: {insight.acaoSegura}</p>}</div>)}</div></section>}

      {(report.dataQuality.pendingSync.records + report.dataQuality.pendingSync.doses > 0) && <section className="rounded-[20px] border border-amber-400/20 bg-amber-400/[.06] p-3 print:border-gray-300 print:bg-white" aria-label="Registros locais pendentes de sincronização">
        <p className="text-xs font-semibold text-amber-200 print:text-black">Dados locais incluídos no relatório</p>
        <p className="mt-1 text-[11px] leading-relaxed text-ink-muted print:text-gray-700">{report.dataQuality.pendingSync.records} registro(s) de saúde e {report.dataQuality.pendingSync.doses} dose(s) deste período ainda marcados como não sincronizados. O relatório usa os registros locais e não força envio nem conexão.</p>
      </section>}

      {(report.dataQuality.discardedRecords > 0 || report.dataQuality.inconsistencies.length > 0) && <section className="rounded-[24px] border border-amber-400/20 bg-amber-400/[0.05] p-4 print:border-gray-300 print:bg-white"><SectionTitle icon={Info} title="Qualidade dos dados"/><p className="mt-1 text-[11px] text-ink-muted print:text-gray-600">O relatório separa ausência de dados de valor zero e sinaliza informações que não puderam entrar na leitura.</p>{report.dataQuality.discardedRecords > 0 && <p className="mt-2 text-[11px] font-medium text-amber-300 print:text-gray-700">{report.dataQuality.discardedRecords} registro(s) com data inválida foram desconsiderados.</p>}<ul className="mt-2 space-y-1">{report.dataQuality.inconsistencies.map((message) => <li key={message} className="text-[11px] leading-relaxed text-ink-muted print:text-gray-600">• {message}</li>)}</ul></section>}

      <div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-3 print:border-gray-300 print:bg-white"><Info size={14} className="mr-2 inline text-amber-300 print:text-black"/><span className="text-[11px] leading-relaxed text-ink-muted print:text-gray-700">Este relatório organiza dados registrados no Vault. Não diagnostica, não prescreve e não recomenda alteração de medicamento ou dose.</span></div>
      <button type="button" onClick={() => window.print()} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-300 py-3 font-semibold text-void print:hidden"><Printer size={17}/>Imprimir ou salvar em PDF</button>
    </section>
  </main></PageTransition>;
}

function SectionTitle({ icon: Icon, title }: { icon: typeof Activity; title: string }) { return <div className="flex items-center gap-2"><Icon size={15} className="text-emerald-300 print:text-black"/><h2 className="text-sm font-semibold text-ink-primary print:text-black">{title}</h2></div>; }
function Metric({ label, value }: { label: string; value: number }) { return <div className="rounded-xl border border-surface-border/50 bg-surface-raised p-2.5 print:border-gray-300 print:bg-white"><p className="font-mono text-lg font-bold text-ink-primary print:text-black">{value}</p><p className="text-[11px] font-bold uppercase tracking-wide text-ink-muted print:text-gray-600">{label}</p></div>; }
function Comparison({ label, value }: { label: string; value: number | null }) { const tone = value === null || value > 0 ? "text-amber-300" : value < 0 ? "text-emerald-300" : "text-ink-muted"; return <div className="rounded-xl border border-surface-border/50 bg-surface-raised p-2.5 text-center print:border-gray-300 print:bg-white"><p className={`font-mono text-sm font-bold ${tone} print:text-black`}>{deltaLabel(value)}</p><p className="mt-0.5 text-[11px] uppercase text-ink-muted print:text-gray-600">{label}</p></div>; }
