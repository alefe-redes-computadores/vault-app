'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const source=fs.readFileSync('lib/forms/civil-date-time.ts','utf8');
function load(text){
 const result=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(result.diagnostics.length,0);
 const m={exports:{}};new Function('module','exports',result.outputText)(m,m.exports);return m.exports;
}
// DC06: actual shared adapter, isolated synthetic browser ports (not Android).
const hapticSource=fs.readFileSync('lib/haptics.ts','utf8');
function loadHaptics(src,windowPort,navigatorPort){
 const result=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(result.diagnostics.length,0);
 const m={exports:{}};new Function('module','exports','window','navigator',result.outputText)(m,m.exports,windowPort,navigatorPort);return m.exports;
}
function hapticInvariants(src){
 const calls=[],nav={vibrate:(pattern)=>{calls.push(pattern);return true;}};
 const api=loadHaptics(src,{},nav),first=api.useHapticFeedback(),second=api.useHapticFeedback();
 assert.equal(first,second,'haptic hook identity must stay stable');
 assert.equal(first.trigger,api.triggerHaptic,'hook and standalone must use the same actuator');
 first.trigger('success');api.triggerHaptic('error');second.trigger();api.triggerHaptic('heavy');api.triggerHaptic('light');
 assert.deepEqual(calls,[[10,50,10],[30,50,30,50,30],10,[20,40,20,40,20],5],'one actuator invocation per explicit event and original patterns');
 loadHaptics(src,undefined,nav).triggerHaptic('success');assert.equal(calls.length,5,'SSR never invokes actuator');
 assert.doesNotThrow(()=>loadHaptics(src,{},{}).triggerHaptic());
 const denied=loadHaptics(src,{},{vibrate:()=>{throw Error('synthetic device restriction');}});
 assert.doesNotThrow(()=>denied.triggerHaptic('success'),'optional haptic failure cannot interrupt a durable operation');
}
hapticInvariants(hapticSource);
const hapticStableAnchor='return HAPTIC_FEEDBACK;';assert.equal(hapticSource.split(hapticStableAnchor).length,2);
assert.throws(()=>hapticInvariants(hapticSource.replace(hapticStableAnchor,'return { trigger: triggerHaptic };')),/haptic hook identity must stay stable/);
const hapticActuatorAnchor='navigator.vibrate(PATTERNS[pattern]);';assert.equal(hapticSource.split(hapticActuatorAnchor).length,2);
assert.throws(()=>hapticInvariants(hapticSource.replace(hapticActuatorAnchor,hapticActuatorAnchor+hapticActuatorAnchor)),/one actuator invocation per explicit event/);
console.log('XXIII-R6 DC06 actual common haptic actuator: stable hook identity, original patterns, unsupported/SSR/throwing ports and rejected duplicate/unstable mutations PASS; Android physical not inferred');

function invariants({isCivilDate,isCivilMinute,completeCivilDateTime,splitCivilDraft}){
 assert.equal(isCivilDate('2024-02-29'),true);assert.equal(isCivilDate('2025-02-29'),false);
 assert.equal(isCivilDate('1900-02-29'),false);assert.equal(isCivilDate('2000-02-29'),true);
 for(const day of ['','2026-04-31','2026-13-01','2026-00-01','0000-01-01','2026-1-01'])assert.equal(isCivilDate(day),false,day);
 for(const time of ['','15:','15:3','153','930','24:00','23:60','00:0','00:00:00'])assert.equal(isCivilMinute(time),false,time);
 assert.equal(completeCivilDateTime('2026-12-16',''),'','date-only never implies midnight');
 assert.equal(completeCivilDateTime('2026-12-16','00:00'),'2026-12-16T00:00');
 assert.equal(completeCivilDateTime('2026-12-16','15:30','2026-12-16T15:30','2026-12-16T16:00'),'2026-12-16T15:30');
 assert.equal(completeCivilDateTime('2026-12-16','16:00','2026-12-16T15:30','2026-12-16T16:00'),'2026-12-16T16:00');
 assert.equal(completeCivilDateTime('2026-12-16','15:29','2026-12-16T15:30','2026-12-16T16:00'),'');
 assert.equal(completeCivilDateTime('2026-12-16','16:01','2026-12-16T15:30','2026-12-16T16:00'),'');
 assert.equal(completeCivilDateTime('2026-12-16','15:30','2026-12-16T16:00','2026-12-16T15:00'),'');
 assert.equal(completeCivilDateTime('2026-12-16','15:30','invalid'),'');
 assert.deepEqual(splitCivilDraft('2026-12-16T15:'),{date:'2026-12-16',time:'15:'});
 assert.equal(completeCivilDateTime('2026-12-16','23:59',undefined,'2026-12-16'),'2026-12-16T23:59');
}
invariants(load(source));
const before='if (!isCivilDate(date) || !isCivilMinute(time)) return "";';
assert.equal(source.split(before).length,2,'mutation anchor');
const mutant=source.replace(before,'if (!time) time = "00:00"; '+before);
let rejected=false;try{invariants(load(mutant));}catch(e){assert.match(e.message,/date-only never implies midnight/);rejected=true;}
assert.equal(rejected,true,'negative control must fail');
console.log('XXIV DC19: civil date/time bounds, explicit midnight and rejected default-midnight mutation PASS');

const ds03=load(fs.readFileSync('lib/health-documents/similar-document-review.ts','utf8'));
const scope={userId:'synthetic-owner',personId:'synthetic-person'};
const draft={category_id:'saude',type:'receita',title:'Receita teste',metadata:{prescription_date:'2026-12-16'},entidade_tipo:'medicamento',entidade_id:'m1'};
const row={...draft,id:'d1',user_id:scope.userId,person_id:scope.personId,updated_at:'2026-12-16T00:00:00Z'};
function similarityInvariants(api){
 const rows=[row,{...row,id:'foreign-owner',user_id:'other'},{...row,id:'foreign-person',person_id:'other'},{...row,id:'foreign-vault',vault_id:'private'},{...row,id:'different-med',entidade_id:'m2'},{...row,id:'different-day',metadata:{prescription_date:'2026-12-17'}}];
 const hits=api.findSimilarDocuments(scope,draft,rows);
 assert.deepEqual(hits.map(x=>x.id),['d1'],'DS03 only same scope and evidence');
 const approval=api.documentSimilarityApproval(scope,draft,hits);
 api.assertDocumentSimilarityApproval(approval,scope,draft,rows);
 assert.throws(()=>api.assertDocumentSimilarityApproval(approval,scope,draft,[...rows,{...row,id:'concurrent'}]),/mudaram/);
 assert.throws(()=>api.assertDocumentSimilarityApproval(approval,scope,draft,[{...row,updated_at:'changed'}]),/mudaram/);
 assert.throws(()=>api.assertDocumentSimilarityApproval(approval,{...scope,userId:'other'},draft,rows),/mudaram/);
 assert.throws(()=>api.assertDocumentSimilarityApproval(approval,scope,{...draft,entidade_id:'different'},rows),/mudaram/);
 assert.equal(api.findSimilarDocuments(scope,{...draft,metadata:{}},rows).length,0,'no invented date or title-only match');
 const empty=api.documentSimilarityApproval(scope,draft,[]);
 assert.throws(()=>api.assertDocumentSimilarityApproval(empty,scope,draft,[row]),/mudaram/);
}
similarityInvariants(ds03);
const ds03src=fs.readFileSync('lib/health-documents/similar-document-review.ts','utf8');
const guard='row.user_id!==scope.userId||';
const ordinaryGuard=guard+'row.person_id!==scope.personId||row.type!==draft.type||';
assert.equal(ds03src.split(ordinaryGuard).length,2);
assert.throws(()=>similarityInvariants(load(ds03src.replace(ordinaryGuard,ordinaryGuard.replace(guard,'')))),/DS03 only same scope/);
console.log('XXIV DS03: scoped suggestions, stale review, concurrent insertion, and owner isolation mutation PASS');

// DS03: all six principal creation paths must pass their reviewed intent to
// the existing repository; this source trace complements (not replaces)
// mounted decision, concurrency and actual RX04 receipt tests.
for(const path of ['app/documentos/novo/page.tsx','app/saude/documentos/novo/page.tsx','app/saude/renovacao/nova-receita/page.tsx','app/saude/renovacao/editar/page.tsx','app/saude/medicamentos/novo/page.tsx','app/saude/medicamentos/editar/page.tsx']){
 const src=fs.readFileSync(path,'utf8');
 assert.match(src,/useSimilarDocumentReview\(/,path+' review');
 assert.match(src,/similarity\.review\(/,path+' explicit review');
 assert.match(src,/similarityApproval:reviewed\??\.approval/,path+' reviewed writer delegation');
 assert.match(src,/SimilarDocumentReviewSheet candidates=\{similarity\.candidates\}/,path+' common sheet');
 assert.match(src,/DocumentReviewCancelled/,path+' cancellation');
}
console.log('XXIV DS03 six principal creation routes traced; actual transaction and full flow certification separate');

const decimalSource=fs.readFileSync('lib/forms/decimal-draft.ts','utf8');
function decimalInvariants(api){
 const parse=api.parseNonnegativeDecimal;
 for(const [raw,value,display] of [['0',0,'0'],[' 0,00 ',0,'0'],['30',30,'30'],['01,50',1.5,'1,5'],['.5',.5,'0,5'],[',5',.5,'0,5'],['0.0000001',.0000001,'0,0000001'],['9007199254740991',9007199254740991,'9007199254740991']])assert.deepEqual(parse(raw),{state:'valid',value,display},raw);
 for(const raw of ['','  '])assert.deepEqual(parse(raw),{state:'empty'});
 for(const raw of ['1e2','0x20','1.234,56','1,234.56','1 000','1,','-1','+2','NaN','Infinity','9007199254740992','0.10000000000000001','0.'+'0'.repeat(350)+'1'])assert.equal(parse(raw).state,'invalid','ambiguous or inexact decimal must fail: '+raw);
}
decimalInvariants(load(decimalSource));
const decimalGuard='if(!/^(?:\\d+(?:[.,]\\d+)?|[.,]\\d+)$/.test(text))return {state:"invalid",reason:"syntax"};';
assert.equal(decimalSource.split(decimalGuard).length,2);
assert.throws(()=>decimalInvariants(load(decimalSource.replace(decimalGuard,'if(text==="1e2")return {state:"valid",value:100,display:"100"}; '+decimalGuard))),/ambiguous or inexact decimal must fail: 1e2/);
console.log('XXIV DC24 decimal state and precision, exponent mutation rejected');

const viewportSource=fs.readFileSync('lib/ui/modal-viewport.ts','utf8');
function viewportInvariants(api){
 const resolve=api.resolveModalViewport;
 assert.deepEqual(resolve({layoutHeight:800,visualHeight:176,offsetTop:40,scale:1}),{height:176,top:40,keyboardOpen:true},'short real viewport must remain short');
 assert.deepEqual(resolve({layoutHeight:800,visualHeight:400,offsetTop:40,scale:2}),{height:400,top:40,keyboardOpen:false},'zoom is not keyboard');
 assert.deepEqual(resolve({layoutHeight:360,visualHeight:360,scale:1}),{height:360,top:0,keyboardOpen:false});
}
viewportInvariants(load(viewportSource));
const vpGuard='Math.max(1,Math.floor(raw))';assert.equal(viewportSource.split(vpGuard).length,2);
assert.throws(()=>viewportInvariants(load(viewportSource.replace(vpGuard,'Math.max(240,Math.floor(raw))'))),/short real viewport must remain short/);
console.log('XXIV DC26 real viewport geometry and zoom/keyboard separation, clamp mutation rejected');

// DC04: the migrated surfaces must not reacquire independent Escape/scroll authority.
function oneModalConsumer(src){assert.match(src,/useModalGuard\(\{/,'shared modal authority required');assert.doesNotMatch(src,/useDialogGuard\(|document\.body\.style\.overflow\s*=|(?:window|document)\.addEventListener\(['"]keydown['"]|onKeyDown=\{event\s*=>\s*\{\s*if\s*\((?:size!==|event\.key\s*!==\s*["']Tab)/,'independent modal authority forbidden');}
for(const path of ["components/health-intelligence/HealthInsightExplanationSheet.tsx","components/vault-intelligence/HealthInsightSheet.tsx","components/vault-intelligence/VaultInsightSheet.tsx","components/DormantPendingDosesModal.tsx","components/saude/HealthAvatar.tsx","components/vault-intelligence/BrainV5DetailSheet.tsx","app/galeria/page.tsx"]){const src=fs.readFileSync(path,'utf8');oneModalConsumer(src);assert.throws(()=>oneModalConsumer(src.replace('useModalGuard({','useDialogGuard({')),/shared modal authority required/);}
console.log('XXIII-R5 DC04: seven migrated consumers, independent authority mutation rejected');

// Keep actual M54 behavior and mounted hit-testing mandatory.
const visualGuard=fs.readFileSync('hooks/useModalGuard.ts','utf8');
assert.match(visualGuard,/priorZ\+2/);assert.match(visualGuard,/visualLayer\.style\.zIndex=oldZ/);
assert.match(fs.readFileSync('components/ui/BottomSheet.tsx','utf8'),/dialogRef: sheetRef, layerRef, onClose/);

const galleryDraft={category_id:'pessoal',type:'outro',title:'Documento QA',metadata:{},attachments:[{name:'documento.pdf'}]};
const galleryRow={...galleryDraft,id:'gallery-one',user_id:scope.userId,person_id:scope.personId,updated_at:'revision-1'};
function gallerySimilarity(api){
 const rows=[galleryRow,{...galleryRow,id:'foreign',person_id:'other'},{...galleryRow,id:'other-name',attachments:[{name:'other.pdf'}]},{...galleryRow,id:'other-title',title:'Outro documento'}];
 const hits=api.findSimilarDocuments(scope,galleryDraft,rows);
 assert.deepEqual(hits.map(x=>[x.id,x.reason]),[['gallery-one','arquivo']],'gallery title and filename evidence only');
 assert.equal(api.findSimilarDocuments(scope,{...galleryDraft,attachments:[]},rows).length,0);
 const proof=api.documentSimilarityApproval(scope,galleryDraft,hits);
 api.assertDocumentSimilarityApproval(proof,scope,galleryDraft,rows);
 assert.throws(()=>api.assertDocumentSimilarityApproval(proof,scope,galleryDraft,[...rows,{...galleryRow,id:'new'}]),/mudaram/);
 assert.throws(()=>api.assertDocumentSimilarityApproval(proof,scope,{...galleryDraft,attachments:[{name:'another.pdf'}]},rows),/mudaram/);
}
gallerySimilarity(ds03);

// DS03 actual personal create form: derive both review and writer proposals
// from the candidate's real TSX, not a separately reconstructed shape.
function personalDocumentCreateParity(src){
 const file=ts.createSourceFile('document-create.tsx',src,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 let reviewDraftExpression,writerExpression,reviewCall,uploadCall,writerCall;
 function visit(node){
  if(ts.isVariableDeclaration(node)&&node.name.getText(file)==='reviewDraft')reviewDraftExpression=node.initializer;
  if(ts.isCallExpression(node)){
   const name=node.expression.getText(file);
   if(name==='similarity.review'){assert(!reviewCall);reviewCall=node;}
   if(name==='uploadFile'&&reviewCall&&!uploadCall)uploadCall=node;
   if(name==='createDocument'&&node.arguments[1]?.getText(file).includes('similarityApproval')){assert(!writerCall);writerCall=node;writerExpression=node.arguments[0];}
  }
  ts.forEachChild(node,visit);
 }
 visit(file);
 assert(reviewDraftExpression&&writerExpression&&reviewCall&&uploadCall&&writerCall,'actual personal create review/writer expressions must exist');
 assert.equal(reviewCall.arguments[0].getText(file),'reviewDraft');
 assert(reviewCall.pos<uploadCall.pos&&uploadCall.pos<writerCall.pos,'review before upload before durable write');
 const formData={...galleryDraft,title:galleryDraft.title,description:'Synthetic description',attachments:[{id:'qa-new',name:galleryDraft.attachments[0].name,url:'blob:qa'}]};
 const cleanMetadata={},vaultId=undefined,finalAttachments=[...formData.attachments];
 const reviewDraft=new Function('formData','cleanMetadata','vaultId','finalAttachments','return ('+reviewDraftExpression.getText(file)+')')(formData,cleanMetadata,vaultId,finalAttachments);
 const rows=[galleryRow,{...galleryRow,id:'foreign',person_id:'other'}];
 const hits=ds03.findSimilarDocuments(scope,reviewDraft,rows);
 assert.deepEqual(hits.map(x=>x.id),['gallery-one'],'personal create review keeps filename evidence');
 const approval=ds03.documentSimilarityApproval(scope,reviewDraft,hits);
 finalAttachments[0]={...finalAttachments[0],url:'https://example.invalid/synthetic.pdf'};
 const writer=new Function('formData','reviewDraft','finalAttachments','vaultId','cleanMetadata','return ('+writerExpression.getText(file)+')')(formData,reviewDraft,finalAttachments,vaultId,cleanMetadata);
 assert.equal(writer.attachments[0].url,'https://example.invalid/synthetic.pdf');
 ds03.assertDocumentSimilarityApproval(approval,scope,writer,rows);
 const empty=ds03.documentSimilarityApproval(scope,reviewDraft,[]);
 ds03.assertDocumentSimilarityApproval(empty,scope,writer,[]);
 assert.throws(()=>ds03.assertDocumentSimilarityApproval(empty,scope,writer,rows),/mudaram/,'late similar insertion remains blocked');
 assert.throws(()=>ds03.assertDocumentSimilarityApproval(approval,scope,{...writer,attachments:[{...writer.attachments[0],name:'different.pdf'}]},rows),/mudaram/,'changing reviewed filename remains blocked');
}
const personalCreateSource=fs.readFileSync('app/documentos/novo/page.tsx','utf8');
personalDocumentCreateParity(personalCreateSource);
const personalReviewAnchor='vault_id:vaultId,attachments:finalAttachments};';
assert.equal(personalCreateSource.split(personalReviewAnchor).length,2);
assert.throws(()=>personalDocumentCreateParity(personalCreateSource.replace(personalReviewAnchor,'vault_id:vaultId};')),/personal create review keeps filename evidence/);
console.log('XXIII-R6 DS03 actual personal create proposal/writer parity, upload URL transition, late candidate and missing filename mutant PASS');
const fileEvidence='&&sameFile&&';
assert.equal(ds03src.split(fileEvidence).length,2);
assert.throws(()=>gallerySimilarity(load(ds03src.replace(fileEvidence,'&&'))),/gallery title and filename evidence only/);
const galleryUpload=fs.readFileSync('components/UploadGaleriaModal.tsx','utf8');
assert(galleryUpload.indexOf('await similarity.review(')<galleryUpload.indexOf('await uploadGalleryAttachment('));
assert.match(galleryUpload,/reviewed\?\.assertCurrent\(\)/);
assert.equal((galleryUpload.match(/\},reviewed\?\.approval,attempt\.journal\)/g)||[]).length,2);
const dbSource=fs.readFileSync('lib/db/index.ts','utf8');
const legacyAdd=dbSource.slice(dbSource.indexOf('export async function safeAddDocument('),dbSource.indexOf('export async function safeUpdateDocument('));
assert.match(legacyAdd,/documentsRepository\.create\(\{\.\.\.input,\.\.\.\(galleryUpload\?\{id:galleryUpload\.id\}:\{\}\)\},\{expectedUserId:user_id,requireSimilarityReview:true,similarityApproval,galleryUpload\}\)/);
assert.doesNotMatch(legacyAdd,/db\.documents\.add/);
console.log('XXIII-R5 DS03 gallery filename evidence, scope, stale decision, and canonical writer trace PASS');

// DC04: default layer CSS must not override guard-assigned inline stacking.
const modalCss=fs.readFileSync('app/globals.css','utf8');
function modalStackCss(css){const block=css.match(/\.vault-modal-layer\s*\{([^}]+)\}/)?.[1]??'';assert.match(block,/z-index:\s*100\s*;/,'canonical default stacking must remain overridable');}
modalStackCss(modalCss);
assert.throws(()=>modalStackCss(modalCss.replace('z-index: 100;','z-index: 100 !important;')),/canonical default stacking must remain overridable/);

// The exact same file/scope attempt keeps its transport identity after stale review.
assert.match(galleryUpload,/attempt\.owner!==user\.id\|\|attempt\.person!==personId\|\|attempt\.folder!==categoria\|\|attempt\.file!==file\|\|attempt\.thumbnail!==thumbnailFile/);
assert.match(galleryUpload,/if\(!attempt\.url\)/);
const galleryTransport=fs.readFileSync('lib/supabase/storage.ts','utf8').split('export async function uploadGalleryAttachment(')[1];
assert.match(galleryTransport,/bucket\.download\(filePath\)/);
assert.match(galleryTransport,/expected\.every\(\(v,i\)=>v===observed\[i\]\)/);
assert.doesNotMatch(galleryTransport,/\.remove\(|upsert:true/);

 // DS03/LF: gallery records and their intent share a transaction, and read results are account/person scoped.
 const legacyClinical=dbSource.slice(dbSource.indexOf('export async function safeAddAnexoClinico('),dbSource.indexOf('export async function safeUpdateAnexoClinico('));
 assert.match(legacyClinical,/requireLocalFirstUserId\(\)/);
 assert.match(legacyClinical,/db\.transaction\("rw",\[db\.persons,db\.anexos_clinicos,db\.documents,db\.syncQueue,\.\.\.\(galleryUpload\?\[db\.table\("vital_drafts"\)\]:\[\]\)\]/);
 assert.match(legacyClinical,/await enfileirarOperacao\("anexos_clinicos","add",full,\{dispatchSync:false\}\)/);
 assert(legacyClinical.indexOf('await enfileirarOperacao(')<legacyClinical.indexOf('solicitarProcessamentoSync();'));
 assert.match(galleryUpload,/nome: titulo\.trim\(\)/);
 const galleryRead=fs.readFileSync('hooks/useGaleria.ts','utf8');
 assert.equal((galleryRead.match(/filter\(row=>row\.user_id===ownerId\)/g)||[]).length,3);
 assert.match(galleryRead,/result\.ownerId===ownerId&&result\.personId===activePersonId/);
 assert.match(galleryRead,/thumbnail_url: att\.thumbnail_url/);
 console.log('XXIII-R5 clinical gallery record/outbox + owner-scoped read trace PASS');

 // Execute the actual extracted local writer and actual ordinary queue against
 // synthetic IndexedDB. No network, clinical data, or production database.
 async function galleryClinicalTransaction(){
  require('fake-indexeddb/auto');
  const Dexie=require('dexie').default,{randomUUID}=require('node:crypto');
  const database=new Dexie('qa-xxiv-gallery-'+process.pid);
  database.version(1).stores({persons:'id',anexos_clinicos:'id,person_id,user_id',documents:'id,person_id,user_id',medicamentos:'id',syncQueue:'id,chave',vital_drafts:'id,user_id,person_id,[user_id+person_id],expires_at'});
  let owner='qa-owner',dispatches=0,failQueue=false;
  const windowPort={__isCloudUpdate:false,dispatchEvent(){dispatches++;}};
  const compile=text=>ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  const queueMod={exports:{}},q=compile(fs.readFileSync('lib/sync/enfileirarOperacao.ts','utf8'));
  assert.equal(q.diagnostics.length,0);
  new Function('module','exports','require','window',q.outputText)(queueMod,queueMod.exports,name=>{
    if(name==='@/lib/db')return {db:database};
    if(name==='@/lib/dose-premium/atomic-envelope')return {};
    throw Error('unexpected queue port '+name);
  },windowPort);
  const journalSource=fs.readFileSync('lib/health-documents/gallery-upload-journal.ts','utf8');
  const makeJournal=()=>{
   const compiled=compile(journalSource),unit={exports:{}};
   assert.equal(compiled.diagnostics.length,0);
   new Function('module','exports','require',compiled.outputText)(unit,unit.exports,name=>{
    if(name==='dexie')return {default:Dexie};
    if(name==='@/lib/db')return {db:database};
    if(name==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:{id:owner}},error:null})};
    if(name==='@/lib/a11/storage-compat')return load(fs.readFileSync('lib/a11/storage-compat.ts','utf8'));
    throw Error('unexpected journal port '+name);
   });return unit.exports;
  };
  const writer=compile(legacyClinical),mod={exports:{}};
  assert.equal(writer.diagnostics.length,0);
  new Function('module','exports','require','db','nowIso','generateId',writer.outputText)(mod,mod.exports,name=>{
    if(name==='@/lib/supabase/local-auth')return {requireLocalFirstUserId:async()=>owner};
    if(name==='@/lib/health-documents/similar-document-review')return ds03;
    if(name==='@/lib/health-documents/gallery-upload-journal')return makeJournal();
    if(name==='@/lib/sync/enfileirarOperacao')return {...queueMod.exports,enfileirarOperacao:async(...args)=>{if(failQueue)throw Error('synthetic queue quota');return queueMod.exports.enfileirarOperacao(...args);}};
    throw Error('unexpected writer port '+name);
  },database,()=>new Date().toISOString(),randomUUID);
  const save=mod.exports.safeAddAnexoClinico;
  try{
    await database.persons.bulkAdd([{id:'p',user_id:'qa-owner'},{id:'other-p',user_id:'other'}]);
    const draft={user_id:'qa-owner',person_id:'p',nome:'QA document',tipo:'QA category',url:'https://example.invalid/qa.pdf'};
    const id=await save(draft),record=await database.anexos_clinicos.get(id),intent=await database.syncQueue.where('chave').equals('anexos_clinicos:'+id).first();
    assert(record&&intent);assert.equal(record.synced,false);assert.equal(intent.payload.nome,draft.nome);
    assert.equal(intent.payload.person_id,'p');assert.equal(intent.operation,'add');assert.equal(dispatches,1);
    await assert.rejects(save({...draft,person_id:'other-p'}),/fora da conta/);
    owner='other';await assert.rejects(save(draft),/fora da conta/);owner='qa-owner';
    await assert.rejects(save({...draft,nome:''}),/Confira o título/);
    await assert.rejects(save(draft),/mudaram/);
    const reviewDraft={category_id:'saude',type:'outro',title:draft.nome,metadata:{},clinicalGalleryFileKind:'pdf'};
    const reviewScope={userId:'qa-owner',personId:'p'};
    const proof=ds03.documentSimilarityApproval(reviewScope,reviewDraft,ds03.findClinicalGalleryCandidates(reviewScope,reviewDraft,[],[record]));
    failQueue=true;await assert.rejects(save(draft,proof),/synthetic queue quota/);failQueue=false;
    windowPort.__isCloudUpdate=true;await assert.rejects(save(draft,proof),/atualização dos documentos/);windowPort.__isCloudUpdate=false;
    await database.anexos_clinicos.update(id,{updated_at:'new-revision'});
    await assert.rejects(save(draft,proof),/mudaram/);
    assert.equal(await database.anexos_clinicos.count(),1,'all invalid and unstaged writes roll back');
    assert.equal(await database.syncQueue.count(),1,'one corresponding durable intent only');
    assert.equal(dispatches,1,'no dispatch on rejected writes');
    const originalOrigin=process.env.NEXT_PUBLIC_SUPABASE_URL;
    try{
     process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.invalid';
     owner='10000000-0000-4000-8000-000000000001';
     await database.persons.bulkAdd([{id:'gallery-p',user_id:owner},{id:'gallery-p2',user_id:owner}]);
     const gs={userId:owner,personId:'gallery-p'},file=new File(['synthetic bytes'],'sample.pdf',{type:'application/pdf'});
     let active=true;const guard=()=>{if(!active)throw Error('stale form');};
     const a=makeJournal(),first=await a.prepareGalleryUpload(gs,'saude',file,guard);
     const [resumed,concurrent]=await Promise.all([makeJournal().prepareGalleryUpload(gs,'saude',new File(['synthetic bytes'],'sample.pdf',{type:'application/pdf'}),guard),makeJournal().prepareGalleryUpload(gs,'saude',file,guard)]);
     assert.deepEqual(resumed,first);assert.deepEqual(concurrent,first,'same scope and exact bytes converge');
     const checkpoint=await database.table('vital_drafts').get(first.key);
     assert(!JSON.stringify(checkpoint).includes('synthetic bytes')&&!JSON.stringify(checkpoint).includes('sample.pdf'),'no raw bytes or filename in journal');
     const other=await a.prepareGalleryUpload({...gs,personId:'gallery-p2'},'saude',file,guard);
     assert.notEqual(other.id,first.id);
     const altered=await a.prepareGalleryUpload(gs,'saude',new File(['different bytes'],'sample.pdf',{type:'application/pdf'}),guard);
     assert.notEqual(altered.id,first.id);
     assert.equal(await a.countPendingGalleryUploads(gs,'saude'),2);
     assert.equal(await a.countPendingGalleryUploads({...gs,personId:'gallery-p2'},'saude'),1);
     assert.equal(await a.countPendingGalleryUploads(gs,'pessoal'),0);
     active=false;await assert.rejects(a.prepareGalleryUpload(gs,'saude',file,guard),/stale form/);active=true;
     owner='other';await assert.rejects(a.prepareGalleryUpload(gs,'saude',file,guard),/retomar/);
     await assert.rejects(a.countPendingGalleryUploads(gs,'saude'),/retomar/);owner=gs.userId;
     const url='https://example.invalid/storage/v1/object/public/vault-attachments/'+checkpoint.primary_path;
     const gd={user_id:owner,person_id:gs.personId,nome:'Recovered QA',tipo:'Recovered QA',url};
     await assert.rejects(a.consumeGalleryUpload(first,gs,'saude',first.id,url),/retomar/);
     await assert.rejects(database.transaction('rw',[database.anexos_clinicos,database.syncQueue,database.table('vital_drafts')],()=>a.consumeGalleryUpload(first,gs,'saude',first.id,url)),/retomar/);
     await assert.rejects(database.transaction('rw',[database.anexos_clinicos,database.syncQueue,database.table('vital_drafts')],async()=>{await database.anexos_clinicos.add({...gd,id:first.id,synced:false});await a.consumeGalleryUpload(first,gs,'saude',first.id,url);}),/retomar/);
     assert.equal(await database.anexos_clinicos.get(first.id),undefined,'record without intent cannot consume');
     const wrongQueue={id:randomUUID(),chave:'anexos_clinicos:'+first.id,table:'anexos_clinicos',operation:'add',payload:{...gd,id:first.id,user_id:'foreign'}};
     await database.syncQueue.add(wrongQueue);
     await assert.rejects(save(gd,undefined,first),/envio existente/);
     assert.deepEqual(await database.syncQueue.get(wrongQueue.id),wrongQueue,'orphan intent untouched');
     await assert.rejects(queueMod.exports.enfileirarOperacao('anexos_clinicos','add',{...gd,id:first.id},{dispatchSync:false}),/contexto conflitante/);
     await database.syncQueue.delete(wrongQueue.id);
     await assert.rejects(save({...gd,url:url.replace(first.id,other.id)},undefined,first),/retomar/);
     await assert.rejects(save({...gd,person_id:'gallery-p2'},undefined,first),/retomar/);
     failQueue=true;await assert.rejects(save(gd,undefined,first),/synthetic queue quota/);failQueue=false;
     assert(await database.table('vital_drafts').get(first.key),'failed local commit retains pending identity');
     assert.equal(await database.anexos_clinicos.get(first.id),undefined);
     const saved=await save(gd,undefined,first);
     assert.equal(saved,first.id);assert(await database.anexos_clinicos.get(saved));assert.equal(await database.table('vital_drafts').get(first.key),undefined);
     assert(await database.syncQueue.where('chave').equals('anexos_clinicos:'+saved).first());
     await assert.rejects(save(gd,undefined,first));
     assert.equal(await database.anexos_clinicos.count(),2,'no second record from consumed journal');
     assert(await database.table('vital_drafts').get(other.key));assert(await database.table('vital_drafts').get(altered.key));
     assert.equal(await a.countPendingGalleryUploads(gs,'saude'),1,'consumed intent disappears from the current scoped summary');
     console.log('XXIII-R5 actual durable gallery journal + clinical writer: resume, scope, exact bytes, rollback and consumption PASS');
     // Extract and execute the real personal document create method; unrelated
     // notification and prescription ports are explicitly isolated.
     const source=fs.readFileSync('lib/repositories/documents.ts','utf8');
     const start=source.indexOf('  async create('),end=source.indexOf('  // ==========================================================\n  // UPDATE',start);
     assert(start>=0&&end>start);
     const createSource='module.exports={'+source.slice(start,end)+'};';
     const compiled=compile(createSource),unit={exports:{}};
     assert.equal(compiled.diagnostics.length,0);
     const no=()=>{throw Error('unexpected prescription path');};
     const deps={
      db:database,requirePersonId:id=>{assert(id);return id;},getAuthenticatedUserId:async()=>owner,
      normalizeOptionalId:v=>v||undefined,normalizeOptionalText:v=>v||undefined,
      validateGlobalRelations:async()=>{},validateHealthEntityReference:no,generateId:randomUUID,
      planClinicalAttachmentNames:load(fs.readFileSync('lib/health-documents/attachment-presentation-names.ts','utf8')).planClinicalAttachmentNames,
      isMedicationPrescription:()=>false,prepareMacro02ClinicalWrite:no,RESIDUAL_TABLES:[],
      assertDocumentSimilarityApproval:ds03.assertDocumentSimilarityApproval,findSimilarDocuments:ds03.findSimilarDocuments,DOCUMENT_REVIEW_CHANGED:ds03.DOCUMENT_REVIEW_CHANGED,
      enfileirarOperacao:async(...args)=>{if(failQueue)throw Error('synthetic queue quota');return queueMod.exports.enfileirarOperacao(...args);},
      runMacro02ResidualWrite:no,buildMedicationFromPrescription:no,solicitarProcessamentoSync:queueMod.exports.solicitarProcessamentoSync,
      reconcileDocumentExpiryNotification:async()=>{},
     };
     new Function('module','exports','require',...Object.keys(deps),compiled.outputText)(unit,unit.exports,name=>{
      if(name==='@/lib/health-documents/gallery-upload-journal')return makeJournal();
      throw Error('unexpected personal writer port '+name);
     },...Object.values(deps));
     const personal=await a.prepareGalleryUpload(gs,'pessoal',file,guard),personalCheckpoint=await database.table('vital_drafts').get(personal.key);
     const personalUrl='https://example.invalid/storage/v1/object/public/vault-attachments/'+personalCheckpoint.primary_path;
     const personalDraft={id:personal.id,person_id:gs.personId,category_id:'pessoal',type:'outro',title:'Personal QA',metadata:{},attachments:[{id:personal.id,url:personalUrl,name:file.name,type:'pdf',uploaded_at:new Date().toISOString()}],is_favorite:false};
     const opts={expectedUserId:owner,requireSimilarityReview:true,galleryUpload:personal};
     const create=unit.exports.create;
     await assert.rejects(create({...personalDraft,attachments:[{...personalDraft.attachments[0],id:other.id}]},opts),/contexto/);
     failQueue=true;await assert.rejects(create(personalDraft,opts),/synthetic queue quota/);failQueue=false;
     assert(await database.table('vital_drafts').get(personal.key));assert.equal(await database.documents.get(personal.id),undefined);
     const personalId=await create(personalDraft,opts);assert.equal(personalId,personal.id);
     assert.equal(await database.table('vital_drafts').get(personal.key),undefined);
     assert.equal((await database.documents.get(personalId)).attachments[0].url,personalUrl);
     assert(await database.syncQueue.where('chave').equals('documents:'+personalId).first());
     await assert.rejects(create(personalDraft,opts));
     assert.equal(await database.documents.count(),1);
     console.log('XXIII-R5 actual personal repository create + journal + ordinary queue: receipt identity and rollback PASS');
    }finally{if(originalOrigin===undefined)delete process.env.NEXT_PUBLIC_SUPABASE_URL;else process.env.NEXT_PUBLIC_SUPABASE_URL=originalOrigin;}
  }finally{database.close();await database.delete();}
  console.log('XXIII-R5 actual clinical gallery writer + real ordinary queue + IndexedDB rollback PASS');
 }
 // Exercise the actual read hook's stale result guard with retained query values.
 async function galleryReadScope(){
  let owner='qa-owner',person='p',index=0,retained=[],queries=[];
  const rows={documents:[{id:'d1',user_id:'qa-owner',person_id:'p',title:'QA',category_id:'pessoal',type:'outro',attachments:[{url:'https://example.invalid/qa.pdf',thumbnail_url:'https://example.invalid/thumb.jpg',type:'pdf'}],created_at:'2026-12-16'},{id:'foreign',user_id:'other',person_id:'p',attachments:[{url:'https://example.invalid/foreign.pdf'}]}],anexos_clinicos:[],renovacoes:[]};
  const db=Object.fromEntries(Object.entries(rows).map(([key,records])=>[key,{where(){return {equals(value){return {filter(fn){return {toArray:async()=>records.filter(x=>x.person_id===value&&fn(x))};}};}};}}]));
  const source=fs.readFileSync('hooks/useGaleria.ts','utf8');
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert.equal(compiled.diagnostics.length,0);
  const mod={exports:{}};
  new Function('module','exports','require',compiled.outputText)(mod,mod.exports,name=>{
   if(name==='react')return {useMemo:fn=>fn()};
   if(name==='dexie-react-hooks')return {useLiveQuery:fn=>{queries.push(fn);return retained[index++];}};
   if(name==='@/lib/db')return {db};
   if(name==='./useActivePersonId')return {useActivePersonId:()=>({activePersonId:person})};
   if(name==='./useAuth')return {useAuth:()=>({user:owner?{id:owner}:null})};
   throw Error('unexpected gallery read port '+name);
  });
  const render=()=>{index=0;queries=[];return mod.exports.useGaleria();};
  assert.equal(render().isLoading,true);retained=await Promise.all(queries.map(fn=>fn()));
  let result=render();assert.equal(result.items.length,1);assert.equal(result.items[0].thumbnail_url,'https://example.invalid/thumb.jpg');
  owner='other';result=render();assert.equal(result.items.length,0,'retained previous account cannot render');assert.equal(result.isLoading,true);
  owner='qa-owner';person='different';result=render();assert.equal(result.items.length,0,'retained previous person cannot render');
  owner=null;result=render();assert.equal(result.items.length,0,'logout hides retained records');
  console.log('XXIII-R5 actual gallery read hook: account/person switch, foreign record and thumbnail PASS');
 }
 (async()=>{await galleryClinicalTransaction();await galleryReadScope();})().catch(error=>{console.error(error);process.exitCode=1;});

 // Clinical Gallery: weak evidence across canonical and legacy representations.
 const clinicalDraft={category_id:'saude',type:'outro',title:'Exame QA',metadata:{},clinicalGalleryFileKind:'pdf'};
 const clinicalDoc={id:'same',user_id:scope.userId,person_id:scope.personId,category_id:'saude',type:'laudo',title:'Exame QA',metadata:{},attachments:[{id:'a',url:'https://example.invalid/qa.pdf',type:'pdf'}],updated_at:'v1'};
 const clinicalLegacy={id:'same',user_id:scope.userId,person_id:scope.personId,nome:'Exame QA',url:'https://example.invalid/legacy.pdf',updated_at:'v1'};
 function clinicalGallerySimilarity(api){
  const docs=[clinicalDoc,{...clinicalDoc,id:'foreign',user_id:'foreign'},{...clinicalDoc,id:'vault',vault_id:'other'},{...clinicalDoc,id:'image',attachments:[{url:'https://example.invalid/qa.png',type:'image'}]}];
  const legacy=[clinicalLegacy,{...clinicalLegacy,id:'foreign',person_id:'other'},{...clinicalLegacy,id:'foreign-owner',user_id:'other'},{...clinicalLegacy,id:'unknown',url:'https://example.invalid/file.bin'}];
  const hits=api.findClinicalGalleryCandidates(scope,clinicalDraft,docs,legacy);
  assert.deepEqual(hits.map(x=>[x.id,x.reason,x.date]),[['anexo:same','titulo_formato',''],['document:same','titulo_formato','']]);
  const proof=api.documentSimilarityApproval(scope,clinicalDraft,hits);
  api.assertClinicalGalleryApproval(proof,scope,clinicalDraft,docs,legacy);
  assert.throws(()=>api.assertClinicalGalleryApproval(undefined,scope,clinicalDraft,docs,legacy),/mudaram/);
  assert.throws(()=>api.assertClinicalGalleryApproval(proof,scope,clinicalDraft,docs,[...legacy,{...clinicalLegacy,id:'new'}]),/mudaram/);
  assert.throws(()=>api.assertClinicalGalleryApproval(proof,scope,{...clinicalDraft,clinicalGalleryFileKind:'image'},docs,legacy),/mudaram/);
  assert.equal(api.findClinicalGalleryCandidates(scope,{...clinicalDraft,clinicalGalleryFileKind:undefined},docs,legacy).length,0);
 }
 clinicalGallerySimilarity(ds03);
 for(const suffix of ['row.category_id!=="saude"||row.vault_id||','row.vault_id||normalize(label)!==title||']){
  const anchor=guard+'row.person_id!==scope.personId||'+suffix;
  assert.equal(ds03src.split(anchor).length,2,'unique clinical owner mutation anchor');
  assert.throws(()=>clinicalGallerySimilarity(load(ds03src.replace(anchor,anchor.replace(guard,'')))),/Expected values to be strictly deep-equal/);
 }
 console.log('XXIII-R5 DS03 clinical gallery cross-source review, stale approval and both owner mutations PASS');

 // Gallery scope transition resets selected bytes, not just the read list.
 assert.match(galleryUpload,/useLayoutEffect\(\(\)=>\{[\s\S]*?uploadAttempt\.current=null;[\s\S]*?setFile\(null\);setThumbnailFile\(null\);setPreview\(null\);[\s\S]*?\},\[user\?\.id,isOpen\]\)/);
 assert.match(galleryUpload,/usePersons\(\)\.filter\(\(person\):person is Person & \{id:string\}=>Boolean\(user\?\.id\)&&person\.user_id===user\?\.id&&typeof person\.id==="string"&&person\.id\.trim\(\)\.length>0\)/);
 assert.match(galleryUpload,/<Input label="Dê um título curto" required/);
 assert.match(galleryUpload,/aria-label="Remover arquivo selecionado"/);
 assert.match(galleryUpload,/aria-busy=\{isUploading\}/);

 assert.match(galleryUpload,/const selection=fileSelection\.current;[\s\S]*?assertCurrent=\(\)=>\{if\(selection!==fileSelection\.current\)throw new DocumentReviewCancelled\(\)/);
 assert.match(galleryUpload,/if\(selection!==fileSelection\.current\)return;\s*showToast\("Arquivo salvo com sucesso!"/);

 // No new storage transport or source of clinical authority.
 assert(galleryUpload.indexOf('await similarity.review(')<galleryUpload.indexOf('await prepareGalleryUpload('));
 assert(galleryUpload.indexOf('await prepareGalleryUpload(')<galleryUpload.indexOf('await uploadGalleryAttachment('));
 const documentWriter=fs.readFileSync('lib/repositories/documents.ts','utf8');
 assert.match(documentWriter,/\.\.\.\(galleryUpload\?\[db\.table\("vital_drafts"\)\]:\[\]\)/);
 assert.match(documentWriter,/galleryJournal\.consumeGalleryUpload\(galleryUpload,\{userId,personId\},"pessoal",docId,document\.attachments\[0\]\.url\)/);
 assert.match(legacyClinical,/journal\.consumeGalleryUpload\(galleryUpload,\{userId,personId\},"saude",id,full\.url\)/);

 // LF02/DC29: real shared hooks, no redundant IndexedDB queries under a ready
 // authenticated provider; independent fallback remains owner/person fenced.
 async function personDirectoryContracts(){
  let owner='u1',directory=null,retained,query,reads=0;
  const rows=[{id:'p1',user_id:'u1',name:'QA 1'},{id:'p2',user_id:'u2',name:'QA 2'}];
  const db={persons:{where(){return {equals(id){return {toArray:async()=>{reads++;return rows.filter(row=>row.user_id===id);}};}};},get:async id=>{reads++;return rows.find(row=>row.id===id);}}};
  const compiled=ts.transpileModule(fs.readFileSync('hooks/usePersons.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  assert.equal(compiled.diagnostics.length,0);
  const unit={exports:{}};
  new Function('module','exports','require',compiled.outputText)(unit,unit.exports,name=>{
   if(name==='dexie-react-hooks')return {useLiveQuery:fn=>{query=fn;return retained;}};
   if(name==='@/lib/db')return {db};
   if(name==='@/hooks/useAuth')return {useAuth:()=>({user:owner?{id:owner}:null})};
   if(name==='@/contexts/PersonDirectoryContext')return {usePersonDirectory:()=>directory};
   throw Error('unexpected person directory port '+name);
  });
  const {usePersons,usePerson}=unit.exports;
  assert.deepEqual(usePersons(),[]);retained=await query();assert.deepEqual(usePersons().map(p=>p.id),['p1']);
  owner='u2';assert.deepEqual(usePersons(),[],'retained account list hidden immediately');
  retained=await query();assert.deepEqual(usePersons().map(p=>p.id),['p2']);
  retained=undefined;assert.equal(usePerson('p2'),undefined);retained=await query();assert.equal(usePerson('p2').id,'p2');
  assert.equal(usePerson('p1'),undefined,'retained old ID hidden immediately');owner='u1';assert.equal(usePerson('p2'),undefined);
  directory={ownerId:'u1',ready:true,persons:[rows[0]]};retained=undefined;reads=0;
  for(let i=0;i<20;i++){assert.equal(usePersons()[0].id,'p1');await query();assert.equal(usePerson('p1').id,'p1');await query();}
  assert.equal(reads,0,'40 shared consumers perform no redundant collection or detail reads');
  owner='u2';assert.deepEqual(usePersons(),[]);assert.equal(usePerson('p1'),undefined);
  directory={ownerId:'u2',ready:false,persons:[rows[0]]};assert.deepEqual(usePersons(),[]);assert.equal(usePerson('p2'),undefined);
  owner=null;assert.deepEqual(usePersons(),[]);
  console.log('XXIII-R5 LF02/DC29 actual person hooks: scoped shared directory, 40 reads avoided, cold fallback and stale ID rejection PASS');
 }
 personDirectoryContracts().catch(error=>{console.error(error);process.exitCode=1;});
 const personProvider=fs.readFileSync('contexts/PersonContext.tsx','utf8');
 assert.match(personProvider,/selection&&selection.ownerId===ownerId&&selection.lease===selectionLease\?selection.id:null/);
 assert.match(personProvider,/personResult\.userId===ownerId&&personResult\.lease===selectionLease/);
 assert.match(personProvider,/<PersonDirectoryContext.Provider value=\{directory\}>/);
 assert.match(personProvider,/const accent=persons.find\(person=>person.id===activePersonId\)\?\.color/);
 assert.doesNotMatch(personProvider,/await applyPersonColor/);
 const galleryPage=fs.readFileSync('app/galeria/page.tsx','utf8');
 assert.match(galleryPage,/GaleriaContent key=\{JSON.stringify\(\[user\?\.id\?\?null,activePersonId\]\)\}/);
 assert.match(galleryPage,/item\.url===viewingItem\.url/);
 assert.match(galleryPage,/\(!viewingItem\|\|currentViewingItem\)&&<AnimatePresence>/);
 assert.match(galleryPage,/if\(!isCivilDate\(value\)\)return null/);
 assert.match(galleryPage,/dateKey:Number.MIN_SAFE_INTEGER,items:\[item\]/);
 assert.match(galleryRead,/attachmentCounts.get\(att.id\)===1/);

// LF07/DS03: exact clinical attachment add ACK and transactional finalizer.
async function clinicalAttachmentAckContracts(){
 require('fake-indexeddb/auto');
 const Dexie=require('dexie').default;
 const db=new Dexie('qa-attachment-ack-'+process.pid);
 db.version(1).stores({anexos_clinicos:'id',syncQueue:'id,chave'});
 const compile=path=>ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 const cache=new Map();
 const read=(path)=>{
  if(cache.has(path))return cache.get(path).exports;
  const out=compile(path);assert.equal(out.diagnostics.length,0);const m={exports:{}};cache.set(path,m);
  new Function('module','exports','require',out.outputText)(m,m.exports,name=>{
   if(name.startsWith('@/'))return read(name.slice(2)+'.ts');
   if(name.startsWith('./'))return read(require('node:path').join(require('node:path').dirname(path),name+'.ts'));
   throw Error('unexpected attachment ACK port '+name);
  });return m.exports;
 };
 const api=read('lib/sync/clinical-attachment-ack.ts');
 const at='2026-12-16T12:00:00.000Z',payload={id:'a',user_id:'u',person_id:'p',nome:'QA',tipo:'QA',url:'https://example.invalid/a.pdf',tags:['QA'],created_at:at,updated_at:at};
 const item={id:'q',chave:'anexos_clinicos:a',table:'anexos_clinicos',operation:'add',payload,created_at:at,updated_at:at,retry_count:0,failed:false};
 const ack=api.clinicalAttachmentAddWire(item,'u');
 let session=true,failDelete=false;
 const host={assertSession(){if(!session)throw Error('session changed');},transaction:fn=>db.transaction('rw',[db.anexos_clinicos,db.syncQueue],fn),readQueue:id=>db.syncQueue.get(id),readAttachment:id=>db.anexos_clinicos.get(id),hasOtherQueue:async(key,id)=>!!await db.syncQueue.where('chave').equals(key).filter(q=>q.id!==id).first(),markSynced:id=>db.anexos_clinicos.update(id,{synced:true}),deleteQueue:async id=>{if(failDelete)throw Error('synthetic quota');await db.syncQueue.delete(id);}};
 try{
  await db.anexos_clinicos.add({...payload,synced:false});await db.syncQueue.add(item);
  api.assertClinicalAttachmentAddAck(item,'u',[{...ack,created_at:'2026-12-16T12:00:00+00:00'}]);
  for(const rows of [null,[],[ack,ack],[{...ack,user_id:'foreign'}],[{...ack,person_id:'other'}],[{...ack,url:'https://example.invalid/b.pdf'}],[{...ack,tags:[]}],[{...ack,updated_at:'2026-12-16T12:01:00Z'}]])await assert.rejects(api.finalizeClinicalAttachmentAdd(host,item,'u',rows),/confirmação/);
  await assert.rejects(api.finalizeClinicalAttachmentAdd(host,item,'foreign',[ack]),/confirmação/);
  session=false;await assert.rejects(api.finalizeClinicalAttachmentAdd(host,item,'u',[ack]),/session changed/);session=true;
  await db.anexos_clinicos.update('a',{nome:'newer'});
  assert.equal(await api.finalizeClinicalAttachmentAdd(host,item,'u',[ack]),false);
  await db.anexos_clinicos.update('a',{nome:'QA'});
  await db.syncQueue.update('q',{payload:{...payload,nome:'newer'}});
  assert.equal(await api.finalizeClinicalAttachmentAdd(host,item,'u',[ack]),false);
  await db.syncQueue.put(item);
  failDelete=true;await assert.rejects(api.finalizeClinicalAttachmentAdd(host,item,'u',[ack]),/synthetic quota/);failDelete=false;
  assert.equal((await db.anexos_clinicos.get('a')).synced,false);assert(await db.syncQueue.get('q'));
  assert.equal(await api.finalizeClinicalAttachmentAdd(host,item,'u',[ack]),true);
  assert.equal((await db.anexos_clinicos.get('a')).synced,true);assert.equal(await db.syncQueue.get('q'),undefined);
  // Execute actual production dispatcher with synthetic authenticated SDK ports
  // and real IndexedDB finalization. No network or real clinical data.
  const dispatcher=fs.readFileSync('hooks/useSyncQueue.ts','utf8');
  const begin=dispatcher.indexOf('const syncClinicalAttachmentAdd='),end=dispatcher.indexOf('  const syncAnexoClinico =',begin);
  assert(begin>=0&&end>begin);
  const compiled=ts.transpileModule(dispatcher.slice(begin,end)+'\nmodule.exports=syncClinicalAttachmentAdd;', {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  assert.equal(compiled.diagnostics.length,0);
  let remoteMode='insert',authListener=null,unsubscribed=0,scopeFilters=[],writes=0,reads=0,token='qa-token',authOwner='u';
  const headers=[];
  const response=(isWrite)=>{
   if(remoteMode==='switch'){authListener?.('SIGNED_OUT');return {data:[ack],error:null};}
   if(isWrite){if(remoteMode==='lost')return {data:null,error:{message:'response lost'}};return {data:remoteMode==='insert'?[ack]:[],error:null};}
   return {data:remoteMode==='conflict'?[{...ack,url:'https://example.invalid/other.pdf'}]:remoteMode==='missing'?[]:[ack],error:null};
  };
  const query=isWrite=>{
   const chain={select(columns){assert.equal(columns,api.CLINICAL_ATTACHMENT_ACK_COLUMNS);return chain;},eq(k,v){scopeFilters.push([k,v]);return chain;},setHeader(k,v){headers.push([k,v]);return Promise.resolve(response(isWrite));}};
   return chain;
  };
  const client={auth:{onAuthStateChange(cb){authListener=cb;cb('INITIAL_SESSION');return {data:{subscription:{unsubscribe(){unsubscribed++;authListener=null;}}}};},getSession:async()=>({data:{session:{user:{id:authOwner},access_token:token}},error:null}),getUser:async value=>{assert.equal(value,token);return {data:{user:{id:authOwner}},error:null};}},from(table){assert.equal(table,'anexos_clinicos');return {upsert(wire,options){writes++;assert.deepEqual(wire,ack);assert.deepEqual(options,{onConflict:'id',ignoreDuplicates:true});return query(true);},select(columns){reads++;assert.equal(columns,api.CLINICAL_ATTACHMENT_ACK_COLUMNS);return query(false);}};}};
  const unit={exports:{}};
  new Function('module','exports','requireSupabase','db','exactMacro02ValueIdentity',...Object.keys(api),compiled.outputText)(unit,unit.exports,()=>client,db,read('lib/dose-premium/cutover-storage-codec.ts').exactMacro02ValueIdentity,...Object.values(api));
  const dispatch=unit.exports,reset=async()=>{await db.anexos_clinicos.put({...payload,synced:false});await db.syncQueue.put(item);};
  await reset();remoteMode='lost';await assert.rejects(dispatch(item,'u'),/criação não confirmada/);assert(await db.syncQueue.get('q'));
  remoteMode='conflict';await assert.rejects(dispatch(item,'u'),/confirmação/);assert(await db.syncQueue.get('q'));
  assert.deepEqual(scopeFilters.slice(-3),[['id','a'],['user_id','u'],['person_id','p']]);
  remoteMode='missing';await assert.rejects(dispatch(item,'u'),/confirmação/);assert(await db.syncQueue.get('q'));
  remoteMode='switch';await assert.rejects(dispatch(item,'u'),/sessão alterada/);assert(await db.syncQueue.get('q'));
  remoteMode='recovered';assert.equal(await dispatch(item,'u'),true);assert.equal(await db.syncQueue.get('q'),undefined);
  assert.equal((await db.anexos_clinicos.get('a')).synced,true);
  await reset();remoteMode='insert';const beforeReads=reads;
  assert.equal(await dispatch(item,'u'),true);assert.equal(reads,beforeReads,'confirmed insert requires no additional read');
  await reset();authOwner='other';const beforeWrites=writes;await assert.rejects(dispatch(item,'u'),/sessão não confirmada/);assert.equal(writes,beforeWrites);authOwner='u';
  await db.syncQueue.update('q',{updated_at:'changed'});assert.equal(await dispatch(item,'u'),false);assert.equal(writes,beforeWrites);
  assert(headers.every(([k,v])=>k==='Authorization'&&v==='Bearer qa-token'));
  assert.equal(unsubscribed,8,'all authenticated leases cleaned');
  console.log('XXIII-R5 actual clinical attachment dispatcher: lost response, immutable retry, conflict, scope, stale queue and token lease PASS');
 }finally{db.close();await db.delete();}
 console.log('XXIII-R5 LF07 clinical attachment exact remote ACK + actual IndexedDB finalizer: stale/foreign/rollback PASS');
}
clinicalAttachmentAckContracts().catch(error=>{console.error(error);process.exitCode=1;});
const attachmentDispatch=fs.readFileSync('hooks/useSyncQueue.ts','utf8');
assert.match(attachmentDispatch,/if\(item\.table==='anexos_clinicos'&&item\.operation==='add'\)return syncClinicalAttachmentAdd\(item,authenticatedUser\.id\)/);
const addTransport=attachmentDispatch.slice(attachmentDispatch.indexOf('const syncClinicalAttachmentAdd='),attachmentDispatch.indexOf('const syncAnexoClinico ='));
assert.match(addTransport,/ignoreDuplicates:true/);
assert.match(addTransport,/\.eq\("id",scope\.id\)\.eq\("user_id",uid\)\.eq\("person_id",scope\.person_id\)/);
assert.match(addTransport,/finalizeClinicalAttachmentAdd\(/);


// DC27/DC29/LF04: explicit selection order and account epoch guard.
async function personSelectionLeaseContracts(){
 const {createPersonSelectionLease}=load(fs.readFileSync('lib/preferences/person-selection-lease.ts','utf8'));
 const lease=createPersonSelectionLease(),events=[];
 let current=true,release;
 const waiting=new Promise(resolve=>release=resolve);
 const bootstrap=lease.bootstrap(()=>current);
 assert.equal(bootstrap(),true);
 const first=lease.enqueue(()=>current,async(guard,latest)=>{events.push('first:start');await waiting;guard();events.push('first:commit');assert.equal(latest(),false);});
 const second=lease.enqueue(()=>current,async(guard,latest)=>{guard();events.push('second:commit');assert.equal(latest(),true);});
 await Promise.resolve();
 assert.deepEqual(events,['first:start']);assert.equal(bootstrap(),false);assert.equal(lease.idle(),false);
 release();await Promise.all([first,second]);assert.deepEqual(events,['first:start','first:commit','second:commit']);
 assert.equal(lease.idle(),true);assert.equal(lease.bootstrap(()=>current)(),true);
 await assert.rejects(lease.enqueue(()=>current,async()=>{throw Error('write failed');}),/write failed/);
 await lease.enqueue(()=>current,async guard=>{guard();events.push('after failure');});
 let unblock;const oldWait=new Promise(resolve=>unblock=resolve);
 const old=lease.enqueue(()=>current,async guard=>{await oldWait;guard();events.push('old account published');});
 await Promise.resolve();current=false;
 const next=createPersonSelectionLease();
 await next.enqueue(()=>true,async guard=>{guard();events.push('new account published');});
 unblock();await assert.rejects(old,/alterada/);
 assert(!events.includes('old account published'));assert(events.includes('new account published'));
 console.log('XXIII-R5 DC27/DC29 person selection serial order, failed-write recovery, bootstrap invalidation and account epoch PASS');
}
personSelectionLeaseContracts().catch(error=>{console.error(error);process.exitCode=1;});

async function personPreferenceTransactionContracts(){
 require('fake-indexeddb/auto');
 const Dexie=require('dexie').default,{randomUUID}=require('node:crypto');
 const db=new Dexie('qa-person-preference-'+process.pid);
 db.version(1).stores({persons:'id,user_id',settings:'id,user_id',syncQueue:'id,chave'});
 const source=fs.readFileSync('lib/repositories/settings.ts','utf8');
 const begin=source.indexOf('  async setDefaultPersonId('),end=source.indexOf('\n};',begin);
 assert(begin>=0&&end>begin);
 const out=ts.transpileModule('module.exports={'+source.slice(begin,end)+'};',{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(out.diagnostics.length,0);
 const m={exports:{}};let current=true,failQueue=false,dispatch=0;
 const guard=()=>{if(!current)throw Error('stale account');};
 const choose=(rows,uid)=>rows.find(row=>row.user_id===uid);
 new Function('module','exports','db','selectSettingsWriteTarget','selectDefaultPersonSettings','nextDefaultPersonRevision','enfileirarOperacao','solicitarProcessamentoSync',out.outputText)(m,m.exports,db,choose,choose,()=>randomUUID(),async(table,operation,payload)=>{
  await db.syncQueue.put({id:'queue-'+payload.id,chave:table+':'+payload.id,table,operation,payload});
  if(failQueue)current=false;
 },()=>dispatch++);
 try{
  await db.persons.bulkAdd([{id:'p1',user_id:'u'},{id:'p2',user_id:'u'},{id:'foreign',user_id:'other'}]);
  await assert.rejects(m.exports.setDefaultPersonId('u','foreign',{assertCurrent:guard}),/fora da conta/);
  assert.equal(await db.settings.count(),0);assert.equal(await db.syncQueue.count(),0);
  await m.exports.setDefaultPersonId('u','p1',{assertCurrent:guard});
  const before=await db.settings.toArray(),queueBefore=await db.syncQueue.toArray();
  failQueue=true;await assert.rejects(m.exports.setDefaultPersonId('u','p2',{assertCurrent:guard}),/stale account/);
  assert.deepEqual(await db.settings.toArray(),before);assert.deepEqual(await db.syncQueue.toArray(),queueBefore);assert.equal(dispatch,1);
  current=true;failQueue=false;
  await m.exports.setDefaultPersonId('u','p2',{assertCurrent:guard});
  assert.equal((await db.settings.toArray())[0].default_person_id,'p2');assert.equal(dispatch,2);
  await m.exports.setDefaultPersonId('u','p1',{explicit:false,assertCurrent:guard});
  assert.equal((await db.settings.toArray())[0].default_person_id,'p2','automatic initialization cannot overwrite explicit choice');
 }finally{db.close();await db.delete();}
 console.log('XXIII-R5 actual settings preference writer: foreign person, late guard rollback and explicit preference preservation PASS');
}
personPreferenceTransactionContracts().catch(error=>{console.error(error);process.exitCode=1;});
assert.match(personProvider,/selectionLease\.enqueue\(isCurrentLease/);
assert.match(personProvider,/setDefaultPersonId\(user\.id,personId,\{assertCurrent:guard\}\)/);

assert.match(galleryUpload,/pendingResult\?\.scope===pendingScope\?pendingResult\.count:undefined/);
assert.match(galleryUpload,/!isUploading&&typeof pendingCount==="number"&&pendingCount>0/);
assert.match(galleryUpload,/Para retomar, selecione o mesmo arquivo e salve novamente/);

const experienceProvider=fs.readFileSync('components/ExperiencePreferencesProvider.tsx','utf8');
assert.match(experienceProvider,/if\(!current\(\)\)return;/);
assert.match(experienceProvider,/catch\{if\(current\(\)\)showError/);
async function experiencePreferenceFence(mutate=false){
 require('fake-indexeddb/auto');
 const Dexie=require('dexie').default;
 const db=new Dexie('qa-experience-fence-'+process.pid+(mutate?'-mutant':'-valid'));
 db.version(1).stores({settings:'id,user_id',syncQueue:'id'});
 const src=fs.readFileSync('lib/repositories/settings.ts','utf8');
 const start=src.indexOf('  async setExperiencePreference<'),end=src.indexOf('  async setHomeContextPreference(',start);
 assert(start>=0&&end>start);
 const helperStart=src.indexOf('export function validDefaultPersonRevision'),helperEnd=src.indexOf('type Alert =',helperStart);
 assert(helperStart>=0&&helperEnd>helperStart);
 const {selectSettingsWriteTarget}=load(src.slice(helperStart,helperEnd));
 const {validExperienceValue,validExperiencePreference,mergeExperiencePreferences,nextExperiencePreference}=load(fs.readFileSync('lib/preferences/experience.ts','utf8'));
 let method=src.slice(start,end);
 const finalGuard='await enfileirarOperacao("settings",existing?"update":"add",payload,{dispatchSync:false});\n      guard();';
 assert.equal(method.split(finalGuard).length,2,'DC29 final transaction guard mutation anchor');
 if(mutate)method=method.replace(finalGuard,finalGuard.replace('\n      guard();',''));
 const out=ts.transpileModule('module.exports={'+method+'};',{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(out.diagnostics.length,0);
 const m={exports:{}};let current=true,late=false,wakes=0;
 const guard=()=>{if(!current)throw Error('stale context');};
 new Function('module','exports','db','validExperienceValue','selectSettingsWriteTarget','mergeExperiencePreferences','nextExperiencePreference','enfileirarOperacao','solicitarProcessamentoSync',out.outputText)(m,m.exports,db,validExperienceValue,selectSettingsWriteTarget,mergeExperiencePreferences,nextExperiencePreference,async(table,operation,payload,options)=>{assert.equal(table,'settings');assert.equal(options.dispatchSync,false);await db.syncQueue.put({id:payload.id,table,operation,payload});if(late)current=false;},()=>wakes++);
 try{
  await assert.rejects(m.exports.setExperiencePreference('a','home_mode','compact',guard),/Preferência inválida/);
  assert.equal(await db.settings.count(),0);assert.equal(await db.syncQueue.count(),0);assert.equal(wakes,0);
  assert.equal(await m.exports.setExperiencePreference('a','home_mode','essential',guard),true);
  const existing=await db.settings.where('user_id').equals('a').first();
  assert(validExperiencePreference(existing.experience_preferences[0]),'canonical preference grammar and revision');
  const unchanged=await db.settings.toArray(),unchangedQueue=await db.syncQueue.toArray();
  assert.equal(await m.exports.setExperiencePreference('a','home_mode','essential',guard),false);
  assert.deepEqual(await db.settings.toArray(),unchanged);assert.deepEqual(await db.syncQueue.toArray(),unchangedQueue);assert.equal(wakes,1);
  await db.settings.update(existing.id,{default_person_id:'qa-person',brain_v5_alert_ledger:[{key:'synthetic-preserved'}]});
  const before=await db.settings.toArray(),queue=await db.syncQueue.toArray();
  current=false;await assert.rejects(m.exports.setExperiencePreference('a','home_mode','complete',guard),/stale context/);
  assert.deepEqual(await db.settings.toArray(),before);assert.deepEqual(await db.syncQueue.toArray(),queue);
  current=true;late=true;
  await assert.rejects(m.exports.setExperiencePreference('a','home_mode','complete',guard),/stale context/,'late scope guard must reject before durable commit');
  assert.deepEqual(await db.settings.toArray(),before);assert.deepEqual(await db.syncQueue.toArray(),queue);assert.equal(wakes,1);
  current=true;late=false;assert.equal(await m.exports.setExperiencePreference('b','home_mode','complete',guard),true);
  assert.equal((await db.settings.where('user_id').equals('a').first()).experience_preferences[0].value,'essential');
  assert.equal((await db.settings.where('user_id').equals('b').first()).experience_preferences[0].value,'complete');
  assert.equal(await m.exports.setExperiencePreference('a','medication_density','comfortable',guard),true);
  const a=await db.settings.where('user_id').equals('a').first();
  assert.equal(a.default_person_id,'qa-person');assert.deepEqual(a.brain_v5_alert_ledger,[{key:'synthetic-preserved'}]);
  assert.deepEqual(mergeExperiencePreferences(await db.settings.toArray(),'a').map(({key,value})=>({key,value})),[{key:'home_mode',value:'essential'},{key:'medication_density',value:'comfortable'}]);
  assert.deepEqual(mergeExperiencePreferences(await db.settings.toArray(),'b').map(({key,value})=>({key,value})),[{key:'home_mode',value:'complete'}]);
  assert.equal(wakes,3);
 }finally{db.close();await db.delete();}
}
(async()=>{
 await experiencePreferenceFence();
 let rejected=false;
 try{await experiencePreferenceFence(true);}catch(error){assert.match(error.message,/late scope guard must reject before durable commit/);rejected=true;}
 assert(rejected,'DC29 deleted transaction guard must be rejected');
 console.log('XXIII-R6 DC29 actual preference grammar, revisions, settings writer, IndexedDB rollback, scoped choices, independent clinical fields and rejected late-guard mutation PASS');
})().catch(error=>{console.error(error);process.exitCode=1;});

async function exerciseEditReview(){
 const repo=fs.readFileSync('lib/repositories/documents.ts','utf8');
 const block=repo.slice(repo.indexOf('        if(review){'),repo.indexOf('        const identity=(d:Document)',repo.indexOf('        if(review){')));
 assert(block.includes('assertDocumentSimilarityApproval')&&block.includes('row.id!==safeId'));
 const subject={...row,id:'subject'}, peers=[subject,row];
 const approval=ds03.documentSimilarityApproval(scope,draft,ds03.findSimilarDocuments(scope,draft,[row]));
 const review={id:subject.id,revision:subject.updated_at,approval};
 const run=(rows,r=review,src=block)=>{
  const db={documents:{where:key=>({equals:value=>({filter:fn=>({toArray:async()=>rows.filter(x=>x[key]===value&&fn(x))})})})}};
  const js=ts.transpileModule('async function check(){'+src+'}',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  return new Function('db','review','safeId','fresh','userId','safePersonId','proposed','assertDocumentSimilarityApproval','findSimilarDocuments','DOCUMENT_REVIEW_CHANGED',js+';return check()')(db,r,subject.id,subject,scope.userId,scope.personId,draft,ds03.assertDocumentSimilarityApproval,ds03.findSimilarDocuments,ds03.DOCUMENT_REVIEW_CHANGED);
 };
 await run(peers);
 await run([subject],{...review,approval:undefined});
 await assert.rejects(run(peers,{...review,approval:undefined}),/mudaram/);
 await assert.rejects(run(peers,{...review,id:'other'}),/mudaram/);
 await assert.rejects(run(peers,{...review,revision:'old'}),/mudaram/);
 await assert.rejects(run([...peers,{...row,id:'late'}]),/mudaram/);
 await assert.rejects(run(peers,review,block.replace('row.id!==safeId','true')),/mudaram/);
 await assert.rejects(run(peers,{...review,assertCurrent(){throw Error('expired')}}),/expired/);
 const legacy=dbSource.slice(dbSource.indexOf('export async function safeUpdateDocument('),dbSource.indexOf('export async function safeAddMedicamento('));
 for(const method of ['update','delete','favorite'])assert(legacy.includes('documentsRepository.'+method+'('));
 assert.doesNotMatch(legacy,/deleteFile\(|db\.documents\.(delete|update)\(/);
 for(const path of ['app/documentos/editar/page.tsx','app/saude/documentos/editar/page.tsx']){
  const page=fs.readFileSync(path,'utf8'),save=page.slice(page.indexOf('const handleSubmit'));
  assert(save.indexOf('await similarity.review(')>=0&&save.indexOf('await similarity.review(')<save.search(/await upload(File|PendingAttachments)\(/));
  assert(save.includes('...reviewed,id')&&save.includes('DocumentReviewCancelled')&&page.includes('SimilarDocumentReviewSheet editing'));
 }
 console.log('DS03 edit guard PASS scope, stale revision, late peer, legacy, self-inclusion mutant and both editor traces');
}
exerciseEditReview().catch(error=>{console.error(error);process.exitCode=1});

async function editCleanupProbe(){
 const editor=fs.readFileSync('app/saude/documentos/editar/page.tsx','utf8');
 const save=editor.slice(editor.indexOf('const handleSubmit ='));
 assert(save.indexOf('editCommitted=true;')>save.indexOf('await updateDocument('));
 assert(save.indexOf('editCommitted=true;')<save.lastIndexOf('reviewed.assertCurrent();'));
 const start=save.indexOf('if(editCommitted)throw error;'),end=save.indexOf('setUploadProgress(',start);
 assert(start>0&&end>start);
 const block=save.slice(start,end);
 const js=ts.transpileModule('async function cleanup(){'+block+'}',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 async function probe(committed,read){
  const removed=[],error=Error('scope changed');
  const run=new Function('editCommitted','error','uploadedUrls','getDocument','documentId','activePersonId','user','rollbackUploadedFiles','console',js+';return cleanup()');
  try{await run(committed,error,['qa'],read,'d','p',{id:'u'},async urls=>removed.push(...urls),{warn(){}});}catch(e){assert.equal(e,error);}
  return removed;
 }
 const valid={id:'d',person_id:'p',user_id:'u',attachments:[]};
 for(const read of [async()=>null,async()=>{throw Error('offline')},async()=>({...valid,user_id:'other'}),async()=>({...valid,attachments:[{url:'qa'}]})]){
  assert.deepEqual(await probe(false,read),[]);assert.deepEqual(await probe(true,read),[]);
 }
 assert.deepEqual(await probe(true,async()=>valid),[]);
 assert.deepEqual(await probe(false,async()=>valid),['qa']);
 console.log('DS03 editor cleanup postcommit, missing, foreign, offline and positive rollback PASS');
}
editCleanupProbe().catch(e=>{console.error(e);process.exitCode=1});
for(const ref of JSON.parse(fs.readFileSync('docs/guardian-master/approved-concepts-v1.json','utf8')).contracts.slice(0,3).map(x=>x.reference)){
 const bytes=fs.readFileSync('docs/guardian-master/'+ref.file);
 assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),ref.sha256);
 assert.equal(bytes.readUInt32BE(16),ref.width);assert.equal(bytes.readUInt32BE(20),ref.height);
}
console.log('DS01–03 original PNG identity PASS');
const ledger=JSON.parse(fs.readFileSync('docs/guardian-master/phase-h-conformance-ledger.json','utf8'));
const expectedIds=[
 ...Array.from({length:30},(_,i)=>'DC'+String(i+1).padStart(2,'0')),
 ...Array.from({length:5},(_,i)=>'DS'+String(i+1).padStart(2,'0')),
 ...Array.from({length:7},(_,i)=>'LF'+String(i+1).padStart(2,'0'))
];
assert.equal(ledger.releaseStatus,'HOLD','ledger keeps HOLD releaseStatus');
assert.equal(ledger.physicalAndroidAcceptance,'PENDING_SEPARATE','physical Android acceptance remains separate');
assert.equal(ledger.summary.totalRows,42,'ledger summary totalRows=42');
assert.deepEqual(ledger.items.map(x=>x.id),expectedIds,'exact 42 ordered ledger rows DC01-30, DS01-05, LF01-07');
assert(ledger.evidenceRegistry&&ledger.evidenceRegistry.jobs,'ledger exposes traceable evidenceRegistry.jobs');
for(const jobKey of ['xxii_focused_3d384d1f','xxi_clinical_3d384d1f','xxi_performance_3d384d1f','xxi_browser_3d384d1f','master_r2_closure_delta']){
 assert(ledger.evidenceRegistry.jobs[jobKey],'missing evidenceRegistry jobKey: '+jobKey);
}
const ds04=ledger.items.find(x=>x.id==='DS04');
assert.equal(ds04.phaseHStatus,'HOLD_MISSING_REF','DS04 without original PNG reference must remain HOLD_MISSING_REF');
assert.deepEqual(ds04.evidenceRefs,[],'DS04 HOLD_MISSING_REF must keep empty evidenceRefs');
for(const row of ledger.items){
 assert(Array.isArray(row.codePaths)&&row.codePaths.length>0,row.id+' codePaths');
 assert(Array.isArray(row.verificationPaths)&&row.verificationPaths.length>0,row.id+' verificationPaths');
 for(const p of [...row.codePaths,...row.verificationPaths])assert(fs.existsSync(p),`${row.id} missing referenced file: ${p}`);
 assert(Array.isArray(row.positiveControls)&&row.positiveControls.length>0,row.id+' positiveControls');
 assert(Array.isArray(row.negativeControls)&&row.negativeControls.length>0,row.id+' negativeControls');
 assert(typeof row.remainingLimits==='string'&&row.remainingLimits.length>0,row.id+' remainingLimits');
 if(row.id!=='DS04'){
  assert(Array.isArray(row.evidenceRefs)&&row.evidenceRefs.length>0,row.id+' traceable evidenceRefs');
  for(const ref of row.evidenceRefs){
   assert(typeof ref.jobKey==='string'&&ledger.evidenceRegistry.jobs[ref.jobKey],row.id+' invalid evidence jobKey: '+ref?.jobKey);
   assert(typeof ref.artifactOrMarker==='string'&&ref.artifactOrMarker.length>0,row.id+' artifactOrMarker');
  }
 }
}
const promotionPolicy=require('./vault-android-release-policy.cjs');
assert.deepEqual(promotionPolicy.REQUIRED_CERTIFICATION_WORKFLOWS,['.github/workflows/guardian-xxi-phase-f.yml','.github/workflows/guardian-xxii-phase-g-focused.yml'],'DC15 requires both certification workflows on same SHA');
const publishShell=fs.readFileSync('scripts/vault-publish-verified-action.sh','utf8');
const preSigningShell=fs.readFileSync('scripts/vault-check-pre-signing-gate.sh','utf8');
assert(publishShell.includes('sha-runs.json')&&publishShell.includes('actions/runs?head_sha=$VAULT_EXPECTED_SHA'),'DC15 publish script passes head_sha workflow runs to policy gate');
assert(preSigningShell.includes('check-signing')&&preSigningShell.includes('head_sha=$EXPECTED_SHA'),'DC15 pre-signing shell enforces exact-SHA certification gate');
const buildAndroidWf=fs.readFileSync('.github/workflows/build-android.yml','utf8');
assert(buildAndroidWf.includes('certify-gate:')&&buildAndroidWf.includes('needs: certify-gate')&&buildAndroidWf.indexOf('vault-check-pre-signing-gate.sh',buildAndroidWf.indexOf('  build:'))<buildAndroidWf.indexOf('VAULT_DEBUG_KEYSTORE_BASE64',buildAndroidWf.indexOf('  build:')),'build-android.yml enforces DC15 before keystore secret exposure');
const phaseFWf=fs.readFileSync('.github/workflows/guardian-xxi-phase-f.yml','utf8');
const phaseGWf=fs.readFileSync('.github/workflows/guardian-xxii-phase-g-focused.yml','utf8');
assert(phaseFWf.includes('branches: [main,')&&phaseFWf.includes('workflow_dispatch:')&&phaseGWf.includes('branches: [main,')&&phaseGWf.includes('workflow_dispatch:'),'non-circular main certification triggers enabled');
const gateRepo='alefe-redes-computadores/vault-app',gateSha='a'.repeat(40);
assert.doesNotThrow(()=>promotionPolicy.evaluateCertificationGates({expectedSha:gateSha,runs:{workflow_runs:[
 {id:1,path:'.github/workflows/guardian-xxi-phase-f.yml',head_sha:gateSha,head_repository:{full_name:gateRepo},event:'push',status:'completed',conclusion:'success'},
 {id:2,path:'.github/workflows/guardian-xxii-phase-g-focused.yml',head_sha:gateSha,head_repository:{full_name:gateRepo},event:'push',status:'completed',conclusion:'success'}
]}}),'DC15 gate accepts both green workflows on exact SHA');
assert.throws(()=>promotionPolicy.evaluateCertificationGates({expectedSha:gateSha,runs:{workflow_runs:[
 {id:1,path:'.github/workflows/guardian-xxi-phase-f.yml',head_sha:gateSha,head_repository:{full_name:gateRepo},event:'push',status:'completed',conclusion:'success'},
 {id:2,path:'.github/workflows/guardian-xxii-phase-g-focused.yml',head_sha:'b'.repeat(40),head_repository:{full_name:gateRepo},event:'push',status:'completed',conclusion:'success'}
]}}),/VAULT_RELEASE_STOP/,'DC15 gate rejects divergent SHA');
(async function testSimilarDocDetailAdapter(){
 const src=fs.readFileSync('lib/health-documents/load-similar-document-detail.ts','utf8');
 const compiled=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 assert.equal(compiled.diagnostics.length,0);
 const longDesc='Descrição integral extensa '.repeat(25).trim();
 const rows={
  ok:{id:'ok',user_id:'u1',person_id:'p1',category_id:'saude',type:'documento_sus',title:'Doc Existente',description:longDesc,metadata:{k_extra:'valor completo sem truncamento', ...Object.fromEntries(Array.from({length:30},(_,i)=>['m_'+String(i).padStart(2,'0'),'v_'+i]))},attachments:[{id:'a1',name:'safe.pdf',display_name:'Comprovante Seguro',type:'pdf',url:'https://example.invalid/safe.pdf',uploaded_at:'2026-12-16T00:00:00Z'},{id:'a2',name:'xss.pdf',type:'pdf',url:'javascript:alert(1)',thumbnail_url:'data:text/html;base64,PHNjcmlwdD4=',uploaded_at:'2026-12-16T00:00:00Z'}],created_at:'2026-12-15T00:00:00Z',updated_at:'2026-12-16T00:00:00Z'},
  del:{id:'del',user_id:'u1',person_id:'p1',category_id:'saude',type:'documento_sus',title:'Apagado',description:'x',metadata:{},attachments:[],deleted_at:'2026-12-17T00:00:00Z',created_at:'2026-12-15T00:00:00Z',updated_at:'2026-12-16T00:00:00Z'},
 };
 const m={exports:{}};
 new Function('module','exports','require',compiled.outputText)(m,m.exports,(id)=>id==='@/lib/repositories/documents'?{documentsRepository:{getById:async(docId)=>rows[docId]||null}}:require(id));
 const {loadScopedSimilarDocument,sanitizeAttachmentPreviewUrl}=m.exports;
 assert.equal(sanitizeAttachmentPreviewUrl('javascript:alert(1)'),undefined);
 assert.equal(sanitizeAttachmentPreviewUrl('data:text/html;base64,PHNjcmlwdD4='),undefined);
 assert.equal(sanitizeAttachmentPreviewUrl('data:image/png;base64,iVBORw0KGgo='),'data:image/png;base64,iVBORw0KGgo=');
 assert.equal(sanitizeAttachmentPreviewUrl('https://vault.example/a.pdf'),'https://vault.example/a.pdf');
 const loaded=await loadScopedSimilarDocument('ok','u1','p1');
 assert.equal(loaded.description,longDesc,'full description must not truncate');
 assert.equal(loaded.metadataEntries.length,31,'all metadata entries preserved without 24-entry cap');
 assert.equal(loaded.attachments[0].previewUrl,'https://example.invalid/safe.pdf');
 assert.equal(loaded.attachments[1].previewUrl,undefined,'unsafe attachment preview URL stripped');
 assert.equal(loaded.attachments[1].thumbnailUrl,undefined);
 assert.equal(await loadScopedSimilarDocument('ok','u2','p1'),null,'foreign user denied');
 assert.equal(await loadScopedSimilarDocument('ok','u1','p2'),null,'foreign person denied');
 assert.equal(await loadScopedSimilarDocument('del','u1','p1'),null,'deleted doc denied');
 console.log('DS03 read-only loadScopedSimilarDocument + sanitizeAttachmentPreviewUrl PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
console.log('DC15 SHA gate + 42-row phase-h-conformance-ledger PASS');
