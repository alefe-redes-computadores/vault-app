#!/usr/bin/env node
'use strict';
// Matched DP01-P conditions, same runner, each version's actual source.
// No performance promise, extrapolation to physical device, or cloud ACK.
const fs=require('node:fs'),assert=require('node:assert/strict');
// Instrument the detached baseline test only. Preserve every source-specific assertion.
if(process.argv[2]==='--instrument-baseline'){
 const file=process.argv[3],candidate=fs.readFileSync(__dirname+'/test-one-vault-j01-chromium.cjs','utf8');
 let source=fs.readFileSync(file,'utf8');
 const from=candidate.indexOf('          await page.evaluate(()=>{window.qaBeforeClick=');
 const to=candidate.indexOf('          const {state,trace,actionAt}=',from);
 const start=source.indexOf('          const start=performance.now();await save.click();await page.getByRole');
 const end=source.indexOf('          const {state,trace,actionAt}=',start);
 assert(from>=0&&to>from&&start>=0&&end>start);
 const timing=candidate.slice(from,to);
 assert(timing.includes(source.slice(start,end)),'preserve original click and visibility measurement');
 source=source.slice(0,start)+timing+source.slice(end);
 source=source.replace('push({sample,actionToVisibleMs','push({sample,...clickTiming,actionToVisibleMs').replace("['actionToVisibleMs','preflightMs'","['beforeDispatchMs','dispatchToObservedMs','actionToVisibleMs','preflightMs'");
 fs.writeFileSync(file,source);process.exit(0);
}
const [baselinePath,candidatePath,output,baselineSha,candidateSha]=process.argv.slice(2);
assert(baselinePath&&candidatePath&&output&&/^[a-f0-9]{40}$/.test(baselineSha)&&/^[a-f0-9]{40}$/.test(candidateSha)&&baselineSha!==candidateSha);
const baseline=JSON.parse(fs.readFileSync(baselinePath,'utf8')),candidate=JSON.parse(fs.readFileSync(candidatePath,'utf8'));
assert.equal(baseline.synthetic,true);assert.equal(candidate.synthetic,true);
assert.equal(baseline.remoteAckMeasured,false);assert.equal(candidate.remoteAckMeasured,false);
assert.equal(baseline.realDeviceMeasured,false);assert.equal(candidate.realDeviceMeasured,false);
assert.equal(baseline.controlledReceiptDelayMs,80);assert.equal(candidate.controlledReceiptDelayMs,80);
assert.equal(baseline.method,candidate.method,'same controlled scenario method');
const metrics={};
for(const scenario of ['local','historicalReceipt']){
 metrics[scenario]={};
 for(const stage of ['beforeDispatchMs','dispatchToObservedMs','actionToVisibleMs','preflightMs','writerTotalMs','receiptPortTotalMs','postActionReceiptWaitMs']){
  const a=baseline.metrics[scenario][stage],b=candidate.metrics[scenario][stage];
  for(const v of [a,b]){assert.equal(v.n,20);assert([v.min,v.p50,v.p95,v.max].every(x=>Number.isFinite(x)&&x>=0));assert(v.min<=v.p50&&v.p50<=v.p95&&v.p95<=v.max);}
  metrics[scenario][stage]={baseline:a,candidate:b,p50DeltaMs:b.p50-a.p50,p95DeltaMs:b.p95-a.p95};
 }
}
const report={baselineSha,candidateSha,synthetic:true,remoteAckMeasured:false,physicalDeviceMeasured:false,scenario:baseline.method,metrics,limitations:'Same runner and browser dependencies, sequential matched workloads; different version-specific bundles; no randomization, no statistical significance claim, not pre-Macro02. Signed deltas retained, including regressions. Passing report validation is not a performance acceptance decision.'};
fs.writeFileSync(output,JSON.stringify(report,null,2));
console.log('PERF09_MATCHED_CONFIRMATION_EVIDENCE',JSON.stringify(report));
