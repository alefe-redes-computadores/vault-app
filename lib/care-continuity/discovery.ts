'use client';
import {useEffect,useState} from 'react';
import type {ReviewScopeR3} from '@/lib/dose-premium/review-selection-r3';
import {dismissCareSuggestion,isCareSuggestionDismissed} from './review';
const CHANGE='vault:care-opportunity-dismissed';
type DismissalItem={id:string;signature:string};
type DismissalIdentity={id:string;key:string;signature:string;digest:string;dismissed:boolean};
const storageKey=(scope:ReviewScopeR3,slot:string)=>'vault:care-opportunity:v1:'+JSON.stringify([scope.user_id,scope.person_id])+(slot==='care'?'':':'+slot);
/** One scoped subscription for the current candidate set. Only opaque digests
 * enter storage/events; readiness must precede ranking and limiting. */
export function useCareOpportunityDismissals(scope:ReviewScopeR3,items:readonly DismissalItem[]){
 const signature=JSON.stringify([scope.user_id,scope.person_id,items.map(item=>[item.id,item.signature])]);
 const [state,setState]=useState<{signature:string;rows:DismissalIdentity[]}|null>(null);
 useEffect(()=>{
  if(!scope.user_id||!scope.person_id||!items.length)return;
  let active=true,sequence=0;
  const keys=new Set(items.map(item=>storageKey(scope,item.id)));
  const refresh=async()=>{
   const own=++sequence;
   const rows=await Promise.all(items.map(async item=>{
    const key=storageKey(scope,item.id);let digest='';
    try{const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(item.signature));digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');}catch{}
    let dismissed=isCareSuggestionDismissed(scope,item.signature,item.id);
    if(digest)try{dismissed=dismissed||localStorage.getItem(key)===digest;}catch{}
    return {id:item.id,key,signature:item.signature,digest,dismissed};
   }));
   if(active&&own===sequence)setState({signature,rows});
  };
  const changed=(event:Event)=>{if(keys.has((event as CustomEvent).detail))void refresh();};
  const storage=(event:StorageEvent)=>{if(event.key===null||keys.has(event.key))void refresh();};
  void refresh();window.addEventListener(CHANGE,changed);window.addEventListener('storage',storage);
  return()=>{active=false;++sequence;window.removeEventListener(CHANGE,changed);window.removeEventListener('storage',storage);};
 },[signature,scope.user_id,scope.person_id]);
 const ready=!!scope.user_id&&!!scope.person_id&&(items.length===0||state?.signature===signature);
 const rows=ready&&items.length&&state?.signature===signature?state.rows:[];
 const dismiss=(id:string)=>{
  const row=rows.find(item=>item.id===id);if(!row)return;
  dismissCareSuggestion(scope,row.signature,row.id);
  if(row.digest)try{localStorage.setItem(row.key,row.digest);}catch{}
  setState(current=>current?.signature===signature?{signature,rows:current.rows.map(item=>item.id===id?{...item,dismissed:true}:item)}:current);
  window.dispatchEvent(new CustomEvent(CHANGE,{detail:row.key}));
 };
 return {ready,dismissed:new Set(rows.filter(row=>row.dismissed).map(row=>row.id)),dismiss};
}
/** Same material identity, slot and storage format for single-card consumers. */
export function useCareOpportunityDismissal(scope:ReviewScopeR3,signature:string,slot='care'){
 const state=useCareOpportunityDismissals(scope,signature?[{id:slot,signature}]:[]);
 const ready=!!signature&&state.ready;
 return {ready,dismissed:ready&&state.dismissed.has(slot),dismiss:()=>state.dismiss(slot)};
}
