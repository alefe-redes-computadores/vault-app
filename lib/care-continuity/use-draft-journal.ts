'use client';
import {useCallback,useEffect,useRef,useState,type SetStateAction} from 'react';
import type {ReviewScopeR3} from '@/lib/dose-premium/review-selection-r3';
import type {CareLooseDraft} from './drafts';

type State={key:string;drafts:CareLooseDraft[];status:'loading'|'ready'|'saving'|'error';expired?:boolean};
const EMPTY:CareLooseDraft[]=[];
export function useCareDraftJournal(scope:ReviewScopeR3,today:string,ready:boolean){
 const key=JSON.stringify([scope.user_id,scope.person_id,today]),[state,setState]=useState<State>({key:'',drafts:EMPTY,status:'loading'});
 const live=useRef<{key:string;active:boolean;revision:number|null;drafts:CareLooseDraft[];tail:Promise<void>;failed:boolean}|null>(null);
 const currentKey=useRef(key);currentKey.current=key;
 const [reload,setReload]=useState(0);
 useEffect(()=>{
  if(!ready||!scope.user_id||!scope.person_id)return;
  const own={key,active:true,revision:null as number|null,drafts:[] as CareLooseDraft[],tail:Promise.resolve(),failed:false};
  live.current=own;setState({key,drafts:EMPTY,status:'loading'});
  const guard=()=>own.active&&live.current===own&&currentKey.current===key;
  void import('./draft-journal').then(api=>api.readCareDraftJournal(scope,today,guard)).then(result=>{
   if(!guard())return;own.revision=result.revision;own.drafts=result.drafts;
   setState({key,drafts:result.drafts,status:'ready',expired:result.expired});
  },()=>{if(guard()){own.failed=true;setState({key,drafts:EMPTY,status:'error'});}});
  return ()=>{own.active=false;if(live.current===own)live.current=null;};
 },[key,ready,reload]);
 const update=useCallback((change:SetStateAction<CareLooseDraft[]>)=>{
  const own=live.current;if(!own||own.key!==key||!own.active||own.failed||currentKey.current!==key)return;
  const next=typeof change==='function'?change(own.drafts):change;
  if(next===own.drafts)return;
  own.drafts=next;setState({key,drafts:next,status:'saving'});
  const guard=()=>own.active&&live.current===own&&currentKey.current===key;
  own.tail=own.tail.then(async()=>{
   if(own.failed||!guard())return;
   const api=await import('./draft-journal');
   own.revision=await api.writeCareDraftJournal(scope,today,guard,own.revision,next);
   if(guard()&&own.drafts===next)setState({key,drafts:next,status:'ready'});
  }).catch(()=>{own.failed=true;if(guard())setState({key,drafts:own.drafts,status:'error'});});
 },[key]);
 const shown=ready&&state.key===key?state:{key,drafts:EMPTY,status:'loading' as const};
 return {...shown,update,reload:()=>setReload(x=>x+1)};
}
