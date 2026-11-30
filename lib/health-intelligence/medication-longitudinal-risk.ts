import {summarizeHistoricalQuantities} from "../dose-premium/historical-unit";
import type {ProducerEvidence} from "./brain-provenance";
import {classifyDoseRealization} from '../dose-slot-authority';
import type { HealthInsight, HealthInsightContext } from "@/lib/health-insights";
type Medication=HealthInsightContext["medicamentos"][number];
type Dose=HealthInsightContext["doseLogs"][number];
type Profile={substance:string;aliases:string[];minObservedDays:number;interruptionHours:number;source:NonNullable<HealthInsight["fontesExternas"]>[number];withdrawalLabel:string;escalationReview:boolean};

const FDA_BENZO={titulo:"Boxed Warning — benzodiazepínicos: dependência física e reações de retirada",autoridade:"U.S. Food and Drug Administration",url:"https://www.fda.gov/drugs/drug-safety-and-availability/fda-requiring-boxed-warning-updated-improve-safe-use-benzodiazepine-drug-class",revisadoEm:"2026-10-06"};
const DAILYMED_ZOLPIDEM={titulo:"Zolpidem — Dependence and withdrawal",autoridade:"FDA / National Library of Medicine — DailyMed",url:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=41124767-8ff7-da5d-e063-6394a90a5203",revisadoEm:"2026-10-12"};
const FDA_DESVENLAFAXINE={titulo:"Desvenlafaxina — Discontinuation Syndrome",autoridade:"U.S. Food and Drug Administration",url:"https://www.accessdata.fda.gov/drugsatfda_docs/label/2023/204150s020lbl.pdf",revisadoEm:"2026-10-06"};

const DAILYMED_METHADONE={titulo:"Metadona — retirada após interrupção",autoridade:"FDA / National Library of Medicine — DailyMed",url:"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=8f4cf84e-165c-489d-a668-0f715053f196",revisadoEm:"2026-10-12"};
const DAILYMED_LISDEXAMFETAMINE={titulo:"Lisdexanfetamina — dependência física e retirada",autoridade:"FDA / National Library of Medicine — DailyMed",url:"https://dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=704e4378-ca83-445c-8b45-3cfa51c1ecad",revisadoEm:"2026-10-12"};
const PROFILES:Profile[]=[
 {substance:"metadona",aliases:["metadona","metadon"],minObservedDays:7,interruptionHours:48,source:DAILYMED_METHADONE,withdrawalLabel:"opioide em pessoa fisicamente dependente",escalationReview:false},
 {substance:"lisdexanfetamina",aliases:["lisdexanfetamina","venvanse"],minObservedDays:7,interruptionHours:48,source:DAILYMED_LISDEXAMFETAMINE,withdrawalLabel:"estimulante após uso prolongado",escalationReview:false},
 {substance:"clonazepam",aliases:["clonazepam","rivotril"],minObservedDays:7,interruptionHours:48,source:FDA_BENZO,withdrawalLabel:"benzodiazepínico",escalationReview:true},
 {substance:"zolpidem",aliases:["zolpidem"],minObservedDays:7,interruptionHours:48,source:DAILYMED_ZOLPIDEM,withdrawalLabel:"sedativo/hipnótico",escalationReview:true},
 {substance:"desvenlafaxina",aliases:["desvenlafaxina","pristiq"],minObservedDays:10,interruptionHours:48,source:FDA_DESVENLAFAXINE,withdrawalLabel:"SNRI",escalationReview:false},
];
const norm=(v?:string|null)=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const at=(d:Dose)=>{const evidence=classifyDoseRealization(d);return evidence.state==='taken'&&evidence.confirmedAt?new Date(evidence.confirmedAt):null};
const taken=(d:Dose)=>classifyDoseRealization(d).state==='taken';
const owned=(c:HealthInsightContext,d:{person_id:string;user_id?:string})=>d.person_id===c.personId&&(!c.userId||d.user_id===c.userId);
const evidence=(m:Medication,logs:Dose[],label:string,limitation:string):ProducerEvidence=>({version:1,producer:"medication-longitudinal-risk",kind:"observacao_calculada",label,limitation,refs:[...(m.id?[{kind:"medicamento" as const,id:m.id}]:[]),...logs.flatMap(d=>d.id?[{kind:"dose_log" as const,id:d.id}]:[])]});
const hours=(a:Date,b:Date)=>Math.abs(a.getTime()-b.getTime())/3_600_000;
const profileFor=(m:Medication)=>{const n=norm(m.nome);return PROFILES.find(p=>p.aliases.some(a=>n===a||n.startsWith(`${a} `)))||null};
const logsFor=(c:HealthInsightContext,id:string)=>c.doseLogs.filter(d=>owned(c,d)&&d.medicamento_id===id&&taken(d)&&at(d)).sort((a,b)=>at(a)!.getTime()-at(b)!.getTime());
const observedDays=(logs:Dose[],from:Date,to:Date)=>new Set(logs.filter(d=>{const t=at(d)!;return t>=from&&t<=to}).map(d=>d.data||at(d)!.toISOString().slice(0,10))).size;
const windowLogs=(logs:Dose[],now:Date,fromDays:number,toDays=0)=>{const from=new Date(now.getTime()-fromDays*86400000),to=new Date(now.getTime()-toDays*86400000);return logs.filter(d=>{const t=at(d)!;return t>=from&&t<to})};

function confirmedSuspension(c:HealthInsightContext,m:Medication,p:Profile,now:Date):HealthInsight|null{
 if(!m.id||m.status!=="descontinuado"||m.tipo_uso==="sos"||m.tipo_uso==="esporadico"||!m.data_descontinuacao||!m.motivo_descontinuacao?.trim())return null;
 const stoppedAt=new Date(`${m.data_descontinuacao.slice(0,10)}T12:00:00`);if(!Number.isFinite(stoppedAt.getTime())||stoppedAt>now)return null;
 const logs=logsFor(c,m.id).filter(d=>at(d)!<=stoppedAt),last=logs.at(-1);if(!last)return null;
 const lastAt=at(last)!;const days=observedDays(logs.filter(d=>d.dose_kind!=="sos"&&d.dose_kind!=="extra"),new Date(stoppedAt.getTime()-21*86400000),stoppedAt);if(days<p.minObservedDays)return null;
 const elapsed=Math.max(0,Math.floor((now.getTime()-stoppedAt.getTime())/86400000));
 const important=p.substance==="metadona"||p.substance==="clonazepam";
 const reason=m.motivo_descontinuacao.trim();
 return {id:`longitudinal-confirmed-suspension-${p.substance}-${m.id}`,kind:"alert",categoria:"tratamento",titulo:`${m.nome}: interrupção registrada merece acompanhamento`,
 mensagem:`A suspensão foi registrada há ${elapsed} dia(s), após uso recorrente documentado. Motivo informado: ${reason}. Para ${p.withdrawalLabel}, a fonte regulatória orienta evitar interrupção abrupta ou redução rápida sem acompanhamento. O Vault não conclui que sintomas atuais sejam causados pela suspensão.`,
 urgencia:important?"alta":"media",gravidadeSeguranca:important?"importante":"atencao",confianca:"alta",amostra:logs.length,periodoDias:21,entidadeTipo:"medicamento",entidadeId:m.id,link:`/saude/medicamentos/detalhes?id=${m.id}`,
 evidencias:[`Suspensão registrada em ${m.data_descontinuacao.slice(0,10).split("-").reverse().join("/")}`,`Motivo declarado: ${reason}`,`${days} dia(s) com tomada registrada nos 21 dias anteriores`],
 proveniencia:[evidence(m,logs,"Suspensão declarada e tomadas registradas","Não comprova abstinência nem causa de sintomas.")],
 fontesInternas:["Cadastro do medicamento","Motivo e data informados pela pessoa","Histórico de doses"],fontesExternas:[p.source],
 acaoSegura:"Se a interrupção foi real, informe ao prescritor ou ao serviço responsável quanto tempo está sem usar e o motivo registrado. Não retome, compense ou ajuste a dose por conta própria; após uma pausa, a orientação para reinício pode ser diferente da rotina anterior.",
 limitacaoSeguranca:"O motivo e a data são declarações da pessoa. O Vault não diagnostica abstinência, não atribui sintomas à interrupção e não define reinício ou desmame."};
}

function interruption(c:HealthInsightContext,m:Medication,p:Profile,now:Date):HealthInsight|null{
 if(!m.id||m.status==="descontinuado"||m.tipo_uso==="sos"||m.tipo_uso==="esporadico")return null;
 const logs=logsFor(c,m.id).filter(d=>at(d)!<=now);if(!logs.length)return null;const last=at(logs.at(-1)!)!,gap=hours(last,now);if(gap<p.interruptionHours)return null;
 const days=observedDays(logs.filter(d=>d.dose_kind!=="sos"&&d.dose_kind!=="extra"),new Date(last.getTime()-21*86400000),last);if(days<p.minObservedDays)return null;
 // V120: missing logs and zero stock do not prove interrupted use.
 const planned=Array.from(new Set((m.estoque_horarios||[]).filter(Boolean)));
 if(!planned.length)return null;
 const skipped=c.doseLogs.filter(d=>owned(c,d)&&d.medicamento_id===m.id&&classifyDoseRealization(d).state==='ignored'&&d.ignorado_em&&new Date(d.ignorado_em)<=now&&d.dose_kind!=="sos"&&d.dose_kind!=="extra");
 const dayKey=(date:Date)=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
 let confirmedDays=0; const confirmedDates:string[]=[];
 for(let offset=1;offset<=21;offset++){
  const date=new Date(now);date.setDate(date.getDate()-offset);const day=dayKey(date);
  if(logs.some(d=>d.data===day))break;
  if(!planned.every(time=>skipped.some(d=>d.data===day&&d.horario===time)))break;
  confirmedDays++;confirmedDates.push(day);
 }
 if(confirmedDays<2){
  const otherAfter=c.doseLogs.filter(d=>owned(c,d)&&d.medicamento_id!==m.id&&taken(d)&&at(d)&&at(d)!>last&&at(d)!<=now);
  if(otherAfter.length<2)return null;
  return {id:`longitudinal-gap-${p.substance}-${m.id}`,kind:"pattern",categoria:"rotina",titulo:`${m.nome}: confira a lacuna no histórico`,
   mensagem:`Há cerca de ${Math.floor(gap/24)} dia(s) sem tomada registrada, após uso recorrente documentado. Isso pode ser falta de registro ou uma mudança de rotina; o Vault não sabe se você deixou de tomar.`,
   urgencia:"baixa",confianca:"baixa",amostra:logs.length,periodoDias:21,entidadeTipo:"medicamento",entidadeId:m.id,link:`/saude/medicamentos/historico?id=${m.id}`,
   evidencias:[`${days} dia(s) com tomada registrada anteriormente`,`${otherAfter.length} registros de outros medicamentos depois da última tomada`,"Sem confirmação de interrupção completa"],
   proveniencia:[evidence(m,[...logs,...otherAfter],"Lacuna no histórico e outros registros posteriores","Ausência de registro não comprova interrupção.")],
   fontesInternas:["Histórico de doses","Horários cadastrados"],fontesExternas:[p.source],
   acaoSegura:"Confira as tomadas e registre o que aconteceu. Se houve interrupção real, converse com o prescritor ou farmacêutico; não reinicie, compense ou ajuste doses por conta própria.",
   limitacaoSeguranca:"Ausência de registro e estoque zerado não comprovam interrupção ou abstinência. A fonte regulatória é contexto educativo, não diagnóstico pessoal."};
 }

 const gapDays=Math.max(2,Math.floor(gap/24));
 return {id:`longitudinal-interruption-${p.substance}-${m.id}`,kind:"alert",categoria:"rotina",titulo:`${m.nome}: interrupção do padrão merece revisão`,
 mensagem:`O Vault encontrou ${confirmedDays} dia(s) completos consecutivos com todas as doses programadas marcadas como ignoradas, após uso recorrente registrado. A última tomada registrada foi há cerca de ${gapDays} dia(s). Para ${p.withdrawalLabel}, a fonte regulatória descreve risco após interrupção abrupta ou redução rápida. Isto não confirma abstinência nem prova que o medicamento foi interrompido.`,
 urgencia:p.substance==="clonazepam"?"alta":"media",gravidadeSeguranca:p.substance==="clonazepam"?"importante":"atencao",confianca:"media",amostra:logs.length,periodoDias:21,entidadeTipo:"medicamento",entidadeId:m.id,link:`/saude/medicamentos/historico?id=${m.id}`,
 evidencias:[`${days} dia(s) com tomada registrada antes da lacuna`,`Última tomada registrada há aproximadamente ${gapDays} dia(s)`,`${confirmedDays} dia(s) completos com todas as doses programadas marcadas como ignoradas`],
 proveniencia:[evidence(m,[...logs,...skipped.filter(d=>confirmedDates.includes(d.data)&&planned.includes(d.horario))],"Tomadas anteriores e horários explicitamente ignorados","Não comprova ingestão externa ou abstinência.")],
 fontesInternas:["Histórico de doses","Rotina do medicamento","Doses explicitamente ignoradas"],fontesExternas:[p.source],
 acaoSegura:"Não reinicie, interrompa, compense ou altere a dose por conta própria. Confira se faltou registrar alguma tomada e, se a interrupção foi real, procure orientação do prescritor ou farmacêutico. Sintomas graves, convulsão, confusão intensa ou piora rápida exigem avaliação urgente.",
 limitacaoSeguranca:"O Vault observa registros, não ingestão fora do aplicativo. Este sinal não diagnostica abstinência, dependência física, vício ou recaída e não define esquema de desmame."};
}
function escalation(c:HealthInsightContext,m:Medication,p:Profile,now:Date):HealthInsight|null{
 if(!p.escalationReview||!m.id||m.status==="descontinuado")return null;
 const logs=logsFor(c,m.id),recent=windowLogs(logs,now,7),baseline=windowLogs(logs,now,28,7);if(recent.length<4||baseline.length<6)return null;
 const recentPerDay=recent.length/7,basePerDay=baseline.length/21;
 const rq=summarizeHistoricalQuantities(recent),bq=summarizeHistoricalQuantities(baseline);
 const comparable=rq.complete&&bq.complete&&rq.comparable?.key===bq.comparable?.key;
 const frequencyRatio=recentPerDay/basePerDay,quantityRatio=comparable?(rq.comparable!.quantity/7)/(bq.comparable!.quantity/21):null;
 const unplanned=recent.filter(d=>d.dose_kind==="sos"||d.dose_kind==="extra").length;
 const ratio=Math.max(frequencyRatio,quantityRatio??0);const dimension=quantityRatio!==null&&quantityRatio>frequencyRatio?"quantidade registrada em unidade comparável":"frequência de tomadas registradas";if(!(ratio>=1.5&&(unplanned>0||recent.length>=7)))return null;
 return {id:`longitudinal-escalation-${p.substance}-${m.id}`,kind:"pattern",categoria:"rotina",titulo:`${m.nome}: padrão recente aumentou em relação ao próprio histórico`,
 mensagem:`Nos últimos 7 dias, ${dimension} ficou cerca de ${ratio.toFixed(1)}× o ritmo das 3 semanas anteriores. Para este medicamento, aumento sustentado merece revisão clínica. O padrão isolado não demonstra tolerância, dependência ou uso inadequado.`,
 urgencia:ratio>=2?"alta":"media",gravidadeSeguranca:ratio>=2?"importante":"atencao",confianca:baseline.length>=10?"alta":"media",amostra:recent.length+baseline.length,periodoDias:28,entidadeTipo:"medicamento",entidadeId:m.id,link:`/saude/medicamentos/historico?id=${m.id}&review=28`,
 evidencias:[`${recent.length} tomada(s) nos últimos 7 dias`,`${baseline.length} tomada(s) na janela anterior de 21 dias`,`${unplanned} dose(s) SOS/extra na janela recente`,`Mudança relativa (${dimension}): ${ratio.toFixed(1)}×`,...(comparable?[]:["Quantidades não comparáveis; somente frequência avaliada"])],
 proveniencia:[evidence(m,[...recent,...baseline],"Comparação das janelas de tomadas registradas","Quantidade só comparada quando integralmente documentada em unidade equivalente.")],
 fontesInternas:["Histórico de doses","Doses SOS/extra","Baseline longitudinal da própria pessoa"],fontesExternas:[p.source],
 acaoSegura:"Revise os registros e converse com o prescritor antes de aumentar, reduzir ou interromper a medicação. O Vault não recomenda ajuste de dose.",
 limitacaoSeguranca:"Mudança de frequência ou quantidade pode ter várias explicações. Este padrão é sinal para revisão, não diagnóstico de tolerância, dependência física ou transtorno por uso de substância."};
}
export function buildMedicationLongitudinalRiskInsights(c:HealthInsightContext,now:Date):HealthInsight[]{
 const out:HealthInsight[]=[];for(const m of c.medicamentos.filter(x=>owned(c,x))){const p=profileFor(m);if(!p)continue;const confirmed=confirmedSuspension(c,m,p,now);if(confirmed){out.push(confirmed);continue}const a=interruption(c,m,p,now),b=escalation(c,m,p,now);if(a)out.push(a);if(b)out.push(b)}return out;
}
