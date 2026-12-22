"use client";
import {createContext,startTransition,useCallback,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {useLiveQuery} from "dexie-react-hooks";
import {db} from "@/lib/db";
import {settingsRepository} from "@/lib/repositories/settings";
import {useToast} from "@/components/ToastProvider";
import {useHapticFeedback} from "@/lib/haptics";
import {EXPERIENCE_DEFAULTS,mergeExperiencePreferences,projectExperience,readLegacyExperience,type ExperienceKey,type ExperienceValue,type ExperienceValues} from "@/lib/preferences/experience";
type ExperienceContext = {
  values:ExperienceValues; ready:boolean; busy:readonly ExperienceKey[];
  temporaryHomeComplete:boolean; revealHome:()=>void; clearHomeReveal:()=>void;
  change:<K extends ExperienceKey>(key:K,value:ExperienceValue<K>)=>Promise<void>;
};
const Context=createContext<ExperienceContext|null>(null);
/** One account-scoped Dexie subscription for the app shell. */
export function ExperiencePreferencesProvider({userId,children}:{userId:string;children:ReactNode}){
  return <ScopedPreferences key={userId} userId={userId}>{children}</ScopedPreferences>;
}
function ScopedPreferences({userId,children}:{userId:string;children:ReactNode}){
  const {showError}=useToast();
  const {trigger}=useHapticFeedback();
  const [legacy,setLegacy]=useState<ExperienceValues|null>(null);
  const [optimistic,setOptimistic]=useState<Partial<ExperienceValues>>({});
  const [temporaryHomeComplete,setTemporaryHomeComplete]=useState(false);
  const pending=useRef(new Set<ExperienceKey>());
  const lifetime=useRef<object|null>(null);
  useLayoutEffect(()=>{const token={};lifetime.current=token;return()=>{if(lifetime.current===token)lifetime.current=null;};},[]);
  const [busy,setBusy]=useState<ExperienceKey[]>([]);
  useEffect(()=>{
    try{setLegacy(readLegacyExperience(window.localStorage));}
    catch{setLegacy({...EXPERIENCE_DEFAULTS});}
  },[]);
  const scoped=useLiveQuery(async()=>{
    const rows=await db.settings.where("user_id").equals(userId).toArray();
    const choices=mergeExperiencePreferences(rows,userId);
    const sig=JSON.stringify(choices);
    return {userId,choices,sig};
  },[userId]);
  const lastChoicesRef=useRef<{userId:string;sig:string;choices:ReturnType<typeof mergeExperiencePreferences>}|null>(null);
  if(scoped?.userId===userId&&(!lastChoicesRef.current||lastChoicesRef.current.userId!==userId||lastChoicesRef.current.sig!==scoped.sig)){
    lastChoicesRef.current={userId,sig:scoped.sig,choices:scoped.choices};
  }
  const stableChoices=lastChoicesRef.current?.userId===userId?lastChoicesRef.current.choices:[];
  const ready=Boolean(legacy&&scoped?.userId===userId);
  const projected=useMemo(()=>projectExperience(stableChoices,legacy??EXPERIENCE_DEFAULTS),[stableChoices,legacy]);
  const values=useMemo(()=>({...projected,...optimistic}),[projected,optimistic]);
  const revealHome=useCallback(()=>setTemporaryHomeComplete(true),[]);
  const clearHomeReveal=useCallback(()=>setTemporaryHomeComplete(false),[]);
  const change=useCallback(async<K extends ExperienceKey>(key:K,value:ExperienceValue<K>)=>{
    const token=lifetime.current;
    const current=()=>token!==null&&lifetime.current===token;
    if(!ready||!current()||pending.current.has(key))return;
    pending.current.add(key);
    startTransition(()=>{
      setBusy([...pending.current]);
      setOptimistic(prev=>({...prev,[key]:value}));
      if(key==="home_mode")clearHomeReveal();
    });
    try{
      const changed=await settingsRepository.setExperiencePreference(userId,key,value,()=>{if(!current())throw Error('Contexto alterado.');});
      if(!current())return;
      if(changed)trigger("vibrate");
    }catch{if(current())showError("Não foi possível salvar a preferência.");}
    finally{
      pending.current.delete(key);
      if(current()){
        startTransition(()=>{
          setBusy([...pending.current]);
          setOptimistic(prev=>{
            if(!(key in prev))return prev;
            const next={...prev};delete next[key];return next;
          });
        });
      }
    }
  },[ready,userId,clearHomeReveal,trigger,showError]);
  const context=useMemo(()=>({values,ready,busy,change,temporaryHomeComplete,revealHome,clearHomeReveal}),[values,ready,busy,change,temporaryHomeComplete,revealHome,clearHomeReveal]);
  return <Context.Provider value={context}>{children}</Context.Provider>;
}
export function useExperiencePreferences(){
  const context=useContext(Context);
  if(!context)throw Error("Preferências fora do contexto da conta.");
  return context;
}
