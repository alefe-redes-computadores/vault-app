#!/usr/bin/env node
'use strict';
// Real source render, synthetic account/ports; never accesses clinical production.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..'),external=process.env.VAULT_BROWSER_MODULES;
if(!external)throw Error('Missing isolated browser dependencies');
const req=createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium:pw}=req('playwright-core');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-p0-terminal-')),out=path.join(root,'artifacts','p0-terminal-visual');
fs.mkdirSync(out,{recursive:true});
const more=fs.readFileSync(path.join(root,'app/mais/page.tsx'),'utf8');
const start=more.indexOf('<MoreArea id="dados"'),end=more.indexOf('</MoreArea>',start)+11;
const backupStart=more.indexOf('<MoreRouteEntry id="backup"');
const advancedStart=more.indexOf('<MoreArea id="avancadas"');
const advancedEnd=more.indexOf('</MoreArea>',advancedStart)+11;
assert(start>=0&&end>start&&backupStart>end&&advancedStart>backupStart&&advancedEnd>advancedStart);
const fixture=`
import React,{useState} from 'react';
import {motion,AnimatePresence} from 'framer-motion';
import {Activity,RefreshCw,AlertTriangle,CheckCircle2,ChevronRight,Shield,Terminal,ChevronUp,ChevronDown,ShieldAlert,Trash2,Loader2,Bug} from 'lucide-react';
import {MoreArea,MoreRouteEntry} from '@/components/MoreSectionIndex';
import {OperationalReadinessM103} from '@/components/OperationalReadinessM103';
import {formatPtBrQuantity} from '@/lib/ui/quantity-ptbr';
export function MoreFixture(){
 const [diagnosticOpen,setDiagnosticOpen]=useState(false);
 const user={id:'qa-owner'},activePersonId='qa-person',activePerson={user_id:user.id},isDiagnosticOwner=!location.search.includes('member'),isSyncing=false,queueKnown=true,pendingQueueCount=0,syncRuntime={phase:'error'},isOnline=true,totalLocalItems=2,isNativeApp=false,syncLogs=[],erudaEnabled=false,erudaLoading=false;
 const router={push:href=>{window.qaNavigation=href}},trigger=()=>{},handleSync=()=>{},setShowClearDataModal=()=>{window.qaMaintenance=true},setShowUnlockModal=()=>{},handleShowLogs=()=>{},clearLogs=()=>{},showToast=()=>{},handleErudaToggle=()=>{};
 const ExportButton=()=> <button type="button" className="min-h-12 w-full rounded-xl bg-surface p-3 text-sm">Exportar dados</button>;
 const Macro02EvidencePanel=()=> <p>Verificação técnica (porta sintética)</p>;
 return <div id="mais-workspace">`+more.slice(start,end)+more.slice(backupStart,more.indexOf('/>',backupStart)+2)+more.slice(advancedStart,advancedEnd)+`</div>;
}
`;
fs.writeFileSync(path.join(dir,'more.tsx'),fixture);
fs.writeFileSync(path.join(dir,'entry.tsx'),`
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {VaultStartupState} from '@/components/SplashScreen';
import {MedicationPackageConversionSS7} from '@/components/saude/MedicationPackageConversionSS7';
import {MedicationCustomColorEditorM138} from '@/components/saude/MedicationCustomColorEditorM138';
import {MedicationIdentityColorPicker} from '@/components/saude/MedicationIdentityColorPicker';
import {toggleMedicationIdentityColor} from '@/lib/medications/identity-color-selection';
import {PharmacyIdentityEditor,PharmacySelectionCard} from '@/components/saude/PharmacyIdentity';
import {MedicationCatalogQuickOption} from '@/components/saude/MedicationCatalogQuickOption';
import {MedicationCatalogIdentitySummary} from '@/components/saude/MedicationCatalogIdentitySummary';
import {MoreFixture} from './more';
const query=new URLSearchParams(location.search),surface=query.get('surface');
function App(){
 const [colors,setColors]=useState(['#22D3EE']),[balance,setBalance]=useState(0),[identity,setIdentity]=useState(null),[chosen,setChosen]=useState(false);
 const toggle=hex=>setColors(previous=>toggleMedicationIdentityColor(previous,hex,'capsula'));
 if(surface==='startup')return <VaultStartupState phase={query.get('phase')||'cloud'} onRetry={query.get('phase')==='error'?()=>{window.qaRetry=true}:undefined}/>;
 return <main className="mx-auto max-w-lg space-y-4 bg-void p-4 text-ink-primary">
 {surface==='package'&&<><h1 className="text-xl font-bold">Estoque inicial</h1><MedicationPackageConversionSS7 medication={{estoque_unidade_medida:'cápsulas'}} draftBalance onDraftApply={e=>setBalance(e.totalUnits)}/><output data-testid="balance">{balance}</output></>}
 {surface==='color'&&<><h1 className="text-xl font-bold">Identidade visual</h1><MedicationIdentityColorPicker colors={colors} maxColors={2} onToggleColor={toggle} ownerId={query.get('owner')||'qa-owner'}><MedicationCustomColorEditorM138 colors={colors} format="capsula" onChoose={toggle} ownerId={query.get('owner')||'qa-owner'}/></MedicationIdentityColorPicker><output data-testid="colors">{colors.join(',')}</output></>}
 {surface==='pharmacy'&&<><PharmacySelectionCard pharmacy={{nome:'Farmácia de teste',endereco:'Rua de teste, 100',telefone:'(00) 00000-0000'}}/><PharmacySelectionCard pharmacy={{nome:'Unidade sem contato'}}/><PharmacyIdentityEditor name="Farmácia de teste" value={identity} onChange={setIdentity}/><output data-testid="identity">{JSON.stringify(identity)}</output></>}
 {surface==='catalog'&&<><MedicationCatalogQuickOption result={{canonicalName:'Referência sintética',referenceType:'product',registrationLocator:'QA-000'}} selected={chosen} onSelect={()=>setChosen(true)}/>{chosen&&<MedicationCatalogIdentitySummary canonicalName="Referência sintética" referenceType="product" authorityLabel="Referência de teste" divergent={false} manufacturer="Fabricante sintético" registrationNumber="QA-000"/>}</>}
 {surface==='more'&&<MoreFixture/>}
 </main>;
}
createRoot(document.getElementById('root')).render(<App/>);
`);
(async()=>{let server,browser;const results=[];try{
 await esbuild.build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'source',setup(build){build.onResolve({filter:/^@\//},a=>build.resolve(path.join(root,a.path.slice(2)),{resolveDir:root,kind:a.kind}));}}]});
 execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
 const fonts=[['Inter','inter',400],['Inter','inter',500],['Inter','inter',600],['Inter','inter',700],['Space Grotesk','space-grotesk',500],['Space Grotesk','space-grotesk',600],['Space Grotesk','space-grotesk',700]];
 fs.appendFileSync(path.join(dir,'ui.css'),fonts.map(([family,id,weight])=>'@font-face{font-family:"'+family+'";font-weight:'+weight+';src:url(data:font/woff2;base64,'+fs.readFileSync(path.join(external,'node_modules','@fontsource',id,'files',id+'-latin-'+weight+'-normal.woff2')).toString('base64')+') format("woff2")}').join('\n')+'\n:root{--font-body:"Inter";--font-display:"Space Grotesk";--font-mono:monospace}body{font-family:var(--font-body),sans-serif}');
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html class="dark" lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"></head><body><div id="root"></div><script src="/ui.js"></script></body></html>');
 server=http.createServer((q,res)=>{const url=new URL(q.url,'http://localhost').pathname;const files={'/':['index.html','text/html'],'/ui.js':['ui.js','application/javascript'],'/ui.css':['ui.css','text/css'],'/icon-v2-192x192.png':[path.join(root,'public/icon-v2-192x192.png'),'image/png']};const f=files[url];if(!f){res.writeHead(404).end();return;}res.setHeader('Content-Type',f[1]);res.end(fs.readFileSync(path.isAbsolute(f[0])?f[0]:path.join(dir,f[0])));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
 const chromium=(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
 browser=await pw.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:true});
 for(const width of [320,360,390,430])for(const scale of [100,125]){
 const p=await browser.newPage({viewport:{width,height:740},isMobile:true,hasTouch:true,reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort());
 const open=async(query)=>{await p.goto(origin+'?'+query);await p.addStyleTag({content:'html{font-size:'+scale+'%}'});await p.locator('main').waitFor();await p.evaluate(()=>document.fonts.ready);};
 const capture=async(name)=>{await p.evaluate(()=>window.scrollTo(0,0));await p.screenshot({path:path.join(out,name+'-'+width+'-'+scale+'.png'),fullPage:true,animations:'disabled'});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' horizontal overflow '+width+'/'+scale);assert.deepEqual(errors,[]);results.push({name,width,scale});};
 for(const phase of ['cloud','offline','error','local']){await open('surface=startup&phase='+phase);assert(await p.getByText('Sua saúde. Sua história. Sua vida.',{exact:true}).isVisible());assert(await p.locator('img').evaluate(e=>e.complete&&e.naturalWidth>0));if(phase==='error'){await p.getByRole('button',{name:'Tentar novamente'}).click();assert(await p.evaluate(()=>window.qaRetry));}await capture('startup-'+phase);}
 await open('surface=package');await p.getByText('Informar por caixas fechadas (opcional)',{exact:true}).click();await p.getByLabel('Caixas recebidas').fill('2');await p.getByLabel('Unidades por caixa').fill('20');const apply=p.getByRole('button',{name:'Aplicar total conferido'});assert(await apply.isDisabled());await p.getByRole('checkbox').check();await apply.click();assert.equal(await p.getByTestId('balance').textContent(),'40');await capture('package');
 await open('surface=color');assert.equal(await p.locator('input[type=color]').count(),0,'no native color picker');await p.getByRole('button',{name:'Personalizar cor',exact:true}).click();assert(await p.getByRole('dialog',{name:'Personalizar cor'}).isVisible());const beforeColor=await p.getByTestId('colors').textContent();await p.getByLabel('Matiz',{exact:true}).fill('180');await capture('color-editor');await p.getByRole('button',{name:'Cancelar',exact:true}).click();assert.equal(await p.getByTestId('colors').textContent(),beforeColor);await p.getByRole('button',{name:'Personalizar cor',exact:true}).click();await p.getByText('Informar código HEX (opcional)',{exact:true}).click();await p.getByLabel('Código da cor').fill('#123ABC');await p.getByRole('button',{name:'Aplicar e salvar cor'}).click();assert((await p.getByTestId('colors').textContent()).includes('#123ABC'));await capture('color');
 await open('surface=pharmacy');await p.getByRole('button',{name:'Serviço público',exact:true}).click();await p.getByRole('button',{name:'Cor #60A5FA',exact:true}).click();assert((await p.getByTestId('identity').textContent()).includes('#60A5FA'));await capture('pharmacy');
 await open('surface=catalog');await p.getByRole('button',{name:'Usar referência Referência sintética'}).click();assert(await p.getByText('Fabricante no registro: Fabricante sintético').isVisible());await capture('catalog');
 await open('surface=more');
 const enterArea=async id=>{await p.locator('#mais-destino-'+id+' [data-more-entry]').click();await p.locator('#mais-'+id+'[open]').waitFor();};
 const leaveArea=async id=>{await p.locator('#mais-destino-'+id+' [data-more-header] a').click();await p.locator('#mais-'+id+'[open]').waitFor({state:'hidden'});};
 await enterArea('dados');await p.locator('#mais-recurso-central-diagnostico').click();assert.equal(await p.evaluate(()=>window.qaNavigation),'/diagnostico');const sync=await p.locator('#mais-recurso-sync').boundingBox(),exportBox=await p.locator('#mais-recurso-exportar').boundingBox();await leaveArea('dados');const backup=await p.locator('#mais-recurso-backup').boundingBox();assert(backup&&sync&&exportBox&&Math.abs(backup.width-sync.width)<=2&&Math.abs(exportBox.width-sync.width)<=2,'Mais recovery/export must be full width');await enterArea('avancadas');assert.equal(await p.locator('#mais-destino-avancadas h2').count(),1);
 assert.equal(await p.locator('#mais-avancadas button').getByText('Ferramentas avançadas',{exact:true}).count(),0);
 assert(await p.getByRole('heading',{name:'Ferramentas avançadas',exact:true}).evaluate(e=>e.scrollWidth<=e.clientWidth+1),'advanced title clipping');assert(await p.getByText('Limpar dados locais',{exact:true}).isHidden());await capture('more');await p.locator('#mais-recurso-diagnostico').click();assert(await p.getByText('Resumo de sincronização',{exact:true}).isVisible());const widthOwner=await p.locator('#mais-recurso-diagnostico').boundingBox();assert(widthOwner&&Math.abs(widthOwner.width-backup.width)<=2);await capture('more-advanced');
 await leaveArea('avancadas');await enterArea('avancadas');assert.equal(await p.locator('#mais-recurso-diagnostico').getAttribute('aria-expanded'),'false');
 await open('surface=more&member=1');assert.equal(await p.locator('#mais-recurso-diagnostico').count(),0);assert(await p.locator('#mais-recurso-backup').isVisible());await capture('more-member');await p.close();
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({source:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),fixture:true,results},null,2));console.log('P0_TERMINAL_VISUAL_OK',results.length);
 }finally{await browser?.close();server?.close();fs.rmSync(dir,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exitCode=1});
