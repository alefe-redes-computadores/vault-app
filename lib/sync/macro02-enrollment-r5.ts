import {supabase} from '@/lib/supabase/client';
import {createMacro02AuthChangeFilter} from '@/lib/dose-premium/cutover-auth-lifecycle';
import {parseMacro02Enrollment} from '@/lib/dose-premium/cutover-enrollment-authority';

type EnrollmentResult=ReturnType<typeof parseMacro02Enrollment>;
type InFlight={promise:Promise<EnrollmentResult>};
const pending=new Map<string,InFlight>();

/** PERF11: two sequential server checks, not three. The enrollment RPC is
 * itself authenticated by PostgREST and resolves auth.uid() under the server
 * fence. Bind it to the exact current token, THEN validate that same token
 * against GoTrue getUser(jwt), and recheck the current local session. A local
 * session is only a request identity, never an authority grant.
 * Share only a concurrent read; never cache completed permission. */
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
   if(invalid||before.error||session?.user.id!==uid||!token)throw Error('M02_R5_AUTH');
   // Pin Authorization on this request only. Do not mutate the shared client,
   // publish the token, use a new writer, or accept another account's response.
   const {data,error}=await supabase.rpc('vault_macro02_read_enrollment_r5').setHeader('Authorization','Bearer '+token);
   if(invalid||error)throw Error('M02_R5_ENROLLMENT_UNAVAILABLE');
   const after=await supabase.auth.getUser(token);
   if(invalid||after.error||after.data.user?.id!==uid)throw Error('M02_R5_ACCOUNT_CHANGED');
   const current=await supabase.auth.getSession();
   if(invalid||current.error||current.data.session?.user.id!==uid||current.data.session?.access_token!==token)throw Error('M02_R5_ACCOUNT_CHANGED');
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
