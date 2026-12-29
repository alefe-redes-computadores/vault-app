import {supabase} from '@/lib/supabase/client';
import {createMacro02AuthChangeFilter} from '@/lib/dose-premium/cutover-auth-lifecycle';
import {parseMacro02Enrollment} from '@/lib/dose-premium/cutover-enrollment-authority';

type EnrollmentResult=ReturnType<typeof parseMacro02Enrollment>;
// A failed network request is not evidence that a verified device changed
// account. Only an explicit auth rejection may persist negative authority.
function authTransportUnavailable(error:unknown):boolean{
 if(!error||typeof error!=='object')return false;
 const {name,status}=error as {name?:unknown;status?:unknown};
 return name==='AuthRetryableFetchError'||status===0||status===429||(typeof status==='number'&&status>=500&&status<=599);
}
// HF03: 8s mobile deadline accounts for cold Android cellular/Wi-Fi TLS wake-up
// while still failing closed (unavailable) so local writes never hang indefinitely.
const DEADLINE_MS=8000;
function withDeadline<T>(work:PromiseLike<T>):Promise<T>{
 let timer:ReturnType<typeof setTimeout>|undefined;
 return Promise.race([Promise.resolve(work),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('M02_R5_ENROLLMENT_UNAVAILABLE')),DEADLINE_MS);})]).finally(()=>{if(timer)clearTimeout(timer);});
}
type InFlight={promise:Promise<EnrollmentResult>};
const pending=new Map<string,InFlight>();

/** PERF11/HF03: run the enrollment RPC and GoTrue getUser(jwt) concurrently on
 * the exact same pinned bearer token (1 parallel RTT instead of 2 sequential),
 * then recheck the current local session. A local session is only a request
 * identity, never an authority grant. Share only a concurrent read. */
export function readMacro02EnrollmentR5(uid:string):Promise<EnrollmentResult>{
 if(!uid)return Promise.reject(Error('M02_R5_AUTH'));
 const existing=pending.get(uid);if(existing)return existing.promise;
 let invalid=false;
 let entry:InFlight|undefined;
 const changed=createMacro02AuthChangeFilter();
 const {data:{subscription}}=supabase.auth.onAuthStateChange((e,session)=>{
  if(!changed(e,session))return;
  invalid=true;
  if(entry && pending.get(uid)===entry)pending.delete(uid);
 });
 const promise=Promise.resolve().then(async()=>{
  try{
   const before=await supabase.auth.getSession();
   const session=before.data.session,token=session?.access_token;
   if(invalid)throw Error('M02_R5_AUTH');
   if(before.error&&authTransportUnavailable(before.error))throw Error('M02_R5_ENROLLMENT_UNAVAILABLE');
   if(before.error||session?.user.id!==uid||!token)throw Error('M02_R5_AUTH');
   // Pin Authorization on this request only. Do not mutate the shared client,
   // publish the token, use a new writer, or accept another account's response.
   // PERF11/HF03: execute both remote checks concurrently (1 RTT instead of 2).
   const [rpcSettled,afterSettled]=await Promise.allSettled([
    withDeadline(supabase.rpc('vault_macro02_read_enrollment_r5').setHeader('Authorization','Bearer '+token)),
    withDeadline(supabase.auth.getUser(token)),
   ]);
   if(invalid)throw Error('M02_R5_ENROLLMENT_UNAVAILABLE');
   if(rpcSettled.status==='rejected')throw rpcSettled.reason;
   const {data,error}=rpcSettled.value;
   if(error){
    // Explicit rejection of the request-specific bearer is negative
    // authority. Generic SQL/network failures do not establish a denial.
    if(error.code==='PGRST301'||error.code==='PGRST302'||error.code==='42501')throw Error('M02_R5_AUTH');
    throw Error('M02_R5_ENROLLMENT_UNAVAILABLE');
   }
   if(afterSettled.status==='rejected')throw afterSettled.reason;
   const after=afterSettled.value;
   if(invalid)throw Error('M02_R5_ACCOUNT_CHANGED');
   if(after.error&&authTransportUnavailable(after.error))throw Error('M02_R5_ENROLLMENT_UNAVAILABLE');
   if(after.error||after.data.user?.id!==uid)throw Error('M02_R5_ACCOUNT_CHANGED');
   const current=await supabase.auth.getSession();
   if(invalid)throw Error('M02_R5_ACCOUNT_CHANGED');
   if(current.error&&authTransportUnavailable(current.error))throw Error('M02_R5_ENROLLMENT_UNAVAILABLE');
   if(current.error||current.data.session?.user.id!==uid||current.data.session?.access_token!==token)throw Error('M02_R5_ACCOUNT_CHANGED');
   return parseMacro02Enrollment(data,uid);
  }finally{
   subscription.unsubscribe();
   if(entry && pending.get(uid)===entry)pending.delete(uid);
  }
 });
 entry={promise};
 if(!invalid)pending.set(uid,entry);
 return promise;
}
