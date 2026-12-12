'use client';
import {useCallback,useRef,useState,type Dispatch,type SetStateAction} from 'react';
// Volatile presentation state only. No browser storage, remote telemetry or clinical writes.
const sessions=new Map<string,Map<string,unknown>>();
export function useCareSessionState<T>(scope:string,field:string,initial:T):[T,Dispatch<SetStateAction<T>>]{
 const [value,setValue]=useState<T>(()=>{const state=sessions.get(scope);return state?.has(field)?state.get(field) as T:initial;});
 const latest=useRef(value);
 const change=useCallback<Dispatch<SetStateAction<T>>>(update=>{
  const next=typeof update==='function'?(update as (previous:T)=>T)(latest.current):update;
  latest.current=next;let state=sessions.get(scope);if(!state){state=new Map();sessions.set(scope,state);}state.set(field,next);setValue(next);
 },[scope,field]);
 return [value,change];
}
