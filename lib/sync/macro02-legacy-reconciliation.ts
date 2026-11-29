import {validPreservedLegacyCatalogEnvelope,legacyCatalogPreservationReason} from '@/lib/medication-catalog/legacy-recovery';
import {supabase} from '@/lib/supabase/client';
import {readMacro02EnrollmentR5} from './macro02-enrollment-r5';
import {readStableMacro02Remote,assertMacro02PreflightAccount} from './macro02-preflight';
import {readAuthenticatedLegacyHistory} from './macro02-legacy-history';
import {planLegacyEvidenceReconciliation,sameLegacyRemotePostimage} from '@/lib/dose-premium/cutover-legacy-reconcile';
import {readMacro02ExactRecoveryImage,normalizeMacro02LocalForComparison,normalizeMacro02RemoteForComparison} from '@/lib/dose-premium/cutover-storage-codec';
import {previewMacro02UnfencedComparison} from '@/lib/dose-premium/cutover-projection-lab';
import {Macro02PreflightError} from '@/lib/dose-premium/cutover-preflight-diagnostic';
const blocked=(category:string):never=>{throw new Macro02PreflightError([{table:'GLOBAL',category,count:1}]);};
/** Only the fresh, explicitly consented Legacy preparation invokes this
 * separate writer. Its outcome is not readiness: the original read-only
 * preflight, exact private copy and held R3 recovery remain mandatory. */
export async function reconcileMacro02LegacyBeforePreparation(uid:string,bytes:string,guard:()=>void,recapture:()=>Promise<{bytes:string;sha256:string}>):Promise<void>{
 const raw=readMacro02ExactRecoveryImage(JSON.parse(bytes),uid),local=normalizeMacro02LocalForComparison(raw);
 const remote=await readStableMacro02Remote(uid,guard);
 const saved=await readAuthenticatedLegacyHistory(uid,local,guard);
 const plan=planLegacyEvidenceReconciliation(raw,remote,saved,validPreservedLegacyCatalogEnvelope,legacyCatalogPreservationReason);guard();
 // Keep all unresolved material conflicts for the ordinary read-only
 // diagnostic; do not execute a partial "safe-looking" repair batch.
 if(!plan.admitted){
  const d=plan.diagnostics;
  throw new Macro02PreflightError([...Object.entries(d.rejectionCounts).map(([category,count])=>({table:'GLOBAL',category,count})),
   ...plan.preview.blockers.map(category=>({table:'GLOBAL',category,count:1})),...plan.preview.differences,
   {table:'medicamentos',category:'CATALOG_PROPOSED',count:d.proposed.catalog},{table:'renovacoes',category:'DOCUMENT_PROPOSED',count:d.proposed.document},{table:'doseLogs',category:'DOSE_PROPOSED',count:d.proposed.dose},{table:'GLOBAL',category:'HISTORY_QUALIFIED',count:d.qualifiedHistory}]);
 }
 if(!plan.items.length)return;
 if((await recapture()).bytes!==bytes)blocked('LOCAL_CHANGED');guard();
 await assertMacro02PreflightAccount(uid,guard);
 const enrollment=await readMacro02EnrollmentR5(uid);guard();
 if(enrollment.state!=='legacy')blocked('AUTH_CHANGED');
 // SQL independently serializes with the existing fence and checks
 // the complete remote preimage for each item; no dose/stock/doc write.
 const {data,error}=await supabase.rpc('vault_macro02_reconcile_legacy_r8',{p_items:plan.items});guard();
 if(error||!data||data.format!=='macro02-legacy-reconcile-r8'||data.account_id!==uid||data.count!==plan.items.length||data.allows_activation!==false||data.allows_ack!==false||data.allows_replay!==false)blocked('LEGACY_RECONCILE_UNCONFIRMED');
 const after=await readStableMacro02Remote(uid,guard);
 if(!sameLegacyRemotePostimage(after,plan.expectedRemote))blocked('REMOTE_CHANGED');
 const history=await readAuthenticatedLegacyHistory(uid,local,guard);
 const preview=previewMacro02UnfencedComparison(normalizeMacro02RemoteForComparison({rows:after}).rows,local,undefined,history);
 if(preview.blockers.length)blocked('LEGACY_RECONCILE_UNCONFIRMED');
 if((await recapture()).bytes!==bytes)blocked('LOCAL_CHANGED');guard();
}
