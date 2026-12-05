"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { App } from "@capacitor/app";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { isVaultNative } from "@/lib/native-runtime";
import { parseVaultAuthCallback } from "@/lib/supabase/account-contract.mjs";
import { beginRecovery } from "@/lib/supabase/password-recovery";

type RecoveryIntentTransport = {
  consume(): Promise<{url?:string}>;
  addListener(event: "recoveryAvailable", callback: () => void): Promise<PluginListenerHandle>;
};
const NativeRecovery = registerPlugin<RecoveryIntentTransport>("VaultAuthIntent");

export function RecoveryDeepLinkBridge() {
  const router=useRouter();
  useEffect(()=>{
    if(!isVaultNative()) return;
    let mounted=true;
    let previous="";
    let previousAt=0;
    const open=({url}:{url:string})=>{
      if(!mounted || (previous===url && Date.now()-previousAt<3000)) return;
      const target=parseVaultAuthCallback(url);
      if(!target?.recovery) return;
      previous=url;previousAt=Date.now();
      // Do not put the authorization code in the router, analytics or history.
      void beginRecovery(url).catch(()=>{});
      router.replace("/auth/callback?recovery=1");
      window.dispatchEvent(new Event("vault:recovery-link"));
    };
    const listener=App.addListener("appUrlOpen",open);
    void App.getLaunchUrl().then(value=>{if(value)open(value);}).catch(()=>{});
    // MainActivity also captures recovery-only intents when appUrlOpen is absent.
    // Do not use this transport for OAuth or create another authentication authority.
    let draining=false;
    const drain=async()=>{
      if(!mounted || draining) return;
      draining=true;
      try { const value=await NativeRecovery.consume(); if(value.url) open({url:value.url}); }
      catch {} finally { draining=false; }
    };
    const android=Capacitor.getPlatform()==="android" && Capacitor.isPluginAvailable("VaultAuthIntent");
    const nativeListener=android ? NativeRecovery.addListener("recoveryAvailable",()=>{void drain();}) : null;
    const resume=android ? App.addListener("appStateChange",({isActive})=>{if(isActive) void drain();}) : null;
    // A bounded, local-only fallback while the WebView is visible also handles a missed native signal.
    const timer=android ? window.setInterval(()=>{if(document.visibilityState==="visible") void drain();},1500) : null;
    if(android) void drain();
    return ()=>{
      mounted=false;
      if(timer!==null) window.clearInterval(timer);
      for(const entry of [listener,nativeListener,resume]) if(entry) void entry.then(handle=>handle.remove()).catch(()=>{});
    };
  },[router]);
  return null;
}
