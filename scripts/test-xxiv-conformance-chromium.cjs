'use strict';
// Mounted real components, synthetic props only. No clinical data, no network or writer.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http'),assert=require('node:assert/strict'),{createRequire}=require('node:module'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),external=process.env.VAULT_BROWSER_MODULES;
if(!external)throw Error('VAULT_BROWSER_MODULES required');
const req=createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium}=req('playwright-core');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'vault-xxiv-conformance-')),evidence=process.env.VAULT_XXIV_EVIDENCE||path.join(tmp,'evidence');fs.mkdirSync(evidence,{recursive:true});
const historySource=fs.readFileSync(path.join(root,'app/saude/medicamentos/historico/page.tsx'),'utf8');
const rowsStart=historySource.indexOf('{reviewGroups.slice('),rowsEnd=historySource.indexOf('{reviewGroups.length>reviewLimit',rowsStart),recordsStart=historySource.indexOf('function ReviewRecords(');
assert(rowsStart>0&&rowsEnd>rowsStart&&recordsStart>rowsEnd);
const entry=`import React,{useState,useRef} from 'react';import {createRoot} from 'react-dom/client';import {HealthDateTimePicker} from '@/components/saude/HealthDateTimePicker';import {CustomDatePicker} from '@/components/DatePicker';import {Input} from '@/components/ui/Input';import {TextArea} from '@/components/ui/TextArea';import {Button} from '@/components/ui/Button';import {EvidenceReceiptM119} from '@/components/health-intelligence/EvidenceReceiptM119';import {HealthRelationPicker} from '@/components/saude/HealthRelationPicker';import {SelectionModal} from '@/components/SelectionModal';import {SimilarDocumentReviewSheet} from '@/components/documents/SimilarDocumentReviewSheet';import {loadScopedSimilarDocument} from '@/lib/health-documents/load-similar-document-detail';import {useSimilarDocumentReview} from '@/hooks/useSimilarDocumentReview';import {DecimalField} from '@/components/ui/DecimalField';import {parseNonnegativeDecimal} from '@/lib/forms/decimal-draft';import {DoseHistoricalUnitField} from '@/components/hoje/DoseHistoricalUnitField';import {BottomSheet} from '@/components/ui/BottomSheet';import {requestTopModalDismiss} from '@/hooks/useModalGuard';import {DocumentViewer} from '@/components/galeria/DocumentViewer';import {DocumentTypeSelector} from '@/components/DocumentTypeSelector';import {MedicationAdditionalFormatsSheet} from '@/components/saude/MedicationAdditionalFormatsSheet';import {SurgeryBodyFields} from '@/components/saude/SurgeryBodyFields';import {VaultInsightSheet} from '@/components/vault-intelligence/VaultInsightSheet';import {ListCard} from '@/components/list/ListCard';import {ErrorBoundary} from '@/components/ErrorBoundary';import {ExperiencePreferencesProvider,useExperiencePreferences} from '@/components/ExperiencePreferencesProvider';import {ToastProvider,useToast} from '@/components/ToastProvider';import {db} from '@/lib/db';
function RelationFixture(){const [chosen,setChosen]=useState(''),[submitted,setSubmitted]=useState(0);return <form onSubmit={e=>{e.preventDefault();setSubmitted(n=>n+1)}}><HealthRelationPicker title="Vínculo de teste" required defaultValue="" onValueChange={setChosen}><option value="">Escolher</option><optgroup label="Grupo indisponível" disabled><option value="blocked">Bloqueado por grupo</option></optgroup><option value="conflict">Ambíguo A</option><option value="conflict">Ambíguo B</option><option value="valid">Vínculo válido</option><option value="valid">Vínculo válido</option><option value="second">Outro vínculo</option></HealthRelationPicker><output id="relation-value">{chosen}</output><output id="relation-submits">{submitted}</output><Button type="submit">Validar vínculo</Button></form>}
function AsyncSelectionFixture(){const [opened,setOpened]=useState(false),[scope,setScope]=useState('a'),[chosen,setChosen]=useState('');const requests=useRef([]);window.qaSelect={close:()=>setOpened(false),open:()=>setOpened(true),switchScope:()=>setScope(s=>s==='a'?'b':'a'),count:()=>requests.current.length,release:(index,name)=>requests.current[index]({id:name,name})};return <><button type="button" onClick={()=>setOpened(true)}>Abrir seleção assíncrona</button><output id="async-selected">{chosen}</output><output id="async-scope">{scope}</output><SelectionModal isOpen={opened} scopeKey={scope} onClose={()=>setOpened(false)} onSelect={row=>setChosen(row.id)} title="Cadastro assíncrono QA" items={[]} getItemId={row=>row.id} getItemLabel={row=>row.name} renderItem={row=>row.name} enableQuickCreate onQuickCreate={()=>new Promise(resolve=>requests.current.push(resolve))}/></>}
function DocumentReviewFixture(){const [person,setPerson]=useState('qa-person'),[title,setTitle]=useState('Receita sintética QA'),[writes,setWrites]=useState(0),[outcome,setOutcome]=useState(''),[busy,setBusy]=useState(false);const similarity=useSimilarDocumentReview('qa-owner',person);const lock=useRef(false);window.qaDocScope=()=>setPerson(p=>p==='qa-person'?'other':'qa-person');async function submit(){if(lock.current)return;lock.current=true;setBusy(true);setOutcome('');try{const reviewed=await similarity.review({category_id:'saude',type:'receita',title,metadata:{prescription_date:'2026-12-16'}});reviewed.assertCurrent();setWrites(n=>n+1);setOutcome('distinto')}catch(e){setOutcome(e.name==='DocumentReviewCancelled'?'cancelado':'erro')}finally{lock.current=false;setBusy(false)}}return <section><Input label="Título do documento QA" value={title} onChange={e=>setTitle(e.target.value)}/><Button type="button" disabled={busy} onClick={submit}>Revisar criação QA</Button><output id="doc-writes">{writes}</output><output id="doc-outcome">{outcome}</output><SimilarDocumentReviewSheet candidates={similarity.candidates} scopeKey={'qa-owner:'+person} loadExisting={id=>loadScopedSimilarDocument(id,'qa-owner',person)} onDecision={similarity.decide}/></section>}
function ModalConsumersFixture(){window.qaBack=requestTopModalDismiss;const [brain,setBrain]=useState(false),[detail,setDetail]=useState(false);const [doc,setDoc]=useState(false),[formats,setFormats]=useState(false),[viewer,setViewer]=useState(false),[docType,setDocType]=useState('rg'),[format,setFormat]=useState(''),[body,setBody]=useState({regiao_corporal:null,lateralidade:null});const item={id:'fixture',title:'Imagem sintética QA',category:'QA',date:'2026-12-16',file_type:'image',url:'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='};return <main><button type="button" onClick={()=>setBrain(true)}>Abrir insight QA</button><VaultInsightSheet insight={brain?{title:"Insight sintético QA",message:"Apenas teste",confidence:"baixa",sample:1,sources:["Fonte QA"],evidence:["Evidência QA"],href:"/qa",actionLabel:"Abrir detalhe QA"}:null} onClose={()=>setBrain(false)} onNavigate={()=>setDetail(true)}/><BottomSheet isOpen={detail} title="Detalhe superior QA" onClose={()=>setDetail(false)}><button type="button">Controle QA</button><CustomDatePicker label="Calendário interno QA" value="2026-12-16" onChange={()=>{throw Error('unexpected date mutation')}}/></BottomSheet><button type="button" onClick={()=>setDoc(true)}>Abrir tipos QA</button><button type="button" onClick={()=>setFormats(true)}>Abrir formatos QA</button><button type="button" onClick={()=>setViewer(true)}>Abrir imagem QA</button><output id="selected-doc">{docType}</output><output id="selected-format">{format}</output><DocumentTypeSelector selected={docType} onChange={setDocType} isOpen={doc} onClose={()=>setDoc(false)}/><MedicationAdditionalFormatsSheet open={formats} selectedFormat={format} onSelect={setFormat} onClose={()=>setFormats(false)}/>{viewer&&<DocumentViewer item={item} onClose={()=>setViewer(false)} onShare={()=>setFormats(true)}/>}<SurgeryBodyFields value={body} onChange={setBody}/><output id="surgery-body">{JSON.stringify(body)}</output></main>}
function PrimitiveFixture(){const [raw,setRaw]=useState(''),[unit,setUnit]=useState({code:null,customLabel:''}),[parent,setParent]=useState(false),[child,setChild]=useState(false);const parsed=parseNonnegativeDecimal(raw);window.qaModal={dropParent:()=>setParent(false),back:requestTopModalDismiss};return <main style={{maxWidth:430,margin:'auto',padding:16}}><DecimalField label="Contagem sintética" value={raw} onChange={setRaw} unit="unidades" required/><button type="button" disabled={parsed.state!=='valid'}>Conferir contagem QA</button><output id="decimal-value">{parsed.state==='valid'?String(parsed.value):parsed.state}</output><DoseHistoricalUnitField value={unit} onChange={setUnit}/><output id="unit-json">{JSON.stringify(unit)}</output><button type="button" onClick={()=>setParent(true)}>Abrir painel QA</button><BottomSheet isOpen={parent} title="Painel inferior QA" onClose={()=>setParent(false)}><button type="button" onClick={()=>setChild(true)}>Abrir painel superior QA</button></BottomSheet><BottomSheet isOpen={child} title="Painel superior QA" onClose={()=>setChild(false)} hideFooterWhileTyping footer={<button type="button">Ação inferior QA</button>}><div style={{height:350}}/><Input label="Campo interno QA"/></BottomSheet></main>}
function ToastReceiptFixture(){const {showToast,updateToast}=useToast(),id=useRef('');window.qaToast={update:()=>updateToast(id.current,{type:'success',message:'Operação QA concluída',detailLines:['Resultado atualizado QA'],duration:0}),pressure:()=>{for(let i=1;i<=4;i++)showToast('Outro contexto pressão '+i+' QA','info',0,undefined,undefined,'independent:'+i)},updateEvicted:()=>updateToast(id.current,{message:'Operação QA revisada',detailLines:['Resultado preservado QA'],duration:0}),replace:()=>showToast('Nova tentativa QA','info',0,undefined,undefined,'scope-a:qa-operation',['Nova evidência QA'])};return <main style={{paddingTop:160}}><button type="button" onClick={()=>{id.current=showToast('Operação QA em andamento','info',0,undefined,undefined,'scope-a:qa-operation',['Resultado anterior QA']);showToast('Outro contexto QA','info',0,undefined,undefined,'scope-b:qa-operation')}}>Iniciar retorno QA</button></main>}
function PreferenceConsumer(){const model=useExperiencePreferences();return <><output id="preference-ready">{String(model.ready)}</output><output id="preference-home">{model.values.home_mode}</output><button type="button" disabled={!model.ready||model.busy.includes('home_mode')} onClick={()=>model.change('home_mode',model.values.home_mode==='essential'?'complete':'essential')}>Alterar preferência QA</button></>}
function PreferenceFixture(){const [owner,setOwner]=useState('a'),[seeded,setSeeded]=useState(false);window.qaPreferenceHaptics??=0;React.useEffect(()=>{const revision='2026-12-16T00:00:00.000Z|00000000-0000-4000-8000-000000000001';db.settings.bulkPut([{id:'a',user_id:'a',experience_preferences:[{key:'home_mode',value:'essential',revision}]},{id:'b',user_id:'b',experience_preferences:[{key:'home_mode',value:'complete',revision}]}]).then(()=>setSeeded(true));},[]);return <ToastProvider><main><button type="button" onClick={()=>setOwner('a')}>Conta A QA</button><button type="button" onClick={()=>setOwner('b')}>Conta B QA</button><output id="preference-owner">{owner}</output>{seeded&&<ExperiencePreferencesProvider userId={owner}><PreferenceConsumer/></ExperiencePreferencesProvider>}</main></ToastProvider>}
function RuntimeInputFixture(){const type=new URLSearchParams(location.search).get('type')||'text';return <ErrorBoundary fallback={<p role="alert" id="qa-input-refusal">Campo indisponível QA</p>}><Input label="Campo dinâmico QA" type={type}/></ErrorBoundary>}
function CardFixture(){const [navigation,setNavigation]=useState(0),[links,setLinks]=useState(0),[actions,setActions]=useState(0),[secondary,setSecondary]=useState(0);const compact=location.search.includes('compact=1');return <main style={{maxWidth:430,margin:'auto',padding:16}}><ListCard id="qa-card-a" color="#4ea0d0" onClick={()=>setNavigation(n=>n+1)} icon={<span>QA</span>} interactiveContent navigationLabel="Ver detalhes do primeiro registro QA" density={compact?'compact':'default'} actions={<button type="button" onClick={()=>setActions(n=>n+1)}>Ação externa QA</button>}><p id="card-static-text">Primeiro registro QA</p><a href="#qa-link" onClick={e=>{e.preventDefault();setLinks(n=>n+1)}}>Abrir vínculo QA</a><div><label htmlFor="card-input">Texto interno QA</label><input id="card-input" type="text" className="w-full"/></div><div><label htmlFor="card-toggle">Marcar opção QA</label><input id="card-toggle" type="checkbox"/></div><label htmlFor="card-select">Escolha QA</label><select id="card-select" defaultValue="a"><option value="a">A</option><option value="b">B</option></select><details><summary>Expandir detalhe QA</summary><span>Detalhe sintético QA</span></details><button type="button" onClick={()=>setActions(n=>n+1)}>Ação interna QA</button></ListCard><ListCard id="qa-card-b" color="#4ea0d0" onClick={()=>setSecondary(n=>n+1)} icon={<span>QA</span>} interactiveContent navigationLabel="Ver detalhes do segundo registro QA" density={compact?'compact':'default'}><p>Segundo registro QA</p></ListCard><output id="card-navigation">{navigation}</output><output id="card-links">{links}</output><output id="card-actions">{actions}</output><output id="card-secondary">{secondary}</output></main>}
import {HomeDailyHero} from '@/components/home/HomeDailyHero';
import {groupPendingReviews} from '@/lib/dose-premium/stock-reconciliation';
${historySource.slice(recordsStart)}
function Concepts(){
 const [opened,setOpened]=useState(0),[medication,setMedicationId]=useState(''),[reviewLimit,setReviewLimit]=useState(10),[,setVisibleEvents]=useState(0);
 const medicationNames=new Map([['a','Cadastro A'],['b','Cadastro B']]),scopeKey='qa';
 const reviewGroups=groupPendingReviews(['a','a','b','b'].map((medicationId,i)=>({medicationId,doseId:String(i),status:i===3?'covered':'pending',detail:'Evidência a conferir',reason:'missing_evidence',label:'Conferência',actualAt:'2026-12-16T14:00:00Z',sync:'pending'})));
 return <main style={{padding:12,maxWidth:430}}>
 <section id="hero-qa"><HomeDailyHero scheduled={5} completed={4} progress={80} onOpen={()=>setOpened(n=>n+1)} hideReviewLabel title="Hoje" description="Rotina" /></section>
 <output id="hero-count">{opened}</output>
 <section id="stock-qa" className="space-y-2">${historySource.slice(rowsStart,rowsEnd)}</section><output id="stock-id">{medication}</output>
 </main>;
}
function App(){const [value,setValue]=useState(''),[scope,setScope]=useState('a'),[actions,setActions]=useState(0),[submits,setSubmits]=useState(0),[issued,setIssued]=useState('2026-12-15');return <main style={{maxWidth:430,margin:'auto',padding:16}}><button type="button" onClick={()=>{setScope(s=>s==='a'?'b':'a');setValue('')}}>Trocar contexto de teste</button><HealthDateTimePicker draftKey={scope} value={value} onChange={setValue} min="2026-12-16T00:00" max="2026-12-16T16:00"/><output id="value">{value}</output><button type="button" disabled={!value}>Salvar exemplo</button><p id="help">Instrução de teste</p><Input label="Campo de teste" error="Erro de teste" aria-invalid={false} aria-describedby="help"/><TextArea label="Texto de teste" error="Erro de texto" aria-invalid={false} aria-describedby="help help"/><CustomDatePicker label="Emissão de teste" required clearable value={issued} onChange={setIssued} error="Confira a emissão"/><output id="issued">{issued}</output><form onSubmit={e=>{e.preventDefault();setSubmits(n=>n+1)}}><Button type="button" loading loadingLabel="Processando exemplo" aria-busy={false} onClick={()=>setActions(n=>n+1)}>Bloqueado</Button><Button onClick={()=>setActions(n=>n+1)}>Ação de teste</Button><Button type="submit">Enviar exemplo</Button><output id="actions">{actions}</output><output id="submits">{submits}</output></form><div id="secondary" className="bg-void text-ink-secondary">Texto secundário</div><RelationFixture/><AsyncSelectionFixture/><DocumentReviewFixture/><EvidenceReceiptM119 insight={{id:'fixture',kind:'observation',categoria:'dados',titulo:'Exemplo sintético',mensagem:'Exemplo',urgencia:'baixa',confianca:'baixa',amostra:3}}/></main>}createRoot(document.getElementById('root')).render(location.search.includes('concepts=1')?<Concepts/>:location.search.includes('toast-receipt=1')?<ToastProvider><ToastReceiptFixture/></ToastProvider>:location.search.includes('preferences=1')?<PreferenceFixture/>:location.search.includes('runtime-input=1')?<RuntimeInputFixture/>:location.search.includes('cards=1')?<CardFixture/>:location.search.includes('modal-consumers=1')?<ModalConsumersFixture/>:location.search.includes('primitives=1')?<PrimitiveFixture/>:<App/>);`;
fs.writeFileSync(path.join(tmp,'entry.tsx'),entry);
const html='<!doctype html><html class="dark"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/theme.css"><link rel="stylesheet" href="/ui.css"><style>body{margin:0;background:#080d15;color:#e7edf5;font-family:Arial,sans-serif}*{box-sizing:border-box}</style><div id="root"></div><script src="/ui.js"></script></html>';
let server,browser;const results=[];
async function build(mutate){
 await esbuild.build({entryPoints:[path.join(tmp,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(tmp,'ui.js'),nodePaths:[path.join(root,'node_modules'),path.join(external,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'xxiv-ports',setup(b){
 const fixturePorts={
  '@/lib/haptics':'export const useHapticFeedback=()=>({trigger(){if(typeof window.qaPreferenceHaptics===\"number\")window.qaPreferenceHaptics++}});',
  '@/hooks/useAuth':'export const useAuth=()=>({user:{id:"qa-owner"}});',
  '@/hooks/useActivePersonId':'export const useActivePersonId=()=>({activePersonId:"qa-person"});',
  '@/lib/db':'import Dexie from "dexie";const synthetic=new Dexie("qa-experience-"+crypto.randomUUID());synthetic.version(1).stores({settings:"id,user_id"});export const db=new Proxy({},{get(_,key){if(key==="settings")return synthetic.table("settings");throw Error("Unexpected DB read in synthetic component fixture")}});',
  '@/lib/repositories/settings':'const requests=[];export const settingsRepository={setExperiencePreference:(owner,key,value,guard)=>new Promise((resolve,reject)=>requests.push({owner,key,value,guard,resolve,reject}))};window.qaPreferenceRepo={count:()=>requests.length,finish:(index,kind)=>{const r=requests[index];if(kind==="committed")r.resolve(true);else if(kind==="error")r.reject(Error("synthetic preference failure"));else{try{r.guard();r.resolve(true)}catch(e){r.reject(e)}}}};',
  '@/lib/repositories/documents':'export const documentsRepository={findSimilar:async(scope,draft)=>scope.userId==="qa-owner"&&scope.personId==="qa-person"?[{id:"existing",title:"Receita existente QA",date:"2026-12-16",reason:"titulo",revision:"qa-revision"}]:[],getById:async(id,personId)=>id==="existing"&&personId==="qa-person"?{id:"existing",user_id:"qa-owner",person_id:"qa-person",category_id:"saude",type:"receita",title:"Receita existente QA",description:"Descrição completa existente QA preservada",metadata:{prescription_date:"2026-12-16",protocol:"QA-PROT-01"},attachments:[{id:"att-qa-1",name:"receita-qa.png",display_name:"Receita digital QA",type:"image",url:"data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=",uploaded_at:"2026-12-16T10:00:00.000Z"}],created_at:"2026-12-15T10:00:00.000Z",updated_at:"2026-12-16T10:00:00.000Z"}:null};',
 };
 b.onResolve({filter:/^@\//},a=>Object.hasOwn(fixturePorts,a.path)?{path:a.path,namespace:'fixture'}:b.resolve(path.join(root,a.path.slice(2)),{kind:a.kind,resolveDir:root}));
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:fixturePorts[a.path],loader:'js',resolveDir:root}));
 if(mutate===true)b.onLoad({filter:/HealthDateTimePicker\.tsx$/},a=>{const s=fs.readFileSync(a.path,'utf8'),needle='const next=completeCivilDateTime(nextDate,nextTime,min,max);';assert.equal(s.split(needle).length,2,'mutation anchor');return {contents:s.replace(needle,'if(nextDate&&!nextTime) nextTime="00:00"; '+needle),loader:'tsx',resolveDir:path.dirname(a.path)};});
 if(mutate==='busy')b.onLoad({filter:/\/ui\/Button\.tsx$/},a=>{const s=fs.readFileSync(a.path,'utf8'),needle="aria-busy={loading || props['aria-busy'] || undefined}";assert.equal(s.split(needle).length,2,'busy mutation anchor');return {contents:s.replace(needle,"aria-busy={props['aria-busy']}"),loader:'tsx',resolveDir:path.dirname(a.path)};});
 if(mutate==='group')b.onLoad({filter:/HealthRelationPicker\.tsx$/},a=>{const s=fs.readFileSync(a.path,'utf8'),needle='const blocked=inheritedDisabled||Boolean(child.props.disabled);';assert.equal(s.split(needle).length,2);return {contents:s.replace(needle,'const blocked=Boolean(child.props.disabled);'),loader:'tsx',resolveDir:path.dirname(a.path)};});
 if(mutate==='wrong-id')b.onLoad({filter:/HealthRelationPicker\.tsx$/},a=>{const s=fs.readFileSync(a.path,'utf8'),needle='onValueChange(next);';assert.equal(s.split(needle).length,2);return {contents:s.replace(needle,'onValueChange("second");'),loader:'tsx',resolveDir:path.dirname(a.path)};});
 if(mutate==='toast-stale')b.onLoad({filter:/ToastProvider\.tsx$/},a=>{const s=fs.readFileSync(a.path,'utf8'),needle='setDetails(current => current?.id === id ? applyToastUpdate(current) : current);';assert.equal(s.split(needle).length,2,'toast stale details mutation anchor');return {contents:s.replace(needle,''),loader:'tsx',resolveDir:path.dirname(a.path)};});
 if(mutate==='preference-feedback')b.onLoad({filter:/ExperiencePreferencesProvider\.tsx$/},a=>{const s=fs.readFileSync(a.path,'utf8'),needle='if(!current())return;';assert.equal(s.split(needle).length,2,'preference stale result mutation anchor');return {contents:s.replace(needle,''),loader:'tsx',resolveDir:path.dirname(a.path)};});
 if(mutate==='native-input')b.onLoad({filter:/\/ui\/Input\.tsx$/},a=>{const s=fs.readFileSync(a.path,'utf8'),needle='assertVaultInputType(props.type);';assert.equal(s.split(needle).length,2,'dynamic guard mutation anchor');return {contents:s.replace(needle,''),loader:'tsx',resolveDir:path.dirname(a.path)};});
 if(mutate==='card-link')b.onLoad({filter:/ListCard\.tsx$/},a=>{const s=fs.readFileSync(a.path,'utf8'),needle='vault-list-card-interactive-content pointer-events-none';assert.equal(s.split(needle).length,2,'card target authority mutation anchor');return {contents:s.replace(needle,'pointer-events-none'),loader:'tsx',resolveDir:path.dirname(a.path)};});
 if(mutate==='late')b.onLoad({filter:/SelectionModal\.tsx$/},a=>{const s=fs.readFileSync(a.path,'utf8'),needle='if(!current())return;';assert.equal(s.split(needle).length,2);return {contents:s.replace(needle,'if(false)return;'),loader:'tsx',resolveDir:path.dirname(a.path)};});
 }}]});
}
async function open(width,font=100,primitives=false){
 const page=await browser.newPage({viewport:{width,height:880},isMobile:true,hasTouch:true,timezoneId:'America/Sao_Paulo'});
 await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:'+server.address().port)?r.continue():r.abort());
 await page.clock.setFixedTime(new Date('2026-12-16T15:00:00Z'));
 if(primitives)await page.addInitScript(()=>{const vp=new EventTarget();Object.assign(vp,{height:880,offsetTop:0,scale:1});Object.defineProperty(window,'visualViewport',{configurable:true,value:vp});window.qaViewport=(height,offsetTop,scale)=>{Object.assign(vp,{height,offsetTop,scale});vp.dispatchEvent(new Event('resize'));};});
 await page.goto('http://127.0.0.1:'+server.address().port+(primitives?'/?primitives=1':''));
 await page.getByRole('textbox',{name:primitives?'Contagem sintética':'Data',exact:true}).waitFor();
 await page.addStyleTag({content:'html{font-size:'+font+'%}'});
 return page;
}
async function chooseDate(page){
 const date=page.getByRole('textbox',{name:'Data',exact:true});
 await date.click();
 const day=page.locator('.react-datepicker__day--016:not(.react-datepicker__day--outside-month)');
 await day.click();assert.equal(await date.inputValue(),'16/12/2026');
}
async function truthfulBusy(page){
 const loading=page.getByRole('button',{name:'Processando exemplo'});assert(await loading.isDisabled());assert.equal(await loading.getAttribute('aria-busy'),'true','loading must expose busy even with a conflicting caller attribute');
 await loading.evaluate(el=>el.click());assert.equal(await page.locator('#actions').textContent(),'0');assert.equal(await page.locator('#submits').textContent(),'0');
}
async function semanticInk(page){
 for(const theme of ['dark','light']){
  await page.evaluate(theme=>{document.documentElement.classList.remove('dark','light');document.documentElement.classList.add(theme)},theme);
  const colors=await page.locator('#secondary').evaluate(el=>{const css=getComputedStyle(el);const rgb=s=>s.match(/[\d.]+/g).slice(0,3).map(Number);const v=css.getPropertyValue('--text-ink-secondary').trim().split(/\s+/).map(Number);return {actual:rgb(css.color),bg:rgb(css.backgroundColor),token:v}});
  assert.deepEqual(colors.actual,colors.token,'semantic secondary token emitted in '+theme);
  const lum=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
  const a=lum(colors.actual),b=lum(colors.bg);assert((Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5,'secondary text contrast '+theme);
 }
 await page.evaluate(()=>{document.documentElement.classList.remove('light');document.documentElement.classList.add('dark')});
}
async function relationContract(page){
 const trigger=page.getByRole('button',{name:'Vínculo de teste',exact:true});
 await page.getByRole('button',{name:'Validar vínculo'}).click();
 const dialog=page.getByRole('dialog',{name:'Vínculo de teste'});await dialog.waitFor();
 assert.equal(await trigger.getAttribute('aria-invalid'),'true');const errorIds=(await trigger.getAttribute('aria-describedby')).split(/\s+/);assert.equal(errorIds.length,2);
 assert.deepEqual(await page.evaluate(ids=>ids.map(id=>document.getElementById(id)?.textContent),errorIds),['Seleção obrigatória.','Escolha uma opção obrigatória.']);
 assert.equal(await dialog.getByText('Bloqueado por grupo',{exact:true}).count(),0,'disabled optgroup cannot offer selectable identity');
 assert.equal(await dialog.getByText('Ambíguo A',{exact:true}).count(),0,'ambiguous ID excluded');
 assert.equal(await dialog.getByText('Ambíguo B',{exact:true}).count(),0,'ambiguous ID excluded');
 const valid=dialog.getByRole('button',{name:'Vínculo válido',exact:true});assert.equal(await valid.count(),1);await valid.click();await dialog.waitFor({state:'hidden'});
 assert.equal(await page.locator('#relation-value').textContent(),'valid','selected relational ID must reach the consumer unchanged');
 assert(await page.getByRole('button',{name:'Vínculo de teste: Vínculo válido'}).isVisible());
 await page.locator('select[aria-hidden="true"]').selectOption('second');
 assert.equal(await page.locator('#relation-value').textContent(),'second');assert(await page.getByRole('button',{name:'Vínculo de teste: Outro vínculo'}).isVisible());
 await page.getByRole('button',{name:'Validar vínculo'}).click();assert.equal(await page.locator('#relation-submits').textContent(),'1');
}
async function quickLifetime(page,extended=true){
 const dialog=page.getByRole('dialog',{name:'Cadastro assíncrono QA'});
 const create=()=>dialog.getByRole('button',{name:'Criar novo',exact:true});
 const start=async name=>{await create().click();await dialog.getByRole('textbox',{name:'Nome / Descrição Principal'}).fill(name);await dialog.getByRole('button',{name:'Salvar e Selecionar'}).evaluate(el=>{el.click();el.click()});};
 const open=async()=>{await page.evaluate(()=>window.qaSelect.open());await dialog.waitFor()};
 await page.getByRole('button',{name:'Abrir seleção assíncrona'}).click();await start('Primeiro');
 assert.equal(await page.evaluate(()=>window.qaSelect.count()),1,'double click launches only one creation');
 await page.evaluate(()=>window.qaSelect.close());await dialog.waitFor({state:'hidden'});await open();
 assert(await create().isDisabled(),'same scope keeps original in-flight lock');
 await page.evaluate(()=>window.qaSelect.release(0,'old'));
 // Wait for either the correct unlocked dialog or the erroneous closure.
 await page.waitForFunction(()=>document.querySelector('#async-selected').textContent!==''||[...document.querySelectorAll('[role="dialog"] button')].some(b=>b.textContent.includes('Criar novo')&&!b.disabled));
 assert.equal(await page.locator('#async-selected').textContent(),'','late committed result cannot select into reopened form');
 assert(await dialog.isVisible());assert(await create().isEnabled());
 if(!extended){await page.evaluate(()=>window.qaSelect.close());await dialog.waitFor({state:'hidden'});return;}
 await start('Segundo');
 await page.evaluate(()=>window.qaSelect.switchScope());await page.waitForFunction(()=>document.querySelector('#async-scope').textContent==='b');
 await create().waitFor();await start('Terceiro');
 assert.equal(await page.evaluate(()=>window.qaSelect.count()),3);
 await page.evaluate(async()=>{window.qaSelect.release(1,'foreign');await Promise.resolve();await new Promise(requestAnimationFrame);});
 await page.waitForFunction(()=>document.querySelector('#async-selected').textContent!==''||[...document.querySelectorAll('[role="dialog"] button')].some(b=>b.disabled&&b.textContent.includes('Salvando')));
 assert.equal(await page.locator('#async-selected').textContent(),'','foreign completion cannot replace current selection');
 assert(await dialog.getByRole('button',{name:'Salvando...'}).isDisabled());
 await page.evaluate(()=>window.qaSelect.release(2,'current'));
 await dialog.waitFor({state:'hidden'});assert.equal(await page.locator('#async-selected').textContent(),'current');
}
async function documentReviewContract(page){
 const input=page.getByRole('textbox',{name:'Título do documento QA'}),submit=page.getByRole('button',{name:'Revisar criação QA'});
 const dialog=page.getByRole('dialog',{name:'Documento semelhante'}),writes=page.locator('#doc-writes'),outcome=page.locator('#doc-outcome');
 const viewer=page.locator('[data-vault-similar-full-viewer]');
 await input.fill('Receita sintética QA editada');
 await submit.click();await dialog.waitFor();
 assert(await dialog.getByText('Receita existente QA',{exact:true}).isVisible());
 assert.equal(await writes.textContent(),'0','no writer delegation before explicit choice');
 await dialog.screenshot({path:path.join(evidence,'DS03-mounted.png')});
 await dialog.getByRole('button',{name:'Conferir documento existente',exact:true}).click();
 await dialog.locator('[data-vault-similar-existing-detail]').waitFor();
 await dialog.locator('[data-vault-similar-open-page]').click();
 await viewer.waitFor();
 assert((await viewer.innerText()).includes('Descrição completa existente QA preservada'),'in-context viewer must show full description');
 assert((await viewer.innerText()).includes('QA-PROT-01'),'in-context viewer must show full metadata');
 await viewer.locator('[data-vault-similar-attachment-preview]').click();
 await viewer.locator('[data-vault-similar-attachment-panel]').waitFor();
 assert((await viewer.locator('[data-vault-similar-attachment-panel]').innerText()).includes('Receita digital QA'));
 await page.locator('[data-vault-similar-close-full-viewer]').click();
 await viewer.waitFor({state:'hidden'});
 assert.equal(await writes.textContent(),'0');await dialog.getByRole('button',{name:'Voltar à lista'}).click();
 await dialog.getByRole('button',{name:'Voltar e conferir'}).click();await dialog.waitFor({state:'hidden'});
 await page.waitForFunction(()=>document.querySelector('#doc-outcome').textContent==='cancelado');
 assert.equal(await writes.textContent(),'0');assert.equal(await input.inputValue(),'Receita sintética QA editada');
 await submit.click();await dialog.waitFor();
 await dialog.getByRole('button',{name:'Conferir documento existente',exact:true}).click();
 await dialog.locator('[data-vault-similar-open-page]').click();
 await viewer.waitFor();
 await page.evaluate(()=>window.qaDocScope());
 await viewer.waitFor({state:'hidden'});
 await dialog.waitFor({state:'hidden'});
 await page.waitForFunction(()=>document.querySelector('#doc-outcome').textContent==='cancelado');
 assert.equal(await writes.textContent(),'0','old scope cannot keep viewer open or delegate');
 await page.evaluate(()=>window.qaDocScope());await submit.click();await dialog.waitFor();
 await dialog.getByRole('button',{name:'Criar documento distinto'}).evaluate(el=>{el.click();el.click()});
 await dialog.waitFor({state:'hidden'});await page.waitForFunction(()=>document.querySelector('#doc-outcome').textContent==='distinto');
 assert.equal(await writes.textContent(),'1','explicit distinct choice delegates once');
}
async function primitiveContracts(page){
 const field=page.getByRole('textbox',{name:'Contagem sintética'}),confirm=page.getByRole('button',{name:'Conferir contagem QA'});
 assert(await confirm.isDisabled());assert.equal(await page.locator('#decimal-value').textContent(),'empty');
 await field.fill('0');assert(await confirm.isEnabled());assert.equal(await page.locator('#decimal-value').textContent(),'0');assert(await page.getByText('Valor informado: 0 unidades',{exact:true}).isVisible());
 await field.fill(',5');assert.equal(await page.locator('#decimal-value').textContent(),'0.5');assert(await confirm.isEnabled());
 for(const invalid of ['1e2','1.234,56','9007199254740992']){await field.fill(invalid);assert.equal(await field.getAttribute('aria-invalid'),'true');assert(await confirm.isDisabled());assert.equal(await page.locator('#decimal-value').textContent(),'invalid');}
 await field.fill('');assert(await confirm.isDisabled());assert.equal(await page.locator('#decimal-value').textContent(),'empty');
 await page.getByRole('button',{name:'Outra unidade',exact:true}).click();const custom=page.getByRole('textbox',{name:'Unidade informada'});assert.equal(await custom.getAttribute('aria-invalid'),'true');await custom.fill('unidade QA');assert.equal(await custom.getAttribute('aria-invalid'),'false');
 await page.getByRole('button',{name:'comprimido',exact:true}).click();await page.getByRole('button',{name:'Outra unidade',exact:true}).click();assert.equal(await custom.inputValue(),'','a new explicit unit choice must not reuse stale label');
 await page.getByRole('button',{name:'Não informada',exact:true}).click();assert.deepEqual(JSON.parse(await page.locator('#unit-json').textContent()),{code:null,customLabel:''});
 const opener=page.getByRole('button',{name:'Abrir painel QA'});await opener.click();
 const parent=page.getByRole('dialog',{name:'Painel inferior QA'}),child=page.getByRole('dialog',{name:'Painel superior QA'});
 await parent.getByRole('button',{name:'Abrir painel superior QA'}).click();await child.waitFor();
 await page.evaluate(()=>window.qaViewport(400,20,2));
 await page.waitForFunction(()=>document.querySelector('[aria-label="Painel superior QA"]').parentElement.dataset.keyboardOpen==='false');
 assert(await child.getByRole('button',{name:'Ação inferior QA'}).isVisible(),'pinch zoom is not an IME event');
 await child.getByRole('textbox',{name:'Campo interno QA'}).focus();
 await page.evaluate(()=>window.qaViewport(176,30,1));
 await page.waitForFunction(()=>{const d=document.querySelector('[aria-label="Painel superior QA"]');return d?.parentElement.dataset.keyboardOpen==='true'&&Math.abs(d.parentElement.getBoundingClientRect().height-176)<1;});
 assert(!(await child.getByRole('button',{name:'Ação inferior QA'}).isVisible()));
 assert(await child.evaluate(d=>d.getBoundingClientRect().height<=d.parentElement.getBoundingClientRect().height+1),'sheet is bounded by real short viewport');
 await page.evaluate(()=>window.qaViewport(880,0,1));
 await page.evaluate(()=>window.qaModal.dropParent());await parent.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden','out-of-order removal preserves active modal lock');
 assert.equal(await page.evaluate(()=>window.qaModal.back()),true);await child.waitFor({state:'hidden'});
 assert(await opener.evaluate(el=>document.activeElement===el),'return focus survives removal of intermediate layer');
 assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
}
async function migratedModalContracts(page){
 const brainOpener=page.getByRole('button',{name:'Abrir insight QA'});await brainOpener.click();
 const brain=page.getByRole('dialog',{name:'Insight sintético QA'});await brain.waitFor();
 const brainAction=brain.getByRole('button',{name:'Abrir detalhe QA'});await brainAction.click();
 const detail=page.getByRole('dialog',{name:'Detalhe superior QA'});await detail.waitFor();
 const control=detail.getByRole('button',{name:'Controle QA'});
 await control.click({timeout:5000});
 const calendar=detail.getByRole('textbox',{name:'Calendário interno QA'});
 for(const key of ['Escape','Back']){
   await calendar.click();await detail.locator('.vault-calendar').waitFor({timeout:5000});
   if(key==='Escape')await page.keyboard.press(key);else assert(await page.evaluate(()=>window.qaBack()));
   await detail.locator('.vault-calendar').waitFor({state:'hidden',timeout:5000});
   assert(await detail.isVisible());assert.equal(await calendar.inputValue(),'16/12/2026');
   assert(await calendar.evaluate(el=>el===document.activeElement));
 }
 assert(await detail.evaluate(el=>{const parent=el.parentElement;return Number(getComputedStyle(parent).zIndex)>Number(getComputedStyle(document.querySelector('[aria-labelledby="vault-insight-title"]')).zIndex);}), 'computed stacking must follow actual modal order');
 await page.keyboard.press('Escape');await detail.waitFor({state:'hidden'});assert(await brain.isVisible(),'Escape must dismiss only the upper layer');
 assert(await brainAction.evaluate(el=>document.activeElement===el),'return to Brain action');
 assert.equal(await page.evaluate(()=>window.qaBack()),true,'native Back must recognize Brain');await brain.waitFor({state:'hidden'});
 assert(await brainOpener.evaluate(el=>document.activeElement===el));assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
 const opener=page.getByRole('button',{name:'Abrir tipos QA'});
 await opener.click();const types=page.getByRole('dialog',{name:'Selecionar tipo'});await types.waitFor();
 const search=types.getByRole('searchbox',{name:'Buscar tipo de documento'});await search.fill('receita');
 await types.getByRole('button',{name:/Receita médica|Receita Receitas/}).click();await types.waitFor({state:'hidden'});
 assert.equal(await page.locator('#selected-doc').textContent(),'receita');assert(await opener.evaluate(el=>document.activeElement===el));
 const imageOpener=page.getByRole('button',{name:'Abrir imagem QA'});await imageOpener.click();
 const viewer=page.getByRole('dialog',{name:'Visualizar documento: Imagem sintética QA'});await viewer.waitFor();
 const close=viewer.getByRole('button',{name:'Fechar documento'});await close.focus();
 await page.keyboard.press('Shift+Tab');assert(await viewer.getByRole('button',{name:'Compartilhar'}).evaluate(el=>document.activeElement===el));
 await page.keyboard.press('Tab');assert(await close.evaluate(el=>document.activeElement===el));
 assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
 // Native Back consults exactly the same layer as Escape.
 assert.equal(await page.evaluate(()=>window.qaBack()),true);await viewer.waitFor({state:'hidden'});assert(await imageOpener.evaluate(el=>document.activeElement===el));
 const formatOpener=page.getByRole('button',{name:'Abrir formatos QA'});await formatOpener.click();
 const formats=page.getByRole('dialog',{name:'Mais formatos'});await formats.waitFor();
 const choice=formats.locator('button[aria-pressed]').first();assert(await choice.isVisible());await choice.click();await formats.waitFor({state:'hidden'});
 assert.notEqual(await page.locator('#selected-format').textContent(),'');assert(await formatOpener.evaluate(el=>document.activeElement===el));
 const bodyOpener=page.getByRole('button',{name:/Região do corpo/});await bodyOpener.click();const body=page.getByRole('dialog',{name:'Região da cirurgia'});await body.waitFor();
 await page.keyboard.press('Escape');await body.waitFor({state:'hidden'});assert(await bodyOpener.evaluate(el=>document.activeElement===el));
 assert.equal(await page.evaluate(()=>document.body.style.overflow),'');assert.equal(await page.evaluate(()=>window.qaBack()),false);
}
async function toastReceiptContract(extended=true){
  const page=await browser.newPage({viewport:{width:390,height:880},isMobile:true,hasTouch:true});
  try{
   await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:'+server.address().port)?r.continue():r.abort());
   await page.goto('http://127.0.0.1:'+server.address().port+'/?toast-receipt=1');
   await page.getByRole('button',{name:'Iniciar retorno QA'}).tap();
   assert(await page.getByText('Outro contexto QA',{exact:true}).isVisible());
   await page.getByRole('button',{name:'Detalhes',exact:true}).tap();
   const receipt=page.getByRole('dialog',{name:'Detalhes do registro',exact:true});await receipt.waitFor();
   assert(await receipt.getByText('Resultado anterior QA',{exact:true}).isVisible());
   await page.evaluate(async()=>{window.qaToast.update();await Promise.resolve();await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   assert.equal(await receipt.getByText('Resultado atualizado QA',{exact:true}).count(),1,'open receipt must follow the current operation feedback');
   assert.equal(await receipt.getByText('Resultado anterior QA',{exact:true}).count(),0);
   assert(await receipt.getByText('Operação QA concluída',{exact:true}).isVisible());
   if(!extended)return;
   await page.evaluate(async()=>{window.qaToast.pressure();await Promise.resolve();await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   assert(await receipt.isVisible(),'unrelated transient feedback must not dismiss the open receipt');
   assert(await receipt.getByText('Resultado atualizado QA',{exact:true}).isVisible());
   await page.evaluate(async()=>{window.qaToast.updateEvicted();await Promise.resolve();await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
   assert(await receipt.getByText('Resultado preservado QA',{exact:true}).isVisible(),'open receipt stays current after its transient toast was evicted');
   await page.evaluate(()=>window.qaToast.replace());await receipt.waitFor({state:'hidden'});
   assert(await page.getByText('Nova tentativa QA',{exact:true}).isVisible());assert(await page.getByText('Outro contexto pressão 4 QA',{exact:true}).isVisible());
   assert.equal(await page.getByText('Operação QA concluída',{exact:true}).count(),0,'retry retracts only superseded scoped feedback');
  }finally{await page.close();}
}
async function preferenceLifetimeContract(extended=true){
  const page=await browser.newPage({viewport:{width:390,height:880},isMobile:true,hasTouch:true});
  try{
    await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:'+server.address().port)?r.continue():r.abort());
    await page.goto('http://127.0.0.1:'+server.address().port+'/?preferences=1');
    const action=page.getByRole('button',{name:'Alterar preferência QA'});
    const ready=async owner=>{await page.waitForFunction(owner=>document.querySelector('#preference-owner')?.textContent===owner&&document.querySelector('#preference-ready')?.textContent==='true',owner);assert.equal(await page.locator('#preference-home').textContent(),owner==='a'?'essential':'complete');};
    const start=async count=>{await action.tap();await page.waitForFunction(count=>window.qaPreferenceRepo.count()===count,count);assert(await action.isDisabled());};
    const settle=async(index,kind)=>{await page.evaluate(async({index,kind})=>{window.qaPreferenceRepo.finish(index,kind);await Promise.resolve();await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);},{index,kind});};
    await ready('a');await start(1);
    await page.getByRole('button',{name:'Conta B QA'}).tap();await ready('b');await start(2);
    await page.getByRole('button',{name:'Conta A QA'}).tap();await ready('a');await start(3);
    await settle(0,'committed');
    assert.equal(await page.evaluate(()=>window.qaPreferenceHaptics),0,'stale preference completion must not emit haptic feedback');
    assert(await action.isDisabled(),'late result cannot unlock the new owner lifetime');
    if(!extended)return;
    await settle(1,'error');assert.equal(await page.getByRole('alert').count(),0,'stale error cannot enter current feedback');
    await settle(2,'success');await page.waitForFunction(()=>window.qaPreferenceHaptics===1);assert(await action.isEnabled());
    await start(4);await settle(3,'error');await page.getByRole('alert').waitFor();assert(await action.isEnabled());assert.equal(await page.evaluate(()=>window.qaPreferenceHaptics),1);
  }finally{await page.close();}
}
async function runtimeInputCase(type,allowed){
  const page=await browser.newPage({viewport:{width:390,height:880},isMobile:true,hasTouch:true});
  try{
    await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:'+server.address().port)?r.continue():r.abort());
    await page.goto('http://127.0.0.1:'+server.address().port+'/?runtime-input=1&type='+encodeURIComponent(type));
    await page.waitForFunction(()=>document.querySelector('input,#qa-input-refusal'));
    const field=page.locator('input');
    if(allowed){assert.equal(await field.count(),1);assert.equal(await field.getAttribute('type'),type);assert.equal(await page.locator('#qa-input-refusal').count(),0);}
    else{assert.equal(await field.count(),0,'dynamic native temporal field must be rejected before mount');assert(await page.locator('#qa-input-refusal').isVisible());}
  }finally{await page.close();}
}
async function openCards(width,font=100,compact=false){
  const page=await browser.newPage({viewport:{width,height:880},isMobile:true,hasTouch:true});
  await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:'+server.address().port)?route.continue():route.abort());
  await page.goto('http://127.0.0.1:'+server.address().port+'/?cards=1'+(compact?'&compact=1':''));
  await page.addStyleTag({content:'html{font-size:'+font+'%}'});
  return page;
}
async function assertCardTarget(locator,message){
  await locator.scrollIntoViewIfNeeded();
  // Inline links and labels can span multiple fragment rectangles. Their
  // bounding union may contain a line gap or whitespace owned by the card.
  // Test each *actual* visible fragment, never a point outside the element.
  const target=await locator.evaluate(el=>{
    const style=getComputedStyle(el);
    const fragments=Array.from(el.getClientRects()).filter(r=>r.width>0&&r.height>0).map(r=>{
      const l=Math.max(0,r.left),t=Math.max(0,r.top),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
      const visible=right>l&&bottom>t,x=(l+right)/2,y=(t+bottom)/2;
      const hit=visible?document.elementFromPoint(x,y):null;
      return {visible,x,y,w:r.width,h:r.height,tag:hit?.tagName??null,accepted:!!hit&&(hit===el||el.contains(hit))};
    });
    const visible=fragments.filter(f=>f.visible);
    return {accepted:visible.length>0&&visible.every(f=>f.accepted),tag:el.tagName,pointerEvents:style.pointerEvents,zIndex:style.zIndex,fragments,viewport:{w:innerWidth,h:innerHeight},point:visible[0]};
  });
  assert(target.accepted,message+' '+JSON.stringify(target));
  return target.point;
}
async function cardContracts(page,extended=true){
  const nav=page.getByRole('button',{name:'Ver detalhes do primeiro registro QA',exact:true}),second=page.getByRole('button',{name:'Ver detalhes do segundo registro QA',exact:true});
  await nav.waitFor();assert.equal(await nav.count(),1);assert.equal(await second.count(),1);
  assert.equal(await page.locator('article button button, article button a[href], article button input, article button select, article button textarea, article button summary').count(),0,'card controls cannot be nested in navigation button');
  const link=page.getByRole('link',{name:'Abrir vínculo QA'});
  const linkPoint=await assertCardTarget(link,'nested card link must keep its pointer hit target');
  await page.touchscreen.tap(linkPoint.x,linkPoint.y);assert.equal(await page.locator('#card-links').textContent(),'1');assert.equal(await page.locator('#card-navigation').textContent(),'0');
  if(!extended)return;
  const field=page.getByRole('textbox',{name:'Texto interno QA'});await assertCardTarget(field,'card text field must be reachable by pointer');await field.tap();assert(await field.evaluate(el=>el===document.activeElement));await field.fill('QA');
  const label=page.locator('label[for="card-toggle"]');await assertCardTarget(label,'card label must be reachable by pointer');await label.tap();assert(await page.getByRole('checkbox',{name:'Marcar opção QA'}).isChecked());
  const select=page.getByRole('combobox',{name:'Escolha QA'});await assertCardTarget(select,'card select must be reachable by pointer');await select.selectOption('b');assert.equal(await select.inputValue(),'b');
  const summary=page.locator('article summary');await assertCardTarget(summary,'card summary must retain pointer target');await summary.tap();assert(await page.getByText('Detalhe sintético QA',{exact:true}).isVisible());
  for(const name of ['Ação interna QA','Ação externa QA']){const action=page.getByRole('button',{name,exact:true});await assertCardTarget(action,'card action must keep its pointer target');await action.tap();}
  assert.equal(await page.locator('#card-actions').textContent(),'2');assert.equal(await page.locator('#card-navigation').textContent(),'0','internal actions cannot navigate card');
  const labelText=page.locator('#card-static-text');await labelText.scrollIntoViewIfNeeded();const r=await labelText.boundingBox();assert(r);await page.touchscreen.tap(r.x+r.width/2,r.y+r.height/2);
  assert.equal(await page.locator('#card-navigation').textContent(),'1','noninteractive card surface navigates once');
  await nav.press('Enter');assert.equal(await page.locator('#card-navigation').textContent(),'2','keyboard navigation invokes exactly once');
  await second.press('Enter');assert.equal(await page.locator('#card-secondary').textContent(),'1');assert.equal(await page.locator('#card-navigation').textContent(),'2');
  assert.equal(await field.inputValue(),'QA','internal state retained');assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
}
async function noImplicitTime(page){
 await chooseDate(page);
 assert.equal(await page.locator('#value').textContent(),'','date-only must not commit a time');
 assert(await page.getByRole('button',{name:'Salvar exemplo'}).isDisabled());
}
(async()=>{
 const css=spawnSync(process.execPath,[path.join(root,'node_modules/tailwindcss/lib/cli.js'),'-i',path.join(root,'app/globals.css'),'-o',path.join(tmp,'theme.css'),'--minify'],{cwd:root,encoding:'utf8'});
 if(css.status!==0)throw Error(css.stderr);
 await build(false);
 server=http.createServer((request,response)=>{const name=request.url.split('?')[0];response.setHeader('Cache-Control','no-store');if(name==='/'){response.setHeader('Content-Type','text/html');return response.end(html)}const f=path.join(tmp,path.basename(name));if(!fs.existsSync(f)){response.statusCode=404;return response.end()}response.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':'text/css');response.end(fs.readFileSync(f));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 browser=await chromium.launch({headless:true,...(process.env.VAULT_CHROMIUM_EXECUTABLE?{executablePath:process.env.VAULT_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});
 for(const width of [320,360,390,430])for(const font of [100,125]){
  const page=await open(width,font);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   const time=page.getByRole('textbox',{name:'Horário. Exemplo: 15:00',exact:true}),date=page.getByRole('textbox',{name:'Data',exact:true}),save=page.getByRole('button',{name:'Salvar exemplo'});
   assert(await time.isDisabled());await noImplicitTime(page);assert(await time.isEnabled());
   await time.fill('15:');await page.locator('#help').click();assert.equal(await page.locator('#value').textContent(),'');assert.equal(await date.inputValue(),'16/12/2026');assert(await save.isDisabled());
   await time.fill('15:30');assert.equal(await page.locator('#value').textContent(),'2026-12-16T15:30');assert(await save.isEnabled());
   await time.fill('16:01');assert.equal(await page.locator('#value').textContent(),'');assert(await save.isDisabled());assert.equal(await date.inputValue(),'16/12/2026');
   await time.fill('00:00');assert.equal(await page.locator('#value').textContent(),'2026-12-16T00:00');assert(await save.isEnabled());
   const field=page.getByRole('textbox',{name:'Campo de teste'});assert.equal(await field.getAttribute('aria-invalid'),'true');const ids=(await field.getAttribute('aria-describedby')).split(/\s+/);assert(ids.includes('help'));assert.equal(ids.length,2);assert.equal(await page.evaluate(ids=>ids.every(id=>!!document.getElementById(id)),ids),true);
   const area=page.getByRole('textbox',{name:'Texto de teste'});assert.equal(await area.getAttribute('aria-invalid'),'true');const areaIds=(await area.getAttribute('aria-describedby')).split(/\s+/);assert(areaIds.includes('help'));assert.equal(areaIds.length,2);assert.equal(await page.evaluate(ids=>ids.every(id=>!!document.getElementById(id)),areaIds),true);
   const issued=page.getByRole('textbox',{name:'Emissão de teste'});assert.equal(await issued.inputValue(),'15/12/2026');assert.equal(await issued.getAttribute('aria-required'),'true');assert.equal(await issued.getAttribute('aria-invalid'),'true');
   const issueId=await issued.getAttribute('aria-describedby');assert(issueId);assert.equal(await page.evaluate(id=>document.getElementById(id)?.textContent,issueId),'Confira a emissão');
   await page.getByRole('button',{name:'Limpar Emissão de teste',exact:true}).click();assert.equal(await page.locator('#issued').textContent(),'');assert.equal(await issued.inputValue(),'');assert.equal(await issued.evaluate(el=>el===document.activeElement),true);
   await truthfulBusy(page);await page.getByRole('button',{name:'Ação de teste'}).click();assert.equal(await page.locator('#actions').textContent(),'1');assert.equal(await page.locator('#submits').textContent(),'0');
   await page.getByRole('button',{name:'Enviar exemplo'}).click();assert.equal(await page.locator('#submits').textContent(),'1');assert.equal(await page.locator('#actions').textContent(),'1');
   await semanticInk(page);
   await relationContract(page);
   if(width===390&&font===100){await quickLifetime(page);await documentReviewContract(page);}
   const details=page.locator('section[aria-label="Recibo de evidências do insight"] > details');assert.equal(await details.getAttribute('open'),null);assert(await page.getByText('As evidências são parciais e não estabelecem um diagnóstico.',{exact:true}).isVisible());assert(!(await page.getByText('Amostra declarada',{exact:true}).isVisible()));
   await details.locator('summary').click();assert(await page.getByText('Amostra declarada',{exact:true}).isVisible());await details.locator('summary').click();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await page.screenshot({path:path.join(evidence,'dc19-dc21-ds05-'+width+'-'+font+'.png'),fullPage:true});
   await time.fill('15:');await page.getByRole('button',{name:'Trocar contexto de teste'}).click();assert.equal(await date.inputValue(),'');assert.equal(await time.inputValue(),'');assert(await save.isDisabled());assert.deepEqual(errors,[]);
   results.push({width,font,status:'PASS'});
  }finally{await page.close();}
 }
 for(const width of [320,360,390,430])for(const font of [100,125]){
  const page=await browser.newPage({viewport:{width,height:880},isMobile:true,hasTouch:true});
  try{
   await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:'+server.address().port)?route.continue():route.abort());
   await page.goto('http://127.0.0.1:'+server.address().port+'/?concepts=1');
   await page.addStyleTag({content:'html{font-size:'+font+'%}'});
   const hero=page.locator('#hero-qa'),stock=page.locator('#stock-qa');
   await hero.waitFor({timeout:6000});
   assert.equal(await hero.getByRole('progressbar').getAttribute('aria-valuenow'),'80');
   assert.doesNotMatch(await hero.innerText(),/Revisar doses|Ver horários de hoje/);
   await hero.screenshot({path:path.join(evidence,'DS01-routine-'+width+'-'+font+'.png')});
   await hero.getByRole('button').tap();assert.equal(await page.locator('#hero-count').textContent(),'1');
   assert.deepEqual(await stock.locator('summary').allTextContents(),['Ver registros (2)','Ver registros (1)']);
   await stock.screenshot({path:path.join(evidence,'DS02-groups-'+width+'-'+font+'.png')});
   await stock.locator('summary').first().tap();await stock.locator('li').first().waitFor();assert.equal(await stock.locator('li').count(),2);
   await stock.getByRole('button',{name:'Conferir medicamento'}).last().tap();assert.equal(await page.locator('#stock-id').textContent(),'b');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }finally{await page.close();}
 }
 for(const ref of JSON.parse(fs.readFileSync('docs/guardian-master/approved-concepts-v1.json','utf8')).contracts.slice(0,3).map(x=>x.reference)){
  fs.copyFileSync(path.join(root,'docs/guardian-master',ref.file),path.join(evidence,'original-'+ref.file));
 }
 const primitiveResults=[];
 for(const width of [320,360,390,430])for(const font of [100,125]){
  const page=await open(width,font,true);
  try{await primitiveContracts(page);await page.screenshot({path:path.join(evidence,'dc24-dc26-'+width+'-'+font+'.png'),fullPage:true});primitiveResults.push({width,font,status:'PASS'});}finally{await page.close();}
 }
 const modalConsumerResults=[];
 for(const width of [320,390]){const page=await browser.newPage({viewport:{width,height:880},isMobile:true,hasTouch:true});await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:'+server.address().port)?route.continue():route.abort());try{await page.goto('http://127.0.0.1:'+server.address().port+'/?modal-consumers=1');await migratedModalContracts(page);modalConsumerResults.push({width,status:'PASS'});}finally{await page.close();}}
 await toastReceiptContract();
 await preferenceLifetimeContract();
 const nativeInputCases=[];
 for(const type of ['text','password','email','number','search','date','time','datetime-local','DATE']){
  const allowed=['text','password','email','number','search'].includes(type);await runtimeInputCase(type,allowed);nativeInputCases.push({type,allowed,status:'PASS'});
 }
 const cardResults=[];
 for(const width of [320,360,390,430])for(const font of [100,125])for(const compact of [false,true]){
  const page=await openCards(width,font,compact);
  try{await cardContracts(page);await page.screenshot({path:path.join(evidence,'dc28-card-'+width+'-'+font+'-'+(compact?'compact':'default')+'.png'),fullPage:true});cardResults.push({width,font,compact,status:'PASS'});}finally{await page.close();}
 }
 await build('toast-stale');let toastStaleRejected=false;
 try{await toastReceiptContract(false);}catch(e){assert.match(e.message,/open receipt must follow the current operation feedback/);toastStaleRejected=true;}
 assert(toastStaleRejected,'stale detail snapshot mutant must be rejected');
 await build('preference-feedback');let preferenceFeedbackRejected=false;
 try{await preferenceLifetimeContract(false);}catch(e){assert.match(e.message,/stale preference completion must not emit haptic feedback/);preferenceFeedbackRejected=true;}
 assert(preferenceFeedbackRejected,'stale preference completion feedback mutant must be rejected');
 await build('native-input');let inputGuardRejected=false;
 try{await runtimeInputCase('date',false);}catch(e){assert.match(e.message,/dynamic native temporal field must be rejected before mount/);inputGuardRejected=true;}
 assert(inputGuardRejected,'canonical Input dynamic temporal guard mutant must be rejected');
 await build('card-link');const cardNegative=await openCards(390);let cardRejected=false;
 try{await cardContracts(cardNegative,false);}catch(e){assert.match(e.message,/nested card link must keep its pointer hit target/);cardRejected=true;}finally{await cardNegative.close();}
 assert(cardRejected,'card link pointer mutant must be rejected');
 await build(true);const negative=await open(390);let rejected=false;
 try{await noImplicitTime(negative);}catch(e){assert.match(e.message,/date-only must not commit a time/);rejected=true;}
 finally{await negative.close();}
 assert(rejected,'mounted midnight mutation must be rejected');
 await build('busy');const busyNegative=await open(390);let busyRejected=false;
 try{await truthfulBusy(busyNegative);}catch(e){assert.match(e.message,/loading must expose busy/);busyRejected=true;}finally{await busyNegative.close();}
 assert(busyRejected,'mounted busy mutation must be rejected');
 await build('group');const groupNegative=await open(390);let groupRejected=false;
 try{await relationContract(groupNegative);}catch(e){assert.match(e.message,/disabled optgroup cannot offer selectable identity/);groupRejected=true;}finally{await groupNegative.close();}
 assert(groupRejected,'disabled group mutation must be rejected');
 await build('wrong-id');const idNegative=await open(390);let idRejected=false;
 try{await relationContract(idNegative);}catch(e){assert.match(e.message,/selected relational ID must reach the consumer unchanged/);idRejected=true;}finally{await idNegative.close();}
 assert(idRejected,'wrong ID mutation must be rejected');
 await build('late');const lateNegative=await open(390);let lateRejected=false;
 try{await quickLifetime(lateNegative,false);}catch(e){assert.match(e.message,/late committed result cannot select into reopened form/);lateRejected=true;}finally{await lateNegative.close();}
 assert(lateRejected,'stale quick-create mutation must be rejected');
 fs.writeFileSync(path.join(evidence,'results.json'),JSON.stringify({scope:'mounted synthetic components; no domain writer or Android',cases:results,primitiveCases:primitiveResults,modalConsumerCases:modalConsumerResults,cardCases:cardResults,toastReceiptLifetime:'actual provider, open details update after transient eviction, scoped retry and independent feedback',negativeToastStaleRejected:toastStaleRejected,preferenceLifetime:'actual mounted provider and ToastProvider, real synthetic IndexedDB read, deferred writer port, A-B-A',negativePreferenceFeedbackRejected:preferenceFeedbackRejected,nativeInputCases,negativeNativeInputGuardRejected:inputGuardRejected,negativeCardLinkRejected:cardRejected,negativeMidnightRejected:rejected,negativeBusyRejected:busyRejected,negativeDisabledGroupRejected:groupRejected,negativeLateCreateRejected:lateRejected,negativeWrongIdentityRejected:idRejected,ds03DecisionFixture:'cancel, scope switch, explicit distinct, no delegation before decision; synthetic repository port'},null,2));
 console.log('XXIV mounted DC01/DC11/DC19/DC20/DC21/DC22/DC23/DC28/DS05 partial contracts PASS; card pointer mutant rejected; midnight, busy, disabled group, wrong identity and stale creation mutants rejected; DS03 decision fixture; '+results.length+' geometries');
})().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));});
