"use client";
import {useEffect} from "react";
import {LocalNotifications} from "@capacitor/local-notifications";
import {isVaultNative} from "@/lib/native-runtime";
import {observeInboxNative} from "@/lib/notification-inbox/native";
/** Actual receive callback only. Cold-start taps also pass through Providers. */
export function NotificationInboxObserver(){
 useEffect(()=>{
  if(!isVaultNative())return;
  let active=true;
  const subscription=LocalNotifications.addListener("localNotificationReceived",event=>{if(active)void observeInboxNative(event.extra);});
  return()=>{active=false;void subscription.then(handle=>handle.remove()).catch(()=>undefined);};
 },[]);
 return null;
}
