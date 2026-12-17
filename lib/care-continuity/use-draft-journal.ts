'use client';
import {useCallback,useEffect,useRef,useState,type SetStateAction} from 'react';
import type {ReviewScopeR3} from '@/lib/dose-premium/review-selection-r3';
import {applyCareLooseDraftCheckpoint,type CareLooseDraft} from './drafts';
import type {QuickDoseSessionDraft} from '@/components/saude/QuickDoseModal';
import type {DoseLog} from '@/lib/types';
import type {CareDraftCommit} from './draft-journal';

type State={key:string;drafts:CareLooseDraft[];status:'loading'|'ready'|'saving'|'error';expired?:boolean};
const EMPTY:CareLooseDraft[]=[];
export function useCareDraftJournal(scope:ReviewScopeR3,today:string,ready:boolean){
 const key=JSON.stringify([scope.user_id,scope.person_id,today]),[state,setState]=useState<State>({key:'',drafts:EMPTY,status:'loading'});
 const live=useRef<{key:string;active:boolean;revision:number|null;drafts:CareLooseDraft[];tail:Promise<void>;failed:boolean;hydrated:boolean;committing:boolean}|null>(null);
 const currentKey=useRef(key);currentKey.current=key;
 const [reload,setReload]=useState(0);
 useEffect(()=>{
  if(!ready||!scope.user_id||!scope.person_id)return;
  const own={key,active:true,revision:null as number|null,drafts:[] as CareLooseDraft[],tail:Promise.resolve(),failed:false,hydrated:false,committing:false};
  live.current=own;setState({key,drafts:EMPTY,status:'loading'});
  const guard=()=>own.active&&live.current===own&&currentKey.current===key;
  void import('./draft-journal').then(api=>api.readCareDraftJournal(scope,today,guard)).then(result=>{
   if(!guard())return;own.revision=result.revision;own.drafts=result.drafts;own.hydrated=true;
   setState({key,drafts:result.drafts,status:'ready',expired:result.expired});
  },()=>{if(guard()){own.failed=true;setState({key,drafts:EMPTY,status:'error'});}});
  return ()=>{own.active=false;if(live.current===own)live.current=null;};
 },[key,ready,reload]);
 const update=useCallback((change:SetStateAction<CareLooseDraft[]>):boolean=>{
  const own=live.current;if(!own||own.key!==key||!own.active||own.failed||!own.hydrated||own.committing||currentKey.current!==key)return false;
  const next=typeof change==='function'?change(own.drafts):change;
  if(next===own.drafts)return false;
  own.drafts=next;setState({key,drafts:next,status:'saving'});
  const guard=()=>own.active&&live.current===own&&currentKey.current===key;
  own.tail=own.tail.then(async()=>{
   if(own.failed||!guard())return;
   const api=await import('./draft-journal');
   own.revision=await api.writeCareDraftJournal(scope,today,guard,own.revision,next);
   if(guard()&&own.drafts===next)setState({key,drafts:next,status:'ready'});
  }).catch(()=>{own.failed=true;if(guard())setState({key,drafts:own.drafts,status:'error'});});
  return true;
 },[key]);
 const prepareCommit=useCallback(async(id:string,paused:QuickDoseSessionDraft):Promise<CareDraftCommit>=>{
  const own=live.current,guard=()=>!!own&&own.active&&live.current===own&&currentKey.current===key;
  const fail=()=>Error('Confira o rascunho antes de confirmar o registro.');
  if(!own||!guard()||!own.hydrated||own.failed||own.committing||paused.now||paused.day>=today)throw fail();
  update(rows=>applyCareLooseDraftCheckpoint(rows,id,paused,scope,today));
  const draft=own.drafts.find(row=>row.id===id&&row.status!=='persisted');
  if(!draft||JSON.stringify(draft.paused)!==JSON.stringify(paused))throw fail();
  own.committing=true;
  try{
   await own.tail;
   if(!guard()||own.failed||own.revision===null)throw fail();
   return {id,revision:own.revision};
  }catch(error){own.committing=false;throw error;}
 },[key,update]);
 const settleCommit=useCallback(async(id:string,record?:Readonly<DoseLog>)=>{
  const own=live.current;if(!own||own.key!==key||!own.committing)return;
  const guard=()=>own.active&&live.current===own&&currentKey.current===key;
  try{
   const api=await import('./draft-journal');
   const result=await api.readCareDraftJournal(scope,today,guard);
   if(!guard())return;
   const old=own.drafts.find(row=>row.id===id),credits=own.drafts.filter(row=>row.status==='persisted');
   if(old&&record?.id&&!result.drafts.some(row=>row.id===id)&&record.user_id===scope.user_id&&record.person_id===scope.person_id){
    credits.push({...old,status:'persisted',medicationId:record.medicamento_id,day:record.data,hour:record.horario.slice(0,5),receipt:{id:record.id,day:record.data,hour:record.horario.slice(0,5)}});
   }
   own.revision=result.revision;own.drafts=[...result.drafts,...credits];own.failed=false;
   setState({key,drafts:own.drafts,status:'ready',expired:result.expired});
  }catch{if(guard()){own.failed=true;setState({key,drafts:own.drafts,status:'error'});}}
  finally{own.committing=false;}
 },[key]);
 const shown=ready&&state.key===key?state:{key,drafts:EMPTY,status:'loading' as const};
 return {...shown,update,prepareCommit,settleCommit,reload:()=>setReload(x=>x+1)};
}
