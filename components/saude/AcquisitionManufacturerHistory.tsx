"use client";
import {useState} from "react";
import {Factory,History,ChevronRight,ChevronDown} from "lucide-react";
import {manufacturerIdentity} from "@/lib/medications/manufacturer-experience";
import type {ManufacturerHistoryItem} from "@/lib/medications/manufacturer-continuity";
export function AcquisitionManufacturerHistory({items,selectedManufacturerId,onSelect}:{items:readonly ManufacturerHistoryItem[];selectedManufacturerId:string|null;onSelect:(item:ManufacturerHistoryItem)=>void}){
 const [limit,setLimit]=useState(8);
 if(!items.length)return null;
 return <details className="group rounded-2xl border border-surface-border bg-surface/60 p-3" data-aq02-history>
  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3"><History size={18} className="shrink-0 text-ice"/><span className="min-w-0 flex-1"><strong className="block text-sm">Fabricantes anteriores</strong><span className="mt-1 block text-xs text-ink-muted">Histórico deste medicamento</span></span><ChevronDown size={18} className="shrink-0 text-ink-muted transition group-open:rotate-180"/></summary>
  <div className="mt-3 space-y-2 border-t border-surface-border pt-3">
   {items.slice(0,limit).map(item=>{const identity=manufacturerIdentity(item.name);return <button key={item.key} data-aq02-manufacturer type="button" aria-pressed={!!item.manufacturerId&&selectedManufacturerId===item.manufacturerId} onClick={()=>onSelect(item)} className="flex min-h-16 w-full min-w-0 items-center gap-3 rounded-xl bg-surface-raised p-3 text-left focus-visible:outline focus-visible:outline-ice"><span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{backgroundColor:identity.color+"18",color:identity.color}}><Factory size={19} aria-hidden="true"/></span><span className="min-w-0 flex-1"><strong className="block break-words text-sm" style={{color:identity.color}}>{identity.label}</strong><span className="mt-1 block text-xs text-ink-muted">Último registro: {item.lastDate.split("-").reverse().join("/")}</span><span className="mt-1 block text-xs text-ink-muted">{item.count} {item.count===1?"aquisição registrada":"aquisições registradas"}</span></span><ChevronRight size={17} className="shrink-0" style={{color:identity.color}}/></button>})}
   {items.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+8)} className="min-h-11 w-full rounded-xl border border-surface-border text-xs font-semibold text-ice">Mostrar mais ({items.length-limit})</button>}
  </div>
 </details>;
}
