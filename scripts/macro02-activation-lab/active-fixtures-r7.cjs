'use strict';
// Generate real wire requests from the production client modules, not hand-authored SQL JSON.
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),cache=new Map();
function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);new Function('module','exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports,n=>n.startsWith('@/')?load(n.slice(2)+'.ts'):n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports;}
const {makeMacro02CompoundR6,projectCompoundRow,assertCompoundAckR6,compoundQueueAnchorR6}=load('lib/dose-premium/cutover-compound-r6.ts');
const {classifyActiveBackupR7,verifyExtendedBackupR7}=load('lib/dose-premium/active-receipt-recovery-r7.ts');
const {captureStockCount}=load('lib/dose-premium/stock-cycle.ts'),{observedStockContext}=load('lib/dose-premium/stock-context.ts'),{acquisitionWire,acquisitionMedicationPatch,withdrawalReceiptWire}=load('lib/dose-premium/acquisition-wire.ts');
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`,uid=id(1),pid=id(2),epoch=id(3),at='2026-11-26T12:00:00Z',later='2026-11-26T12:01:00Z';
const common={user_id:uid,person_id:pid,created_at:at,updated_at:at,synced:true};
const next=(r,p={})=>({...r,updated_at:later,synced:false,...p});
function build(kind,i,liquid=false,independent=false){let n=i*100+20;const newId=()=>id(++n);const mid=id(i*100+4),rxid=id(i*100+5),wid=id(i*100+6),scope={user_id:uid,person_id:pid,medicationId:mid};
 const med={...common,id:mid,nome:'Synthetic',dosagem:'1mg',estoque_quantidade:10,estoque_unidade_medida:liquid?'gotas':'comprimido',macro02_stock_managed:false,estoque_ciclo_id:null,estoque_data_referencia:'2026-11-26'};
 if(independent)Object.assign(med,{tipo_aquisicao:'sus',farmacia:'Synthetic habitual',data_retorno_sus:'2026-12-26'});
 let after,rx,withdrawal,link,s,previous,existingWithdrawal;
 function stock(a,b,mode,extra={}){return {version:2,mode,operationId:id(i*100+30),previous:null,after:null,stockBefore:observedStockContext(a,scope),stockAfter:observedStockContext(b,scope),stockRevisionBefore:a.updated_at,stockRevisionAfter:b.updated_at,stockReferenceAfter:b.estoque_data_referencia??null,beforeCount:captureStockCount(a),afterCount:captureStockCount(b),acquisition:null,countedCurrentStock:null,initialStockQuantity:null,sequence:1,predecessor:null,...extra};}
 if(kind==='adjustment'){after=next(med,{nome:'Synthetic edit',estoque_quantidade:8,macro02_stock_managed:true});s=stock(med,after,kind);}
 if(kind==='acquisition'||kind==='acquisition-unquantified'){rx=next({...common,id:rxid,medicamento_id:mid,data:'2026-11-26',tipo_aquisicao:'sus',quantidade:kind==='acquisition'?(liquid?500:3):null,data_aquisicao:'2026-11-26',data_proxima_retirada:'2026-12-26',a3_location_changes:[],exige_nova_receita:false});after=next(med,{...(kind==='acquisition'?{estoque_quantidade:liquid?510:13,macro02_stock_managed:true}:{}),data_retorno_sus:'2026-12-26'});if(kind==='acquisition')s=stock(med,after,kind,{acquisition:acquisitionWire(rx),medicationPatch:acquisitionMedicationPatch(med,after)});withdrawal={before:null,after:next({...common,id:wid,medicamento_id:mid,renovacao_origem_id:rxid,data:'2026-12-26',status:'agendada',tipo:'sus',reagendamentos:[],a3_location_changes:[]})};}
 if(independent){
  const {supplyDecisionNotes}=load('lib/health-supply/independent-acquisition.ts');
  rx={...rx,tipo_aquisicao:'comprado',data_proxima_retirada:null,observacoes:supplyDecisionNotes('Synthetic independent',true)};
  after=next(med,{estoque_quantidade:13,macro02_stock_managed:true});
  s=stock(med,after,'acquisition',{acquisition:acquisitionWire(rx),medicationPatch:acquisitionMedicationPatch(med,after)});
  withdrawal=undefined;
  existingWithdrawal=projectCompoundRow('retiradas',{...common,id:wid,medicamento_id:mid,data:'2026-12-26',status:'agendada',tipo:'sus'});
 }
 if(liquid){
  const {calculateLiquidPackageSS7,writePackageEvidenceSS7}=load('lib/health-supply/package-evidence-ss7.ts');
  rx.observacoes=writePackageEvidenceSS7('Synthetic', {...calculateLiquidPackageSS7(1,20,25,'gotas'),medicationId:mid,confirmedAt:later});
  existingWithdrawal=projectCompoundRow('retiradas',{...common,id:id(i*100+14),medicamento_id:mid,data:'2026-11-26',status:'agendada',tipo:'sus'});
  const completed={...existingWithdrawal,status:'realizada',renovacao_realizada_id:rxid,quantidade_retirada:500,realizada_em:later,updated_at:later};
  Object.assign(s,{acquisition:acquisitionWire(rx),withdrawalId:existingWithdrawal.id,withdrawalBefore:withdrawalReceiptWire(existingWithdrawal),withdrawalAfter:withdrawalReceiptWire(completed)});
 }
 if(kind==='prescription'){rx=next({...common,id:rxid,medicamento_id:mid,data:'2026-11-26',a3_location_changes:[]});after=next(med,{data_receita:'2026-11-26'});previous=projectCompoundRow('renovacoes',{...common,id:id(i*100+9),medicamento_id:mid,data:'2026-11-25',a3_location_changes:[]});link={...common,id:id(i*100+10),medicamento_id:mid,renovacao_anterior_id:previous.id,renovacao_atual_id:rxid,tipo:'renovacao',origem:'relato_pessoal',observacoes:null,deleted_at:null,synced:false};}
 const c=makeMacro02CompoundR6({kind,uid,epoch,before:liquid?{...med,tratamento_ids:[id(9201)]}:med,after:liquid?{...after,tratamento_ids:[id(9201)]}:after,stock:s,rx:kind==='acquisition'?undefined:rx,withdrawal,link,newId});return {c,after,rx,withdrawal,link,previous,existingWithdrawal};}
const fixtures={adjustment:build('adjustment',1),acquisition:build('acquisition',2),unquantified:build('acquisition-unquantified',3),prescription:build('prescription',4),rollback:build('acquisition',5),race:build('adjustment',6),projected:build('acquisition',7,true),independent:build('acquisition',10,false,true)};
const sqlj=x=>`$wire$${JSON.stringify(x)}$wire$::jsonb`;
const insert=(table,row)=>`INSERT INTO public.${table} SELECT * FROM jsonb_populate_record(NULL::public.${table},${sqlj(row)});`;
const dir=process.argv[2];if(!dir)throw Error('output dir required');fs.mkdirSync(dir,{recursive:true});
if(process.argv[3]==='verify'){
 for(const k of ['adjustment','acquisition','unquantified','prescription']){const f=fixtures[k],ack=JSON.parse(fs.readFileSync(path.join(dir,k+'.ack.json'),'utf8')),ledger=JSON.parse(fs.readFileSync(path.join(dir,k+'.ledger.json'),'utf8'));assertCompoundAckR6(f.c,ack);const q=compoundQueueAnchorR6(f.c);const rows={medicamentos:[f.after],renovacoes:f.rx?[f.rx]:[],retiradas:f.withdrawal?[f.withdrawal.after]:[],a1_prescription_links:f.link?[f.link]:[]};verifyExtendedBackupR7(uid,[q],rows);assert.deepEqual(classifyActiveBackupR7(uid,epoch,[q],ledger).confirmed,[f.c.operation_id]);}
 console.log('MACRO02_REAL_PG_WIRE_AND_BACKUP_RECEIPTS_PASS=4');process.exit(0);
}
// V51: legacy operation UUID is deliberately different from count cycle UUID.
// The only source of the proof is a real committed canonical stock envelope.
const v51scope={user_id:uid,person_id:pid,medicationId:id(804)},v51basis=id(830),v51op=id(831);
const v51before={...common,id:v51scope.medicationId,nome:'Synthetic V51',dosagem:'1 mg',estoque_quantidade:10,estoque_unidade_medida:'comprimido',macro02_stock_managed:false,estoque_ciclo_id:null,estoque_data_referencia:'2026-11-26'};
const v51count={...v51before,estoque_quantidade:10,estoque_ciclo_id:v51basis,macro02_stock_managed:true,updated_at:later,synced:false};
const {parseStockAtomicIntent,parseAtomicIntent,assertAtomicAck}=load('lib/dose-premium/atomic-envelope.ts');
const count=parseStockAtomicIntent({version:2,mode:'count',operationId:v51op,previous:null,after:null,stockBefore:observedStockContext(v51before,v51scope),stockAfter:observedStockContext(v51count,v51scope),stockRevisionBefore:at,stockRevisionAfter:later,stockReferenceAfter:v51count.estoque_data_referencia,predecessor:null,sequence:1,beforeCount:captureStockCount(v51before),afterCount:captureStockCount(v51count),acquisition:null,countedCurrentStock:10,initialStockQuantity:null});
const requestSql=(i)=>`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nSELECT public.vault_macro02_commit_atomic_r5('${epoch}',${sqlj(i)});\n`;
fs.writeFileSync(path.join(dir,'v51-count.sql'),requestSql(count));
fs.writeFileSync(path.join(dir,'v51-count-proof.sql'),`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nSELECT public.vault_macro02_read_stock_count_v51('${epoch}','${pid}','${v51scope.medicationId}','${v51basis}');\n`);
const acquiredAt='2026-11-26T12:02:00Z',v51acquired={...v51count,estoque_quantidade:13,updated_at:acquiredAt};
const v51acq=acquisitionWire({...common,id:id(805),medicamento_id:v51scope.medicationId,data:'2026-11-26',data_aquisicao:'2026-11-26',tipo_aquisicao:'comprado',quantidade:3,updated_at:acquiredAt,created_at:acquiredAt});
const acquisition=parseStockAtomicIntent({version:2,mode:'acquisition',operationId:id(832),previous:null,after:null,stockBefore:observedStockContext(v51count,v51scope),stockAfter:observedStockContext(v51acquired,v51scope),stockRevisionBefore:later,stockRevisionAfter:acquiredAt,stockReferenceAfter:v51acquired.estoque_data_referencia,predecessor:v51op,sequence:2,beforeCount:captureStockCount(v51count),afterCount:captureStockCount(v51acquired),acquisition:v51acq,medicationPatch:{},countedCurrentStock:null,initialStockQuantity:null});
fs.writeFileSync(path.join(dir,'v51-acquisition.sql'),requestSql(acquisition));
// The browser-side actual instant falls between count and the latest medication
// revision; only the legacy count receipt makes it comparable.
const actual='2026-11-26T12:01:30Z',asOf='2026-11-26T12:03:00Z';
const chrono=load('lib/dose-premium/stock-chronology.ts'),writer=load('lib/dose-premium/writer-contract.ts'),unit=load('lib/dose-premium/historical-unit.ts').declareDoseUnit('tablet','declared');
const makeDose=proof=>{
 const stock=observedStockContext(v51acquired,v51scope);
 const policy=chrono.automaticAdministrationStock({stock,revision:acquiredAt,actualAt:actual,asOf,proof,quantity:1,unit});
 assert.equal(policy.adjustStock,true);
 const prepared=writer.prepareClinicalWrite({identity:{id:id(806),user_id:uid,person_id:pid,medicamento_id:v51scope.medicationId,data:'2026-11-26',horario:'12:01'},expected:null,status:'taken',actualAt:actual,quantity:1,unit,asOf,origin:'sos',...policy},null,stock);
 const dose=parseAtomicIntent({version:1,operationId:id(833),previous:null,after:{...prepared.next,created_at:asOf,updated_at:asOf},stockBefore:stock,stockAfter:{...stock,balance:prepared.stockAfter},stockRevisionBefore:acquiredAt,stockRevisionAfter:asOf,stockReferenceAfter:v51acquired.estoque_data_referencia,delta:prepared.delta,sequence:3,predecessor:id(832)});
 assert.equal(dose.delta,1);return dose;
};
if(process.argv[3]==='v51-prepare'){
 const proof=chrono.countChronologyFromCycleReceipt(JSON.parse(fs.readFileSync(path.join(dir,'v51-proof.json'),'utf8')),observedStockContext(v51acquired,v51scope),epoch);
 assert(proof&&proof.at===later);
 const dose=makeDose(proof);
 fs.writeFileSync(path.join(dir,'v51-dose.sql'),requestSql(dose));
 fs.writeFileSync(path.join(dir,'v51-dose.json'),JSON.stringify(dose));process.exit(0);
}
if(process.argv[3]==='v51-verify'){
 const dose=JSON.parse(fs.readFileSync(path.join(dir,'v51-dose.json'),'utf8')),ack=JSON.parse(fs.readFileSync(path.join(dir,'v51-dose-ack.json'),'utf8'));
 assertAtomicAck(dose,ack);assert.equal(ack.stock.balance,12);
 assert.deepEqual(ack,JSON.parse(fs.readFileSync(path.join(dir,'v51-dose-retry.json'),'utf8')));
 console.log('V51_PG17_LEGACY_RECEIPT_ACQUISITION_RETRO_DOSE_RETRY_PASS');process.exit(0);
}
const seed=[insert('medicamentos',projectCompoundRow('medicamentos',v51before))];for(const [name,f] of Object.entries(fixtures)){
 seed.push(insert('medicamentos',name==='projected'?{...f.c.medication_before,tratamento_ids:[]}:f.c.medication_before));
 if(f.previous)seed.push(insert('renovacoes',f.previous));
 if(f.existingWithdrawal)seed.push(insert('retiradas',f.existingWithdrawal));
}
seed.push(`INSERT INTO public.tratamentos(id,user_id,person_id,nome) VALUES ('${id(9201)}','${uid}','${pid}','Synthetic linked treatment');`);
seed.push(`INSERT INTO public.medicamento_tratamentos(medicamento_id,tratamento_id) VALUES ('${fixtures.projected.c.medication_before.id}','${id(9201)}');`);
// P0: the real reviewed ordinary-update planner feeds the existing R5
// metadata CAS. The historical request is not submitted and has no receipt.
const {projectResidualMetadataRow}=load('lib/dose-premium/cutover-metadata-batch.ts');
const {planLegacyMedicationRecoveryR5}=load('lib/dose-premium/legacy-medication-recovery-r5.ts');
const legacyBase={...common,id:id(1104),nome:'Synthetic P0 relation',dosagem:'1mg',estoque_quantidade:10,estoque_unidade_medida:'comprimido',macro02_stock_managed:false,estoque_ciclo_id:null,tratamento_ids:[]};
const legacyLocal={...legacyBase,synced:false,updated_at:later,tratamento_ids:[id(9201)]};
const {synced:legacySynced,...legacyPayload}=legacyLocal;
const legacyItem={id:id(1130),chave:'medicamentos:'+legacyLocal.id,table:'medicamentos',operation:'update',payload:legacyPayload,created_at:at,updated_at:later,failed:true};
const legacyRemote=projectResidualMetadataRow('medicamentos',legacyBase);
const legacyIntent=planLegacyMedicationRecoveryR5({uid,epoch,operationId:id(1131),item:legacyItem,local:legacyLocal,remote:legacyRemote}).intent;
const sameIntent=planLegacyMedicationRecoveryR5({uid,epoch,operationId:id(1132),item:legacyItem,local:legacyLocal,remote:projectResidualMetadataRow('medicamentos',legacyLocal)}).intent;
const laterLocal={...legacyLocal,tratamento_ids:[],updated_at:new Date(Date.parse(later)+60000).toISOString()};
const laterPlan=planLegacyMedicationRecoveryR5({uid,epoch,operationId:id(1134),item:legacyItem,local:laterLocal,remote:projectResidualMetadataRow('medicamentos',legacyLocal)});
if(!laterPlan.requiresReview||laterPlan.postimage!=='later-relations')throw Error('P0_LATER_RELATION_REVIEW_REQUIRED');
const laterIntent=laterPlan.intent;
seed.push(insert('medicamentos',legacyRemote));
const orphanLocal={...legacyBase,id:id(1140),document_id:null,synced:false};
const orphanRemote=projectResidualMetadataRow('medicamentos',orphanLocal),orphanDoc=id(1141);
const orphanItem={...legacyItem,id:id(1142),chave:'medicamentos:'+orphanLocal.id,payload:{...orphanLocal,document_id:orphanDoc}};
const orphanEvidence={documentId:orphanDoc,accountId:uid,personId:pid,medicationId:orphanLocal.id,localDocumentAbsent:true,localPrescriptionReferenceAbsent:true,pendingReferenceAbsent:true,remoteDocumentNotVisible:true,remotePrescriptionReferenceAbsent:true};
const orphanPlan=planLegacyMedicationRecoveryR5({uid,epoch,operationId:id(1143),item:orphanItem,local:orphanLocal,remote:orphanRemote,documentEvidence:orphanEvidence});
if(!orphanPlan.requiresReview||orphanPlan.postimage!=='detached-document')throw Error('P0_RX04_ORPHAN_REVIEW');
seed.push(insert('medicamentos',orphanRemote));
const datePlans=[];
for(const [choice,n] of [['cloud',1150],['local',1160]]){
 const dateLocal={...orphanLocal,id:id(n),data_receita:'2026-11-25',proxima_renovacao:'2026-12-25',updated_at:'2026-11-27T13:00:00Z'};
 const dateRemote=projectResidualMetadataRow('medicamentos',{...dateLocal,data_receita:'2026-11-20',proxima_renovacao:'2026-12-20',updated_at:'2026-11-26T13:00:00Z'});
 const dateItem={...orphanItem,id:id(n+1),chave:'medicamentos:'+dateLocal.id,payload:{...dateLocal,document_id:orphanDoc}};
 const dateDocEvidence={...orphanEvidence,medicationId:dateLocal.id};
 const dateEvidence={accountId:uid,personId:pid,medicationId:dateLocal.id,localPrescriptions:[],remotePrescriptions:[],localWithdrawals:[],remoteWithdrawals:[]};
 const plan=planLegacyMedicationRecoveryR5({uid,epoch,operationId:id(n+2),item:dateItem,local:dateLocal,remote:dateRemote,documentEvidence:dateDocEvidence,dateEvidence,dateChoice:choice});
 if(!plan.dateConflict||!plan.requiresReview)throw Error('P0_B2426_COMBINED_REVIEW');
 seed.push(insert('medicamentos',dateRemote));datePlans.push([choice,plan.intent]);
}
const metadataSql=i=>`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nSELECT public.vault_macro02_commit_metadata_r5(${sqlj(i)});\n`;
fs.writeFileSync(path.join(dir,'legacy-review.sql'),metadataSql(legacyIntent));
fs.writeFileSync(path.join(dir,'legacy-orphan.sql'),metadataSql(orphanPlan.intent));
fs.writeFileSync(path.join(dir,'legacy-orphan.json'),JSON.stringify(orphanPlan.intent));
for(const [choice,intent] of datePlans){
 fs.writeFileSync(path.join(dir,'legacy-date-'+choice+'.sql'),metadataSql(intent));
 fs.writeFileSync(path.join(dir,'legacy-date-'+choice+'.json'),JSON.stringify(intent));
}
fs.writeFileSync(path.join(dir,'legacy-review-same.sql'),metadataSql(sameIntent));
fs.writeFileSync(path.join(dir,'legacy-review-stale.sql'),metadataSql({...legacyIntent,operation_id:id(1133)}));
fs.writeFileSync(path.join(dir,'legacy-review.json'),JSON.stringify(legacyIntent));
fs.writeFileSync(path.join(dir,'legacy-review-same.json'),JSON.stringify(sameIntent));
fs.writeFileSync(path.join(dir,'legacy-review-later.sql'),metadataSql(laterIntent));
fs.writeFileSync(path.join(dir,'legacy-review-later.json'),JSON.stringify(laterIntent));
fs.writeFileSync(path.join(dir,'legacy-review-later-ledger.sql'),`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nSELECT public.vault_macro02_read_active_receipts_r7('${epoch}',ARRAY['${id(1134)}'::uuid]);\n`);
fs.writeFileSync(path.join(dir,'legacy-review-ledger.sql'),`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nSELECT public.vault_macro02_read_active_receipts_r7('${epoch}',ARRAY['${id(1131)}'::uuid,'${id(1132)}'::uuid]);\n`);
// Force a late collision on the withdrawal insert after the stock/acquisition
// writer has already run. The entire transaction and its receipts must roll back.
const collision={...fixtures.rollback.withdrawal.after,renovacao_origem_id:null};seed.push(insert('retiradas',projectCompoundRow('retiradas',collision)));
fs.writeFileSync(path.join(dir,'seed.sql'),seed.join('\n')+'\n');
for(const [k,f] of Object.entries(fixtures)){fs.writeFileSync(path.join(dir,k+'.json'),JSON.stringify(f.c));fs.writeFileSync(path.join(dir,k+'.sql'),`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nSELECT public.vault_macro02_commit_compound_r6(${sqlj(f.c)});\n`);fs.writeFileSync(path.join(dir,k+'.ledger.sql'),`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nSELECT public.vault_macro02_read_active_receipts_r7('${epoch}',ARRAY['${f.c.operation_id}'::uuid]);\n`);}
const rival=structuredClone(fixtures.race.c);rival.operation_id=id(699);rival.stock.operationId=id(698);rival.metadata[0].operation_id=id(697);rival.medication_after.nome='Rival';rival.metadata[0].changes[0].after.nome='Rival';fs.writeFileSync(path.join(dir,'rival.sql'),`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nSELECT public.vault_macro02_commit_compound_r6(${sqlj(rival)});\n`);
const bad=structuredClone(fixtures.unquantified.c);bad.operation_id=id(899);bad.medication_after.estoque_quantidade=99;fs.writeFileSync(path.join(dir,'bad-stock.sql'),`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nSELECT public.vault_macro02_commit_compound_r6(${sqlj(bad)});\n`);

const changedReplay=structuredClone(fixtures.adjustment.c);changedReplay.medication_after.nome='Changed replay';
fs.writeFileSync(path.join(dir,'changed-replay.sql'),`SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${uid}',false) \\g /dev/null\nSELECT public.vault_macro02_commit_compound_r6(${sqlj(changedReplay)});\n`);
