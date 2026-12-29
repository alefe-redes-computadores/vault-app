'use strict';
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('node:assert/strict'),ts=require('typescript');const root=path.resolve(__dirname,'..'),cache=new Map();let assertions=0;
function load(file){file=path.resolve(root,file);if(!file.startsWith(root+'/lib/'))throw Error('Read-only domain dependency outside lib');if(!file.endsWith('.ts'))file+='.ts';if(cache.has(file))return cache.get(file);const exports={};cache.set(file,exports);const r=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});assert.equal(r.diagnostics.length,0);vm.runInNewContext(r.outputText,{exports,require:id=>id.startsWith('@/')?load(id.slice(2)):id.startsWith('.')?load(path.resolve(path.dirname(file),id)):(()=>{throw Error('Non-pure dependency '+id)})(),Date,Map,Set,JSON,Object,Array,String,Number,Math,Error,RegExp});return exports}
const care=load('lib/care-continuity/review.ts'),{homeReviewKey}=load('lib/dose-premium/home-review.ts');const scope={user_id:'synthetic-owner',person_id:'synthetic-person'},today='2026-12-11';
const row=(id,day='2026-12-09',hour='08:00')=>({medicamentoId:id,nome:'Mesmo nome',data:day,horario:hour,review:{scope:{...scope,medicamento_id:id,data:day,horario:hour},expected:null,blocked:null,suggestedQuantity:1}});
const eq=(a,b)=>{assert.deepStrictEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));assertions++};
const rows=[row('a'),row('b'),row('a','2026-12-10'),row('b','2026-12-10'),row('c','2026-12-10')];
const p=care.projectCareContinuity(rows,scope,today);eq(p.pending.length,5);eq(p.days.length,2);eq(p.period,{from:'2026-12-09',to:'2026-12-10'});eq(p.byMedication.length,3);eq(p.byDate.length,2);
const foreign=row('other');foreign.review.scope.user_id='other-owner';const otherPerson=row('other-person');otherPerson.review.scope.person_id='other-person';
eq(care.projectCareContinuity([...rows,foreign,otherPerson,row('today',today),row('future','2026-12-12')],scope,today).pending.length,5);
eq(care.projectCareContinuity([rows[0],rows[0]],scope,today).pending.length,1);
const changed={...rows[0],review:{...rows[0].review,suggestedQuantity:2}};const ambiguous=care.projectCareContinuity([rows[0],changed],scope,today);eq(ambiguous.pending.length,0);eq(ambiguous.exceptions.length,2);
for(const invalid of [row('bad','2026-02-30'),row('bad','2026-12-09','25:00'),{...row('bad'),review:{...row('bad').review,scope:{...row('bad').review.scope,medicamento_id:'different'}}}]){const v=care.projectCareContinuity([invalid],scope,today);eq(v.pending.length,0);eq(v.exceptions.length,1)}
const blocked={...rows[0],review:{...rows[0].review,blocked:'Synthetic conflict'}};eq(care.projectCareContinuity([blocked],scope,today).exceptions.length,1);
eq(care.projectCareContinuity(rows,{...scope,person_id:''},today).pending.length,0);eq(care.projectCareContinuity(rows,scope,'invalid').pending.length,0);
for(const period of [{from:'2026-12-10',to:'2026-12-09'},{from:'2026-12-09',to:today},{from:'2026-02-30',to:'2026-12-10'}])eq(care.validCarePeriod(period,today),false);
const range={from:'2026-12-10',to:'2026-12-10'};eq(care.projectCareContinuity(rows,scope,today,range).pending.length,3);eq(care.projectCareContinuity([],scope,today,{from:'2020-01-01',to:'2020-12-31'}).pending.length,0);
const keys=p.pending.map(x=>homeReviewKey(x.review)),session={scope,period:p.period,keys};eq(care.careReviewProgress(session,scope,p.pending,[]),{total:5,reviewed:0,remaining:5,changed:0});eq(care.careReviewProgress(session,scope,p.pending.slice(1),[]),{total:5,reviewed:0,remaining:4,changed:1});eq(care.careReviewProgress(session,scope,p.pending.slice(1),[keys[0],keys[0]]),{total:5,reviewed:1,remaining:4,changed:0});eq(care.careReviewProgress(session,{...scope,person_id:'other'},p.pending,keys).reviewed,0);
eq(care.careReviewSelection(p.pending,scope,keys).keys,keys);for(const selected of [[],[keys[0],keys[0]],['unknown']]){assert.throws(()=>care.careReviewSelection(p.pending,scope,selected));assertions++}
const signature=care.careSuggestionSignature(p.pending,scope,today);eq(signature,care.careSuggestionSignature([...p.pending].reverse(),scope,today));eq(care.isCareSuggestionDismissed(scope,signature),false);care.dismissCareSuggestion(scope,signature);eq(care.isCareSuggestionDismissed(scope,signature),true);eq(care.isCareSuggestionDismissed({...scope,person_id:'other'},signature),false);eq(care.isCareSuggestionDismissed(scope,signature+'changed'),false);
let seed=713;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};for(let n=0;n<120;n++){const input=Array.from({length:Math.floor(rnd()*90)},(_,i)=>Object.freeze(row('m'+(i%13),'2026-12-'+String(1+Math.floor(rnd()*10)).padStart(2,'0'),String(i%24).padStart(2,'0')+':00')));Object.freeze(input);const before=JSON.stringify(input),result=care.projectCareContinuity(input,scope,today);eq(result.byDate.flatMap(g=>g.items).map(x=>homeReviewKey(x.review)).sort(),result.byMedication.flatMap(g=>g.items).map(x=>homeReviewKey(x.review)).sort());eq(JSON.stringify(input),before)}
const loose=load('lib/care-continuity/drafts.ts');
const draft={id:'draft-a',scope,medicationId:'a',day:'2026-12-08',hour:'09:00',status:'draft'};
const resumeSignature=loose.careDraftResumeSignature([draft],scope);
eq(loose.careDraftResumeSignature([],scope),"");
eq(loose.careDraftResumeSignature([{...draft,status:"persisted"}],scope),"");
eq(loose.careDraftResumeSignature([draft],{...scope,person_id:"other"}),"");
care.dismissCareSuggestion(scope,resumeSignature,"care-resume");
eq(care.isCareSuggestionDismissed(scope,resumeSignature,"care-resume"),true);
eq(care.isCareSuggestionDismissed(scope,loose.careDraftResumeSignature([{...draft,id:"new-draft"}],scope),"care-resume"),false);
eq(care.isCareSuggestionDismissed(scope,resumeSignature),false);
const staged=loose.addCareLooseDraft([],draft,scope,today);eq(staged.length,1);eq(loose.looseDraftProgress(staged,scope),{drafts:1,reviewed:0,persisted:0});
for(const invalid of [{...draft,scope:{...scope,person_id:'other'}},{...draft,day:today},{...draft,hour:'25:00'},{...draft,status:'persisted'}]){assert.throws(()=>loose.addCareLooseDraft([],invalid,scope,today));assertions++}
assert.throws(()=>loose.addCareLooseDraft(staged,{...draft,id:'duplicate'},scope,today));assertions++;
eq(loose.looseDraftProgress([{...draft,status:'reviewed'},{...draft,id:'unverified',status:'persisted'}],scope).persisted,0);
eq(loose.looseDraftProgress([{...draft,status:'persisted',receipt:{id:'verified-local-receipt',day:draft.day,hour:draft.hour}}],scope).persisted,1);
eq(loose.looseDraftProgress(staged,{...scope,user_id:'other'}),{drafts:0,reviewed:0,persisted:0});
console.log(JSON.stringify({assertions,baseline:'814a0e32818fecad3e5bd45e50dd1fa83939a57b',scope:'Actual read-only care projection, versioned selection and explicit-progress domain; synthetic rows only'},null,2));

const inboxDomain=load('lib/notification-inbox/domain.ts');
const stamp='2026-12-11T10:00:00.000Z',comm={id:'cn02-'+'a'.repeat(64),user_id:scope.user_id,person_id:scope.person_id,category:'insights',destination:{kind:'brain',id:'qa'},title:'QA',body:'QA',created_at:stamp,produced_at:stamp};
eq(inboxDomain.inboxPresentationKind(comm),'insight');
eq(inboxDomain.inboxPresentationKind({...comm,source_key:comm.id}),'priority');
eq(inboxDomain.inboxPresentationKind({...comm,category:'documentos',destination:{kind:'documento',id:'qa'}}),'information');
eq(inboxDomain.inboxPresentationKind({...comm,category:'doses',destination:{kind:'rotina',id:'hoje'},scheduled_for:stamp}),'priority');
eq(inboxDomain.inboxPresentationKind({...comm,source_key:comm.id,cancelled_at:stamp}),'history');
eq(inboxDomain.isInboxPriorityUnread({...comm,source_key:comm.id,read_at:stamp}),false);
eq(inboxDomain.isInboxPriorityUnread({...comm,source_key:comm.id,dismissed_at:stamp}),false);
eq(inboxDomain.isInboxPriorityUnread({...comm,source_key:comm.id,produced_at:undefined,scheduled_for:stamp}),false);
const priority={...comm,id:'cn02-'+'b'.repeat(64),source_key:'cn02-'+'b'.repeat(64)};
const projection=inboxDomain.inboxUnreadProjection([comm,priority,{...priority,read_at:stamp}]);
eq(projection.unread.length,2);eq(projection.priorityUnread.length,1);eq(projection.otherUnread.length,1);eq(projection.priorityUnread[0].id,priority.id);
const discovery=load('lib/health-intelligence/feature-discovery.ts');
const fixture=(id,fields={})=>({id,...scope,...fields});
const context={userId:scope.user_id,personId:scope.person_id,hoje:today,medicamentos:[fixture('med')],documentos:[fixture('doc',{type:'receita',category_id:'saude'}),fixture('visit-doc',{type:'laudo',category_id:'saude'})],renovacoes:[fixture('rx',{medicamento_id:'med',document_id:'doc',data:'2026-12-08'})],consultas:[fixture('visit',{status:'realizada',data:'2026-12-07',document_id:'visit-doc'})],retiradas:[fixture('pickup',{medicamento_id:'med',status:'agendada',data:'2026-12-14'})],tratamentos:[fixture('treat',{status:'ativo',data_inicio:'2026-12-01'})],registrosSaude:[fixture('sleep',{tipo:'sono',source:'health_connect',source_record_id:'com.sec.android.app.shealth:sono:qa',data:'2026-12-10',horario:'08:00'})]};
const snapshot=JSON.stringify(context),opps=discovery.projectFeatureOpportunities(context,scope);
eq(opps.length,5);eq(JSON.stringify(context),snapshot);
eq(discovery.visibleFeatureOpportunities(opps,new Set(),false).map(x=>x.id),opps.slice(0,3).map(x=>x.id));
eq(discovery.visibleFeatureOpportunities(opps,new Set(opps.slice(0,3).map(x=>x.id)),false).map(x=>x.id),opps.slice(3).map(x=>x.id));
eq(discovery.visibleFeatureOpportunities(opps,new Set(opps.map(x=>x.id)),false),[]);
const categoryMasked={...context,documentos:[...context.documentos,fixture('wrong-category',{type:'receita',category_id:'other'})],renovacoes:[...context.renovacoes,fixture('newer-rx',{medicamento_id:'med',document_id:'wrong-category',data:today})]};
eq(discovery.projectFeatureOpportunities(categoryMasked,scope).find(x=>x.id==='linked-prescription')?.href,'/saude/documentos/detalhes?id=doc');
eq(opps.map(x=>x.href),['/saude/documentos/detalhes?id=doc','/saude/documentos/detalhes?id=visit-doc','/saude/retiradas/detalhes?id=pickup','/saude/tratamentos/detalhes?id=treat','/saude/registros/detalhes?id=sleep']);
eq(discovery.projectFeatureOpportunities(context,{...scope,person_id:'another'}),[]);
eq(discovery.projectFeatureOpportunities(context,{...scope,user_id:'another'}),[]);
eq(discovery.projectFeatureOpportunities({...context,hoje:'2026-02-30'},scope),[]);
eq(discovery.projectFeatureOpportunities({...context,documentos:[...context.documentos,fixture('doc',{type:'receita',category_id:'saude'})]},scope).some(x=>x.id==='linked-prescription'),false);
eq(discovery.projectFeatureOpportunities({...context,documentos:context.documentos.map(x=>({...x,person_id:'another'}))},scope).filter(x=>x.tone==='document').length,0);
eq(discovery.projectFeatureOpportunities({...context,retiradas:[{...context.retiradas[0],realizada_em:stamp}]},scope).some(x=>x.id==='future-withdrawal'),false);
eq(discovery.projectFeatureOpportunities({...context,retiradas:[{...context.retiradas[0],data:today}]},scope).some(x=>x.id==='future-withdrawal'),false);
eq(discovery.projectFeatureOpportunities({...context,registrosSaude:[{...context.registrosSaude[0],source_record_id:'unknown:sono:qa'}]},scope).some(x=>x.id==='imported-sleep'),false);
eq(discovery.projectFeatureOpportunities({...context,hoje:'2026-12-12'},scope).map(x=>x.signature),opps.map(x=>x.signature));
eq(discovery.projectFeatureOpportunities({...context,retiradas:[{...context.retiradas[0],data:'2026-12-15'}]},scope).find(x=>x.id==='future-withdrawal').signature===opps.find(x=>x.id==='future-withdrawal').signature,false);
care.dismissCareSuggestion(scope,'feature-material','linked-prescription');eq(care.isCareSuggestionDismissed(scope,'feature-material','linked-prescription'),true);eq(care.isCareSuggestionDismissed(scope,'feature-material','future-withdrawal'),false);eq(care.isCareSuggestionDismissed(scope,'feature-material'),false);
const capabilityIds=new Set();for(const group of discovery.FEATURE_GROUPS)for(const item of group.items){assert(!capabilityIds.has(item.id));capabilityIds.add(item.id);const route=item.href.split('?')[0];assert(fs.existsSync(path.join(root,'app',route==='/'?'page.tsx':route.slice(1)+'/page.tsx')),'Missing capability route '+route);assertions+=2;}
console.log(JSON.stringify({assertions,scope:'Extended synthetic CN03/CN05, CD07/CX01, route existence, isolation, immutable projection and independent dismissal slots'},null,2));

const directory=load('lib/navigation/clinical-directory-m150.ts');
const mappedRoutes=new Set([...directory.clinicalDirectoryM150,...directory.clinicalAdditionalSectionsM150].flatMap(g=>g.items.map(i=>i.href)));
eq(discovery.FEATURE_GROUPS.flatMap(g=>g.items).filter(i=>mappedRoutes.has(i.href)).length,19);
const supplyContext={...context,documentos:[...context.documentos,fixture('supply-doc',{category_id:'saude',type:'laudo'})],fornecimento:{processos:[fixture('process',{status:'ativo'})],ciclos:[fixture('cycle',{processo_id:'process',status:'preparando'})],itens:[fixture('item',{processo_id:'process',ciclo_id:'cycle',medicamento_id:'med'})],documentos:[fixture('link',{processo_id:'process',ciclo_id:'cycle',document_id:'supply-doc',estado:'preenchido',updated_at:stamp})]}};
eq(discovery.projectFeatureOpportunities(supplyContext,scope).find(x=>x.id==='supply-document')?.href,'/saude/documentos/detalhes?id=supply-doc');
for(const key of ['processos','ciclos','itens','documentos']){const foreign={...supplyContext,fornecimento:{...supplyContext.fornecimento,[key]:supplyContext.fornecimento[key].map(row=>({...row,person_id:'foreign'}))}};eq(discovery.projectFeatureOpportunities(foreign,scope).some(x=>x.id==='supply-document'),false);}
const preference=load('lib/notification-preferences.ts');
eq(preference.normalizeDiscoveryPreferences({brain:false,home:'false',doses:false}),{brain:false,home:true});
eq(preference.normalizeDiscoveryPreferences(null),{brain:true,home:true});
eq(preference.discoveryPreferenceKey('a',''),null);
eq(preference.discoveryPreferenceKey('a:b','c')===preference.discoveryPreferenceKey('a','b:c'),false);
eq(preference.getVaultDiscoveryPreferences('u','p'),{brain:true,home:true});
eq(preference.setVaultDiscoveryPreference('u','p','brain',false),false);
const expandedContext={...context,documentos:[...context.documentos,fixture('exam-doc',{category_id:'saude',type:'laudo'}),fixture('surgery-doc',{category_id:'saude',type:'prontuario'})],exames:[fixture('exam',{data:'2026-12-09',document_id:'exam-doc'})],cirurgias:[fixture('surgery',{data:'2026-12-08',status:'realizada',document_id:'surgery-doc'})],registrosSaude:[...context.registrosSaude,fixture('steps',{tipo:'passos',source:'health_connect',source_record_id:'com.sec.android.app.shealth:passos:qa',data:'2026-12-10',horario:'09:00'})]};
const expanded=discovery.projectFeatureOpportunities(expandedContext,scope);
eq(expanded.length,8);
eq(expanded.find(x=>x.id==='exam-document').href,'/saude/documentos/detalhes?id=exam-doc');
eq(expanded.find(x=>x.id==='surgery-document').href,'/saude/documentos/detalhes?id=surgery-doc');
eq(expanded.find(x=>x.id==='imported-record').href,'/saude/registros/detalhes?id=steps');
eq(discovery.projectFeatureOpportunities({...expandedContext,exames:[{...expandedContext.exames[0],document_id:'doc'}]},scope).filter(x=>x.href==='/saude/documentos/detalhes?id=doc').length,1);
eq(discovery.projectFeatureOpportunities({...expandedContext,cirurgias:[{...expandedContext.cirurgias[0],status:'agendada'}]},scope).some(x=>x.id==='surgery-document'),false);
const originPresentation=load('lib/health-connect/record-origin-presentation.ts');
const recorded={...expandedContext.registrosSaude[0],device_id:'device'};
const device={...scope,id:'device',name:'Aparelho QA',capabilities:['sono']};
eq(originPresentation.recordOriginPresentation(recorded,device,scope.user_id,scope.person_id),{origin:'Samsung Health',linked:'Aparelho QA',limitation:'O aparelho físico de origem não é confirmado por este registro.'});
eq(originPresentation.recordOriginPresentation(recorded,{...device,person_id:'foreign'},scope.user_id,scope.person_id).linked,null);
eq(originPresentation.recordOriginPresentation(recorded,device,'foreign',scope.person_id),null);
eq(originPresentation.recordOriginPresentation({...recorded,source_record_id:'unknown:sono:qa'},device,scope.user_id,scope.person_id).origin,'Importação de saúde conectada');
console.log(JSON.stringify({assertions,scope:'Discovery preferences, document relationships, deduplication, source provenance, exact destinations'},null,2));

const feedbackST=load('lib/user-operation-feedback.ts');
for(const reason of ['unknown_quantity','unknown_unit','unknown_balance','incompatible_unit','unavailable_basis','explicit_no_adjustment']){
 const result=feedbackST.administrationFeedback({state:'not_applied',reason},false);
 eq(result.tone,'warning');eq(result.reviewStock,true);assert(result.detailLines.length===4);assertions++;
}
const historicalST=feedbackST.administrationFeedback({state:'not_applied',reason:'historical_review'},true);
eq(historicalST.tone,'info');eq(historicalST.reviewStock,true);assert.match(historicalST.message,/Sem nova baixa/);assertions++;
const appliedST=feedbackST.administrationFeedback({state:'applied'},false);eq(appliedST.tone,'info');assert.match(appliedST.detailLines.join(' '),/Sincronização pendente/);assertions++;
console.log(JSON.stringify({assertions,scope:'ST01/ST02 local receipt presentation, distinct no-movement dispositions; no automatic replay'},null,2));

// XXII: inventory is derived from the canonical Map and its curated extensions.
const registry=discovery.FEATURE_CAPABILITY_REGISTRY;
eq(registry.length,61);eq(new Set(registry.map(x=>x.id)).size,61);eq(new Set(registry.map(x=>x.href)).size,61);
eq(registry.filter(x=>x.policy==='curated').length,22);eq(registry.filter(x=>x.policy==='directory-only').length,39);
for(const entry of registry){const route=entry.href.split(/[?#]/)[0];assert(fs.existsSync(path.join(root,'app',route==='/'?'page.tsx':route.slice(1)+'/page.tsx')),'Missing registry route '+route);eq(entry.authority,'destination');}
const historic={...context,renovacoes:[...context.renovacoes,fixture('rx-prev',{medicamento_id:'med',data:'2026-12-01'})],prescriptionLinks:[fixture('link-rx',{medicamento_id:'med',renovacao_anterior_id:'rx-prev',renovacao_atual_id:'rx',tipo:'renovacao',updated_at:stamp})]};
eq(discovery.projectFeatureOpportunities(historic,scope).find(x=>x.id==='prescription-history')?.href,'/saude/renovacao/detalhes?id=rx');
for(const delta of [{person_id:'foreign'},{medicamento_id:'foreign'},{renovacao_anterior_id:'rx'},{renovacao_atual_id:'missing'},{updated_at:'2099-01-01T00:00:00Z'}])eq(discovery.projectFeatureOpportunities({...historic,prescriptionLinks:[{...historic.prescriptionLinks[0],...delta}]},scope).some(x=>x.id==='prescription-history'),false);
const shared=discovery.sharedFeatureOpportunities(historic,scope);eq(shared,discovery.projectFeatureOpportunities(historic,scope));assert.strictEqual(shared,discovery.sharedFeatureOpportunities(historic,scope));assert(Object.isFrozen(shared));
eq(discovery.sharedFeatureOpportunities(historic,{...scope,person_id:'foreign'}),[]);assert.notStrictEqual(shared,discovery.sharedFeatureOpportunities({...historic},scope));
console.log('XXII_CANONICAL_CAPABILITY_REGISTRY_SCOPED_RELATIONS_SHARED_PROJECTION_PASS');

const paused={accountId:scope.user_id,personId:scope.person_id,medicationId:draft.medicationId,day:draft.day,hour:draft.hour,now:false,quantity:2,extra:false,reason:'QA',unitChoice:null,quantityText:'2'};
const checkpoint=loose.applyCareLooseDraftCheckpoint(staged,draft.id,paused,scope,today);
eq(checkpoint[0].paused,paused);eq(checkpoint[0].status,'draft');eq(loose.looseDraftProgress(checkpoint,scope).persisted,0);
assert.strictEqual(loose.applyCareLooseDraftCheckpoint(checkpoint,draft.id,paused,scope,today),checkpoint);
for(const delta of [{personId:'other'},{accountId:'other'},{day:today},{hour:'25:00'},{now:true}])assert.strictEqual(loose.applyCareLooseDraftCheckpoint(checkpoint,draft.id,{...paused,...delta},scope,today),checkpoint);
const duplicateDraft={...draft,id:'draft-b',hour:'10:00'},two=[...checkpoint,duplicateDraft];
assert.strictEqual(loose.applyCareLooseDraftCheckpoint(two,draft.id,{...paused,hour:'10:00'},scope,today),two);
const confirmed=[{...checkpoint[0],status:'persisted',receipt:{id:'actual',day:draft.day,hour:draft.hour}}];
assert.strictEqual(loose.applyCareLooseDraftCheckpoint(confirmed,draft.id,{...paused,quantity:3},scope,today),confirmed);
const independentSupply=load('lib/health-supply/independent-acquisition.ts');
const purchase=fixture('purchase',{medicamento_id:'med',data:today,data_aquisicao:today,created_at:stamp,updated_at:stamp,tipo_aquisicao:'comprado',observacoes:independentSupply.supplyDecisionNotes('QA',true)});
const independentCtx={...context,renovacoes:[...context.renovacoes,purchase]};
eq(discovery.projectFeatureOpportunities(independentCtx,scope).find(x=>x.id==='independent-supply-history')?.href,'/saude/renovacao/detalhes?id=purchase');
for(const delta of [{person_id:'foreign'},{medicamento_id:'missing'},{data_aquisicao:'2099-01-01'},{created_at:'2026-12-01T00:00:00Z'},{observacoes:'QA'}])eq(discovery.projectFeatureOpportunities({...independentCtx,renovacoes:[...context.renovacoes,{...purchase,...delta}]},scope).some(x=>x.id==='independent-supply-history'),false);
const order=fixture('order',{created_at:stamp,deleted_at:null});
const examLink=fixture('exam-link',{consultation_id:'visit',order_id:'order',role:'origin',updated_at:stamp,deleted_at:null});
const canonicalCtx={...context,canonicalExams:{rows:[{order,items:[],sessions:[]}],consultationLinks:[examLink]}};
eq(discovery.projectFeatureOpportunities(canonicalCtx,scope).find(x=>x.id==='consultation-exam-order')?.href,'/saude/exames/pedidos?id=order');
for(const delta of [{person_id:'foreign'},{order_id:'missing'},{consultation_id:'missing'},{deleted_at:stamp},{updated_at:'2099-01-01T00:00:00Z'}])eq(discovery.projectFeatureOpportunities({...canonicalCtx,canonicalExams:{...canonicalCtx.canonicalExams,consultationLinks:[{...examLink,...delta}]}},scope).some(x=>x.id==='consultation-exam-order'),false);
eq(discovery.projectFeatureOpportunities({...canonicalCtx,canonicalExams:{...canonicalCtx.canonicalExams,rows:[...canonicalCtx.canonicalExams.rows,...canonicalCtx.canonicalExams.rows]}},scope).some(x=>x.id==='consultation-exam-order'),false);
eq(discovery.projectFeatureOpportunities({...canonicalCtx,consultas:[{...context.consultas[0],status:'agendada'}]},scope).some(x=>x.id==='consultation-exam-order'),false);
console.log('XXII_EDITOR_CHECKPOINT_AND_EXPLICIT_RELATIONAL_DISCOVERY_PASS');
