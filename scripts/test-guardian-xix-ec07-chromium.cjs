#!/usr/bin/env node
'use strict';
// Actual React update components, release parser/store, Capacitor 6 JS runtime and
// repository CSS. Only native bridge, release endpoint and Next route adapter are
// synthetic. No external network, APK bytes, installer, account or clinical data.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),{createRequire}=require('node:module'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),external=process.env.VAULT_BROWSER_MODULES,evidence=process.env.VAULT_EC07_EVIDENCE;
assert(external&&evidence&&/^[a-f0-9]{40}$/.test(process.env.GITHUB_SHA||''),'isolated modules, evidence and exact SHA required');
const req=createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium:pw}=req('playwright-core');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-ec07-'));
fs.mkdirSync(evidence,{recursive:true});
const repo='alefe-redes-computadores/vault-app',tag='vault-android-b9999',sha='c'.repeat(40),hash='a'.repeat(64),signer='b'.repeat(64),bytes=200000;
const release={draft:false,prerelease:false,tag_name:tag,target_commitish:sha,html_url:'https://github.com/'+repo+'/releases/tag/'+tag,published_at:'2026-12-09T12:00:00Z',body:['VAULT_VERSION=1.4.0','VAULT_BUILD=9999','VAULT_COMMIT='+sha,'VAULT_APK_SHA256='+hash,'VAULT_APP_ID=com.alefejohsefe.vault','VAULT_CERT_SHA256='+signer].join('\n'),assets:[{name:'Vault-App.apk',size:bytes,digest:'sha256:'+hash,browser_download_url:'https://github.com/'+repo+'/releases/download/'+tag+'/Vault-App.apk'}]};
const entry=String.raw`import React,{Suspense,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MoreArea} from '@/components/MoreSectionIndex';
import {BottomSheet} from '@/components/ui/BottomSheet';
import {VaultEntrySuspense} from '@/components/SplashScreen';
import {ToastProvider,useToast} from '@/components/ToastProvider';
import {VaultUpdateCenter} from '@/components/updates/VaultUpdateCenter';
import {VaultEvolutionPanelXIX} from '@/components/updates/VaultEvolutionPanelXIX';
import {VaultEvolutionBannerXX} from '@/components/updates/VaultEvolutionBannerXX';
import {getVaultUpdateSnapshot} from '@/lib/updates/client';
window.qa.snapshot=getVaultUpdateSnapshot;
function OverlayLab(){const [open,setOpen]=useState(false),[nested,setNested]=useState(false),[hits,setHits]=useState(0),[ancestor,setAncestor]=useState(0);const {showToast}=useToast();return <main onClick={()=>setAncestor(n=>n+1)}><output id="hits">{hits}</output><output id="ancestor">{ancestor}</output><button id="behind" style={{position:'fixed',top:30,left:20,width:120,height:60}} onClick={()=>setHits(n=>n+1)}>Fundo</button><button id="open" style={{position:'fixed',top:120,left:20}} onClick={()=>setOpen(true)}>Abrir gaveta</button><button id="toast" style={{position:'fixed',top:180,left:20}} onClick={()=>showToast('Tomada registrada.','info',0,undefined,undefined,undefined,['Persistência local concluída.','Sincronização pendente no momento do registro.'])}>Recibo sintético</button><BottomSheet isOpen={open} onClose={()=>setOpen(false)} title="Trocar pessoa"><button id="nest" onClick={()=>setNested(true)}>Editor protegido</button><BottomSheet isOpen={nested} onClose={()=>setNested(false)} title="Editor protegido" dismissible={false}><button id="done" onClick={()=>setNested(false)}>Concluir edição</button></BottomSheet></BottomSheet></main>}
const startup=new URLSearchParams(location.search).get('startup');
function StartupLab(){let ready=false,resolve;const pending=new Promise(r=>{resolve=r});window.qa.resolveEntry=()=>{ready=true;resolve()};function EntryContent(){if(!ready)throw pending;return <main data-qa-entry>Entrada sintética disponível</main>};return startup==='legacy'?<Suspense fallback={<div data-qa-legacy-blank className="min-h-screen bg-void"/>}><EntryContent/></Suspense>:<VaultEntrySuspense phase={startup==='profile'?'profile':'entry'}><EntryContent/></VaultEntrySuspense>}
const account=new URLSearchParams(location.search).get('account');
const hideEvolution=new URLSearchParams(location.search).has('failed-open');
createRoot(document.getElementById('root')).render(startup?<StartupLab/>:location.search.includes('overlay=1')?<ToastProvider><OverlayLab/></ToastProvider>:<main id="mais-workspace" className="mx-auto max-w-lg space-y-3 px-3 pb-24 pt-3"><VaultEvolutionBannerXX accountId={account}/><MoreArea id="atualizacoes" preview="Versão e instalação do aplicativo"><VaultUpdateCenter/></MoreArea>{!hideEvolution&&<MoreArea id="evolucoes" preview="Novidades e histórico de versões"><VaultEvolutionPanelXIX accountId={account}/></MoreArea>}</main>);
`;
const bridge=String.raw`(()=>{
 if(location.hostname!=='127.0.0.1')throw Error('nonlab origin');
 const calls={listen:0,download:0,install:0,remove:0},pending={};
 let info={name:'VAULT QA',id:'com.alefejohsefe.vault',version:'1.4.0',build:'9998'},progress;
 const defer=key=>new Promise((resolve,reject)=>{if(pending[key])throw Error('duplicate '+key);pending[key]={resolve,reject}});
 const settle=(key,value)=>{const p=pending[key];if(!p)throw Error('missing '+key);delete pending[key];p.resolve(value)};
 const check=o=>{if(o.build!==9999||o.version!=='1.4.0'||o.sha256!=='a'.repeat(64)||o.bytes!==200000||o.certificateSha256!=='b'.repeat(64)||o.appId!=='com.alefejohsefe.vault')throw Error('invalid synthetic authorization')};
 window.qa={calls,info:v=>{info=v},listener:()=>settle('listen','qa-listener'),emit:v=>{if(!progress)throw Error('no listener');progress(v)},verified:()=>settle('download',{verified:true,build:9999}),opened:()=>settle('install',{opened:true})};
 window.CapacitorCustomPlatform={name:'android'};
 window.Capacitor={
  PluginHeaders:[
   {name:'App',methods:[{name:'getInfo',rtype:'promise'}]},
   {name:'VaultApkUpdater',methods:[{name:'addListener',rtype:'callback'},{name:'removeListener',rtype:'promise'},...['downloadVerified','installVerified','cancelDownload','openInstallSettings','checkInstallPermission'].map(name=>({name,rtype:'promise'}))]}
  ],
  nativeCallback:(plugin,method,o,cb)=>{if(plugin!=='VaultApkUpdater'||method!=='addListener'||o.eventName!=='downloadProgress')throw Error('unexpected callback');calls.listen++;progress=cb;return defer('listen')},
  nativePromise:async(plugin,method,o)=>{
   if(plugin==='App'&&method==='getInfo')return info;
   if(plugin!=='VaultApkUpdater')throw Error('unexpected plugin '+plugin);
   if(method==='downloadVerified'){check(o);calls.download++;return defer('download')}
   if(method==='installVerified'){check(o);calls.install++;return defer('install')}
   if(method==='removeListener'){calls.remove++;progress=undefined;return {}}
   if(method==='cancelDownload')return {requested:true};
   if(method==='checkInstallPermission')return {granted:false};
   if(method==='openInstallSettings')return {};
   throw Error('unexpected method '+method);
  }
 };
})();
`;
let server,browser;
const report={sha:process.env.GITHUB_SHA,synthetic:true,limitations:['Actual components and CSS, not full app export or physical Android; native calls and release response are controlled fixtures.','Per-capture exact font-size projection and temporary transition freeze with verified cleanup; not OS accessibility certification. Journeys execute against the unmodified app between captures. No APK bytes or real installer.'],cases:{}};
(async()=>{try{
 await esbuild.build({stdin:{contents:entry,sourcefile:'ec07-fixture.tsx',resolveDir:root,loader:'tsx'},absWorkingDir:root,bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'ui.js'),define:{'process.env.NODE_ENV':'"production"','process.env.NEXT_PUBLIC_VAULT_NATIVE_RUNTIME':'"web"','process.env.NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT':'""'},nodePaths:[path.join(root,'node_modules')],plugins:[{name:'isolated-router-only',setup(build){build.onResolve({filter:/^next\/navigation$/},()=>({path:'router',namespace:'qa'}));build.onLoad({filter:/.*/,namespace:'qa'},()=>({loader:'js',contents:"export const useRouter=()=>({push:href=>{const u=new URL(href,location.href);if(u.origin!==location.origin||u.pathname!=='/mais')throw Error('unexpected fixture navigation');location.hash=u.hash}});export const usePathname=()=>'/mais';export const useSearchParams=()=>new URLSearchParams(location.search);"}));}}]});
 require('node:child_process').execFileSync(path.join(root,'node_modules/.bin/tailwindcss'),['-i','app/globals.css','-o',path.join(dir,'ui.css'),'--minify'],{cwd:root,stdio:'ignore'});
 const fonts=[['Inter','inter',400],['Inter','inter',500],['Inter','inter',600],['Inter','inter',700],['Inter','inter',800],['Space Grotesk','space-grotesk',500],['Space Grotesk','space-grotesk',600],['Space Grotesk','space-grotesk',700],['IBM Plex Mono','ibm-plex-mono',400],['IBM Plex Mono','ibm-plex-mono',500]];
 const faces=fonts.map(([family,id,w])=>'@font-face{font-family:"'+family+'";font-weight:'+w+';font-display:block;src:url(data:font/woff2;base64,'+fs.readFileSync(path.join(external,'node_modules/@fontsource',id,'files',id+'-latin-'+w+'-normal.woff2')).toString('base64')+') format("woff2")}').join('\n');
 fs.appendFileSync(path.join(dir,'ui.css'),'\n'+faces+'\n:root{--font-body:"Inter";--font-display:"Space Grotesk";--font-mono:"IBM Plex Mono"} body{font-family:var(--font-body),sans-serif;min-height:100dvh}');
 fs.writeFileSync(path.join(dir,'bridge.js'),bridge);
 fs.writeFileSync(path.join(dir,'index.html'),'<!doctype html><html lang="pt-BR"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/ui.css"><script src="/bridge.js"></script></head><body class="min-h-[100dvh] bg-void font-body antialiased"><div id="root"></div><script src="/ui.js"></script></body></html>');
 server=http.createServer((r,s)=>{const u=new URL(r.url,'http://127.0.0.1');if(u.pathname==='/icon-v2-192x192.png'){s.setHeader('Content-Type','image/png');s.end(fs.readFileSync(path.join(root,'public','icon-v2-192x192.png')));return} const f=u.pathname==='/mais'?'index.html':u.pathname.slice(1);if(!['index.html','ui.js','ui.css','bridge.js'].includes(f)){s.writeHead(404).end();return} s.setHeader('Content-Type',f.endsWith('.js')?'application/javascript':f.endsWith('.css')?'text/css':'text/html');s.end(fs.readFileSync(path.join(dir,f)))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const chromium=process.env.VAULT_CHROMIUM_EXECUTABLE?null:(await import(pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
 browser=await pw.launch({headless:true,...(chromium?{executablePath:await chromium.executablePath(),args:chromium.args}:{executablePath:process.env.VAULT_CHROMIUM_EXECUTABLE,args:['--no-sandbox']})});
 for(const width of [320,360,390,430])for(const scale of [1,1.25]){
  const key=width+'-'+Math.round(scale*100),out=path.join(evidence,key);fs.mkdirSync(out,{recursive:true});
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,acceptDownloads:false,locale:'pt-BR',timezoneId:'America/Sao_Paulo',reducedMotion:'reduce',serviceWorkers:'block'});
  const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
  let offline=false;
  await p.route('**/*',r=>{
   const url=r.request().url();
   if(url.startsWith(origin+'/'))return r.continue();
   if(url==='https://api.github.com/repos/'+repo+'/releases/latest')return offline?r.abort():r.fulfill({status:200,json:release,headers:{'access-control-allow-origin':'*'}});
   if(url.startsWith('https://api.github.com/repos/'+repo+'/actions/workflows/build-android.yml/runs?'))return r.fulfill({status:200,json:{workflow_runs:[]},headers:{'access-control-allow-origin':'*'}});
   return r.abort();
  });
  const center=p.getByRole('region',{name:'Central de atualizações do Vault'}),native=p.getByRole('region',{name:'Atualização nativa verificada'});
  const visible=async loc=>loc.waitFor({state:'visible',timeout:15000});
  const noCurrent=async()=>{assert.equal(await center.getByText('Seu VAULT está atualizado',{exact:true}).count(),0);assert.equal(await center.getByText('Nenhuma atualização pendente',{exact:true}).count(),0)};
  const settled=async()=>p.waitForFunction(()=>window.qa.snapshot().phase==='ready'&&!window.qa.snapshot().detailsPending);
  // Apply a temporary exact inline projection, then restore the original style attribute before the next action.
  // The previous matrix checked root overflow only and missed compounded type sizes.
  const fontAudit={};
  const capture=async(name,loc)=>{
    await visible(loc);await p.evaluate(()=>document.fonts.ready);
    let captureError=null;
    try{
      const typography=await p.evaluate(f=>{
        const root=document.querySelector('#mais-workspace');
        if(!root||window.__ec07QaFontRows||document.getElementById('ec07-qa-motion'))throw Error('stale EC07 typography overlay');
        // Capture every baseline before touching any node, including inherited
        // text in nested elements. Preserve the exact original inline style.
        const rows=[...root.querySelectorAll('h1,h2,h3,p,span,strong,a,button,summary,label,li')].filter(e=>!e.closest('svg')).map(e=>{
          const css=getComputedStyle(e);return {e,size:parseFloat(css.fontSize),line:css.lineHeight.endsWith('px')?parseFloat(css.lineHeight):null,original:e.getAttribute('style'),transitionProperty:css.transitionProperty,transitionDuration:css.transitionDuration};
        });
        window.__ec07QaFontRows=rows;
        // Reduced-motion CSS sets a nonzero transition-duration globally. Even a
        // plain heading defaults to transition-property:all, so an immediate
        // computed-font read sees the previous value. Hidden details also may
        // never advance their transition. Freeze transitions ONLY during the
        // screenshot projection and its restoration, not during user journeys.
        const motion=document.createElement('style');motion.id='ec07-qa-motion';
        motion.textContent='#mais-workspace, #mais-workspace * {transition-property:none!important;transition-duration:0s!important}';
        document.head.appendChild(motion);
        for(const r of rows)if(getComputedStyle(r.e).transitionProperty!=='none')throw Error('EC07 transition suppression not applied');
        if(f!==1)for(const r of rows){
          r.e.style.setProperty('font-size',(r.size*f)+'px','important');
          if(r.line!==null)r.e.style.setProperty('line-height',(r.line*f)+'px','important');
        }
        let maxError=0;
        for(const r of rows)maxError=Math.max(maxError,Math.abs(parseFloat(getComputedStyle(r.e).fontSize)-r.size*f));
        const heading=root.querySelector('#vault-updates h2');
        const headingRow=rows.find(r=>r.e===heading);
        return {count:rows.length,maxError,transitionSuppressed:true,headingBase:headingRow?.size??null,headingActual:headingRow?parseFloat(getComputedStyle(heading).fontSize):null};
      },scale);
      assert(typography.count>0&&typography.maxError<=0.15,'incorrect font projection '+name+': '+JSON.stringify(typography));
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'page overflow '+name);
      const geometry=await loc.evaluate(root=>{
        const bounds=root.getBoundingClientRect(),bad=[];
        const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
        let n;
        while((n=walker.nextNode())){
          const e=n.parentElement;if(!e||!n.textContent.trim()||e.closest('svg,[aria-hidden="true"],.sr-only'))continue;
          if(getComputedStyle(e).visibility!=='visible')continue;
          const range=document.createRange();range.selectNodeContents(n);
          const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
          if(!rects.length)continue;
          // Intentionally scrollable horizontal filter rails may contain offscreen
          // chips; never exempt overflow:hidden cards or ordinary controls.
          let min=Math.max(0,bounds.left),max=Math.min(innerWidth,bounds.right),rail=false;
          for(let a=e;a&&a!==root;a=a.parentElement){
            const cs=getComputedStyle(a),b=a.getBoundingClientRect();
            if((cs.overflowX==='auto'||cs.overflowX==='scroll')&&a.scrollWidth>a.clientWidth+2){rail=true;break;}
            if(cs.overflowX==='hidden'||cs.overflowX==='clip'){min=Math.max(min,b.left);max=Math.min(max,b.right);}
          }
          if(rail)continue;
          if(rects.some(r=>r.left<min-3||r.right>max+3))bad.push(n.textContent.trim().slice(0,70));
        }
        return {width:bounds.width,height:bounds.height,clipped:bad.slice(0,20),clippedCount:bad.length};
      });
      assert.equal(geometry.clippedCount,0,'horizontal text clipping '+name+': '+JSON.stringify(geometry));
      assert(Number.isFinite(geometry.height)&&geometry.height>0,'empty capture '+name);
      await loc.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
      const still=await p.evaluate(f=>{
        const rows=window.__ec07QaFontRows||[];
        let maxError=0;for(const r of rows)if(r.e.isConnected)maxError=Math.max(maxError,Math.abs(parseFloat(getComputedStyle(r.e).fontSize)-r.size*f));
        return maxError;
      },scale);
      assert(still<=0.15,'font changed during screenshot '+name);
      fontAudit[name]={...typography,...geometry,scale};
    }catch(error){captureError=error;throw error}finally{
      // Restore exactly the captured inline style before the next state transition.
      const clean=await p.evaluate(()=>{
        const rows=window.__ec07QaFontRows||[];
        // Chromium can lazily serialize an empty CSSOM declaration back to style=""
        // after removeAttribute. Flush CSSOM first, then remove the empty attribute.
        // Keep the exact original attribute contract, rather than accepting mismatch.
        for(const r of rows){
          if(r.original===null){
            r.e.removeAttribute('style');
            void r.e.style.cssText;
            if(r.e.getAttribute('style')==='')r.e.removeAttribute('style');
          }else r.e.setAttribute('style',r.original);
        }
        const bad=[];
        for(const r of rows){
          const actual=r.e.getAttribute('style');
          const computed=r.e.isConnected?parseFloat(getComputedStyle(r.e).fontSize):null;
          if(actual!==r.original||(computed!==null&&Math.abs(computed-r.size)>0.15))
            bad.push({tag:r.e.tagName,original:r.original,actual,base:r.size,computed,connected:r.e.isConnected});
        }
        // Verify restored typography while the capture-only motion freeze is
        // still active. Then remove it and prove the original transition
        // properties and computed font sizes have returned before any action.
        document.getElementById('ec07-qa-motion')?.remove();
        for(const r of rows){
          if(!r.e.isConnected)continue;
          const css=getComputedStyle(r.e);
          if(css.transitionProperty!==r.transitionProperty||css.transitionDuration!==r.transitionDuration||Math.abs(parseFloat(css.fontSize)-r.size)>0.15)
            bad.push({tag:r.e.tagName,stage:'motion-restore',base:r.size,computed:css.fontSize,expectedTransition:r.transitionProperty,actualTransition:css.transitionProperty,expectedDuration:r.transitionDuration,actualDuration:css.transitionDuration});
        }
        delete window.__ec07QaFontRows;
        return {ok:bad.length===0&&!window.__ec07QaFontRows&&!document.getElementById('ec07-qa-motion'),bad:bad.slice(0,10),count:bad.length};
      });
      if(!clean.ok){
        const cleanupError=new Error('EC07 typography cleanup failed '+name+': '+JSON.stringify(clean));
        if(captureError)throw new AggregateError([captureError,cleanupError],String(captureError)+'; '+String(cleanupError));
        throw cleanupError;
      }
      if(fontAudit[name])fontAudit[name].cleanupVerified=true;
    }
  };
  try{
   await p.goto(origin+'/mais#mais-destino-atualizacoes');
   await visible(center);
   assert.equal(await p.locator('#vault-updates-r4').count(),0,'EC07-R2 no intermediary accordion');
   assert(await p.locator('#mais-destino-atualizacoes').getAttribute('data-more-active')==='true','direct destination active');
   await settled();await visible(native.getByRole('heading',{name:'Uma nova evolução chegou',exact:true}));
   assert.match(await native.innerText(),/B9998/);assert.match(await native.innerText(),/B9999/);
   const assertAligned=async()=>{const g=await center.evaluate(el=>{const a=el.querySelector('[aria-label="Atualização nativa verificada"],[aria-label="Versão do VAULT"]'),b=el.querySelector('a[href="#mais-destino-evolucoes"]'),d=el.querySelector('[aria-label="Detalhes técnicos e histórico"]');if(!a||!b||!d)throw Error('missing main cards');return [a,b,d].map(e=>{const r=e.getBoundingClientRect();return {x:r.left,w:r.width}})});assert(g.every(x=>Math.abs(x.x-g[0].x)<=1&&Math.abs(x.w-g[0].w)<=1),'EC07-R2 inconsistent card width '+JSON.stringify(g));};
   await assertAligned();await noCurrent();await capture('01-available',center);
   await native.getByRole('button',{name:'Atualizar VAULT · Build 9999',exact:true}).click();
   await visible(native.getByRole('heading',{name:'Preparando atualização',exact:true}));await p.waitForFunction(()=>window.qa.calls.listen===1);
   assert.equal(await native.getByRole('progressbar').count(),0);await capture('02-preparing',center);
   await p.evaluate(()=>window.qa.listener());await p.waitForFunction(()=>window.qa.calls.download===1);
   const bar=native.getByRole('progressbar');await visible(bar);
   await p.evaluate(()=>window.qa.emit({build:9999,total:200000,received:130000,percent:99}));
   await p.waitForFunction(()=>document.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow')==='65');
   await p.evaluate(()=>window.qa.emit({build:9999,total:200000,received:50000,percent:25}));
   assert.equal(await bar.getAttribute('aria-valuenow'),'65');await capture('03-progress',center);
   await p.evaluate(()=>window.qa.verified());await p.waitForFunction(()=>window.qa.calls.install===1);
   await visible(native.getByText('APK íntegro e assinatura conferida',{exact:true}));await noCurrent();await capture('04-verified',center);
   await p.evaluate(()=>window.qa.opened());await visible(native.getByText(/Instalador aberto\. A versão instalada será confirmada/));await noCurrent();
   assert.equal((await p.evaluate(()=>window.qa.snapshot())).installedBuild,9998);await capture('05-installer-opened',center);
   const refresh=async(info)=>{await p.evaluate(i=>window.qa.info(i),info);await center.getByRole('button',{name:'Procurar atualizações',exact:true}).click();await settled()};
   await refresh({build:'9999'});await visible(center.getByText('Versão não identificada · B9999',{exact:true}));await noCurrent();await capture('06-missing-version',center);
   await refresh({build:'9999',version:'1.3.9'});await noCurrent();await capture('07-mismatched-version',center);
   await refresh({build:'9999',version:'1.4.0'});await visible(center.getByRole('heading',{name:'Seu VAULT está atualizado',exact:true}));await visible(center.getByText('Nenhuma atualização pendente',{exact:true}));await assertAligned();await capture('08-current',center);
   await center.getByRole('link',{name:/O que há de novo/}).click();await p.waitForFunction(()=>location.hash==='#mais-destino-evolucoes');
   const evol=p.locator('#mais-recurso-evolucoes');await visible(evol);await visible(evol.getByText('Última versão distribuída instalada',{exact:true}));await capture('09-evolutions',evol);
   // The history CTA is inside a closed native <details>; open it as a user would.
   await evol.locator('details > summary').click();
   const historyReturn=evol.getByRole('button',{name:'Atualizações e histórico completo',exact:true});
   await visible(historyReturn);await historyReturn.click();
   await p.waitForFunction(()=>location.hash==='#vault-updates');await visible(center);
   await p.waitForFunction(()=>document.querySelector('#mais-destino-atualizacoes')?.getAttribute('data-more-active')==='true');
   offline=true;await center.getByRole('button',{name:'Procurar atualizações',exact:true}).click();
   await p.waitForFunction(()=>window.qa.snapshot().phase==='error');await noCurrent();assert.equal(await native.count(),0);await capture('10-unconfirmed-network',center);
   assert.deepEqual(errors,[]);assert.equal((await p.evaluate(()=>window.qa.calls)).install,1);
   report.cases[key]={status:'PASS',available:true,preparing:true,realByteProjection:true,verifiedDistinct:true,installerDistinct:true,missingAndMismatchNeutral:true,current:true,noveltyReturn:true,networkFailClosed:true,fontAudit};assert.equal(Object.keys(fontAudit).length,10,'missing typography audit');console.log('EC07_CHROMIUM_PASS',key);
  }catch(e){report.cases[key]={status:'FAIL',error:String(e)};console.error('EC07_CHROMIUM_FAIL',key,e);try{await p.screenshot({path:path.join(out,'failure.png'),fullPage:true})}catch{}}
  finally{await ctx.close()}
 }
 assert.equal(Object.keys(report.cases).length,8);assert(Object.values(report.cases).every(x=>x.status==='PASS'),'EC07 matrix failed');
 const overlayEvidence=[];
 for(const touch of [false,true]){
  const ctx=await browser.newContext({viewport:{width:390,height:780},isMobile:touch,hasTouch:touch,reducedMotion:'reduce'});
  try{
   const page=await ctx.newPage();await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await page.goto(origin+'/mais?overlay=1');
   const open=page.locator('#open'),sheet=page.getByRole('dialog',{name:'Trocar pessoa',exact:true}),hits=page.locator('#hits');
   await open.click();await sheet.waitFor();
   const before=await page.locator('#ancestor').textContent();
   if(touch)await page.touchscreen.tap(45,55);
   else {await page.mouse.move(45,55);await page.mouse.down();assert(await sheet.isVisible(),'must remain mounted until full click');await page.mouse.up();}
   await sheet.waitFor({state:'hidden'});assert.equal(await hits.textContent(),'0');assert.equal(await page.locator('#ancestor').textContent(),before);
   await open.click();await sheet.waitFor();
   if(!touch){await page.mouse.move(45,55);await page.mouse.down();await page.mouse.move(85,95);await page.mouse.up();assert(await sheet.isVisible(),'drag not dismissal');}
   await page.locator('.vault-modal-layer').evaluate(el=>{el.dispatchEvent(new PointerEvent('pointerdown',{pointerId:41,isPrimary:true,button:0,bubbles:true,clientX:45,clientY:55}));el.dispatchEvent(new PointerEvent('pointercancel',{pointerId:41,bubbles:true}));el.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));});
   assert(await sheet.isVisible(),'cancelled gesture not dismissal');
   await page.locator('#nest').click();const nested=page.getByRole('dialog',{name:'Editor protegido',exact:true});await nested.waitFor();
   await page.keyboard.press('Escape');assert(await nested.isVisible(),'protected Escape consumed');
   if(touch)await page.touchscreen.tap(45,55);else await page.mouse.click(45,55);
   assert(await nested.isVisible());assert(await sheet.isVisible());assert.equal(await hits.textContent(),'0');
   await page.locator('#done').click();await nested.waitFor({state:'hidden'});
   await page.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});
   await page.locator('#toast').click();const toast=page.getByText('Tomada registrada.',{exact:true});await toast.waitFor();
   assert.equal(await page.getByText('Sincronização pendente no momento do registro.',{exact:true}).count(),0);
   await page.getByRole('button',{name:'Detalhes',exact:true}).click();const receipt=page.getByRole('dialog',{name:'Detalhes do registro',exact:true});await receipt.waitFor();
   await receipt.getByText('Sincronização pendente no momento do registro.',{exact:true}).waitFor();
   await page.screenshot({path:path.join(evidence,'bs01-to01-'+(touch?'touch':'mouse')+'.png')});
   await receipt.getByRole('button',{name:'Entendi',exact:true}).click();await receipt.waitFor({state:'hidden'});
   await page.getByRole('button',{name:'Fechar toast'}).click();await toast.waitFor({state:'hidden'});
   overlayEvidence.push({touch,status:'PASS',noClickThrough:true,cancel:true,protectedNested:true,receiptDetails:true});
  }finally{await ctx.close()}
 }
 report.overlay=overlayEvidence;assert.equal(overlayEvidence.length,2);console.log('BS01_TO01_CHROMIUM_PASS',JSON.stringify(overlayEvidence));
 const evolutionEvidence=[];
 const benefits=[{id:'qa-performance',category:'Desempenho',title:'Melhoria sintética um',description:'Descrição sintética publicada para conferir a experiência.'},{id:'qa-experience',category:'Experiência',title:'Melhoria sintética dois',description:'Descrição sintética publicada sem comprovar instalação.'}];
 const withBenefits={...release,body:release.body+'\nVAULT_EVOLUTION_V1='+JSON.stringify({schema:1,commit:sha,version:'1.4.0',benefits})};
 for(const width of [320,430]){
  const ctx=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
   const p=await ctx.newPage();await p.route('**/*',r=>{const url=r.request().url();if(url.startsWith(origin+'/'))return r.continue();if(url==='https://api.github.com/repos/'+repo+'/releases/latest')return r.fulfill({status:200,json:withBenefits,headers:{'access-control-allow-origin':'*'}});if(url.startsWith('https://api.github.com/repos/'+repo+'/actions/workflows/build-android.yml/runs?'))return r.fulfill({status:200,json:{workflow_runs:[]},headers:{'access-control-allow-origin':'*'}});return r.abort()});
   const banner=p.locator('[data-vault-ec08-banner]'),permanent=p.locator('#mais-destino-evolucoes > a[data-more-entry]');
   const receipts=()=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('vault:evolution-read:xx:v1:')));
   await p.goto(origin+'/mais?account=qa-a&failed-open=1');await banner.waitFor();assert.equal((await receipts()).length,0);
   assert(await banner.getByText('2 melhorias publicadas para conhecer',{exact:true}).isVisible());
   await banner.click();await p.waitForFunction(()=>location.hash==='#mais-destino-evolucoes');assert.equal((await receipts()).length,0);
   await p.goto(origin+'/mais?account=qa-a');await banner.waitFor();assert.equal((await receipts()).length,0);await permanent.waitFor();
   await p.screenshot({path:path.join(evidence,'ec08-unread-'+width+'.png')});
   await banner.click();await p.getByText('Melhoria sintética um',{exact:true}).waitFor();await p.waitForFunction(()=>Object.keys(localStorage).filter(k=>k.startsWith('vault:evolution-read:xx:v1:')).length===1);
   assert(await p.locator('#mais-recurso-evolucoes').getByText('Atualização disponível',{exact:true}).isVisible());
   await p.getByRole('link',{name:'Voltar para Mais',exact:true}).click();await permanent.waitFor();assert.equal(await banner.count(),0);
   await p.reload();await p.waitForFunction(()=>window.qa.snapshot().phase==='ready');assert.equal(await banner.count(),0);await permanent.waitFor();
   await p.screenshot({path:path.join(evidence,'ec08-read-'+width+'.png')});
   await p.goto(origin+'/mais?account=qa-b');await banner.waitFor();assert.equal((await receipts()).length,1);
   await p.goto(origin+'/mais');await p.waitForFunction(()=>window.qa.snapshot().phase==='ready');assert.equal(await banner.count(),0);
   evolutionEvidence.push({width,status:'PASS',failedNavigationUnread:true,publishedNotInstalled:true,durableRead:true,accountIsolation:true});
  }finally{await ctx.close()}
 }
 report.ec08=evolutionEvidence;assert.equal(evolutionEvidence.length,2);console.log('EC08_CHROMIUM_PASS',JSON.stringify(evolutionEvidence));
 // Reproduce the exact former auth-entry blank suspense before validating
 // the real replacement wrapper. This does not simulate Android Activity launch.
 const startupEvidence=[];
 for(const width of [320,390]){
  const ctx=await browser.newContext({viewport:{width,height:780},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  try{
   const p=await ctx.newPage();await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await p.goto(origin+'/mais?startup=legacy');const blank=p.locator('[data-qa-legacy-blank]');await blank.waitFor();
   assert.equal(await p.getByRole('status').count(),0);assert.equal(await p.locator('[data-qa-entry]').count(),0);
   await p.screenshot({path:path.join(evidence,'ep02-legacy-blank-'+width+'.png')});
   await p.evaluate(()=>window.qa.resolveEntry());await p.locator('[data-qa-entry]').waitFor();await blank.waitFor({state:'hidden'});
   for(const phase of ['entry','profile']){
    await p.goto(origin+'/mais?startup='+phase);const state=p.getByRole('status');await state.getByRole('heading',{name:'Preparando seu espaço'}).waitFor();
    assert.equal(await state.count(),1);assert.equal(await p.locator('[data-qa-entry]').count(),0);await p.waitForFunction(()=>{const img=document.querySelector('img');return img?.complete&&img.naturalWidth>0});
    await p.screenshot({path:path.join(evidence,'ep02-'+phase+'-'+width+'.png')});
    await p.evaluate(()=>window.qa.resolveEntry());await p.locator('[data-qa-entry]').waitFor();await state.waitFor({state:'hidden'});assert.equal(await p.locator('[data-qa-entry]').count(),1);
   }
   startupEvidence.push({width,status:'PASS',legacyBlankReproduced:true,entryAndProfileSingleReadiness:true,nativeLaunchMeasured:false});
  }finally{await ctx.close()}
 }
 report.ep02=startupEvidence;assert.equal(startupEvidence.length,2);console.log('EP02_ENTRY_SUSPENSE_CHROMIUM_PASS',JSON.stringify(startupEvidence));
}finally{fs.writeFileSync(path.join(evidence,'ec07-report.json'),JSON.stringify(report,null,2));if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1});
