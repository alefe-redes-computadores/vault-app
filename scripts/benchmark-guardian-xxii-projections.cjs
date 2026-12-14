'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript'),{execFileSync}=require('node:child_process'),{performance}=require('node:perf_hooks');
const os=require('node:os'),http=require('node:http');
const external=process.env.VAULT_BROWSER_MODULES;assert(external,'existing browser modules required');
const req=Module.createRequire(path.join(external,'package.json')),esbuild=req('esbuild'),{chromium}=req('playwright-core');
process.env.TZ='UTC';global.fetch=async()=>{throw Error('network prohibited in projection laboratory');};
const root=path.resolve(__dirname,'..'),base='45b32f8a9069f4d02485ae98ec0ff3463c49475b',head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const git=(ref,file)=>execFileSync('git',['show',ref+':'+file],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024,stdio:['ignore','pipe','ignore']});
function loader(ref){
 const cache=new Map(),sources=new Map();
 function source(file){if(!sources.has(file)){let value;try{value=git(ref,file);}catch{value=null;}sources.set(file,value);}return sources.get(file);}
 function load(file){
  if(cache.has(file))return cache.get(file).exports;
  const content=source(file);assert.notEqual(content,null,'missing source '+file);
  const m=new Module(path.join(root,file),module);m.filename=path.join(root,file);m.paths=Module._nodeModulePaths(path.dirname(m.filename));cache.set(file,m);
  m.require=name=>{
   if(name.startsWith('@/')||name.startsWith('.')){
    const stem=name.startsWith('@/')?name.slice(2):path.posix.normalize(path.posix.join(path.posix.dirname(file),name));
    const resolved=[stem,stem+'.ts',stem+'.tsx',stem+'/index.ts',stem+'.js'].find(p=>source(p)!==null);
    if(!resolved)throw Error('unavailable dependency '+stem);
    if(resolved.endsWith('.json'))return JSON.parse(source(resolved));return load(resolved);
   }
   return require(name);
  };
  m._compile(ts.transpileModule(content,{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText,m.filename);
  return m.exports;
 }
 return load;
}
function sourceQuery(ref){
 const src=git(ref,'app/page.tsx'),marker='const reviewDoseLogs = useLiveQuery(';
 const start=src.indexOf(marker);assert(start>=0);
 const part=src.slice(start+marker.length),end=part.indexOf('[activePersonId, user?.id, hoje]');
 assert(end>0);
 const expression=part.slice(0,end).trim().replace(/,\s*$/,'');
 // Use the exact callback embedded in Home, rather than a separately
 // authored approximation. Only bind the synthetic host and date utility.
 return expression;
}
function stats(samples){const sorted=[...samples].sort((a,b)=>a-b);return {n:sorted.length,p50:sorted[Math.ceil(sorted.length*.5)-1],p95:sorted[Math.ceil(sorted.length*.95)-1],min:sorted[0],max:sorted.at(-1),samples};}
const out={baseline:base,head,method:'exact historical/candidate Home callbacks and alert functions; Chromium real IndexedDB for history, Node for alerts; paired alternating order; full deep equality; no Android claim',history:[],alerts:[]};
const day=new Date().toISOString().slice(0,10),date=n=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const before=loader(base),after=loader(head),oldQuery=sourceQuery(base),newQuery=sourceQuery(head),oldUtils=before('lib/health-utils.ts'),newUtils=after('lib/health-utils.ts');
const oldAlerts=before('lib/health-insights.ts').gerarAlertasVisaoGeral,newAlerts=after('lib/health-insights.ts').gerarAlertasVisaoGeral;
async function measure(a,b,n){
 const old=[],next=[];
 for(let i=0;i<n;i++){
  let x,y;
  const runA=async()=>{const start=performance.now();x=await a(i);old.push(performance.now()-start);};
  const runB=async()=>{const start=performance.now();y=await b(i);next.push(performance.now()-start);};
  if(i%2){await runB();await runA();}else{await runA();await runB();}
  assert.deepEqual(y,x,'projection content or ordering changed at sample '+i);
 }
 return {baseline:stats(old),candidate:stats(next),equivalence:n};
}
async function main(){
 let server,browser;
 try{
 const entry='import Dexie from "dexie";import {addDaysToLocalDate} from "./lib/health-utils";window.qa={Dexie,addDaysToLocalDate};';
 const bundle=await esbuild.build({stdin:{contents:entry,resolveDir:root,loader:'ts'},bundle:true,platform:'browser',write:false,nodePaths:[path.join(root,'node_modules')],define:{'process.env.NODE_ENV':'"production"'}});
 server=http.createServer((_req,res)=>{res.setHeader('Content-Type','text/html');res.end('<body>QA<script>'+bundle.outputFiles[0].text+'</script></body>')});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 browser=await chromium.launch({executablePath:process.env.VAULT_CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
 const page=await browser.newPage({timezoneId:'UTC'});await page.goto('http://127.0.0.1:'+server.address().port);await page.waitForFunction(()=>!!window.qa);
 out.chromium=browser.version();
 // Require identical date utility source or refuse a mixed-baseline comparison.
 assert.equal(String(oldUtils.addDaysToLocalDate),String(newUtils.addDaysToLocalDate));
 for(const count of [100,1000,10000]){
  const sample=await page.evaluate(async({count,day,oldQuery,newQuery})=>{
   const {Dexie,addDaysToLocalDate}=window.qa;
   const db=new Dexie('xxii-projections-synthetic-'+count);db.version(1).stores({doseLogs:'id,[user_id+person_id],[user_id+person_id+data]'});
   const date=n=>{const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
   const old=new Function('db','activePersonId','user','hoje','addDaysToLocalDate','return ('+oldQuery+')()'),next=new Function('db','activePersonId','user','hoje','addDaysToLocalDate','return ('+newQuery+')()');
   try{
    const rows=Array.from({length:count},(_,i)=>({id:'r'+String((i*37)%count).padStart(6,'0'),user_id:'owner',person_id:'person',data:date(-(i%240)),horario:'08:00'}));
    rows.push({id:'legacy-no-date',user_id:'owner',person_id:'person'},{id:'boundary-old',user_id:'owner',person_id:'person',data:date(-7)},{id:'boundary-start',user_id:'owner',person_id:'person',data:date(-6)},{id:'boundary-end',user_id:'owner',person_id:'person',data:day},{id:'future',user_id:'owner',person_id:'person',data:date(1)},{id:'foreign-account',user_id:'other',person_id:'person',data:day},{id:'foreign-person',user_id:'owner',person_id:'other',data:day},{id:'legacy-timestamp',user_id:'owner',person_id:'person',data:date(-3)+'T08:00:00Z'});
    await db.doseLogs.bulkAdd(rows);
    const invoke=(q,i)=>q(db,i%6===4?'other':'person',{id:i%6===5?'other':'owner'},i%6===3?date(-1):day,addDaysToLocalDate);
    await invoke(old,0);await invoke(next,0);
    const a=[],b=[];
    for(let i=0;i<24;i++){
     let x,y;const runA=async()=>{const t=performance.now();x=await invoke(old,i);a.push(performance.now()-t);};const runB=async()=>{const t=performance.now();y=await invoke(next,i);b.push(performance.now()-t);};
     if(i%2){await runB();await runA();}else{await runA();await runB();}
     if(JSON.stringify(x)!==JSON.stringify(y))throw Error('history content/order mismatch at '+count+' sample '+i);
    }
    return {a,b};
   }finally{db.close();await db.delete();}
  },{count,day,oldQuery,newQuery});
  out.history.push({count,baseline:stats(sample.a),candidate:stats(sample.b),equivalence:24});
  console.log('XXII_HISTORY_CELL_COMPLETE',count);
 }
 for(const [meds,withdrawals] of [[10,25],[50,500],[200,2000],[500,5000]]){
  const medications=Array.from({length:meds},(_,i)=>({id:'med'+i,user_id:'owner',person_id:'person',nome:'QA '+i,dosagem:'QA',status:i%17===0?'descontinuado':'ativo',tipo_aquisicao:'sus',data_retorno_sus:date(3),estoque_quantidade:10,estoque_horarios:['08:00'],estoque_unidade_por_dose:1}));
  const rows=Array.from({length:withdrawals},(_,i)=>({id:'withdrawal'+i,medicamento_id:'med'+(i%meds),user_id:i%19===0?'foreign':'owner',person_id:i%23===0?'foreign':'person',status:i%7===0?'realizada':i%11===0?'cancelada':'agendada',realizada_em:i%13===0?day:undefined,renovacao_realizada_id:i%29===0?'linked':undefined,data:date((i%45)-15),horario:i%2?'08:00':'12:00'}));
  if(rows.length>2)rows.push({...rows[1]}, {...rows[2],id:'duplicate-slot'});
  const contexts=[{medicamentos:medications,retiradas:rows,consultas:[],exames:[],cirurgias:[]},{medicamentos:medications,retiradas:[...rows].reverse(),consultas:[],exames:[],cirurgias:[]}];
  oldAlerts(contexts[0]);newAlerts(contexts[0]);
  out.alerts.push({meds,withdrawals,...await measure(i=>oldAlerts(contexts[i%2]),i=>newAlerts(contexts[i%2]),24)});
 }
 assert.equal(new Date().toISOString().slice(0,10),day,'civil day changed during benchmark');
 const target=process.argv[2];assert(target);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,JSON.stringify(out,null,2));
 for(const [kind,rows] of [['history',out.history],['alerts',out.alerts]])for(const {baseline,candidate,equivalence,...size} of rows)console.log(JSON.stringify({kind,...size,equivalence,baseline:{p50:baseline.p50,p95:baseline.p95,max:baseline.max},candidate:{p50:candidate.p50,p95:candidate.p95,max:candidate.max}}));
 for(const rows of [out.history,out.alerts]){const last=rows.at(-1);assert(last.candidate.p95<last.baseline.p95,'no measured P95 gain at largest volume');}
 console.log('XXII_EXACT_PROJECTIONS_EQUIVALENCE_PERFORMANCE_PASS');
 }finally{await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
