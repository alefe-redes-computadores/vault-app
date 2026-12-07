"use client";
import {useState} from "react";
import {Activity,BrainCircuit,ChevronDown,ChevronRight,Layers3,ShieldAlert,CalendarClock,Pill} from "lucide-react";
import type {BrainV5Alert} from "@/lib/health-intelligence/brain-v5";
import type {Medicamento} from "@/lib/types";
import {brainPrioritySurface} from "@/lib/ui/brain-priority-surface";
import {homeBrainCategory} from "@/lib/home/organization-experience-refinement";
import {MedicationFormatIcon} from "@/components/saude/MedicationFormatIcon";
import {triggerHaptic} from "@/lib/haptics";
type Props={records:readonly BrainV5Alert[];titleFor:(a:BrainV5Alert)=>string;medicationFor:(a:BrainV5Alert)=>Medicamento|undefined;onOpen:(a:BrainV5Alert)=>void};
export function HomeBrainPriorityCards({records,titleFor,medicationFor,onOpen}:Props){
 const [expanded,setExpanded]=useState(false);
 const primary=records.filter((a,index)=>index<3||brainPrioritySurface(a).rank===4);
 const remaining=records.filter(a=>!primary.includes(a));
 const row=(a:BrainV5Alert)=>{
  const tone=brainPrioritySurface(a),med=medicationFor(a);
  const Icon=a.family==="interaction"?ShieldAlert:a.snapshot.categoria==="uso_sos"?Pill:tone.rank===2?CalendarClock:a.family==="pattern"?Activity:BrainCircuit;
  const title=titleFor(a);
  return <button key={a.key} type="button" data-brain-insight-id={a.insight_id} data-br07-priority={tone.rank} aria-label={tone.label+": "+title+". "+a.snapshot.mensagem} onClick={()=>onOpen(a)} className={`flex min-h-14 w-full min-w-0 items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left transition-colors active:brightness-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice ${tone.card}`}>
    <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tone.tile} ${tone.ink}`}>{med&&a.family!=="interaction"?<MedicationFormatIcon formato={med.formato} cores={med.cores} size={22}/>:<Icon size={18}/>}</span>
    <span className="min-w-0 flex-1"><span className={`block text-[11px] leading-snug ${tone.ink}`}>{homeBrainCategory(a)}</span><strong className="mt-0.5 block break-words text-[13px] font-semibold leading-snug text-ink-primary">{title}</strong><span data-home-brain-summary className="mt-0.5 block line-clamp-1 break-words text-xs leading-snug text-ink-muted">{a.snapshot.mensagem}</span></span><ChevronRight size={16} className={`shrink-0 ${tone.ink}`}/>
  </button>;
 };
 if(!records.length)return null;
 return <section aria-label="Alertas ativos prioritários do Brain" data-vault-experience-brain-priority className="space-y-2">
  {[4,3,2,1].map(rank=>{const group=primary.filter(a=>brainPrioritySurface(a).rank===rank);return group.length>0?<div key={rank} className="space-y-2"><h3 className={`px-0.5 pt-1 text-[11px] font-medium uppercase tracking-wide ${brainPrioritySurface(group[0]).ink}`}>{brainPrioritySurface(group[0]).label}</h3>{group.map(row)}</div>:null;})}
  {remaining.length>0&&<div className="rounded-2xl border border-violet-400/25 bg-surface"><button type="button" aria-expanded={expanded} onClick={()=>{triggerHaptic("light");setExpanded(v=>!v);}} className="flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-violet-400/10 text-violet-300"><Layers3 size={18}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-ink-primary">Outros sinais e observações</span><span className="block text-xs text-ink-muted">{remaining.length} {remaining.length===1?"sinal complementar":"sinais complementares"}</span></span><ChevronDown size={18} className={`shrink-0 text-violet-300 transition-transform ${expanded?"rotate-180":""}`}/></button>{expanded&&<div className="space-y-2 px-2 pb-2">{remaining.map(row)}</div>}</div>}
 </section>;
}
