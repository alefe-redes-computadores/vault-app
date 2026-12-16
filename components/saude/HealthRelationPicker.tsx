"use client";

import { Children, isValidElement, useState, useEffect, useMemo, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Check, MapPin, Stethoscope, Store, Link2, Building2, CalendarDays, Activity, ListChecks, ShieldCheck, CheckCircle2, XCircle, CircleMinus } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/hooks/useAuth";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { buildRelationMetadata, type RelationMetadata } from "@/lib/health-profile/relation-context";
import { SelectionModal } from "@/components/SelectionModal";
import { MedicationFormatIcon } from "./MedicationFormatIcon";
import type { Medicamento } from "@/lib/types";

type Choice = { id: string; label: string; disabled?: boolean };
type Props = {
  children: ReactNode;
  renderIcon?: (id:string)=>ReactNode;
  value?: string | number;
  defaultValue?: string;
  onValueChange: (value: string) => void;
  title: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  medications?: Medicamento[];
  medication?: Medicamento;
  compact?: boolean;
  searchable?: boolean;
  kind?: "doctor" | "place" | "pharmacy" | "hospital" | "consultation" | "symptom" | "status" | "withdrawal_type";
};

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return Children.toArray(node).map(textOf).join("");
}

function choicesOf(children: ReactNode): Choice[] {
  const choices = new Map<string,Choice>();
  function walk(nodes:ReactNode,inheritedDisabled=false){
    Children.forEach(nodes,child=>{
      if(!isValidElement<{value?:string|number;children?:ReactNode;disabled?:boolean}>(child))return;
      const blocked=inheritedDisabled||Boolean(child.props.disabled);
      if(child.type==="option"){
        const label=textOf(child.props.children),id=String(child.props.value??label);
        const prior=choices.get(id);
        if(!prior)choices.set(id,{id,label,disabled:blocked});
        else if(prior.label!==label||prior.disabled!==blocked)choices.set(id,{...prior,disabled:true});
      }else walk(child.props.children,blocked);
    });
  }
  walk(children);
  return [...choices.values()];
}

/** Selects existing relational IDs through the same searchable modal used by Vault. */
export function HealthRelationPicker(props:Props){
  const {user}=useAuth();const {activePersonId}=useActivePersonId();
  return <ScopedRelationPicker key={JSON.stringify([user?.id,activePersonId])} {...props} userId={user?.id} activePersonId={activePersonId}/>;
}
function ScopedRelationPicker({ children, value, defaultValue = "", onValueChange, title, id, className = "", disabled, required, medications, medication: relatedMedication, kind, compact, renderIcon, searchable,userId,activePersonId }: Props&{userId?:string;activePersonId?:string|null}) {
  const [open, setOpen] = useState(false);
  const [attempted,setAttempted]=useState(false);
  const errorId=useId();
  const triggerRef=useRef<HTMLButtonElement>(null);
  const proxyRef=useRef<HTMLSelectElement>(null);
  const requiredId=errorId+"-required";
  const enriched=useLiveQuery(async()=>{
    if(!open||!kind||kind==="consultation"||kind==="symptom"||kind==="status"||kind==="withdrawal_type"||!userId)return null;
    const {db}=await import("@/lib/db");
    const uid=userId;
    try {
    const [doctors,pharmacies,places,hospitals,treatments]=await Promise.all([
      kind==="doctor"||kind==="hospital"||kind==="place"?db.medicos.where("user_id").equals(uid).toArray():Promise.resolve([]),
      kind==="pharmacy"?db.farmacias.where("user_id").equals(uid).toArray():Promise.resolve([]),
      kind==="doctor"||kind==="place"?db.locais.where("user_id").equals(uid).toArray():Promise.resolve([]),
      kind==="doctor"||kind==="hospital"?db.hospitais.where("user_id").equals(uid).toArray():Promise.resolve([]),
      (kind==="doctor"||kind==="hospital"||kind==="place")&&activePersonId?db.tratamentos.where("person_id").equals(activePersonId).toArray():Promise.resolve([])
    ]);
    return {uid,pid:activePersonId,kind,metadata:buildRelationMetadata(kind,uid,activePersonId,{doctors,pharmacies,places,hospitals,treatments}),error:false};
    } catch {return {uid,pid:activePersonId,kind,metadata:{},error:true};}
  },[open,kind,userId,activePersonId]);
  const currentEnrichment=enriched&&enriched.uid===userId&&enriched?.pid===activePersonId&&enriched?.kind===kind?enriched:null;
  const metadata:Record<string,RelationMetadata>=currentEnrichment?.metadata??{};
  const [localValue, setLocalValue] = useState(defaultValue);
  const choices = useMemo(() => choicesOf(children), [children]);
  const medicationById = useMemo(() => new Map<string, Medicamento>((medications ?? []).flatMap(item => item.id ? [[item.id, item] as const] : [])), [medications]);
  // Async editing forms may load the initial relation after mounting.
  useEffect(() => { if (value === undefined) setLocalValue(defaultValue); }, [defaultValue, value]);
  useEffect(() => { setOpen(false); }, [disabled]);
  const selectedId = String(value ?? localValue);
  const selected = choices.find(item => item.id === selectedId && !item.disabled);
  const allowed=choices.filter(item => !item.disabled && (!required || item.id !== ""));
  const invalidSelection=Boolean(selectedId&&!selected);
  const invalid=invalidSelection||Boolean(required&&attempted&&!selectedId);
  useEffect(()=>{proxyRef.current?.setCustomValidity(!disabled&&invalidSelection?"Escolha um cadastro válido.":"");},[disabled,invalidSelection]);
  const choose=(next:string)=>{
    if(disabled||!allowed.some(item=>item.id===next))return;
    setLocalValue(next);setAttempted(false);onValueChange(next);
  };
  const Icon = kind === "doctor" ? Stethoscope : kind === "hospital" ? Building2 : kind === "place" ? MapPin : kind === "pharmacy" ? Store : kind === "consultation" ? CalendarDays : kind === "symptom" ? Activity : kind === "status" ? ListChecks : Link2;
  const icon = (choice: Choice) => {
    if(renderIcon)return renderIcon(choice.id);
    if(kind==="withdrawal_type"){const TypeIcon=choice.id==="sus"?ShieldCheck:choice.id==="farmacia"?Store:MapPin;return <TypeIcon size={20} className="text-emerald-300"/>;}
    if(kind==="status"){const StatusIcon=choice.id==="realizada"?CheckCircle2:choice.id==="cancelada"?XCircle:choice.id==="nao_realizada"?CircleMinus:CalendarDays;return <StatusIcon size={20} className={choice.id==="realizada"?"text-emerald-300":choice.id==="cancelada"||choice.id==="nao_realizada"?"text-rose-300":"text-sky-300"}/>;}
    const medication = medicationById.get(choice.id) || (choice.id === relatedMedication?.id ? relatedMedication : undefined);
    return medication ? <MedicationFormatIcon formato={medication.formato} cores={medication.cores} size={24} /> : <Icon size={20} style={metadata[choice.id]?.color?{color:metadata[choice.id].color}:undefined} className={kind === "doctor" ? "text-sky-300" : kind === "hospital" ? "text-rose-300" : kind === "place" ? "text-emerald-300" : kind === "pharmacy" ? "text-emerald-400" : kind === "consultation" ? "text-sky-300" : kind === "symptom" ? "text-rose-300" : "text-ink-muted"} />;
  };
  return <>
    <select ref={proxyRef} className="sr-only" tabIndex={-1} aria-hidden="true" value={selected?selected.id:""} disabled={disabled} required={required} onChange={event=>choose(event.target.value)} onInvalid={event=>{event.preventDefault();if(!disabled){setAttempted(true);triggerRef.current?.focus();setOpen(true);}}}>
      <option value="" disabled={required||!allowed.some(item=>item.id==="")}>{choices.find(item=>item.id==="")?.label||title}</option>
      {choices.filter(item=>item.id!=="").map(item=><option key={item.id} value={item.id} disabled={item.disabled}>{item.label}</option>)}
    </select>
    <button ref={triggerRef} id={id} type="button" disabled={disabled} aria-label={selected&&selected.id ? `${title}: ${selected.label}` : title} aria-invalid={invalid||undefined} aria-describedby={[required?requiredId:null,invalid?errorId:null].filter(Boolean).join(" ")||undefined} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className={`${className} flex min-h-[44px] items-center ${compact ? "gap-2" : "gap-3"} text-left disabled:opacity-50`}>
      <span className="shrink-0" aria-hidden="true">{selected ? icon(selected) : <Icon size={compact ? 17 : 20} className="text-ink-muted" />}</span>
      <span className="min-w-0 flex-1 break-words">{selected?.label || (selectedId ? "Vínculo indisponível · selecionar outro" : title)}</span>
      <ChevronDown size={compact ? 14 : 16} className="shrink-0 text-ink-muted" aria-hidden="true" />
    </button>
    {required&&<span id={requiredId} className="sr-only">Seleção obrigatória.</span>}
    {invalid&&<p id={errorId} role="alert" className="mt-1 text-xs text-coral">{selectedId?"Vínculo indisponível. Escolha um cadastro válido.":"Escolha uma opção obrigatória."}</p>}
    {open ? createPortal(<div data-care-network="bidirectional"><SelectionModal<Choice> isOpen={open} notice={currentEnrichment?.error?"Detalhes adicionais indisponíveis. Você ainda pode conferir as opções do cadastro.":undefined} onClose={() => setOpen(false)} title={title} searchable={searchable??!((kind==="status"||kind==="withdrawal_type")&&choices.length<=6)} placeholder="Buscar no cadastro…" items={allowed} getItemId={item => item.id} getItemLabel={item => [item.label, metadata[item.id]?.detail || ""].join(" ")} onSelect={item => choose(item.id)} renderItem={item => <div className="flex items-center gap-3"><span style={metadata[item.id]?.color?{borderColor:metadata[item.id].color,color:metadata[item.id].color}:undefined} className={"flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border "+(kind==="doctor"?"border-sky-400/25 bg-sky-400/10":kind==="hospital"?"border-rose-400/25 bg-rose-400/10":kind==="pharmacy"?"border-emerald-400/25 bg-emerald-400/10":kind==="place"?"border-emerald-400/25 bg-emerald-400/10":"border-surface-border bg-surface")}>{icon(item)}</span><span className="min-w-0 flex-1"><span className="block whitespace-pre-wrap break-words text-sm text-ink-primary">{item.label}</span>{metadata[item.id]&&<span className="mt-1 block whitespace-pre-wrap break-words text-[11px] leading-relaxed text-ink-muted">{metadata[item.id].detail}</span>}</span>{item.id === selectedId ? <Check size={17} className="shrink-0 text-emerald-400" /> : null}</div>} /></div>, document.body) : null}
  </>;
}
