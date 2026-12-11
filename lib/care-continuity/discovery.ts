'use client';
import {useEffect,useState} from 'react';
import type {ReviewScopeR3} from '@/lib/dose-premium/review-selection-r3';
import {dismissCareSuggestion,isCareSuggestionDismissed} from './review';
/** Persist only an opaque context digest. Never persist raw clinical signatures. */
export function useCareOpportunityDismissal(scope:ReviewScopeR3,signature:string,slot='care'){
 const key='vault:care-opportunity:v1:'+JSON.stringify([scope.user_id,scope.person_id])+(slot==='care'?'':':'+slot);
 const [identity,setIdentity]=useState<{key:string;signature:string;digest:string;dismissed:boolean}|null>(null);
 useEffect(()=>{let active=true;void(async()=>{try{const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(signature));const digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');let dismissed=isCareSuggestionDismissed(scope,signature,slot);try{dismissed= dismissed||localStorage.getItem(key)===digest;}catch{}if(active)setIdentity({key,signature,digest,dismissed});}catch{if(active)setIdentity({key,signature,digest:'',dismissed:isCareSuggestionDismissed(scope,signature,slot)});}})();return()=>{active=false;};},[key,signature]);
 const dismiss=()=>{dismissCareSuggestion(scope,signature,slot);if(identity?.key===key&&identity.signature===signature){if(identity.digest)try{localStorage.setItem(key,identity.digest);}catch{}setIdentity({...identity,dismissed:true});}};
 return {ready:identity?.key===key&&identity.signature===signature,dismissed:identity?.key===key&&identity.signature===signature&&identity.dismissed,dismiss};
}
