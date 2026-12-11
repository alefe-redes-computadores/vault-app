import {supabase} from '@/lib/supabase/client';
import {createMacro02AuthChangeFilter} from '@/lib/dose-premium/cutover-auth-lifecycle';
import {parseMacro02Enrollment} from '@/lib/dose-premium/cutover-enrollment-authority';

type EnrollmentResult=ReturnType<typeof parseMacro02Enrollment>;
type InFlight={promise:Promise<EnrollmentResult>};
const pending=new Map<string,InFlight>();

/** Share only an in-flight authenticated read of the same account. Never
 * reuse a completed result, cache a grant, or infer legacy from an error.
 * Each underlying read retains server authentication before and after RPC. */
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
   const before=await supabase.auth.getUser();if(invalid||before.error||before.data.user?.id!==uid)throw Error('M02_R5_AUTH');
   const {data,error}=await supabase.rpc('vault_macro02_read_enrollment_r5');if(invalid||error)throw Error('M02_R5_ENROLLMENT_UNAVAILABLE');
   const after=await supabase.auth.getUser();if(invalid||after.error||after.data.user?.id!==uid)throw Error('M02_R5_ACCOUNT_CHANGED');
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
