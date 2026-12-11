'use strict';
// Actual acquisition repository, Dexie transaction, R6 outbox/transport adapter and Brain.
// Only authentication/authority and remote RPC are synthetic; no live patient or cloud write.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
process.env.TZ='UTC';
require('fake-indexeddb/auto');const Dexie=require('dexie').default;
const db=new Dexie('vault-ce13-acquisition');
const id=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0'),uid=id(1),pid=id(2),epoch=id(3),mid=id(4),wid=id(5);
const stores=['persons','medicamentos','renovacoes','retiradas','a1_prescription_links','fornecimentos','fornecimento_ciclos','fornecimento_itens','fornecimento_documentos','farmacias','medicos','locais','syncQueue','doseLogs','tratamentos','registros_saude','consultas','exames','cirurgias','cids','documents'];
db.version(1).stores(Object.fromEntries(stores.map(t=>[t,'id,user_id,person_id,[user_id+person_id],renovacao_origem_id,document_id,renovacao_atual_id,ciclo_id,chave,[payload.user_id+payload.person_id+payload.id],[payload.user_id+payload.person_id+payload.medicamento_id]'])));
let failQueue=false,failRemote=false,badAck=false;const accepted=new Map();
db.syncQueue.hook('creating',()=>{if(failQueue)throw Error('synthetic outbox failure');});
const ack=c=>({format:'macro02-compound-ack-r6',account_id:uid,epoch,operation_id:c.operation_id,request:c,committed:true,stock:c.stock?{version:2,operationId:c.stock.operationId,stock:c.stock.stockAfter,stockRevision:c.stock.stockRevisionAfter,stockReference:c.stock.stockReferenceAfter,stockSnapshot:c.stock.afterCount,acquisition:c.stock.acquisition,medicationPatch:c.stock.medicationPatch??{},withdrawal:c.stock.withdrawalAfter??null}:null,metadata:c.metadata.map(m=>({format:'macro02-metadata-ack-r5',account_id:uid,epoch,operation_id:m.operation_id,request:m,committed:true}))});
const supabase={auth:{onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),getUser:async()=>({data:{user:{id:uid}},error:null})},rpc(name,{p_intent:c}){assert.equal(name,'vault_macro02_commit_compound_r6');return {async abortSignal(){if(!accepted.has(c.operation_id))accepted.set(c.operation_id,structuredClone(ack(c)));else assert.deepEqual(accepted.get(c.operation_id).request,c);if(failRemote)throw Error('lost response');const data=structuredClone(accepted.get(c.operation_id));if(badAck)data.operation_id=id(99);return {data,error:null,status:200};}};}};
const cache=new Map();
function load(file){file=path.resolve(file);if(!/\.tsx?$/.test(file))return require(file);if(cache.has(file))return cache.get(file).exports;const m=new Module(file,module);cache.set(file,m);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m.require=name=>{
 if(name==='@/lib/db')return {db};
 if(name==='@/lib/sync/macro02-authority')return {prepareMacro02ClinicalWrite:async()=>({writer:'premium',epoch,assertCurrent:async()=>{},assertFinalQueue:async()=>{}})};
 if(name==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:{id:uid}},error:null})};
 if(name==='@/lib/supabase/client')return {supabase};
 if(name==='@/lib/sync/enfileirarOperacao'){const real=load('lib/sync/enfileirarOperacao.ts');return {...real,enfileirarOperacao:async(...args)=>{return real.enfileirarOperacao(...args);}};}
 if(name.startsWith('@/')||name.startsWith('.')){const base=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name);const resolved=[base+'.ts',base+'.tsx',path.join(base,'index.ts'),base].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());if(!resolved)throw Error('Unknown dependency '+name);return load(resolved);}
 return require(name);};m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);return m.exports;}

(async()=>{
 const repo=load('lib/repositories/renovacoes.ts').renovacoesRepository,transport=load('lib/sync/macro02-compound-r6.ts'),{compoundFromQueueR6}=load('lib/dose-premium/cutover-compound-r6.ts'),{loadHealthInsightContext}=load('lib/health-intelligence/context.ts'),{gerarInsightsSaude}=load('lib/health-insights.ts'),{reconcileBrainV5}=load('lib/health-intelligence/brain-v5.ts');
 const day=new Date().toISOString().slice(0,10),at=day+'T00:00:00Z',common={user_id:uid,person_id:pid,created_at:at,updated_at:at,synced:true};
 const med={...common,id:mid,nome:'Medicamento QA',dosagem:'1 unidade QA',status:'ativo',tipo_uso:'continuo',estoque_quantidade:0,estoque_unidade_medida:'comprimidos',estoque_unidade_por_dose:1,estoque_horarios:['08:00'],formato:'comprimido',cores:['#AABBCC'],estoque_ciclo_id:id(8),estoque_data_referencia:day,macro02_stock_managed:true};
 await db.persons.add({id:pid,user_id:uid});await db.medicamentos.add(med);
 await db.retiradas.add({...common,id:wid,medicamento_id:mid,medicamento_nome:med.nome,medicamento_dosagem:med.dosagem,data:day,tipo:'sus',status:'agendada',reagendamentos:[],a3_location_changes:[]});
 const manufacturer=load('lib/medications/manufacturer-experience.ts'),transition=load('lib/medications/manufacturer-transition-m129.ts');
 const input={person_id:pid,medicamento_id:mid,data:day,data_aquisicao:day,quantidade:45,tipo_aquisicao:'sus',observacoes:manufacturer.attachManufacturerMetadata('Synthetic receipt',{manufacturer:'Aché'})},opts={somenteAquisicao:true,retiradaId:wid,captureManufacturerAppearance:true};
 const insights=async()=>gerarInsightsSaude(await loadHealthInsightContext(pid,day,uid),{asOf:new Date()});
 const stockId='renovacao-estoque-'+mid,find=rows=>rows.find(i=>i.insight_id===stockId);
 const initial=reconcileBrainV5(pid,await insights(),[],new Date().toISOString());assert(find(initial));assert.equal(find(initial).state,'active');
 await assert.rejects(repo.create({...input,data_aquisicao:'9999-01-01'},opts),/futura/);
 failQueue=true;await assert.rejects(repo.create(input,opts),/synthetic outbox failure/);failQueue=false;
 assert.equal(await db.renovacoes.count(),0);assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,0);assert.equal((await db.retiradas.get(wid)).status,'agendada');assert.equal(await db.syncQueue.count(),0);
 const rid=await repo.create(input,opts);assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,45);assert.equal((await db.retiradas.get(wid)).renovacao_realizada_id,rid);
 const initialReceipt=await db.renovacoes.get(rid),visualSnapshot=transition.readManufacturerTransitionM129(initialReceipt.observacoes,rid);
 assert.deepEqual(visualSnapshot.appearanceBefore,{format:'comprimido',colors:['#AABBCC']});assert.equal(visualSnapshot.startedAt,null);assert.equal(visualSnapshot.assessment,'unknown');assert.equal(manufacturer.stripManufacturerMetadata(initialReceipt.observacoes),'Synthetic receipt');
 assert.equal(await repo.create(input,opts),rid);assert.equal(await db.renovacoes.count(),1);assert.equal(await db.syncQueue.count(),1);assert.deepEqual(await db.renovacoes.get(rid),initialReceipt);
 const q=(await db.syncQueue.toArray())[0],c=compoundFromQueueR6(q);assert(c);assert.equal(c.stock.stockAfter.balance,45);assert.equal(c.stock.acquisition.observacoes,initialReceipt.observacoes);
 const closed=reconcileBrainV5(pid,await insights(),initial,new Date().toISOString());assert.equal(find(closed).state,'resolved');
 failRemote=true;await assert.rejects(transport.sendCompoundR6(q,uid),/REMOTE_UNAVAILABLE/);failRemote=false;
 assert.equal(accepted.size,1);assert.deepEqual(await db.syncQueue.get(q.id),q);
 badAck=true;await assert.rejects(transport.sendCompoundR6(q,uid),/ACK/);badAck=false;
 assert.equal(await db.syncQueue.count(),1);assert.equal((await db.medicamentos.get(mid)).synced,false);
 const receipt=await transport.sendCompoundR6(q,uid);assert.equal(await transport.finalizeCompoundR6(q,receipt),true);
 assert.equal(await db.syncQueue.count(),0);assert.equal((await db.medicamentos.get(mid)).synced,true);assert.equal((await db.renovacoes.get(rid)).synced,true);assert.equal((await db.retiradas.get(wid)).synced,true);
 assert.equal(await transport.finalizeCompoundR6(q,receipt),false);assert.equal(accepted.size,1);assert.equal((await db.renovacoes.get(rid)).observacoes,initialReceipt.observacoes);
 assert.equal((await db.medicamentos.get(mid)).estoque_quantidade,45);
 assert.equal(find(reconcileBrainV5(pid,await insights(),closed,new Date().toISOString())).state,'resolved');
 // Physical V24 regression: factual acquisition with no legacy medication
 // snapshot, already linked to a completed withdrawal; metadata-only edits
 // must not generate stock movements, change history or reconcile planning.
 const oldAcquisition=await db.renovacoes.get(rid);
 await db.renovacoes.update(rid,{medicamento_nome:null,medicamento_dosagem:null});
 const beforeEdit=await db.renovacoes.get(rid),beforeStock=await db.medicamentos.get(mid),beforeWithdrawal=await db.retiradas.get(wid);
 const notes=manufacturer.mergeManufacturerAcquisitionEditM128(beforeEdit.observacoes,'Synthetic metadata correction',undefined);
 failQueue=true;
 await assert.rejects(repo.update(rid,pid,{observacoes:notes}),/synthetic outbox failure/);
 failQueue=false;
 assert.deepEqual(await db.renovacoes.get(rid),beforeEdit);
 assert.equal(await db.syncQueue.count(),0);
 await assert.rejects(repo.update(rid,id(99),{observacoes:notes}));
 await repo.update(rid,pid,{observacoes:notes,medicamento_id:mid,data:beforeEdit.data,tipo_aquisicao:beforeEdit.tipo_aquisicao,exige_nova_receita:false});
 const edited=await db.renovacoes.get(rid);
 assert.equal(edited.observacoes,notes);assert.equal(manufacturer.stripManufacturerMetadata(edited.observacoes),'Synthetic metadata correction');assert.deepEqual(transition.readManufacturerTransitionM129(edited.observacoes,rid),visualSnapshot);
 const withoutEditable=({observacoes,updated_at,synced,...protectedFields})=>protectedFields;
 assert.deepEqual(withoutEditable(edited),withoutEditable(beforeEdit));
 assert.deepEqual(await db.medicamentos.get(mid),beforeStock);
 assert.deepEqual(await db.retiradas.get(wid),beforeWithdrawal);
 const mq=(await db.syncQueue.toArray())[0],intent=mq.payload.macro02_metadata;
 assert.equal(intent.changes.length,1);
 assert.equal(intent.changes[0].kind,'prescription-edit');
 assert.equal(intent.changes[0].after.quantidade,oldAcquisition.quantidade);
 assert.equal(intent.changes[0].after.medicamento_nome,null);
 assert.equal(await db.renovacoes.count(),1);
 console.log('V24 existing acquisition metadata + real Dexie + rollback + outbox + historical links PASS');
 // RX04: actual document repository first, then the canonical R6 receipt.
 const med2={...med,id:id(40),nome:'Receita QA',estoque_quantidade:7,estoque_ciclo_id:id(41)};
 await db.medicamentos.add(med2);
 const docRepo=load('lib/repositories/documents.ts').documentsRepository;
 const docInput={id:id(42),person_id:pid,category_id:'saude',type:'receita',title:'QA only',metadata:{prescription_date:day,dosage:med2.dosagem,medicamento_id:med2.id},attachments:[],is_favorite:false,entidade_tipo:'medicamento',entidade_id:med2.id};
 const beforeDocMed=await db.medicamentos.get(med2.id),beforeDocQueue=await db.syncQueue.count();
 failQueue=true;await assert.rejects(docRepo.create(docInput,{deferPrescriptionPromotion:true}),/synthetic outbox failure/);failQueue=false;
 assert.equal(await db.documents.get(docInput.id),undefined);assert.deepEqual(await db.medicamentos.get(med2.id),beforeDocMed);
 const documentId=await docRepo.create(docInput,{deferPrescriptionPromotion:true});assert.equal(documentId,docInput.id);
 assert.deepEqual(await db.medicamentos.get(med2.id),beforeDocMed);
 assert.equal(await db.syncQueue.count(),beforeDocQueue+1);
 const {countMacro02ActivePending}=load('lib/dose-premium/cutover-active-queue-r5.ts');
 let classified=countMacro02ActivePending(await db.syncQueue.toArray(),uid,epoch);assert.equal(classified.legacy,0);assert.equal(classified.unclassified,0);
 const rxInput={person_id:pid,medicamento_id:med2.id,document_id:documentId,data:day};
 const rxOptions={somenteReceita:true,canonicalPrescriptionDocument:true};
 failQueue=true;await assert.rejects(repo.create(rxInput,rxOptions),/synthetic outbox failure/);failQueue=false;
 assert(await db.documents.get(documentId));assert.deepEqual(await db.medicamentos.get(med2.id),beforeDocMed);
 assert.equal((await db.renovacoes.where('document_id').equals(documentId).toArray()).length,0);
 const rxId=await repo.create(rxInput,rxOptions),rxMed=await db.medicamentos.get(med2.id);
 assert.equal(rxMed.document_id,documentId);assert.equal(rxMed.estoque_quantidade,7);assert.equal(rxMed.estoque_ciclo_id,med2.estoque_ciclo_id);
 const n=await db.syncQueue.count();assert.equal(await repo.create(rxInput,rxOptions),rxId);assert.equal(await db.syncQueue.count(),n);
 assert.equal((await db.renovacoes.where('document_id').equals(documentId).toArray()).length,1);
 const rxCompound=(await db.syncQueue.toArray()).map(compoundFromQueueR6).find(c=>c?.kind==='prescription');
 assert(rxCompound);assert.equal(rxCompound.stock,null);assert.equal(rxCompound.medication_after.document_id,documentId);
 classified=countMacro02ActivePending(await db.syncQueue.toArray(),uid,epoch);assert.equal(classified.legacy,0);assert.equal(classified.unclassified,0);
 await assert.rejects(repo.create({...rxInput,medicamento_id:mid},rxOptions),/documento/);
 const supply=load('lib/repositories/healthSupply.ts').healthSupplyRepository,cycle=id(51),processId=id(52),withdrawal=id(53);
 await db.fornecimento_ciclos.add({...common,id:cycle,processo_id:processId});
 await db.fornecimento_itens.add({...common,id:id(54),ciclo_id:cycle,medicamento_id:med2.id});
 await db.retiradas.add({...common,id:withdrawal,medicamento_id:med2.id,fornecimento_id:processId,fornecimento_ciclo_id:cycle,status:'agendada'});
 const linkStock=await db.medicamentos.get(med2.id),linkWithdrawal=await db.retiradas.get(withdrawal),linkQueue=await db.syncQueue.count();
 failQueue=true;await assert.rejects(supply.linkDocument(pid,cycle,documentId,'receita',withdrawal),/synthetic outbox failure/);failQueue=false;
 assert.equal(await db.fornecimento_documentos.count(),0);assert.equal(await db.syncQueue.count(),linkQueue);
 const link=await supply.linkDocument(pid,cycle,documentId,'receita',withdrawal);
 assert.equal(await supply.linkDocument(pid,cycle,documentId,'receita',withdrawal),link);
 assert.equal(await db.fornecimento_documentos.count(),1);assert.equal(await db.syncQueue.count(),linkQueue+1);
 assert.deepEqual(await db.medicamentos.get(med2.id),linkStock);assert.deepEqual(await db.retiradas.get(withdrawal),linkWithdrawal);
 await db.documents.add({...docInput,id:id(55),user_id:uid,entidade_id:mid});
 await assert.rejects(supply.linkDocument(pid,cycle,id(55),'receita',withdrawal),/outro medicamento/);
 console.log('RX04_DOCUMENT_ONLY_CANONICAL_RECEIPT_IDEMPOTENT_PASS');
 console.log('CE13 real acquisition + Dexie rollback + withdrawal idempotence + R6 lost response/ACK/finalization + actual Brain closure PASS (synthetic remote)');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>db.delete());
