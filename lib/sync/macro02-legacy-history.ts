import {supabase} from '@/lib/supabase/client';
import type {CutoverLocal} from '@/lib/dose-premium/cutover-recovery';
import {legacyHistoryCandidateIds} from '@/lib/dose-premium/cutover-historical-evidence';
import {parseLegacyHistoryProofs} from '@/lib/dose-premium/cutover-legacy-reconcile';

const fail=(s:string):never=>{throw Error('M02_RECOVERY_HISTORY_'+s);};
export async function readAuthenticatedLegacyHistoryByIds(uid:string,ids:readonly string[],guard:()=>void){
 if(!ids.length)return [];
 const unique=[...new Set(ids)].sort();
 if(unique.length>1000)return fail('READ');
 const check=async()=>{guard();const a=await supabase.auth.getUser();guard();if(a.error||a.data.user?.id!==uid)return fail('AUTH');};
 await check();const {data,error}=await supabase.rpc('vault_macro02_read_legacy_evidence_r8',{p_ids:unique});guard();
 if(error)return fail('READ');await check();
 return parseLegacyHistoryProofs(data,uid,unique);
}
/** A historical proof never replaces a clinical row or finalizes an outbox. */
export async function readAuthenticatedLegacyHistory(uid:string,local:CutoverLocal,guard:()=>void){
 if(local.account_id!==uid)return fail('SCOPE');
 return readAuthenticatedLegacyHistoryByIds(uid,legacyHistoryCandidateIds(local),guard);
}
