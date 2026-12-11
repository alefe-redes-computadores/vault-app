/** Synthetic canary only. Commercial limits are conservative preflight, not billing authority.
 * Current account-level free allowances checked 2026-12-10:
 * https://developers.cloudflare.com/r2/pricing/
 * https://developers.cloudflare.com/workers/platform/limits/
 * https://developers.cloudflare.com/observability/pricing/
 */
export const COMMERCIAL_CEILINGS=Object.freeze({
  storagePeakBytes:10_000_000_000,storageForecastByteMonths:10_000_000_000,
  classAOperations:1_000_000,classBOperations:10_000_000,
  workerRequests:100_000,observabilityIngestBytes:500_000_000,
});
export const HEADROOM=0.8;
const SNAPSHOT_MAX_MS=15*60*1000;
const WINDOW_MAX_MS=60*60*1000;
const timestamp=value=>{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value))return NaN;
  return Date.parse(value);
};
export function budgetPermits(snapshot,runId,now=Date.now()){
  if(!snapshot||snapshot.scope!=='aggregate-account'||snapshot.runId!==runId||
     snapshot.storageClass!=='Standard'||snapshot.workersPlan!=='Free')return false;
  const captured=timestamp(snapshot.capturedAt),expires=timestamp(snapshot.expiresAt),billingEnd=timestamp(snapshot.billingEndsAt);
  const dayEnd=Math.floor(now/86_400_000)*86_400_000+86_400_000;
  if(![captured,expires,billingEnd,now].every(Number.isFinite)||captured>now||expires<=now||
     expires-captured>SNAPSHOT_MAX_MS||expires>billingEnd||expires>dayEnd)return false;
  // Reserve includes worst-case staging/final, retries, cleanup and other workloads.
  // Reject stale, negative, fractional or missing aggregate metrics.
  for(const [key,ceiling] of Object.entries(COMMERCIAL_CEILINGS)){
    const current=snapshot.usage?.[key],reserve=snapshot.reserve?.[key];
    if(!Number.isSafeInteger(current)||current<0||!Number.isSafeInteger(reserve)||reserve<=0||
       current+reserve>Math.floor(ceiling*HEADROOM))return false;
  }
  return true;
}
function exactOrigins(raw){
  const parsed=JSON.parse(raw??'[]');
  if(!Array.isArray(parsed)||parsed.length>8)throw Error('invalid origins');
  return parsed.map(value=>{
    if(typeof value!=='string')throw Error('invalid origin');
    const u=new URL(value),local=u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname);
    if((u.protocol!=='https:'&&!local)||u.origin!==value||u.username||u.password)throw Error('invalid origin');
    return value;
  });
}
export function runtimePolicy(env,now=Date.now()){
  const origins=exactOrigins(env.EDGE_ORIGINS);
  const runId=env.EDGE_LAB_RUN;
  const until=timestamp(env.EDGE_CANARY_UNTIL);
  const windowOpen=typeof runId==='string'&&/^\d{1,24}$/.test(runId)&&Number.isFinite(until)&&until>now&&until-now<=WINDOW_MAX_MS;
  let snapshot=null;
  if(typeof env.EDGE_BUDGET_SNAPSHOT==='string'&&env.EDGE_BUDGET_SNAPSHOT.length<=4096){
    try{snapshot=JSON.parse(env.EDGE_BUDGET_SNAPSHOT);}catch{/* fail closed */}
  }
  const write=env.EDGE_PRIVATE_WRITE==='on'&&windowOpen&&budgetPermits(snapshot,runId,now);
  return {origins,write,catalog:env.EDGE_PUBLIC_CATALOG==='on',
    diagnostics:write&&env.EDGE_SYNTHETIC_DIAGNOSTICS==='on'};
}
