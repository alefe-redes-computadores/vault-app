#!/usr/bin/env node
'use strict';
// Matched DP01-P conditions, same runner, each version's actual source.
// Alternating orders (C->B and B->C) preserve signed deltas and raw samples.
// No arbitrary budget, performance promise, physical device extrapolation, or cloud ACK.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const STAGES=['beforeDispatchMs','armedToClickMs','dispatchToObservedMs','actionToVisibleMs','preflightMs','writerTotalMs','receiptPortTotalMs','postActionReceiptWaitMs'];
const DIAG_STAGES=['preClickFrames','preClickMaxFrameGapMs','targetRectShiftPx'];

// Instrument the detached baseline test only. Preserve every source-specific assertion.
if(process.argv[2]==='--instrument-baseline'){
 const file=process.argv[3],candidate=fs.readFileSync(__dirname+'/test-one-vault-j01-chromium.cjs','utf8');
 let source=fs.readFileSync(file,'utf8');
 const authLine="const authorityOnly=process.env.VAULT_J01_AUTHORITY_ONLY==='1';";
 assert(source.includes(authLine),'baseline authorityOnly anchor');
 source=source.replace(authLine,"const authorityOnly=process.env.VAULT_J01_AUTHORITY_ONLY==='1',perf09Only=process.env.VAULT_J01_PERF09_ONLY==='1';");
 const midStart="  await p.clock.setFixedTime(new Date('2026-11-25T16:05:48Z'));\n  await p.goto(origin);";
 const midEnd='  const dp01Samples={local:[],historicalReceipt:[]};';
 assert(source.indexOf(midStart)>=0&&source.indexOf(midEnd)>source.indexOf(midStart),'baseline middle test anchors');
 source=source.replace(midStart,'  if(!perf09Only){\n'+midStart).replace(midEnd,'  }\n'+midEnd);
 const postDp01="  await verifyQuickDose();";
 const postDp01At=source.indexOf(postDp01,source.indexOf(midEnd));
 assert(postDp01At>source.indexOf(midEnd),'baseline post DP01-P anchor');
 source=source.slice(0,postDp01At)+"  if(perf09Only)return;\n"+source.slice(postDp01At);
 const from=candidate.indexOf('          await save.evaluate(el=>{');
 const to=candidate.indexOf('          const {state,trace,actionAt}=',from);
 const start=source.indexOf('          await save.evaluate(el=>{');
 const end=source.indexOf('          const {state,trace,actionAt}=',start);
 assert(from>=0&&to>from&&start>=0&&end>start,'baseline click diagnostic anchors');
 const timing=candidate.slice(from,to);
 assert(timing.includes('await save.click();')&&timing.includes('qaPerf09'),'preserve click and PERF09 diagnostic measurement');
 source=source.slice(0,start)+timing+source.slice(end);
 source=source.replace('push({sample,actionToVisibleMs','push({sample,...clickTiming,actionToVisibleMs');
 const sumFrom=candidate.indexOf('    const finiteStats=');
 const sumTo=candidate.indexOf("  }finally{fs.writeFileSync(path.join(evidence,'dp01-p-raw.json')",sumFrom);
 const sumStart=source.indexOf('    const metrics=Object.fromEntries(');
 const sumEnd=source.indexOf("  }finally{fs.writeFileSync(path.join(evidence,'dp01-p-raw.json')",sumStart);
 assert(sumFrom>=0&&sumTo>sumFrom&&sumStart>=0&&sumEnd>sumStart,'baseline summary anchors');
 source=source.slice(0,sumStart)+candidate.slice(sumFrom,sumTo)+source.slice(sumEnd);
 fs.writeFileSync(file,source);process.exit(0);
}

const calcStats=values=>{
 assert(values.length>0&&values.every(v=>Number.isFinite(v)&&v>=0),'valid non-negative numeric metric values');
 const o=values.slice().sort((a,b)=>a-b);
 const mean=o.reduce((s,v)=>s+v,0)/o.length;
 return {n:o.length,min:o[0],p50:o[Math.ceil(.5*o.length)-1],p95:o[Math.ceil(.95*o.length)-1],max:o.at(-1),mean:Number(mean.toFixed(3))};
};

const readBundle=(percentilesPath,expectedN=20)=>{
 const report=JSON.parse(fs.readFileSync(percentilesPath,'utf8'));
 assert.equal(report.synthetic,true);
 assert.equal(report.remoteAckMeasured,false);
 assert.equal(report.realDeviceMeasured,false);
 assert.equal(report.controlledReceiptDelayMs,80);
 for(const scenario of ['local','historicalReceipt']){
  for(const stage of STAGES){
   const v=report.metrics[scenario][stage];
   assert(v,'missing metric '+scenario+'.'+stage+' in '+percentilesPath);
   assert.equal(v.n,expectedN);
   assert([v.min,v.p50,v.p95,v.max].every(x=>Number.isFinite(x)&&x>=0));
   assert(v.min<=v.p50&&v.p50<=v.p95&&v.p95<=v.max);
  }
 }
 const rawPath=path.join(path.dirname(percentilesPath),'dp01-p-raw.json');
 const raw=fs.existsSync(rawPath)?JSON.parse(fs.readFileSync(rawPath,'utf8')):null;
 if(raw){
  for(const scenario of ['local','historicalReceipt']){
   assert(Array.isArray(raw[scenario])&&raw[scenario].length===expectedN,'raw sample count in '+rawPath);
  }
 }
 return {report,raw};
};

const comparePair=(baselineBundle,candidateBundle)=>{
 assert.equal(baselineBundle.report.method,candidateBundle.report.method,'same controlled scenario method');
 const metrics={},diagnostics={};
 for(const scenario of ['local','historicalReceipt']){
  metrics[scenario]={};
  for(const stage of STAGES){
   const a=baselineBundle.report.metrics[scenario][stage],b=candidateBundle.report.metrics[scenario][stage];
   metrics[scenario][stage]={baseline:a,candidate:b,p50DeltaMs:Number((b.p50-a.p50).toFixed(3)),p95DeltaMs:Number((b.p95-a.p95).toFixed(3))};
  }
  const da=baselineBundle.report.diagnostics?.[scenario],db=candidateBundle.report.diagnostics?.[scenario];
  if(da&&db){
   diagnostics[scenario]={};
   for(const field of ['pointerToClickMs',...DIAG_STAGES]){
    const a=da[field],b=db[field];
    if(a&&b){
     diagnostics[scenario][field]={baseline:a,candidate:b,p50Delta:Number((b.p50-a.p50).toFixed(3)),p95Delta:Number((b.p95-a.p95).toFixed(3))};
    }else{
     diagnostics[scenario][field]={baseline:a??null,candidate:b??null};
    }
   }
   diagnostics[scenario].activeAnimationsAtArmSamples={baseline:da.activeAnimationsAtArmSamples,candidate:db.activeAnimationsAtArmSamples};
   diagnostics[scenario].activeAnimationsAtArmTotal={baseline:da.activeAnimationsAtArmTotal,candidate:db.activeAnimationsAtArmTotal};
   diagnostics[scenario].longTaskSamples={baseline:da.longTaskSamples,candidate:db.longTaskSamples};
   diagnostics[scenario].longTaskTotal={baseline:da.longTaskTotal,candidate:db.longTaskTotal};
   diagnostics[scenario].pointerToClickMissingCount={baseline:da.pointerToClickMissingCount,candidate:db.pointerToClickMissingCount};
  }
 }
 return {metrics,diagnostics};
};

const buildCausalSummary=(comparison)=>Object.fromEntries(['local','historicalReceipt'].map(scenario=>{
 const m=comparison.metrics[scenario],d=comparison.diagnostics[scenario]||{};
 return [scenario,{
  preDispatch:{
   beforeDispatchP50DeltaMs:m.beforeDispatchMs.p50DeltaMs,
   beforeDispatchP95DeltaMs:m.beforeDispatchMs.p95DeltaMs,
   armedToClickP50DeltaMs:m.armedToClickMs.p50DeltaMs,
   armedToClickP95DeltaMs:m.armedToClickMs.p95DeltaMs,
   pointerToClickP50DeltaMs:d.pointerToClickMs?.p50Delta??null,
   activeAnimationsAtArmSamples:d.activeAnimationsAtArmSamples??null,
   targetRectShiftPxMax:{baseline:d.targetRectShiftPx?.baseline?.max??null,candidate:d.targetRectShiftPx?.candidate?.max??null},
   longTaskTotal:d.longTaskTotal??null
  },
  postDispatch:{
   dispatchToObservedP50DeltaMs:m.dispatchToObservedMs.p50DeltaMs,
   dispatchToObservedP95DeltaMs:m.dispatchToObservedMs.p95DeltaMs,
   preflightP50DeltaMs:m.preflightMs.p50DeltaMs,
   writerTotalP50DeltaMs:m.writerTotalMs.p50DeltaMs,
   receiptPortTotalP50DeltaMs:m.receiptPortTotalMs.p50DeltaMs,
   postActionReceiptWaitP50DeltaMs:m.postActionReceiptWaitMs.p50DeltaMs
  },
  endToEndActionToVisible:{
   p50DeltaMs:m.actionToVisibleMs.p50DeltaMs,
   p95DeltaMs:m.actionToVisibleMs.p95DeltaMs
  }
 }];
}));

if(process.argv[2]==='--alternating'){
 const [b1Path,c1Path,b2Path,c2Path,output,baselineSha,candidateSha]=process.argv.slice(3);
 assert(b1Path&&c1Path&&b2Path&&c2Path&&output&&/^[a-f0-9]{40}$/.test(baselineSha)&&/^[a-f0-9]{40}$/.test(candidateSha)&&baselineSha!==candidateSha,'valid alternating CLI arguments');
 const b1=readBundle(b1Path),c1=readBundle(c1Path),b2=readBundle(b2Path),c2=readBundle(c2Path);
 assert(b1.raw&&c1.raw&&b2.raw&&c2.raw,'alternating mode requires dp01-p-raw.json next to each dp01-p-percentiles.json');
 const cThenB=comparePair(b1,c1);
 const bThenC=comparePair(b2,c2);
 const pooledRaw={local:{baseline:[...b1.raw.local,...b2.raw.local],candidate:[...c1.raw.local,...c2.raw.local]},historicalReceipt:{baseline:[...b1.raw.historicalReceipt,...b2.raw.historicalReceipt],candidate:[...c1.raw.historicalReceipt,...c2.raw.historicalReceipt]}};
 const pooledMetrics={},pooledDiagnostics={};
 for(const scenario of ['local','historicalReceipt']){
  const bs=pooledRaw[scenario].baseline,cs=pooledRaw[scenario].candidate;
  assert.equal(bs.length,40);assert.equal(cs.length,40);
  pooledMetrics[scenario]={};
  for(const stage of STAGES){
   const a=calcStats(bs.map(s=>s[stage])),b=calcStats(cs.map(s=>s[stage]));
   pooledMetrics[scenario][stage]={baseline:a,candidate:b,p50DeltaMs:Number((b.p50-a.p50).toFixed(3)),p95DeltaMs:Number((b.p95-a.p95).toFixed(3)),meanDeltaMs:Number((b.mean-a.mean).toFixed(3))};
  }
  const ptrA=bs.map(s=>s.pointerToClickMs).filter(v=>Number.isFinite(v));
  const ptrB=cs.map(s=>s.pointerToClickMs).filter(v=>Number.isFinite(v));
  pooledDiagnostics[scenario]={};
  if(ptrA.length&&ptrB.length){
   const a=calcStats(ptrA),b=calcStats(ptrB);
   pooledDiagnostics[scenario].pointerToClickMs={baseline:a,candidate:b,p50Delta:Number((b.p50-a.p50).toFixed(3)),p95Delta:Number((b.p95-a.p95).toFixed(3))};
  }
  for(const field of DIAG_STAGES){
   const a=calcStats(bs.map(s=>s[field])),b=calcStats(cs.map(s=>s[field]));
   pooledDiagnostics[scenario][field]={baseline:a,candidate:b,p50Delta:Number((b.p50-a.p50).toFixed(3)),p95Delta:Number((b.p95-a.p95).toFixed(3))};
  }
  pooledDiagnostics[scenario].activeAnimationsAtArmSamples={baseline:bs.filter(s=>s.activeAnimationsAtArmCount>0).length,candidate:cs.filter(s=>s.activeAnimationsAtArmCount>0).length};
  pooledDiagnostics[scenario].activeAnimationsAtArmTotal={baseline:bs.reduce((s,x)=>s+x.activeAnimationsAtArmCount,0),candidate:cs.reduce((s,x)=>s+x.activeAnimationsAtArmCount,0)};
  pooledDiagnostics[scenario].longTaskSamples={baseline:bs.filter(s=>s.longTaskCount>0).length,candidate:cs.filter(s=>s.longTaskCount>0).length};
  pooledDiagnostics[scenario].longTaskTotal={baseline:bs.reduce((s,x)=>s+x.longTaskCount,0),candidate:cs.reduce((s,x)=>s+x.longTaskCount,0)};
  pooledDiagnostics[scenario].pointerToClickMissingCount={baseline:bs.length-ptrA.length,candidate:cs.length-ptrB.length};
 }
 const pooled={metrics:pooledMetrics,diagnostics:pooledDiagnostics};
 const causalSummary={
  candidateThenBaseline:buildCausalSummary(cThenB),
  baselineThenCandidate:buildCausalSummary(bThenC),
  pooled:buildCausalSummary(pooled)
 };
 const report={
  baselineSha,
  candidateSha,
  synthetic:true,
  remoteAckMeasured:false,
  physicalDeviceMeasured:false,
  alternating:true,
  scenario:b1.report.method,
  orders:{
   candidateThenBaseline:{order:'C->B',nPerScenario:20,...cThenB},
   baselineThenCandidate:{order:'B->C',nPerScenario:20,...bThenC}
  },
  pooled:{nPerScenario:40,...pooled},
  causalSummary,
  rawSamples:{
   candidateThenBaseline:{baseline:b1.raw,candidate:c1.raw},
   baselineThenCandidate:{baseline:b2.raw,candidate:c2.raw}
  },
  limitations:'Same runner and browser dependencies, alternating C->B and B->C matched workloads; different version-specific bundles; no arbitrary budget, no statistical significance claim, not pre-Macro02. All signed deltas and raw samples preserved verbatim.'
 };
 fs.writeFileSync(output,JSON.stringify(report,null,2));
 const logView={...report,rawSamples:{candidateThenBaselineCount:40,baselineThenCandidateCount:40,persistedIn:output}};
 console.log('PERF09_MATCHED_CONFIRMATION_EVIDENCE',JSON.stringify(logView));
 process.exit(0);
}

const [baselinePath,candidatePath,output,baselineSha,candidateSha]=process.argv.slice(2);
assert(baselinePath&&candidatePath&&output&&/^[a-f0-9]{40}$/.test(baselineSha)&&/^[a-f0-9]{40}$/.test(candidateSha)&&baselineSha!==candidateSha);
const baseline=readBundle(baselinePath),candidate=readBundle(candidatePath);
const pair=comparePair(baseline,candidate);
const report={baselineSha,candidateSha,synthetic:true,remoteAckMeasured:false,physicalDeviceMeasured:false,alternating:false,scenario:baseline.report.method,...pair,causalSummary:buildCausalSummary(pair),rawSamples:baseline.raw&&candidate.raw?{baseline:baseline.raw,candidate:candidate.raw}:null,limitations:'Same runner and browser dependencies, sequential matched workloads; different version-specific bundles; no randomization, no statistical significance claim, not pre-Macro02. Signed deltas retained, including regressions. Passing report validation is not a performance acceptance decision.'};
fs.writeFileSync(output,JSON.stringify(report,null,2));
console.log('PERF09_MATCHED_CONFIRMATION_EVIDENCE',JSON.stringify({...report,rawSamples:undefined}));
