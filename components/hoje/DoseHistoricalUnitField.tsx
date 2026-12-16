"use client";
import {useState,useRef,useEffect} from "react";
import {Input} from "@/components/ui/Input";
import {Check,ChevronDown} from "lucide-react";
import { DOSE_UNITS, declareDoseUnit, unknownDoseUnit, type DoseUnitCode, type DoseUnitFields } from '@/lib/dose-premium/historical-unit';
export type UnitDraft={code:DoseUnitCode|null;customLabel:string};
/** Controlled form. Unit selection is explicit; no reading of current stock or presentation. */
export function unitDraftSnapshot(draft:UnitDraft):DoseUnitFields {
  return draft.code===null?unknownDoseUnit():declareDoseUnit(draft.code,'declared',draft.code==='custom'?draft.customLabel:undefined);
}
export function DoseHistoricalUnitField({value,onChange,disabled=false,compact=false,reviewed=true,showHint=true}:{value:UnitDraft;onChange:(v:UnitDraft)=>void;disabled?:boolean;compact?:boolean;reviewed?:boolean;showHint?:boolean}){
  const options: {code:DoseUnitCode|null;label:string}[]=[{code:null,label:'Não informada'},...Object.entries(DOSE_UNITS).map(([code,labels])=>({code:code as DoseUnitCode,label:labels[0]})),{code:'custom',label:'Outra unidade'}];
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
  const selected=options.find(option=>option.code===value.code);
  let customError:string|undefined;
  if(value.code==='custom'){try{unitDraftSnapshot(value);}catch{customError='Informe a unidade deste evento.';}}
  return <fieldset disabled={disabled} className="min-w-0 space-y-2"><legend className="text-sm font-semibold text-ink-primary">Unidade administrada</legend>{showHint&&<p className="text-xs text-ink-muted">Informe a unidade do evento. Não é a concentração ou a unidade do estoque.</p>}{compact&&<button ref={trigger} type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-ice/45 bg-surface-raised px-3 text-left text-sm font-semibold text-ice focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300"><span>{reviewed?selected?.label:"Selecionar unidade"}</span><span aria-hidden="true" className="ml-auto text-xs">{open?"Fechar":reviewed?"Alterar":"Escolher"}</span><ChevronDown aria-hidden="true" size={17} className="shrink-0"/></button>}{(!compact||open)&&<div role="group" aria-label="Opções de unidade administrada" onKeyDown={e=>{if(compact&&e.key==="Escape"){e.stopPropagation();setOpen(false);trigger.current?.focus();}}} className={compact?"grid max-h-48 grid-cols-2 gap-1 overflow-y-auto overscroll-contain rounded-xl border border-surface-border p-1":"flex flex-wrap gap-2"}>{options.map(option=><button key={option.code??'unknown'} type="button" aria-pressed={(!compact||reviewed)&&value.code===option.code} onClick={()=>{onChange({code:option.code,customLabel:option.code==='custom'&&value.code==='custom'?value.customLabel:''});if(compact){setOpen(false);trigger.current?.focus();}}} className={`min-h-11 rounded-xl border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-300 ${(!compact||reviewed)&&value.code===option.code?'border-ice bg-ice text-void':'border-surface-border bg-surface text-ink-primary'}`}>{option.label}{(!compact||reviewed)&&value.code===option.code&&<Check size={13} className="ml-1 inline" aria-hidden="true"/>}</button>)}</div>}{value.code==='custom'&&<Input label="Unidade informada" required value={value.customLabel} onChange={e=>onChange({...value,customLabel:e.target.value})} maxLength={50} error={customError}/>}</fieldset>;
}
