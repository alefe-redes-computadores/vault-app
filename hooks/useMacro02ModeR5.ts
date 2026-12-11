'use client';
import {useEffect,useState} from 'react';
import {useAuth} from '@/hooks/useAuth';
import {supabase} from '@/lib/supabase/client';
import {createMacro02AuthChangeFilter} from '@/lib/dose-premium/cutover-auth-lifecycle';
import {getObservedMacro02UIMode,macro02DeviceAuthorityR5,rememberMacro02UIMode} from '@/lib/sync/macro02-device-r5';
import type {DeviceModeR5} from '@/lib/dose-premium/cutover-device-authority-r5';

// UI lifecycle only. A pending check is never a writer or a confirmed hold.
export type Macro02UIModeR5=DeviceModeR5|'checking'|'unavailable';
export function useMacro02ModeR5(enabled=true):Macro02UIModeR5{
 const {user,loading}=useAuth(),uid=user?.id;
 const [mode,setMode]=useState<{uid:string;mode:Macro02UIModeR5}|null>(null);
 useEffect(()=>{
  if(!uid||!enabled||loading){setMode(null);return;}
  let live=true,seq=0,timer:number|undefined;
  const host=macro02DeviceAuthorityR5(); // register the canonical invalidators first
  const clearTimer=()=>{if(timer!==undefined){window.clearTimeout(timer);timer=undefined;}};
  const run=(own:number,retry:boolean)=>{
   if(!live||own!==seq)return;
   void host.resolve(uid).then(r=>{
    if(live&&own===seq){rememberMacro02UIMode(uid,r.mode);setMode({uid,mode:r.mode});}
   },(error:unknown)=>{
    if(!live||own!==seq)return;
    // A rejected device marker or enrollment identity is a real integrity hold,
    // not a connectivity problem. All other rejected checks remain fail-closed.
    if(error instanceof Error&&['M02_R5_DEVICE_SCOPE','M02_ENROLLMENT_SCOPE','M02_ENROLLMENT_EPOCH'].includes(error.message)){rememberMacro02UIMode(uid,'hold');setMode({uid,mode:'hold'});return;}
    // A concurrent auth/network invalidation can abort an otherwise valid read.
    // Retry once through the same authority; never retry a resolved clinical hold.
    if(retry)timer=window.setTimeout(()=>run(own,false),250);
    else {rememberMacro02UIMode(uid,'unavailable');setMode({uid,mode:'unavailable'});}
   });
  };
  const refresh=()=>{
   const own=++seq;clearTimer();setMode({uid,mode:'checking'});
   if(document.visibilityState==='hidden')return;
   // Run outside Supabase auth callbacks and after synchronous invalidators.
   timer=window.setTimeout(()=>run(own,true),0);
  };
  const changed=createMacro02AuthChangeFilter();
  const {data:{subscription}}=supabase.auth.onAuthStateChange((e,session)=>{if(changed(e,session))refresh();});
  refresh();
  const events=['online','offline','pageshow','pagehide','vault:macro02-device'];
  for(const e of events)window.addEventListener(e,refresh);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{live=false;++seq;clearTimer();subscription.unsubscribe();for(const e of events)window.removeEventListener(e,refresh);document.removeEventListener('visibilitychange',refresh);};
 },[uid,enabled,loading]);
 if(!enabled)return 'hold';
 if(loading)return 'checking';
 if(!uid)return 'hold';
 return mode?.uid===uid?mode.mode:getObservedMacro02UIMode(uid)??'checking';
}
