"use client";
import { App } from "@capacitor/app";
import { isVaultNative } from "@/lib/native-runtime";
import { getLocalTodayISO } from "@/lib/health-utils";
import { createVaultForegroundHub,createVaultDayClock } from "./vault-lifecycle";

const visible=()=>document.visibilityState==="visible";
const foreground=createVaultForegroundHub({
  visible,
  listen:(event,callback)=>{
    if(event==="visibilitychange"){
      document.addEventListener(event,callback);
      return ()=>document.removeEventListener(event,callback);
    }
    window.addEventListener(event,callback);
    return ()=>window.removeEventListener(event,callback);
  },
  enqueue:callback=>queueMicrotask(callback),
  nativeActive:callback=>isVaultNative()?App.addListener("appStateChange",state=>{if(state.isActive)callback();}):undefined,
});
export const subscribeVaultForeground=foreground.subscribe;
const civilDay=createVaultDayClock({
  now:()=>new Date(),day:getLocalTodayISO,visible,
  setTimer:(callback,delay)=>window.setTimeout(callback,delay),
  clearTimer:timer=>window.clearTimeout(timer),
  subscribeForeground:subscribeVaultForeground,
});
export const subscribeVaultLocalDay=civilDay.subscribe;
