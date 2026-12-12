#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-m02-home-'));
const tsc=process.env.VAULT_TSC_JS||path.join(root,'node_modules/typescript/lib/tsc.js');
const args=['--strict','--esModuleInterop','--skipLibCheck','--target','ES2022','--module','commonjs','--moduleResolution','node','--outDir',dir,path.join(root,'lib/dose-premium/home-review.ts'),path.join(root,'lib/dose-premium/review-intent.ts')];
assert.equal(cp.spawnSync(fs.existsSync(tsc)?process.execPath:'tsc',fs.existsSync(tsc)?[tsc,...args]:args,{stdio:'inherit'}).status,0);
(async()=>{try {
 const x=require(path.join(dir,'home-review.js')),units=require(path.join(dir,'historical-unit.js'));
 const scope={user_id:'u',person_id:'p',medicamento_id:'m',data:'2026-11-25',horario:'08:00'};
 const row={...scope,id:'one',dose_kind:'planned',quantidade:2,updated_at:'2026-11-25T12:00:00Z'};
 const capture=(rows=[],quantity=4)=>x.captureHomeDoseReview(scope,rows,quantity);
 const empty=capture(),known=capture([{...row,...units.declareDoseUnit('drop','documented')}]);
 let n=0;const check=(s,fn)=>{fn();n++;console.log('PASS '+s);};
 check('empty slot explicit scope and suggestion only',()=>{assert.equal(empty.expected,null);assert.equal(empty.suggestedQuantity,4);assert.equal(x.initialHomeDoseDraft(empty).quantity,'');});
 check('overlapping live reads deduplicate only identical ID snapshot',()=>{const r=capture([row,{...row,synced:true}]);assert.equal(r.blocked,null);assert.equal(r.expected.id,'one');assert.equal(r.suggestedQuantity,2);});
 check('same ID with differing factual snapshot is not deduplicated',()=>assert.match(capture([row,{...row,quantidade:3}]).blocked,/mudaram/));
 check('two programmed rows never collapse',()=>assert.match(capture([row,{...row,id:'two'}]).blocked,/duplicados/));
 check('independent SOS or extra never selected',()=>{assert.equal(capture([{...row,dose_kind:'sos'},{...row,id:'x',dose_kind:'extra'}]).expected,null);});
 check('another owner or patient never appears',()=>{assert.equal(capture([{...row,user_id:'other'},{...row,id:'two',person_id:'other'}]).expected,null);});
 check('resolved or malformed records block review',()=>{assert.match(capture([{...row,tomado_em:'2026-11-25T12:00:00Z'}]).blocked,/revisada/);assert.match(capture([{...row,id:undefined}]).blocked,/identidade/);});
 check('legacy missing amount does not fall back to current settings',()=>assert.equal(capture([{...row,quantidade:undefined}],9).suggestedQuantity,null));
 check('known documented unit is retained, not redeclared',()=>{const d={...x.initialHomeDoseDraft(known),quantity:'2,5',code:'tablet'};const v=x.prepareHomeDoseConfirmation(known,d,false,false);assert.equal(v.quantity,2.5);assert.equal(v.unit.unidade_dose,'drop');assert.equal(v.unit.fonte_unidade,'documented');});
 check('no guessed quantity or unit, strict numeric syntax',()=>{for(const quantity of ['', 'NaN','-2','2e1','0','2.3.4'])assert.throws(()=>x.prepareHomeDoseConfirmation(empty,{...x.initialHomeDoseDraft(empty),quantity,code:'drop',unitReviewed:true},false,false));assert.throws(()=>x.prepareHomeDoseConfirmation(empty,{...x.initialHomeDoseDraft(empty),quantity:'1'},false,false),/unidade/);});
 check('unknown unit only with explicitly historical individual review',()=>{const d={...x.initialHomeDoseDraft(empty),quantity:'1',unitReviewed:true,noStock:true};assert.equal(x.prepareHomeDoseConfirmation(empty,d,false,false).adjustStock,false);assert.throws(()=>x.prepareHomeDoseConfirmation(empty,{...d,noStock:false},false,false));assert.throws(()=>x.prepareHomeDoseConfirmation(empty,d,false,true));});
 check('older slot preserves history only; no retrospective debit',()=>{const d={...x.initialHomeDoseDraft(empty),quantity:'1',code:'tablet',unitReviewed:true};assert.equal(x.prepareHomeDoseConfirmation(empty,d,true,false).adjustStock,false);});
 check('batch explicit per-event no-stock does not authorize debit',()=>{const d={...x.initialHomeDoseDraft(empty),quantity:'1',code:'tablet',unitReviewed:true,noStock:true};const v=x.prepareHomeDoseConfirmation(empty,d,false,true);assert.equal(v.adjustStock,false);assert.equal(v.quantity,1);assert.equal(v.unit.unidade_dose,'tablet');assert.equal(x.homeStockReviewIssue(empty,v),null);});
 check('switching owner person day or slot rejects frozen action',()=>{const slot={medicamentoId:'m',data:scope.data,horario:scope.horario};x.assertHomeReviewScope(empty,scope,slot);for(const change of [{user_id:'other'},{person_id:'other'}])assert.throws(()=>x.assertHomeReviewScope(empty,{...scope,...change},slot));assert.throws(()=>x.assertHomeReviewScope(empty,scope,{...slot,horario:'09:00'}));});
 check('sync metadata does not reset draft, changed quantity does',()=>{assert.equal(x.homeReviewKey(capture([row])),x.homeReviewKey(capture([{...row,synced:true}])));assert.notEqual(x.homeReviewKey(capture([row])),x.homeReviewKey(capture([{...row,quantidade:3}])));});
 check('linear index isolates slots by complete scope',()=>{const index=x.indexHomeReviewRows([row,{...row,id:'two',user_id:'other'},{...row,id:'three',horario:'09:00'}]);assert.deepEqual(x.rowsForHomeReview(index,scope),[row]);});
 check('real Home and modal wired to existing writer, scoped snapshots and frozen batch',()=>{const home=fs.readFileSync(path.join(root,'app/page.tsx'),'utf8'),modal=fs.readFileSync(path.join(root,'components/PendingDosesModal.tsx'),'utf8');assert(home.includes('assertHomeReviewScope(dose.review,scope,dose)'));assert(home.includes('expected:dose.review.expected,onlyIfPending:true'));assert(home.includes('unit:resolution.confirmation?.unit'));assert(home.includes("macro02Mode==='legacy'&&resolution.confirmation"));assert(home.includes("macro02Mode==='hold'"));assert(home.includes("macro02Mode==='premium'&&!resolution.confirmation"));assert(modal.includes('liveDosesRef.current.find(row=>homeReviewKey(row.review)===key)'));assert(modal.includes('selectedKeys.has(homeReviewKey(dose.review))'));assert(modal.includes('selectedKeys=new Set(batchSelected),ignoredKeys=new Set(batchIgnored)'));assert(/prepareHomeDoseConfirmation\(\s*liveDose\.review/.test(modal));assert(modal.includes('setBatchDetails(failures)'));});
 check('explicit group quantity fill only affects selected empty valid occurrences',()=>{
  const a={...empty,suggestedQuantity:2},b={...empty,scope:{...scope,horario:'09:00'},suggestedQuantity:3},c={...empty,scope:{...scope,horario:'10:00'},suggestedQuantity:4},blocked={...empty,scope:{...scope,horario:'11:00'},blocked:'blocked',suggestedQuantity:5};
  const initial={...x.initialHomeDoseDraft(a),code:'tablet',unitReviewed:true,noStock:true};
  const output=x.applySelectedHomeQuantities([a,b,c,blocked],[x.homeReviewKey(a),x.homeReviewKey(b),x.homeReviewKey(blocked)],r=>r===b?{...initial,quantity:'7'}:initial);
  assert.deepEqual(Object.keys(output),[x.homeReviewKey(a)]);assert.deepEqual(output[x.homeReviewKey(a)],{...initial,quantity:'2'});assert.equal(initial.quantity,'');
 });
 check('legacy preference remains until canonical remote acknowledgement, including explicit removal',()=>{
  const med={id:'m',user_id:'u',person_id:'p',forma_farmaceutica:'capsula',formato:'capsula',dosagem:'10 mg',estoque_unidade_medida:'caps.',estoque_unidade_por_dose:1,synced:false};
  const owner={user_id:'u',person_id:'p'},review=x.administrationReview(med,owner,null,1);
  const stored=units.declareDoseUnit('capsule','declared'),habit={presentation:review.presentation,unit:stored};
  const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const key=x.homeDoseDefaultKey(review);assert(key);
  x.writeHomeDoseDefault(review,stored,storage);
  for(const value of [undefined,habit,null]){
   const pending=x.administrationReview({...med,contexto_clinico_m1:{dose_habitual_r02:value}},owner,null,1);
   assert.equal(x.retireAcknowledgedHomeDoseDefault(pending,storage),false);assert(data.has(key));
  }
  const unrelated=x.administrationReview({...med,synced:true,contexto_clinico_m1:{dose_habitual_r02:habit}},{...owner,person_id:'other'},null,1);
  assert.equal(x.retireAcknowledgedHomeDoseDefault(unrelated,storage),false);assert(data.has(key));
  const acknowledged=x.administrationReview({...med,synced:true,contexto_clinico_m1:{dose_habitual_r02:habit}},owner,null,1);
  assert.equal(x.retireAcknowledgedHomeDoseDefault(acknowledged,storage),true);assert(!data.has(key));
  x.writeHomeDoseDefault(review,stored,storage);
  const removed=x.administrationReview({...med,synced:true,contexto_clinico_m1:{dose_habitual_r02:null}},owner,null,1);
  assert.equal(x.preferredAdministrationDraft(removed,storage).code,null);
  assert.equal(x.retireAcknowledgedHomeDoseDefault(removed,storage),true);assert(!data.has(key));
 });
 check('legacy raw and hydrated presentation recover the same declared preference, without crossing strengths or catalog identities',()=>{
  const owner={user_id:'u',person_id:'p'},med={id:'m',...owner,forma_farmaceutica:'capsula',dosagem:'10 mg',catalog_snapshot:{lookup_key:'original'}};
  const old=['capsula','10 mg','','original'],unit=units.declareDoseUnit('capsule','declared');
  const review=x.administrationReview({...med,contexto_clinico_m1:{dose_habitual_r02:{presentation:old,unit}}},owner);
  assert.deepEqual(x.administrationPresentation(med),x.administrationPresentation({...med,formato:'capsula'}));
  assert.equal(x.canonicalHomeDoseDefault(review).unidade_dose,'capsule');
  for(const change of [{dosagem:'20 mg'},{formato:'comprimido'},{catalog_snapshot:{lookup_key:'other'}}])assert.equal(x.canonicalHomeDoseDefault(x.administrationReview({...med,...change,contexto_clinico_m1:{dose_habitual_r02:{presentation:old,unit}}},owner)),null);
  const legacyKey=x.homeDoseDefaultKey({...review,presentation:old});
  assert.equal(x.readHomeDoseDefault(review,{getItem:k=>k===legacyKey?JSON.stringify(unit):null}).unidade_dose,'capsule');
 });
 check('explicit countable cadastro suggests only compatible unit, not concentration or factual history',()=>{
  const owner={user_id:'u',person_id:'p'},med={id:'m',...owner,forma_farmaceutica:'Cápsula',formato:'capsula',dosagem:'10 mg',estoque_unidade_medida:'caps.',estoque_unidade_por_dose:1};
  const draft=m=>x.preferredAdministrationDraft(x.administrationReview(m,owner,null,1));
  assert.equal(draft(med).code,'capsule');assert.equal(draft(med).quantity,'1');
  assert.equal(draft({...med,forma_farmaceutica:'comprimido',estoque_unidade_medida:'comp.'}).code,'tablet');
  for(const change of [{forma_farmaceutica:'solução'},{forma_farmaceutica:undefined},{estoque_unidade_medida:'mg'},{estoque_unidade_por_dose:null},{person_id:'foreign'},{contexto_clinico_m1:{dose_habitual_r02:null}}])assert.equal(draft({...med,...change}).code,null);
  assert.equal(x.preferredAdministrationDraft(x.administrationReview(med,owner,{...row,tomado_em:'2026-11-25T08:00:00Z'},1)).code,null);
 });
 check('V49 new administration recovers explicit capsule unit even without a habitual quantity',()=>{
  const owner={user_id:'u',person_id:'p'},med={id:'m',...owner,forma_farmaceutica:'Cápsula',formato:'capsula',dosagem:'synthetic',estoque_unidade_medida:'caps.',estoque_quantidade:40};
  const review=m=>x.administrationReview(m,owner);
  const draft=m=>x.preferredNewAdministrationDraft(review(m));
  assert.equal(draft(med).code,'capsule');assert.equal(draft(med).unitReviewed,true);
  assert.equal(draft(med).quantity,'');assert.equal(x.compatibleNewDoseQuantity(review(med),'capsule'),null);
  assert.equal(draft({...med,forma_farmaceutica:undefined}).code,'capsule');
  for(const patch of [{formato:'comprimido'},{estoque_unidade_medida:'mg'},{forma_farmaceutica:'solução'},{person_id:'foreign'},{contexto_clinico_m1:{dose_habitual_r02:null}}])assert.equal(draft({...med,...patch}).code,null);
  const configured={...med,estoque_unidade_por_dose:2};
  assert.equal(x.compatibleNewDoseQuantity(review(configured),'capsule'),2);assert.equal(x.compatibleNewDoseQuantity(review(configured),'mg'),null);
  const historical=x.administrationReview(med,owner,{...row,tomado_em:'2026-11-25T08:00:00Z'});
  assert.equal(x.preferredNewAdministrationDraft(historical).code,null);
 });
 check('V50 counted receipt basis survives serialization and permits an exact compatible debit, without fabricating an old count',()=>{
  const cycle=require(path.join(dir,'stock-cycle.js')),context=require(path.join(dir,'stock-context.js')),stockEvidence=require(path.join(dir,'stock-evidence.js')),chronology=require(path.join(dir,'stock-chronology.js'));
  const owner={user_id:'u',person_id:'p'},scope={...owner,medicationId:'m'},fresh='f002d3fe-ce87-43e9-a5a7-cf4ef4d7c59d';
  const before={id:'m',...owner,forma_farmaceutica:'capsula',formato:'capsula',dosagem:'synthetic',estoque_unidade_medida:'cápsulas',estoque_quantidade:0,updated_at:'2026-11-25T08:00:00Z'};
  assert.equal(cycle.cycleAfterAcquisition(before,{added:40},()=>fresh),null);
  assert.equal(cycle.cycleAfterAcquisition(before,{added:40,countedCurrentStock:40},()=>fresh),null);
  const basis=cycle.cycleAfterAcquisition(before,{added:40,countedCurrentStock:40,countProof:cycle.captureStockCount(before)},()=>fresh);
  assert.equal(basis,fresh);
  const med=JSON.parse(JSON.stringify({...before,estoque_ciclo_id:basis,estoque_quantidade:40,updated_at:'2026-11-25T09:00:00Z',synced:true}));
  const review=x.administrationReview(med,owner),unit=units.declareDoseUnit('capsule','declared'),now='2026-11-25T10:00:00Z';
  assert.equal(x.preferredNewAdministrationDraft(review).code,'capsule');
  assert.deepEqual(x.previewNewAdministrationStock(review,1,unit,now),{quantity:39,unit:'capsule'});
  const stock=context.observedStockContext(med,scope);
  const policy=chronology.automaticAdministrationStock({stock,revision:med.updated_at,actualAt:now,asOf:now,proof:null,quantity:1,unit});
  assert.equal(policy.adjustStock,true);assert.equal(policy.requireRegisteredStock,true);
  const debit=stockEvidence.planStockChange({identity:{...scope,doseId:'d'},stock,previous:null,wasTaken:false,willBeTaken:true,quantity:1,unit,asOf:now,...policy});
  assert.equal(debit.kind,'ready');assert.equal(debit.delta,1);assert.equal(debit.next.state,'applied');
  for(const patch of [{estoque_ciclo_id:null},{estoque_quantidade:0},{estoque_unidade_medida:'mg'},{person_id:'foreign'},{updated_at:now}])assert.equal(x.previewNewAdministrationStock(x.administrationReview({...med,...patch},owner),1,unit,now),null);
  assert.equal(x.previewNewAdministrationStock(review,41,unit,now),null);
  assert.throws(()=>cycle.cycleAfterAcquisition({...before,updated_at:now},{added:40,countedCurrentStock:40,countProof:cycle.captureStockCount(before)},()=>fresh));
 });
 // Execute the actual Home event handler, not an independently rewritten approximation.
 const ts=require(process.env.VAULT_TYPESCRIPT||'typescript');
 const source=ts.createSourceFile('page.tsx',fs.readFileSync(path.join(root,'app/page.tsx'),'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 let handler,persisted;function find(node){if(ts.isVariableDeclaration(node)&&node.name.getText(source)==='handleResolveDosePendente')handler=node.initializer;if(ts.isVariableDeclaration(node)&&node.name.getText(source)==='persistResolveDosePendente')persisted=node.initializer;ts.forEachChild(node,find);}find(source);assert(handler);assert(persisted);
 const compiled=ts.transpileModule('const persistResolveDosePendente='+persisted.getText(source)+';const handle='+handler.getText(source)+';return handle;', {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const actualTime=require(path.join(dir,'review-intent.js')).civilDoseInstant;
 const feedbackSource=fs.readFileSync(path.join(root,'lib/user-operation-feedback.ts'),'utf8');
 const feedbackAst=ts.createSourceFile('feedback.ts',feedbackSource,ts.ScriptTarget.Latest,true);
 const feedbackDecl=feedbackAst.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='administrationFeedback');assert(feedbackDecl);
 const administrationFeedback=new Function(ts.transpileModule(feedbackDecl.getText(feedbackAst).replace(/^export /,'')+';return administrationFeedback;',{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText)();
 const slot={medicamentoId:'m',data:scope.data,horario:scope.horario,review:empty};
 const actualUnit=units.declareDoseUnit('tablet','declared'),actualAt='2026-11-25T12:00:00Z';
 const confirmed={kind:'now',confirmedAt:actualAt,confirmation:{quantity:2,unit:actualUnit,adjustStock:true},requireRegisteredStock:true};
 function setup({savedPatch={},lock=false,foreign=false,fail=false,premium=true,mode=premium?'premium':'legacy',care=true,rotate=false}={}){
  const credited=[],careIdentityRef={current:'synthetic-scope'},careSelection=care?{scope:'synthetic-scope'}:null;const notices=[],writes=[],feedback=[],processing=[],lockRef={current:lock},scopeRef={current:foreign?{...scope,person_id:'foreign'}:scope};
  const repo={setStatus:async input=>{writes.push(input);if(fail)throw Error('write failed');return 'new';},getById:async()=>{if(rotate)careIdentityRef.current='rotated-scope';return {id:'new',...scope,quantidade:2,...actualUnit,tomado_em:actualAt,...savedPatch}}};
  const h=new Function('doseResolutionLockRef','setProcessandoDoseId','homeDoseScopeRef','assertHomeReviewScope','doseLogsRepository','civilDoseInstant','readDoseUnit','trigger','console','macro02Mode','hoje','showToast','administrationFeedback','careIdentityRef','careSelection','setCareVerified','homeReviewKey',compiled)(lockRef,v=>processing.push(v),scopeRef,x.assertHomeReviewScope,repo,actualTime,units.readDoseUnit,v=>feedback.push(v),{error(){}},mode,scope.data,(...args)=>notices.push(args),administrationFeedback,careIdentityRef,careSelection,update=>credited.push(update({scope:'synthetic-scope',keys:[]})),x.homeReviewKey);
  return {h,writes,feedback,processing,lockRef,notices,credited};
 }
 async function behavior(label,fn){await fn();n++;console.log('PASS '+label);}
 await behavior('Home actual handler confirms only matching readback',async()=>{const a=setup();await a.h(slot,confirmed);assert.equal(a.writes.length,1);assert.equal(a.writes[0].expected,null);assert.equal(a.writes[0].requireRegisteredStock,true);assert.equal(a.writes[0].automaticStock,true);assert.equal(a.notices.length,1);assert.equal(a.notices[0][1],'warning');assert.equal(a.notices[0][0],'Tomada registrada. Estoque requer conciliação.');assert.match(a.notices[0][6].join(' '),/conciliação necessária/);assert.deepEqual(a.feedback,['vibrate']);assert.equal(a.lockRef.current,false);assert.equal(a.processing.at(-1),null);});
 await behavior('Collective items persist and propagate failures silently for the batch summary',async()=>{
   const ok=setup(); await ok.h(slot,confirmed,'collective');
   assert.equal(ok.writes.length,1); assert.deepEqual(ok.notices,[]); assert.deepEqual(ok.feedback,[]);
   const failed=setup({fail:true}); await assert.rejects(failed.h(slot,confirmed,'collective'),/write failed/);
   assert.deepEqual(failed.notices,[]); assert.deepEqual(failed.feedback,[]); assert.equal(failed.lockRef.current,false);
 });
 await behavior('Home actual handler distinguishes durable stock receipt from pending sync',async()=>{const a=setup({savedPatch:{estoque_movimento:{state:'applied'},synced:false}});await a.h(slot,confirmed);assert.equal(a.notices[0][1],'info');assert.equal(a.notices[0][0],'Tomada registrada.');assert.match(a.notices[0][6].join(' '),/Estoque atualizado.*Sincronização pendente/);assert.deepEqual(a.feedback,['success']);});
 await behavior('Home actual handler rejects contradictory or wrong-identity readback',async()=>{for(const savedPatch of [{id:'wrong'},{person_id:'other'},{quantidade:3},{tomado_em:'2026-11-25T13:00:00Z'},{unidade_dose:'drop'}]){const a=setup({savedPatch});await assert.rejects(a.h(slot,confirmed),/conferência/);assert.deepEqual(a.feedback,['error']);assert.equal(a.lockRef.current,false);}});
 await behavior('Home actual handler rejects overlap before writing and never emits success',async()=>{const a=setup({lock:true});await assert.rejects(a.h(slot,confirmed),/andamento/);assert.equal(a.writes.length,0);assert.equal(a.feedback.length,0);assert.equal(a.lockRef.current,true);});
 await behavior('Home actual handler rejects profile change and releases lock',async()=>{const a=setup({foreign:true});await assert.rejects(a.h(slot,confirmed),/Pessoa ou dose mudou/);assert.equal(a.writes.length,0);assert.equal(a.lockRef.current,false);});
 await behavior('Home actual handler propagates stock constraint and verifies no-take',async()=>{const a=setup({savedPatch:{tomado_em:undefined,ignorado_em:actualAt,motivo:'sem_estoque'}});await a.h(slot,{kind:'ignored',motivo:'sem_estoque',requireKnownEmptyStock:true});assert.equal(a.writes[0].requireKnownEmptyStock,true);assert.equal(a.writes[0].onlyIfPending,true);assert.equal(a.writes[0].adjustStock,false);assert.deepEqual(a.feedback,['success']);});
 await behavior('Home actual handler releases lock on writer failure without success',async()=>{const a=setup({fail:true});await assert.rejects(a.h(slot,confirmed),/write failed/);assert.deepEqual(a.feedback,['error']);assert.equal(a.lockRef.current,false);});
 await behavior('dormant actual Home handler writes legacy without fabricating a unit',async()=>{const a=setup({premium:false,savedPatch:{unidade_dose:undefined,unidade_dose_rotulo:undefined,fonte_unidade:undefined}});await a.h(slot,{kind:'now',confirmedAt:actualAt});assert.equal(a.writes[0].unit,undefined);assert.equal(a.writes[0].expected,null);assert.deepEqual(a.feedback,['success']);});
 await behavior('dormant actual Home handler refuses rather than drops explicit Premium declarations',async()=>{const a=setup({premium:false});await assert.rejects(a.h(slot,confirmed),/Premium ainda não confirmada/);assert.equal(a.writes.length,0);});
 await behavior('unverified authority blocks both write branches',async()=>{const a=setup({mode:'hold'});await assert.rejects(a.h(slot,confirmed),/autoridade/);assert.equal(a.writes.length,0);assert.deepEqual(a.feedback,['error']);});
 await behavior('Premium requires an explicit confirmation',async()=>{const a=setup();await assert.rejects(a.h(slot,{kind:'now',confirmedAt:actualAt}),/quantidade e a unidade/);assert.equal(a.writes.length,0);});
 await behavior('Care progress credits only the canonical successful readback',async()=>{const ok=setup();await ok.h(slot,confirmed,'collective');assert.equal(ok.credited.length,1);assert.deepEqual(ok.credited[0].keys,[x.homeReviewKey(slot.review)]);for(const options of [{fail:true},{savedPatch:{id:'wrong'}}]){const a=setup(options);await assert.rejects(a.h(slot,confirmed,'collective'));assert.equal(a.credited.length,0);}});
 await behavior('Care progress discards late owner results and does not add work to normal reviews',async()=>{for(const options of [{rotate:true},{care:false}]){const a=setup(options);await a.h(slot,confirmed,'collective');assert.equal(a.writes.length,1);assert.equal(a.credited.length,0);}});
 console.log('MACRO02_HOME_REVIEW_PASS='+n);
}finally{fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1;});
