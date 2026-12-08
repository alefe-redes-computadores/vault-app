// Deterministic differential: exact historical and current component, real React/Chromium.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const {createRequire}=require('node:module');
const req=createRequire(path.join(process.env.VAULT_BROWSER_MODULES,'package.json'));
const {build}=req('esbuild'),{chromium}=req('playwright-core');
const dir=fs.mkdtempSync(path.join(process.cwd(),'lab','h01-root-temp-'));
// The test compiles temporary TSX, not app sources. Always remove it before Next/tsc.
process.once('exit',()=>fs.rmSync(dir,{recursive:true,force:true}));
const old='5d76df41dfae7f2c3607eb18454aa5bf6fe64afd',certified='00dd88803b178311291aa5abce4ac4b039c4b1cf',source='components/saude/MedicationSheet360R3.tsx',parent='app/saude/medicamentos/page.tsx';
const git=(...a)=>cp.execFileSync('git',a,{encoding:'utf8'}).trim();
const current=git('rev-parse','HEAD');
const oldCode=git('show',old+':'+source),newCode=git('show',current+':'+source);
assert.equal(git('rev-parse',old+':'+source),'b4e839329b4c34a4d51847863deb07e9625fce24');
assert.equal(git('rev-parse',certified+':'+source),'ac0f427c9927fd9a1e6424fdc85306f5012628bb');
const oldParent=git('show',old+':'+parent),newParent=git('show',current+':'+parent);
assert(oldParent.includes('onClose={()=>setMedicationSheet360(null)}'));
assert(newParent.includes('const closeMedicationSheet360 = useCallback(() => setMedicationSheet360(null), []);'));
assert(newParent.includes('onClose={closeMedicationSheet360}'));
assert(oldCode.includes('setTab(value.initialTab)')&&oldCode.includes('},[value,onClose]);'));
assert(newCode.includes('setTab(value.initialTab)')&&newCode.includes('},[value?.id,value?.initialTab,onClose]);'));
fs.writeFileSync(path.join(dir,'old.tsx'),oldCode);fs.writeFileSync(path.join(dir,'current.tsx'),newCode);
const entry=`
import React,{useCallback,useLayoutEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MedicationSheet360R3 as Old} from './old';
import {MedicationSheet360R3 as Current} from './current';
const p=new URLSearchParams(location.search),historical=p.get('source')==='old',linked=p.get('fixture')==='normal',unit=p.get('fixture')==='unit';
const v={id:'synthetic',name:'QA MEDICAMENTO',dosage:'10 mg',activeIngredient:'QA',icon:null,initialTab:'ficha',manufacturer:'Laboratório QA',catalogManufacturer:null,declaredManufacturer:null,form:'comprimido',route:'Oral',officialPresentations:null,catalogCoverage:'unavailable',regulatoryClass:null,origin:null,regime:'QA',dose:'1',schedules:[],todayLabel:'QA',todayDetail:'QA',stockLabel:'51 unidades',stockDetail:'QA',stockReview:null,regulatory:{label:'QA',detail:'QA',source:null,verified:false,authority:'QA',declared:null},prescriptionDate:unit?null:'2026-12-04',prescriptionDocumentLinked:linked,renewalDate:null,treatments:[],conflicts:[],provenance:null,controls:[],detailHref:'/details',editHref:'/edit'};
function App(){
 const [value,setMedicationSheet360]=useState(v),[tick,setTick]=useState(0);
 const closeMedicationSheet360=useCallback(()=>setMedicationSheet360(null),[]);
 useLayoutEffect(()=>{window.__tick=()=>setTick(t=>t+1);window.__balance=()=>setMedicationSheet360(v=>v?{...v,stockLabel:'48 unidades'}:v);window.__committed=tick;},[tick]);
 return <><button onClick={()=>setMedicationSheet360(v)}>Reabrir</button><output data-tick>{tick}</output>{historical?<Old value={value} onClose={()=>setMedicationSheet360(null)} onNavigate={()=>{}}/>:<Current value={value} onClose={closeMedicationSheet360} onNavigate={()=>{}}/>}</>;
}
createRoot(document.getElementById('root')).render(<App/>);
`;
fs.writeFileSync(path.join(dir,'entry.tsx'),entry);
(async()=>{
 await build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,jsx:'automatic',platform:'browser',outfile:path.join(dir,'bundle.js'),plugins:[{name:'isolated-nonstate-presentation-dependencies',setup(b){
 // Only unrelated catalog/treatment presentation dependencies are replaced.
 // The exact drawer state/effect, tab, date, document and close code is never changed.
 // The real R06 projection is a leaf, not a mocked result. Fail closed on
 // any transitive import or runtime authority; all other allowlist rules stay.
 const projection='@/lib/medications/contextual-stock-action-r06';
 const projectionSource=git('show',current+':lib/medications/contextual-stock-action-r06.ts');
 const ts=require('typescript');
 const ast=ts.createSourceFile('contextual-stock-action-r06.ts',projectionSource,ts.ScriptTarget.Latest,true);
 function inspect(n){
   assert(!ts.isImportDeclaration(n)&&!ts.isImportEqualsDeclaration(n)&&!(ts.isExportDeclaration(n)&&n.moduleSpecifier),'R06 projection must remain a dependency-free leaf');
   if(ts.isIdentifier(n))assert(!['require','import','fetch','XMLHttpRequest','indexedDB','localStorage','sessionStorage','navigator','document','window','globalThis','process','eval','Function'].includes(n.text),'R06 projection attempted runtime authority: '+n.text);
   if(ts.isCallExpression(n))assert(n.expression.kind!==ts.SyntaxKind.ImportKeyword,'R06 dynamic import forbidden');
   ts.forEachChild(n,inspect);
 }
 inspect(ast);
 b.onResolve({filter:/.*/,namespace:'r06-leaf'},args=>{throw Error('Unexpected R06 dependency: '+args.path)});
 b.onResolve({filter:/^@\//},args=>args.path===projection?{path:projection,namespace:'r06-leaf'}:{path:args.path,namespace:'presentation'});
 b.onLoad({filter:/.*/,namespace:'r06-leaf'},()=>({contents:projectionSource,loader:'ts'}));
 b.onLoad({filter:/.*/,namespace:'presentation'},args=>{let contents;
 if(args.path.endsWith('TreatmentIdentityR03'))contents='export const TreatmentIdentityIconR03=()=>null;export const useTreatmentIdentityColorResolverR03=()=>()=>null;';
 else if(args.path.endsWith('catalog-packaging-ux-r4'))contents='export const catalogPackagesForMedicationUXR4=()=>({options:[]});';
 else if(args.path.endsWith('MedicationProvenanceBadge'))contents='export const MedicationProvenanceBadge=({name})=>name;';
 else if(args.path.endsWith('MedicationCatalogPresentations360'))contents='export const MedicationCatalogPresentations360=()=>null;';
          // Independent manufacturer history is exercised by the directed real-component fixture.
          else if(args.path.endsWith('MedicationManufacturerOverviewM128'))contents='export const MedicationManufacturerOverviewM128=()=>null;';
 else if(args.path.endsWith('medication-experience-360'))contents='export const displayStrength360=x=>x;';
 else throw Error('Unexpected dependency: '+args.path);
 return {contents,loader:'js'};});}}]});
 const cases=[['390-legacy-compact-drawer-zero',390,'zero'],['320-premium-comfort-drawer-unit',320,'unit'],['360-legacy-comfort-drawer-normal',360,'normal'],['390-premium-comfort-drawer-unit',390,'unit'],['430-legacy-comfort-drawer-unit',430,'unit']];
 const http=require('node:http');const server=http.createServer((q,s)=>{if(q.url.startsWith('/bundle.js')){s.setHeader('Content-Type','text/javascript');s.end(fs.readFileSync(path.join(dir,'bundle.js')))}else{s.setHeader('Content-Type','text/html');s.end('<!doctype html><html><body><div id="root"></div><script src="/bundle.js"></script></body></html>')}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const bin=(await import(require('node:url').pathToFileURL(req.resolve('@sparticuz/chromium')).href)).default;
 const browser=await chromium.launch({executablePath:await bin.executablePath(),args:bin.args,headless:true});const results=[];
 try{for(const [key,width,fixture] of cases){for(const source of ['old','current']){
 const page=await browser.newPage({viewport:{width,height:844}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(origin+'/?source='+source+'&fixture='+fixture);
 const drawer=page.locator('[data-vault-med360-sheet]'),rx=drawer.getByRole('tab',{name:'Receita',exact:true}),ficha=drawer.getByRole('tab',{name:'Ficha',exact:true});
 const doc=drawer.locator('[data-vault-h01-document-evidence]');
 async function verify(){assert.equal(await rx.getAttribute('aria-selected'),'true');assert(await doc.getByText(fixture==='normal'?'Documento vinculado':'Não localizado nos vínculos',{exact:true}).isVisible());assert(await doc.getByText('Vínculo documental não comprova validade atual.',{exact:true}).isVisible());assert(await drawer.getByText('Data da receita',{exact:true}).locator('xpath=../..').getByText(fixture==='unit'?'Não informada':'04/12/2026',{exact:true}).isVisible());assert(await drawer.getByRole('button',{name:'Abrir detalhes completos'}).isVisible());}
 await ficha.waitFor();await page.waitForFunction(()=>document.querySelector('[data-vault-med360-sheet] [role=tab][aria-selected=true]')?.textContent.trim()==='Ficha');assert.equal(await ficha.getAttribute('aria-selected'),'true');await rx.click();await verify();
 // Force unrelated parent commits rather than rely on nondeterministic elapsed time.
 for(let n=1;n<=3;n++){await page.evaluate(()=>window.__tick());await page.waitForFunction(n=>window.__committed===n,n);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 if(source==='old'){assert.equal(await ficha.getAttribute('aria-selected'),'true');assert.equal(await rx.getAttribute('aria-selected'),'false');assert.equal(await doc.count(),0);await rx.click();await verify();}
 else await verify();}
 if(source==='current'){
  // A new snapshot object is normal during a clinical stock update. It must
  // update the stock surface without resetting the selected prescription tab.
  await page.evaluate(()=>window.__balance());
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await verify();
  await drawer.getByRole('tab',{name:'Estoque',exact:true}).click();
  await drawer.getByText('48 unidades',{exact:true}).waitFor();
  assert.equal(await drawer.getByText('51 unidades',{exact:true}).count(),0);
  await rx.click();await verify();
 }
 await drawer.getByRole('button',{name:'Fechar Gaveta de medicamentos',exact:true}).click();await drawer.waitFor({state:'detached'});await page.getByRole('button',{name:'Reabrir'}).click();await ficha.waitFor();await page.waitForFunction(()=>document.querySelector('[data-vault-med360-sheet] [role=tab][aria-selected=true]')?.textContent.trim()==='Ficha');assert.equal(await ficha.getAttribute('aria-selected'),'true');
 assert.deepEqual(errors,[]);await page.close();results.push({key,source,forcedParentCommits:3,observed:source==='old'?'RESET_TO_FICHA_REPRODUCED':'RECEITA_AND_DOCUMENT_ASSERTIONS_PRESERVED',reopenDefault:'PASS',liveStockUpdate:source==='current'?'51_TO_48_WITH_TAB_PRESERVED':'historical-control'});console.log('H01_DRAWER_CAUSAL_CONTROL',JSON.stringify(results.at(-1)));
 }}assert.equal(results.length,10);fs.writeFileSync('artifacts/causal-control.json',JSON.stringify({status:'PASS',candidateSha:current,historicalSha:old,scope:'actual drawer components with isolated synthetic parent reproducing exact callback contracts; not complete app or authority certification',results},null,2));console.log('H01_CAUSAL_DIFFERENTIAL_PASS 5/5 historical reset reproduced; 5/5 current candidate resisted');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
