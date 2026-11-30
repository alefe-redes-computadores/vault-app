import { classifyDoseRealization } from "../dose-slot-authority";
import type { HealthInsight, HealthInsightContext } from "@/lib/health-insights";
import { buildCareRhythmInsights } from "@/lib/health-intelligence/care-rhythm";
import { symptomConceptCandidate, eligibleSymptomOccurrence } from "./symptom-semantics";
import { compareRecordedDoseWindows } from "@/lib/health-intelligence/recorded-dose-trend";

type WindowStats = {
  count: number;
  days: number;
  average: number | null;
  values: number[];
};

type DatedRecord = HealthInsightContext["registrosSaude"][number];
type DatedDose = HealthInsightContext["doseLogs"][number];

const DAY = 86_400_000;

function localDate(value?: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}(?:$|T|\s)/.test(value)) return null;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  const parsed = new Date(year, month - 1, day);
  return Number.isNaN(parsed.getTime()) || parsed.getFullYear() !== year ||
    parsed.getMonth() + 1 !== month || parsed.getDate() !== day ? null : parsed;
}

function dayDiff(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime();
  return Math.floor((b - a) / DAY);
}

function normalize(value?: string | null): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function recordKey(record: DatedRecord): string {
  return record.registro_chave || `${record.categoria || "registro"}:${normalize(record.tipo || record.nome || "geral")}`;
}

function recordLabel(record: DatedRecord): string {
  return record.nome || record.tipo || "Registro de saúde";
}

function inWindow(date: Date | null, today: Date, start: number, end: number): boolean {
  if (!date) return false;
  const age = dayDiff(date, today);
  return age >= start && age <= end;
}

function stats(records: DatedRecord[], today: Date, start: number, end: number): WindowStats {
  const selected = records.filter((item) => inWindow(localDate(item.data), today, start, end));
  const values = selected
    .map((item) => item.intensidade)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 10);
  return {
    count: selected.length,
    days: new Set(selected.map((item) => item.data).filter(Boolean)).size,
    average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
    values,
  };
}

function confidence(sample: number, coveredDays: number, windowDays: number): HealthInsight["confianca"] {
  const coverage = coveredDays / windowDays;
  if (sample >= 6 && coveredDays >= 4 && coverage >= 0.35) return "alta";
  if (sample >= 3 && coveredDays >= 2) return "media";
  return "baixa";
}

function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / previous) * 100);
}

function explicitLinks(record: DatedRecord): string[] {
  const raw = record as DatedRecord & {
    tratamento_ids?: string[];
    cid_ids?: string[];
    tratamentos_ids?: string[];
    cids_ids?: string[];
  };
  return [
    ...(raw.tratamento_ids || raw.tratamentos_ids || []),
    ...(raw.cid_ids || raw.cids_ids || []),
  ].filter(Boolean);
}

function enrichments(records: DatedRecord[], context: HealthInsightContext): string[] {
  const ids = new Set(records.flatMap(explicitLinks));
  if (!ids.size) return [];
  const treatmentNames = context.tratamentos
    .filter((item) => item.id && ids.has(item.id))
    .map((item) => item.nome)
    .filter((value): value is string => Boolean(value));
  const cidNames = context.cids
    .filter((item) => item.id && ids.has(item.id))
    .map((item) => item.descricao || item.codigo)
    .filter((value): value is string => Boolean(value));
  return [...treatmentNames.map((name) => `Tratamento vinculado: ${name}`), ...cidNames.map((name) => `CID vinculado: ${name}`)];
}

function takenAt(dose: DatedDose): Date | null {
  const raw=dose.tomado_em;
  if(!raw||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(raw)||!localDate(raw))return null;
  const parsed=new Date(raw);
  return Number.isFinite(parsed.getTime())?parsed:null;
}

function recordAt(record: DatedRecord): Date | null {
  if (!record.data || !localDate(record.data) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(record.horario||"")) return null;
  const parsed = new Date(`${record.data}T${record.horario}`);
  return Number.isFinite(parsed.getTime()) && parsed.getHours()===Number(record.horario!.slice(0,2)) && parsed.getMinutes()===Number(record.horario!.slice(3,5)) ? parsed : null;
}

function isTaken(dose: DatedDose): boolean {
  return classifyDoseRealization(dose).state==="taken";
}

function buildWindowPatterns(context: HealthInsightContext, today: Date, windowDays: 7 | 30): HealthInsight[] {
  const symptomRecords = context.registrosSaude.filter(
    (item) => item.categoria === "sintoma" && eligibleSymptomOccurrence(item)
  );
  const groups = new Map<string, DatedRecord[]>();
  symptomRecords.forEach((record) => {
    const key = recordKey(record);
    // V224: append in place to avoid O(n²) copies for a long symptom history.
    const existing = groups.get(key);
    if (existing) existing.push(record);
    else groups.set(key, [record]);
  });

  const insights: HealthInsight[] = [];
  for (const [key, records] of groups) {
    const current = stats(records, today, 0, windowDays - 1);
    const previous = stats(records, today, windowDays, windowDays * 2 - 1);
    if (current.count < 2 || current.days < 2) continue;

    // No historical baseline = no "worsened" or "improved" conclusion.
    // Older sparse data should not be interpreted as zero symptoms.
    const comparable = previous.count >= 2 && previous.days >= 2;
    const deltaCount = comparable ? percentChange(current.count, previous.count) : null;
    const deltaAverage = comparable && current.average !== null && previous.average !== null
      ? Number((current.average - previous.average).toFixed(1))
      : null;
    const worsening = (deltaAverage !== null && deltaAverage >= 1) || (deltaCount !== null && deltaCount >= 50 && current.count >= 3);
    const improving = (deltaAverage !== null && deltaAverage <= -1) || (deltaCount !== null && deltaCount <= -40);
    const persistent = !worsening && !improving && current.days >= Math.min(4, Math.ceil(windowDays / 4));
    if (!worsening && !improving && !persistent) continue;

    const label = recordLabel(records[0]);
    const state = worsening ? "aumentou" : improving ? "diminuiu" : "persistiu";
    const conf = confidence(current.count + previous.count, current.days + previous.days, windowDays * 2);
    const sourceRecords=records.filter(row=>inWindow(localDate(row.data),today,0,windowDays*2-1));
    const links = enrichments(sourceRecords, context);
    const medRefs=[...new Set(sourceRecords.map(row=>row.medicamento_id).filter((id):id is string=>Boolean(id)))].filter(id=>context.medicamentos.filter(m=>m.id===id).length===1);
    const treatmentRefs=[...new Set(sourceRecords.flatMap(row=>row.tratamento_ids??[]))].filter(id=>context.tratamentos.filter(t=>t.id===id).length===1);
    const conceptCandidates=records.filter(row=>inWindow(localDate(row.data),today,0,windowDays-1)).map(symptomConceptCandidate);
    const concept=conceptCandidates.length&&conceptCandidates.every(row=>row.status==="candidate") ? [...new Set(conceptCandidates.flatMap(row=>row.status==="candidate"?[row.concept]:[]))] : [];
    insights.push({
      id: `longitudinal-${windowDays}-${normalize(key)}`,
      kind: "pattern",
      categoria: "sintomas",
      titulo: `${label}: o padrão ${state} no período`,
      mensagem: `Nos ${windowDays} dias atuais houve ${current.count} registro(s) em ${current.days} dia(s). ${comparable ? `Na janela anterior, houve ${previous.count} registro(s) em ${previous.days} dia(s).` : "O período anterior não tem registros suficientes para afirmar aumento ou diminuição."} É uma leitura do histórico registrado, não um diagnóstico.`,
      urgencia: worsening ? "media" : "baixa",
      confianca: conf,
      amostra: current.count + previous.count,
      periodoDias: windowDays,
      entidadeTipo: "linha_cuidado",
      relacoesContextuais:[...medRefs.map(id=>({tipo:"medicamento",id})),...treatmentRefs.map(id=>({tipo:"tratamento",id}))],
      link: "/saude/registros",
      evidencias: [
        `Janela atual: ${current.count} registro(s) em ${current.days}/${windowDays} dias`,
        `Janela anterior: ${previous.count} registro(s) em ${previous.days}/${windowDays} dias`,
        ...(current.average !== null ? [`Intensidade média atual: ${current.average.toFixed(1)}/10`] : []),
        ...(previous.average !== null ? [`Intensidade média anterior: ${previous.average.toFixed(1)}/10`] : []),
        ...links,
        ...(concept.length===1?[`Conceito lexical para investigação: ${concept[0]}. Não constitui diagnóstico.`]:[]),
      ],
      fontesInternas: ["Registros de Saúde", ...(links.some((item) => item.startsWith("Tratamento")) ? ["Tratamentos vinculados"] : []), ...(links.some((item) => item.startsWith("CID")) ? ["CIDs vinculados"] : [])],
      proveniencia:[{version:1,producer:"longitudinal-insights",kind:"observacao_calculada",label:"Contagem e intensidade dos registros na janela",limitation:"Contagem de registros declarados, não frequência clínica real nem causalidade.",refs:[...sourceRecords.filter(row=>row.id).map(row=>({kind:"registro" as const,id:row.id!})),...medRefs.map(id=>({kind:"medicamento" as const,id})),...treatmentRefs.map(id=>({kind:"tratamento" as const,id}))]}],
      comparacao: {
        janelaAtual: `${windowDays} dias atuais`,
        janelaAnterior: `${windowDays} dias anteriores`,
        valorAtual: current.count,
        valorAnterior: previous.count,
        variacaoPercentual: deltaCount,
        tendencia: worsening ? "aumento" : improving ? "queda" : "estavel",
      },
      coberturaDias: { observados: current.days + previous.days, total: windowDays * 2 },
      acaoSegura: worsening ? "Revise a evolução registrada e leve o histórico para avaliação profissional." : "Continue registrando para confirmar se o padrão se mantém.",
    });
  }
  return insights;
}

function buildTemporalAssociations(context: HealthInsightContext, today: Date): HealthInsight[] {
  const symptoms = context.registrosSaude.filter(
    (item) => eligibleSymptomOccurrence(item) && inWindow(localDate(item.data), today, 0, 29)
  );
  const doses = context.doseLogs.filter(
    (item) => (item.dose_kind === "sos" || item.dose_kind === "extra") && isTaken(item) && inWindow(localDate(item.data), today, 0, 29)
  );
  if (symptoms.length < 3 || doses.length < 2) return [];

  const pairs: Array<{ symptom: DatedRecord; dose: DatedDose; hours: number }> = [];
  for (const symptom of symptoms) {
    const symptomTime = recordAt(symptom);
    if (!symptomTime) continue;
    const candidates = doses
      .map((dose) => ({ dose, time: takenAt(dose) }))
      .filter((item): item is { dose: DatedDose; time: Date } => Boolean(item.time))
      .map((item) => ({ ...item, hours: Math.abs(item.time.getTime() - symptomTime.getTime()) / 3_600_000 }))
      .filter((item) => item.hours <= 6)
      .sort((a, b) => a.hours - b.hours);
    if (candidates[0]) pairs.push({ symptom, dose: candidates[0].dose, hours: candidates[0].hours });
  }
  const coveredDays = new Set(pairs.map((item) => item.symptom.data).filter(Boolean)).size;
  if (pairs.length < 3 || coveredDays < 2) return [];

  const medicationNames = new Map(context.medicamentos.map((item) => [item.id, item.nome || "Medicamento"]));
  const names = Array.from(new Set(pairs.map((item) => medicationNames.get(item.dose.medicamento_id) || "Medicamento removido")));
  return [{
    id: "longitudinal-associacao-sintoma-dose-30",
    kind: "pattern",
    categoria: "sintomas",
    titulo: "Sintomas e doses SOS/extra apareceram próximos",
    mensagem: `Em ${pairs.length} ocasião(ões), um registro de sintoma e uma dose SOS/extra ficaram a até 6 horas de distância. Isso mostra apenas proximidade temporal; não demonstra causa, efeito ou necessidade de alterar dose.`,
    urgencia: "baixa",
    confianca: confidence(pairs.length, coveredDays, 30),
    amostra: pairs.length,
    periodoDias: 30,
    entidadeTipo: "linha_cuidado",
    link: "/saude/registros?filtro=doses",
    evidencias: [`${coveredDays} dia(s) com associação temporal`, `Medicamentos envolvidos: ${names.join(", ")}`, "Janela de proximidade utilizada: até 6 horas"],
    fontesInternas: ["Registros de Saúde", "Registros de doses SOS/extra", "Medicamentos"],
    proveniencia:[{version:1,producer:"longitudinal-insights",kind:"observacao_calculada",label:"Proximidade temporal entre registros distintos",limitation:"Não estabelece vínculo clínico entre entidades, causalidade ou alteração de dose.",refs:pairs.flatMap(pair=>[...(pair.symptom.id?[{kind:"registro" as const,id:pair.symptom.id}]:[]),...(pair.dose.id?[{kind:"dose_log" as const,id:pair.dose.id}]:[])])}],
    coberturaDias: { observados: coveredDays, total: 30 },
    acaoSegura: "Observe a linha do tempo e compartilhe o contexto com o profissional responsável, sem alterar a medicação por conta própria.",
  }];
}

/** V223: compare explicit scheduled dose decisions, not presumed missed doses.
 * A missing log is unknown, and cannot become a missed dose or stock movement.
 */
function buildRecordedDoseTrendInsight(context: HealthInsightContext, today: Date): HealthInsight[] {
  // Require one unambiguous owner for this person, rather than merging accounts.
  const owners = [...new Set(context.medicamentos
    .filter(med => med.person_id === context.personId)
    .map(med => med.user_id).filter(Boolean))];
  if (owners.length !== 1) return [];
  const reference = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,"0")}-${String(today.getDate()).padStart(2,"0")}`;
  const trend = compareRecordedDoseWindows(context.doseLogs, owners[0], context.personId, reference);
  if (!trend) return [];
  const rising=trend.direction === "increase";
  return [{
    id:"longitudinal-doses-confirmadas-14",
    kind:"pattern",categoria:"rotina",
    titulo:rising?"Tomadas registradas mais frequentes no histórico":"Registros de doses ignoradas aumentaram",
    mensagem:`Entre os horários com decisão registrada (tomada ou ignorada), ${trend.current.takenPercent}% foram tomados nos últimos 14 dias e ${trend.previous.takenPercent}% nos 14 dias anteriores. Ausência de registro não comprova uma dose esquecida. Esta comparação não mede adesão total nem recomenda alterar o tratamento.`,
    urgencia:rising?"baixa":"media",
    confianca:trend.confidence,amostra:trend.sample,periodoDias:28,
    entidadeTipo:"linha_cuidado",link:"/hoje",
    evidencias:[
      `Últimos 14 dias: ${trend.current.taken} tomadas e ${trend.current.skipped} ignoradas registradas`,
      `14 dias anteriores: ${trend.previous.taken} tomadas e ${trend.previous.skipped} ignoradas registradas`,
      `Diferença: ${trend.deltaPoints} pontos percentuais entre decisões registradas`,
      "Doses SOS, extras, planejadas, sem confirmação e eventos ambíguos foram excluídos",
    ],
    proveniencia:[{version:1,producer:"longitudinal-insights",kind:"observacao_calculada",label:"Decisões explícitas de horários programados",limitation:"Não mede adesão total nem infere doses ausentes.",refs:trend.evidenceIds.map(id=>({kind:"dose_log",id}))}],
    fontesInternas:["Histórico de doses programadas", "Pessoa ativa"],
    comparacao:{
      janelaAtual:"Últimos 14 dias",janelaAnterior:"14 dias anteriores",
      valorAtual:trend.current.takenPercent,valorAnterior:trend.previous.takenPercent,
      variacaoPercentual:trend.previous.takenPercent===0?null:Math.round(trend.deltaPoints/trend.previous.takenPercent*100),
      tendencia:rising?"aumento":"queda",
    },
    coberturaDias:{observados:trend.current.observedDays+trend.previous.observedDays,total:28},
    acaoSegura:"Revise apenas os registros conhecidos e converse com o profissional responsável se tiver dúvidas; não mude doses por esta comparação.",
    limitacaoSeguranca:"Comparação descritiva de registros explícitos, sem confirmação das doses não registradas e sem inferência causal.",
  }];
}

export function buildLongitudinalHealthInsights(context: HealthInsightContext): HealthInsight[] {
  const today = context.hoje ? localDate(context.hoje) : new Date();
  if (!today) return [];
  const owned = (item:{person_id?:string;user_id?:string}) => item.person_id===context.personId && (!context.userId || item.user_id===context.userId);
  const scoped: HealthInsightContext = {
    ...context,
    medicamentos: context.medicamentos.filter(owned),
    doseLogs: context.doseLogs.filter(owned),
    renovacoes: context.renovacoes.filter(owned),
    tratamentos: context.tratamentos.filter(owned),
    retiradas: context.retiradas.filter((item) => item.person_id === context.personId).filter(owned),
    registrosSaude: context.registrosSaude.filter(owned),
    consultas: context.consultas.filter(owned),
    exames: context.exames.filter(owned),
    cirurgias: context.cirurgias.filter(owned),
    cids: context.cids.filter(owned),
    documentos: context.documentos.filter(owned),
  };

  const candidates = [
    ...buildWindowPatterns(scoped, today, 7),
    ...buildWindowPatterns(scoped, today, 30),
    ...buildTemporalAssociations(scoped, today),
    ...buildRecordedDoseTrendInsight(scoped, today),
    // V225 R2: observed habits never override scheduled-dose evidence.
    ...buildCareRhythmInsights(scoped),
  ];

  const bySubject = new Map<string, HealthInsight>();
  for (const insight of candidates) {
    const subject = insight.id.replace(/longitudinal-(7|30)-/, "longitudinal-");
    const existing = bySubject.get(subject);
    if (!existing || (insight.periodoDias === 7 && insight.confianca !== "baixa")) bySubject.set(subject, insight);
  }
  return Array.from(bySubject.values());
}
