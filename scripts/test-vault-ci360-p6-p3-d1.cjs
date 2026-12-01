/* P6 P3-D1 — read-model puro contra fontes reais; sem usuário real, banco ou rede. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const p='lib/m3/medical-dossier-p3.ts';
const content=fs.readFileSync(p,'utf8');
const compiled=ts.transpileModule(content,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true},reportDiagnostics:true});
assert.equal((compiled.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);
const m={exports:{}};
const rehabSource=fs.readFileSync('lib/rehab-m5/projection.ts','utf8');
const rehabCompiled=ts.transpileModule(rehabSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const rehabMod={exports:{}};
vm.runInNewContext(rehabCompiled,{module:rehabMod,exports:rehabMod.exports,Date,Math,Number,String,Array,Object,Set,Map,JSON,Error,RegExp,Symbol,encodeURIComponent},
 {filename:'lib/rehab-m5/projection.ts',timeout:10000});

// A8: carregar o modulo de producao em memoria, sem substituir a regra de titularidade.
const vaccinationSource=fs.readFileSync('lib/vaccination-a8/types.ts','utf8');
const vaccinationCompiled=ts.transpileModule(vaccinationSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const vaccinationMod={exports:{}};
vm.runInNewContext(vaccinationCompiled,{module:vaccinationMod,exports:vaccinationMod.exports,
  Date,Math,Number,String,Boolean,Array,Object,Set,Map,JSON,Error,RegExp,Symbol},
 {filename:'lib/vaccination-a8/types.ts',timeout:10000});
assert.equal(typeof vaccinationMod.exports.currentVaccinationEventsA8,'function','A8 usa o filtro real de vacinacao por titular');

// A9: load the real pure model; do not fake scope, correction or provenance.
const a9Source=fs.readFileSync('lib/clinical-a9/types.ts','utf8');
const a9Compiled=ts.transpileModule(a9Source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const a9Mod={exports:{}};
vm.runInNewContext(a9Compiled,{module:a9Mod,exports:a9Mod.exports,Date,Math,Number,String,Boolean,Array,Object,Set,Map,JSON,Error,RegExp,Symbol}, {filename:'lib/clinical-a9/types.ts',timeout:10000});
assert.equal(typeof a9Mod.exports.activeFactsA9,'function','A9 carrega filtro real por conta e pessoa');


const fakeClinical={
 validClinicalDay:s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;return !Number.isNaN(Date.parse(s+'T12:00:00Z'));},
 buildClinicalReport360:({context,sections,ownerId,personId})=>{
  const rows=[];
  if(sections.includes('consultations'))for(const x of context.consultas.filter(x=>x.user_id===ownerId&&x.person_id===personId))rows.push({category:'consultations',date:x.data,time:null,title:'Consulta '+x.especialidade,detail:x.motivo||'',source:'consultation',sourceId:x.id});
  if(sections.includes('symptoms'))for(const x of context.registrosSaude.filter(x=>x.categoria==='sintoma'&&x.user_id===ownerId&&x.person_id===personId))rows.push({category:'symptoms',date:x.data,time:x.horario,title:x.nome,detail:`${x.intensidade}/10 · ${x.observacoes}`,source:'user_reported',sourceId:x.id});
  if(sections.includes('medications'))for(const x of context.medicamentos.filter(x=>x.user_id===ownerId&&x.person_id===personId))rows.push({category:'medications',date:'2026-11-18',time:null,title:x.nome,detail:'Cadastro atual',source:'medication_current_snapshot',sourceId:x.id});
  if(sections.includes('doses'))for(const x of context.doseLogs.filter(x=>x.user_id===ownerId&&x.person_id===personId))rows.push({category:'doses',date:x.data,time:x.horario,title:'Dose registrada',detail:'Quantidade histórica',source:'dose_log',sourceId:x.id});
  return {rows,limitations:['Faltas não significam ausência clínica.']};
 }
};
const pureB={exports:{}};
const pureBPath='lib/clinical-front-b-pure.ts';
const pureBJs=ts.transpileModule(fs.readFileSync(pureBPath,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
vm.runInNewContext(pureBJs,{module:pureB,exports:pureB.exports,require:id=>{throw Error('Dependência não permitida no núcleo B '+id);}}, {filename:pureBPath,timeout:10000});
function loadVitalPure(path,allowed={}){
 const mod={exports:{}};const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module:mod,exports:mod.exports,require:id=>{if(Object.prototype.hasOwnProperty.call(allowed,id))return allowed[id];throw Error('Dependência Vital não permitida '+id);},encodeURIComponent},{filename:path,timeout:10000});return mod.exports;
}
const vitalValidation=loadVitalPure('lib/vital/validation.ts');
const vitalFacts=loadVitalPure('lib/vital/facts.ts',{'./validation':vitalValidation, './nutrition-f2/consumer-projection':require('./vault-macro03-pure-loader.cjs').createConsumerProjection()});
const pharmaModel=require('./vault-macro02-test-pure-loader.cjs').loadMacro02Pure('@/lib/dose-premium/pharmaceutical-snapshot');
vm.runInNewContext(compiled.outputText,{
 exports:m.exports,module:m,Date,Math,Number,String,Array,Object,Set,Map,JSON,Error,RegExp,Symbol,console,
 require:id=>{if(id==='@/lib/clinical-report-360')return fakeClinical;if(id==='@/lib/rehab-m5/projection')return rehabMod.exports;if(id==='@/lib/vaccination-a8/types')return vaccinationMod.exports;if(id==='@/lib/clinical-a9/types')return a9Mod.exports;if(id==='@/lib/clinical-front-b-pure')return pureB.exports;if(id==='@/lib/vital/facts')return vitalFacts;if(id==='@/lib/dose-premium/pharmaceutical-snapshot')return pharmaModel;throw Error('Dependência não permitida '+id);}
},{filename:p,timeout:10000});
const {buildMedicalDossierP3}=m.exports;
const owner={user_id:'u',person_id:'p'},foreign={user_id:'outro',person_id:'p'};
const ctx={userId:'u',personId:'p',medicamentos:[{...owner,id:'m',nome:'Medicamento referenciado'}, {...owner,id:'m2',nome:'Não vinculado'}],doseLogs:[],renovacoes:[],tratamentos:[],registrosSaude:[
 {...owner,id:'s',categoria:'sintoma',nome:'Sensação de calor no ouvido',intensidade:7,observacoes:'Temperatura não aferida',data:'2026-11-18',horario:'10:10'},
 {...owner,id:'s2',categoria:'sintoma',nome:'Outro registro não vinculado',intensidade:2,data:'2026-11-18',horario:'11:10'},
 {...foreign,id:'sf',categoria:'sintoma',nome:'PROIBIDO OUTRA CONTA',intensidade:9,data:'2026-11-18',horario:'09:00'}],
 consultas:[{...owner,id:'c',data:'2026-11-17',especialidade:'Otorrino',status:'realizada',medicamento_ids:['m']},{...owner,id:'c2',data:'2026-11-18',especialidade:'Outra consulta',status:'realizada'}],exames:[],cirurgias:[],cids:[],documentos:[],retiradas:[]};
const cf=[
 {...owner,id:'e',kind:'monitor_note',parent_id:'c',related_id:'s',created_at:'2026-11-18T10:25:00-03:00',payload:{date:'2026-11-18',time:'10:10',link:'consultation_to_existing_symptom',origin:'patient_confirmed'}},
 {...owner,id:'order',kind:'exam_order',related_id:'c',created_at:'2026-11-17T14:00:00-03:00',payload:{title:'Pedido documentado',date:'2026-11-17'}},
 {...owner,id:'item',kind:'exam_item',parent_id:'order',created_at:'2026-11-17T14:01:00-03:00',payload:{name:'Exame pendente',date:'2026-11-17'}},
 {...owner,id:'unrelated',kind:'exam_order',related_id:'c2',created_at:'2026-11-18T12:00:00-03:00',payload:{title:'Não pertence ao episódio',date:'2026-11-18'}},
 {...foreign,id:'bad',kind:'monitor_note',parent_id:'c',related_id:'sf',created_at:'2026-11-18T10:00:00-03:00',payload:{date:'2026-11-18',link:'consultation_to_existing_symptom'}}
];
const options={context:ctx,careflow:cf,ownerId:'u',personId:'p',personName:'Pessoa fictícia',start:'2026-11-16',end:'2026-11-18',mode:'detailed',sections:['consultations','symptoms','careflow','medications']};

// A8: um plano nao e aplicacao; dados de outra pessoa nunca aparecem no PDF/Modo Medico.
const vaccinationOwn={user_id:'u',person_id:'p',course_id:'a8-course',deleted_at:null,created_at:'2026-11-17T12:00:00Z'};
const vaccineRows=[
 {...vaccinationOwn,id:'a8-factual',kind:'dose',effective_kind:'dose',administered_on:'2026-11-17',planned_on:null,source:'self_report'},
 {...vaccinationOwn,id:'a8-planned',kind:'plan',effective_kind:'plan',planned_on:'2026-11-18',administered_on:null,source:'self_report'},
 {...vaccinationOwn,id:'a8-foreign',user_id:'outro',kind:'dose',effective_kind:'dose',administered_on:'2026-11-17',planned_on:null,source:'self_report'}
];
const vaccinationInput={courses:[{...vaccinationOwn,id:'a8-course',vaccine_name:'Vacina declarada',scheme_note:null}],events:vaccineRows};
const vaccinationReport=buildMedicalDossierP3({...options,sections:['vaccinations'],vaccination:vaccinationInput});
assert.ok(vaccinationReport.rows.some(x=>x.sourceId==='a8-factual'),'dose declarada A8 aparece');
assert.ok(vaccinationReport.rows.some(x=>x.sourceId==='a8-planned'),'planejamento A8 permanece como plano');
assert.ok(!vaccinationReport.rows.some(x=>x.sourceId==='a8-foreign'),'vacinacao alheia nao vaza para PDF');
assert.equal(vaccinationMod.exports.factualDoseCountA8(vaccineRows,'u','p'),1,'plano e registro estrangeiro nao contam como aplicacao');


// A9 factual procedures versus planned and strictly isolated reaction reports.
const a9Rows=[{...owner,id:'a9-plan',kind:'entry',effective_status:'planned',planned_on:'2026-11-17',performed_on:null,title:'Procedimento planejado',category:'ambulatory',source:'self_report',corrects_event_id:null,created_at:'2026-11-17T12:00:00Z',deleted_at:null},
 {...owner,id:'a9-factual',kind:'entry',effective_status:'performed',planned_on:null,performed_on:'2026-11-18',title:'Curativo informado',category:'dressing',source:'self_report',corrects_event_id:null,created_at:'2026-11-18T12:00:00Z',deleted_at:null},
 {...foreign,id:'a9-foreign',kind:'entry',effective_status:'performed',planned_on:null,performed_on:'2026-11-18',title:'PROIBIDO PROCEDIMENTO OUTRO USUARIO',category:'dressing',source:'self_report',corrects_event_id:null,created_at:'2026-11-18T12:00:00Z',deleted_at:null}];
const a9Reactions=[{...owner,id:'a9-reaction',kind:'entry',sensitivity_type:'reaction',agent_label:'Reação relatada sem causalidade',certainty:'suspected',severity:'unknown',reported_on:'2026-11-18',source:'self_report',corrects_event_id:null,created_at:'2026-11-18T12:00:00Z',deleted_at:null},
 {...foreign,id:'a9-reaction-foreign',kind:'entry',sensitivity_type:'reaction',agent_label:'PROIBIDO OUTRA CONTA',certainty:'suspected',severity:'unknown',reported_on:'2026-11-18',source:'self_report',corrects_event_id:null,created_at:'2026-11-18T12:00:00Z',deleted_at:null}];
const a9Report=buildMedicalDossierP3({...options,sections:['procedures_a9','sensitivities_a9'],clinicalA9:{procedures:a9Rows,sensitivities:a9Reactions}});
assert.ok(a9Report.rows.some(x=>x.sourceId==='a9-plan'&&x.title.includes('Planejado')));
assert.ok(a9Report.rows.some(x=>x.sourceId==='a9-factual'&&x.title.includes('Realizado')));
assert.ok(a9Report.rows.some(x=>x.sourceId==='a9-reaction'&&x.detail.includes('não determina causalidade')));
assert.ok(!a9Report.rows.some(x=>x.title.includes('PROIBIDO')),'A9 não vaza outra conta');

// Real dossier projection must resolve by scoped ID and prefer recorded identity over current cadastro.
const oldIdentity={...owner,medicamento_id:'m'};
const historical=pharmaModel.capturePharmaceuticalSnapshot({...owner,id:'m',nome:'Cadastro histórico',dosagem:'5 mg',formato:'gota',cores:['azul']},oldIdentity,'2026-11-18T11:00:00Z');
const clinicalRows=[{...oldIdentity,id:'d-history',data:'2026-11-18',horario:'10:00',tomado_em:'2026-11-18T10:00:00Z',farmaco_snapshot:historical},{...oldIdentity,id:'d-legacy',data:'2026-11-18',horario:'11:00',tomado_em:'2026-11-18T11:00:00Z'},{...oldIdentity,id:'d-foreign-snapshot',data:'2026-11-18',horario:'12:00',tomado_em:'2026-11-18T12:00:00Z',farmaco_snapshot:{...historical,person_id:'p-other',nome:'PROIBIDO SNAPSHOT'}},{...foreign,medicamento_id:'m',id:'d-foreign',data:'2026-11-18',horario:'13:00',tomado_em:'2026-11-18T13:00:00Z'}];
const withHistory=buildMedicalDossierP3({...options,context:{...ctx,medicamentos:[{...ctx.medicamentos[0],nome:'Cadastro atualizado',dosagem:'10 mg',formato:'comprimido',cores:['verde']},ctx.medicamentos[1]],doseLogs:clinicalRows},sections:['doses']});
const historicalRow=withHistory.rows.find(x=>x.sourceId==='d-history'),legacyRow=withHistory.rows.find(x=>x.sourceId==='d-legacy'),invalidRow=withHistory.rows.find(x=>x.sourceId==='d-foreign-snapshot');
assert.ok(historicalRow?.title.includes('Cadastro histórico')&&historicalRow.visualB.formato==='gota'&&historicalRow.visualB.cores[0]==='azul');
assert.ok(legacyRow?.title.includes('Cadastro atual: 10 mg')&&legacyRow.visualB.formato==='comprimido'&&legacyRow.visualB.cores[0]==='verde');
assert.ok(invalidRow?.title.includes('Cadastro atualizado')&&!JSON.stringify(withHistory).includes('PROIBIDO SNAPSHOT')&&!withHistory.rows.some(x=>x.sourceId==='d-foreign'));
const all=buildMedicalDossierP3(options);
const symptom=all.rows.find(x=>x.sourceId==='s');
assert.ok(symptom,'sintoma original preservado');
// M5: future safe relations must be real and person-scoped, without hiding legacy facts.
const rehabRow={id:'r-p6',user_id:'u',person_id:'p',title:'Reabilitação documentada',status:'active',start_date:'2026-11-17',created_at:'2026-11-17T12:00:00Z',deleted_at:null};
const rehabReport=buildMedicalDossierP3({...options,sections:['rehabilitation'],rehab:{programs:[rehabRow],sessions:[],milestones:[],origins:[]}});
assert.ok(rehabReport.rows.some(x=>x.sourceId==='r-p6'),'real M5 projection available in detailed medical report');
const wrongAccount=buildMedicalDossierP3({...options,sections:['rehabilitation'],rehab:{programs:[{...rehabRow,user_id:'other'}],sessions:[],milestones:[],origins:[]}});
assert.ok(!wrongAccount.rows.some(x=>x.sourceId==='r-p6'),'foreign-account rehab filtered');

assert.ok(symptom.relations.some(x=>x.includes('Consulta relacionada: Otorrino')),'reverso sintoma→consulta');
assert.ok(symptom.href.includes('/saude/careflow/sintomas#careflow-sintoma-s'),'destino correto');
assert.ok(!all.rows.some(x=>x.sourceId==='e'),'sem duplicação sintoma + nota CareFlow');
assert.ok(!all.rows.some(x=>x.sourceId==='bad'),'nota estrangeira não vira fato');
assert.ok(!all.rows.some(x=>x.title.includes('PROIBIDO')),'conta estrangeira não é exposta');
const onlyCare=buildMedicalDossierP3({...options,sections:['consultations','careflow']});
const note=onlyCare.rows.find(x=>x.sourceId==='e');
assert.ok(note&&note.title==='Sensação de calor no ouvido');
assert.ok(note.detail.includes('Intensidade declarada: 7/10'));
assert.ok(note.detail.includes('Temperatura não aferida'));
assert.ok(note.href.includes('/saude/careflow/sintomas#careflow-sintoma-s'),'nota NÃO abre pressão');
const episode=buildMedicalDossierP3({...options,consultationId:'c'});
assert.equal(episode.episode.consultationId,'c');
assert.ok(episode.rows.some(x=>x.sourceId==='s'));
assert.ok(episode.rows.some(x=>x.sourceId==='order'));
assert.ok(episode.rows.some(x=>x.sourceId==='item'));
assert.ok(episode.rows.some(x=>x.sourceId==='m'));
for(const id of ['s2','m2','unrelated','c2','bad']) assert.ok(!episode.rows.some(x=>x.sourceId===id),'episódio não inclui '+id);
assert.throws(()=>buildMedicalDossierP3({...options,consultationId:'c-foreign'}),/Consulta não pertence/);
assert.throws(()=>buildMedicalDossierP3({...options,personId:'p-foreign'}),/Escopo divergente/);
const snapshot=JSON.stringify({ctx,cf});buildMedicalDossierP3({...options,consultationId:'c',mode:'summary'});assert.equal(JSON.stringify({ctx,cf}),snapshot,'read-only');
const medical=fs.readFileSync('app/saude/careflow/modo-medico/page.tsx','utf8');
assert.ok(medical.includes('consultationId:episode||undefined')&&medical.includes('signature=[start,end,mode'));
const symptomUI=fs.readFileSync('app/saude/careflow/sintomas/page.tsx','utf8');
assert.ok(symptomUI.includes('careflow-sintoma-${r.id}')&&symptomUI.includes('x.person_id===activePersonId'));
const pdf=fs.readFileSync('lib/m3/medical-pdf-p3.ts','utf8');
assert.ok(pdf.includes('if(report.episode)line('));
const gate=fs.readFileSync('scripts/test-v63-release-gate.mjs','utf8');
assert.equal(gate.split('"scripts/test-vault-ci360-p6-p3-d1.cjs"').length,2);
console.log('CI360 P6 P3-D1: vínculos reais, pessoa/conta, episódio, PDF e regressões OK');
