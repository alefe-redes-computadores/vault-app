"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, KeyRound, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { NewPasswordFields } from "@/components/auth/PasswordFields";
import { passwordAssessment, parseVaultAuthCallback, RECOVERY_INVALID, PASSWORD_UPDATED, AUTH_OFFLINE, AUTH_TECHNICAL } from "@/lib/supabase/account-contract.mjs";
import { abandonRecovery, beginRecovery, finishPasswordRecovery, pendingNativeRecovery } from "@/lib/supabase/password-recovery";
import { supabase } from "@/lib/supabase/client";
import { authenticationFeedback } from "@/lib/user-operation-feedback";
import { isVaultNative } from "@/lib/native-runtime";

type RecoveryProof = Awaited<ReturnType<typeof beginRecovery>>;
let oauthAttempt: { code: string; task: Promise<boolean> } | null = null;
// Re-read connectivity after async work; do not narrow the mutable browser property across await.
function isOffline(){return navigator.onLine===false;}
function exchangeOAuth(code: string, flowId?: string) {
  if(oauthAttempt?.code===code) return oauthAttempt.task;
  const task=(async()=>{
    const {data,error}=await supabase.auth.exchangeCodeForSession(code,flowId?{flowId}:undefined);
    return !error && !!data.session;
  })();
  oauthAttempt={code,task};
  return task;
}

export default function AuthCallbackPage(){
  const router=useRouter();
  const [proof,setProof]=useState<RecoveryProof|null>(null);
  const [readyToReset,setReadyToReset]=useState(false);
  const [error,setErrorMsg]=useState("");
  const [notice,setNotice]=useState("");
  const [password,setPassword]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const [busy,setBusy]=useState(true);
  const lock=useRef(false);
  const initialUrl=useRef<string|null>(null);
  useEffect(()=>{
    let mounted=true;
    let generation=0;
    const process=async(nativeEvent=false)=>{
      const own=++generation;
      const current=()=>mounted&&own===generation;
      if(initialUrl.current===null) initialUrl.current=window.location.href;
      const raw=initialUrl.current;
      const url=new URL(raw);
      const recovery=nativeEvent||url.searchParams.get("recovery")==="1";
      const target=parseVaultAuthCallback(raw,window.location.origin);
      // Strip credentials from browser history immediately, retaining only a non-secret screen hint.
      if(!nativeEvent) window.history.replaceState(window.history.state,"",
        url.pathname+(recovery?"?recovery=1":""));
      setBusy(true);setErrorMsg("");setNotice("");setProof(null);setReadyToReset(false);setPassword("");setConfirmation("");
      try{
        if(recovery){
          const task=isVaultNative()?pendingNativeRecovery():beginRecovery(raw);
          if(!task) throw Error(RECOVERY_INVALID);
          const result=await task;
          if(current())setProof(result);
        }else{
          // A pre-existing session is never proof of successful callback.
          if(!target||target.kind!=="code"||target.recovery||
             !await exchangeOAuth(target.code,target.flowId))throw Error(RECOVERY_INVALID);
          if(current())router.replace("/");
        }
      }catch(error){
        if(current()){if(recovery)setErrorMsg(isOffline()?AUTH_OFFLINE:RECOVERY_INVALID);else setErrorMsg(authenticationFeedback(error));}
      }finally{if(current())setBusy(false);}
    };
    const onNative=()=>{if(!lock.current)void process(true);};
    window.addEventListener("vault:recovery-link",onNative);
    void process();
    return()=>{mounted=false;window.removeEventListener("vault:recovery-link",onNative);};
  },[router]);

  const submit=async(e:React.FormEvent)=>{
    e.preventDefault();
    if(lock.current||busy||!proof||!readyToReset||!passwordAssessment(password,confirmation).valid)return;
    if(isOffline()){setErrorMsg(AUTH_OFFLINE);return;}
    if(proof.expiresAt<=Date.now()){setProof(null);setReadyToReset(false);setPassword("");setConfirmation("");setErrorMsg(RECOVERY_INVALID);return;}
    lock.current=true;setBusy(true);setErrorMsg("");
    try{
      const result=await finishPasswordRecovery(proof.owner,password);
      if(result.error){setErrorMsg(authenticationFeedback(result.error));return;}
      setProof(null);setPassword("");setConfirmation("");
      setNotice(PASSWORD_UPDATED+" "+(result.revoked?"A renovação das sessões anteriores foi revogada; tokens de acesso já emitidos podem permanecer válidos até expirar. Entre com sua nova senha.":"Não foi possível confirmar o encerramento de todas as sessões. Entre com a nova senha e revise suas sessões."));
    }catch{
      setErrorMsg(isOffline()?AUTH_OFFLINE:AUTH_TECHNICAL);
    }finally{lock.current=false;setBusy(false);}
  };
  const back=async()=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setPassword("");setConfirmation("");
    try{await abandonRecovery();}finally{router.replace("/login");}
  };
  return <main className="bg-aurora relative vault-auth-surface bg-void px-4 pt-5 pb-6">
    <section className="shadow-vault mx-auto mt-6 w-full max-w-md rounded-[28px] border border-surface-border/70 bg-surface/95 p-5 sm:p-6">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-ice/10 text-ice">
        {notice?<ShieldCheck size={24}/>:error&&!proof?<AlertCircle size={24}/>:<KeyRound size={24}/>}
      </div>
      <h1 className="font-display text-2xl font-semibold text-ink-primary">{notice?"Senha redefinida":proof?(readyToReset?"Escolha uma nova senha":"Link validado"):error?"Link não validado":"Validando seu link…"}</h1>
      {proof&&<p className="mt-2 mb-5 text-sm text-ink-muted">{readyToReset?"Use uma senha exclusiva para proteger seu acesso ao Vault. Seus perfis e dados não serão apagados.":"Você já pode escolher uma nova senha para sua conta."}</p>}
      {error&&<p role="alert" className="mt-3 rounded-xl bg-coral/10 p-3 text-sm text-coral">{error}</p>}
      {notice&&<p role="status" className="mt-3 rounded-xl bg-ice/5 p-3 text-sm text-ink-primary">{notice}</p>}
      {proof&&!readyToReset&&!busy&&<Button type="button" variant="primary" size="lg" fullWidth onClick={()=>{if(proof.expiresAt>Date.now())setReadyToReset(true);else{setProof(null);setPassword("");setConfirmation("");setErrorMsg(RECOVERY_INVALID);}}} className="mt-4">Definir nova senha</Button>}
      {proof&&readyToReset&&<form onSubmit={submit} className="mt-4 space-y-4" aria-busy={busy}>
        <NewPasswordFields password={password} confirmation={confirmation} setPassword={setPassword} setConfirmation={setConfirmation} busy={busy}/>
        <Button type="submit" variant="primary" size="lg" fullWidth disabled={busy||!passwordAssessment(password,confirmation).valid}>
          {busy?"Salvando…":"Redefinir senha"}
        </Button>
      </form>}
      {busy&&!proof&&<div role="status" className="mt-4 flex items-center gap-2 text-sm text-ink-muted"><Loader2 size={18} className="animate-spin"/>Validando a solicitação…</div>}
      {!busy&&<Button variant={notice?"primary":"secondary"} size="lg" fullWidth onClick={()=>void back()} className="mt-4">{proof?"Cancelar":notice?"Voltar ao login":"Voltar e solicitar novo link"}</Button>}
    </section>
  </main>;
}
