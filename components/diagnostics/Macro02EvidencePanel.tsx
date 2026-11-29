"use client";

import {useEffect,useRef,useState} from "react";
import {ClipboardCheck,ShieldCheck,Loader2} from "lucide-react";

type Props={accountId:string;active:boolean;externalConsoleActive:boolean};
const PREFIX="VAULT_M02_EVIDENCE ";
const INCOMPLETE=PREFIX+JSON.stringify({format:"VAULT-M02-2247-EVIDENCE-R1",coverage:"INCOMPLETE",reason:"INCOMPLETE",activationAuthorized:false});
function nativeAndroid(){return typeof window!=="undefined"&&window.location.origin==="https://localhost"&&(window as Window&{Capacitor?:{getPlatform?:()=>string}}).Capacitor?.getPlatform?.()==="android";}
function externalConsolePresent(){return !!document.getElementById("vault-eruda-script")||!!(window as Window&{eruda?:unknown}).eruda;}

export function Macro02EvidencePanel({accountId,active,externalConsoleActive}:Props){
 const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false),[report,setReport]=useState(""),[status,setStatus]=useState(""),[android,setAndroid]=useState(false);
 const flight=useRef<AbortController|null>(null),epoch=useRef(0);
 const context=useRef({accountId,active,externalConsoleActive});
 context.current={accountId,active,externalConsoleActive};
 useEffect(()=>{setAndroid(nativeAndroid());},[]);
 useEffect(()=>{
  const clear=()=>{epoch.current++;flight.current?.abort();flight.current=null;setConsent(false);setBusy(false);setReport("");setStatus("");};
  if(!active||externalConsoleActive)clear();
  const hidden=()=>{if(document.visibilityState!=="visible")clear()};
  document.addEventListener("visibilitychange",hidden);window.addEventListener("pagehide",clear);
  return()=>{epoch.current++;flight.current?.abort();flight.current=null;document.removeEventListener("visibilitychange",hidden);window.removeEventListener("pagehide",clear);};
 },[accountId,active,externalConsoleActive]);
 const allowed=()=>context.current.active&&!context.current.externalConsoleActive&&context.current.accountId===accountId&&nativeAndroid()&&document.visibilityState==="visible"&&!externalConsolePresent();
 async function collect(){
  if(!consent||flight.current||!allowed()){setStatus("Não foi possível iniciar a leitura segura. Mantenha o VAULT aberto, sem console avançado.");return;}
  const controller=new AbortController();flight.current=controller;const id=++epoch.current;setConsent(false);setBusy(true);setReport("");setStatus("");
  // Bound the read-only operation; no retry, session refresh or sync.
  const timer=window.setTimeout(()=>controller.abort(),120000);
  try{
   const {collectMacro02Evidence}=await import("@/lib/diagnostics/macro02-evidence/collect");
   if(!allowed()||controller.signal.aborted||epoch.current!==id)return;
   const output=await collectMacro02Evidence(accountId,controller.signal);
   if(epoch.current!==id||!allowed())return;
   const value=controller.signal.aborted?INCOMPLETE:output;
   const parsed=JSON.parse(value.slice(PREFIX.length));
   if(!value.startsWith(PREFIX)||parsed.activationAuthorized!==false||parsed.format!=="VAULT-M02-2247-EVIDENCE-R1"||!["INCOMPLETE","stable_owner_scoped_local_and_authenticated_remote_read"].includes(parsed.coverage))throw Error("invalid report");
   setReport(value);setStatus(parsed.coverage==="INCOMPLETE"?"A leitura não foi concluída. Copie o diagnóstico mesmo assim.":"Diagnóstico pronto. A conta continua no modo atual.");
  }catch{if(epoch.current===id&&allowed()){setReport(INCOMPLETE);setStatus("A leitura não foi concluída. Copie o diagnóstico mesmo assim.");}}
  finally{window.clearTimeout(timer);if(epoch.current===id){flight.current=null;setBusy(false);}}
 }
 async function copy(){
  if(!report||!allowed())return;
  const id=epoch.current;
  try{await navigator.clipboard.writeText(report);if(epoch.current===id&&allowed())setStatus("Diagnóstico copiado. Envie somente esse texto.");}
  catch{if(epoch.current===id&&allowed())setStatus("Selecione o relatório abaixo e copie o texto.");}
 }
 if(!active||!android)return null;
 return <section aria-label="Diagnóstico Central Premium" className="min-w-0 space-y-3 rounded-2xl border border-emerald-400/20 bg-surface p-4 sm:col-span-2">
  <div className="flex items-center gap-2"><ShieldCheck size={20} className="shrink-0 text-emerald-300"/><h3 className="text-sm font-semibold text-ink-primary">Diagnóstico Central Premium</h3></div>
  <p className="text-xs leading-relaxed text-ink-secondary">Confere este aparelho e a nuvem sem alterar seus dados. O relatório contém somente contagens e categorias, sem nomes, documentos ou credenciais.</p>
  {externalConsoleActive?<p role="status" className="text-xs text-amber-300">Desative o console avançado e reabra o VAULT antes da coleta.</p>:<>
   <label className="flex min-h-11 items-start gap-3 rounded-xl border border-surface-border p-3 text-xs leading-relaxed text-ink-secondary">
    <input type="checkbox" className="mt-1 size-4 shrink-0 accent-emerald-400" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>
    Autorizo uma conferência somente leitura nesta sessão.
   </label>
   <button type="button" disabled={!consent||busy} onClick={()=>void collect()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/30 px-3 py-2 text-xs font-semibold text-emerald-200 disabled:opacity-40">{busy&&<Loader2 size={16} className="animate-spin"/>}{busy?"Conferindo aparelho e nuvem…":"Gerar diagnóstico"}</button>
   {busy&&<button type="button" className="min-h-11 w-full rounded-xl border border-surface-border text-xs text-ink-secondary" onClick={()=>{epoch.current++;flight.current?.abort();flight.current=null;setBusy(false);setReport("");setStatus("Conferência cancelada.");}}>Cancelar</button>}
   {report&&<><button type="button" onClick={()=>void copy()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400/10 px-3 text-xs font-semibold text-emerald-200"><ClipboardCheck size={17}/>Copiar diagnóstico</button><details><summary className="min-h-11 cursor-pointer py-3 text-xs text-ink-secondary">Ver relatório sanitizado</summary><textarea aria-label="Relatório sanitizado" readOnly value={report} className="min-h-32 w-full rounded-xl border border-surface-border bg-transparent p-2 text-xs"/></details></>}
  </>}
  {status&&<p role="status" className="text-xs leading-relaxed text-ink-secondary">{status}</p>}
 </section>;
}
