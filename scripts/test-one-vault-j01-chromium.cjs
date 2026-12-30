#!/usr/bin/env node
'use strict';
// J01 isolated Chromium fixture. No production auth, clinical data or network.
// Run with VAULT_BROWSER_MODULES pointing to a separate directory containing
// playwright-core, @sparticuz/chromium, esbuild and @fontsource/{inter,space-grotesk,ibm-plex-mono}.
// Uses real modal, repository,
// stock planner, outbox writer and browser IndexedDB; authority is a fixture.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),external=process.env.VAULT_BROWSER_MODULES;
if(!external)throw Error('Set VAULT_BROWSER_MODULES to the isolated browser package directory.');
const req=createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium:pw}=req('playwright-core');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-one-j01-'));
const evidence=process.env.VAULT_J01_EVIDENCE||path.join(os.tmpdir(),'vault-one-j01-evidence');
fs.mkdirSync(evidence,{recursive:true});
const authorityOnly=process.env.VAULT_J01_AUTHORITY_ONLY==='1',realAuthPerf=process.env.VAULT_J01_REAL_AUTH_PERF11==='1',perf09Only=process.env.VAULT_J01_PERF09_ONLY==='1';
// This harness is copied unchanged into the historical source checkout.
const localFirstSource=fs.readFileSync(path.join(root,'lib/sync/macro02-authority.ts'),'utf8').includes('.prepareLocalWrite(');
const fixture=[
"export const useExperiencePreferences=()=>({values:{medication_density:'compact'}});",
"import Dexie from 'dexie';",
"import {useLiveQuery} from 'dexie-react-hooks';",
"import {createMacro02DeviceAuthorityR5} from '@/lib/dose-premium/cutover-device-authority-r5';",
"import {readMacro02EnrollmentR5} from '@/lib/sync/macro02-enrollment-r5';",
"import {parseStockAtomicIntent} from '@/lib/dose-premium/atomic-envelope';",
"import {captureStockCount} from '@/lib/dose-premium/stock-cycle';",
"import {countChronologyFromReceipt} from '@/lib/dose-premium/stock-chronology';",
"export const qaTrace=[];",
"const gateEnabled=new URLSearchParams(location.search).has('receipt-gate');let releaseReceiptGate;const receiptGate=gateEnabled?new Promise(resolve=>{releaseReceiptGate=resolve}):Promise.resolve();export const openReceiptGate=()=>releaseReceiptGate?.();",
"export const basisFor=id=>'40000000-0000-4000-8000-'+id.slice(-12);",
"export const countAt=id=>id.endsWith('002')?'2026-11-25T10:30:00Z':'2026-11-24T00:00:00Z';",
"function fixtureReceipt(id,balance,unit){const basis=basisFor(id),at=countAt(id),beforeAt='2026-11-23T00:00:00Z';const stock={user_id:USER,person_id:PERSON,medicationId:id,basis,unit,balance},before={...stock,basis:''};const snap=(ctx,updated_at)=>captureStockCount({estoque_quantidade:ctx.balance,estoque_unidade_medida:unit==='capsule'?'cápsulas':'comprimidos',estoque_data_referencia:'2026-11-24',estoque_ciclo_id:ctx.basis||null,updated_at});const request=parseStockAtomicIntent({version:2,operationId:basis,mode:'count',previous:null,after:null,stockBefore:before,stockAfter:stock,stockRevisionBefore:beforeAt,stockRevisionAfter:at,stockReferenceAfter:'2026-11-24',predecessor:null,sequence:1,beforeCount:snap(before,beforeAt),afterCount:snap(stock,at),acquisition:null,countedCurrentStock:balance,initialStockQuantity:null});return {operation_id:basis,status:'committed',request,ack:{version:2,operationId:basis,stock,stockRevision:at,stockReference:'2026-11-24',stockSnapshot:request.afterCount,acquisition:null}};}",
"export const USER='10000000-0000-4000-8000-000000000001', PERSON='20000000-0000-4000-8000-000000000001', EPOCH='11111111-1111-4111-8111-111111111111';",
"export const db=new Dexie('one-vault-j01-synthetic');",
"db.version(1).stores({persons:'id,user_id',vital_drafts:'id,user_id,person_id,[user_id+person_id],expires_at',medicamentos:'id,user_id,person_id',doseLogs:'id,user_id,person_id,medicamento_id,data,horario,[user_id+person_id],[user_id+person_id+data]',syncQueue:'id, chave, table, operation, created_at, retry_count, failed, [payload.user_id+payload.person_id+payload.id], [payload.user_id+payload.person_id+payload.medicamento_id]',macro02_device_enrollment:'account_id'});",
"export const useAuth=()=>({user:{id:USER},loading:false});",
"export const useMedicamentos=()=>({medicamentos:useLiveQuery(()=>db.table('medicamentos').toArray(),[],[])});",
"export const useDoseLogs=(day)=>{const rows=useLiveQuery(()=>db.table('doseLogs').where('data').equals(day).toArray(),[day]);return {doseLogs:rows??[],isLoading:rows===undefined};};",
"export const useRouter=()=>({push:(href)=>{window.qaNavigation=href},replace:()=>{},back:()=>{}});export const usePathname=()=>'/';export const useSearchParams=()=>new URLSearchParams(location.search);",
"export const useToast=()=>({showToast:(message,type,duration,action,icon,operationKey,detailLines)=>{window.qaToast={message,type,duration,operationKey,detailLines};window.qaToastCount=(window.qaToastCount||0)+1;}});",
"export function DormantQuickDoseModal(){throw Error('unexpected legacy quick dose')} export function DormantSOSDoseModal(){throw Error('unexpected legacy SOS')}",
"export const useActivePersonId=()=>({activePersonId:PERSON});",
"export const useMacro02ModeR5=()=> 'premium';",
"export const useMacro02AuthorityStatusR5=()=>({mode:'premium',reason:'ready'});",
"export const getLocalFirstAuthUser=async()=>{const params=new URLSearchParams(location.search);const delay=params.get('surface')==='care-session'?Number(params.get('draft-delay')||0):0;if(delay>0&&delay<=250)await new Promise(resolve=>setTimeout(resolve,delay));return {data:{user:{id:USER}},error:null};};",
"const authDelay=new URLSearchParams(location.search).get('auth-delay'),testToken='synthetic-access-token';",
"async function authPort(name,value){const trace={stage:'auth-port',name,startedAt:performance.now(),outcome:'started'};qaTrace.push(trace);await new Promise(resolve=>setTimeout(resolve,Number(authDelay)));trace.outcome='verified';trace.endedAt=performance.now();trace.ms=trace.endedAt-trace.startedAt;return {data:value,error:null};}",
"export const supabase={auth:{getSession:async()=>({data:{session:{access_token:testToken,user:{id:USER}}},error:null}),getUser:token=>{if(token!==undefined&&token!==testToken)throw Error('fixture token');return authDelay===null?getLocalFirstAuthUser():authPort('getUser',{user:{id:USER}});},onAuthStateChange:()=>({data:{subscription:{unsubscribe:()=>{}}}})},rpc:(name,args)=>{if(name==='vault_macro02_read_enrollment_r5'){const call=()=>authPort('enrollment',enrollment);return {then:(yes,no)=>call().then(yes,no),setHeader:(key,value)=>{if(key.toLowerCase()!=='authorization'||value!=='Bearer '+testToken)throw Error('fixture bearer');return call();}};}return {abortSignal:async()=>{const trace={stage:'receipt-rpc',name,outcome:'started',startedAt:performance.now()};qaTrace.push(trace);const start=trace.startedAt;try{if(name!=='vault_macro02_read_active_receipts_r7'||args.p_epoch!==EPOCH||args.p_ids.length!==1){trace.outcome='unsupported';throw Error('fixture RPC scope')}if(new URLSearchParams(location.search).has('without-receipt')){trace.outcome='absent';return {data:null,error:'fixture without receipt'}}const suffix=args.p_ids[0].slice(-12),id='30000000-0000-4000-8000-'+suffix;const n=Number(suffix);if(n<1||n>4||basisFor(id)!==args.p_ids[0]){trace.outcome='unknown';return {data:null,error:'unknown count'}}await receiptGate;const delay=Number(new URLSearchParams(location.search).get('receipt-delay')||0);if(delay>0&&delay<=1000)await new Promise(resolve=>setTimeout(resolve,delay));const receipt=fixtureReceipt(id,[16,16,0,8][n-1],n===4?'tablet':'capsule');const data={account_id:USER,fence_id:'m02-active-receipts-r7:'+USER+':'+EPOCH,complete:true,rows:[receipt]};const proof=countChronologyFromReceipt(data,receipt.request.stockAfter,EPOCH);if(!proof||!proof.physical||proof.at!==countAt(id))throw Error('fixture receipt does not establish exact physical chronology');trace.outcome='verified';trace.at=proof.at;return {error:null,data};}catch(error){trace.error=String(error);throw error;}finally{trace.endedAt=performance.now();trace.ms=trace.endedAt-start;}}};}};",
"let scenario='premium';const enrollment={format:'macro02-enrollment-r3',account_id:USER,state:'premium',epoch:EPOCH,minimum_protocol:3,generation:2};const marker={format:'macro02-device-r5',account_id:USER,epoch:EPOCH,generation:2,local_sha256:'a'.repeat(64),remote_sha256:'b'.repeat(64)};",
"const core=createMacro02DeviceAuthorityR5({localAccount:async()=>USER,online:()=>true,readRemote:async()=>{if(authDelay!==null)return readMacro02EnrollmentR5(USER);await new Promise(r=>setTimeout(r,100));if(scenario==='unavailable'||scenario==='verified-unavailable')throw Error('fixture transport offline');return enrollment;},readDevice:async uid=>scenario==='hold'||scenario==='unavailable'?null:scenario==='invalid-marker'?{...marker,account_id:PERSON}:db.table('macro02_device_enrollment').get(uid),queue:()=>db.table('syncQueue').toArray(),readScopedRecord:async(uid,scope,allowMissing)=>{const [row,person]=await Promise.all([db.table('medicamentos').get(scope.medicationId),db.table('persons').get(scope.personId)]);if(uid!==USER||scope.personId!==PERSON||person?.user_id!==uid)return null;return allowMissing?row?null:'synthetic-new-scope':row?.user_id===uid&&row?.person_id===scope.personId?JSON.stringify({row,person}):null;}});export const recoverKnownDeviceR5=async()=>'stop';export const macro02DeviceAuthorityR5=()=>core;let observedMode=null;export const getObservedMacro02UIMode=(uid,person)=>observedMode?.uid===uid&&person&&observedMode.person===person?observedMode.mode:null;export const bindMacro02Display=(uid,person,mode)=>{if(observedMode?.uid===uid&&observedMode.mode===mode)observedMode.person=person;};export const rememberMacro02UIMode=(uid,mode)=>{if(observedMode?.uid===uid&&(observedMode.mode===mode||mode==='unavailable'))return;observedMode=mode==='premium'||mode==='legacy'?{uid,mode}:null;};export const seedDeviceMarker=()=>db.table('macro02_device_enrollment').put(marker);",
"for(const e of ['online','offline','pageshow','pagehide','vault:macro02-device'])window.addEventListener(e,()=>{if(e==='vault:macro02-device')observedMode=null;core.invalidate();});document.addEventListener('visibilitychange',()=>core.invalidate());",
"export const authorityScenario=(s,emit=true)=>{scenario=s;if(emit)window.dispatchEvent(new Event('vault:macro02-device'));};export const authorityProbe=()=>core.prepareWrite(USER).then(async a=>{await a.assertCurrent();await a.assertFinalQueue();return a.writer;},()=> 'blocked');export const localAuthorityProbe=()=>core.prepareLocalWrite(USER).then(async a=>{await a.assertCurrent();await a.assertFinalQueue();return a.localIntent?'local':a.writer;},()=> 'blocked');",
"export const prepareMacro02ClinicalWrite=async(uid,scope)=>{if(authDelay!==null)return core."+(localFirstSource?"prepareLocalWrite(uid,scope)":"prepareWrite(uid,scope)")+";if(uid!==USER)throw Error('fixture scope');return {writer:'premium',epoch:EPOCH,assertCurrent:async()=>{if(!Dexie.currentTransaction&&new URLSearchParams(location.search).has('collective'))await new Promise(resolve=>setTimeout(resolve,2));},assertFinalQueue:async()=>{}}};",
"export const runMacro02ResidualWrite=()=>{throw Error('unexpected residual writer')};",
"export const getLocalTodayISO=()=>new URLSearchParams(location.search).get('collective')?'2026-11-26':'2026-11-25';",
"export const useHapticFeedback=()=>({trigger:()=>{}});",
"export const medicamentosRepository={saveHabitualDoseUnit:async(id,personId,presentation,unit)=>{const row=await db.table('medicamentos').get(id);if(row?.user_id!==USER||row?.person_id!==personId)throw Error('fixture scope');await db.table('medicamentos').update(id,{contexto_clinico_m1:{versao:1,regimes:[],revisoes:[],dose_habitual_r02:unit?{presentation,unit}:null}});window.dispatchEvent(new Event('qa:medications'));},confirmStockCount:async()=>{throw Error('Fixture count port unavailable: no remote write asserted')}};"
].join('\n');
const entry=[
"import React,{useEffect,useState} from 'react';",
"import {createRoot} from 'react-dom/client';",
"import {PendingDosesModal} from '@/components/PendingDosesModal';",
"import {SOSDoseModal} from '@/components/saude/SOSDoseModal';",
realAuthPerf?"":"import {CareContinuity} from '@/components/care-continuity/CareContinuity';",
"import {QuickDoseModal} from '@/components/saude/QuickDoseModal';",
"import {CalculadoraGotas} from '@/components/saude/CalculadoraGotas';",
"import {MedicationPackageConversionSS7} from '@/components/saude/MedicationPackageConversionSS7';",
"import {MedicationStockOverview} from '@/components/saude/MedicationStockOverview';",
"import {doseLogsRepository} from '@/lib/repositories/doseLogs';",
"import {captureHomeDoseReview} from '@/lib/dose-premium/home-review';",
"import {db,USER,PERSON,EPOCH,getLocalTodayISO,authorityScenario,authorityProbe,localAuthorityProbe,seedDeviceMarker,basisFor,countAt,qaTrace,openReceiptGate} from './fixture';",
"const realPreflight=doseLogsRepository.assertCollectiveStock.bind(doseLogsRepository);doseLogsRepository.assertCollectiveStock=async(...args)=>{const trace={stage:'preflight',count:args[1].length,outcome:'started',startedAt:performance.now()};qaTrace.push(trace);const start=trace.startedAt;try{await realPreflight(...args);trace.outcome='ok';}catch(error){trace.outcome='rejected';trace.error=String(error);throw error;}finally{trace.endedAt=performance.now();trace.ms=trace.endedAt-start;}};",
"let lastCareInput=null,careCommitBeforeUi=null;const realCareWriter=doseLogsRepository.registrarTomadaAvulsa.bind(doseLogsRepository);doseLogsRepository.registrarTomadaAvulsa=async(input)=>{const result=await realCareWriter(input);if(input.careDraftCommit){lastCareInput=structuredClone(input);careCommitBeforeUi={id:result,rows:await db.table('vital_drafts').toArray(),logs:await db.table('doseLogs').count(),queue:await db.table('syncQueue').count()};}return result;};",
"const day=getLocalTodayISO();",
"const ids=['30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003'];",
"const collective=new URLSearchParams(location.search).get('collective');const slots=Array.from({length:Number(new URLSearchParams(location.search).get('slots')||14)},(_,i)=>({id:ids[collective?(i===2?1:0):i<10?0:i<12?1:2],day:collective?.startsWith('historical')?(i===0?'2026-11-23':i===1?'2026-11-25':day):day,hour:String(i).padStart(2,'0')+':00'}));",
"async function init(){await db.table('persons').put({id:PERSON,user_id:USER});await seedDeviceMarker();if(await db.table('medicamentos').count())return;for(let i=0;i<3;i++)await db.table('medicamentos').add({id:ids[i],user_id:USER,person_id:PERSON,nome:'QA '+['A','B','C'][i],dosagem:'1 mg',forma_farmaceutica:'capsula',formato:'capsula',contexto_clinico_m1:i===0||collective?{versao:1,regimes:[],revisoes:[],dose_habitual_r02:{presentation:['capsula','1 mg','capsula',''],unit:{unidade_dose:'capsule',unidade_dose_rotulo:null,fonte_unidade:'declared'}}}:undefined,tipo_uso:'continuo',status:'ativo',estoque_quantidade:collective==='insufficient'&&i===0?1:[16,16,0][i],estoque_ciclo_id:basisFor(ids[i]),estoque_unidade_medida:'cápsulas',estoque_data_referencia:'2026-11-24',updated_at:countAt(ids[i]),synced:true});}",
"async function load(){const meds=await db.table('medicamentos').toArray(),logs=await db.table('doseLogs').toArray();return slots.flatMap(s=>{if(logs.some(x=>x.medicamento_id===s.id&&x.data===s.day&&x.horario===s.hour&&(x.tomado_em||x.ignorado_em)))return [];const med=meds.find(x=>x.id===s.id);return [{medicamentoId:s.id,nome:med.nome,formato:'capsula',data:s.day,horario:s.hour,diaLabel:s.day===day?'Hoje':s.day==='2026-11-25'?'Ontem':'Anterior',stockUnavailable:med.estoque_quantidade===0,review:{...captureHomeDoseReview({user_id:USER,person_id:PERSON,medicamento_id:s.id,data:s.day,horario:s.hour},logs,1),stockRow:med,habitual:med.contexto_clinico_m1?.dose_habitual_r02,presentation:['capsula','1 mg','capsula','']}}];});}",
"async function resolve(d,r){const trace={stage:'writer',day:d.data,hour:d.horario,outcome:'started',startedAt:performance.now()};qaTrace.push(trace);const start=trace.startedAt;try{const at=r.kind==='scheduled'?new Date(d.data+'T'+d.horario+':00').toISOString():r.kind==='custom'?new Date(r.takenAtLocal).toISOString():(r.confirmedAt??new Date().toISOString());const id=await doseLogsRepository.setStatus({personId:PERSON,medicamentoId:d.medicamentoId,data:d.data,horario:d.horario,status:r.kind==='ignored'?'ignored':'taken',motivo:r.kind==='ignored'?r.motivo:undefined,tomadoEm:r.kind==='ignored'?undefined:at,quantidade:r.confirmation?.quantity,unit:r.confirmation?.unit,expected:d.review.expected,onlyIfPending:true,adjustStock:r.confirmation?.adjustStock??false,automaticStock:r.kind!=='ignored',requireRegisteredStock:r.requireRegisteredStock,requireKnownEmptyStock:r.requireKnownEmptyStock,collectivePreparation:r.collectivePreparation});trace.committedAt=performance.now();const row=await db.table('doseLogs').get(id);if(!row||row.person_id!==PERSON||row.medicamento_id!==d.medicamentoId)throw Error('fixture readback failed');trace.outcome='ok';trace.stockState=row.estoque_movimento?.state;trace.stockReason=row.estoque_movimento?.reason;}catch(error){trace.outcome='rejected';trace.error=String(error);throw error;}finally{trace.endedAt=performance.now();trace.ms=trace.endedAt-start;}}",
"window.qa={authorityScenario,authorityProbe,localAuthorityProbe,openReceiptGate,careCommit:()=>careCommitBeforeUi,replayCareCommit:async()=>{try{await realCareWriter(lastCareInput);return false}catch{return true}},drafts:()=>db.table('vital_drafts').toArray(),trace:()=>qaTrace.slice(),state:async()=>({meds:await db.table('medicamentos').toArray(),logs:await db.table('doseLogs').toArray(),queue:await db.table('syncQueue').toArray()}),duplicate:async()=>{const s=slots[0];try{await doseLogsRepository.setStatus({personId:PERSON,medicamentoId:s.id,data:day,horario:s.hour,status:'taken',tomadoEm:day+'T00:00:00Z',quantidade:1,unit:{unidade_dose:'capsule',unidade_dose_rotulo:null,fonte_unidade:'declared'},expected:null,onlyIfPending:true,adjustStock:true,requireRegisteredStock:true});return false}catch{return true}}};",
"const sosId='30000000-0000-4000-8000-000000000004';",
"window.qa.seedSOS=async(revision)=>{const med={id:sosId,user_id:USER,person_id:PERSON,nome:'QA SOS',tipo_uso:'sos',status:'ativo',dosagem:'5 mg',formato:'comprimido',forma_farmaceutica:'comprimido',estoque_quantidade:8,estoque_data_referencia:'2026-11-24',estoque_ciclo_id:basisFor(sosId),estoque_unidade_medida:'comp.',estoque_unidade_por_dose:1,contexto_clinico_m1:{versao:1,regimes:[],revisoes:[],dose_habitual_r02:{presentation:['comprimido','5 mg','comprimido',''],unit:{unidade_dose:'tablet',unidade_dose_rotulo:null,fonte_unidade:'declared'}}},updated_at:revision??'2026-11-24T00:00:00Z',synced:true};await db.table('medicamentos').put(med);};",
"window.qa.removeSOSCycle=async()=>db.table('medicamentos').update(sosId,{estoque_ciclo_id:null});",
"window.qa.seedHistoricalContinuous=async()=>{await window.qa.seedSOS('2026-11-25T10:00:00Z');await db.table('medicamentos').update(sosId,{tipo_uso:'continuo',nome:'QA CONT'});};",
"window.qa.seedDA01=async()=>{await window.qa.seedSOS('2026-11-25T15:00:00Z');await db.table('medicamentos').update(sosId,{nome:'QA DA01',dosagem:'Synthetic',forma_farmaceutica:'capsula',formato:'capsula',estoque_unidade_medida:'cápsulas',estoque_quantidade:40,estoque_unidade_por_dose:null,contexto_clinico_m1:undefined,synced:true});};",
"function AdminApp({surface}){const [open,setOpen]=useState(true),[mount,setMount]=useState(0);window.qaResume=(href)=>{window.history.replaceState(null,'',href);setMount(x=>x+1)};return <><output id='remaining'>0</output>{surface==='sos'?<SOSDoseModal isOpen={open} onClose={()=>setOpen(false)}/>:<QuickDoseModal key={mount} isOpen={open} preselectedMedicamentoId={sosId} initialSlot={surface==='quick-now'?undefined:{day:surface==='prior'?'2026-11-24':surface==='covered'?'2026-11-23':day,hour:'08:00'}} onReviewed={()=>{window.qaAdminReviewed=(window.qaAdminReviewed||0)+1}} onPersisted={row=>{window.qaAdminReceipt=row.id}} onClose={()=>setOpen(false)}/>}</>};",
realAuthPerf?"":"function CareApp(){const [meds,setMeds]=useState([]);useEffect(()=>{void init().then(()=>window.qa.seedSOS()).then(()=>db.table('medicamentos').toArray()).then(setMeds)},[]);return <CareContinuity scope={{user_id:USER,person_id:PERSON}} today={day} ready={meds.length>0} doses={[]} verifiedKeys={[]} returnRevision={0} medications={meds} onReview={()=>{throw Error('No projected pending row in this fixture')}} onAdd={()=>{throw Error('Unexpected route navigation')}} onIndividual={()=>{}}/>;}",
"function App(){const [rows,setRows]=useState([]),[ready,setReady]=useState(false);useEffect(()=>{void init().then(load).then(x=>{setRows(x);setReady(true)});const reload=()=>void load().then(setRows);window.addEventListener('qa:medications',reload);return()=>window.removeEventListener('qa:medications',reload)},[]);return <><output id='remaining'>{rows.length}</output>{ready&&<PendingDosesModal isOpen onClose={()=>{}} doses={rows} onResolveDose={async(d,r)=>{await resolve(d,r);const projection={stage:'projection-reload',startedAt:performance.now(),outcome:'started'};qaTrace.push(projection);const next=await load();projection.endedAt=performance.now();projection.ms=projection.endedAt-projection.startedAt;projection.outcome='ok';setRows(next)}} isProcessingDose={null} onExpand={()=>{}}/>}</>}",
"function DropEditor(){const [balance,setBalance]=useState(37),[bottles,setBottles]=useState('1'),[volume,setVolume]=useState('10'),[factor,setFactor]=useState('20');return <><output id='stock-draft'>{balance}</output><CalculadoraGotas applyMode='explicit' isAtivo onToggle={()=>{}} frascos={bottles} setFrascos={setBottles} mlTotal={volume} setMlTotal={setVolume} gotasPorMl={factor} setGotasPorMl={setFactor} onEstoqueCalculado={setBalance}/></>}",
"function StockConsumers(){const [med,setMed]=useState({id:'a',user_id:USER,person_id:PERSON,estoque_unidade_medida:new URLSearchParams(location.search).get('unit')||'comprimidos'}),[draft,setDraft]=useState(null);return <><button onClick={()=>{setMed({...med,id:'b',estoque_unidade_medida:'cápsulas'});setDraft(null)}}>Trocar medicamento</button><output id='package-draft'>{draft?JSON.stringify(draft):'nenhum'}</output><MedicationPackageConversionSS7 key={JSON.stringify([med.user_id,med.person_id,med.id,med.estoque_unidade_medida])} medication={med} draftKey={`qa-bottle:${med.id}:${med.estoque_unidade_medida}`} suggestedVolume={new URLSearchParams(location.search).has('suggest')?100:null} onApply={setDraft}/><MedicationStockOverview statusLabel='Informado' statusColor='text-ice' statusBackground='bg-surface' statusIcon={null} quantity={10} unit='ml' equivalentMl={null} negative={false} registeredBalance={10} sos={false} daysRemaining={40} dosesAvailable={40} hasStockProjection doseEstimatePossible doseQuantity={5} doseUnit='gotas' referenceDay='25/11/2026' dropsConversionMissing={false} formatQuantity={String}/></>}",
(realAuthPerf?"":"if(new URLSearchParams(location.search).get('surface')==='care-session'&&new URLSearchParams(location.search).has('drop-draft-mutant')){const vt=db.table('vital_drafts'),target=Object.prototype.hasOwnProperty.call(vt,'put')?vt:Object.getPrototypeOf(vt),realPut=target.put;target.put=function(row,...rest){if(this?.name==='vital_drafts'&&row&&typeof row==='object')return realPut.call(this,{...row,payload:[]},...rest);return realPut.call(this,row,...rest);};}")+
"const surface=new URLSearchParams(location.search).get('surface');createRoot(document.getElementById('root')).render("+ (realAuthPerf?"":"surface==='care-session'?<CareApp/>:") +"surface==='stock-consumers'?<StockConsumers/>:surface==='drops'?<DropEditor/>:surface?<AdminApp surface={surface}/>:<App/>);"
].join('\n');
(async()=>{
 let server,browser;
 try{
  fs.writeFileSync(path.join(dir,'fixture.ts'),fixture);fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
  const mocks=new Set(['@/components/ExperiencePreferencesProvider','@/hooks/useAuth','@/hooks/useActivePersonId','@/hooks/useMacro02ModeR5','@/lib/db','@/lib/supabase/local-auth','@/lib/supabase/client','@/lib/sync/macro02-authority','@/lib/sync/macro02-residual-write','@/lib/health-utils','@/lib/haptics','@/lib/repositories/medicamentos','@/hooks/useMedicamentos','@/hooks/useDoseLogs','@/components/ToastProvider','@/components/saude/DormantQuickDoseModal','@/components/saude/DormantSOSDoseModal','next/navigation']);
  if(authorityOnly){mocks.delete('@/hooks/useMacro02ModeR5');mocks.add('@/lib/sync/macro02-device-r5');}
  await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'isolated-fixture',setup(build){build.onResolve({filter:/^(?:@\/|next\/(?:link|navigation)$)/},a=>{if(a.path==='next/link')return {path:a.path,namespace:'fixture'};if(mocks.has(a.path))return {path:path.join(dir,'fixture.ts')};if(a.path==='@/components/DormantPendingDosesModal'||(!authorityOnly&&a.path==='@/components/saude/Macro02AuthorityHoldR5'))return {path:a.path,namespace:'fixture'};return build.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind});});build.onLoad({filter:/.*/,namespace:'fixture'},a=>({loader:'ts',resolveDir:root,contents:a.path==='next/link'?"import React from 'react';export default function Link(p){return React.createElement('a',p)}":a.path.includes('Hold')?"export function Macro02AuthorityHoldR5(){throw Error('unexpected fixture authority hold')}":"export function DormantPendingDosesModal(){throw Error('unexpected legacy UI')}"}));}}]});
  require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
  // Use the same font families as app/layout.tsx, locally bundled into the fixture.
  const fonts=[['Inter','inter',400],['Inter','inter',500],['Inter','inter',600],['Inter','inter',700],['Inter','inter',800],['Space Grotesk','space-grotesk',500],['Space Grotesk','space-grotesk',600],['Space Grotesk','space-grotesk',700],['IBM Plex Mono','ibm-plex-mono',400],['IBM Plex Mono','ibm-plex-mono',500]];
  const face=fonts.map(([family,id,weight])=>{const file=path.join(external,'node_modules','@fontsource',id,'files',id+'-latin-'+weight+'-normal.woff2');return '@font-face{font-family:"'+family+'";font-weight:'+weight+';font-display:block;src:url(data:font/woff2;base64,'+fs.readFileSync(file).toString('base64')+') format("woff2")}';}).join('\n');
  fs.appendFileSync(path.join(dir,'ui.css'),'\n'+face+'\n:root{--font-body:"Inter";--font-display:"Space Grotesk";--font-mono:"IBM Plex Mono"} body{font-family:var(--font-body),sans-serif;min-height:100dvh}');
  fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"></head><body><div id="root"></div><script src="/ui.js"></script></body></html>');
  server=http.createServer((request,response)=>{const pathname=new URL(request.url,'http://127.0.0.1').pathname;const file=pathname==='/'?'index.html':pathname.slice(1);if(!['index.html','ui.js','ui.css'].includes(file)){response.writeHead(404).end();return;}response.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html');response.end(fs.readFileSync(path.join(dir,file)));});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
  const chromium=process.env.VAULT_CHROMIUM_EXECUTABLE?null:(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
  const browserOptions=process.env.VAULT_CHROMIUM_EXECUTABLE?{executablePath:process.env.VAULT_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:process.env.PLAYWRIGHT_BROWSERS_PATH?{}:{executablePath:await chromium.executablePath(),args:chromium.args};
  browser=await pw.launch({...browserOptions,headless:true});
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  const errors=[];p.on('pageerror',error=>{errors.push(error.message);console.error('BROWSER_ERROR',error.message);});
  await p.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  const remaining=async n=>p.waitForFunction(n=>document.querySelector('#remaining')?.textContent===String(n),n,{timeout:15000});
  const state=()=>p.evaluate(()=>window.qa.state());
  const balances=s=>s.meds.map(m=>m.estoque_quantidade);
  const button=name=>p.getByRole('button',{name,exact:true});
  if(realAuthPerf){
  const results=[];
  const waitReceipt=async(page,n)=>page.waitForFunction(n=>window.qa.trace().filter(x=>x.stage==='receipt-rpc'&&x.outcome==='verified').length>=n,n);
  for(const delay of [0,30,80])for(const count of [1,3]){
    for(let run=0;run<=10;run++){
      const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
      await page.clock.setFixedTime(new Date('2026-11-26T16:05:48Z'));
      try{
        await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
        await page.goto(origin+'?slots='+count+'&collective=scheduled&auth-delay='+delay);
        await waitReceipt(page,count===1?1:2);
        if(count===1){
          await page.getByRole('button',{name:/Revisar ocorrência/}).click();
        }else{
          await page.getByRole('button',{name:/Revisar todas disponíveis/}).click();
          await page.getByRole('button',{name:'Usar horários programados nas selecionadas',exact:true}).click();
        }
        const button=count===1?page.getByRole('button',{name:/Tomei conforme o planejado/}):page.getByRole('button',{name:'Salvar 3 registros informados'});
        await button.waitFor({state:'visible'});
        // Keep the original host-observed latency gate. Additional monotonic
        // timings separate actionability/transport, writer, readback and DOM.
        // These diagnostics are not a replacement metric or an outlier filter.
        await button.evaluate((el,count)=>{
          window.qaPerf={armedAt:performance.now(),frames:0,maxFrameGapMs:0,longTasks:[],activeAnimations:[]};
          // Diagnostic only: no forced click, retry, filtering, waits or
          // change to the original host-observed threshold.
          const ancestors=new Set();for(let node=el;node;node=node.parentElement)ancestors.add(node);
          window.qaPerf.activeAnimations=document.getAnimations().filter(a=>a.effect&&ancestors.has(a.effect.target)).map(a=>({playState:a.playState,currentTime:typeof a.currentTime==='number'?a.currentTime:null}));
          let previousFrame=window.qaPerf.armedAt;
          function frame(now){if(window.qaPerf.clickAt!==undefined)return;window.qaPerf.frames++;window.qaPerf.maxFrameGapMs=Math.max(window.qaPerf.maxFrameGapMs,now-previousFrame);previousFrame=now;requestAnimationFrame(frame);}
          requestAnimationFrame(frame);
          if(typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes.includes('longtask')){
            const tasks=new PerformanceObserver(list=>{for(const entry of list.getEntries())window.qaPerf.longTasks.push({start:entry.startTime,duration:entry.duration});});
            tasks.observe({type:'longtask',buffered:false});
            window.qaStopPerfTasks=()=>{for(const entry of tasks.takeRecords())window.qaPerf.longTasks.push({start:entry.startTime,duration:entry.duration});tasks.disconnect();};
          }
          el.addEventListener('pointerdown',()=>{window.qaPerf.pointerAt=performance.now();},{once:true,capture:true});
          el.addEventListener('click',()=>{
            window.qaActionAt=performance.now();window.qaPerf.clickAt=window.qaActionAt;
            const observer=new MutationObserver(()=>{
              if(document.querySelector('#remaining')?.textContent!=='0')return;
              window.qaPerf.remainingDomAt??=performance.now();
              const found=count===1?Array.from(document.querySelectorAll('div')).some(node=>node.textContent?.trim()==='Tudo em dia'):window.qaToastCount>=1;
              if(found){window.qaPerf.resultDomAt=performance.now();observer.disconnect();}
            });
            observer.observe(document.getElementById('root'),{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','class']});
          },{once:true,capture:true});
        },count);
        const began=performance.now();await button.click();const clickReturned=performance.now()-began;
        await page.waitForFunction(()=>document.querySelector('#remaining')?.textContent==='0');
        const remainingObserved=performance.now()-began;
        if(count===1)await page.getByText('Tudo em dia',{exact:true}).waitFor({state:'visible'});else await page.waitForFunction(()=>window.qaToastCount>=1);
        const elapsed=performance.now()-began, snapshot=await page.evaluate(async()=>{window.qaStopPerfTasks?.();return {observedAt:performance.now(),timing:window.qaPerf,state:await window.qa.state(),trace:window.qa.trace(),actionAt:window.qaActionAt};});
        assert.equal(snapshot.state.logs.length,count);assert.equal(snapshot.state.queue.length,count);
        assert.deepEqual(snapshot.state.meds.map(m=>m.estoque_quantidade),count===1?[15,16,0]:[14,15,0]);
        const auth=snapshot.trace.filter(x=>x.stage==='auth-port'&&x.startedAt>=snapshot.actionAt);assert(auth.every(x=>x.outcome==='verified'));assert(localFirstSource?auth.length===0:auth.length>0,'actual source-specific local authorization call count');
        const trace=snapshot.trace.filter(x=>x.startedAt>=snapshot.actionAt);
        const writers=trace.filter(x=>x.stage==='writer'),projections=trace.filter(x=>x.stage==='projection-reload');
        assert.equal(writers.length,count);assert.equal(projections.length,count);
        assert(writers.every(x=>x.outcome==='ok'&&x.startedAt<=x.committedAt&&x.committedAt<=x.endedAt));
        assert(projections.every(x=>x.outcome==='ok'&&x.startedAt<=x.endedAt));
        const timing=snapshot.timing;
        assert(Number.isFinite(timing.clickAt)&&Number.isFinite(timing.remainingDomAt)&&Number.isFinite(timing.resultDomAt));
        assert(timing.clickAt<=timing.remainingDomAt&&timing.remainingDomAt<=timing.resultDomAt&&timing.resultDomAt<=snapshot.observedAt);
        const diagnostic={clickReturned,remainingObserved,preClickFrames:timing.frames,preClickMaxFrameGapMs:timing.maxFrameGapMs,activeAnimationsAtArm:timing.activeAnimations,longTasks:timing.longTasks,armedToClickMs:timing.clickAt-timing.armedAt,pointerToClickMs:Number.isFinite(timing.pointerAt)?timing.clickAt-timing.pointerAt:null,eventToWriterMs:writers[0].startedAt-timing.clickAt,writerMs:writers.map(x=>x.ms),commitToReadbackMs:writers.map(x=>x.endedAt-x.committedAt),projectionMs:projections.map(x=>x.ms),eventToRemainingDomMs:timing.remainingDomAt-timing.clickAt,eventToResultDomMs:timing.resultDomAt-timing.clickAt,eventToObservationMs:snapshot.observedAt-timing.clickAt,authMs:auth.map(x=>x.ms)};
        if(run){results.push({delay,count,run,ms:elapsed,authCalls:auth.length,diagnostic,trace});console.log('PERF11_SAMPLE='+JSON.stringify({delay,count,run,ms:elapsed,diagnostic}));}
      }finally{await page.close();}
    }
  }
  const percentile=(v,q)=>v.slice().sort((a,b)=>a-b)[Math.ceil(v.length*q)-1];
  const cells=[];for(const delay of [0,30,80])for(const count of [1,3]){const samples=results.filter(x=>x.delay===delay&&x.count===count);assert.equal(samples.length,10);cells.push({delay,count,p50:percentile(samples.map(x=>x.ms),.5),p95:percentile(samples.map(x=>x.ms),.95),authCalls:[...new Set(samples.map(x=>x.authCalls))]});}
  const report={source:require('node:child_process').execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),synthetic:true,realAuthoritySource:true,localFirstSource,clock:'click to visible local result; no remote ACK',results,cells};
  fs.writeFileSync(path.join(evidence,'perf11-real-auth-percentiles.json'),JSON.stringify(report,null,2));console.log('PERF11_REAL_AUTH_BROWSER='+JSON.stringify(cells));return;
 }else if(!authorityOnly&&!perf09Only){
    const RC01_USER='10000000-0000-4000-8000-000000000001';
    const RC01_PERSON='20000000-0000-4000-8000-000000000001';
    const RC01_SOS_ID='30000000-0000-4000-8000-000000000004';
    const collectRc01TransitionDiagnostic=async(page,meta,pageErrors)=>{
      const domAndState=await page.evaluate(async expected=>{
        const safe=async(fn,fallback)=>{try{return await fn();}catch{return fallback;}};
        const rows=await safe(()=>window.qa?.drafts?.()??[],[]);
        const state=await safe(()=>window.qa?.state?.()??{meds:[],logs:[],queue:[]},{meds:[],logs:[],queue:[]});
        const sosMed=Array.isArray(state.meds)?state.meds.find(m=>m.id===expected.sosId)??null:null;
        const ws=document.querySelector('[data-vault-care-workspace]');
        const wsStyle=ws?window.getComputedStyle(ws):null;
        const medButton=document.querySelector('button[aria-label="Medicamento do registro"]');
        const dateInput=document.querySelector('input[aria-label="Data do acontecimento"]');
        const timeInput=document.querySelector('input[aria-label="Horário. Exemplo: 15:00"]');
        const wsButtons=ws?Array.from(ws.querySelectorAll('button')):[];
        const addButton=wsButtons.find(b=>(b.textContent||'').trim()==='Adicionar à sessão')||null;
        const addingHeading=ws?Array.from(ws.querySelectorAll('h3')).some(h=>(h.textContent||'').trim()==='Novo rascunho'):false;
        const draftButtons=wsButtons.filter(b=>(b.getAttribute('aria-label')||'')!=='Medicamento do registro'&&/QA SOS/.test(b.textContent||''));
        return {
          syntheticIntent:{
            expectedDay:'2026-11-24',
            expectedHour:'08:00',
            userMatches:Boolean(sosMed&&sosMed.user_id===expected.userId&&(rows.length===0||rows.every(r=>r.user_id===expected.userId))),
            personMatches:Boolean(sosMed&&sosMed.person_id===expected.personId&&(rows.length===0||rows.every(r=>r.person_id===expected.personId))),
            sosSeeded:Boolean(sosMed)
          },
          form:{
            medButtonText:medButton?(medButton.textContent||'').trim().replace(/\s+/g,' ').slice(0,80):null,
            dateInputValue:dateInput instanceof HTMLInputElement?dateInput.value:null,
            timeInputValue:timeInput instanceof HTMLInputElement?timeInput.value:null,
            calendarOpen:document.querySelectorAll('.react-datepicker').length>0,
            addingSectionPresent:addingHeading,
            addButtonPresent:Boolean(addButton),
            addButtonDisabled:addButton instanceof HTMLButtonElement?addButton.disabled:null
          },
          feedback:{
            alerts:Array.from(document.querySelectorAll('[role="alert"]')).map(el=>(el.textContent||'').trim().replace(/\s+/g,' ').slice(0,160)).filter(Boolean),
            statuses:Array.from(document.querySelectorAll('[role="status"]')).map(el=>(el.textContent||'').trim().replace(/\s+/g,' ').slice(0,160)).filter(Boolean)
          },
          modalDom:{
            workspaceVisible:Boolean(ws&&ws.getClientRects().length>0&&wsStyle?.visibility!=='hidden'),
            dialogs:Array.from(document.querySelectorAll('[role="dialog"]')).map(el=>(el.getAttribute('aria-label')||'').slice(0,80)),
            draftButtonsCount:draftButtons.length,
            workspaceButtons:wsButtons.slice(0,20).map(b=>(b.getAttribute('aria-label')||b.textContent||'').trim().replace(/\s+/g,' ').slice(0,60))
          },
          durableState:{
            draftRowCount:Array.isArray(rows)?rows.length:0,
            draftRevision:Array.isArray(rows)&&rows[0]?rows[0].draft_revision??null:null,
            draftItems:Array.isArray(rows)?rows.flatMap(r=>Array.isArray(r.payload)?r.payload.map(d=>({
              scopeMatches:d?.scope?.user_id===expected.userId&&d?.scope?.person_id===expected.personId,
              medMatches:d?.medicationId===expected.sosId,
              status:d?.status??null,
              day:d?.day??null,
              hour:d?.hour??null
            })):[]):[],
            logsCount:Array.isArray(state.logs)?state.logs.length:-1,
            queueCount:Array.isArray(state.queue)?state.queue.length:-1,
            sosStock:sosMed?sosMed.estoque_quantidade??null:null
          }
        };
      },{userId:RC01_USER,personId:RC01_PERSON,sosId:RC01_SOS_ID}).catch(err=>({evaluationError:String(err?.message||err).slice(0,200)}));
      return {
        label:meta.label,
        stage:meta.stage,
        error:String(meta.error||'').replace(/\s+/g,' ').slice(0,300),
        ...domAndState,
        pageErrors:pageErrors.slice(0,10)
      };
    };
    const runRc01AddTransition=async(page,{label,evidenceName,pollTimeoutMs=10000,skipDateSelect=false,expectFailure=false,pageErrors})=>{
      let stage='open-add-form';
      try{
        await page.getByRole('button',{name:'Adicionar outro registro ocorrido',exact:true}).click();
        await page.getByRole('button',{name:'Adicionar à sessão',exact:true}).waitFor({state:'visible',timeout:5000});

        stage='select-medication';
        await page.getByRole('button',{name:'Medicamento do registro',exact:true}).click();
        await page.getByRole('button',{name:'QA SOS',exact:true}).click();
        await page.waitForFunction(()=>{
          const ws=document.querySelector('[data-vault-care-workspace]');
          const medBtn=ws?.querySelector('button[aria-label="Medicamento do registro"]');
          return Boolean(ws&&ws.getClientRects().length>0&&medBtn?.textContent?.includes('QA SOS')&&!document.querySelector('[role="dialog"][aria-label="Medicamento do registro"]'));
        },null,{timeout:5000});

        if(!skipDateSelect){
          stage='select-date';
          await page.getByRole('textbox',{name:'Data do acontecimento',exact:true}).click();
          await page.locator('.react-datepicker').waitFor({state:'visible',timeout:5000});
          await page.locator('.react-datepicker__day--024:not(.react-datepicker__day--outside-month)').click();
          await page.waitForFunction(()=>{
            const input=document.querySelector('input[aria-label="Data do acontecimento"]');
            return Boolean(input instanceof HTMLInputElement&&input.value==='24/11/2026'&&document.querySelectorAll('.react-datepicker').length===0);
          },null,{timeout:5000});
        }

        stage='fill-time';
        const timeInput=page.getByRole('textbox',{name:'Horário. Exemplo: 15:00',exact:true});
        await timeInput.click();
        await timeInput.fill('0800');
        await page.waitForFunction(()=>{
          const input=document.querySelector('input[aria-label="Horário. Exemplo: 15:00"]');
          return Boolean(input instanceof HTMLInputElement&&input.value==='08:00');
        },null,{timeout:5000});

        stage='click-add-to-session';
        const addButton=page.getByRole('button',{name:'Adicionar à sessão',exact:true});
        await addButton.waitFor({state:'visible',timeout:5000});
        assert.equal(await addButton.isEnabled(),true,'Adicionar à sessão must be enabled');
        await addButton.click();

        stage='verify-draft-and-button';
        const deadline=performance.now()+pollTimeoutMs;
        let verified=null;
        do{
          const snapshot=await page.evaluate(async expected=>{
            const rows=await window.qa.drafts();
            const ws=document.querySelector('[data-vault-care-workspace]');
            const draftButtons=ws?Array.from(ws.querySelectorAll('button')).filter(b=>
              (b.getAttribute('aria-label')||'')!=='Medicamento do registro'&&
              /QA SOS/.test(b.textContent||'')&&
              b.getClientRects().length>0&&
              !b.disabled
            ):[];
            const alerts=ws?Array.from(ws.querySelectorAll('[role="alert"]')).map(el=>(el.textContent||'').trim()).filter(Boolean):[];
            const row=rows.length===1?rows[0]:null;
            const item=row&&Array.isArray(row.payload)&&row.payload.length===1?row.payload[0]:null;
            const durableOk=Boolean(
              row&&row.user_id===expected.userId&&row.person_id===expected.personId&&
              item&&item.medicationId===expected.sosId&&item.day==='2026-11-24'&&item.hour==='08:00'&&
              item.status==='draft'&&item.scope?.user_id===expected.userId&&item.scope?.person_id===expected.personId
            );
            return {durableOk,draftButtonCount:draftButtons.length,alertsCount:alerts.length};
          },{userId:RC01_USER,personId:RC01_PERSON,sosId:RC01_SOS_ID});
          if(snapshot.durableOk&&snapshot.draftButtonCount===1&&snapshot.alertsCount===0){verified=snapshot;break;}
          if(performance.now()>=deadline){
            throw Error(`RC01 verify-draft-and-button incomplete (durableOk=${snapshot.durableOk}, draftButtonCount=${snapshot.draftButtonCount}, alertsCount=${snapshot.alertsCount})`);
          }
          await new Promise(resolve=>setTimeout(resolve,50));
        }while(true);
        assert(verified);
        const postAddState=await page.evaluate(()=>window.qa.state());
        assert.equal(postAddState.logs.length,0);
        assert.equal(postAddState.queue.length,0);
        const sosMed=postAddState.meds.find(m=>m.id===RC01_SOS_ID);
        assert.equal(sosMed?.estoque_quantidade,8);

        stage='open-draft-editor';
        await page.getByRole('button',{name:/QA SOS/}).click();
        const form=page.getByRole('dialog',{name:'Dose avulsa',exact:true});
        await form.waitFor({state:'visible',timeout:10000});
        return form;
      }catch(error){
        const diagnostic=await collectRc01TransitionDiagnostic(page,{label,stage,error:error instanceof Error?error.message:String(error)},pageErrors);
        if(!expectFailure){
          console.error('RC01_ADD_TRANSITION_DIAGNOSTIC',JSON.stringify(diagnostic));
          fs.writeFileSync(path.join(evidence,evidenceName+'-failure.json'),JSON.stringify(diagnostic,null,2));
          await page.screenshot({path:path.join(evidence,evidenceName+'-failure.png'),fullPage:true}).catch(()=>{});
        }
        if(error&&typeof error==='object')error.rc01Diagnostic=diagnostic;
        throw error;
      }
    };
    const care=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
    await care.clock.setFixedTime(new Date('2026-11-25T16:05:48Z'));
    await care.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
    const careErrors=[];care.on('pageerror',error=>{careErrors.push(error.message);console.error('RC01_BROWSER_ERROR',error.message);});
    // Playwright waitForFunction polls a synchronous predicate. A Promise is
    // truthy before its IndexedDB result resolves; explicitly await each read.
    const readUntil=async(predicate,label)=>{const deadline=performance.now()+15000;let rows=[];do{rows=await care.evaluate(()=>window.qa.drafts());if(predicate(rows))return rows;await new Promise(resolve=>setTimeout(resolve,50));}while(performance.now()<deadline);throw Error(label+': '+JSON.stringify(rows.map(r=>({revision:r.draft_revision,payload:r.payload?.map(d=>({status:d.status,quantity:d.paused?.quantity,day:d.day,hour:d.hour}))}))));};
    await care.goto(origin+'?surface=care-session&open=care-continuity');
    await care.locator('[data-vault-care-workspace]').waitFor();
    assert.equal(await care.getByRole('button',{name:/Organizar registros anteriores/}).count(),0,'voluntary access is independent of Home promotion');
    const form=await runRc01AddTransition(care,{label:'rc01-primary',evidenceName:'RC01-add-transition',pageErrors:careErrors});
    await form.getByRole('textbox',{name:'Quantidade administrada',exact:true}).fill('2');
    // Reload without the editor's close callback: only a completed local
    // checkpoint may be restored, never a receipt or a clinical fact.
    const checkpoint=await readUntil(rows=>rows.length===1&&rows[0].payload?.length===1&&rows[0].payload[0].paused?.quantity===2&&rows[0].payload[0].status==='draft','RC01 committed editor checkpoint');
    assert.equal(checkpoint[0].payload[0].paused.quantity,2);
    const preReload=await care.evaluate(()=>window.qa.state());assert.equal(preReload.logs.length,0);assert.equal(preReload.queue.length,0);
    await care.reload();
    await care.getByRole('button',{name:/Retomar revisão/}).click();
    const durable=await care.evaluate(()=>window.qa.drafts());assert.equal(durable[0]?.payload?.[0]?.paused?.quantity,2,'checkpoint still exact after browser reload');
    await care.getByRole('button',{name:/QA SOS/}).click();
    try{
      const quantity=form.getByRole('textbox',{name:'Quantidade administrada',exact:true});
      await quantity.waitFor({state:'visible'});
      await care.waitForFunction(()=>Array.from(document.querySelectorAll('input')).some(e=>e.getAttribute('aria-label')==='Quantidade administrada'&&e.value==='2'));
      assert.equal(await quantity.inputValue(),'2');
    }catch(error){
      const diagnostic=await care.evaluate(async()=>({drafts:(await window.qa.drafts()).map(r=>({revision:r.draft_revision,paused:r.payload?.map(d=>({status:d.status,quantity:d.paused?.quantity,quantityText:d.paused?.quantityText,day:d.day,hour:d.hour}))})),inputs:Array.from(document.querySelectorAll('input')).map(e=>({label:e.getAttribute('aria-label'),value:e.value})),dialogs:Array.from(document.querySelectorAll('[role=dialog]')).map(e=>e.getAttribute('aria-label'))}));
      console.error('XXII_RELOAD_SYNTHETIC_DIAGNOSTIC',JSON.stringify(diagnostic));await care.screenshot({path:path.join(evidence,'RC01-checkpoint-reload-failure.png'),fullPage:true});throw error;
    }
    const restored=await care.evaluate(()=>window.qa.state());assert.equal(restored.logs.length,0);assert.equal(restored.queue.length,0);
    await form.getByRole('textbox',{name:'Quantidade administrada',exact:true}).fill('1');
    await form.getByRole('button',{name:'Registrar tomada retroativa',exact:true}).click();
    await care.getByText('Persistido neste dispositivo',{exact:false}).waitFor();
    const saved=await care.evaluate(()=>window.qa.state());assert.equal(saved.logs.length,1);assert.equal(saved.logs[0].data,'2026-11-24');assert.equal(saved.queue.length,1);
    await readUntil(rows=>rows.length===1&&rows[0].payload?.length===0,'RC01 committed draft consumption');
    const commit=await care.evaluate(()=>window.qa.careCommit());assert(commit);assert.equal(commit.logs,1);assert.equal(commit.queue,1);assert.deepEqual(commit.rows[0].payload,[],'draft consumed before writer returns to UI');
    assert.equal(await care.evaluate(()=>window.qa.replayCareCommit()),true,'same consumed draft cannot write again');
    assert.deepEqual(await care.evaluate(()=>window.qa.state()),saved,'replay rolls back fact, stock and outbox');
    console.log('XXII_RC01_ATOMIC_FACT_OUTBOX_DRAFT_CONSUMPTION_NO_REPLAY_PASS');
    assert.deepEqual(careErrors,[]);
    console.log('XXII_RC01_LIVE_EDITOR_CHECKPOINT_RELOAD_NO_FACT_THEN_CANONICAL_WRITE_PASS');
    await care.screenshot({path:path.join(evidence,'RC01-canonical-persisted.png'),fullPage:true});
    await care.close();console.log('RC01_CANONICAL_SESSION_PASS: staged draft has no write; explicit canonical form writes and verifies local persistence and outbox.');
    const seriesSummary={positiveRuns:[],negativeControls:[]};
    for(const [idx,delay] of [0,0,60,60].entries()){
      const label=`rc01-directed-pos-${idx+1}-delay-${delay}`;
      const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
      try{
        const page=await ctx.newPage();
        await page.clock.setFixedTime(new Date('2026-11-25T16:05:48Z'));
        await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
        const pageErrors=[];page.on('pageerror',error=>{pageErrors.push(error.message);console.error('RC01_SERIES_BROWSER_ERROR',label,error.message);});
        const qs=delay>0?`&draft-delay=${delay}`:'';
        await page.goto(origin+'?surface=care-session&open=care-continuity'+qs);
        await page.locator('[data-vault-care-workspace]').waitFor();
        await runRc01AddTransition(page,{label,evidenceName:'RC01-'+label,pageErrors});
        const [postState,drafts]=await Promise.all([page.evaluate(()=>window.qa.state()),page.evaluate(()=>window.qa.drafts())]);
        assert.equal(postState.logs.length,0);assert.equal(postState.queue.length,0);
        assert.equal(postState.meds.find(m=>m.id===RC01_SOS_ID)?.estoque_quantidade,8);
        assert.equal(drafts.length,1);assert.equal(drafts[0]?.payload?.length,1);
        assert.deepEqual(pageErrors,[]);
        seriesSummary.positiveRuns.push({label,delay,passed:true});
      }finally{await ctx.close();}
    }
    for(const neg of [
      {label:'mutant-drop-draft',query:'&drop-draft-mutant=1',skipDateSelect:false},
      {label:'mutant-skip-date',query:'',skipDateSelect:true},
    ]){
      const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
      try{
        const page=await ctx.newPage();
        await page.clock.setFixedTime(new Date('2026-11-25T16:05:48Z'));
        await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
        const pageErrors=[];page.on('pageerror',error=>{pageErrors.push(error.message);console.error('RC01_SERIES_BROWSER_ERROR',neg.label,error.message);});
        await page.goto(origin+'?surface=care-session&open=care-continuity'+neg.query);
        await page.locator('[data-vault-care-workspace]').waitFor();
        let rejected=null;
        try{
          await runRc01AddTransition(page,{label:neg.label,evidenceName:'RC01-'+neg.label,pollTimeoutMs:1200,skipDateSelect:neg.skipDateSelect,expectFailure:true,pageErrors});
        }catch(error){rejected=error;}
        assert(rejected&&rejected.rc01Diagnostic,'negative control must reject with diagnostic');
        const d=rejected.rc01Diagnostic;
        assert.equal(d.stage,'verify-draft-and-button');
        assert.equal(d.durableState.draftItems.length,0);
        assert.equal(d.durableState.logsCount,0);
        assert.equal(d.durableState.queueCount,0);
        assert.equal(d.durableState.sosStock,8);
        if(neg.skipDateSelect){
          assert(d.feedback.alerts.length>=1,'missing date must surface validation alert');
          assert.equal(d.form.addingSectionPresent,true,'missing date must preserve add form');
        }else{
          assert.equal(d.durableState.draftRowCount,1);
        }
        assert.deepEqual(pageErrors,[]);
        seriesSummary.negativeControls.push({label:neg.label,rejectedAtStage:d.stage,alertsCount:d.feedback.alerts.length,draftItems:d.durableState.draftItems.length});
      }finally{await ctx.close();}
    }
    fs.writeFileSync(path.join(evidence,'rc01-add-transition-series.json'),JSON.stringify(seriesSummary,null,2));
    console.log('RC01_ADD_TRANSITION_DIRECTED_SERIES_PASS',JSON.stringify({positiveRuns:seriesSummary.positiveRuns.length,delayedRuns:2,negativeControlsRejected:seriesSummary.negativeControls.length}));
  }
  const verifyQuickDose=async()=>{
  // Fresh browser contexts cover a single two-tablet write and the current
  // minute with a stock revision newer than the minute's displayed start.
  for(const surface of ['quick','prior','sos']){
    const page=await browser.newPage({viewport:{width:360,height:740},isMobile:true,hasTouch:true,timezoneId:'UTC'});
    await page.clock.setFixedTime(new Date('2026-11-25T16:05:48Z'));
    await page.goto(origin+'?surface='+surface+(surface==='sos'?'&without-receipt':''));
    await page.evaluate(revision=>window.qa.seedSOS(revision),'2026-11-25T16:05:30Z');
    if(surface==='sos'){
      await page.getByRole('button',{name:'Selecionar medicamento...',exact:true}).click();
      await page.getByRole('button',{name:/QA SOS/}).click();
      await page.getByRole('textbox',{name:'Quantidade realmente administrada'}).fill('2');
      await page.getByRole('button',{name:'Registrar dose SOS',exact:true}).click();
    }else{
      const time=page.getByRole('textbox',{name:'Horário da dose'});
      assert.equal(await time.getAttribute('inputmode'),'numeric');
      for(const [digits,expected] of [['0000','00:00'],['0800','08:00'],['0930','09:30'],['1500','15:00'],['1605','16:05'],['2359','23:59']]){
        await time.press('ControlOrMeta+a');await time.pressSequentially(digits);
        assert.equal(await time.inputValue(),expected);
      }
      await time.press('ControlOrMeta+a');await time.pressSequentially(':');
      await time.press('Home');await time.pressSequentially('1500');
      assert.equal(await time.inputValue(),'15:00');
      await time.press('Backspace');await time.pressSequentially('0');
      assert.equal(await time.inputValue(),'15:00');
      await time.press('Home');await time.press('ArrowRight');await time.press('Shift+ArrowRight');await time.press('4');
      assert.equal(await time.inputValue(),'14:00');
      await time.press('ControlOrMeta+a');await page.keyboard.insertText('23:59');
      assert.equal(await time.inputValue(),'23:59');
      await time.press('ControlOrMeta+a');await time.pressSequentially('1500');
      const increase=page.getByRole('button',{name:/Aumentar quantidade/});
      await increase.click();
      const submit=page.getByRole('button',{name:'Registrar tomada retroativa',exact:true});
      const dialog=page.getByRole('dialog',{name:'Dose avulsa'});
      assert(await dialog.evaluate(node=>node.parentElement?.parentElement===document.body));
      const footer=dialog.locator('[data-vault-sheet-footer]');
      assert.equal(await footer.getByRole('button',{name:'Registrar tomada retroativa'}).count(),1);
      const box=await submit.boundingBox();assert(box&&box.y+box.height<=740);
      await time.focus();
      await page.evaluate(()=>{
        Object.defineProperty(window.visualViewport,'height',{configurable:true,value:425});
        window.visualViewport.dispatchEvent(new Event('resize'));
      });
      await page.waitForFunction(()=>document.querySelector('.vault-modal-layer')?.getAttribute('data-keyboard-open')==='true');
      assert.equal(await footer.isVisible(),false);
      await time.evaluate(target => {
        if (document.activeElement !== target) throw Error('Focus was lost during resize.');
      });
      await page.waitForFunction(() => {
        const field = document.querySelector('[aria-label="Horário da dose"]')?.getBoundingClientRect();
        const viewport = document.querySelector('.vault-modal-layer')?.getBoundingClientRect();
        const body = document.querySelector('[role="dialog"] .touch-pan-y')?.getBoundingClientRect();
        return field && viewport && body && field.top >= body.top && field.bottom <= Math.min(body.bottom, viewport.bottom);
      }, null, { timeout: 5000 }).catch(async error => {
        console.error(await page.evaluate(() => [...document.querySelectorAll('.vault-modal-layer, [role="dialog"], .touch-pan-y, [aria-label="Horário da dose"]')].map(el => ({
          selector: el.getAttribute('aria-label') || el.className,
          rect: el.getBoundingClientRect().toJSON(), scroll: el.scrollTop, scrollHeight: el.scrollHeight,
        }))));
        throw error;
      });
      await page.evaluate(()=>{
        Reflect.deleteProperty(window.visualViewport,'height');
        window.visualViewport.dispatchEvent(new Event('resize'));
      });
      await page.waitForFunction(()=>document.querySelector('.vault-modal-layer')?.getAttribute('data-keyboard-open')==='false');
      if(surface==='quick'){
        await dialog.evaluate(node=>{const body=node.querySelector('.touch-pan-y');if(body)body.scrollTop=0;});
        await page.screenshot({path:path.join(evidence,'quick-dose-compact.png')});
      }
      await submit.click();
      const confirm=page.getByRole('button',{name:/Confirmar 2/});
      if(await confirm.isVisible())await confirm.click();
    }
    await page.waitForFunction(async()=> (await window.qa.state()).logs.length===1);
    const read=()=>page.evaluate(()=>window.qa.state());
    const saved=await read();
    assert.equal(saved.meds[0].estoque_quantidade,6);
    assert.equal(saved.meds[0].estoque_data_referencia,"2026-11-24");
    assert.equal(saved.logs[0].quantidade,2);
    assert.equal(saved.logs[0].estoque_movimento.receipt.amount,2);
    assert.equal(saved.logs[0].tomado_em,surface==='sos'?'2026-11-25T16:05:48.000Z':surface==='prior'?'2026-11-24T15:00:00.000Z':'2026-11-25T15:00:00.000Z');
    if(surface!=='sos'){await page.waitForFunction(()=>!!window.qaAdminReceipt);assert.equal(await page.evaluate(()=>window.qaAdminReceipt),saved.logs[0].id);assert.equal(await page.evaluate(()=>window.qaAdminReviewed),1);}
    assert.equal(saved.queue.length,1);
    assert.equal(saved.queue[0].payload.macro02_atomic.delta,2);
    await page.reload();await page.waitForFunction(()=>!!window.qa);
    assert.deepEqual(await read(),saved);
    await page.close();
  }
  console.log('QUICK_DOSE_CHROMIUM_PASS: mobile typing and caret, retroactive 8→6 using count receipt, actual current instant, durable facts and outbox.');
  };
  if(process.env.VAULT_DA01_ONLY==='1'){
    for(const surface of ['quick-now','sos'])for(const width of [320,360,390,430]){
      const page=await browser.newPage({viewport:{width,height:740},isMobile:true,hasTouch:true,timezoneId:'UTC'});
      const failures=[];page.on('pageerror',e=>failures.push(e.message));
      await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
      await page.clock.setFixedTime(new Date('2026-11-25T16:05:48Z'));
      await page.goto(origin+'?surface='+surface);
      await page.evaluate(()=>window.qa.seedDA01());
      await page.reload();
      const dialog=page.getByRole('dialog',{name:surface==='sos'?'Dose SOS':'Dose avulsa'});
      await dialog.waitFor();
      if(surface==='sos'){
        await dialog.getByRole('button',{name:'Selecionar medicamento...',exact:true}).click();
        await page.getByRole('button',{name:/QA DA01/}).click();
      }
      const qty=dialog.getByRole('textbox',{name:surface==='sos'?'Quantidade realmente administrada':'Quantidade administrada'});
      await dialog.getByText('QA DA01',{exact:true}).waitFor();
      assert.equal(await qty.inputValue(),'','No invented habitual quantity');
      await dialog.getByText('cápsulas',{exact:true}).waitFor();
      const details=dialog.locator('details').filter({hasText:'Informações complementares'});
      assert.equal(await details.evaluate(e=>e.open),false,'Recovered unit is visible without reopening a selector');
      await qty.fill('1');
      await dialog.getByText('Saldo previsto após registro',{exact:true}).waitFor();
      await dialog.getByText('39 cápsulas',{exact:true}).waitFor();
      if(width===320||width===430)await page.addStyleTag({content:':root{font-size:125%}'});
      await page.screenshot({path:path.join(evidence,'DA01-'+surface+'-'+width+'.png')});
      const rect=await dialog.boundingBox();assert(rect&&rect.x>=0&&rect.x+rect.width<=width);
      assert.equal(await dialog.getByRole('button',{name:'Diminuir quantidade'}).isDisabled(),true);
      await dialog.getByRole('button',{name:'Aumentar quantidade'}).click();
      assert.equal(await qty.inputValue(),'2');
      await dialog.getByText('38 cápsulas',{exact:true}).waitFor();
      await dialog.getByRole('button',{name:'Diminuir quantidade'}).click();
      assert.equal(await qty.inputValue(),'1');
      await dialog.getByRole('button',{name:surface==='sos'?'Registrar dose SOS':'Registrar dose avulsa',exact:true}).click();
      await page.waitForFunction(async()=> (await window.qa.state()).logs.length===1);
      const state=await page.evaluate(()=>window.qa.state());
      assert.equal(state.meds[0].estoque_quantidade,39);assert.equal(state.logs[0].quantidade,1);
      assert.equal(state.logs[0].unidade_dose,'capsule');assert.equal(state.logs[0].estoque_movimento.receipt.amount,1);
      assert.equal(state.queue.length,1);assert.equal(state.queue[0].payload.macro02_atomic.delta,1);
      await page.reload();await page.waitForFunction(()=>!!window.qa);
      assert.deepEqual(await page.evaluate(()=>window.qa.state()),state);
      assert.deepEqual(failures,[]);await page.close();
    }
    console.log('DA01_CHROMIUM_PASS: 8 synthetic real UI/Dexie/repository combinations, recovered unit without assumed quantity, forecast, exact single debit, durable readback.');
    return;
  }
  if (process.env.VAULT_DOSE_INTEGRITY_ONLY === '1') {
    for (const width of [320, 360, 390, 430]) {
      const page = await browser.newPage({ viewport: { width, height: 740 }, isMobile: true, hasTouch: true, timezoneId: 'UTC' });
      await page.clock.setFixedTime(new Date('2026-11-25T16:05:59Z'));
      await page.goto(origin + '?surface=quick-now');
      await page.evaluate(() => window.qa.seedSOS('2026-11-25T16:05:30Z'));
      const dialog = page.getByRole('dialog', { name: 'Dose avulsa' });
      await dialog.getByRole('button', { name: 'Outra data ou hora' }).waitFor();
      if (width === 320 || width === 430) await page.addStyleTag({ content: ':root{font-size:125%}' });
      await page.clock.setFixedTime(new Date('2026-11-25T16:06:01Z'));
      const submit = dialog.getByRole('button', { name: 'Registrar dose avulsa', exact: true });
      await submit.waitFor();
      if (width === 320) {
        await dialog.getByRole('button', { name: 'Outra data ou hora' }).click();
        const time = dialog.getByRole('textbox', { name: 'Horário da dose' });
        await time.fill('99:99');
        assert(await dialog.getByRole('button', { name: 'Registrar tomada retroativa' }).isDisabled());
        await time.fill(':');
        assert.equal(await time.inputValue(), '');
        await dialog.getByRole('button', { name: 'Agora', exact: true }).click();
      }
      if (width === 430) {
        await dialog.getByRole('textbox', { name: 'Quantidade administrada' }).fill('0,75');
      }
      if (width === 390) {
        const row = await dialog.boundingBox();
        assert(row.x >= 0 && row.x + row.width <= width);
        await page.screenshot({ path: path.join(evidence, 'dose-agora-390.png') });
        await dialog.getByRole('button', { name: /Aumentar quantidade/ }).click();
        await dialog.getByText('Histórico recente',{exact:true}).click();
        await dialog.getByRole('button', { name: 'Abrir histórico de doses' }).click();
        const destination = new URL(await page.evaluate(() => window.qaNavigation), origin);
        assert.equal(destination.pathname, '/saude/medicamentos/historico');
        assert.equal(destination.searchParams.get('id'), '30000000-0000-4000-8000-000000000004');
        await page.evaluate(href => window.qaResume(href), destination.searchParams.get('return_to'));
        await submit.click();
        await page.waitForFunction(async () => (await window.qa.state()).logs.length === 1);
        assert.equal((await page.evaluate(() => window.qa.state())).logs[0].quantidade, 2);
      } else {
        await submit.click();
        await page.waitForFunction(async () => (await window.qa.state()).logs.length === 1);
        const saved = await page.evaluate(() => window.qa.state());
        assert.equal(saved.logs[0].tomado_em, '2026-11-25T16:06:01.000Z');
        assert.equal(saved.logs[0].horario.slice(0, 5), '16:06');
        assert.equal(saved.meds[0].estoque_quantidade, width === 430 ? 7.25 : 7);
        assert.equal(saved.meds[0].estoque_data_referencia, '2026-11-24');
        assert.equal(saved.queue[0].payload.macro02_atomic.stockReferenceAfter, '2026-11-24');
      }
      await page.close();
    }
    for (const [surface, query, reason] of [
      ['covered', '', 'historical_review'],
      ['prior', '&without-receipt', 'unavailable_basis'],
    ]) {
      const page = await browser.newPage({ viewport: { width: 360, height: 740 }, timezoneId: 'UTC' });
      await page.clock.setFixedTime(new Date('2026-11-25T16:06:01Z'));
      await page.goto(origin + '?surface=' + surface + query);
      await page.evaluate(() => window.qa.seedSOS('2026-11-25T16:05:30Z'));
      await page.getByRole('button', { name: 'Registrar tomada retroativa' }).click();
      await page.waitForFunction(() => Boolean(window.qaToast));
      const { state, toast } = await page.evaluate(async () => ({ state: await window.qa.state(), toast: window.qaToast }));
      assert.equal(state.logs.length, 1);
      assert.equal(state.logs[0].estoque_movimento.reason, reason);
      assert.equal(state.meds[0].estoque_quantidade, 8);
      assert.equal(state.queue[0].payload.macro02_atomic.delta, 0);
      assert.equal(toast.type, reason === 'historical_review' ? 'info' : 'warning');
      await page.close();
    }
    console.log('DOSE_INTEGRITY_CHROMIUM_PASS: stable Now, minute rollover, reference preservation, validated time, scoped history and mobile geometry.');
    return;
  }
  if(process.env.VAULT_J01_QUICK_ONLY==='1'){
    await verifyQuickDose();
    return;
  }
  if(!perf09Only){
  await p.clock.setFixedTime(new Date('2026-11-25T16:05:48Z'));
  await p.goto(origin);await remaining(14);
  if(authorityOnly){
   await p.getByText('Opções de revisão por medicamento',{exact:true}).click();await button('Iniciar revisão').click();await button('Tomei').first().click();await button('Alterar quantidade, unidade ou horário').first().click();const qty=p.getByRole('textbox',{name:'Quantidade real',exact:true}).first();await qty.fill('2');
   assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'premium');
   await p.evaluate(()=>window.qa.authorityScenario('verified-unavailable'));assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'blocked');assert.equal(await p.evaluate(()=>window.qa.localAuthorityProbe()),'local');await p.waitForFunction(()=>!Array.from(document.querySelectorAll('input')).find(x=>x.value==='2')?.disabled);assert.equal(await qty.inputValue(),'2');await p.screenshot({path:path.join(evidence,'authority-verified-local.png')});
   await p.evaluate(()=>window.qa.authorityScenario('unavailable'));await p.getByRole('status').filter({hasText:'Verificando se já é possível salvar…'}).waitFor();assert(await qty.isDisabled());assert.equal((await state()).logs.length,0);assert.equal((await state()).queue.length,0);await p.getByText(/Sessão indisponível/).waitFor();assert(await qty.isDisabled());assert.equal(await qty.inputValue(),'2');assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'blocked');assert.equal(await p.evaluate(()=>window.qa.localAuthorityProbe()),'blocked');assert.equal(await p.getByText('Salvando registro…',{exact:true}).count(),0);assert.equal(await p.getByRole('region',{name:'Processamento da revisão'}).count(),0);assert.equal(await p.getByText('Tudo em dia',{exact:true}).count(),0);await p.screenshot({path:path.join(evidence,'authority-unavailable.png')});
   await p.evaluate(()=>window.qa.authorityScenario('premium',false));await button('Tentar novamente').click();await p.waitForFunction(()=>!Array.from(document.querySelectorAll('input')).find(x=>x.value==='2')?.disabled);assert.equal(await qty.inputValue(),'2');assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'premium');
   await p.evaluate(()=>window.qa.authorityScenario('hold'));await p.getByRole('heading',{name:'Novos registros temporariamente indisponíveis'}).waitFor();assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'blocked');assert.equal(await button('Tentar novamente').count(),0);await p.screenshot({path:path.join(evidence,'authority-hold.png')});await p.evaluate(()=>window.qa.authorityScenario('invalid-marker'));await p.getByRole('heading',{name:'Novos registros temporariamente indisponíveis'}).waitFor();assert.equal(await p.evaluate(()=>window.qa.authorityProbe()),'blocked');assert.equal(await button('Tentar novamente').count(),0);
   assert.equal((await state()).logs.length,0);assert.equal((await state()).queue.length,0);assert.deepEqual(balances(await state()),[16,16,0]);assert.deepEqual(errors,[]);console.log('J01_AUTHORITY_REAL_CORE_PASS: actual hook + actual R5 core with synthetic device/remote ports, retries, blocked writers, draft retained, zero writes.');return;
  }
  await p.evaluate(()=>document.fonts.ready);
  await p.screenshot({path:path.join(evidence,'r01-overview.png')});
  await p.getByText('Opções de revisão por medicamento',{exact:true}).click();await button('Iniciar revisão').click();
  await p.getByText('10 ocorrências pendentes',{exact:true}).waitFor();
  assert.equal(await button('Tomei').count(),10);
  assert.equal(await p.locator('button[aria-pressed="true"]').count(),0);
  assert(await p.getByRole('button',{name:/Salvar e revisar próximo medicamento/}).isDisabled());
  assert.equal((await state()).logs.length,0);
  await p.screenshot({path:path.join(evidence,'r01-guided.png')});
  await button('Marcar todas como tomadas').click();
  assert(await p.getByRole('button',{name:/Salvar e revisar próximo medicamento/}).isDisabled());
  assert.equal((await state()).logs.length,0);
  await button('Não tomei').nth(9).click();
  await button('Usar horários programados nas selecionadas').click();
  await button('Alterar quantidade, unidade ou horário').first().click();
  await p.getByRole('textbox',{name:'Quantidade real',exact:true}).fill('2');
  const batchStart=performance.now();
  await p.getByRole('button',{name:/Salvar e revisar próximo medicamento/}).click();
  await remaining(4);
  const batchProjection=performance.now();
  await p.getByText('2 ocorrências pendentes',{exact:true}).waitFor();
  const batchFeedback=performance.now();
  assert.equal(await p.getByText(/10 registradas.*sem confirmação/).count(),0);
  let s=await state();assert.equal(s.logs.length,10);assert.equal(s.logs.filter(l=>l.tomado_em).length,9);assert.equal(s.logs.filter(l=>l.ignorado_em).length,1);assert.deepEqual(balances(s),[6,16,0]);assert.equal(s.queue.length,10);
  fs.writeFileSync(path.join(evidence,'collective-local-latency.json'),JSON.stringify({
   synthetic:true,sampleCount:1,expectedDurableLogs:10,
   runnerActionToPendingProjectionMs:batchProjection-batchStart,
   runnerActionToVisibleFeedbackMs:batchFeedback-batchStart,
   includesPlaywrightActionAndPolling:true,remoteAckMeasured:false,
  },null,2));
  await button('Editar dose habitual').click();
  await button('cápsula').click();
  await button('Salvar unidade habitual no cadastro').click();
  await p.getByText(/Unidade salva no cadastro/).waitFor();
  assert.equal((await state()).meds[1].contexto_clinico_m1.dose_habitual_r02.unit.unidade_dose,'capsule');
  await button('Marcar todas como tomadas').click();
  assert(await button('Salvar e concluir').isDisabled());
  await button('Usar horários programados nas selecionadas').click();
  await button('Alterar quantidade, unidade ou horário').last().click();
  await p.getByRole('textbox',{name:'Quantidade real',exact:true}).fill('17');
  await button('Salvar e concluir').click();
  await remaining(3);
  await p.getByText(/1 registradas · 1 sem confirmação/).waitFor();
  assert.equal((await state()).logs.length,11);
  assert.equal((await state()).logs.find(l=>l.medicamento_id.endsWith('002')).estoque_movimento.reason,'historical_review');
  assert.deepEqual(balances(await state()),[6,16,0]);
  const failure=p.locator('[data-occurrence-error]');await failure.waitFor();
  await p.waitForFunction(()=>{const r=document.querySelector('[data-occurrence-error]')?.getBoundingClientRect();return r&&r.bottom>0&&r.top<innerHeight;});
  await p.screenshot({path:path.join(evidence,'r04-partial.png')});
  await p.getByRole('textbox',{name:'Quantidade real',exact:true}).fill('1');
  await button('Salvar e concluir').click();
  await remaining(2);
  await p.getByRole('heading',{name:'Faltas de medicamento — Revisar e concluir'}).waitFor();
  assert.equal(await p.getByRole('checkbox',{checked:true}).count(),0);
  await p.screenshot({path:path.join(evidence,'r01-faltas.png')});
  await button('Marcar todas como não tomadas por falta').click();
  await button('Confirmar faltas (2)').click();await remaining(0);
  await p.reload();await remaining(0);await p.waitForFunction(()=>!!window.qa);
  s=await state();assert.equal(s.logs.length,14);assert.equal(s.logs.filter(l=>l.tomado_em).length,11);assert.equal(s.logs.filter(l=>l.ignorado_em).length,3);assert.equal(s.queue.length,14);assert.deepEqual(balances(s),[6,15,0]);
  assert.equal(await p.evaluate(()=>window.qa.duplicate()),true);assert.deepEqual(await state(),s);assert.deepEqual(errors,[]);
  console.log('RESIDUAL_R01_R04_CHROMIUM_PASS: 10 in one stage, explicit taken/ignored, exception qty, partial failure, zero stock separated, 14 facts, balances and idempotence. Metadata/count ports synthetic, not remote certification.');
  const compact=await browser.newPage({viewport:{width:320,height:740},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  await compact.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  await compact.goto(origin+'?slots=1');
  await compact.getByRole('heading',{name:'Dose pendente',exact:true}).waitFor();
  const singleEntryButton=compact.getByRole('button',{name:/Revisar ocorrência/});
  await singleEntryButton.waitFor();
  assert.equal((await compact.evaluate(()=>window.qa.state())).logs.length,0);
  assert.equal(await compact.getByText(/Etapa 1 de 1/).count(),0);
  assert.equal(await compact.getByRole('button',{name:/Marcar todas|^Voltar$/}).count(),0);
  assert.equal((await compact.evaluate(()=>window.qa.state())).logs.length,0);
  await compact.screenshot({path:path.join(evidence,'single-occurrence.png')});
  await singleEntryButton.click();await compact.getByRole('heading',{name:'Confirmar dose',exact:true}).waitFor();
  await compact.getByRole('button',{name:'Não tomei / Ignorar',exact:true}).click();
  await compact.getByRole('button',{name:'Não tomei',exact:true}).click();
  await compact.waitForFunction(()=>document.querySelector('#remaining')?.textContent==='0');
  assert((await compact.evaluate(()=>window.qa.state())).logs[0]?.ignorado_em);
  await compact.close();
  const same=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  await same.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
  await same.goto(origin+'?slots=2');
  await same.getByText('Opções de revisão por medicamento',{exact:true}).click();await same.getByRole('button',{name:'Iniciar revisão',exact:true}).click();
  assert.equal(await same.getByRole('button',{name:'Tomei',exact:true}).count(),2);
  assert(await same.getByRole('button',{name:'Salvar ocorrências',exact:true}).isDisabled());
  await same.getByRole('button',{name:'Marcar todas como não tomadas',exact:true}).click();
  await same.screenshot({path:path.join(evidence,'same-medication.png')});
  await same.getByRole('button',{name:'Salvar ocorrências',exact:true}).click();
  await same.waitForFunction(()=>document.querySelector('#remaining')?.textContent==='0');
  assert.equal((await same.evaluate(()=>window.qa.state())).logs.filter(row=>row.ignorado_em).length,2);
  await same.close();
  console.log('PENDING_ADAPTIVE_CHROMIUM_PASS: single and same-medication modes, explicit choices and IndexedDB receipts.');
  const collectiveMeasurements=[];
  for (const mode of ['scheduled','now','insufficient','mixed','specific','historical','historical-unproven']) {
    const page=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true,timezoneId:'UTC'});
    await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
    await page.clock.setFixedTime(new Date('2026-11-26T16:05:48Z'));
    try{
    console.log('DP01_CASE_START',mode);
    await page.goto(origin+'?slots=3&collective='+mode+(mode==='historical-unproven'?'&without-receipt':mode==='historical'?'&receipt-gate=1':''));
    const paths=page.getByRole('region',{name:'Caminhos de revisão'});
    await paths.getByRole('button',{name:/Revisar todas disponíveis/}).waitFor();
    const individual=page.getByRole('region',{name:'Revisão individual'});
    await individual.getByRole('button').first().click();
    assert.equal((await page.evaluate(()=>window.qa.state())).logs.length,0);
    await page.getByRole('button',{name:'Voltar para pendências',exact:true}).last().click();
    const all=mode==='scheduled'||mode==='mixed'||mode.startsWith('historical');
    await paths.getByRole('button',{name:all?/Revisar todas disponíveis/:/^Selecionar registros específicos$/}).click();
    const region=page.getByRole('region',{name:'Confirmação coletiva de doses'});
    const choices=region.getByRole('checkbox');await choices.nth(2).waitFor();
    assert.equal(await region.getByRole('checkbox',{checked:true}).count(),all?3:0);
    const save=region.getByRole('button',{name:/^Salvar \d+ registros? informados?$/});
    assert.equal(await save.count(),0,'save is not offered before factual choices');
    if(all)assert(await region.getByRole('button',{name:'Usar horários programados nas selecionadas',exact:true}).isEnabled(),'explicit next action available');
    assert.equal((await page.evaluate(()=>window.qa.state())).logs.length,0);
    if(!all){const selectedRows=mode==='specific'?region.getByRole('checkbox',{name:/QA A/}):choices;const wanted=mode==='specific'?2:3;assert.equal(await selectedRows.count(),wanted);for(let i=0;i<wanted;i++)await selectedRows.nth(i).check();assert.equal(await region.getByRole('checkbox',{checked:true}).count(),wanted);assert(await region.getByRole('button',{name:'Usar horários programados nas selecionadas',exact:true}).isEnabled(),'selected rows have an enabled factual choice');}
    assert.equal(await save.count(),0,'selection alone cannot save');assert.equal((await page.evaluate(()=>window.qa.state())).queue.length,0);
    await region.getByRole('button',{name:mode==='now'?'Usar horário atual nas selecionadas':'Usar horários programados nas selecionadas',exact:true}).click();
    assert.equal(await region.getByRole('button',{name:/Alterar horário/}).count(),await region.getByRole('checkbox',{checked:true}).count());
    if(mode==='mixed'){
      await region.getByRole('button',{name:/Alterar horário/}).first().click();
      await region.getByRole('button',{name:'Outro horário informado',exact:true}).first().click();
      assert(await save.isDisabled());
      const field=region.getByRole('textbox',{name:/Hora real de/}).first();
      assert.equal(await field.inputValue(),'');assert(await field.isDisabled());
      assert.equal((await page.evaluate(()=>window.qa.state())).logs.length,0);
      await region.getByRole('button',{name:'Horário atual',exact:true}).first().click();
    }
    assert(!(await save.isDisabled()));
    await page.screenshot({path:path.join(evidence,'collective-'+mode+'.png')});
    if(mode==='historical')await page.waitForFunction(()=>window.qa.trace().filter(t=>t.stage==='receipt-rpc'&&t.outcome==='started').length===2);
    const actionStart=performance.now();
    await save.click();
    if(mode==='historical'){
      // Hold the fixture proof, not the actual writer, for a real capture
      // of the pre-persistence state. Do not include this screenshot hold
      // in the separately measured DP01-P sample loop.
      const processing=page.getByRole('region',{name:'Processamento da revisão'});await processing.waitFor();
      const box=await processing.boundingBox();
      assert(box&&box.height<360,'HF02 compact batch drawer keeps height compact');
      // GOLD HF01 Design 01: single indeterminate progress bar during checking
      // is truthful here. Do not fake a completed/estimated number of writes.
      const checking=processing.getByRole('progressbar',{name:'Progresso do registro'});
      assert.equal(await checking.getAttribute('value'),null);
      assert.equal(await checking.getAttribute('aria-valuenow'),null);
      assert.equal(await processing.getByRole('progressbar').count(),1);
      assert(await processing.getByText('Registrando doses',{exact:true}).isVisible());
      assert(await processing.getByText('Aguarde um instante.',{exact:true}).isVisible());
      assert.equal((await page.evaluate(()=>window.qa.state())).queue.length,0);
      assert.equal(await processing.isVisible(),true);assert.equal((await page.evaluate(()=>window.qa.state())).logs.length,0);
      await page.screenshot({path:path.join(evidence,'dp01-r5-processing-held-proof.png')});
      await page.evaluate(()=>window.qa.openReceiptGate());
    }
    if(mode==='historical-unproven'){
      await region.getByRole('alert').filter({hasText:/não está comprovada/}).waitFor();
      const state=await page.evaluate(()=>window.qa.state());assert.equal(state.logs.length,0);assert.equal(state.queue.length,0);assert.deepEqual(balances(state),[16,16,0]);
      assert.equal(await region.getByRole('checkbox',{checked:true}).count(),3);
    }else if(mode==='insufficient'){
      await region.getByRole('alert').filter({hasText:'saldo não cobre todas'}).waitFor();
      assert(await region.locator('[data-occurrence-error]').count()>0);
      assert(await region.getByText(/Nenhuma gravação iniciada/).isVisible());
      const state=await page.evaluate(()=>window.qa.state());
      assert.equal(state.logs.length,0);assert.equal(state.queue.length,0);
      assert.deepEqual(balances(state),[1,16,0]);
      assert.equal(await region.getByRole('checkbox',{checked:true}).count(),3);
    }else{
      const expected=mode==='specific'?2:3;
      await page.waitForFunction(n=>document.querySelector('#remaining')?.textContent===String(3-n),expected);
      const state=await page.evaluate(()=>window.qa.state());
      assert.equal(state.logs.length,expected);assert.equal(state.queue.length,expected);
      assert.equal(new Set(state.logs.map(row=>row.medicamento_id)).size,mode==='specific'?1:2);
      assert.equal(state.logs.filter(row=>row.estoque_movimento?.state==='applied').length,mode==='historical'?2:expected);
      assert.deepEqual(balances(state),mode==='historical'?[15,15,0]:mode==='specific'?[14,16,0]:[14,15,0]);
      if(mode==='historical'){assert.equal(state.logs.find(row=>row.data==='2026-11-23').estoque_movimento.reason,'historical_review');assert.equal(new Set(state.logs.map(row=>row.data)).size,3);assert.equal(state.logs.find(row=>row.data==='2026-11-23').estoque_movimento.state,'not_applied');}
      assert.equal(await page.getByRole('region',{name:'Resultado da revisão'}).count(),0,'HF02 closes without blocking result screen');
      assert.equal(await page.getByRole('region',{name:'Processamento da revisão'}).count(),0);
      const toastInfo=await page.evaluate(()=>({toast:window.qaToast,count:window.qaToastCount}));
      assert.equal(toastInfo.count,1,'HF02 emits exactly ONE TOAST');
      assert.match(String(toastInfo.toast?.message??''),/^\d+ confirmaç(?:ão|ões) salvas?$/);
      assert(Array.isArray(toastInfo.toast?.detailLines)&&toastInfo.toast.detailLines.some(line=>/neste aparelho/.test(line)));
      const trace=await page.evaluate(()=>window.qa.trace());collectiveMeasurements.push({mode,expected,runnerActionToVisibleResultMs:mode==='historical'?null:performance.now()-actionStart,controlledScreenshotHold:mode==='historical',preflight:trace.filter(x=>x.stage==='preflight'),writes:trace.filter(x=>x.stage==='writer'),receiptCalls:trace.filter(x=>x.stage==='receipt-rpc')});
      await page.screenshot({path:path.join(evidence,'collective-result-'+mode+'.png')});
      if(mode==='now')assert.equal(new Set(state.logs.map(row=>row.tomado_em)).size,1);
      else if(mode==='mixed'){
        assert.equal(state.logs.find(row=>row.horario==='00:00').tomado_em,'2026-11-26T16:05:48.000Z');
        assert(state.logs.filter(row=>row.horario!=='00:00').every(row=>new Date(row.tomado_em).toISOString().slice(11,16)===row.horario));
      }else assert(state.logs.every(row=>new Date(row.tomado_em).toISOString().slice(11,16)===row.horario));
      await page.reload();
      await page.waitForFunction(n=>document.querySelector('#remaining')?.textContent===String(3-n),expected);
      assert.deepEqual(await page.evaluate(()=>window.qa.state()),state);
    }
    console.log('DP01_CASE_PASS',mode);
    }catch(error){
      const failure=await page.evaluate(async()=>({visibleErrors:[...document.querySelectorAll('[data-collective-error],[data-vault-dp01-result] [role=alert]')].map(el=>el.textContent),remaining:document.querySelector('#remaining')?.textContent,trace:window.qa?.trace?.(),state:window.qa?await window.qa.state():null})).catch(e=>({inspectionError:String(e)}));
      const diagnostic={mode,error:String(error),visibleErrors:failure.visibleErrors,remaining:failure.remaining,trace:failure.trace,logs:failure.state?.logs?.map(r=>({data:r.data,horario:r.horario,stockState:r.estoque_movimento?.state,stockReason:r.estoque_movimento?.reason})),queueCount:failure.state?.queue?.length,inspectionError:failure.inspectionError};
      console.error('DP01_CASE_FAILURE',JSON.stringify(diagnostic));fs.writeFileSync(path.join(evidence,'collective-failure-'+mode+'.json'),JSON.stringify(diagnostic,null,2));
      await page.screenshot({path:path.join(evidence,'collective-failure-'+mode+'.png')}).catch(()=>{});throw error;
    }finally{
      fs.writeFileSync(path.join(evidence,'collective-stage-measurements.json'),JSON.stringify({synthetic:true,remoteAckMeasured:false,measurements:collectiveMeasurements},null,2));
      await page.close();
    }
  }
  console.log('PENDING_COLLECTIVE_CHROMIUM_PASS: multi-medication scheduled and now, no implicit selection, accumulated stock rejection, historical proof and durable receipts.');
  }
  // DP01-P: separate warm local action from the intentionally delayed
  // historical proof action. Real UI still prefetches both scoped count receipts.
  // The synthetic gate holds those responses until the actual Save click.
  // Neither port latency nor local readback is a real cloud ACK.
  const dp01Samples={local:[],historicalReceipt:[]};
  const stats=values=>{assert(values.length===20&&values.every(v=>Number.isFinite(v)&&v>=0));const ordered=values.slice().sort((a,b)=>a-b);return {n:ordered.length,p50:ordered[Math.ceil(.5*ordered.length)-1],p95:ordered[Math.ceil(.95*ordered.length)-1],min:ordered[0],max:ordered.at(-1)};};
  try{
    for(let sample=0;sample<20;sample++){
      for(const kind of ['local','historicalReceipt']){
        const historical=kind==='historicalReceipt',page=await browser.newPage({viewport:{width:360,height:780},isMobile:true,hasTouch:true,timezoneId:'UTC'});
        try{
          await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
          await page.clock.setFixedTime(new Date('2026-11-26T16:05:48Z'));
          await page.goto(origin+'?slots=3&collective='+(historical?'historical&receipt-delay=80&receipt-gate=1':'scheduled'));
          const paths=page.getByRole('region',{name:'Caminhos de revisão'});await paths.getByRole('button',{name:/Revisar todas disponíveis/}).click();
          const region=page.getByRole('region',{name:'Confirmação coletiva de doses'});
          const save=region.getByRole('button',{name:/^Salvar 3 registros informados$/});
          assert.equal(await save.count(),0);assert(await region.getByRole('button',{name:'Usar horários programados nas selecionadas',exact:true}).isEnabled());assert.equal((await page.evaluate(()=>window.qa.state())).logs.length,0);
          await region.getByRole('button',{name:'Usar horários programados nas selecionadas',exact:true}).click();assert(!(await save.isDisabled()));
          // Verify actual background prefetch, rather than asserting zero RPCs
          // over the entire session. In the historical case the two verified
          // reads are deliberately held until the real user action begins.
          await page.waitForFunction(historical=>window.qa.trace().filter(t=>t.stage==='receipt-rpc'&&t.name==='vault_macro02_read_active_receipts_r7'&&(historical?t.outcome==='started':t.outcome==='verified'&&Number.isFinite(t.endedAt))).length===2,historical);
          await save.evaluate(el=>{
            const rectSnapshot=()=>{const r=el.getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};};
            const ancestors=new Set();for(let node=el;node;node=node.parentElement)ancestors.add(node);
            const activeAnimations=document.getAnimations().filter(a=>a.effect&&ancestors.has(a.effect.target)).map(a=>({playState:a.playState,currentTime:typeof a.currentTime==='number'?a.currentTime:null,selfTarget:a.effect.target===el}));
            const armedAt=performance.now();
            window.qaPerf09={armedAt,frames:0,maxFrameGapMs:0,activeAnimationsAtArm:activeAnimations,armRect:rectSnapshot(),clickRect:null,longTasks:[]};
            let prev=armedAt;
            function frame(now){if(window.qaPerf09.clickAt!==undefined)return;window.qaPerf09.frames++;window.qaPerf09.maxFrameGapMs=Math.max(window.qaPerf09.maxFrameGapMs,Math.max(0,now-prev));if(now>prev)prev=now;requestAnimationFrame(frame);}
            requestAnimationFrame(frame);
            if(typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes.includes('longtask')){
              const obs=new PerformanceObserver(list=>{for(const entry of list.getEntries())window.qaPerf09.longTasks.push({start:entry.startTime,duration:entry.duration});});
              obs.observe({type:'longtask',buffered:false});
              window.qaStopPerf09Tasks=()=>{for(const entry of obs.takeRecords())window.qaPerf09.longTasks.push({start:entry.startTime,duration:entry.duration});obs.disconnect();};
            }else window.qaStopPerf09Tasks=()=>{};
            el.addEventListener('pointerdown',()=>{window.qaPerf09.pointerAt=performance.now();},{once:true,capture:true});
            el.addEventListener('click',()=>{window.qaActionAt=performance.now();window.qaPerf09.clickAt=window.qaActionAt;window.qaPerf09.clickRect=rectSnapshot();window.qa.openReceiptGate();},{capture:true,once:true});
          });
          await page.evaluate(()=>{window.qaBeforeClick=performance.now()});
          const start=performance.now();await save.click();await page.waitForFunction(()=>window.qaToastCount>=1||!!document.querySelector('[aria-label="Resultado da revisão"]'));
          const actionToVisibleMs=performance.now()-start;
          const clickTiming=await page.evaluate(()=>{
            window.qaStopPerf09Tasks?.();
            const d=window.qaPerf09;
            const shift=d.armRect&&d.clickRect?Math.max(Math.abs(d.clickRect.left-d.armRect.left),Math.abs(d.clickRect.top-d.armRect.top),Math.abs(d.clickRect.width-d.armRect.width),Math.abs(d.clickRect.height-d.armRect.height)):0;
            return {
              beforeDispatchMs:window.qaActionAt-window.qaBeforeClick,
              armedToClickMs:d.clickAt-d.armedAt,
              pointerToClickMs:Number.isFinite(d.pointerAt)?d.clickAt-d.pointerAt:null,
              dispatchToObservedMs:performance.now()-window.qaActionAt,
              preClickFrames:d.frames,
              preClickMaxFrameGapMs:d.maxFrameGapMs,
              targetRectShiftPx:shift,
              activeAnimationsAtArm:d.activeAnimationsAtArm,
              activeAnimationsAtArmCount:d.activeAnimationsAtArm.filter(a=>a.playState==='running').length,
              longTasks:d.longTasks,
              longTaskCount:d.longTasks.length
            };
          });
          assert(clickTiming.beforeDispatchMs>=0&&clickTiming.armedToClickMs>=0&&clickTiming.dispatchToObservedMs>=0);
          const {state,trace,actionAt}=await page.evaluate(async()=>({state:await window.qa.state(),trace:window.qa.trace(),actionAt:window.qaActionAt}));
          assert.equal(state.logs.length,3);assert.equal(state.queue.length,3);assert.deepEqual(balances(state),historical?[15,15,0]:[14,15,0]);
          const preflight=trace.filter(t=>t.stage==='preflight'),writers=trace.filter(t=>t.stage==='writer'),reads=trace.filter(t=>t.stage==='receipt-rpc'&&t.outcome==='verified');
          assert(preflight.length===1&&preflight[0].outcome==='ok');assert(writers.length===3&&writers.every(t=>t.outcome==='ok'));
          assert.equal(reads.length,2,'exact two medication-cycle proof reads, including prefetch');
          assert(Number.isFinite(actionAt)&&reads.every(t=>Number.isFinite(t.startedAt)&&Number.isFinite(t.endedAt)&&t.startedAt<=actionAt));
          const postActionReceipts=reads.filter(t=>t.endedAt>actionAt);
          assert.equal(postActionReceipts.length,historical?2:0,'warm responses complete before Save; controlled historical responses complete after Save');
          if(historical)assert(postActionReceipts.every(t=>t.endedAt<=preflight[0].endedAt),'historical preflight waits for both scoped proofs');
          else assert.equal(trace.filter(t=>t.stage==='receipt-rpc'&&t.startedAt>actionAt).length,0,'no new receipt request during warmed local action');
          dp01Samples[kind].push({sample,...clickTiming,actionToVisibleMs,preflightMs:preflight[0].ms,writerTotalMs:writers.reduce((s,t)=>s+t.ms,0),receiptPortTotalMs:reads.reduce((s,t)=>s+t.ms,0),postActionReceiptWaitMs:Math.max(0,...postActionReceipts.map(t=>t.endedAt-actionAt)),prefetchedReceiptCount:reads.length,postActionReceiptCount:postActionReceipts.length});
        }catch(error){const trace=await page.evaluate(()=>({actionAt:window.qaActionAt,trace:window.qa?.trace?.()})).catch(e=>({inspectionError:String(e)}));console.error('DP01_P_FAILURE',kind,sample,String(error),JSON.stringify(trace));fs.writeFileSync(path.join(evidence,'dp01-p-failure-'+kind+'.json'),JSON.stringify({sample,error:String(error),...trace},null,2));await page.screenshot({path:path.join(evidence,'dp01-p-failure-'+kind+'.png')}).catch(()=>{});throw error;}
        finally{await page.close();}
      }
    }
    const finiteStats=values=>values.length?(()=>{const o=values.slice().sort((a,b)=>a-b);return {n:o.length,p50:o[Math.ceil(.5*o.length)-1],p95:o[Math.ceil(.95*o.length)-1],min:o[0],max:o.at(-1)};})():null;
    const metrics=Object.fromEntries(Object.entries(dp01Samples).map(([kind,samples])=>[kind,Object.fromEntries(['beforeDispatchMs','armedToClickMs','dispatchToObservedMs','actionToVisibleMs','preflightMs','writerTotalMs','receiptPortTotalMs','postActionReceiptWaitMs'].map(stage=>[stage,stats(samples.map(s=>s[stage]))]))]));
    const diagnostics=Object.fromEntries(Object.entries(dp01Samples).map(([kind,samples])=>[kind,{pointerToClickMs:finiteStats(samples.map(s=>s.pointerToClickMs).filter(v=>Number.isFinite(v))),pointerToClickMissingCount:samples.filter(s=>!Number.isFinite(s.pointerToClickMs)).length,preClickFrames:stats(samples.map(s=>s.preClickFrames)),preClickMaxFrameGapMs:stats(samples.map(s=>s.preClickMaxFrameGapMs)),targetRectShiftPx:stats(samples.map(s=>s.targetRectShiftPx)),activeAnimationsAtArmSamples:samples.filter(s=>s.activeAnimationsAtArmCount>0).length,activeAnimationsAtArmTotal:samples.reduce((sum,s)=>sum+s.activeAnimationsAtArmCount,0),longTaskSamples:samples.filter(s=>s.longTaskCount>0).length,longTaskTotal:samples.reduce((sum,s)=>sum+s.longTaskCount,0)}]));
    console.log('DP01_P_SYNTHETIC_PERCENTILES',JSON.stringify({metrics,diagnostics}));fs.writeFileSync(path.join(evidence,'dp01-p-percentiles.json'),JSON.stringify({synthetic:true,remoteAckMeasured:false,realDeviceMeasured:false,controlledReceiptDelayMs:80,method:'warm local (two verified prefetch receipts before Save) vs historical (same two reads held until Save, then 80 ms delay)',metrics,diagnostics},null,2));
  }finally{fs.writeFileSync(path.join(evidence,'dp01-p-raw.json'),JSON.stringify(dp01Samples,null,2));}
  if(perf09Only)return;
  await verifyQuickDose();
  // ST01: same QuickDoseModal, real Dexie and actual repository. Three
  // explicitly distinct historical events; no real health data or replay.
  for(const scenario of ['later','covered','unknown']){
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,timezoneId:'UTC'});
    try{
      await page.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
      await page.clock.setFixedTime(new Date('2026-11-25T16:05:48Z'));
      const href=origin+'?surface='+(scenario==='covered'?'covered':'prior')+(scenario==='unknown'?'&without-receipt':'');
      await page.goto(href);await page.evaluate(()=>window.qa.seedHistoricalContinuous());await page.reload();
      const timings=[];
      for(const [i,hour] of ['0800','0900','1000'].entries()){
        if(i){await page.reload();await page.waitForFunction(()=>!!window.qa);}
        const dialog=page.getByRole('dialog',{name:'Dose extra',exact:true});await dialog.waitFor();
        await dialog.getByRole('textbox',{name:'Quantidade administrada',exact:true}).fill('1');
        await dialog.getByRole('textbox',{name:'Horário da dose',exact:true}).fill(hour);
        const submit=dialog.getByRole('button',{name:'Registrar dose extra',exact:true});assert(!(await submit.isDisabled()));
        const start=performance.now();await submit.click();
        await page.waitForFunction(()=>!!window.qaAdminReceipt);
        timings.push(performance.now()-start);
        const {state,toast}=await page.evaluate(async()=>({state:await window.qa.state(),toast:window.qaToast}));
        assert.equal(state.logs.length,i+1);assert.equal(state.queue.length,i+1);
        assert.equal(state.meds[0].estoque_quantidade,scenario==='later'?8-(i+1):8);
        const saved=state.logs.find(row=>row.horario===hour.slice(0,2)+':00');
        assert(saved);assert.equal(saved.dose_kind,'extra');assert.equal(saved.data,scenario==='covered'?'2026-11-23':'2026-11-24');
        assert.equal(saved.estoque_movimento.state,scenario==='later'?'applied':'not_applied');
        if(scenario!=='later')assert.equal(saved.estoque_movimento.reason,scenario==='covered'?'historical_review':'unavailable_basis');
        assert.equal(toast.type,scenario==='unknown'?'warning':'info');assert.equal(state.queue.filter(q=>q.payload.macro02_atomic.delta===(scenario==='later'?1:0)).length,i+1);
        await page.screenshot({path:path.join(evidence,'ST01-continuous-'+scenario+'-'+(i+1)+'.png')});
      }
      fs.writeFileSync(path.join(evidence,'ST01-continuous-'+scenario+'.json'),JSON.stringify({synthetic:true,scenario,actionToLocalReadbackMs:timings,remoteAckMeasured:false},null,2));
    }finally{await page.close();}
  }
  // Transverse consumers use their actual production components and the same
  // real repository / IndexedDB. Only auth and medication metadata ports are fixture substitutes.
  await p.evaluate(()=>window.qa.seedSOS());
  await p.goto(origin+'?surface=sos');
  await button('Selecionar medicamento...').click();await p.getByRole('button',{name:/QA SOS/}).click();
  await p.getByRole('textbox',{name:'Quantidade realmente administrada'}).waitFor();
  assert.equal(await p.getByRole('textbox',{name:'Quantidade realmente administrada'}).inputValue(),'1');
  // A collapsed complementary field remains in the DOM but not on the visible surface.
  // Require exactly one visible label and the retained accessible editor after disclosure.
  assert.equal(await p.getByText('comprimido',{exact:true}).filter({visible:true}).count(),1);
  // The summary includes a subtitle; exact full-text matching is not its identity.
  const summary=p.locator('summary').filter({hasText:/Informações complementares/});
  assert.equal(await summary.count(),1);
  assert.match(await summary.innerText(),/Unidade, motivo e estoque/);
  const complementary=summary.locator('..');
  assert.equal(await complementary.evaluate(e=>e.tagName),'DETAILS');
  assert.equal(await complementary.evaluate(e=>e.open),false);
  const unitEditor=complementary.locator('fieldset button[aria-expanded]').filter({hasText:/comprimido/});
  assert.equal(await unitEditor.count(),1,'retained real unit editor in closed disclosure');
  assert.equal(await unitEditor.isVisible(),false);
  await summary.click();
  await unitEditor.waitFor({state:'visible'});
  assert.equal(await complementary.evaluate(e=>e.open),true);
  await unitEditor.click();
  const unitOptions=complementary.getByRole('group',{name:'Opções de unidade administrada'});
  await unitOptions.getByRole('button',{name:'comprimido',exact:true}).waitFor({state:'visible'});
  assert.equal(await unitOptions.getByRole('button',{name:'comprimido',exact:true}).getAttribute('aria-pressed'),'true');
  await unitOptions.getByRole('button',{name:'comprimido',exact:true}).click();
  await summary.click();
  assert.equal(await complementary.evaluate(e=>e.open),false);
  assert.equal(await unitEditor.isVisible(),false);
  assert.equal(await p.getByRole('checkbox',{name:/somente.*histórico/i}).count(),0);
  await p.screenshot({path:path.join(evidence,'r02-sos-prefill.png')});
  await button('Registrar dose SOS').click();
  await p.waitForFunction(async()=>{const s=await window.qa.state();return s.logs.length===15});
  let a=await state(),med=a.meds.find(m=>m.nome==='QA SOS'),last=a.logs.find(l=>l.medicamento_id===med.id);
  assert.equal(med.estoque_quantidade,7);assert.equal(last.dose_kind,'sos');assert.equal(last.estoque_movimento.receipt.amount,1);assert.equal(a.queue.length,15);
  await p.goto(origin+'?surface=quick');await p.getByRole('textbox',{name:'Quantidade administrada'}).waitFor();
  assert.equal(await p.getByRole('textbox',{name:'Quantidade administrada'}).inputValue(),'1');
  await p.screenshot({path:path.join(evidence,'r02-quick-prefill.png')});
  await button('Registrar tomada retroativa').click();
  await p.waitForFunction(async()=>{const s=await window.qa.state();return s.logs.length===16});
  a=await state();med=a.meds.find(m=>m.nome==='QA SOS');assert.equal(med.estoque_quantidade,6);assert.equal(a.logs.filter(l=>l.medicamento_id===med.id&&l.estoque_movimento?.state==='applied').length,2);assert.equal(a.queue.length,16);
  // Remove only the synthetic basis after the two actual debit proofs. A fresh
  // review must reject the requested debit and leave facts/queue/saldo intact.
  await p.evaluate(()=>window.qa.removeSOSCycle());await p.goto(origin+'?surface=sos');
  await button('Selecionar medicamento...').click();await p.getByRole('button',{name:/QA SOS/}).click();
  const stockSummary=p.locator('summary').filter({hasText:/Informações complementares/});
  await stockSummary.waitFor();
  if(!await stockSummary.locator('..').evaluate(e=>e.open))await stockSummary.click();
  await button('Regularizar estoque').waitFor();
  const before=await state();await button('Registrar dose SOS').click();await p.getByText(/Saldo mudou durante uma intenção pendente/).waitFor();assert.deepEqual(await state(),before);
  await p.screenshot({path:path.join(evidence,'r02-sos-missing-cycle.png')});
  // The artificial missing-cycle mutation would conflict with the existing
  // stock outbox chain; do not bypass it. History-only path is proved separately
  // on an independent synthetic medication by the canonical writer contract.
  const beforeCalculator=await state();
  await p.goto(origin+'?surface=drops');
  const apply=button('Usar quantidade calculada no saldo');
  await apply.waitFor();
  assert.equal(await p.locator('#stock-draft').textContent(),'37','editing an existing bottle setup must not overwrite physical balance');
  await p.getByRole('spinbutton',{name:'Frascos adquiridos'}).fill('2');
  assert.equal(await p.locator('#stock-draft').textContent(),'37','editing conversion inputs alone does not replace balance');
  await apply.click();
  assert.equal(await p.locator('#stock-draft').textContent(),'400','explicit confirmation uses the complete bottle calculation');
  await p.getByRole('spinbutton',{name:'Frascos adquiridos'}).fill('');
  assert(await apply.isDisabled());
  assert.equal(await p.locator('#stock-draft').textContent(),'400','invalid draft does not overwrite previous balance');
  assert.deepEqual(await state(),beforeCalculator,'calculator does not directly write stock, facts or queue');
  await p.screenshot({path:path.join(evidence,'stock-bottle-explicit.png')});
  console.log('CORE_J02_J03_CALCULATOR_CHROMIUM_PASS');
  for(const [unit,bottles,factor,ml,expected] of [['gotas','1','25','20',500],['gotas','1','26','20',520],['gotas','2','25','20',1000],['mL','1',null,'100',100]]){
    await p.goto(origin+'?surface=stock-consumers&unit='+encodeURIComponent(unit)+(unit==='mL'?'&suggest=1':''));
    await p.getByText('Informar recebimento por frascos',{exact:true}).click();
    assert.equal(await p.getByText(/caixas fechadas/).count(),0);
    await p.getByRole('textbox',{name:'Frascos recebidos'}).fill(bottles);
    const volume=p.getByRole('textbox',{name:'Volume por frasco (mL)'});
    if(unit==='mL')assert.equal(await volume.inputValue(),'100');
    else await volume.fill(ml);
    const apply=button('Aplicar total conferido');
    const factorField=p.getByRole('textbox',{name:'Gotas por mL conforme embalagem ou bula'});
    if(factor){
      await factorField.fill('');
      assert(await apply.isDisabled());
      await p.getByText(/Conversão pendente/).waitFor();
      await p.reload();
      await p.getByText('Informar recebimento por frascos',{exact:true}).click();
      assert.equal(await p.getByRole('textbox',{name:'Frascos recebidos'}).inputValue(),bottles);
      assert.equal(await p.getByRole('textbox',{name:'Volume por frasco (mL)'}).inputValue(),ml);
      assert(await apply.isDisabled());
      await factorField.fill(factor);
    }else assert.equal(await factorField.count(),0);
    await apply.click();
    const receipt=JSON.parse(await p.locator('#package-draft').textContent());
    assert.equal(receipt.totalUnits,expected);
    assert.equal(receipt.liquid.dropsPerMl,factor?Number(factor):null);
    await p.getByText('Informar recebimento por frascos',{exact:true}).locator('..').screenshot({path:path.join(evidence,`liquid-acquisition-${expected}.png`)});
  }
  console.log('LIQUID_ACQUISITION_CHROMIUM_PASS: 500, 520 and 1000 documented-by-user drops, 100 mL, missing factor stays unquantified.');
  await p.goto(origin+'?surface=stock-consumers');
  await p.getByText('Informar por caixas fechadas (opcional)',{exact:true}).click();
  const applyPackage=p.getByRole('button',{name:'Aplicar total conferido'});assert(await applyPackage.isDisabled());
  await p.getByLabel('Caixas recebidas').fill('2');await p.getByLabel('Unidades por caixa').fill('30');assert(await applyPackage.isDisabled());
  await p.getByRole('checkbox').check();await applyPackage.click();const packageDraft=JSON.parse(await p.locator('#package-draft').innerText());assert.equal(packageDraft.medicationId,'a');assert.equal(packageDraft.totalUnits,60);
  await p.getByRole('button',{name:'Trocar medicamento'}).click();await p.getByText('Informar por caixas fechadas (opcional)',{exact:true}).click();assert(await applyPackage.isDisabled());assert.equal(await p.locator('#package-draft').innerText(),'nenhum');assert.equal(await p.getByLabel('Caixas recebidas').inputValue(),'');
  await p.locator('summary').filter({hasText:'Origem do saldo e cálculo'}).click();assert(await p.getByText('5 gotas',{exact:true}).isVisible());assert.equal(await p.getByText('5 ml',{exact:true}).count(),0);
  console.log('CORE_J01_J16_STOCK_CONSUMERS_PASS: real package confirmation and medication scope reset; dose unit distinct from inventory unit.');
  // Independent disk-backed browser profile, not a page reload or storageState copy.
  const profile=path.join(dir,'cold-profile');
  const launch=async()=>pw.launchPersistentContext(profile,{...browserOptions,headless:true,viewport:{width:360,height:780},isMobile:true,hasTouch:true,timezoneId:'UTC'});
  let cold=null,checkpoint=null;
  try{
   cold=await launch();await cold.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
   const first=cold.pages()[0]||await cold.newPage();await first.goto(origin+'?slots=1');await first.getByRole('heading',{name:'Dose pendente',exact:true}).waitFor();
   await first.getByRole('button',{name:/Revisar ocorrência/}).click();await first.getByRole('button',{name:'Não tomei / Ignorar',exact:true}).click();await first.getByRole('button',{name:'Não tomei',exact:true}).click();await first.waitForFunction(()=>document.querySelector('#remaining')?.textContent==='0');
   checkpoint=await first.evaluate(()=>window.qa.state());assert.equal(checkpoint.logs.length,1);assert.equal(checkpoint.queue.length,1);assert(checkpoint.logs[0].ignorado_em);
   await cold.close();cold=null;
   cold=await launch();await cold.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
   const restarted=cold.pages()[0]||await cold.newPage();await restarted.goto(origin+'?slots=1');await restarted.waitForFunction(()=>!!window.qa);await restarted.waitForFunction(()=>document.querySelector('#remaining')?.textContent==='0');
   assert.deepEqual(await restarted.evaluate(()=>window.qa.state()),checkpoint);assert.equal(await restarted.evaluate(()=>window.qa.duplicate()),true);assert.deepEqual(await restarted.evaluate(()=>window.qa.state()),checkpoint);
   await restarted.screenshot({path:path.join(evidence,'cold-restart-persisted.png')});
   console.log('CORE_J10_COLD_BROWSER_PASS: disk-backed IndexedDB, actual process close and relaunch, exact clinical fact, stock and immutable outbox preserved; duplicate refused; synthetic authority.');
  }finally{await cold?.close();}

  assert.deepEqual(errors,[]);
  console.log('R02_TRANSVERSE_CHROMIUM_PASS: real SOS and QuickDose, durable unit from medication, quantity prefill, two distinct debit receipts, exact balance 8→6; missing-cycle refused without any new writes.');
 }finally{await browser?.close();await new Promise(r=>server?server.close(r):r());fs.rmSync(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
