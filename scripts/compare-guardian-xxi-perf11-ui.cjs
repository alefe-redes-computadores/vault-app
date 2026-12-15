'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const [a,b,out,baseSha,candidateSha]=process.argv.slice(2);
const baseline=JSON.parse(fs.readFileSync(a,'utf8')),candidate=JSON.parse(fs.readFileSync(b,'utf8'));
assert.equal(baseline.source,baseSha);assert.equal(candidate.source,candidateSha);
for(const result of [baseline,candidate]){
 assert.equal(result.synthetic,true);assert.equal(result.realAuthoritySource,true);assert.equal(result.results.length,60);assert.equal(result.cells.length,6);
 for(const delay of [0,30,80])for(const count of [1,3]){
  const rows=result.results.filter(x=>x.delay===delay&&x.count===count);assert.equal(rows.length,10);
  assert(rows.every(x=>Number.isFinite(x.ms)&&x.ms>=0&&Number.isInteger(x.authCalls)&&(result.localFirstSource?x.authCalls===0:x.authCalls>0)));
 }
}
const cells=baseline.cells.map(old=>{
 const next=candidate.cells.find(x=>x.delay===old.delay&&x.count===old.count);assert(next);
 return {delay:old.delay,count:old.count,baseline:old,candidate:next,p50RecoveryPercent:100*(old.p50-next.p50)/old.p50,p95RecoveryPercent:100*(old.p95-next.p95)/old.p95};
});
const target=cells.filter(x=>x.delay===80),failures=[];
for(const x of target){
 const calls=x.count===1?[3,candidate.localFirstSource?0:2]:[12,candidate.localFirstSource?0:2],minimum=x.count===1?15:65;
 if(JSON.stringify(x.baseline.authCalls)!==JSON.stringify([calls[0]])||JSON.stringify(x.candidate.authCalls)!==JSON.stringify([calls[1]]))failures.push({count:x.count,reason:'unexpected real-source authority call count'});
 if(x.p50RecoveryPercent<minimum||x.p95RecoveryPercent<minimum)failures.push({count:x.count,reason:'insufficient click-to-visible P50/P95 recovery',minimum});
}
const report={baseSha,candidateSha,synthetic:true,actualAuthorityCode:true,physicalAndroid:false,remoteAck:false,localFirstSource:candidate.localFirstSource===true,method:'identical Chromium harness, source-pinned app, warmed count receipt, simulated server round trips; retain all six paired cells',cells,failures};
fs.writeFileSync(out,JSON.stringify(report,null,2));console.log('PERF11_UI_PAIRED='+JSON.stringify(report));assert.equal(failures.length,0,'PERF11 actual authority browser latency gate');
