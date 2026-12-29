"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {usePathname,useSearchParams} from "next/navigation";
import {useLiveQuery} from "dexie-react-hooks";
import {db} from "@/lib/db";
import {useSharedBrainLedger,useSharedHealthIntelligence} from "@/contexts/HealthIntelligenceContext";
import {clinicalTimelineEventDetail} from "@/lib/health-intelligence/clinical-timeline-projection";
import {clinicalTimelineTimeLabel} from "@/lib/health-intelligence/clinical-temporal-evidence";
import {VaultBrainCommand,type VaultSearchContinuation} from "@/components/health-intelligence/VaultBrainCommand";
import {vaultSearchScopeForRoute,type VaultSearchScope,type VaultBrainCommandData} from "@/lib/health-intelligence/vault-brain-commands";
import {VAULT_CONTEXT_SEARCH_EVENT,type VaultContextSearchRequest} from "@/lib/navigation/vault-context-search";
import {safeReturnTarget} from "@/lib/navigation/return-context";
import {documentedMedicationSearchTermsSTB} from "@/lib/health/medication-reference-fit-stb";

type Session={key:string;id:number;origin:string;initialScope:VaultSearchScope;initial:VaultSearchContinuation;trigger:HTMLElement|null;originScroll:number;applyLocal?:(query:string)=>void};
type Receipt=Session&{at:number;destination:string};
const empty={medications:[],documents:[],treatments:[],appointments:[],exams:[],renewals:[]} as const;

/** One application-level host. Reads are lazy, scoped and observational;
 * query/return state stays only in memory, never in IndexedDB, storage or URL. */
type HostProps={userId:string;personId:string|null|undefined;personLabel?:string};
export function ContextualSearchHost(props:HostProps){
 // A real ownership change is a legitimate remount. Even A→B→A cannot
 // recover a prior subscription or search receipt from the old lifetime.
 return <ScopedSearchHost key={JSON.stringify([props.userId,props.personId])} {...props}/>;
}
function ScopedSearchHost({userId,personId,personLabel}:HostProps){
 const pathname=usePathname(),params=useSearchParams(),ledger=useSharedBrainLedger(),health=useSharedHealthIntelligence();
 const route=pathname+(params.toString()?"?"+params.toString():"");
 const key=personId?JSON.stringify([userId,personId]):"";
 const [session,setSession]=useState<Session|null>(null);
 // LF01/LF02: lazy subscription is shared by all search sessions in this
 // authorized lifetime; Dexie observes actual writes even between openings.
 const [observing,setObserving]=useState(false);
 const [readAttempt,setReadAttempt]=useState(0);
 const readFailed=useRef(false);
 const beginRead=()=>{setObserving(true);if(readFailed.current){readFailed.current=false;setReadAttempt(n=>n+1);}};
 const active=session?.key===key&&Boolean(key)?session:null;
 const seq=useRef(0),receipt=useRef<Receipt|null>(null);
 const currentRef=useRef({key,active});currentRef.current={key,active};
 useEffect(()=>{
  const open=(event:Event)=>{
   if(!currentRef.current.key)return;
   const request=(event as CustomEvent<VaultContextSearchRequest>).detail;
   if(!request||typeof request.query!=="string")return;
   const origin=safeReturnTarget(window.location.pathname+window.location.search+window.location.hash,"");
   const initialScope=vaultSearchScopeForRoute(origin);
   if(!origin||!initialScope)return;
   // A form's search remains a local picker; it is not a global navigation trigger.
   if(/\/(?:novo|nova|editar)(?:\/|$)/.test(origin.split(/[?#]/,1)[0]))return;
   event.preventDefault();
   if(currentRef.current.active)return;
   receipt.current=null;
   beginRead();
   setSession({key:currentRef.current.key,id:++seq.current,origin,initialScope,initial:{query:request.query.slice(0,160),expanded:false,filter:0,contextFilter:0,resultScroll:0},trigger:request.trigger instanceof HTMLElement?request.trigger:null,originScroll:window.scrollY,applyLocal:typeof request.applyLocal==="function"?request.applyLocal:undefined});
  };
  window.addEventListener(VAULT_CONTEXT_SEARCH_EVENT,open);
  return()=>window.removeEventListener(VAULT_CONTEXT_SEARCH_EVENT,open);
 },[]);
 useEffect(()=>{
  const restore=()=>{
   const prior=receipt.current;if(!prior)return;
   if(prior.key!==key||Date.now()-prior.at>30*60*1000){receipt.current=null;return;}
   const here=safeReturnTarget(window.location.pathname+window.location.search+window.location.hash,"");
   // More's native "Voltar para Mais" returns to the same index anchor.
   const sameMoreIndex=(prior.origin==="/mais"||prior.origin==="/mais#mais-workspace")&&(here==="/mais"||here==="/mais#mais-workspace");
   if(here!==prior.origin&&!sameMoreIndex)return;
   receipt.current=null;
   beginRead();
   setSession({...prior,id:++seq.current,applyLocal:undefined});
   requestAnimationFrame(()=>requestAnimationFrame(()=>window.scrollTo({top:prior.originScroll,behavior:"instant"})));
  };
  restore();window.addEventListener("popstate",restore);window.addEventListener("hashchange",restore);
  return()=>{window.removeEventListener("popstate",restore);window.removeEventListener("hashchange",restore);};
 },[route,key]);
 const rows=useLiveQuery(async()=>{
  if(!observing||!userId||!personId)return null;
  try{
   const scoped=[userId,personId];
   const [medications,documents,treatments,appointments,exams,renewals,withdrawals,surgeries,doctors,pharmacies,hospitals,careLocations,supplyProcesses,healthRecords,conditions]=await Promise.all([
    db.medicamentos.where("[user_id+person_id]").equals(scoped).toArray(),
    db.documents.where("[user_id+person_id]").equals(scoped).toArray(),
    db.tratamentos.where("[user_id+person_id]").equals(scoped).toArray(),
    db.consultas.where("[user_id+person_id]").equals(scoped).toArray(),
    db.exames.where("[user_id+person_id]").equals(scoped).toArray(),
    db.renovacoes.where("[user_id+person_id]").equals(scoped).toArray(),
    db.retiradas.where("[user_id+person_id]").equals(scoped).toArray(),
    db.cirurgias.where("[user_id+person_id]").equals(scoped).toArray(),
    db.medicos.where("user_id").equals(userId).toArray(),
    db.farmacias.where("user_id").equals(userId).toArray(),
    db.hospitais.where("user_id").equals(userId).toArray(),
    db.locais.where("user_id").equals(userId).toArray(),
    db.fornecimentos.where("[user_id+person_id]").equals(scoped).toArray(),
    db.registros_saude.where("[user_id+person_id]").equals(scoped).toArray(),
    db.cids.where("[user_id+person_id]").equals(scoped).toArray(),
   ]);
   const data:VaultBrainCommandData={userId,personId,medications,documents,treatments,appointments,exams,renewals,withdrawals,surgeries,doctors,pharmacies,hospitals,careLocations,supplyProcesses,healthRecords,conditions,documentedMedicationTerms:Object.fromEntries(medications.filter(m=>m.id&&m.user_id===userId&&m.person_id===personId).map(m=>[m.id!,documentedMedicationSearchTermsSTB(m)]))};
   return {key,attempt:readAttempt,data,error:false};
  }catch{return {key,attempt:readAttempt,data:null,error:true};}
 },[observing,key,userId,personId,readAttempt]);
 const currentRows=observing&&rows?.key===key&&rows.attempt===readAttempt?rows:null;
 readFailed.current=Boolean(currentRows?.error);
 // The existing Brain snapshot is the timeline authority. Index only real scoped
 // dose rows, never reconstruct slots, infer timestamps, or promote a fallback ID.
 const timelineDoses=useMemo<NonNullable<VaultBrainCommandData["timelineDoses"]>>(()=>{
  const context=health.context;
  if(!active||!personId||context?.userId!==userId||context.personId!==personId)return [];
  const ids=new Map(context.doseLogs.filter(row=>row.id&&row.user_id===userId&&row.person_id===personId).map(row=>["dose:"+row.id,row]));
  const names=new Map(context.medicamentos.filter(row=>row.id&&row.user_id===userId&&row.person_id===personId).map(row=>[row.id,row.nome]));
  return (health.brainV4?.timeline??[]).flatMap(event=>{
   const row=ids.get(event.id);
   if(event.type!=="dose"||event.personId!==personId||!row||event.entityId!==row.medicamento_id)return [];
   const historic=typeof event.facts.medicamentoNoRegistro==="string"?event.facts.medicamentoNoRegistro:"";
   const current=names.get(row.medicamento_id)||"";
   const name=historic||current;
   const description=clinicalTimelineEventDetail(event);
   const time=clinicalTimelineTimeLabel(event);
   return [{user_id:userId,person_id:personId,eventId:event.id,medicationId:row.medicamento_id,date:event.date,title:name?event.label+" · "+name:event.label,detail:[description,event.date,time,!historic&&current?"Nome do cadastro atual":""].filter(Boolean).join(" · "),terms:[historic,current,event.label,description,event.date,time]}];
  });
 },[Boolean(active),userId,personId,health.context,health.brainV4?.timeline]);
 const data=useMemo<VaultBrainCommandData>(()=>({
  ...(currentRows?.data??empty),userId,personId,timelineDoses,
  brainObservations:ledger.scopeKey===key?ledger.records.filter(a=>a.person_id===personId).map(a=>({user_id:userId,person_id:a.person_id,insight_id:a.insight_id,alertKey:a.key,episode:a.episode??1,title:a.snapshot.titulo,detail:a.snapshot.mensagem,category:a.snapshot.categoria})):[],
 }),[currentRows,key,userId,personId,ledger.scopeKey,ledger.records,timelineDoses]);
 if(!active)return null;
 return <VaultBrainCommand key={active.id} data={data} session={{origin:active.origin,initialScope:active.initialScope,personLabel,initial:active.initial,loading:!currentRows||health.isLoading,loadError:Boolean(currentRows?.error||health.error),
  onApplyLocal:active.applyLocal?(query)=>{if(currentRef.current.key!==active.key)return;active.applyLocal?.(query);receipt.current=null;setSession(null);}:undefined,
  onClose:()=>{receipt.current=null;setSession(null);requestAnimationFrame(()=>{if(active.trigger?.isConnected)active.trigger.focus({preventScroll:true});});},
  onNavigate:(href,initial)=>{
   const destination=safeReturnTarget(href,"");
   if(destination&&destination!==active.origin)receipt.current={...active,applyLocal:undefined,trigger:null,initial,destination,at:Date.now()};
   else receipt.current=null;
   setSession(null);
  }}}/>;
}
