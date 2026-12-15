#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = process.cwd();
let checks = 0;
function ok(value, label) { assert.ok(value,label); checks++; }
function read(name) { return fs.readFileSync(path.join(root,name),'utf8'); }
function load(name) {
  const file=path.join(root,name);
  const compiled=ts.transpileModule(read(name),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  assert.equal((compiled.diagnostics||[]).filter(item=>item.category===ts.DiagnosticCategory.Error).length,0,`parse ${name}`);
  checks++;
  const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));mod.require=id=>id.startsWith("@/")?load(id.slice(2)+".ts"):id.startsWith(".")?load(path.relative(root,path.resolve(path.dirname(file),id+".ts"))):Module.prototype.require.call(mod,id);mod._compile(compiled.outputText,file);return mod.exports;
}
const utility=load('lib/medications/manufacturer-experience.ts');
const checkins=load('lib/medications/manufacturer-checkin-m127.ts');
const first={acquisitionId:'a-1',manufacturer:'Fabricante A',day:1,recordedAt:'2026-11-11T17:00:00Z',notes:'Relato privado A'};
let source=utility.attachManufacturerMetadata('Observação humana\nLinha de contexto', {manufacturer:'Fabricante A', commercialName:'Comercial X'});
source=checkins.upsertManufacturerCheckInM127(source,first);
ok(utility.stripManufacturerMetadata(source)==='Observação humana\nLinha de contexto','notas humanas separadas dos marcadores');
ok(utility.readManufacturerMetadata(source).manufacturer==='Fabricante A','identidade original preservada');
let edited=utility.mergeManufacturerAcquisitionEditM128(source,'Nova observação humana','Fabricante B');
ok(Boolean(edited),'resultado não vazio');
ok(utility.stripManufacturerMetadata(edited)==='Nova observação humana','substitui somente a nota humana');
ok(utility.readManufacturerMetadata(edited).manufacturer==='Fabricante B','troca de fabricante desta aquisição');
ok(utility.readManufacturerMetadata(edited).commercialName==='Comercial X','nome comercial original preservado');
ok(checkins.readManufacturerCheckInsM127(edited,'a-1').length===1,'relato não apagado na edição');
ok(checkins.readManufacturerCheckInsM127(edited,'a-1')[0].manufacturer==='Fabricante A','relato mantém fabricante de origem');
ok(!utility.stripManufacturerMetadata(edited).includes('[VAULT:'),'marcadores não vazam em notas editáveis');
let cleared=utility.mergeManufacturerAcquisitionEditM128(edited,'','Fabricante B');
ok(utility.stripManufacturerMetadata(cleared)==='','limpar observações preserva campos estruturados');
ok(checkins.readManufacturerCheckInsM127(cleared,'a-1').length===1,'limpar observações não apaga relatos');
let emptyLab=utility.mergeManufacturerAcquisitionEditM128(cleared,'', '');
ok(!utility.readManufacturerMetadata(emptyLab).manufacturer,'fabricante pode ser deixado vazio sem inventar nome');
ok(checkins.readManufacturerCheckInsM127(emptyLab,'a-1').length===1,'limpar fabricante não apaga relato histórico');
const packageEvidence=load('lib/health-supply/package-evidence-ss7.ts');
const box={medicationId:'med-a',packages:2,unitsPerPackage:30,totalUnits:60,stockUnit:'comprimido(s)',confirmedAt:'2026-12-04T12:00:00Z'};
const description=packageEvidence.describePackageEvidenceSS7(box,true);
ok(description==='Retirada de 2 embalagens com 30 comprimidos cada, totalizando 60 comprimidos.','descrição humana sem metadados internos');
const withBox=utility.attachManufacturerMetadata(packageEvidence.writePackageEvidenceSS7(description,box),{manufacturer:'EMS',manufacturerId:'catalogo:ems'});
ok(utility.stripManufacturerMetadata(withBox)===description,'prova da embalagem invisível em detalhes');
const corrected=utility.mergeManufacturerAcquisitionEditM128(withBox,'Observação revisada','Outro laboratório');
ok(packageEvidence.readPackageEvidenceSS7(corrected).totalUnits===60,'edição preserva a conferência histórica');
ok(!utility.readManufacturerMetadata(corrected).manufacturerId,'troca declarada não herda o ID antigo');
const feedback=load('lib/user-operation-feedback.ts');
ok(/formulário continua preenchido/.test(feedback.operationFeedback(new Error('MACRO02_CUTOVER_NON_JSON'),'Retirada',true)),'recusa local conserva o formulário');
ok(/confirmação do servidor está pendente/.test(feedback.presentErrorToast('M02_COMPOUND_ACK')),'ACK ausente não implica falha definitiva');
ok(!feedback.presentErrorToast('RPC: token Bearer fake-secret').includes('fake-secret'),'feedback compartilhado oculta resposta bruta');
// CORE HEALTH: distinguish unknown raw exceptions, uncertain receipts and authored copy.
for (const raw of [
 'duplicate key value violates unique constraint secret-index',
 'c8f4a91e-5d72-40c9-9e29-489911f26cfa',
 '{"private":"clinical-fixture"}',
 '<html>internal response</html>',
 'arbitrary private server content',
 {message:'arbitrary private server content',details:'fixture-details'},
]) {
 const result=feedback.operationFeedback(raw,'Não foi possível salvar',true);
 ok(result.includes('Não foi possível salvar')&&result.includes('formulário continua preenchido'),'J13 contexto e rascunho');
 ok(!result.includes('secret-index')&&!result.includes('c8f4a91e')&&!result.includes('clinical-fixture')&&!result.includes('internal response')&&!result.includes('private server content')&&!result.includes('fixture-details'),'J13 exceção não é exibida');
}
for(const raw of ['M02_R5_ATOMIC_REMOTE_UNAVAILABLE','M02_R5_ATOMIC_ACCOUNT_CHANGED','M02_METADATA_REMOTE_UNAVAILABLE','M02_METADATA_ACCOUNT_CHANGED','M02_METADATA_TRANSPORT_ACK_SCOPE','M02_COMPOUND_ACK','AbortError','Failed to fetch']){
 const result=feedback.operationFeedback(raw,'Não foi possível confirmar',true);
 ok(feedback.isRemoteConfirmationPending(raw)&&result.includes('confirmação do servidor está pendente')&&result.includes('antes de refazer'),'J07/J08 ACK incerto não autoriza repetição');
}
ok(feedback.operationFeedback({code:'PT409',message:'fixture-conflict'},'Não foi possível salvar').includes('dados mudaram'),'J13 conflito estruturado');
ok(feedback.operationFeedback({code:'42501',message:'fixture-permission'},'Não foi possível salvar').includes('sessão está ativa'),'J13 autorização estruturada');
ok(feedback.presentErrorToast('Selecione o medicamento.')==='Selecione o medicamento.','J13 validação humana preservada');
const authored=feedback.operationFeedback('M02_COMPOUND_ACK','Não foi possível registrar',true);
ok(feedback.presentErrorToast(authored)===authored,'J13 feedback já humanizado não perde contexto');
for(const raw of ['{"private":"fixture"}','<html>fixture</html>','HTTP 502 fixture','c8f4a91e-5d72-40c9-9e29-489911f26cfa','Error: fixture\n    at privateFunction (file:1:1)']){
 ok(feedback.presentErrorToast(raw)!==raw,'J13 toast bruto reconhecível bloqueado');
}

ok(feedback.operationFeedback(new Error('Saldo mudou durante uma intenção pendente. Revise antes de continuar.'),'Não foi possível confirmar a dose').includes('Saldo mudou durante uma intenção pendente'),'J13 bloqueio legítimo mantém orientação de estoque');
ok(feedback.operationFeedback(new Error('Confira a unidade administrada.'),'Não foi possível confirmar a dose')==='Confira a unidade administrada.','J13 instrução de unidade preservada');
const collective=feedback.operationFeedback(new Error('fixture-private-prefix: o saldo não cobre todas as doses selecionadas.'),'Não foi possível conferir a seleção');
ok(collective.includes('saldo não cobre todas')&&!collective.includes('fixture-private-prefix'),'J05 conserva motivo comprovado do bloqueio sem copiar prefixo bruto');
const changed=feedback.operationFeedback(new Error('fixture-private-prefix: estoque ou unidade mudou. Confira individualmente.'),'Não foi possível conferir a seleção');
ok(changed.includes('estoque ou a unidade mudou')&&!changed.includes('fixture-private-prefix'),'J05 divergência conserva próxima ação');
for(const raw of ['M02_METADATA_SESSION_CHANGED','M02_COMPOUND_SESSION','M02_R5_ATOMIC_ACK']) {
 ok(feedback.isRemoteConfirmationPending(raw),'J08 perda de confirmação após envio');
 ok(!feedback.operationFeedback(raw,'Não foi possível confirmar').includes(raw),'J13 código não vaza');
}
for(const raw of ['OAuth error: access_token=synthetic-private','{"code":"server-secret"}','Failed to fetch','PT409']){
 const auth=feedback.authenticationFeedback(raw);
 ok(!auth.includes(raw)&&!auth.includes('registro')&&!auth.includes('sincronização'),'J13 autenticação não vaza payload nem usa copy de escrita clínica');
}
ok(feedback.authenticationFeedback('Invalid login credentials').includes('E-mail ou senha incorretos'),'J13 credencial inválida mantém orientação humana');
for(const p of ['app/saude/medicamentos/revisao-retroativa/page.tsx','components/saude/DormantRetroBatchReviewPage.tsx']){
 const source=read(p);
 ok(!source.includes('M62 · Histórico de doses'),'adendo: cabeçalho não expõe revisão interna');
 ok(source.includes('retroBatchResultNote(result.saved, result.failed)'),'adendo: resultado dependente de evidência');
}
for(const p of ['components/PendingDosesModal.tsx','components/saude/QuickDoseModal.tsx','components/saude/SOSDoseModal.tsx','app/hoje/page.tsx']){
 const source=read(p);
 ok(source.includes('operationFeedback('),'adendo: consumidor usa autoridade compartilhada');
 ok(!/(?:error|err|e)\s+instanceof\s+Error\s*\?\s*(?:error|err|e)\.message/.test(source),'adendo: sem exceção bruta nos consumidores alterados');
}
const authLink=read('lib/hooks/useAuthDeepLink.ts');
ok(authLink.includes('setCallbackError(authenticationFeedback(error))')&&!authLink.includes('encodeURIComponent(error.message)')&&!authLink.includes('encodeURIComponent(errorParam)'),'J13 retorno OAuth nativo sem detalhes em URL');
ok(read('app/login/page.tsx').includes('{error || callbackError}')&&read('app/auth/callback/page.tsx').includes('setErrorMsg(authenticationFeedback(error))'),'J13 retorno OAuth humano em APK e PWA');
const syncPresenter=load('lib/sync/error-presentation.ts');
for(const raw of ['M02_R5_ATOMIC_ACK','M02_R5_PREIMAGE_CAS','duplicate key value violates unique constraint fixture-private','fixture-private-payload']){
 const result=syncPresenter.presentSyncError(raw);
 ok(!result.title.includes(raw)&&!result.explanation.includes('fixture-private'),'J13 diagnóstico não repete payload de transporte');
}
const queue=read('hooks/useSyncQueue.ts');
ok(!queue.includes('addLog(error.message')&&!queue.includes('Erro ao processar fila: ${errorMessage}'),'J13 log visível não propaga exceção bruta');
ok(queue.includes('buildSyncFailureUpdate(nextRetryCount, errorMessage)'),'J13 diagnóstico não altera contrato de retry persistido');
ok(!read('components/SyncStatusIndicator.tsx').includes('title={syncRuntime.error'),'J13 indicador não expõe erro bruto no title');
const toastProvider=read('components/ToastProvider.tsx');
ok(toastProvider.includes('presentErrorToast(data.message ?? toast.message)'),'J13 atualização de toast também passa pela autoridade canônica');
const second={...first,manufacturer:'Fabricante B',notes:'Relato privado B'};
let twoLabs=checkins.upsertManufacturerCheckInM127(edited,second);
ok(checkins.readManufacturerCheckInsM127(twoLabs,'a-1').length===2,'D1 de laboratórios diferentes não se sobrescrevem');
twoLabs=checkins.upsertManufacturerCheckInM127(twoLabs,{...second,notes:'Relato B corrigido'});
ok(checkins.readManufacturerCheckInsM127(twoLabs,'a-1').length===2,'D1 do mesmo laboratório é idempotente');
ok(checkins.readManufacturerCheckInsM127(twoLabs,'a-1').some(i=>i.manufacturer==='Fabricante A'&&i.notes==='Relato privado A'),'relato anterior não reatribuído');
ok(checkins.readManufacturerCheckInsM127(twoLabs,'a-1').some(i=>i.manufacturer==='Fabricante B'&&i.notes==='Relato B corrigido'),'retificação não muda outro fabricante');
ok(checkins.readManufacturerCheckInsM127(twoLabs,'outra-aquisicao').length===0,'isolamento por aquisição');
const prescription=utility.mergeManufacturerAcquisitionEditM128('Nota médica','Nova nota médica',undefined);
ok(prescription==='Nova nota médica','editar somente receita mantém notas normais');
for(const name of [
 'app/saude/renovacao/editar/page.tsx',
 'app/saude/medicamentos/editar/page.tsx',
 'components/saude/ManufacturerExperiencePanelM127.tsx',
 'components/saude/MedicationManufacturerOverviewM128.tsx',
]) {
 const output=ts.transpileModule(read(name),{fileName:path.join(root,name),compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX},reportDiagnostics:true});
 ok((output.diagnostics||[]).every(i=>i.category!==ts.DiagnosticCategory.Error),`sintaxe TS/TSX ${name}`);
}
const form=read('app/saude/renovacao/editar/page.tsx');
ok(form.includes('setObservacoes(stripManufacturerMetadata(data.observacoes))'),'formulário não expõe marcadores internos');
ok(form.includes('mergeManufacturerAcquisitionEditM128(')&&form.includes('renovacao.observacoes,'),'salva mesclando dados do evento original');
ok(form.includes('Laboratório / fabricante da aquisição')&&form.includes('!somenteReceita'),'edição do fabricante apenas em aquisição');
ok(form.includes('data_aquisicao')||form.includes('Dados da aquisição original'),'controle de aquisição legado mantido');
const meds=read('app/saude/medicamentos/editar/page.tsx');
ok(meds.includes('MedicationManufacturerOverviewM128')&&meds.includes('medicationId={id}')&&meds.includes('userId={user.id}')&&meds.includes('personId={personId}'),'resumo por medicamento com escopo de pessoa e conta');
ok(meds.includes('Saldo atual, fabricantes, valores e dispensação pública'),'opção de fabricante localizável pelo usuário');
const overview=read('components/saude/MedicationManufacturerOverviewM128.tsx');
ok(overview.includes('db.renovacoes.where("medicamento_id")'),'consulta apenas eventos do medicamento');
ok(overview.includes('row.user_id === userId && row.person_id === personId'),'escopo real de conta e pessoa');
const projection=load('lib/medications/manufacturer-continuity.ts').projectManufacturerContinuity;
ok(overview.includes('projectManufacturerContinuity(med,owned,todayISO)')&&read('lib/medications/manufacturer-continuity.ts').includes('!isPrescriptionOnly(row)'),'receita pura não inventa fabricante');
const scope={id:'med',user_id:'owner',person_id:'person',laboratorio_etiqueta:'EMS'};
const acq=(id,day,manufacturer,extra={})=>Object.freeze({id,user_id:'owner',person_id:'person',medicamento_id:'med',tipo_aquisicao:'comprado',data_aquisicao:day,created_at:day+'T15:00:00Z',observacoes:utility.attachManufacturerMetadata('',{manufacturer}),...extra});
const previous=acq('a','2026-11-01','Medley'),latest=acq('b','2026-11-15','Eurofarma');
const mixed=Object.freeze([previous,latest,acq('foreign','2026-11-20','Cimed',{person_id:'other'}),acq('foreign-account','2026-11-20','Cimed',{user_id:'other'}),acq('foreign-med','2026-11-20','Cimed',{medicamento_id:'other'}),acq('future','2026-12-01','Cimed',{created_at:'2026-11-01T12:00:00Z'}),acq('rx','2026-11-30','Cimed',{tipo_aquisicao:undefined,data_aquisicao:undefined,created_at:'2026-11-30T12:00:00Z'})]);
const original=JSON.stringify(mixed);
const result=projection(scope,mixed,'2026-12-06','Cimed');
ok(result.acquisitions.length===2&&result.latestAcquisition.id==='b'&&result.latestManufacturer==='Eurofarma'&&result.label==='EMS'&&result.catalog==='Cimed','projeção distingue três autoridades e exclui eventos fora de escopo, receita e plano vencido');
ok(result.compactLabel==='Eurofarma'&&result.summary==='Últ. aquisição: Eurofarma'&&result.description.includes('não confirma início de uso'),'compra não prova uso');
const unknown=projection(scope,[previous,acq('c','2026-11-20',undefined)],'2026-12-06');
ok(projection({...scope,contexto_clinico_m1:{versao:1,regimes:[],revisoes:[],laboratorio_etiqueta_v26:'Novo fabricante'}},[],'2026-12-06').compactLabel==='Novo fabricante','declaração sincronizada prevalece sobre etiqueta legada');
ok(projection({...scope,contexto_clinico_m1:{versao:1,regimes:[],revisoes:[],laboratorio_etiqueta_v26:null}},[],'2026-12-06').compactLabel===null,'remoção explícita não ressuscita etiqueta legada');
ok(unknown.compactLabel===null&&unknown.latestManufacturer===null&&unknown.summary==='Últ. aquisição: não informado','última compra desconhecida não herda fabricante anterior');
ok(projection(scope,[],'2026-12-06').compactLabel==='EMS'&&projection(scope,[],'2026-12-06').summary==='Etiqueta: EMS','sem aquisição, etiqueta explicitamente identificada');
ok(JSON.stringify(mixed)===original,'projeção não grava histórico nem estoque');
const undated=acq('undated','2026-11-24','Cimed',{data_aquisicao:undefined,data:'2026-11-24'}),invalidDate=acq('invalid','2026-11-31','Teuto',{created_at:'2026-12-01T12:00:00Z'});
const uncertain=projection(scope,[previous,latest,undated,invalidDate],'2026-12-11');
ok(uncertain.latestAcquisition.id==='b'&&uncertain.latestManufacturer==='Eurofarma'&&uncertain.acquisitions.length===2,'LAB03 missing or invalid acquisition date cannot override proven latest acquisition');
ok(uncertain.unverifiedAcquisitions.length===2&&uncertain.unverifiedAcquisitions.includes(undated)&&uncertain.unverifiedAcquisitions.includes(invalidDate)&&uncertain.manufacturerHistory.length===2,'LAB03 uncertain legacy rows preserved separately and excluded from realized history');
ok(projection(scope,[undated],'2026-12-11').compactLabel==='EMS','LAB03 undated legacy entry cannot override explicitly declared label');
ok(overview.includes('facts.unverifiedAcquisitions.slice(0,unverifiedLimit)')&&overview.includes('Registros antigos a conferir'),'LAB03 older uncertain records remain accessible without a realized claim');
const historyRows=[acq('one','2026-11-03','Aché'),acq('two','2026-11-07','Ache'),acq('three','2026-11-06','Teuto'),acq('unknown-a','2026-11-02','Laboratório X'),acq('unknown-b','2026-11-01','Laboratório X'),acq('foreign-same','2026-11-20','Aché',{medicamento_id:'other'}),...mixed.filter(r=>r.id.startsWith('foreign')||r.id==='future'||r.id==='rx')];
const history=projection(scope,historyRows,'2026-12-11').manufacturerHistory;
ok(history[0].name==='Aché'&&history[0].count===2&&history[0].lastAcquisitionId==='two','AQ02 canonical aliases grouped, newest event first');
ok(history.find(x=>x.name==='Teuto').count===1&&!history.some(x=>x.name==='Cimed'),'LAB02 exact medication, person, account, event kind and planning');
ok(history.filter(x=>x.name==='Laboratório X').length===2,'unknown name alone does not prove identity');
const many=Array.from({length:120},(_,i)=>acq('volume-'+i,'2026-11-10','Laboratório '+i));
ok(projection(scope,many,'2026-12-11').manufacturerHistory.length===120,'history model has no arbitrary six-item truncation');
const nav=load('lib/medications/acquisition-continuation.ts');
const destination=new URL(nav.acquisitionAppearanceHref({medicationId:'med',acquisitionId:'two',origin:'/saude/medicamentos/detalhes?id=med',stockMode:'counted'}),'https://vault.local');
const receipt=new URL(destination.searchParams.get('return_to'),'https://vault.local');
ok(destination.searchParams.get('intent')==='posologia'&&destination.searchParams.get('acquisition_id')==='two'&&destination.searchParams.get('id')==='med'&&receipt.searchParams.get('stock_review')==='counted'&&receipt.searchParams.get('id')==='two','AQ03 appearance and retrospective review preserved in exact continuation');
ok(new URL(nav.acquisitionResultHref({acquisitionId:'a',origin:'//invalid.example'}),'https://vault.local').searchParams.get('receipt_origin')==='/saude/renovacao','external origin rejected');
const preview=(extra={})=>nav.acquisitionStockPreview({registered:10,received:5,mode:'add',initial:'',counted:'',unitKnown:true,...extra});
ok(preview().expected===15&&preview({mode:'counted',counted:'12'}).expected===12,'ST03 additive and counted representations never double count');
ok(preview({registered:null,initial:''}).expected===null&&preview({unitKnown:false}).expected===null&&preview({received:undefined}).expected===null,'unknown facts do not become stock');
ok(preview({registered:null,initial:'0'}).expected===5&&preview({mode:'counted',counted:'0'}).expected===0,'explicit zero remains distinct from missing quantity');
const receiptExpectation={id:'two',userId:'owner',personId:'person',medicationId:'med',date:'2026-11-07',quantity:4,kind:'comprado',manufacturer:'Ache',today:'2026-12-11'};
const verifiedReceipt={...historyRows[1],quantidade:4};
ok(nav.acquisitionReceiptReadback(verifiedReceipt,receiptExpectation).verified&&nav.acquisitionReceiptReadback(verifiedReceipt,receiptExpectation).manufacturerMatches,'AQ03 exact local receipt and canonical alias readback');
ok(!nav.acquisitionReceiptReadback({...verifiedReceipt,medicamento_id:'foreign'},receiptExpectation).verified&&!nav.acquisitionReceiptReadback({...verifiedReceipt,quantidade:8},receiptExpectation).verified,'AQ03 never routes an unrelated or inconsistent local receipt');
ok(nav.acquisitionReceiptReadback(verifiedReceipt,{...receiptExpectation,manufacturer:'Teuto'}).verified&&!nav.acquisitionReceiptReadback(verifiedReceipt,{...receiptExpectation,manufacturer:'Teuto'}).manufacturerMatches,'idempotently returned receipt cannot pretend requested manufacturer was recorded');
const baseAppearance=nav.acquisitionAppearanceDraft({formato:'capsula',cores:['#AABBCC','#112233'],laboratorio_etiqueta:'EMS'});
const visualCurrent={formato:'capsula',cores:['#AABBCC','#112233'],laboratorio_etiqueta:'EMS',estoque_quantidade:8,dosagem:'synthetic'};
const visualPatch=nav.acquisitionAppearancePatch(baseAppearance,{...baseAppearance,label:'Aché'},visualCurrent);
ok(JSON.stringify(visualPatch)===JSON.stringify({laboratorio_etiqueta:'Aché'}),'AQ03 label-only patch has no stock, treatment, format or prescription side effects');
ok(Object.keys(nav.acquisitionAppearancePatch(nav.acquisitionAppearanceDraft({}),nav.acquisitionAppearanceDraft({}),{})).length===0,'AQ03 UI defaults never become unrequested metadata');
ok(nav.acquisitionAppearanceReadback({...visualCurrent,contexto_clinico_m1:{versao:1,regimes:[],revisoes:[],laboratorio_etiqueta_v26:'Aché'}},visualPatch),'AQ03 readback uses canonical declaration, not legacy field');
assert.throws(()=>nav.acquisitionAppearancePatch(baseAppearance,{...baseAppearance,label:'Aché'},{...visualCurrent,laboratorio_etiqueta:'Teuto'}),/mudou/);checks++;
const appearanceEditor=read('app/saude/medicamentos/editar/page.tsx');
ok(appearanceEditor.includes('medicamentosRepository.update(id,activePersonId,patch,{expectedRevision:latest.updated_at??null})')&&appearanceEditor.includes('acquisitionAppearanceReadback(saved,patch)')&&appearanceEditor.includes('{!appearanceOnly&&<>'),'AQ03 existing editor saves only explicit appearance patch with revision guard and local readback');
const createPage=read('app/saude/renovacao/nova/page.tsx');
ok(createPage.includes('manufacturerProjection?.manufacturerHistory')&&createPage.indexOf('aria-label="Quantidade registrada"')<createPage.indexOf('aria-label="Conferência final do estoque"'),'AQ01/AQ02 use shared projection and final stock review');
ok(createPage.includes('acquisitionQuantityValidationSS7({mode:quantityMode,evidence:evidenceForMedication')&&createPage.includes('setQuantidadeAdicionar("");setPackageEvidence(null)'),'unconfirmed package representation cannot reuse a stale total');
const packageInput={mode:'packages',evidence:box,notes:packageEvidence.writePackageEvidenceSS7('',box),medicationId:box.medicationId,quantity:60,stockUnit:box.stockUnit};
ok(packageEvidence.acquisitionQuantityValidationSS7(packageInput)===undefined,'confirmed package total is accepted');
ok(Boolean(packageEvidence.acquisitionQuantityValidationSS7({...packageInput,evidence:null})),'stale total without scoped proof rejected');
ok(Boolean(packageEvidence.acquisitionQuantityValidationSS7({...packageInput,quantity:59})),'edited total invalidates proof');

ok(overview.includes('readManufacturerMetadata(row.observacoes)'),'identidade vem do evento histórico');
ok(overview.includes('savePreferredManufacturerV26')&&overview.includes('Preferência pessoal sincronizada')&&overview.includes('current?.synced&&canonical===legacy.value'),'preferência canônica com migração local após ACK');
ok(!overview.includes('updateMedicamento(')&&!overview.includes('estoque_quantidade ='),'painel não altera estoque ou cadastro clínico');
const panel=read('components/saude/ManufacturerExperiencePanelM127.tsx');
ok(panel.includes('historicalOtherLab')&&panel.includes('item.manufacturer'),'relatos antigos com laboratório anterior continuam visíveis');
const gate=read('scripts/test-v63-release-gate.mjs');
ok(gate.includes('scripts/test-vault-m128-manufacturer-edit.cjs'),'M128 integrado ao gate canônico');
const details=read('app/saude/renovacao/detalhes/page.tsx');
ok(!details.includes('useRenovacoes()'),'V313 mantém assinatura reativa específica');
console.log(`VAULT M128: ${checks} contratos de fabricantes, histórico, privacidade e regressão aprovados`);
