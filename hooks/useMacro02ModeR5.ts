'use client';
import {useEffect,useState} from 'react';
import {useAuth} from '@/hooks/useAuth';
import {supabase} from '@/lib/supabase/client';
import {createMacro02AuthChangeFilter} from '@/lib/dose-premium/cutover-auth-lifecycle';
import {bindMacro02Display,recoverKnownDeviceR5,getObservedMacro02UIMode,macro02DeviceAuthorityR5,rememberMacro02UIMode} from '@/lib/sync/macro02-device-r5';
import type {DeviceModeR5} from '@/lib/dose-premium/cutover-device-authority-r5';

// UI lifecycle only. A pending check is never a writer or a confirmed hold.
export type Macro02UIModeR5=DeviceModeR5|'checking'|'unavailable';
export type Macro02UIReasonR5='ready'|'local'|'checking'|'offline'|'pending'|'denied'|'new-device'|'review'|'unavailable';
export type Macro02UIStatusR5={mode:Macro02UIModeR5;reason:Macro02UIReasonR5;isolatedMedicationId?:string};
export function useMacro02ModeR5(enabled=true):Macro02UIModeR5{return useMacro02AuthorityStatusR5(enabled).mode;}
export function useMacro02AuthorityStatusR5(enabled=true):Macro02UIStatusR5{
 const {user,loading}=useAuth(),uid=user?.id;
 const [mode,setMode]=useState<({uid:string}&Macro02UIStatusR5)|null>(null);
 useEffect(()=>{
  if(!uid||!enabled||loading){setMode(null);return;}
  return subscribe(uid,setMode);
 },[uid,enabled,loading]);
 if(!enabled||!uid&&!loading)return {mode:'hold',reason:'review'};
 if(loading||!uid)return {mode:'checking',reason:'checking'};
 if(mode?.uid===uid)return {mode:mode.mode,reason:mode.reason,...(mode.isolatedMedicationId?{isolatedMedicationId:mode.isolatedMedicationId}:{})};
 return {mode:'checking',reason:'checking'};
}

type Snapshot={uid:string}&Macro02UIStatusR5;
type Listener=(value:Snapshot)=>void;
type Channel={listeners:Set<Listener>;current?:Snapshot;stop:()=>void};
const active=new Map<string,Channel>();

// Mounted consumers share a lifecycle. No completed write authorization is stored here.
function subscribe(uid:string,listener:Listener){
 let channel=active.get(uid);
 if(!channel){
  const created:Channel={listeners:new Set(),stop:()=>{}};
  channel=created;
  active.set(uid,created);
  created.stop=observe(uid,value=>{
   const prior=created.current;
   if(prior?.mode===value.mode&&prior.reason===value.reason&&prior.isolatedMedicationId===value.isolatedMedicationId)return;
   created.current=value;
   for(const receive of created.listeners)receive(value);
  });
 }
 channel.listeners.add(listener);
 if(channel.current)listener(channel.current);
 return ()=>{
  channel.listeners.delete(listener);
  if(!channel.listeners.size){channel.stop();active.delete(uid);}
 };
}

function observe(uid:string,setMode:Listener){
  let live=true,unavailable=false,queueBlocked=false,recoveredOnce=false,syncVersion=0,seq=0,timer:number|undefined;
  const host=macro02DeviceAuthorityR5(); // register the canonical invalidators first
  const clearTimer=()=>{if(timer!==undefined){window.clearTimeout(timer);timer=undefined;}};
  const run=(own:number,retry:boolean)=>{
   if(!live||own!==seq)return;
   const atStart=syncVersion;
   let remoteSettled=false,localShown=false;
   const local=host.resolveLocalPresentation?.(uid).catch(()=>false)??Promise.resolve(false);
   const showLocal=()=>{
    if(!live||own!==seq)return;
    localShown=true;
    rememberMacro02UIMode(uid,'premium');
    setMode({uid,mode:'premium',reason:'local'});
   };
   void local.then(ok=>{if(ok&&!remoteSettled)showLocal();});
   void host.resolve(uid).then(async r=>{
    remoteSettled=true;
    if(!live||own!==seq)return;
    queueBlocked=r.mode==='hold'&&'queueBlocked' in r&&r.queueBlocked===true;
    let reason:Macro02UIReasonR5=r.mode!=='hold'?'ready':queueBlocked?'pending':r.online===false?'offline':r.enrollment?.state==='hold'||r.enrollment?.state==='frozen'?'denied':'review';
    if(r.mode==='hold'){rememberMacro02UIMode(uid,'hold');if(localShown)setMode({uid,mode:'hold',reason});}
    if(r.mode==='hold'&&r.online&&r.enrollment?.state==='premium'&&!('isolated' in r&&r.isolated)){
     const outcome=await recoverKnownDeviceR5(uid,r);
     if(!live||own!==seq)return;
     queueBlocked=queueBlocked||outcome==='pending';
     if((outcome==='verified'||outcome==='recovered')&&!recoveredOnce){recoveredOnce=true;timer=window.setTimeout(()=>run(own,false),0);return;}
     if(outcome==='pending')reason='pending';
     if(outcome==='new-device')reason='new-device';
     if(outcome==='transient'){
      // Bounded retry in the existing lifecycle. A sync event never grants access.
      if(retry){timer=window.setTimeout(()=>run(own,false),250);return;}
      unavailable=true;rememberMacro02UIMode(uid,'unavailable');setMode({uid,mode:'unavailable',reason:'unavailable'});return;
     }
    }
    // An ACK may have landed between reading the outbox and resolving.
    // Every newly observed sync completion invalidates a pending snapshot,
    // including one received during a previous catch-up read. The transport
    // retry budget is separate: no polling or recheck without a new event.
    if(queueBlocked&&syncVersion!==atStart){
     queueBlocked=false;
     timer=window.setTimeout(()=>run(own,retry),0);
     return;
    }
    rememberMacro02UIMode(uid,r.mode);
    const isolatedMedicationId=r.mode==='hold'&&r.online&&'isolated' in r?r.isolated?.medicationId:undefined;
    setMode({uid,mode:r.mode,reason,...(isolatedMedicationId?{isolatedMedicationId}:{})});
   },async(error:unknown)=>{
    remoteSettled=true;
    if(!live||own!==seq)return;
    // A rejected device marker or enrollment identity is a real integrity hold,
    // not a connectivity problem. All other rejected checks remain fail-closed.
    if(error instanceof Error&&['M02_R5_DEVICE_SCOPE','M02_ENROLLMENT_SCOPE','M02_ENROLLMENT_EPOCH'].includes(error.message)){rememberMacro02UIMode(uid,'hold');setMode({uid,mode:'hold',reason:'review'});return;}
    // A concurrent auth/network invalidation can abort an otherwise valid read.
    // Retry once through the same authority; never retry a resolved clinical hold.
    const authFailure=error instanceof Error&&['M02_R5_AUTH','M02_R5_ACCOUNT_CHANGED','M02_R5_DEVICE_SESSION_CHANGED','M02_R5_DEVICE_CHANGED'].includes(error.message);
    if(authFailure){rememberMacro02UIMode(uid,'hold');setMode({uid,mode:'checking',reason:'checking'});}
    // Re-read the local fence after transport failure: a previously positive
    // projection cannot mask a denial that arrived during the remote request.
    if(!authFailure&&host.resolveLocalPresentation&&await host.resolveLocalPresentation(uid).catch(()=>false)){
     if(!live||own!==seq)return;
     unavailable=true;showLocal();
     if(retry)timer=window.setTimeout(()=>run(own,false),250);
     return;
    }
    if(!live||own!==seq)return;
    if(retry)timer=window.setTimeout(()=>run(own,false),250);
    else {unavailable=true;rememberMacro02UIMode(uid,'unavailable');setMode({uid,mode:'unavailable',reason:'unavailable'});}
   });
  };
  const refresh=()=>{
   const own=++seq;unavailable=false;queueBlocked=false;recoveredOnce=false;clearTimer();setMode({uid,mode:'checking',reason:'checking'});
   if(document.visibilityState==='hidden')return;
   // Run outside Supabase auth callbacks and after synchronous invalidators.
   timer=window.setTimeout(()=>run(own,true),0);
  };
  // Never infer permission from sync success. A completed sync may also follow a transport outage.
  const afterSync=()=>{
   syncVersion++;
   if((queueBlocked||unavailable)&&document.visibilityState==='visible')refresh();
  };
  window.addEventListener('sync:end',afterSync);
  const changed=createMacro02AuthChangeFilter();
  const {data:{subscription}}=supabase.auth.onAuthStateChange((e,session)=>{if(changed(e,session))refresh();});
  const storage=(event:StorageEvent)=>{
   if(event.key===null||event.key.startsWith('vault:macro02:r5:offline-denied:'))refresh();
  };
  window.addEventListener('storage',storage);
  refresh();
  const events=['online','offline','pageshow','pagehide','vault:macro02-device','vault:macro02-local-denial'];
  for(const e of events)window.addEventListener(e,refresh);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{live=false;window.removeEventListener('storage',storage);window.removeEventListener('sync:end',afterSync);++seq;clearTimer();subscription.unsubscribe();for(const e of events)window.removeEventListener(e,refresh);document.removeEventListener('visibilitychange',refresh);};
}

// Only presentation may survive a warm route change. Never return this to a writer.
export function useScopedMacro02Display(mode:Macro02UIModeR5,uid?:string|null,person?:string|null){
 const observed=uid&&person?getObservedMacro02UIMode(uid,person):null;
 useEffect(()=>{
  if(uid&&person&&(mode==='premium'||mode==='legacy'))bindMacro02Display(uid,person,mode);
 },[uid,person,mode]);
 return (mode==='checking'||mode==='unavailable')&&(observed==='premium'||observed==='legacy')?observed:mode;
}
