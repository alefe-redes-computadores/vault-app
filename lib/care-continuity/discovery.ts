'use client';
import {useEffect,useState} from 'react';
import type {ReviewScopeR3} from '@/lib/dose-premium/review-selection-r3';
import {dismissCareSuggestion,isCareSuggestionDismissed} from './review';
const CHANGE='vault:care-opportunity-dismissed';
/** Same identity and dismissal across Home and Brain. Only opaque digests
 * enter storage or browser events, never clinical signatures. */
export function useCareOpportunityDismissal(scope:ReviewScopeR3,signature:string,slot='care'){
 const key='vault:care-opportunity:v1:'+JSON.stringify([scope.user_id,scope.person_id])+(slot==='care'?'':':'+slot);
 const [identity,setIdentity]=useState<{key:string;signature:string;digest:string;dismissed:boolean}|null>(null);
 useEffect(()=>{
  if(!scope.user_id||!scope.person_id||!signature)return;
  let active=true;
  const refresh=async()=>{try{const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature));const digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');let dismissed=isCareSuggestionDismissed(scope,signature,slot);try{dismissed=dismissed||localStorage.getItem(key)===digest;}catch{}if(active)setIdentity({key,signature,digest,dismissed});}catch{if(active)setIdentity({key,signature,digest:'',dismissed:isCareSuggestionDismissed(scope,signature,slot)});}};
  const changed=(event:Event)=>{if((event as CustomEvent).detail===key)void refresh();};
  const storage=(event:StorageEvent)=>{if(event.key===key||event.key===null)void refresh();};
  void refresh();window.addEventListener(CHANGE,changed);window.addEventListener('storage',storage);
  return()=>{active=false;window.removeEventListener(CHANGE,changed);window.removeEventListener('storage',storage);};
 },[key,signature,slot,scope.user_id,scope.person_id]);
 const ready=!!scope.user_id&&!!scope.person_id&&!!signature&&identity?.key===key&&identity.signature===signature;
 const dismiss=()=>{if(!ready||!identity)return;dismissCareSuggestion(scope,signature,slot);if(identity.digest)try{localStorage.setItem(key,identity.digest);}catch{}setIdentity({...identity,dismissed:true});window.dispatchEvent(new CustomEvent(CHANGE,{detail:key}));};
 return {ready,dismissed:ready&&!!identity?.dismissed,dismiss};
}
