"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { App } from "@capacitor/app";
import { isVaultNative } from "@/lib/native-runtime";
import { parseVaultAuthCallback } from "@/lib/supabase/account-contract.mjs";
import { beginRecovery } from "@/lib/supabase/password-recovery";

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
    return ()=>{mounted=false;void listener.then(handle=>handle.remove()).catch(()=>{});};
  },[router]);
  return null;
}
