'use client';
import { isVaultNative } from "@/lib/native-runtime";
import { useEffect, useState } from 'react';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { authenticationFeedback } from "@/lib/user-operation-feedback";
import { parseVaultAuthCallback } from '@/lib/supabase/account-contract.mjs';

export function useAuthDeepLink(){
  const router=useRouter();
  const [isProcessing,setIsProcessing]=useState(false);
  const [callbackError,setCallbackError]=useState('');
  useEffect(()=>{
    if(!isVaultNative())return;
    let mounted=true;
    let previous='';
    let processing=false;
    const receive=async({url}:{url:string})=>{
      const target=parseVaultAuthCallback(url);
      // Recovery is handled globally and never by the clinical session client.
      if(!mounted||!target||target.recovery||processing||previous===url)return;
      previous=url;processing=true;setCallbackError('');setIsProcessing(true);
      try{
        await Browser.close().catch(()=>{});
        if(target.kind!=='code')throw Error();
        const {data,error}=await supabase.auth.exchangeCodeForSession(target.code,target.flowId?{flowId:target.flowId}:undefined);
        if(error||!data.session)throw Error();
        if(mounted)router.replace('/');
      }catch(error){
        if(mounted)setCallbackError(authenticationFeedback(error));
      }finally{processing=false;if(mounted)setIsProcessing(false);}
    };
    const listener=App.addListener('appUrlOpen',receive);
    void App.getLaunchUrl().then(value=>{if(value)void receive(value);}).catch(()=>{});
    return()=>{mounted=false;void listener.then(handle=>handle.remove()).catch(()=>{});};
  },[router]);
  return {isProcessing,callbackError,clearCallbackError:()=>setCallbackError('')};
}
