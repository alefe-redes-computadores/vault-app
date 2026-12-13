'use client';
import {useCallback,useState} from "react";
import {useSyncQueue} from "@/hooks/useSyncQueue";
import {useVaultSyncRuntime} from "@/lib/sync/runtime-status";
import {runManualVaultSync} from "@/lib/sync/manual-sync";
import {runVaultPullSingleFlight} from "@/lib/sync/coordinator";
import {pullAllData} from "@/lib/sync/pull";
import {getPullFailureMessage,getPullDiagnostics} from "@/lib/sync/diagnostics";
import {getLocalFirstAuthUser} from "@/lib/supabase/local-auth";
import {Macro02ActiveDeviceVerificationR5} from "@/components/saude/Macro02ActiveDeviceVerificationR5";
/** Use the existing coordinator in place, without navigating away or
 * persisting a selected prescription file in a new store. */
export function Macro02InlineRecoveryR5({uid}:{uid:string}){
 const {processQueue,isOnline,isProcessing}=useSyncQueue(),runtime=useVaultSyncRuntime();
 const [running,setRunning]=useState(false);
 const busy=running||isProcessing||["pulling","pushing","background"].includes(runtime.phase);
 const synchronize=useCallback(async()=>{if(busy||!isOnline)return false;setRunning(true);try{
  const current=await getLocalFirstAuthUser();if(current.error||current.data.user?.id!==uid)return false;
  const result=await runManualVaultSync({ownerId:uid,pull:()=>pullAllData(uid),coordinatePull:task=>runVaultPullSingleFlight(uid,task,true),push:processQueue,pullIssue:getPullFailureMessage});
  const after=await getLocalFirstAuthUser();
  return !after.error&&after.data.user?.id===uid&&result.phase==="synced"&&!result.error&&result.queue.remaining===0&&result.queue.permanentlyFailed===0&&!getPullDiagnostics().tables.some(t=>!t.ok);
 }catch{return false;}finally{setRunning(false);}},[uid,busy,isOnline,processQueue]);
 return <Macro02ActiveDeviceVerificationR5 uid={uid} synchronize={synchronize} syncBusy={busy}/>;
}
