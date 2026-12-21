// app/saude/medicamentos/historico/page.tsx
"use client";
import {useStockReviewEpoch} from "@/hooks/useStockReviewEpoch";
import {cachedReviewProofs} from "@/lib/repositories/doseLogs";
import { groupPendingReviews, summarizeStockReviews, needsStockReconciliation } from "@/lib/dose-premium/stock-reconciliation";
import type {CountChronology} from "@/lib/dose-premium/stock-chronology";
import {doseLogsRepository} from "@/lib/repositories/doseLogs";
import {medicationStockCountHref} from "@/lib/health-intelligence/medication-restock-navigation";
import { validDay } from "@/lib/dose-premium/center-view";
import { describeHistoricalDose, summarizeHistoricalQuantities } from "@/lib/dose-premium/historical-unit";
import {DoseTemporalEvidenceDetailsR3} from "@/components/saude/DoseTemporalEvidenceDetailsR3";
import {safeClinicalReturnM150} from "@/lib/navigation/clinical-return-m150";

import {
  Suspense,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  useRouter,
  useSearchParams,
} from "next/navigation";
import {
  motion,
} from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Info,
  Pill,
  RotateCcw,
  Zap,
} from "lucide-react";
import {
  useLiveQuery,
} from "dexie-react-hooks";

import {
  PageTransition,
} from "@/components/PageTransition";
import {
  DetailSkeleton,
} from "@/components/loading/DetailSkeleton";
import {
  useActivePersonId,
} from "@/hooks/useActivePersonId";
import {
  db,
} from "@/lib/db";
import {
  getLocalTodayISO,
} from "@/lib/health-utils";
import {
  buildMedicationDoseHistoryMonth,
  buildMedicationReviewDays,
  currentMonthKey,
  shiftMonthKey,
  type DoseHistoryDay,
} from "@/lib/medication-dose-history";
import {
  useHapticFeedback,
} from "@/lib/haptics";
import { useBrainV5Pulse } from "@/hooks/useBrainV5Pulse";
import { useAuth } from "@/hooks/useAuth";
import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";
import { indexConfirmedDoseSafetyEpisodes } from "@/lib/clinical-safety-episodes";

const WEEKDAYS = ["D", "S", "T", "Q", "Q", "S", "S"];

function formatDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, day, 12));
}

function formatQuantity(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: 2,
  }).format(value);
}

function actualTime(value?: string, slotDay?: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const day = [date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  const hour = date.toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  return slotDay && day!==slotDay ? date.toLocaleDateString("pt-BR")+" às "+hour : hour;
}

function DayCell({
  day,
  selected,
  today,
  hasSafety,
  onSelect,
}: {
  day: DoseHistoryDay;
  selected: boolean;
  today: string;
  hasSafety: boolean;
  onSelect: () => void;
}) {
  const hasTaken = day.takenScheduled > 0;
  const hasIgnored = day.ignoredScheduled > 0;
  const hasMissing = day.unconfirmed > 0;
  const hasAvulsa = day.avulsas > 0;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={"relative min-h-[58px] min-w-0 rounded-xl border p-1.5 text-left transition-colors active:scale-[.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice " +
        (selected
          ? "border-ice bg-ice/15"
          : day.inMonth
            ? "border-surface-border/50 bg-surface-raised/60"
            : "border-transparent bg-transparent opacity-30")}
      aria-label={`${formatDate(day.date)}. ${day.takenScheduled} tomada(s) programada(s), ${day.ignoredScheduled} ignorada(s), ${day.unconfirmed} sem confirmação.`}
      aria-pressed={selected}
      aria-current={day.date === today ? "date" : undefined}
    >
      <span className={"text-[10px] font-bold " +
        (day.date === today ? "text-ice" : "text-ink-primary")}
      >
        {day.dayNumber}
      </span>

      <div className="absolute bottom-1.5 left-1.5 right-1.5 flex flex-wrap gap-1">
        {hasTaken && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
        {hasIgnored && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
        {hasMissing && <span className="h-1.5 w-1.5 rounded-full bg-coral" />}
        {hasAvulsa && <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />}
        {hasSafety && <span title="Alerta de quantidade preservado" className="h-2 w-2 rounded-sm bg-amber-300" />}
      </div>
    </button>
  );
}

function HistoryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activePersonId } = useActivePersonId();
  const { trigger } = useHapticFeedback();
  const [medicationId, setMedicationId] = useState(searchParams.get("id") || "");
  const review28 = searchParams.get("review") === "28";
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timeout);
      const instant = new Date();
      setNow(instant);
      if (!document.hidden) timeout = setTimeout(refresh, 60_000 - instant.getTime() % 60_000);
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const today = getLocalTodayISO(now);
  const currentTime = [now.getHours(), now.getMinutes()].map(value => String(value).padStart(2, "0")).join(":");
  const requestedDay=searchParams.get('day');
  const requestedMonth=searchParams.get('month');
  const initialDay=requestedDay&&validDay(requestedDay)?requestedDay:today;
  const initialMonth=requestedMonth&&/^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth)?requestedMonth:initialDay.slice(0,7);
  const [monthKey, setMonthKey] = useState(initialMonth);
  const [selectedDate, setSelectedDate] = useState(initialDay);
  const { user } = useAuth();
  const { records: brainEpisodes } = useBrainV5Pulse();

  const scopeKey = JSON.stringify([user?.id, activePersonId]);
  const scopedHistory = useLiveQuery(async () => {
    if (!activePersonId || !user?.id) return { scopeKey, medications: [], logs: [] };
    const [medications, logs] = await Promise.all([
      db.medicamentos.where("[user_id+person_id]").equals([user.id,activePersonId]).toArray(),
      db.doseLogs.where("[user_id+person_id]").equals([user.id,activePersonId]).toArray(),
    ]);
    return {
      scopeKey,
      medications: medications.filter(row => row.user_id === user.id && row.person_id === activePersonId),
      logs: logs.filter(row => row.user_id === user.id && row.person_id === activePersonId),
    };
  }, [scopeKey]);
  const scoped = scopedHistory?.scopeKey === scopeKey ? scopedHistory : undefined;
  const medication = scoped?.medications.find(row => row.id === medicationId);
  const logs = useMemo(() => scoped?.logs.filter(row => !medicationId || row.medicamento_id === medicationId), [scoped, medicationId]);
  const medicationNames = useMemo(() => new Map(scoped?.medications.map(row => [row.id, row.nome])), [scoped]);
  const logsById = useMemo(() => new Map(scoped?.logs.filter(row => row.id).map(row => [row.id!, row])), [scoped]);
  const [reviewProof,setReviewProof]=useState<{key:string;proof:CountChronology|null}|null>(null);
  const [reviewBusy,setReviewBusy]=useState<string|null>(null);
  const reviewEpoch=useStockReviewEpoch(user?.id,activePersonId);
  const proofKey=JSON.stringify([scopeKey,reviewEpoch,medication?.id,medication?.estoque_ciclo_id,medication?.updated_at]);
  const proofs=useMemo(()=>{
    const current=reviewEpoch?cachedReviewProofs({user_id:user?.id??'',person_id:activePersonId??''},reviewEpoch,scoped?.medications??[]):new Map<string,CountChronology>();
    if(reviewProof?.key===proofKey&&reviewProof.proof&&medication?.id)current.set(medication.id,reviewProof.proof);
    return current;
  },[reviewEpoch,user?.id,activePersonId,scoped,now,reviewProof,proofKey,medication?.id]);
  const stockReviews=useMemo(()=>summarizeStockReviews({scope:{user_id:user?.id??'',person_id:activePersonId??''},records:logs??[],medications:scoped?.medications??[],asOf:now.toISOString(),proofs}),[user?.id,activePersonId,logs,scoped,now,proofs]);
  const reviewById=useMemo(()=>new Map(stockReviews.map(item=>[item.doseId,item])),[stockReviews]);
  const pendingReviews=stockReviews.filter(needsStockReconciliation);
  const reviewGroups=useMemo(()=>groupPendingReviews(stockReviews),[stockReviews]);
  const historyWithoutProof=stockReviews.filter(item=>item.status==='unverified_history'||item.status==='historical');
  const coveredReviews=stockReviews.filter(item=>item.status==='covered');
  const [reviewLimit,setReviewLimit]=useState(10);
  const reviewRequested=searchParams.get('stock_review')==='1';
  const reviewHistoryHref=(id:string,day?:string)=>'/saude/medicamentos/historico?'+new URLSearchParams({id,stock_review:'1',...(day?{day}:{})}).toString();
  const resolveReviewProof=async()=>{
    if(!medication?.id||!activePersonId||reviewBusy)return;
    const key=proofKey;setReviewBusy(key);
    try{const proof=await doseLogsRepository.readStockCountProof(activePersonId,medication.id);setReviewProof({key,proof});}
    finally{setReviewBusy(null);}
  };
  useEffect(()=>{
    if(!activePersonId||!scoped?.medications||pendingReviews.length===0)return;
    const targets=[...new Set(pendingReviews.map(r=>r.medicationId))]
      .filter(id=>!proofs.has(id))
      .map(id=>scoped.medications.find(m=>m.id===id))
      .filter((m):m is NonNullable<typeof m>=>Boolean(m?.id&&m.estoque_ciclo_id))
      .slice(0,6);
    if(targets.length===0)return;
    let active=true;
    for(const target of targets){
      const key=JSON.stringify([scopeKey,reviewEpoch,target.id,target.estoque_ciclo_id,target.updated_at]);
      if(reviewProof?.key===key)continue;
      void doseLogsRepository.readStockCountProof(activePersonId,target.id!).then(proof=>{
        if(active&&proof&&medication?.id===target.id)setReviewProof({key:proofKey,proof});
      }).catch(()=>{});
    }
    return()=>{active=false;};
  },[activePersonId,scoped?.medications,pendingReviews,proofs,scopeKey,reviewEpoch,reviewProof?.key,medication?.id,proofKey]);
  const stockEvidenceLabel=(id?:string)=>{
    const item=id?reviewById.get(id):undefined;if(!item)return null;
    if(item.status==='applied'&&item.comparableQuantity!==null)return `Baixa registrada · ${describeHistoricalDose({quantidade:item.comparableQuantity,unidade_dose:item.stockUnit as import("@/lib/dose-premium/historical-unit").DoseUnitCode,fonte_unidade:"declared"})}`;
    return item.label;
  };
  const temporalDetails=(event?: {id?:string;kind:string;tomadoEm?:string;ignoradoEm?:string})=>{
    const row=event?.id?logsById.get(event.id):undefined;
    if(!row||!user?.id||!activePersonId||event?.kind==="conflict"||(!event?.tomadoEm&&!event?.ignoradoEm))return null;
    return <DoseTemporalEvidenceDetailsR3 key={JSON.stringify([scopeKey,row.id,row.updated_at,row.tomado_em,row.ignorado_em])} row={row} userId={user.id} personId={activePersonId}/>;
  };
  const [visibleEvents, setVisibleEvents] = useState(40);
  const [nature, setNature] = useState<"all" | "scheduled" | "sos" | "extra" | "unknown">("all");

  // M118: review only recorded administrations for this person's medication, no inference from missing slots.
  const reviewDays = useMemo(() => review28 && logs && user?.id && activePersonId
    ? buildMedicationReviewDays(logs,{userId:user.id,personId:activePersonId,today,asOf:now}) : [],
    [review28,logs,today,now,user?.id,activePersonId]);

  const doseSafety = useMemo(() => user?.id && activePersonId ? indexConfirmedDoseSafetyEpisodes(
    logs || [], brainEpisodes, user.id, activePersonId
  ) : new Map(), [logs, brainEpisodes, user?.id, activePersonId]);
  const safetyDates = useMemo(() => new Set([...doseSafety.values()].map(item => item.date)), [doseSafety]);

  const model = useMemo(() => {
    if (!logs || (medicationId && !medication)) return null;
    if (medication) return buildMedicationDoseHistoryMonth({ medication, logs, monthKey, today, currentTime });
    // Reuse each medication's calendar projection. Match occurrences before combining days,
    // keeping coincident times on different medications independent.
    const byMedication = new Map<string, typeof logs>();
    for (const log of logs) {
      const entries = byMedication.get(log.medicamento_id) ?? [];
      entries.push(log);
      byMedication.set(log.medicamento_id, entries);
    }
    const inputs = new Map(scoped?.medications.map(row => [row.id, row]));
    for (const id of byMedication.keys()) {
      if (!inputs.has(id)) inputs.set(id, { id, user_id: user!.id, person_id: activePersonId! } as NonNullable<typeof medication>);
    }
    const empty = buildMedicationDoseHistoryMonth({
      medication: { id: "", user_id: user?.id, person_id: activePersonId } as NonNullable<typeof medication>,
      logs: [], monthKey, today, currentTime,
    });
    const calendars = [...inputs].map(([id, entry]) =>
      buildMedicationDoseHistoryMonth({ medication: entry, logs: byMedication.get(id ?? "") ?? [], monthKey, today, currentTime }));
    const days = empty.days.map((day, index) => {
      const entries = calendars.map(calendar => calendar.days[index]);
      return {
        ...day,
        events: entries.flatMap(entry => entry.events).sort((a,b) => b.horario.localeCompare(a.horario)),
        takenScheduled: entries.reduce((total, entry) => total + entry.takenScheduled, 0),
        ignoredScheduled: entries.reduce((total, entry) => total + entry.ignoredScheduled, 0),
        unconfirmed: entries.reduce((total, entry) => total + entry.unconfirmed, 0),
        avulsas: entries.reduce((total, entry) => total + entry.avulsas, 0),
      };
    });
    const sum = (key: "expected" | "taken" | "ignored" | "unconfirmed" | "avulsas") =>
      calendars.reduce((total, calendar) => total + calendar.summary[key], 0);
    const quantities = summarizeHistoricalQuantities(days.filter(day => day.inMonth).flatMap(day => day.events)
      .filter(event => event.kind !== "conflict" && event.tomadoEm && !event.ignoradoEm));
    const expected = sum("expected");
    return { ...empty, days, summary: {
      ...empty.summary, expected, taken: sum("taken"), ignored: sum("ignored"), unconfirmed: sum("unconfirmed"),
      avulsas: sum("avulsas"), quantityGroups: quantities.groups, logsWithoutComparableQuantity: quantities.unknown,
      recordCoveragePercent: expected ? Math.min(100, Math.round(100 * (sum("taken") + sum("ignored")) / expected)) : null,
    } };
  }, [medication, logs, monthKey, today, currentTime, medicationId, scoped, user?.id, activePersonId]);

  useEffect(() => {
    if (!model) return;
    const selectedStillVisible = model.days.some((day) =>
      day.inMonth && day.date === selectedDate
    );
    if (!selectedStillVisible) {
      const firstInMonth = model.days.find((day) => day.inMonth);
      if (firstInMonth) setSelectedDate(firstInMonth.date);
    }
  }, [model, selectedDate]);

  if (!scoped || logs === undefined) {
    return <DetailSkeleton />;
  }

  if (!activePersonId || !model) {
    return (
      <main className="min-h-screen bg-void px-5 py-12 text-center">
        <AlertCircle size={30} className="mx-auto text-coral" />
        <h1 className="mt-4 text-lg font-bold text-ink-primary">
          Histórico indisponível
        </h1>
        <p className="mt-2 text-sm text-ink-muted">
          O medicamento não foi encontrado para a pessoa ativa.
        </p>
        <button
          type="button"
          onClick={() => router.replace("/saude/medicamentos")}
          className="mt-5 rounded-2xl bg-ice px-4 py-3 text-sm font-bold text-void"
        >
          Voltar aos medicamentos
        </button>
      </main>
    );
  }

  const selectedDay =
    model.days.find((day) => day.date === selectedDate) || model.days[0];
  const daySafety = [...doseSafety.values()].filter(item => item.date === selectedDay.date);
  // M136: consumption is a confirmed event, never inferred from an empty slot.
  const recordedDailyEvents = selectedDay.events.filter(event => event.kind !== "planned");
  const matchesNature = (event: DoseHistoryDay["events"][number]) =>
    nature === "all" || (nature === "unknown" ? !event.origin
      : nature === "scheduled" ? event.origin === "scheduled" || event.origin === "planned" : event.origin === nature);
  const extraEvents = selectedDay.events.filter(event => matchesNature(event) && (
    event.kind === "avulsa" || event.kind === "unknown_origin" || event.kind === "conflict" ||
    !selectedDay.expectedSlots.includes(event.horario)));
  const dailyTakenEvents = recordedDailyEvents.filter(event => event.kind!=="conflict"&&Boolean(event.tomadoEm)&&!event.ignoradoEm);
  const dailyQuantitySummary=summarizeHistoricalQuantities(dailyTakenEvents);
  const monthlyDays = model.days.filter(day => day.inMonth);
  const monthlyEvents = monthlyDays.flatMap(day => day.events).filter(event => event.kind !== "planned");
  const monthlyDaysWithRecords = monthlyDays.filter(day => day.events.some(event => event.kind !== "planned")).length;
  const monthlyDaysUnconfirmed = monthlyDays.filter(day => day.unconfirmed > 0).length;
  const canGoNext = monthKey < (initialMonth > currentMonthKey() ? initialMonth : currentMonthKey());


  const navigateMonth = (delta: number) => {
    trigger("vibrate");
    setVisibleEvents(40);
    setMonthKey((current) => shiftMonthKey(current, delta));
  };

  const reviewPanel=((pendingReviews.length>0||reviewRequested||coveredReviews.length>0)&&<section aria-label="Conciliação de estoque" className="rounded-[24px] border border-amber-400/25 bg-surface p-4 space-y-3">
            <div className="flex items-start gap-2"><AlertCircle size={20} className="shrink-0 text-amber-300"/><div className="min-w-0 flex-1"><h2 className="font-bold text-ink-primary">Conciliação de estoque</h2><p className="mt-1 text-xs text-ink-muted">{pendingReviews.length} registros para conferir em {reviewGroups.length} grupos · todo o histórico{coveredReviews.length? ` · ${coveredReviews.length} com contagem posterior comprovada`:""}. As tomadas originais permanecem registradas.</p></div></div>
            {reviewRequested&&medication?.id&&<button type="button" className="min-h-11 text-sm text-ice" onClick={()=>{setMedicationId("");setVisibleEvents(40);setReviewLimit(10);}}>Ver todos os medicamentos</button>}
            {medication?.id&&<button type="button" disabled={Boolean(reviewBusy)} onClick={()=>void resolveReviewProof()} className="min-h-11 w-full rounded-xl border border-ice/25 bg-ice/10 px-3 text-sm font-semibold text-ice">{reviewBusy===proofKey?"Consultando recibos…":"Recuperar evidência da contagem"}</button>}
            {reviewProof?.key===proofKey&&!reviewProof.proof&&<p role="status" className="text-xs text-ink-muted">Recibo não confirmado nesta leitura. Nenhum saldo será alterado.</p>}
            {reviewGroups.slice(0,reviewLimit).map(({key,first,records})=><div key={scopeKey+key} className="rounded-xl border border-surface-border bg-surface-raised p-3">
              <p className="break-words text-sm font-semibold text-ink-primary">{medicationNames.get(first.medicationId)??"Medicamento indisponível"}</p>
              <p className="mt-1 text-xs text-amber-300">{first.label}</p>
              <p className="mt-1 text-xs text-ink-muted">{first.detail}</p>
              <ReviewRecords records={records}/>
              {!medication&&medicationNames.has(first.medicationId)&&<button type="button" className="min-h-11 text-sm font-semibold text-ice" onClick={()=>{setMedicationId(first.medicationId);setVisibleEvents(40);setReviewLimit(10);}}>Conferir medicamento</button>}
            </div>)}
            {reviewGroups.length>reviewLimit&&<button type="button" className="min-h-11 w-full text-sm font-semibold text-ice" onClick={()=>setReviewLimit(v=>v+20)}>Mostrar mais grupos</button>}
            {coveredReviews.length>0&&<details className="rounded-xl border border-surface-border p-3"><summary className="cursor-pointer text-sm font-semibold text-emerald-300">Contagem posterior comprovada ({coveredReviews.length})</summary>{coveredReviews.slice(0,reviewLimit).map(item=><p key={item.doseId} className="mt-2 text-xs text-ink-muted">{new Date(item.actualAt).toLocaleString("pt-BR")} · {item.detail}</p>)}</details>}
            {medication?.id&&pendingReviews.length>0&&<button type="button" onClick={()=>router.push(medicationStockCountHref(medication.id!,reviewHistoryHref(medication.id!,selectedDate)))} className="min-h-11 w-full rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 text-sm font-semibold text-amber-300">Conferir saldo físico atual</button>}
            {historyWithoutProof.length>0&&<p className="text-[11px] text-ink-muted">{historyWithoutProof.length} registro(s) históricos sem recibo de baixa ou com decisão explícita de não movimentar. Não são somados automaticamente às pendências.</p>}
            <p className="text-xs text-ink-muted">Não repita tomadas nem desconte registros antigos automaticamente. Uma nova contagem só deve refletir o saldo realmente conferido.</p>
          </section>);

  return (
    <PageTransition>
      <main className="min-h-[100dvh] bg-void pb-[calc(8rem+env(safe-area-inset-bottom))]">
        <header className="sticky top-0 z-20 border-b border-surface-border/30 bg-void/90 px-5 pb-4 pt-4 backdrop-blur-xl">
          <div className="flex items-center gap-3 pt-3">
            <button
              type="button"
              onClick={() => router.replace(safeClinicalReturnM150(searchParams.get("return_to"),"/saude/medicamentos/historico","/saude/medicamentos/detalhes?id=" + encodeURIComponent((searchParams.get("id") || ""))))}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-surface-border/50 bg-surface-raised text-ink-secondary active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
              aria-label="Voltar à origem do histórico de medicamentos"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ice">
                Histórico de doses
              </p>
              <h1 className="mt-1 break-words font-display text-lg font-bold text-ink-primary">
                {medication?.nome ?? "Todos os medicamentos"}
              </h1>
              {medication?.dosagem && (
                <p className="mt-0.5 break-words text-[11px] leading-snug text-ink-muted">
                  {medication.dosagem}
                </p>
              )}
            </div>
          </div>
        </header>

        <div className="space-y-4 px-4 pt-4">
          {reviewRequested&&reviewPanel}
          {!searchParams.get("id")&&<fieldset className="flex flex-wrap gap-2">
            <legend className="mb-2 text-xs font-semibold text-ink-muted">Medicamento</legend>
            <button type="button" aria-pressed={!medicationId} onClick={() => {trigger("vibrate");setMedicationId("");setVisibleEvents(40);}} className="min-h-11 rounded-xl border border-surface-border px-3 text-sm aria-pressed:bg-ice/15">Todos os medicamentos</button>
            <details className="group w-full rounded-xl border border-surface-border bg-surface">
              <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm">Escolher medicamento</summary>
              <div className="max-h-64 overflow-y-auto px-2 pb-2">
                {scoped.medications.filter(row => row.id).map(row => <button key={row.id} type="button" aria-pressed={medicationId === row.id} onClick={event => {
                  trigger("vibrate");
                  setMedicationId(row.id!);
                  setVisibleEvents(40);
                  event.currentTarget.closest("details")?.removeAttribute("open");
                }} className="flex min-h-11 w-full items-center gap-2 break-words rounded-lg px-2 text-left text-sm aria-pressed:bg-ice/15"><MedicationFormatIcon formato={row.formato} cores={row.cores} size={24} className="shrink-0"/><span className="min-w-0 break-words">{row.nome}</span></button>)}
              </div>
            </details>
          </fieldset>}
          <fieldset className="flex flex-wrap gap-1.5">
            <legend className="mb-2 text-xs font-semibold text-ink-muted">Filtrar registros do dia</legend>
            {([
              ["all", "Todas"], ["scheduled", "Programadas"], ["sos", "SOS"], ["extra", "Extras"], ["unknown", "Origem não informada"],
            ] as const).map(([value, label]) => <button type="button" key={value} aria-pressed={nature === value}
              onClick={() => {setNature(value);setVisibleEvents(40);trigger("vibrate");}}
              className="min-h-11 rounded-xl border border-surface-border px-2 text-xs aria-pressed:border-ice/45 aria-pressed:bg-ice/15">{label}</button>)}
          </fieldset>
          {review28 && <section aria-label="Revisão dos registros da análise" className="rounded-[22px] border border-violet-400/25 bg-violet-400/[.04] p-3.5">
            <h2 className="text-sm font-bold text-violet-200">Revisar registros · últimos 28 dias</h2>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">Lançamentos confirmados para este medicamento e pessoa. As datas sem registros não provam que a dose não foi tomada. Se houver erro, revise o dia pelo fluxo existente.</p>
            {!reviewDays.length ? <p className="mt-3 text-xs text-ink-muted">Nenhuma tomada confirmada nesta janela.</p> :
              <div className="mt-3 space-y-1.5">{reviewDays.map(day => <button key={day.date} type="button" onClick={() => {setMonthKey(day.date.slice(0,7));setSelectedDate(day.date);}} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-surface-border bg-surface px-3 text-left text-xs">
                <span className="font-semibold text-ink-primary">{day.date.split("-").reverse().join("/")}</span>
                <span className="text-ink-secondary">{day.total} tomada(s){day.sos?` · ${day.sos} SOS/extra`:""} · abrir dia</span>
              </button>)}</div>}
            <p className="mt-3 text-[10px] text-ink-muted">Ações de correção exigem confirmação e permanecem no histórico canônico; esta lista não grava doses.</p>
          </section>}
          <section className="overflow-hidden rounded-[28px] border border-surface-border/60 bg-surface p-4 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => navigateMonth(-1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-surface-border/50 bg-surface-raised text-ink-secondary active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
                aria-label="Mês anterior"
              >
                <ChevronLeft size={16} />
              </button>
              <div className="text-center">
                <p className="text-sm font-bold text-ink-primary">
                  {model.monthLabel.charAt(0).toLocaleUpperCase("pt-BR")+model.monthLabel.slice(1)}
                </p>
                <p className="mt-0.5 text-[11px] text-ink-faint">
                  Baseado somente em registros salvos
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateMonth(1)}
                disabled={!canGoNext}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-surface-border/50 bg-surface-raised text-ink-secondary active:scale-95 disabled:opacity-25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
                aria-label="Próximo mês"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {WEEKDAYS.map((day, index) => (
                <div key={day + index} className="pb-1 text-center font-mono text-[10px] font-bold text-ink-faint">
                  {day}
                </div>
              ))}
              {model.days.map((day) => (
                <DayCell
                  key={day.date}
                  day={day}
                  selected={day.date === selectedDate}
                  today={today}
                  hasSafety={safetyDates.has(day.date)}
                  onSelect={() => {
                    trigger("vibrate");
                    setVisibleEvents(40);
                    setSelectedDate(day.date);
                  }}
                />
              ))}
            </div>

            <div className="mt-4 flex flex-wrap gap-x-3 gap-y-2 border-t border-surface-border/50 pt-3 text-[11px] text-ink-muted">
              <span className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-emerald-400" />Tomada</span>
              <span className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-amber-400" />Ignorada</span>
              <span className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-coral" />Sem confirmação</span>
              <span className="flex items-center gap-1.5"><i className="h-1.5 w-1.5 rounded-full bg-violet-400" />SOS / avulsa</span>
            </div>
          </section>

          <section aria-label="Resumo do mês selecionado" className="space-y-2">
            <div className="flex flex-col items-start gap-1.5 px-1 min-[420px]:flex-row min-[420px]:items-end min-[420px]:justify-between min-[420px]:gap-3">
              <div><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ice">Mês selecionado</p>
              <h2 className="mt-1 text-sm font-bold capitalize text-ink-primary">{model.monthLabel}</h2></div>
              <span className="text-[10px] text-ink-muted">{monthlyDaysWithRecords} dia(s) com registros · {monthlyDaysUnconfirmed} com horários sem confirmação</span>
            </div>
            <div className="grid grid-cols-2 gap-2" aria-label="Eventos e unidades do mês">
              <div className="rounded-xl border border-surface-border/55 bg-surface p-3"><strong className="block text-lg font-mono text-ink-primary">{monthlyEvents.length}</strong><span className="text-[10px] text-ink-muted">eventos registrados no mês</span></div>
              <div className="rounded-xl border border-surface-border/55 bg-surface p-3"><span className="block text-[10px] text-ink-muted">Quantidades por unidade no mês</span>{model.summary.quantityGroups.length?model.summary.quantityGroups.map(group=><strong key={group.key} className="block break-words text-base text-ink-primary">{group.label}</strong>):<strong className="block text-sm text-ink-primary">Não informadas</strong>}{model.summary.logsWithoutComparableQuantity>0&&<span className="block text-[10px] text-amber-300">{model.summary.logsWithoutComparableQuantity} evento(s) sem unidade ou quantidade comparável</span>}</div>
            </div>
          </section>
          <section className="grid grid-cols-2 gap-2" aria-label="Situação dos horários do mês">
            <div className="rounded-[20px] border border-emerald-400/20 bg-emerald-400/5 p-3">
              <CheckCircle2 size={14} className="text-emerald-400" />
              <p className="mt-2 font-mono text-lg font-bold text-emerald-400">{model.summary.taken}</p>
              <p className="text-[11px] text-ink-muted">tomadas programadas</p>
            </div>
            <div className="rounded-[20px] border border-coral/20 bg-coral/5 p-3">
              <Clock3 size={14} className="text-coral" />
              <p className="mt-2 font-mono text-lg font-bold text-coral">{model.summary.unconfirmed}</p>
              <p className="text-[11px] text-ink-muted">sem confirmação</p>
            </div>
            <div className="rounded-[20px] border border-ice/20 bg-ice/5 p-3">
              <CalendarDays size={14} className="text-ice" />
              <p className="mt-2 font-mono text-lg font-bold text-ice">
                {model.summary.recordCoveragePercent === null ? "—" : model.summary.recordCoveragePercent + "%"}
              </p>
              <p className="text-[11px] text-ink-muted">horários revisados</p>
            </div>
            <div className="rounded-[20px] border border-violet-400/20 bg-violet-400/5 p-3">
              <Zap size={14} className="text-violet-400" />
              <p className="mt-2 font-mono text-lg font-bold text-violet-300">{model.summary.avulsas}</p>
              <p className="text-[11px] text-ink-muted">SOS / avulsas</p>
            </div>
          </section>

          <div className="flex items-start gap-2 rounded-2xl border border-ice/15 bg-ice/5 p-3">
            <Info size={14} className="mt-0.5 shrink-0 text-ice" />
            <p className="text-[11px] leading-relaxed text-ink-muted">
              “Sem confirmação” significa apenas que o Vault não encontrou um registro para o horário previsto. Isso não prova que a dose não foi tomada.
            </p>
          </div>

          {daySafety.length > 0 && <section role="note" className="rounded-[22px] border border-amber-300/25 bg-amber-300/[.05] p-3.5">
            <h2 className="flex items-center gap-2 text-xs font-bold text-amber-200"><AlertCircle size={16}/> Alertas preservados neste dia · {daySafety.length}</h2>
            {daySafety.map(item => <div key={item.doseId} className="mt-2 border-t border-amber-300/15 pt-2 text-[11px] leading-relaxed">
              <p className="font-semibold text-ink-primary">{item.title}</p>
              <p className="mt-1 text-ink-muted">Informado: {item.quantity} {item.unit} · Referência interna: {item.referenceQuantity === null ? "desconhecida" : `${item.referenceQuantity} ${item.unit}`}</p>
              <p className="mt-1 text-ink-muted">{item.reviewedAt ? "Conferência pessoal registrada (não equivale a avaliação profissional)." : "Sem conferência pessoal registrada."}</p>
            </div>)}
            <p className="mt-2 text-[10px] text-amber-200/80">A referência histórica não determina dose segura ou prescrita.</p>
          </section>}
          {!reviewRequested&&reviewPanel}
          <section className="rounded-[26px] border border-surface-border/60 bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ice">Dia selecionado</p>
                <h2 className="mt-1 text-sm font-bold capitalize text-ink-primary">{formatDate(selectedDay.date)}</h2>
              </div>
              {selectedDay.date <= today && (
                <button
                  type="button"
                  onClick={() => {
                    trigger("vibrate");
                    router.push(
                      "/hoje?data=" + selectedDay.date + "&retro=1&medicamento=" + medicationId
                    );
                  }}
                  className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-ice/20 bg-ice/10 px-3 py-2 text-[11px] font-bold text-ice active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
                >
                  <RotateCcw size={12} />
                  Revisar
                </button>
              )}
              </div>

            <div className="mt-3 grid grid-cols-2 gap-2" aria-label="Eventos e unidades do dia selecionado">
              <div className="rounded-xl border border-ice/20 bg-ice/[.035] p-3"><strong className="block text-base font-mono text-ink-primary">{recordedDailyEvents.length}</strong><span className="text-[10px] text-ink-muted">eventos registrados neste dia</span></div>
              <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/[.035] p-3"><span className="block text-[10px] text-ink-muted">Quantidades por unidade no dia</span>{dailyQuantitySummary.groups.length?dailyQuantitySummary.groups.map(group=><strong key={group.key} className="block break-words text-sm text-ink-primary">{group.label}</strong>):<strong className="block text-sm text-ink-primary">Não informadas</strong>}{dailyQuantitySummary.unknown>0&&<span className="block text-[10px] text-amber-300">{dailyQuantitySummary.unknown} evento(s) sem unidade ou quantidade comparável</span>}</div>
            </div>
            <p className="mt-2 text-[10px] leading-snug text-ink-muted">{selectedDay.takenScheduled} tomada(s) da rotina · {selectedDay.ignoredScheduled} ignorada(s) · {selectedDay.avulsas} SOS/avulsa(s) · {selectedDay.unconfirmed} horário(s) sem confirmação. Registro ausente não comprova dose não tomada.</p>

            <div className="mt-4 space-y-2">
              {(nature === "all" || nature === "scheduled") && selectedDay.expectedSlots.map((slot) => {
                const event = selectedDay.events.find((item) =>
                  item.horario === slot && (item.kind === "scheduled_taken" || item.kind === "scheduled_ignored" || item.kind === "planned")
                );
                const slotState = selectedDay.slotStates[slot];
                const takenTime = actualTime(event?.tomadoEm,selectedDay.date);
                const decisionTime = actualTime(event?.ignoradoEm,selectedDay.date);
                const stock = stockEvidenceLabel(event?.id);
                return (
                  <div key={slot} className="grid min-w-0 grid-cols-[36px_minmax(0,1fr)] items-start gap-3 rounded-2xl border border-surface-border/50 bg-surface-raised p-3">
                    <div className={"flex h-9 w-9 shrink-0 items-center justify-center rounded-xl " +
                      (event?.kind === "scheduled_taken"
                        ? "bg-emerald-400/10 text-emerald-400"
                        : event?.kind === "scheduled_ignored"
                          ? "bg-amber-400/10 text-amber-400"
                          : slotState === "awaiting" ? "bg-amber-400/10 text-amber-400" : "bg-surface text-ink-muted")}
                    >
                      {event?.kind === "scheduled_taken" ? <CheckCircle2 size={16} /> : <Clock3 size={16} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-xs font-bold text-ink-primary">Programada · {slot}</p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {event?.kind === "scheduled_taken"
                          ? takenTime ? "Horário real: " + takenTime : "Horário real não informado"
                          : event?.kind === "scheduled_ignored"
                            ? decisionTime ? "Não tomada informada: " + decisionTime : "Não tomada registrada"
                            : slotState === "scheduled" ? "Programada" : slotState === "awaiting" ? "Aguardando registro" : "Sem confirmação"}
                      </p>
                      {stock && <p className="mt-1 text-xs text-ink-muted">{stock}</p>}
                      {temporalDetails(event)}
                      {event?.pharmaceuticalSnapshot && <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-muted"><MedicationFormatIcon formato={event.pharmaceuticalSnapshot.formato} cores={event.pharmaceuticalSnapshot.cores} size={18} className="shrink-0"/><span className="min-w-0 break-words">{event.pharmaceuticalSnapshot.nome} · {event.pharmaceuticalSnapshot.dosagem || 'Concentração não informada'} · Cadastro no registro</span></p>}
                      {event?.quantidade !== undefined && <p className="mt-1 break-words text-[11px] font-semibold text-ink-muted">{describeHistoricalDose(event)}</p>}
                    </div>
                  </div>
                );
              })}

              {extraEvents.slice(0, visibleEvents)
                .map((event, index) => {
                  const stock = stockEvidenceLabel(event.id);
                  return (
                  <div key={event.id || event.horario + index} className="grid min-w-0 grid-cols-[36px_minmax(0,1fr)] items-start gap-3 rounded-2xl border border-violet-400/20 bg-violet-400/5 p-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-400/10 text-violet-400">
                      <Zap size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      {!medication && <p className="break-words text-sm font-semibold">{medicationNames.get(logsById.get(event.id ?? "")?.medicamento_id ?? "") ?? event.pharmaceuticalSnapshot?.nome ?? "Medicamento indisponível"}</p>}
                      <p className="font-mono text-xs font-bold text-ink-primary">{event.scheduledHour ? "Programada · "+event.scheduledHour : "Sem horário programado informado"}</p>
                      {event.tomadoEm && <p className="text-[11px] text-ink-secondary">Horário real: {actualTime(event.tomadoEm,selectedDay.date)}</p>}
                      {event.ignoradoEm && <p className="text-[11px] text-ink-secondary">Não tomada informada: {actualTime(event.ignoradoEm,selectedDay.date)}</p>}
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {event.kind === "avulsa"
                          ? event.origin === "extra"
                            ? "Dose extra registrada"
                            : "Dose SOS / avulsa registrada"
                          : event.kind==='unknown_origin' ? (event.tomadoEm ? 'Tomada registrada · origem não informada' : event.ignoradoEm ? 'Não tomada registrada · origem não informada' : 'Registro com origem não informada') : event.kind==='conflict' ? 'Registros conflitantes · revisão necessária' : event.kind==='scheduled_taken' ? 'Tomada programada registrada' : event.kind==='scheduled_ignored' ? 'Marcada como ignorada' : event.kind==='planned' ? (event.origin==='scheduled'?'Pendência da rotina, sem confirmação':'Planejada, sem confirmação') : 'Registro fora da rotina atual' }
                      </p>
                      {stock && <p className="mt-1 text-xs text-ink-muted">{stock}</p>}
                      {temporalDetails(event)}
                      {event.pharmaceuticalSnapshot && <p className="mt-1 flex items-center gap-1.5 text-[11px] text-ink-muted"><MedicationFormatIcon formato={event.pharmaceuticalSnapshot.formato} cores={event.pharmaceuticalSnapshot.cores} size={18} className="shrink-0"/><span className="min-w-0 break-words">{event.pharmaceuticalSnapshot.nome} · {event.pharmaceuticalSnapshot.dosagem || 'Concentração não informada'} · Cadastro no registro</span></p>}
                      {event.quantidade !== undefined && <p className="mt-1 break-words text-[11px] font-semibold text-violet-300">{describeHistoricalDose(event)}</p>}
                    </div>
                  </div>
                );})}

              {nature !== "all" && extraEvents.length === 0 && !(nature === "scheduled" && selectedDay.expectedSlots.length) &&
                <p className="py-3 text-xs text-ink-muted">Nenhum registro com este filtro.</p>}
              {extraEvents.length>visibleEvents && <button type="button" onClick={()=>setVisibleEvents(count=>count+40)} className="min-h-11 w-full rounded-xl border border-surface-border text-sm">Mostrar mais registros ({visibleEvents} de {extraEvents.length})</button>}
              {selectedDay.expectedSlots.length === 0 && selectedDay.events.length === 0 && (
                <div className="py-6 text-center">
                  <Pill size={22} className="mx-auto text-ink-faint" />
                  <p className="mt-2 text-xs font-semibold text-ink-muted">Nenhuma dose registrada neste dia</p>
                  <p className="mt-1 text-[11px] text-ink-faint">
                    {medication?.tipo_uso === "sos"
                      ? "Medicamentos SOS não possuem rotina diária presumida."
                      : selectedDay.future
                        ? "Este dia ainda não chegou."
                        : "Não havia rotina conhecida para reconstruir."}
                  </p>
                </div>
              )}
            </div>
          </section>

        </div>
      </main>
    </PageTransition>
  );
}

export default function MedicationDoseHistoryPage() {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <HistoryContent />
    </Suspense>
  );
}

function ReviewRecords({records}:{records:readonly import('@/lib/dose-premium/stock-reconciliation').StockReviewItem[]}){
  const [open,setOpen]=useState(false);
  const [limit,setLimit]=useState(20);
  return <details onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary className="min-h-11 cursor-pointer py-3 text-sm text-ice">Ver registros ({records.length})</summary>
    {open&&<>
      <ul className="space-y-2 text-xs">{records.slice(0,limit).map(item=>
        <li key={item.doseId}>{new Date(item.actualAt).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})} · {item.sync==="synced"?"Registro sincronizado":item.sync==="pending"?"Sincronização pendente":"Sincronização não comprovada"}</li>
      )}</ul>
      {limit<records.length&&<button type="button" className="min-h-11 text-sm text-ice" onClick={()=>setLimit(n=>n+20)}>Mostrar mais registros</button>}
    </>}
  </details>;
}
