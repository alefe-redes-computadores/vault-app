const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
const read=p=>fs.readFileSync(p,"utf8");
const cache=new Map();
function load(p,override){
 if(override===undefined&&cache.has(p))return cache.get(p);
 const exports={};if(override===undefined)cache.set(p,exports);
 const source=ts.transpileModule(override===undefined?read(p):override,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function("exports","require",source)(exports,name=>{
   if(name==="./priority")return {healthPriorityPresentation:()=>({label:"Synthetic"})};
   if(name==="@/lib/dose-slot-authority")return {classifyDoseRealization:row=>row.tomado_em?{state:"taken",confirmedAt:row.tomado_em}:{state:"unknown"}};
   if(name.startsWith("../"))return load(require("node:path").normalize(require("node:path").join(require("node:path").dirname(p),name))+".ts");
   if(name.startsWith("./"))return load(require("node:path").join(require("node:path").dirname(p),name.slice(2))+".ts");
   throw Error(name);
 });
 return exports;
}
const v5=load("lib/health-intelligence/brain-v5.ts"),clock=load("lib/health-intelligence/live-evaluation-clock.ts");
const now=Date.parse("2026-12-06T12:00:00Z"),t1=new Date(now).toISOString(),t2=new Date(now+1000).toISOString();
const base={id:"synthetic-1",kind:"alert",categoria:"rotina",titulo:"Revisar registro",mensagem:"Registro sintético",urgencia:"alta",gravidadeSeguranca:"importante",confianca:"alta",amostra:3,evidencias:["Fato sintético"],fontesInternas:["DoseLogs"],entidadeTipo:"medicamento",entidadeId:"m",link:"/saude/medicamentos/detalhes?id=m",acaoSegura:"Revisar"};
let rows=v5.reconcileBrainV5("p",[base],[],t1);
assert.equal(rows.length,1);assert.equal(rows[0].state,"active");assert.equal(v5.brainV5DecisionBrief(rows).lanes.now,1);
const current = rows[0];
const reviewed = v5.recordBrainV5Review(rows, "p", current.key, current.episode, v5.brainV5ReviewVersion(current), t2)[0];
assert.deepEqual(reviewed, {...current, reviewed_at:t2});
assert.equal(v5.brainV5IsSnoozed(reviewed,t2),false);
assert.equal(v5.brainV5PriorityScore({...reviewed,feedback:"dismissed"}),v5.brainV5PriorityScore(current));
assert.equal(v5.recordBrainV5Review(rows,"other",current.key,current.episode,v5.brainV5ReviewVersion(current),t2)[0],current);
assert.equal(v5.recordBrainV5Review(rows,"p",current.key,current.episode,"stale",t2)[0],current);
// BR03: protect at the same pure policy consumed by both repository mutations,
// not just the button. Existing review metadata remains documentary.
for(const patch of [{state:"resolved"},{state:"acknowledged"},{state:"monitoring"},{feedback:"dismissed"},{feedback:"useful"},{snoozed_until:"2099-01-01T00:00:00Z"}])assert.equal(v5.brainV5AllowsUserLifecyclePatch(current,patch),false);
assert.equal(v5.brainV5AllowsUserLifecyclePatch(current,{last_seen_at:t2}),true);
const oldSuppressed={...current,state:"monitoring",feedback:"dismissed",snoozed_until:"2099-01-01T00:00:00Z",reviewed_at:t1};
assert.equal(v5.brainV5IsSnoozed(oldSuppressed,t2),false);
assert.equal(v5.brainV5Counters([oldSuppressed]).attention,1);
const healed=v5.reconcileBrainV5("p",[base],[oldSuppressed],t2)[0];
assert.equal(healed.state,"active");assert.equal(healed.snoozed_until,undefined);assert.equal(healed.feedback,undefined);assert.equal(healed.reviewed_at,t1);
assert.equal(v5.reconcileBrainV5("p",[],[healed],t2,{complete:false})[0].state,"active");
assert.equal(v5.reconcileBrainV5("p",[],[healed],t2)[0].state,"resolved");
const shortage = {...base,id:"renovacao-estoque-m",categoria:"estoque",mensagem:"Saldo registrado zerado"};
const firstShortage = v5.reconcileBrainV5("p",[shortage],[],t1);
const unknown = v5.reconcileBrainV5("p",[],firstShortage,t2,{unknownStockIds:new Set(["m"])});
assert.equal(unknown[0].state,"active");
const replenished = v5.reconcileBrainV5("p",[],unknown,t2);
assert.equal(replenished[0].state,"resolved");
const recurrence = v5.reconcileBrainV5("p",[shortage],replenished,new Date(now+2000).toISOString())[0];
assert.equal(recurrence.episode,2);
assert.deepEqual(recurrence.previous_episodes[0].initial_snapshot,firstShortage[0].snapshot);
assert.deepEqual(recurrence.previous_episodes[0].final_snapshot,replenished[0].snapshot);
assert.equal(recurrence.previous_episodes[0].closed_at,t2);
const changedInsight={...shortage,mensagem:"Saldo ainda insuficiente; mudança documentada"};
const changedRows=v5.reconcileBrainV5("p",[changedInsight],firstShortage,t2);
assert.equal(changedRows[0].episode_material_changes.length,1);
assert.equal(changedRows[0].episode_material_changes[0].snapshot.mensagem,changedInsight.mensagem);
assert.deepEqual(v5.reconcileBrainV5("p",[changedInsight],changedRows,t2)[0].episode_material_changes,changedRows[0].episode_material_changes);
const closedChanges=v5.reconcileBrainV5("p",[],changedRows,new Date(now+2000).toISOString());
const reopenedChanges=v5.reconcileBrainV5("p",[shortage],closedChanges,new Date(now+3000).toISOString())[0];
assert.deepEqual(reopenedChanges.previous_episodes[0].material_changes,changedRows[0].episode_material_changes);
assert.equal(reopenedChanges.episode_material_changes,undefined);
assert.equal(firstShortage[0].episode_material_changes,undefined);
// BR04 overview uses the same protected state projection, even before legacy
// suppression is healed; exact episode is carried to the existing detail.
const overview=v5.brainAttentionOverview([oldSuppressed,{...oldSuppressed,person_id:"foreign",key:"foreign"},{...oldSuppressed,state:"resolved",key:"closed"}],"p");
assert.equal(overview.length,1);assert.equal(overview[0],oldSuppressed);
assert.equal(v5.brainAttentionOverview([oldSuppressed],null).length,0);
assert.equal(v5.brainAttentionOverview([{...oldSuppressed,last_seen_at:t2,reviewed_at:t2}],"p").length,1);
const exact=new URL(v5.brainExactAnalysisHref(current),"https://vault.local");
assert.equal(exact.pathname,"/inteligencia/alertas");assert.equal(exact.searchParams.get("insight"),current.insight_id);assert.equal(exact.searchParams.get("alert_key"),current.key);assert.equal(exact.searchParams.get("episode"),String(current.episode));
// Preserve exact prior ranking order for the same input; only one rank per
// record is needed. A protected supporting signal must never be hidden by an
// optional deferred primary of the same typed entity.
const mixedSafety={...current,key:"protected-follow",insight_id:"protected-follow",lane:"follow_up",snapshot:{...current.snapshot,entidade_tipo:"medicamento",entidade_id:"qa-shared"}};
const optionalPrimary={...current,key:"optional-next",insight_id:"optional-next",lane:"next",snoozed_until:"2099-01-01T00:00:00Z",snapshot:{...current.snapshot,gravidade_seguranca:"informativa",entidade_tipo:"medicamento",entidade_id:"qa-shared"}};
const mixedJourney=v5.brainV5Journeys([optionalPrimary,mixedSafety])[0];
assert.equal(mixedJourney.primary.key,mixedSafety.key);assert.equal(mixedJourney.requires_attention,true);assert.equal(mixedJourney.supporting[0].key,optionalPrimary.key);assert.equal(v5.brainV5DecisionBrief([optionalPrimary,mixedSafety]).total,1);
const rankedFixture=Array.from({length:180},(_,i)=>({...current,key:"rank-"+String(i).padStart(4,"0"),lane:["now","next","follow_up","review_data"][i%4],state:["active","monitoring","acknowledged","resolved"][i%4],feedback:["useful","dismissed",undefined][i%3],severity_rank:i%11,episode:i%5+1,snapshot:{...current.snapshot,gravidade_seguranca:["informativa","atencao","importante","critica"][i%4]}}));
const lp={now:4,next:3,follow_up:2,review_data:1},sp={active:3,monitoring:2,acknowledged:1,resolved:0};
const oldRank=[...rankedFixture].sort((a,b)=>lp[v5.brainV5Lane(b)]-lp[v5.brainV5Lane(a)]||(b.state!=="resolved"&&v5.brainV5ProtectsCondition(b)?sp.active:sp[b.state])-(a.state!=="resolved"&&v5.brainV5ProtectsCondition(a)?sp.active:sp[a.state])||v5.brainV5PriorityScore(b)-v5.brainV5PriorityScore(a)||b.last_detected_at.localeCompare(a.last_detected_at)||a.key.localeCompare(b.key));
assert.deepEqual(v5.rankBrainV5(rankedFixture).map(x=>x.key),oldRank.map(x=>x.key));
const seen={...rows[0],last_seen_at:t1};
rows=v5.reconcileBrainV5("p",[base],[seen],t2);
assert.equal(rows[0].state,"active");assert.equal(rows[0].last_seen_at,t1);assert.equal(rows[0].occurrences,1);
rows=v5.reconcileBrainV5("p",[base],[{...rows[0],state:"acknowledged"}],t2);
assert.equal(rows[0].state,"active","BR03: revisão histórica não suprime condição vigente");
rows=v5.reconcileBrainV5("p",[],rows,t2);
assert.equal(rows[0].state,"resolved");assert.equal(rows[0].closure_reason,"not_reported");
const other={...rows[0],person_id:"other",key:"other"};rows=v5.reconcileBrainV5("p",[base],[other,...rows],t2);
assert.equal(rows.find(x=>x.person_id==="p").state,"active");assert.deepEqual(rows.find(x=>x.person_id==="other"),other);
const dose={...base,id:"quantidade-confirmada-m-dose"};const doseRows=v5.reconcileBrainV5("p",[dose],[],t1);
assert.equal(v5.reconcileBrainV5("p",[],doseRows,t2)[0].closure_reason,"dose_episode_not_reported");
const makePair=(sed,stimDose)=>({...base,id:"v52-estimulante-sedativo-m-"+sed,kind:"observation",entidadeIds:["m",sed],relacoesContextuais:[{tipo:"dose_log",id:stimDose}],proveniencia:[{version:1,producer:"brain-v52-context",kind:"observacao_calculada",label:"cooccurrence",limitation:"synthetic",refs:[{kind:"dose_log",id:stimDose},{kind:"dose_log",id:"sed-"+sed}]}]});
const oldPair=v5.reconcileBrainV5("p",[makePair("a","d1")],[],t1)[0];
const oldVersion=v5.brainV5ReviewVersion(oldPair);
const newerPair=v5.reconcileBrainV5("p",[makePair("a","d2")],[oldPair],t2)[0];
assert.notEqual(newerPair.material_fingerprint,oldPair.material_fingerprint,"typed evidence changes material even with identical display text");
assert.equal(newerPair.episode_material_changes.length,1);
assert.equal(v5.recordBrainV5Review([newerPair],"p",oldPair.key,oldPair.episode,oldVersion,t2)[0].reviewed_at,undefined);
const returningPair=v5.reconcileBrainV5("p",[makePair("a","d1")],[newerPair],new Date(now+2000).toISOString())[0];
assert.equal(returningPair.material_fingerprint,oldPair.material_fingerprint);
assert.notEqual(v5.brainV5ReviewVersion(returningPair),oldVersion,"A-B-A must not reuse a review token");
assert.equal(v5.recordBrainV5Review([returningPair],"p",oldPair.key,oldPair.episode,oldVersion,t2)[0].reviewed_at,undefined);
const legacyPair={...oldPair,material_fingerprint:JSON.parse(oldPair.material_fingerprint)[0],reviewed_at:t1};
const migratedPair=v5.reconcileBrainV5("p",[makePair("a","d1")],[legacyPair],t2)[0];
assert.equal(migratedPair.reviewed_at,t1);assert.equal(migratedPair.occurrences,1);assert.equal(migratedPair.episode_material_changes,undefined);
const changedComparison={...base,comparacao:{janelaAnterior:"Anterior",janelaAtual:"Atual",valorAnterior:1,valorAtual:2,variacaoPercentual:100,tendencia:"aumento"}};
const beforeComparison=v5.reconcileBrainV5("p",[changedComparison],[],t1)[0];
const afterComparison=v5.reconcileBrainV5("p",[{...changedComparison,comparacao:{...changedComparison.comparacao,valorAtual:3,variacaoPercentual:200}}],[beforeComparison],t2)[0];
assert.equal(afterComparison.episode_material_changes.length,1);
const pairRows=v5.reconcileBrainV5("p",[makePair("a","d1"),makePair("b","d1"),makePair("c","d2")],[],t1);
assert.equal(v5.brainV5Journeys(pairRows).length,2);
assert(v5.brainV5Journeys(pairRows).some(x=>x.total===2&&x.supporting.length===1));
assert.equal(v5.brainV5Journeys(pairRows.map(x=>({...x,snapshot:{...x.snapshot,proveniencia:undefined}}))).length,3);
const ctx={userId:"u",personId:"p",doseLogs:[{user_id:"u",person_id:"p",tomado_em:new Date(now-23*3600000).toISOString()}]};
assert.equal(clock.nextBrainEvaluationAt(ctx,now),now+3600001);
assert.equal(clock.nextBrainEvaluationAt({...ctx,doseLogs:[]},now),null);
assert.equal(clock.nextBrainEvaluationAt({...ctx,personId:"other"},now),null);
const provider=read("contexts/HealthIntelligenceContext.tsx"),hook=read("hooks/useBrainV5Alerts.ts"),pulse=read("hooks/useBrainV5Pulse.ts"),reconciler=read("components/InsightNotificationReconciler.tsx");
assert(provider.includes("repo.reconcile(userId,activePersonId,value.insights,()=>!cancelled,unknownStockIds)"));
assert(provider.includes("value.context?.userId!==userId")&&provider.includes("value.context?.personId!==activePersonId"));
assert(!hook.includes("repo.reconcile(")&&hook.includes("useSharedBrainLedger"));
assert(pulse.includes("useSharedBrainLedger")&&!pulse.includes("db.settings"));
assert(reconciler.includes("useSharedBrainLedger")&&!reconciler.includes("readScopedBrainV5Settings"));
assert(read("hooks/useHealthIntelligence.ts").includes("gerarInsightsSaude(context, {asOf})"));
assert(!read("hooks/useHealthIntelligence.ts").includes("setInterval("));
const feedback=read("hooks/useHealthExperienceFeedback.ts"),engine=read("hooks/useHealthIntelligence.ts");
assert(provider.includes("useHealthIntelligenceEngine({sharedBrainSettings:{settings}})"));
assert(feedback.includes("!shared&&user?.id?readScopedBrainV5Settings(user.id):undefined"));
assert(engine.includes("useHealthExperienceFeedback(activePersonId, insights,options.sharedBrainSettings)"));
assert(provider.includes("[value.context,value.careCommand,value.isLoading,userId,activePersonId,events,rehab]"));
assert(engine.includes("return useMemo(()=>({"));
// LF05: use the real existing grouping once for both read surfaces and the
// decision/calibration projections. Retain the unshared functions as the oracle.
const portfolioModule=load("lib/health-intelligence/brain-portfolio.ts"),calibrationModule=load("lib/health-intelligence/brain-calibration.ts");
const sharedFixture=rankedFixture.concat(pairRows);
const serialized=JSON.stringify(sharedFixture);
function readTogether(input,grouped=v5.groupBrainV5Snapshot(input)){
 return {journeys:v5.resolveBrainV5Journeys(input,grouped),brief:v5.brainV5DecisionBrief(input,grouped),portfolio:portfolioModule.buildBrainPortfolio(input,3,grouped),calibration:calibrationModule.calibrateBrain(input,new Date(t2),grouped)};
}
function readSeparately(input){
 return {journeys:v5.brainV5Journeys(input),brief:v5.brainV5DecisionBrief(input),portfolio:portfolioModule.buildBrainPortfolio(input),calibration:calibrationModule.calibrateBrain(input,new Date(t2))};
}
assert.deepEqual(readTogether(sharedFixture),readSeparately(sharedFixture));
const changedFixture=sharedFixture.map((item,index)=>index===0?{...item,state:"resolved"}:item);
assert.deepEqual(readTogether(changedFixture),readSeparately(changedFixture));
const oldGrouping=v5.groupBrainV5Snapshot(sharedFixture);
assert.equal(v5.resolveBrainV5Journeys(sharedFixture,oldGrouping),oldGrouping.journeys,"exact immutable snapshot reuses grouping");
assert.deepEqual(readTogether(changedFixture,oldGrouping),readSeparately(changedFixture),"stale snapshot group refused");
const foreignFixture=sharedFixture.map(item=>({...item,key:"foreign:"+item.key,person_id:"foreign"}));
assert.deepEqual(readTogether(foreignFixture,oldGrouping),readSeparately(foreignFixture),"foreign group refused");
assert.notEqual(v5.resolveBrainV5Journeys(foreignFixture,oldGrouping),oldGrouping.journeys);
const groupSource=read("lib/health-intelligence/brain-v5.ts");
const guard="return grouped?.records===records ? grouped.journeys : brainV5Journeys(records);";
assert.equal(groupSource.split(guard).length,2,"snapshot identity mutation anchor");
const unsafe=load("lib/health-intelligence/brain-v5.ts",groupSource.replace(guard,"return grouped ? grouped.journeys : brainV5Journeys(records);"));
function foreignInvariant(resolve){assert.deepEqual(resolve(foreignFixture,oldGrouping),v5.brainV5Journeys(foreignFixture),"foreign snapshot must not reuse group");}
foreignInvariant(v5.resolveBrainV5Journeys);
let rejected=false;try{foreignInvariant(unsafe.resolveBrainV5Journeys);}catch(e){assert.match(e.message,/foreign snapshot must not reuse group/);rejected=true;}
assert(rejected,"deliberate stale/foreign grouping mutation rejected");
const optionalClock={...optionalPrimary,key:"clock",snoozed_until:"2026-12-06T12:00:01.000Z",snapshot:{...optionalPrimary.snapshot,entidade_id:"clock",entidade_ids:["clock"]}};
const clockRows=[optionalClock],clockGroup=v5.groupBrainV5Snapshot(clockRows);
const NativeDate=Date;
try{
 for(const [instant,expected] of [[now,0],[now+2000,1]]){
  global.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[instant]));}static now(){return instant;}};
  assert.equal(v5.brainV5DecisionBrief(clockRows,clockGroup).total,expected,"shared grouping preserves snooze expiry");
  assert.deepEqual(readTogether(clockRows,clockGroup),readSeparately(clockRows));
 }
}finally{global.Date=NativeDate;}
assert.deepEqual(readTogether([]),readSeparately([]));
assert.equal(JSON.stringify(sharedFixture),serialized,"shared read projection does not mutate ledger");
assert(provider.includes("groupBrainV5Snapshot(records),[records,scopeKey]")&&hook.includes("const grouping = ledger.grouping")&&pulse.includes("const grouping=ledger.grouping"));
// Paired measurements are evidence only until a matched baseline budget is approved.
const benchRows=Array.from({length:1000},(_,i)=>{const row=sharedFixture[i%sharedFixture.length];return {...row,key:"bench-"+i,snapshot:{...row.snapshot,entidade_id:"entity-"+(i%350),entidade_ids:undefined}};});
assert.deepEqual(readTogether(benchRows),readSeparately(benchRows));
const samples={separate:[],shared:[]};const measure=(name,run)=>{const start=process.hrtime.bigint();run(benchRows);samples[name].push(Number(process.hrtime.bigint()-start)/1e6);};
for(let i=0;i<12;i++){if(i%2){measure("shared",readTogether);measure("separate",readSeparately);}else{measure("separate",readSeparately);measure("shared",readTogether);}}
const percentiles=rows=>{const sorted=[...rows].sort((a,b)=>a-b);return {n:rows.length,p50:sorted[Math.ceil(rows.length*.5)-1],p95:sorted[Math.ceil(rows.length*.95)-1]};};
console.log("LF05_GROUPING_SYNTHETIC",JSON.stringify({records:benchRows.length,separate:percentiles(samples.separate),shared:percentiles(samples.shared),samples}));
console.log("LF05 shared grouping equivalence: real Brain projections, stable/changed/empty snapshots, time expiry and rejected foreign-group mutation PASS");
console.log("CE13 synthetic ledger, shared authority, grouping and clock contracts PASS");
