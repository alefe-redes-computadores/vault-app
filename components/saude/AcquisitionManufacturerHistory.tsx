"use client";
import {useState} from "react";
import {Factory,History,ChevronRight,ChevronDown} from "lucide-react";
import {manufacturerIdentity} from "@/lib/medications/manufacturer-experience";
import type {ManufacturerHistoryItem} from "@/lib/medications/manufacturer-continuity";

function HistoryEntry({item,selected,onSelect}:{item:ManufacturerHistoryItem;selected:boolean;onSelect:()=>void}){
 const [limit,setLimit]=useState(8);
 const identity=manufacturerIdentity(item.name);
 return <div className="rounded-xl bg-surface-raised">
  <button data-aq02-manufacturer type="button" aria-pressed={selected} onClick={onSelect} className="flex min-h-16 w-full min-w-0 items-center gap-3 rounded-xl p-3 text-left focus-visible:outline focus-visible:outline-ice"><span className="grid size-10 shrink-0 place-items-center rounded-xl" style={{backgroundColor:identity.color+"18",color:identity.color}}><Factory size={19} aria-hidden="true"/></span><span className="min-w-0 flex-1"><strong className="block break-words text-sm" style={{color:identity.color}}>{identity.label}</strong><span className="mt-1 block text-xs text-ink-muted">Último registro: {item.lastDate.split("-").reverse().join("/")}</span><span className="mt-1 block text-xs text-ink-muted">{item.count} {item.count===1?"aquisição registrada":"aquisições registradas"}</span></span><ChevronRight size={17} className="shrink-0" style={{color:identity.color}}/></button>
  <details className="group/event mx-3 border-t border-surface-border/60"><summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-xs text-ink-muted">Consultar registros<ChevronDown size={14} className="shrink-0 group-open/event:rotate-180"/></summary>
   <ol className="space-y-2 pb-3">{item.events.slice(0,limit).map(event=><li key={event.id} data-aq02-event className="flex items-baseline justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-xs"><span>{event.date.split("-").reverse().join("/")}</span><span className="text-right text-ink-muted">{event.quantity===null?"Quantidade não informada":"Quantidade registrada: "+event.quantity.toLocaleString("pt-BR",{maximumFractionDigits:6})}</span></li>)}</ol>
   {item.events.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+8)} className="mb-2 min-h-11 w-full text-xs font-semibold text-ice">Mostrar outras aquisições ({item.events.length-limit})</button>}
  </details>
 </div>;
}
export function AcquisitionManufacturerHistory({items,selectedManufacturerId,selectedHistoryKey,onSelect}:{items:readonly ManufacturerHistoryItem[];selectedManufacturerId:string|null;selectedHistoryKey?:string|null;onSelect:(item:ManufacturerHistoryItem)=>void}){
 const [limit,setLimit]=useState(8);
 if(!items.length)return null;
 return <details className="group rounded-2xl border border-surface-border bg-surface/60 p-3" data-aq02-history>
  <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3"><History size={18} className="shrink-0 text-ice"/><span className="min-w-0 flex-1"><strong className="block text-sm">Fabricantes anteriores</strong><span className="mt-1 block text-xs text-ink-muted">Histórico deste medicamento</span></span><ChevronDown size={18} className="shrink-0 text-ink-muted transition group-open:rotate-180"/></summary>
  <div className="mt-3 space-y-2 border-t border-surface-border pt-3">
   {items.slice(0,limit).map(item=><HistoryEntry key={item.key} item={item} selected={selectedHistoryKey?selectedHistoryKey===item.key:!!item.manufacturerId&&selectedManufacturerId===item.manufacturerId} onSelect={()=>onSelect(item)}/>)}
   {items.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+8)} className="min-h-11 w-full rounded-xl border border-surface-border text-xs font-semibold text-ice">Mostrar mais ({items.length-limit})</button>}
  </div>
 </details>;
}
