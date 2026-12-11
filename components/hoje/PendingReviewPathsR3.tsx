"use client";
import { CalendarClock, CheckCircle2, ChevronRight, Clock3, ListChecks, Pencil } from "lucide-react";
import { useEffect,useState,type ReactNode } from "react";
import { CustomDatePicker } from "@/components/DatePicker";
import { HealthTimePicker } from "@/components/saude/HealthTimePicker";
import { openReviewSelectionR3, validateReviewSelectionR3, type ReviewScopeR3, type ReviewSelectionR3 } from "@/lib/dose-premium/review-selection-r3";
import {reviewTimeChoiceReadyR3, type ReviewTemporalCandidateR3, type ReviewTemporalDraftR3, type ReviewTimeChoiceR3 } from "@/lib/dose-premium/review-temporal-r3";

export type PendingReviewPathRowR3 = ReviewTemporalCandidateR3 & {label:string;detail?:string;icon?:ReactNode};
const button="flex min-h-12 w-full items-center gap-3 rounded-xl border border-surface-border/60 bg-surface/45 px-3 py-2.5 text-left text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice disabled:opacity-40";

/** Explicit date and time fields; selecting a date never inserts midnight. */
export function ReviewActualDateTimeR3({day,hour,today,locked=false,onChange,label="Horário real"}:{
 day:string;hour:string;today:string;locked?:boolean;onChange:(day:string,hour:string)=>void;label?:string;
}){
 return <div className="min-w-0 space-y-2">
  <CustomDatePicker label="Data real" value={day} maxDate={today} disabled={locked} onChange={next=>onChange(next,hour)}/>
  <HealthTimePicker ariaLabel={label} value={hour} disabled={locked||!day} onChange={next=>onChange(day,next)}/>
 </div>;
}
export function ReviewTimeFieldsR3({row,today,choice,locked=false,onChoice}:{
 row:{day:string;hour:string;label:string};today:string;choice?:ReviewTimeChoiceR3;locked?:boolean;onChoice:(choice:ReviewTimeChoiceR3)=>void;
}){
 return <fieldset disabled={locked} aria-label={"Horário real de "+row.label+" "+row.day+" "+row.hour} className="min-w-0 space-y-2 rounded-xl border border-surface-border/50 p-2">
  <legend className="px-1 text-xs font-semibold text-ink-secondary">Horário real informado</legend>
  <button type="button" aria-pressed={choice?.kind==='scheduled'} onClick={()=>onChoice({kind:'scheduled'})} className={button+(choice?.kind==='scheduled'?' border-ice/50 text-ice':'')}><CalendarClock size={16} aria-hidden="true"/>Horário programado</button>
  {row.day===today&&<button type="button" aria-pressed={choice?.kind==='now'} onClick={()=>onChoice({kind:'now'})} className={button+(choice?.kind==='now'?' border-ice/50 text-ice':'')}><Clock3 size={16} aria-hidden="true"/>Horário atual</button>}
  <button type="button" aria-pressed={choice?.kind==='custom'} onClick={()=>{if(choice?.kind!=='custom')onChoice({kind:'custom',day:'',hour:''});}} className={button+(choice?.kind==='custom'?' border-ice/50 text-ice':'')}><Pencil size={16} aria-hidden="true"/>Outro horário informado</button>
  {choice?.kind==='custom'&&<ReviewActualDateTimeR3 day={choice.day} hour={choice.hour} today={today} locked={locked} label={"Hora real de "+row.label} onChange={(day,hour)=>onChoice({kind:'custom',day,hour})}/>}
 </fieldset>;
}

/** DP01-R2 visual vocabulary, DP01-R3 paths. No persistence, no default fact.
 * The host owns selection lifetime, live eligibility, explicit final confirmation and result. */
export function PendingReviewPathsR3({scope,rows,selection,choices,today,locked=false,error,onSelection,onChoice,onIndividual,onReview}:{
  scope:ReviewScopeR3;rows:readonly PendingReviewPathRowR3[];selection:ReviewSelectionR3|null;
  choices:ReviewTemporalDraftR3;today:string;locked?:boolean;error?:string;
  /** resetChoices=true must clear previous temporal choices atomically with opening/closing. */
  onSelection:(value:ReviewSelectionR3|null,resetChoices:boolean)=>void;onChoice:(key:string,value:ReviewTimeChoiceR3|undefined)=>void;
  onIndividual:()=>void;onReview:()=>void;
}){
  const eligible=rows.filter(r=>r.user_id===scope.user_id&&r.person_id===scope.person_id&&r.eligible);
  const [editingTimes,setEditingTimes]=useState(false);
  useEffect(()=>{if(!selection)setEditingTimes(false)},[selection]);
  const byDay=new Map<string,PendingReviewPathRowR3[]>();
  for(const row of eligible){const group=byDay.get(row.day);if(group)group.push(row);else byDay.set(row.day,[row]);}
  const groups=[...byDay.entries()].sort(([a],[b])=>b.localeCompare(a));
  if(!rows.length&&!selection)return null;
  const valid=selection?validateReviewSelectionR3(selection,scope,rows):null;
  const selected=new Set(selection?.keys??[]);
  const chosen=eligible.filter(r=>selected.has(r.key));
  const complete=Boolean(valid?.ok&&chosen.every(r=>{
    const choice=Object.hasOwn(choices,r.key)?choices[r.key]:undefined;
    return reviewTimeChoiceReadyR3(choice,r.day,today);
  }));
  const open=(path:'all'|'specific')=>{setEditingTimes(path==='all');onSelection(openReviewSelectionR3(scope,path,rows),true);};
  const toggle=(key:string,checked:boolean)=>{
    if(!selection||locked)return;
    const keys=checked?[...new Set([...selection.keys,key])]:selection.keys.filter(k=>k!==key);
    if(!checked)onChoice(key,undefined);
    onSelection({...selection,path:'specific',keys},false);
  };
  return <section data-vault-dp01-r3 aria-label="Caminhos de revisão" className="space-y-2">
    {!selection ? <>
      <button type="button" disabled={locked||eligible.length<2} className={button+" border-emerald-400/30 bg-emerald-400/[.07] text-emerald-300"} onClick={()=>open('all')}>
        <CheckCircle2 size={19} aria-hidden="true" className="shrink-0"/><span className="min-w-0 flex-1">Revisar todas disponíveis<span className="block text-xs font-normal text-ink-muted">{eligible.length} registros em {groups.length} {groups.length===1?"dia":"dias"}</span></span><ChevronRight size={16} aria-hidden="true"/>
      </button>
      <button type="button" disabled={locked||eligible.length<2} className={button} onClick={()=>open('specific')}>
        <ListChecks size={19} aria-hidden="true" className="shrink-0 text-ice"/><span className="flex-1">Selecionar registros específicos</span><ChevronRight size={16} aria-hidden="true"/>
      </button>
      {rows.length>eligible.length&&<p className="text-xs text-amber-200">{rows.length-eligible.length} {rows.length-eligible.length===1?"registro requer":"registros requerem"} revisão individual pela lista.</p>}
    </> : <>
      <div role="region" aria-label="Confirmação coletiva de doses" className="space-y-3 rounded-2xl border border-surface-border/60 bg-surface/45 p-3">
        <h4 className="text-sm font-semibold text-ink-primary">{editingTimes?"Revisão coletiva":"Selecionar registros"}</h4>
        <p className="text-xs leading-relaxed text-ink-muted">A seleção apenas abre a revisão. Confirme somente fatos que já ocorreram e informe seus horários reais.</p>
        {editingTimes&&chosen.length>1&&<div className="grid grid-cols-1 gap-2">
          <button type="button" disabled={locked} onClick={()=>chosen.forEach(row=>onChoice(row.key,{kind:'scheduled'}))} className={button}>Usar horários programados nas selecionadas</button>
          {chosen.every(row=>row.day===today)&&<button type="button" disabled={locked} onClick={()=>chosen.forEach(row=>onChoice(row.key,{kind:'now'}))} className={button}>Usar horário atual nas selecionadas</button>}
        </div>}
        {groups.map(([day,dayRows])=><section key={day} className="space-y-2" aria-label={"Registros "+day}><h5 className="flex items-center gap-2 text-xs font-semibold text-ink-secondary"><CalendarClock size={16} className="text-sky-300"/>{day.split('-').reverse().join('/')}<span className="ml-auto text-amber-300">{dayRows.length} {dayRows.length===1?"pendente":"pendentes"}</span></h5>{dayRows.map(row=>{
          const checked=selected.has(row.key);
          const choice=Object.hasOwn(choices,row.key)?choices[row.key]:undefined;
          return <div key={row.key} className="space-y-2 border-t border-surface-border/40 pt-2">
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input type="checkbox" checked={checked} disabled={locked} onChange={e=>toggle(row.key,e.target.checked)} className="size-5 shrink-0 accent-emerald-300"/>
              {row.icon}<span className="min-w-0 flex-1 break-words">{row.label}<span className="block text-xs text-ink-muted">Programada · {row.day.split('-').reverse().join('/')} · {row.hour}{row.detail?' · '+row.detail:''}</span></span>
            </label>
            {editingTimes&&checked&&<ReviewTimeFieldsR3 row={row} today={today} choice={choice} locked={locked} onChoice={value=>onChoice(row.key,value)}/>}
          </div>;
        })}</section>)}
        {valid&&!valid.ok&&valid.reason!=='empty'&&<p role="alert" className="text-xs text-coral">Os registros selecionados mudaram. Volte e confira a seleção.</p>}
        {error&&<p data-collective-error role="alert" className="whitespace-pre-line break-words text-xs text-coral">{error}</p>}
        {editingTimes?<button type="button" disabled={locked||!complete} onClick={onReview} className="min-h-12 w-full rounded-xl bg-ice px-3 text-sm font-semibold text-void focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice disabled:opacity-40">Salvar {chosen.length} {chosen.length===1?'registro informado':'registros informados'}</button>:<button type="button" disabled={locked||!valid?.ok} onClick={()=>setEditingTimes(true)} className="min-h-12 w-full rounded-xl bg-ice/10 px-3 py-2 text-sm font-semibold text-ice disabled:opacity-40"><span className="block">{chosen.length} {chosen.length===1?"registro selecionado":"registros selecionados"}</span><span className="block text-xs font-normal text-ink-muted">Próxima etapa: revisão dos acontecimentos e horários.</span></button>}
      </div>
      <button type="button" disabled={locked} onClick={()=>onSelection(null,true)} className="min-h-11 w-full text-sm font-semibold text-ink-secondary">Voltar à lista de pendências</button>
      <button type="button" disabled={locked} onClick={onIndividual} className="min-h-11 w-full text-sm font-semibold text-ice">Revisar individualmente</button>
    </>}
  </section>;
}
