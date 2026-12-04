"use client";
import {useEffect,useState} from "react";
import {useLiveQuery} from "dexie-react-hooks";
import {db} from "@/lib/db";
import {HOME_DEFAULT, HOME_USE_EVENT, mergeHomeContextPreferences, readHomeUse, type HomeUse} from "@/lib/home/context-preferences";
export function useHomeContextPreference(userId:string,personId:string,today:string){
  const scope=JSON.stringify([userId,personId]);
  const stored=useLiveQuery(async()=>{
    const p=userId&&personId?await db.persons.get(personId):null;
    if(!p||p.user_id!==userId)return {scope,allowed:false,choice:HOME_DEFAULT};
    const rows=await db.settings.where("user_id").equals(userId).toArray();
    return {scope,allowed:true,choice:mergeHomeContextPreferences(rows,userId).find(row=>row.person_id===personId)??HOME_DEFAULT};
  },[userId,personId,scope]);
  const [learning,setLearning]=useState<{scope:string;day:string;usage:HomeUse}|null>(null);
  useEffect(()=>{
    const load=()=>setLearning({scope,day:today,usage:readHomeUse(userId,personId,today)});
    load();window.addEventListener(HOME_USE_EVENT,load);window.addEventListener("storage",load);
    return()=>{window.removeEventListener(HOME_USE_EVENT,load);window.removeEventListener("storage",load)};
  },[userId,personId,today,scope]);
  const allowed=stored?.scope===scope&&stored.allowed;
  return {allowed,choice:allowed?stored.choice:HOME_DEFAULT,usage:allowed&&learning?.scope===scope&&learning.day===today?learning.usage:{},ready:stored?.scope===scope};
}
