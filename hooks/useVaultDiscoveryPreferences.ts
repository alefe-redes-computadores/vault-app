"use client";
import {useEffect,useState} from "react";
import {DEFAULT_DISCOVERY_PREFERENCES,getVaultDiscoveryPreferences,setVaultDiscoveryPreference,discoveryPreferenceKey,VAULT_DISCOVERY_PREFERENCES_EVENT,type VaultDiscoveryPreferences} from "@/lib/notification-preferences";
export function useVaultDiscoveryPreferences(userId:string,personId:string){
 const key=discoveryPreferenceKey(userId,personId);
 const [snapshot,setSnapshot]=useState<{key:string;values:VaultDiscoveryPreferences}|null>(null);
 useEffect(()=>{
  if(!key)return;
  const refresh=()=>setSnapshot({key,values:getVaultDiscoveryPreferences(userId,personId)});
  const storage=(event:StorageEvent)=>{if(event.key===key||event.key===null)refresh();};
  refresh();window.addEventListener(VAULT_DISCOVERY_PREFERENCES_EVENT,refresh);window.addEventListener("storage",storage);
  return()=>{window.removeEventListener(VAULT_DISCOVERY_PREFERENCES_EVENT,refresh);window.removeEventListener("storage",storage);};
 },[key,userId,personId]);
 return {ready:!!key&&snapshot?.key===key,values:snapshot?.key===key?snapshot!.values:DEFAULT_DISCOVERY_PREFERENCES,change:(choice:keyof VaultDiscoveryPreferences,value:boolean)=>!!key&&snapshot?.key===key&&setVaultDiscoveryPreference(userId,personId,choice,value)};
}
