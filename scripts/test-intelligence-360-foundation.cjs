const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const Module = require("node:module");
const resolve = Module._resolveFilename;
const oldTs = Module._extensions[".ts"];
const oldTsx = Module._extensions[".tsx"];
const path = require("node:path");
const root = path.resolve(__dirname, "..");
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith("@/") ? path.join(root, request.slice(2)) : request, ...args);
};
const compile = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  fileName: filename,
  compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022},
}).outputText, filename);
Module._extensions[".ts"] = compile;
Module._extensions[".tsx"] = compile;

try {
  const { brainAnalysisAgeDays, projectBrainEvidenceContext, brainContextDestination } = require("../lib/health-intelligence/brain-evidence-context");
  const { brainV5JourneyKey } = require("../lib/health-intelligence/brain-v5");
  const { BrainV5DetailSheet } = require("../components/vault-intelligence/BrainV5DetailSheet");
  const asOf = "2026-11-30T14:00:00Z";
  assert.equal(brainAnalysisAgeDays("2026-11-29T11:00:00-03:00", asOf), 1);
  for (const invalid of ["2026-11-30", "2026-02-30T12:00:00Z", "2026-11-30T15:00:00Z", "2026-11-28T24:00:00Z", "2026-11-28T12:60:00Z", "bad"]) {
    assert.equal(brainAnalysisAgeDays(invalid, asOf), null);
  }

  const local = {user_id:"qa-owner", person_id:"qa-person"};
  const scope = {userId:local.user_id, personId:local.person_id};
  const context = {
    ...scope,
    medicamentos:[{...local,id:"m-1",nome:"QA Identidade"},
      {...local,id:"m-2",nome:"QA Identidade"}, {...local,id:"dupe",nome:"Ambígua"},
      {...local,id:"dupe",nome:"Também ambígua"}, {...local,id:"foreign",user_id:"other",nome:"Conta alheia"},
      {...local,id:"foreign-person",person_id:"other",nome:"Pessoa alheia"}],
    tratamentos:[{...local,id:"m-1",nome:"QA Tratamento"}], consultas:[], exames:[], cirurgias:[],
    registrosSaude:[], cids:[], retiradas:[], renovacoes:[{...local,id:"r-1",medicamento_nome:"QA Renovação"}], documentos:[{...local,id:"d-1",title:"QA Documento"},{...local,id:"d-2",person_id:"other",title:"QA Documento alheio"}],
  };
  const snapshot = {
    kind:"alert", categoria:"estoque", titulo:"QA observação", mensagem:"Exemplo sintético",
    amostra:1, confianca:"media", urgencia:"media", evidencias:["QA fonte"], fontes_internas:[], fontes_externas:[],
    periodo_dias:7, entidade_tipo:"medicamento", entidade_id:"m-1",
    entidade_ids:["foreign","foreign-person","dupe"],
    relacoes_contextuais:[{tipo:"medicamento",id:"m-1"},{tipo:"tratamento",id:"m-1"},{tipo:"__proto__",id:"m-2"}],
  };
  const alert = {key:"qa-alert", person_id:local.person_id, state:"active", lane:"now", occurrences:1,
    first_detected_at:"2026-10-18T00:00:00Z", last_detected_at:"2026-10-20T00:00:00Z", snapshot};
  const original = JSON.stringify(alert);
  const evidenceContext = projectBrainEvidenceContext(alert, scope, context, asOf);
  assert.deepEqual(evidenceContext.relations.map(r=>[r.kind,r.id,r.label]),[
    ["medicamento","m-1","QA Identidade"],["tratamento","m-1","QA Tratamento"],
  ]);
  const occurrenceFixture = [
    {...local,id:"dose-verified",medicamento_id:"m-1",data:"2026-11-30",tomado_em:"2026-11-30T08:00:00-03:00",quantidade:1},
    {...local,id:"dose-unlinked",medicamento_id:"m-1",data:"2026-11-30",tomado_em:"2026-11-30T07:00:00-03:00",quantidade:1},
    {...local,id:"dose-foreign",user_id:"other",medicamento_id:"m-1",data:"2026-11-30",tomado_em:"2026-11-30T07:00:00-03:00"},
    {...local,id:"dose-conflict",medicamento_id:"m-1",data:"2026-11-30",tomado_em:"2026-11-30T07:00:00-03:00",ignorado_em:"2026-11-30T07:01:00-03:00"},
    {...local,id:"dose-ambiguous",medicamento_id:"dupe",data:"2026-11-30",tomado_em:"2026-11-30T07:00:00-03:00"},
  ];
  // CE13 relational navigation must come from exact owned identities, not names.
  const linkedScope={user_id:scope.userId,person_id:scope.personId};
  const linkContext={...context,
    medicamentos:[{...linkedScope,id:"m-1",nome:"QA Identidade",formato:"capsula",cores:["#30c8c5"],medico_id:"dr-1",farmacia_id:"ph-1",tratamento_ids:["tx-1"],document_id:"doc-linked"}],
    tratamentos:[{...linkedScope,id:"tx-1",nome:"QA Tratamento ligado",medico_ids:["dr-2"],medicamento_ids:["m-1"]}],
    consultas:[{...linkedScope,id:"appt-1",especialidade:"QA Consulta ligada",tratamento_ids:["tx-1"],medico_id:"dr-2"},{...linkedScope,id:"appt-other",especialidade:"QA mesmo nome",medico_id:"dr-other"},{...linkedScope,person_id:"foreign",id:"appt-foreign",tratamento_ids:["tx-1"],medico_id:"dr-foreign"}],
    exames:[],cirurgias:[],renovacoes:[],retiradas:[],
    documentos:[{...linkedScope,id:"doc-linked",title:"QA Documento ligado"}],
    medicos:[{id:"dr-1",user_id:scope.userId,nome:"QA Profissional 1"},{id:"dr-2",user_id:scope.userId,nome:"QA Profissional 2"},{id:"dr-foreign",user_id:scope.userId,nome:"QA profissional alheio"},{id:"dr-other",user_id:scope.userId,nome:"QA profissional sem vínculo"}],
    farmacias:[{id:"ph-1",user_id:scope.userId,nome:"QA Farmácia"},{id:"ph-1",user_id:"foreign",nome:"QA Farmácia alheia"}]};
  const linked=projectBrainEvidenceContext({...alert,snapshot:{...snapshot,entidade_tipo:"medicamento",entidade_id:"m-1",entidade_ids:[],relacoes_contextuais:[],proveniencia:[]}},scope,linkContext,asOf);
  assert.deepEqual(new Set(linked.relations.filter(row=>row.contextual).map(row=>row.kind+":"+row.id)),new Set(["medico:dr-1","medico:dr-2","consulta:appt-1","tratamento:tx-1","farmacia:ph-1","documento:doc-linked"]));
  assert.equal(linked.relations.find(row=>row.kind==="medicamento").format,"capsula");
  assert(!linked.provenance.some(row=>row.reference?.kind==="medico"||row.reference?.id==="doc-linked"),"navigation context does not become evidence");
  assert(!JSON.stringify(linked).includes("alheia")&&!JSON.stringify(linked).includes("alheio"));
  const ambiguous=projectBrainEvidenceContext({...alert,snapshot:{...snapshot,entidade_tipo:"medicamento",entidade_id:"m-1",entidade_ids:[],relacoes_contextuais:[],proveniencia:[]}},scope,{...linkContext,medicos:[...linkContext.medicos,{...linkContext.medicos[0]}]},asOf);
  assert(!ambiguous.relations.some(row=>row.kind==="medico"&&row.id==="dr-1"));
  const occurrenceRefs = occurrenceFixture.filter(row=>row.id!=="dose-unlinked").map(row=>({tipo:"dose_log",id:row.id}));
  const projectedOccurrences = projectBrainEvidenceContext({...alert,snapshot:{...snapshot,relacoes_contextuais:occurrenceRefs}},scope,{...context,doseLogs:occurrenceFixture},asOf);
  assert.deepEqual(projectedOccurrences.occurrences.map(row=>[row.id,row.medicationId,row.state]),[["dose-verified","m-1","taken"]]);
  assert(evidenceContext.analysisAgeDays>30);
  assert.equal(evidenceContext.windowDays,7);
  assert.equal(projectBrainEvidenceContext(alert, {...scope,userId:"another"},context,asOf),null);
  assert.equal(projectBrainEvidenceContext({...alert,person_id:"another"},scope,context,asOf),null);
  assert.equal(projectBrainEvidenceContext({...alert,snapshot:{...snapshot,kind:"data_quality",periodo_dias:-1}},scope,context,asOf).limitations,"insufficient");
  assert.equal(JSON.stringify(alert),original);
  assert.notEqual(brainV5JourneyKey(alert),brainV5JourneyKey({...alert,snapshot:{...snapshot,entidade_ids:[]}}));
  assert.equal(brainV5JourneyKey(alert),brainV5JourneyKey({...alert,snapshot:{...snapshot,entidade_ids:[...snapshot.entidade_ids].reverse()}}));
  const relatedOnly = tipo => ({...alert,snapshot:{relacoes_contextuais:[{tipo,id:"m-1"}]}});
  assert.notEqual(brainV5JourneyKey(relatedOnly("tratamento")),brainV5JourneyKey(relatedOnly("medicamento")));

  const expanded = projectBrainEvidenceContext({...alert,episode:2,state:"resolved",snapshot:{...snapshot,link:"/saude/medicamentos/detalhes?id=m-1",relacoes_contextuais:[{tipo:"documento",id:"d-1"},{tipo:"documento",id:"d-2"},{tipo:"renovacao",id:"r-1"}],fontes_externas:[{titulo:"QA Referência",autoridade:"QA Fonte",url:"https://example.invalid",revisadoEm:"2026-02-30"}],comparacao:{janelaAtual:"QA atual",janelaAnterior:"QA anterior",valorAtual:2,valorAnterior:1}}},scope,context,asOf);
  assert.equal(expanded.temporal.lastEvaluationAt,null);
  assert.equal(projectBrainEvidenceContext(alert,scope,context,asOf,'2026-11-30T13:59:00Z').temporal.lastEvaluationAt,'2026-11-30T13:59:00Z');
  assert.equal(projectBrainEvidenceContext(alert,scope,context,asOf,'2026-11-30T15:00:00Z').temporal.lastEvaluationAt,null);
  assert.equal(expanded.temporal.eventAt,null);
  assert.equal(expanded.lifecycle.clinicalResolution,"not_established");
  assert.equal(expanded.lifecycle.recurringEpisode,true);
  assert(expanded.provenance.some(x=>x.kind==="evidencia_documental"&&x.reference.id==="d-1"));
  assert(expanded.provenance.some(x=>x.kind==="observacao_calculada"));
  assert(expanded.provenance.some(x=>x.kind==="conhecimento_externo"&&x.sourceReviewDate===null));
  assert(!JSON.stringify(expanded).includes("QA Documento alheio"));
  assert.equal(expanded.action.destination,"/saude/medicamentos/detalhes?id=m-1");
  for(const value of ["https://example.invalid","//example.invalid","/%2fexample.invalid","/x/../y","javascript:alert(1)"]) assert.equal(brainContextDestination(value),null,value);
  assert(!evidenceContext.provenance.some(x=>x.origin==="ledger"&&x.kind==="fato_registrado"));
  const { buildMedicationAvailabilityInsights } = require("../lib/health-intelligence/medication-availability-insights");
  const { reconcileBrainV5 } = require("../lib/health-intelligence/brain-v5");
  const med = {...local,id:"med-qa",nome:"QA",status:"ativo",tipo_uso:"continuo",estoque_quantidade:0,estoque_horarios:["08:00"]};
  const log = {...local,id:"dose-qa",medicamento_id:med.id,data:"2026-11-30",horario:"08:00",ignorado_em:"2026-11-30T11:00:00Z",dose_kind:"scheduled"};
  const producerContext={...context,hoje:"2026-11-30",medicamentos:[med],doseLogs:[log]};
  const generated=buildMedicationAvailabilityInsights(producerContext);
  assert.equal(generated.length,1);
  const persisted=reconcileBrainV5(scope.personId,generated,[],asOf)[0];
  const projected=projectBrainEvidenceContext(persisted,scope,producerContext,asOf);
  assert(projected.provenance.some(x=>x.origin==="producer_declared"&&x.authority==="medication-availability"));
  assert(projected.relations.some(x=>x.kind==="dose_log"&&x.id==="dose-qa"));
  assert(!projectBrainEvidenceContext(persisted,scope,{...producerContext,doseLogs:[{...log,user_id:"foreign"}]},asOf).relations.some(x=>x.kind==="dose_log"));
  assert.equal(buildMedicationAvailabilityInsights({...producerContext,medicamentos:[{...med,user_id:"foreign"}]}).length,0);
  const {readProducerEvidence,producerEvidenceIdentity}=require("../lib/health-intelligence/brain-provenance");
  const declared=generated[0].proveniencia[0];
  assert.equal(readProducerEvidence([{...declared,refs:[null]}]).length,0);
  assert.equal(readProducerEvidence([{...declared,kind:"fato_registrado"}]).length,0);
  assert.equal(readProducerEvidence([{...declared,producer:"unknown"}]).length,0);
  for(const window of [{from:"2026-02-30",to:"2026-03-01"},{from:"2026-11-30",to:"2026-11-01"}])assert.equal(readProducerEvidence([{...declared,window}])[0].window,undefined);
  assert.equal(producerEvidenceIdentity([declared]),producerEvidenceIdentity([{...declared,refs:[...declared.refs].reverse().concat(declared.refs)}]));
  const closed=reconcileBrainV5(scope.personId,[],[persisted],"2026-11-30T15:00:00Z")[0];
  assert.equal(closed.closure_reason,"not_reported");
  assert.equal(projectBrainEvidenceContext(closed,scope,producerContext,"2026-11-30T15:00:00Z").lifecycle.clinicalResolution,"not_established");
  const partial=reconcileBrainV5(scope.personId,[],[persisted],asOf,{complete:false})[0];
  assert.equal(partial.state,"active");
  const next=reconcileBrainV5(scope.personId,generated,[closed],"2026-11-30T16:00:00Z")[0];
  assert.equal(next.state,"active");assert.equal(next.closure_reason,undefined);
  const same=reconcileBrainV5(scope.personId,generated,[persisted],"2026-11-30T15:00:00Z")[0];
  assert.equal(same.last_detected_at,persisted.last_detected_at);
  const changed=reconcileBrainV5(scope.personId,[{...generated[0],proveniencia:[{...declared,refs:[{kind:"dose_log",id:"another"}]}]}],[persisted],"2026-11-30T15:00:00Z")[0];
  assert.equal(changed.last_detected_at,"2026-11-30T15:00:00Z");
  assert.equal(brainContextDestination("/api/private"),null);
  const {selectContextualHealthInsights}=require("../lib/health-intelligence/contextual");
  const docEvidence={...generated[0],proveniencia:[{...declared,refs:[...declared.refs,{kind:"documento",id:"d-1"}]}]};
  const otherDoc={...docEvidence,proveniencia:[{...declared,refs:[{kind:"documento",id:"d-2"}]}]};
  assert.deepEqual(selectContextualHealthInsights([docEvidence,generated[0]],"documento","d-1",3,producerContext),[docEvidence]);
  assert.equal(selectContextualHealthInsights([otherDoc],"documento","d-2",3,producerContext).length,0);
  assert.equal(selectContextualHealthInsights([docEvidence],"documento","d-1",3).length,0);
  assert.equal(selectContextualHealthInsights([docEvidence],"documento","d-1",3,{...producerContext,documentos:[context.documentos[0],context.documentos[0]]}).length,0);
  assert.equal(selectContextualHealthInsights([docEvidence],"documento","d-1",3,{...producerContext,documentos:[{...context.documentos[0],user_id:"foreign"}]}).length,0);
  const {contextualFingerprint}=require("../lib/health-intelligence/contextual-presentation");
  assert.notEqual(contextualFingerprint(docEvidence),contextualFingerprint(generated[0]));
  const c={...local,id:"c-qa",status:"agendada",data:"2026-12-01",medicamento_ids:[med.id]};
  const consultContext={...producerContext,consultas:[c]};
  assert.equal(selectContextualHealthInsights(generated,"consulta","c-qa",3,consultContext).length,1);
  assert.equal(selectContextualHealthInsights(generated,"consulta","c-qa",3,{...consultContext,consultas:[{...c,user_id:"foreign"}]}).length,0);
  assert.equal(selectContextualHealthInsights(generated,"consulta","c-qa",3,{...consultContext,consultas:[{...c,medicamento_ids:[]}]}).length,0);
  assert.equal(selectContextualHealthInsights(generated,"consulta","c-qa",3,{...consultContext,medicamentos:[med,{...med}]}).length,0);
  assert.equal(selectContextualHealthInsights([...generated,...generated],"medicamento",med.id,3,producerContext).length,1);
  assert.equal(selectContextualHealthInsights(generated,"consulta","c-qa",3,{...consultContext,consultas:[{...c,data:"2026-11-29"}]}).length,0);
  assert.equal(selectContextualHealthInsights([generated[0],{...generated[0],mensagem:"Outro evento"}],"medicamento",med.id,3,producerContext).length,2);
  const {consultationMedicationEvidenceP6}=require("../lib/consultations/consultation-medication-evidence-p6");
  assert.equal(consultationMedicationEvidenceP6(c,[med,{...med,user_id:"foreign",nome:"Alheio"}])[0].nome,med.nome);
  assert.equal(consultationMedicationEvidenceP6(c,[med,{...med}]).length,0);
  const {symptomConceptCandidate}=require("../lib/health-intelligence/symptom-semantics");
  assert.equal(symptomConceptCandidate({categoria:"sintoma",nome:"Prisão de ventre"}).concept,"constipação intestinal");
  assert.equal(symptomConceptCandidate({categoria:"sintoma",nome:"Não tive náusea hoje"}).status,"ambiguous");
  assert.equal(symptomConceptCandidate({categoria:"sintoma",nome:"Enjoo",observacoes:"minha mãe sentiu"}).status,"ambiguous");
  assert.equal(symptomConceptCandidate({categoria:"sintoma",nome:"Coração acelerado"}).concept,"frequência percebida elevada");
  assert.equal(symptomConceptCandidate({categoria:"sintoma",nome:"Meu coração parecia acelerado"}).status,"unknown");
  const {eligibleSymptomOccurrence}=require("../lib/health-intelligence/symptom-semantics");
  const phrases=["Ontem tive dor de cabeça, mas hoje estou sem dor e sem enjoo.","Minha mãe teve náusea.","Não tive tremores.","Não sei se foi o medicamento."];
  for(const nome of phrases){const input={categoria:"sintoma",nome};const result=symptomConceptCandidate(input);assert.equal(result.original,nome);assert(!eligibleSymptomOccurrence(input));}
  const mixed=symptomConceptCandidate({categoria:"sintoma",nome:phrases[0]});
  assert(mixed.mentions.some(m=>m.concept==="cefaleia"&&m.when==="yesterday"&&m.polarity==="reported_candidate"));
  assert(mixed.mentions.some(m=>m.concept==="náusea"&&m.when==="today"&&m.polarity==="negated"));
  assert(symptomConceptCandidate({categoria:"sintoma",nome:phrases[1]}).mentions.every(m=>m.subject==="third_party"));
  assert(eligibleSymptomOccurrence({categoria:"sintoma",nome:"Prisão de ventre"}));
  const {compareMedicationUseWindows}=require("../lib/health-intelligence/dose-routine-insights");
  const unused=compareMedicationUseWindows(producerContext,asOf,7)[0];
  assert.equal(unused.registered.count,0);assert.equal(unused.habitSupported,false);assert.equal(unused.quantityComparable,false);
  const {capturePharmaceuticalSnapshot}=require("../lib/dose-premium/pharmaceutical-snapshot");
  const {assessDoseQuantitySafety}=require("../lib/health-intelligence/dose-quantity-safety");
  const baselineReview=assessDoseQuantitySafety({quantity:4,configuredQuantity:1,historicalQuantities:[4,4,4]});
  assert.equal(baselineReview.level,"review");
  assert.equal(baselineReview.configuredReference,1);
  assert.equal(baselineReview.historicalReference,4);
  const recorded=(id,slotDay,actual,code,dosagem,user_id=local.user_id)=>{
    const row={...local,user_id,id,medicamento_id:med.id,data:slotDay,horario:"08:00",tomado_em:actual,
      dose_kind:"extra",quantidade:2,unidade_dose:code,unidade_dose_rotulo:null,fonte_unidade:"declared"};
    return {...row,farmaco_snapshot:capturePharmaceuticalSnapshot({...med,user_id,dosagem,formato:"QA"},row,actual)};
  };
  const doses=[
    recorded("one","2026-11-21","2026-11-29T23:00:00Z","tablet","1 mg"),
    recorded("two","2026-11-30","2026-11-28T08:00:00Z","tablet","1 mg"),
    recorded("three","2026-11-30","2026-11-30T12:00:00Z","ml","2 mg/mL"),
    recorded("other","2026-11-30","2026-11-30T12:01:00Z","tablet","1 mg","foreign"),
  ];
  const use=compareMedicationUseWindows({...producerContext,doseLogs:doses},asOf,7)[0];
  assert.equal(use.registered.count,3);
  assert.equal(use.registered.observedDays,3);
  assert.equal(use.recent24h.count,2);
  assert.equal(use.recent24h.knownQuantity,null);
  assert.equal(use.recent24h.groups.length,2);
  assert.equal(use.recent24h.refs.includes("other"),false);
  const source={id:"qa-source",label:"QA referência sintética",authority:"anvisa",url:"https://www.gov.br/anvisa/pt-br",version:"qa",verifiedAt:"2026-11-29"};
  const reference={id:"qa-ref",canonicalName:med.nome,activeIngredients:["QA componente"],presentations:[{label:"99 mg",value:99,unit:"mg"}],sources:[source],regulatoryIdentity:{referenceType:"substance"}};
  const knowledgeMed={...med,dosagem:"1 mg",tipo_receita:"comum",document_id:"d-1",catalog_snapshot:{match_kind:"exact",reference}};
  const {resolveMedicationKnowledgeM153P4}=require("../lib/medication-intelligence/knowledge-resolver-m153p4");
  const knowledge=resolveMedicationKnowledgeM153P4(knowledgeMed,"2026-11-30");
  assert(knowledge.facts.some(x=>x.kind==="active_ingredient"&&x.value==="QA componente"));
  assert(knowledge.facts.some(x=>x.kind==="prescription_type"&&x.authority==="declared"));
  const {buildLongitudinalHealthInsights}=require("../lib/health-intelligence/longitudinal-insights");
  const records=[0,1,2,3].map(i=>({...local,id:"qa-sym-"+i,categoria:"sintoma",tipo:"constipacao",nome:"Prisão de ventre",medicamento_id:med.id,data:"2026-11-"+(30-i),horario:"12:00",intensidade:3}));
  const completeContext={...consultContext,medicamentos:[knowledgeMed],registrosSaude:records};
  const patterns=buildLongitudinalHealthInsights(completeContext).filter(x=>x.id.startsWith("longitudinal-7-"));
  assert.equal(patterns.length,1);assert(patterns[0].proveniencia[0].refs.some(x=>x.kind==="registro"&&x.id==="qa-sym-0"));
  assert(selectContextualHealthInsights(patterns,"consulta",c.id,3,completeContext).some(x=>x.id===patterns[0].id));
  const negated=buildLongitudinalHealthInsights({...completeContext,registrosSaude:records.map((row,i)=>({...row,nome:phrases[i]}))});
  assert(!negated.some(x=>x.id.startsWith("longitudinal-7-")));
  const {buildCareRhythm}=require("../lib/health-intelligence/care-rhythm");
  const {buildClinicalReport}=require("../lib/clinical-report");
  const {buildPatternTimelineM113}=require("../lib/health-intelligence/pattern-timeline-m113");
  const {buildHealthFactorTrend}=require("../lib/health-intelligence/health-factor-trends");
  const unsafe=records.map((row,i)=>({...row,nome:phrases[i],valor_numerico:5}));
  const safeCtx={...completeContext,registrosSaude:unsafe,doseLogs:[]};
  assert.equal(buildCareRhythm(safeCtx,7,"2026-11-30").symptoms.records,0);
  assert.equal(buildClinicalReport(safeCtx,[],7,"2026-11-30").totals.symptoms,0);
  assert.equal(buildPatternTimelineM113(safeCtx).events.filter(e=>e.kind==="physical").length,0);
  assert.equal(buildHealthFactorTrend({records:unsafe,userId:scope.userId,personId:scope.personId,today:"2026-11-30",days:7,factor:"sintoma"}).samples,0);
  assert.deepEqual(safeCtx.registrosSaude.map(r=>r.nome),phrases);
  // Actual producer outputs, not merely an adopted-name list.
  const {buildTemporaryCourseInsights}=require("../lib/health-intelligence/temporary-course-insights");
  const {TEMPORARY_COURSE_PREFIX}=require("../lib/health-supply/temporary-course");
  const courseLogs=Array.from({length:5},(_,i)=>({...local,id:"course-log-"+i,medicamento_id:med.id,motivo:TEMPORARY_COURSE_PREFIX+"QA-"+i,data:"2026-11-30",horario:"12:00"}));
  const courses=buildTemporaryCourseInsights({...producerContext,doseLogs:courseLogs});
  assert.equal(courses.length,5);
  assert(courses.every(x=>x.proveniencia[0].refs.some(r=>r.kind==="dose_log"&&r.id.startsWith("course-log-"))));
  assert.equal(buildTemporaryCourseInsights({...producerContext,doseLogs:courseLogs.map(row=>({...row,user_id:"foreign"}))}).length,0);
  const {buildHydrationInsights}=require("../lib/health-intelligence/hydration-insights");
  const water=buildHydrationInsights([{...local,id:"water-invalid",tipo:"agua",data:"2026-11-30",unidade_medida:"x",valor_numerico:1}],"2026-11-30");
  assert.equal(water[0].proveniencia[0].refs[0].id,"water-invalid");
  assert.equal(water[0].proveniencia[0].kind,"observacao_calculada");
  const {buildMedicationLongitudinalRiskInsights}=require("../lib/health-intelligence/medication-longitudinal-risk");
  const riskMed={...med,nome:"Clonazepam QA",tipo_uso:"sos",status:"ativo"};
  const dose=(i,age,quantity,unit)=>({...local,id:"risk-"+i,medicamento_id:med.id,data:new Date(Date.parse(asOf)-age*86400000).toISOString().slice(0,10),horario:"12:00",tomado_em:new Date(Date.parse(asOf)-age*86400000).toISOString(),dose_kind:"sos",quantidade:quantity,unidade_dose:unit,unidade_dose_rotulo:null,fonte_unidade:"declared"});
  const baseline=Array.from({length:12},(_,i)=>dose(i,8+i,1,"tablet"));
  const incompatible=Array.from({length:4},(_,i)=>dose(20+i,1+i,99,"mg"));
  const riskCtx={...producerContext,medicamentos:[riskMed],doseLogs:[...baseline,...incompatible]};
  assert(!buildMedicationLongitudinalRiskInsights(riskCtx,new Date(asOf)).some(x=>x.id.startsWith("longitudinal-escalation")),"mixed historical units cannot manufacture escalation");
  const compatible=incompatible.map(d=>({...d,unidade_dose:"tablet"}));
  const risk=buildMedicationLongitudinalRiskInsights({...riskCtx,doseLogs:[...baseline,...compatible]},new Date(asOf)).find(x=>x.id.startsWith("longitudinal-escalation"));
  assert(risk&&readProducerEvidence(risk.proveniencia)[0].refs.some(x=>x.id==="risk-20"));
  assert(!buildMedicationLongitudinalRiskInsights({...riskCtx,medicamentos:[{...riskMed,user_id:"foreign"}]},new Date(asOf)).length);
  const {brainV5MatchesCurrentEvaluation}=require("../lib/health-intelligence/brain-v5");
  const evalAlert=reconcileBrainV5(scope.personId,[generated[0]],[],asOf)[0];
  assert(brainV5MatchesCurrentEvaluation(evalAlert,generated[0]));
  assert(!brainV5MatchesCurrentEvaluation(evalAlert,{...generated[0],mensagem:"Mudança material"}));
  assert(!brainV5MatchesCurrentEvaluation(evalAlert,{...generated[0],proveniencia:[]}));
  assert(!brainV5MatchesCurrentEvaluation({...evalAlert,state:"resolved"},generated[0]));
  const html = renderToStaticMarkup(createElement(BrainV5DetailSheet, {
    alert, evidenceContext, familyLabel:"QA", stateLabel:"Ativo",
    onClose() {}, onContext() {}, onFeedback() {}, onSnooze() {}, onToggleResolved() {},
  }));
  assert.match(html,/Contexto e atualidade da análise/);
  assert.match(html,/há mais de 30 dias/);
  assert.match(html,/QA Tratamento/);
  assert.match(html,/Proveniência da evidência/);
  assert.match(html,/Última reavaliação/);
  assert.doesNotMatch(html,/Conta alheia|Pessoa alheia|Ambígua/);
  console.log("Intelligence 360 Foundation: temporal, identity, typed grouping, negative scope and rendered dossier PASS");
} finally {
  Module._resolveFilename = resolve;
  if (oldTs) Module._extensions[".ts"] = oldTs; else delete Module._extensions[".ts"];
  if (oldTsx) Module._extensions[".tsx"] = oldTsx; else delete Module._extensions[".tsx"];
}
