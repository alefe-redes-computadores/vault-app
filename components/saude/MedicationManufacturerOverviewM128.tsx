"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Factory, History, PackagePlus, ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { medicamentosRepository } from "@/lib/repositories/medicamentos";
import { operationFeedback } from "@/lib/user-operation-feedback";
import {projectManufacturerContinuity} from "@/lib/medications/manufacturer-continuity";
import {buildPharmaLensReportV7} from "@/lib/health-intelligence/pharmalens-v7";
import {readManufacturerTransitionM129} from "@/lib/medications/manufacturer-transition-m129";
import {useLocalDay} from "@/hooks/useLocalDay";
import { readManufacturerMetadata } from "@/lib/medications/manufacturer-experience";
import { ManufacturerBadge } from "@/components/saude/ManufacturerBadge";

/**
 * M128: leitura de aquisições reais, restrita a conta, pessoa e medicamento.
 * Preferência é uma declaração pessoal sincronizada e nunca uma afirmação clínica
 * ou alteração retroativa de fabricante/lote de um evento histórico.
 */
export function MedicationManufacturerOverviewM128({ medicationId, userId, personId, showPreference=true }: {
  medicationId: string;
  userId: string;
  personId: string;
  showPreference?:boolean;
}) {
  const todayISO=useLocalDay();
  const scope=JSON.stringify([userId,personId,medicationId]);
  const snapshot=useLiveQuery(async()=>{
    if(!medicationId||!personId||!userId)return {scope,facts:null,events:[],canonical:undefined,synced:false};
    const med=await db.medicamentos.get(medicationId);
    if(!med||med.user_id!==userId||med.person_id!==personId)return {scope,facts:null,events:[],canonical:undefined,synced:false};
    const rows=await db.renovacoes.where("medicamento_id").equals(medicationId).toArray();
    const owned=rows.filter(row=>row.user_id === userId && row.person_id === personId);
    const facts=projectManufacturerContinuity(med,owned,todayISO);
    const report=buildPharmaLensReportV7({userId,personId,medicationId,acquisitions:facts.acquisitions,todayISO});
    const cyclesById=new Map(report.cycles.map(c=>[c.acquisitionId,c]));
    const pharmacyIds=[...new Set(facts.acquisitions.flatMap(row=>row.farmacia_id?[row.farmacia_id]:[]))];
    const pharmacies=await db.farmacias.bulkGet(pharmacyIds);
    const pharmaciesById=new Map(pharmacyIds.map((id,index)=>[id,pharmacies[index]]));
    const events=facts.acquisitions.map(row=>{
      const cycle=cyclesById.get(row.id!);
      const pharmacy=row.farmacia_id?pharmaciesById.get(row.farmacia_id):null;
      const transition=readManufacturerTransitionM129(row.observacoes,row.id);
      return {id:row.id!,manufacturer:readManufacturerMetadata(row.observacoes).manufacturer||null,date:row.data_aquisicao||null,quantity:row.quantidade??null,dosage:row.medicamento_dosagem||null,pharmacy:pharmacy?.user_id===userId?{id:pharmacy.id,name:pharmacy.nome}:null,cycle,appearance:transition?.appearanceBefore,notes:transition?.notes};
    });
    return {scope,facts,events,canonical:med.contexto_clinico_m1?.fabricante_preferido_v26,synced:med.synced===true};
  },[scope,userId,personId,medicationId,todayISO]);
  const current=snapshot?.scope===scope?snapshot:undefined;
  const events=current?.events;
  const facts=current?.facts;

  const localKey = useMemo(() => [
    "vault:m128:manufacturer-preference",
    userId, personId, medicationId,
  ].map(encodeURIComponent).join(":"), [userId, personId, medicationId]);
  const [historyLimit,setHistoryLimit]=useState(12);
  const [unverifiedLimit,setUnverifiedLimit]=useState(12);
  const [draft,setDraft]=useState("");
  const [preferred,setPreferred]=useState("");
  const [message,setMessage]=useState("");
  const [saving,setSaving]=useState(false);
  const [legacy,setLegacy]=useState<{key:string;value:string}|null>(null);
  const attempt=useRef<string|null>(null);
  const previousEffective=useRef<{key:string;value:string}|null>(null);
  const liveScope=useRef(scope);
  liveScope.current=scope;
  useEffect(()=>{
    let saved="";
    try {saved=localStorage.getItem(localKey)||"";}catch{}
    setLegacy({key:localKey,value:saved});
    setHistoryLimit(12);setUnverifiedLimit(12);setDraft("");setPreferred("");setMessage("");setSaving(false);
    attempt.current=null;
    previousEffective.current=null;
  },[localKey]);
  const canonical=current?.canonical;
  const ready=Boolean(current?.facts&&legacy?.key===localKey);
  useEffect(()=>{
    if(!ready)return;
    const effective=canonical!==undefined?(canonical??""):(legacy?.value??"");
    const prior=previousEffective.current;
    previousEffective.current={key:localKey,value:effective};
    setPreferred(effective);
    setDraft(value=>prior?.key===localKey&&value!==prior.value?value:effective);
  },[ready,localKey,canonical,legacy?.value]);
  useEffect(()=>{
    if(!ready||!showPreference||!legacy?.value)return;
    if(canonical!==undefined){
      // Never erase a conflicting historical device preference or overwrite cloud.
      if(current?.synced&&canonical===legacy.value){
        try{
          const stored=localStorage.getItem(localKey);
          if(stored===legacy.value)localStorage.removeItem(localKey);
          if(stored===legacy.value||stored===null)setLegacy({key:localKey,value:""});
        }catch{}
      }
      return;
    }
    if(attempt.current===localKey)return;
    attempt.current=localKey;
    setSaving(true);
    void medicamentosRepository.savePreferredManufacturerV26(medicationId,personId,legacy.value,true).then(()=>{
      if(liveScope.current===scope)setMessage("Preferência recuperada; aguardando sincronização.");
    }).catch(error=>{
      if(liveScope.current===scope)setMessage(operationFeedback(error,"Não foi possível sincronizar a preferência antiga"));
    }).finally(()=>{if(liveScope.current===scope)setSaving(false);});
  },[ready,showPreference,canonical,current?.synced,legacy?.value,localKey,medicationId,personId,scope]);

  const latest=events?.[0]??null;
  const starts=events?.filter(e=>e.cycle?.startedAt)??[];
  const day=(date?:string|null)=>date&&/^\d{4}-\d{2}-\d{2}$/.test(date)?date.split("-").reverse().join("/"):"Data não informada";
  const assessment={better:"Melhora percebida",same:"Sem diferença percebida",worse:"Piora percebida",unknown:"Sem avaliação"};

  async function savePreference(){
    const clean=draft.trim().replace(/\s+/g," ").slice(0,120);
    if(!ready||saving)return;
    setSaving(true);setMessage("");
    try{
      await medicamentosRepository.savePreferredManufacturerV26(medicationId,personId,clean||null);
      if(liveScope.current!==scope)return;
      setPreferred(clean);setDraft(clean);
      setMessage(clean?"Preferência salva no cadastro; aguardando sincronização.":"Preferência removida do cadastro; aguardando sincronização.");
    }catch(error){if(liveScope.current===scope)setMessage(operationFeedback(error,"Não foi possível salvar a preferência",true));}
    finally{if(liveScope.current===scope)setSaving(false);}
  }

  return (
    <section className="rounded-[28px] border border-surface-border bg-surface p-4 shadow-sm" aria-label="Fabricantes do medicamento">
      <div className="flex items-center gap-2"><Factory size={19} className="text-ice"/><h3 className="text-sm font-bold text-ink-primary">Laboratórios e fabricantes</h3></div>
      {current===undefined?<p role="status" className="mt-3 text-xs text-ink-muted">Conferindo histórico autorizado…</p>:!facts?<p className="mt-3 text-xs text-ink-muted">Histórico indisponível para esta pessoa.</p>:<>
        <div className="mt-3 space-y-2 rounded-2xl bg-surface-raised/60 p-3">
          <p className="text-xs text-ink-muted">Fabricante em uso</p>
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-primary"><Factory size={16} className="shrink-0 text-ice"/>{starts.length?"Início de uso documentado · uso atual a confirmar":"Não confirmado"}</p>
          {starts.map(e=><p key={e.id} className="text-xs text-ink-secondary">{e.manufacturer||"Não informado"} · início {day(e.cycle?.startedAt)}</p>)}
          {starts.length>1&&<p className="text-xs text-ink-muted">Podem existir estoques simultâneos; não há término presumido.</p>}
          <div className="border-t border-surface-border pt-2"><p className="text-xs text-ink-muted">Última aquisição realizada</p><div className="mt-1">{latest?.manufacturer?<ManufacturerBadge manufacturer={latest.manufacturer}/>:<p className="text-sm font-semibold">{latest?"Fabricante não informado":"Nenhuma registrada"}</p>}</div>{latest&&<p className="text-xs text-ink-muted">{day(latest.date)}</p>}</div>
          <div className="border-t border-surface-border pt-2"><p className="text-xs text-ink-muted">Identidade visual do cadastro</p>{facts.label?<ManufacturerBadge manufacturer={facts.label}/>:<p className="text-xs text-ink-muted">Não informada</p>}<p className="mt-1 text-xs text-ink-muted">A aquisição não confirma início de uso.</p></div>
        </div>
        <details className="mt-3 rounded-xl border border-surface-border/50 bg-void/20 p-3"><summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold"><History size={16} className="text-violet-300"/>Histórico de fabricantes ({events?.length??0})</summary>
          <ol className="ml-2 space-y-3 border-l border-violet-400/30 pl-4">{events?.slice(0,historyLimit).map(e=><li key={e.id} className="relative space-y-1 border-b border-surface-border/40 pb-3 last:border-0"><span aria-hidden="true" className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-surface bg-violet-300"/>
            {e.manufacturer?<ManufacturerBadge manufacturer={e.manufacturer}/>:<p className="text-sm font-semibold">Fabricante não informado</p>}
            <p className="text-xs text-ink-muted">Aquisição · {day(e.date)}{e.quantity!=null?` · quantidade ${e.quantity}`:""}{e.dosage?` · ${e.dosage}`:""}</p>
            {e.pharmacy&&<Link className="text-xs text-emerald-300" href={`/saude/farmacias/detalhes?id=${encodeURIComponent(e.pharmacy.id||"")}`}>{e.pharmacy.name}</Link>}
            <p className="text-xs text-ink-secondary">{e.cycle?.startedAt?`Início documentado: ${day(e.cycle.startedAt)} · término não informado`:"Início de uso a confirmar"}</p>
            {e.cycle?.perceivedChange&&<p className="text-xs text-violet-300">{assessment[e.cycle.perceivedChange]} · relato pessoal</p>}
            {e.notes&&<p className="break-words text-xs text-ink-muted">{e.notes}</p>}
            {e.appearance&&<p className="text-xs text-ink-muted">Ícone anterior registrado: {e.appearance.format} · {e.appearance.colors.join(" / ")}</p>}
            <Link href={`/saude/renovacao/detalhes?id=${encodeURIComponent(e.id)}`} className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-ice"><History size={14}/>Abrir aquisição e relatos</Link>
          </li>)}</ol>
          {(events?.length??0)>historyLimit&&<button type="button" onClick={()=>setHistoryLimit(n=>n+12)} className="mt-2 min-h-11 w-full rounded-xl border border-surface-border text-xs font-semibold text-ice">Mostrar mais ({(events?.length??0)-historyLimit})</button>}
          {!events?.length&&<p className="text-xs text-ink-muted">Nenhuma aquisição realizada neste histórico.</p>}
        </details>
        {facts.unverifiedAcquisitions.length>0&&<details className="mt-3 rounded-xl border border-amber-400/20 bg-void/20 p-3"><summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold"><History size={16} className="text-amber-300"/>Registros antigos a conferir ({facts.unverifiedAcquisitions.length})</summary>
          <p className="text-xs text-ink-muted">Sem data de aquisição válida. Estes registros foram preservados, mas não identificam a última aquisição realizada.</p>
          {facts.unverifiedAcquisitions.slice(0,unverifiedLimit).map(row=><Link key={row.id} href={`/saude/renovacao/detalhes?id=${encodeURIComponent(row.id!)}`} className="mt-2 flex min-h-11 items-center justify-between gap-2 rounded-xl border border-surface-border px-3 text-xs"><span>{readManufacturerMetadata(row.observacoes).manufacturer||"Fabricante não informado"}</span><span className="font-semibold text-ice">Conferir registro</span></Link>)}
          {facts.unverifiedAcquisitions.length>unverifiedLimit&&<button type="button" onClick={()=>setUnverifiedLimit(n=>n+12)} className="mt-2 min-h-11 w-full rounded-xl border border-surface-border text-xs font-semibold text-ice">Mostrar mais ({facts.unverifiedAcquisitions.length-unverifiedLimit})</button>}
        </details>}
        <Link href={`/saude/pharmalens?medicamento_id=${encodeURIComponent(medicationId)}`} className="mt-3 flex min-h-11 items-center gap-2 rounded-xl border border-violet-400/20 bg-violet-400/[.06] px-3 text-xs font-semibold text-violet-200"><ShieldCheck size={15}/>Acompanhamento contextual · relatos e períodos</Link>
      </>}
      <Link href={`/saude/renovacao/nova?medicamento_id=${encodeURIComponent(medicationId)}`} className="mt-2 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-violet-400/20 bg-surface/70 px-3 py-2 text-xs font-semibold text-violet-200"><PackagePlus size={14}/>Registrar aquisição com fabricante</Link>
      {showPreference&&<div className="mt-3 border-t border-surface-border/50 pt-3">
        <label htmlFor="vault-m128-preferred" className="block text-xs font-semibold text-ink-primary">Fabricante preferido (opcional)</label>
        <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">Preferência pessoal sincronizada pelo cadastro. Não identifica o fabricante em uso nem altera compras anteriores.</p>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input id="vault-m128-preferred" value={draft} maxLength={120} onChange={event => {setDraft(event.target.value);setMessage("");}} placeholder="Ex.: laboratório de preferência" className="min-h-11 min-w-0 flex-1 rounded-xl border border-surface-border bg-surface-raised px-3 text-sm text-ink-primary outline-none focus:border-violet-400"/>
          <button type="button" onClick={savePreference} disabled={!ready||saving||(draft.trim() === preferred&&canonical!==undefined)} className="min-h-11 rounded-xl border border-violet-400/25 bg-violet-400/10 px-4 text-xs font-bold text-violet-200 disabled:opacity-40">Salvar preferência</button>
        </div>
        {preferred && <p className="mt-2 text-xs text-ink-muted">Preferência cadastrada: <span className="font-semibold text-ink-primary">{preferred}</span></p>}
        {canonical!==undefined&&legacy?.value&&legacy.value!==canonical&&<p className="mt-2 text-xs text-amber-200">Há uma preferência antiga neste aparelho diferente da sincronizada. O valor antigo foi preservado; confira antes de alterar.</p>}
        {message && <p role="status" className="mt-2 text-xs text-violet-200">{message.endsWith("aguardando sincronização.")&&current?.synced&&canonical!==undefined&&(canonical??"")===preferred?"Preferência sincronizada.":message}</p>}
      </div>}
      <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-ink-muted"><ShieldCheck size={14} className="mt-0.5 shrink-0"/>Preferência e relatos pessoais não demonstram superioridade ou equivalência clínica entre produtos.</p>
    </section>
  );
}
