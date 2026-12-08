"use strict";
const {loadMacro02Pure}=require('./vault-macro02-test-pure-loader.cjs');
/** M98 hermetic: no Dexie, network, emails, PDFs written or native filesystem used in tests. */
const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
let count=0;
const check=(ok,label)=>{assert.ok(ok,`M98: ${label}`);console.log(`✓ M98 ${++count}: ${label}`);};
const read=path=>fs.readFileSync(path,"utf8");
function transpile(path){
 const source=read(path),ast=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,path.endsWith(".tsx")?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 check(ast.parseDiagnostics.length===0,`${path}: sintaxe TS/TSX`);
 return ts.transpileModule(source,{fileName:path,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true}).outputText;
}
function load(path,deps={}){
 const m={exports:{}};new Function("module","exports","require",transpile(path))(m,m.exports,key=>{
  if(Object.prototype.hasOwnProperty.call(deps,key))return deps[key];if(key==='./dose-slot-authority'||key==='@/lib/health-intelligence/brain-provenance')return loadMacro02Pure(key);
  if(['@/lib/dose-premium/historical-unit','@/lib/dose-premium/pharmaceutical-snapshot'].includes(key))return loadMacro02Pure(key);
  if(key==='@/lib/notification-inbox/domain')return load('lib/notification-inbox/domain.ts');
  if(key==='@/lib/home/context-preferences')return load('lib/home/context-preferences.ts');
  if(key==='@/lib/preferences/experience')return load('lib/preferences/experience.ts');
  throw new Error(`Importação inesperada ${key}`);
 });return m.exports;
}
const vitalValidation=load("lib/vital/validation.ts");
const vitalFacts=load("lib/vital/facts.ts",{"./validation":vitalValidation, './nutrition-f2/consumer-projection':require('./vault-macro03-pure-loader.cjs').createConsumerProjection()});
const core=load("lib/clinical-report-360.ts",{"@/lib/vital/facts":vitalFacts});
const safe=load("lib/clinical-report-360-export.ts",{
 "@capacitor/core":{Capacitor:{isNativePlatform:()=>false}},
 "@capacitor/filesystem":{Directory:{Cache:"CACHE"},Encoding:{UTF8:"utf8"},Filesystem:{}},
 "@capacitor/share":{Share:{}},
});
const id="u1",person="p1";
const med=(id,extra={})=>({id,user_id:"u1",person_id:"p1",nome:"Med " + id,dosagem:"2 mg",tipo_uso:"continuo",status:"ativo",...extra});
const dose=(id,date,extra={})=>({id,user_id:"u1",person_id:"p1",medicamento_id:"m1",data:date,horario:"08:00",tomado_em:`${date}T11:00:00Z`,quantidade:1,dose_kind:"scheduled",...extra});
const record=(id,date,extra={})=>({id,user_id:"u1",person_id:"p1",data:date,horario:"09:30",nome:"Medição da pessoa",categoria:"medicao",tipo:"pressao",valor_medicao:"120/80",source:"manual",...extra});
const appointment=(id,date,extra={})=>({id,user_id:"u1",person_id:"p1",data:date,especialidade:"Clínica",medico:"Médico Exemplo",status:"realizada",...extra});
const doc=(id,date,extra={})=>({id,user_id:"u1",person_id:"p1",category_id:"saude",type:"laudo",title:"Laudo sem conteúdo",metadata:{senha:"SECRET"},attachments:[{url:"SECRET"}],created_at:date+"T12:00:00Z",...extra});
const brain=(extra={})=>({key:"brain-one",person_id:"p1",first_detected_at:"2026-11-05T15:00:00Z",last_detected_at:"2026-11-05T15:00:00Z",occurrences:2,state:"resolved",snapshot:{titulo:"Aviso registrado",mensagem:"Conferência local.",confianca:"media",gravidade_seguranca:"atencao",evidencias:["Origem da dose: d1"],fontes_internas:["DoseLog"]},...extra});
const context={userId:id,personId:person,medicamentos:[med("m1"),med("m2",{person_id:"p2"})],doseLogs:[dose("d1","2026-11-05"),dose("d2","2026-11-06",{tomado_em:undefined,ignorado_em:"2026-11-06T08:12:00Z",motivo:"Sem confirmação de estoque"}),dose("pending","2026-11-07",{tomado_em:undefined}),dose("other","2026-11-05",{user_id:"u2"})],registrosSaude:[record("r1","2026-11-05"),record("foreign","2026-11-05",{person_id:"p2"}),record("s1","2026-11-06",{categoria:"sintoma",nome:"Dor relatada",observacoes:"Relato pessoal"})],consultas:[appointment("a1","2026-11-07"),appointment("a2","2026-12-02",{status:"agendada"})],documentos:[doc("doc1","2026-11-05"),doc("secret-doc","2026-11-05",{category_id:"pessoal"})]};
const defaultOptions={context,ledger:[brain()],ownerId:"u1",personId:"p1",personName:"Perfil teste",start:"2026-11-01",end:"2026-11-08",sections:["medications","doses","symptoms","measurements","consultations"],mode:"factual"};
const run=opts=>core.buildClinicalReport360({...defaultOptions,...opts});
const report=run();
check(report.rows.length===6,"6 fatos selecionados, sem dados de outra pessoa ou logs pendentes");
const vitalMeal={id:'vital-meal',user_id:id,person_id:person,day:'2026-11-05',time:'12:00',kind:'lunch',custom_label:null,deleted_at:null,synced:true,items:[{name:'Alimento fixture',quantity:null,unit:null}]};
const vitalReport=core.buildClinicalReport360({...defaultOptions,sections:['vital'],vitalEvidence:{workouts:[],meals:[vitalMeal,{...vitalMeal,id:'foreign-vital',person_id:'p2'},{...vitalMeal,id:'deleted-vital',deleted_at:'2026-11-06T00:00:00Z'}],trainingCheckins:[],nutritionCheckins:[]}});
check(vitalReport.rows.length===1&&vitalReport.rows[0].sourceId==='vital-meal'&&vitalReport.rows[0].category==='vital','Vital: relatório usa fato real e exclui outra pessoa e tombstone');
assert.throws(()=>core.buildClinicalReport360({...defaultOptions,sections:['vital']}),/Vital/);
check(report.schemaVersion===1&&report.personName==="Perfil teste","schema e identidade exportável");
check(report.summary.confirmed===1&&report.summary.explicitlyIgnored===1,"tomada e dose ignorada são eventos diferentes");
check(report.summary.brainSnapshots===0,"modo factual nunca inclui Brain");
check(report.summary.sos===0&&report.summary.extra===0,"não infere SOS ou extra");
check(report.summary.healthRecords===2,"medições e sintomas entram conforme os dados");
check(report.rows.some(r=>r.category==="consultations"&&r.detail.includes("realizada")),"status original da consulta preservado");
check(report.rows.filter(r=>r.category==="medications").length===1,"medicamento de outra pessoa excluído");
check(report.rows.some(r=>r.category==="medications"&&r.detail.toLowerCase().includes("cadastro atual")),"não trata estado atual como prescrição histórica");
check(!report.rows.some(r=>r.sourceId==="pending"),"ausência de log não se transforma em dose ignorada");
check(!report.rows.some(r=>r.sourceId==="other"),"isola conta nos logs");
check(run({context:{...context,doseLogs:[dose("orphan","2026-11-05",{medicamento_id:"med-removed"})]},sections:["doses"]}).rows[0].title==="Medicamento sem cadastro acessível","doses históricas permanecem quando o medicamento foi excluído");
check(!report.rows.some(r=>r.sourceId==="foreign"),"isola pessoa nos registros");
check(!report.rows.some(r=>r.sourceId==="a2"),"consulta de outro período excluída");
check(report.rows.every(r=>r.source&&r.sourceId&&r.date),"trilha de proveniência para todos os fatos");
check(report.limitations.some(x=>x.includes("ausência")),"não confunde ausência de dado com falha terapêutica");
check(report.limitations.some(x=>x.includes("nenhum compartilhamento")),"consentimento de exportação explícito");
check(!JSON.stringify(report).includes("SECRET"),"nenhum segredo exportado por padrão");
const withBrain=run({mode:"brain"});
check(withBrain.summary.brainSnapshots===1,"Brain mostra somente snapshot persistido");
const typedBrain=brain();typedBrain.snapshot.proveniencia=[{version:1,producer:"health-factor-observations",kind:"observacao_calculada",label:"QA observação",limitation:"Não estabelece diagnóstico",refs:[{kind:"registro",id:"qa-not-exported"}],window:{from:"2026-11-01",to:"2026-11-05"}}];
const typedRow=run({mode:"brain",ledger:[typedBrain]}).rows.find(r=>r.category==="brain");
check(typedRow.evidence.some(s=>s.includes("health-factor-observations")&&s.includes("2026-11-01")&&s.includes("Não estabelece diagnóstico")),"relatório mantém natureza, janela e limite do produtor");
check(!JSON.stringify(typedRow).includes("qa-not-exported"),"IDs de referência não são exportados como texto");
check(withBrain.rows.find(r=>r.category==="brain").evidence.includes("Origem da dose: d1"),"evidência original incluída no modo Brain");
check(withBrain.rows.find(r=>r.category==="brain").detail.includes("Ocorrências registradas: 2"),"ocorrências observadas preservadas");
check(withBrain.rows.find(r=>r.category==="brain").detail.includes("Estado atual: resolved"),"estado histórico preservado");
const oneObservation = defaultOptions.ledger.find(item=>item.person_id===defaultOptions.personId);
const focusedSummary = run({mode:"consultation",sections:[],ledger:[oneObservation],observationOnly:true});
assert.deepEqual(focusedSummary.rows.map(item=>item.sourceId),[oneObservation.key]);
assert.throws(()=>run({mode:"consultation",sections:[],ledger:[{...oneObservation,person_id:"foreign"}],observationOnly:true}),/seção/);
assert.throws(()=>run({mode:"consultation",sections:[],ledger:[oneObservation,oneObservation],observationOnly:true}),/seção/);
check(run({mode:"consultation"}).summary.brainSnapshots===1,"resumo para consulta inclui anexos Brain persistidos");
check(run({mode:"brain",ledger:[]}).summary.brainSnapshots===0,"sem ledger não há novo alerta retroativo");
check(run({mode:"brain",ledger:[brain({person_id:"p2"})]}).summary.brainSnapshots===0,"Brain de outra pessoa excluído");
check(run({mode:"brain",ledger:[brain({first_detected_at:"2026-10-31T23:00:00Z"})]}).summary.brainSnapshots===0,"detecção anterior não retroage");
check(run({sections:["documents"]}).rows.length===1,"documentos só com inclusão ativa");
check(!JSON.stringify(run({sections:["documents"]})).includes("SECRET"),"documento nunca inclui conteúdo sensível/anexo/metadata");
check(run({sections:["doses"]}).rows.length===2,"filtro de doses limita exatamente as seções");
check(run({sections:["symptoms"]}).rows.length===1,"filtro sintomas independente");
check(run({sections:["measurements"]}).rows.length===1,"filtro de medições independente");
check(run({sections:["consultations"]}).rows.length===1,"filtro de consultas independente");
check(run({sections:["medications"]}).rows.length===1,"filtro de medicamentos independente");
check(run({start:"2026-11-06",end:"2026-11-08",sections:["doses"]}).rows.length===1,"período livre usa data do evento");
check(run({context:{...context,doseLogs:[dose("x","2026-11-06",{dose_kind:"sos"}),dose("y","2026-11-07",{dose_kind:"extra"})]},sections:["doses"]}).summary.sos===1,"SOS somente com tomada efetiva");
check(run({context:{...context,doseLogs:[dose("x","2026-11-06",{dose_kind:"sos"}),dose("y","2026-11-07",{dose_kind:"extra"})]},sections:["doses"]}).summary.extra===1,"extra somente com tomada efetiva");
check(run({context:{...context,registrosSaude:[record("x","2026-02-30")]},sections:["measurements"]}).rows.length===0,"datas impossíveis são descartadas");
for(const options of [{ownerId:""},{personId:""},{ownerId:"u2"},{personId:"p2"},{context:{...context,userId:"u2"}},{context:{...context,personId:"p2"}},{start:"2026-02-30"},{end:"2026-02-30"},{start:"2026-11-09",end:"2026-11-08"},{start:"2025-01-01"},{sections:[]}]) {
 check((()=>{try{run(options);return false}catch{return true}})(),`rejeita identidade, intervalo ou seleção inválidos: ${JSON.stringify(Object.keys(options))}`);
}
check(core.validClinicalDay("2024-02-29")&&!core.validClinicalDay("2025-02-29"),"calendário valida anos bissextos");
const csv=safe.clinicalReport360Csv(withBrain);
check(csv.startsWith("\uFEFFcategoria,data,horario"),"CSV com BOM para planilhas e cabeçalho legível");
check(csv.split("\r\n").length===withBrain.rows.length+2,"CSV tem uma linha por registro, com CRLF");
const danger=run({sections:["measurements"],context:{...context,registrosSaude:[record("risk","2026-11-03",{nome:"  =SOMAR(1;2)",observacoes:"Linha \"quoted\",vírgula"})]}});
const escaped=safe.clinicalReport360Csv(danger);
check(escaped.includes("\"'=SOMAR"),"CSV neutraliza formula injection com espaços iniciais");
check(escaped.includes('""quoted""'),"CSV escapa aspas duplas");
check(safe.clinicalReport360Csv(run({sections:["medications"],context:{...context,medicamentos:[med("m1",{nome:"-HYPERLINK"})]}})).includes("'-HYPERLINK"),"CSV neutraliza hífen em início de célula");
const json=JSON.parse(safe.clinicalReport360Json(withBrain));
check(json.format==="vault.clinical_report_360.v1"&&json.report.schemaVersion===1,"JSON estruturado e versionado");
check(json.report.rows.length===withBrain.rows.length,"JSON preserva quantidade da prévia");
check(!safe.clinicalReport360Json(report).includes("\"metadata\":") && !safe.clinicalReport360Json(report).includes("SECRET"),"JSON não inclui metadados internos");
const page=read("app/saude/relatorios/page.tsx");transpile("app/saude/relatorios/page.tsx");
check(page.includes("<input type=\"checkbox\"")&&page.includes("setSections")&&page.includes("useActivePersonId"),"UI seleciona seções e pessoa real");
check(page.includes("Clipboard.write")&&page.includes("ownDoctors")&&page.includes("user_id===user?.id"),"contatos clínicos isolados por conta");
check(page.includes("Compartilhamento cancelado")&&page.includes("O VAULT não confirma envio"),"compartilhamento nunca confirma entrega de e-mail");
check(page.includes("CustomDatePicker")&&page.includes("maxDate={today}")&&page.includes("preset")&&page.includes("90")&&!/<input\b[^>]*type\s*=\s*["\'](?:date|time|datetime-local)["\']/.test(page)&&!/<select\b/.test(page),"períodos personalizados com calendário Vault e seletores acessíveis, sem inputs nativos");
const pdf=read("lib/clinical-report-360-pdf.ts");transpile("lib/clinical-report-360-pdf.ts");
check(pdf.includes("pdf.addPage()")&&pdf.includes("Página ${i}/${count}"),"PDF pagina e numera corretamente");
check(pdf.includes("report.limitations")&&pdf.includes("report.rows"),"PDF inclui evidências e limites visíveis");
const exportFile=read("lib/clinical-report-360-export.ts");transpile("lib/clinical-report-360-export.ts");
check(exportFile.includes("Capacitor.isNativePlatform()")&&exportFile.includes("Share.share")&&exportFile.includes("Blob"),"Android usa share sheet; navegador baixa diretamente");
check(!/fetch\(|supabase\.from|XMLHttpRequest|sendBeacon/.test([read("lib/clinical-report-360.ts"),pdf,exportFile,page].join("\n")),"geração offline sem envio automático");
const registry=read("lib/health-intelligence/capability-catalog.ts");
check(registry.includes('id:"m98-report-360"')&&registry.includes('status:"included_in_this_build"'),"catálogo registra M98 apenas nesta build");
const gate=read("scripts/test-v63-release-gate.mjs");
check(gate.includes('"scripts/test-vault-m98-reports-360.cjs"')&&gate.indexOf("test-vault-m97-cross-evolutions")<gate.indexOf("test-vault-m98-reports-360"),"gate preserva M97 e inclui M98 na ordem");
const doctorPage=read("app/saude/medicos/detalhes/page.tsx");transpile("app/saude/medicos/detalhes/page.tsx");
check(doctorPage.includes("/saude/relatorios?medico=")&&doctorPage.includes("medico.email"),"médico abre a Central com destino sugerido");
const line=read("app/saude/registros/page.tsx");transpile("app/saude/registros/page.tsx");
check(line.includes("/saude/relatorios")&&line.includes("exportMonth"),"Linha de Cuidado preserva exportação M95");
const current=read("app/saude/registros/relatorio/page.tsx");transpile("app/saude/registros/relatorio/page.tsx");
check(current.includes("/saude/relatorios")&&current.includes("buildClinicalReport"),"relatório legado permanece acessível");
async function certifyDeliveryScope(){
 const settingsRows=[
  {id:"a-remote",user_id:"u1",default_person_id:"p1",updated_at:"2026-11-25T12:00:00Z",created_at:"2026-11-25T12:00:00Z"},
  {id:"z-local",user_id:"u1",default_person_id:"p2",updated_at:"2026-11-30T15:00:00Z",created_at:"2026-11-30T15:00:00Z",brain_v5_alert_ledger:[{key:"preserved"}]},
  {id:"foreign",user_id:"u2",default_person_id:"foreign",updated_at:"2026-12-01T15:00:00Z"},
  {id:"ledger-only",user_id:"u1",updated_at:"2026-12-01T15:00:00Z"},
 ];
 const repo=load("lib/repositories/settings.ts",{"@/lib/db":{db:{settings:{where:()=>({equals:()=>({toArray:async()=>settingsRows})})}}},"@/lib/sync/enfileirarOperacao":{}});
 check(repo.selectDefaultPersonSettings(settingsRows,"u1").id==="z-local","preferência explícita mais recente vence UUID remoto antigo e linha sem preferência");
 check(await repo.settingsRepository.getDefaultPersonId("u1")==="p2","reidratação real do repositório usa Beta mesmo com Alfa antes na ordem física");
 check(repo.selectDefaultPersonSettings(settingsRows,"foreign")===null,"preferência nunca cruza conta");
 check(settingsRows[1].brain_v5_alert_ledger[0].key==="preserved"&&settingsRows.length===4,"resolução não apaga nem funde ledger");
 const a={person_id:"p1",key:"A",episode:1,first_detected_at:"2026-11-01T00:00:00Z",last_detected_at:"2026-11-03T00:00:00Z",state:"active",state_updated_at:"2026-11-01T00:00:00Z",occurrences:1};
 const b={...a,state:"resolved",state_updated_at:"2026-11-02T00:00:00Z",resolved_at:"2026-11-02T00:00:00Z",feedback:"helpful",feedback_updated_at:"2026-11-02T00:00:00Z",last_detected_at:"2026-11-01T00:00:00Z"};
 const merged=repo.mergeBrainV5SettingsLedger([{id:"a",user_id:"u1",brain_v5_alert_ledger:[a,{...a,key:"C",person_id:"p2"}]},{id:"b",user_id:"u1",brain_v5_alert_ledger:[b]},{id:"foreign",user_id:"u2",brain_v5_alert_ledger:[{...a,key:"foreign"}]}],"u1");
 check(merged.length===2&&merged.some(x=>x.key==="C")&&merged.find(x=>x.key==="A").state==="resolved"&&merged.find(x=>x.key==="A").last_detected_at===a.last_detected_at&&merged.find(x=>x.key==="A").feedback==="helpful","ledger concorrente preserva chaves, pessoa, evento material e decisão mais recente independentemente");
 let inTx=false,dispatched=0,queued=null;
 const writesRepo=load("lib/repositories/settings.ts",{
  "@/lib/db":{db:{
   settings:{where:()=>({equals:()=>({toArray:async()=>{assert(inTx);return settingsRows.filter(row=>row.user_id==="u1")}})}),update:async(id,patch)=>{assert(inTx);assert(settingsRows.some(row=>row.user_id==="u1"&&row.id===id));Object.assign(settingsRows.find(row=>row.id===id),patch)}},
   syncQueue:{},transaction:async(mode,tables,fn)=>{assert.equal(mode,"rw");inTx=true;try{return await fn()}finally{inTx=false}}
  }},
  "@/lib/sync/enfileirarOperacao":{enfileirarOperacao:async(table,operation,payload,options)=>{assert(inTx);assert.equal(table,"settings");assert.equal(operation,"update");assert.equal(options.dispatchSync,false);queued=payload},solicitarProcessamentoSync:()=>{assert(!inTx);dispatched++}},
 });
 await writesRepo.settingsRepository.setDefaultPersonId("u1","p3");
 check(queued.default_person_id==="p3"&&dispatched===1&&settingsRows[1].brain_v5_alert_ledger[0].key==="preserved","seleção persistida na transação antes do processamento e sem apagar ledger");
 check(settingsRows.filter(row=>row.user_id==="u1").every(row=>row.default_person_id==="p3"),"preferência explícita replicada entre UUIDs locais sem apagar registros");
 check(repo.validDefaultPersonRevision(queued.default_person_revision),"revisão da preferência nasce da seleção explícita");
 const explicitRows=settingsRows.filter(row=>row.user_id==="u1");
 const ahead=repo.nextDefaultPersonRevision(explicitRows,"u1","2000-01-01T00:00:00.000Z","aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
 check(ahead>queued.default_person_revision,"nova escolha vence relógio observado mesmo com relógio local atrasado");
 const oldAlias={id:"late",user_id:"u1",default_person_id:"p1",updated_at:"2099-01-01T00:00:00Z"};
 check(repo.selectDefaultPersonSettings([...settingsRows,oldAlias],"u1").default_person_id==="p3","alias legado recebido depois não vence seleção explícita");
 const local={...settingsRows[0],synced:false,brain_v5_alert_ledger:[a]};
 const later={...local,default_person_id:"p4",default_person_revision:"2098-01-01T00:00:00.000Z|aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",updated_at:"2000-01-01T00:00:00Z",brain_v5_alert_ledger:[b]};
 const incoming=repo.mergeIncomingSettings(local,later,"u1",true);
 check(incoming.default_person_id==="p4"&&incoming.synced===false&&incoming.brain_v5_alert_ledger[0].state==="resolved","recepção reconcilia preferência e ledger sem confirmar fila local");
 check(repo.mergeIncomingSettings(incoming,{...oldAlias,id:local.id},"u1",false).default_person_id==="p4","timestamp genérico remoto não ressuscita preferência legada");
 assert.throws(()=>repo.mergeIncomingSettings(local,{...later,user_id:"foreign"},"u1",false),/outra conta/);
 await writesRepo.settingsRepository.setDefaultPersonId("u1","p0",{explicit:false});
 check(settingsRows.filter(row=>row.user_id==="u1").every(row=>row.default_person_id==="p3"),"bootstrap não sobrescreve seleção explícita");
 settingsRows[0].updated_at="2099-01-01T00:00:00Z";
 check(repo.selectDefaultPersonSettings(settingsRows,"u1").default_person_id==="p3","alteração posterior não relacionada não ressuscita preferência anterior");
 const personContext=read("contexts/PersonContext.tsx");
 const switchBody=personContext.slice(personContext.indexOf("const changePerson ="));
 check(switchBody.indexOf("await settingsRepository.setDefaultPersonId")>=0&&switchBody.indexOf("await settingsRepository.setDefaultPersonId")<switchBody.indexOf("setActivePersonId("),"contexto só publica a nova identidade depois de persistir");


 let active=true,writes=0,shares=0;
 const native=load("lib/clinical-report-360-export.ts",{
  "@capacitor/core":{Capacitor:{isNativePlatform:()=>true}},
  "@capacitor/filesystem":{Directory:{Cache:"CACHE"},Encoding:{UTF8:"utf8"},Filesystem:{
   writeFile:async()=>{writes++},getUri:async()=>{active=false;return {uri:"cache://fixture"}}
  }},
  "@capacitor/share":{Share:{share:async()=>{shares++}}},
 });
 await assert.rejects(native.deliverClinicalReport360File(withBrain,"csv",()=>active),/Pessoa\/conta alterada/);
 check(writes===1&&shares===0,"troca de pessoa durante preparo impede abertura do compartilhamento nativo");
 await assert.rejects(native.deliverClinicalReport360File(withBrain,"json",()=>false),/Pessoa\/conta alterada/);
 check(writes===1&&shares===0,"escopo incompatível impede até a escrita do arquivo");
 const stable=load("lib/clinical-report-360-export.ts",{
  "@capacitor/core":{Capacitor:{isNativePlatform:()=>true}},
  "@capacitor/filesystem":{Directory:{Cache:"CACHE"},Encoding:{UTF8:"utf8"},Filesystem:{writeFile:async()=>{writes++},getUri:async()=>({uri:"cache://fixture"})}},
  "@capacitor/share":{Share:{share:async()=>{shares++}}},
 });
 await stable.deliverClinicalReport360File(withBrain,"json",()=>true);
 check(writes===2&&shares===1,"escopo estável preserva exportação nativa");
 console.log(`VAULT M98: ${count} garantias comportamentais, visuais e de isolamento aprovadas.`);
}
certifyDeliveryScope().catch(error=>{console.error(error);process.exitCode=1;});
