"use client";
import { Check, CalendarClock, CheckCircle2, ChevronRight, Clock3, ListChecks, Pencil } from "lucide-react";
import { useEffect,useState,type ReactNode } from "react";
import { CustomDatePicker } from "@/components/DatePicker";
import { HealthTimePicker } from "@/components/saude/HealthTimePicker";
import { openReviewSelectionR3, validateReviewSelectionR3, type ReviewScopeR3, type ReviewSelectionR3 } from "@/lib/dose-premium/review-selection-r3";
import {reviewTimeChoiceReadyR3, type ReviewTemporalCandidateR3, type ReviewTemporalDraftR3, type ReviewTimeChoiceR3 } from "@/lib/dose-premium/review-temporal-r3";

export type PendingReviewPathRowR3 = ReviewTemporalCandidateR3 & {label:string;detail?:string;quantity?:string;invalidAmount?:boolean;icon?:ReactNode};
const withinYear=new Intl.DateTimeFormat("pt-BR",{day:"numeric",month:"long"});
const acrossYears=new Intl.DateTimeFormat("pt-BR",{day:"numeric",month:"long",year:"numeric"});
function dayLabel(day:string,today:string){
  const date=new Date(day+"T12:00:00");
  if(!Number.isFinite(date.getTime()))return day;
  return (day.slice(0,4)===today.slice(0,4)?withinYear:acrossYears).format(date);
}
const button="flex min-h-12 w-full items-center gap-3 rounded-xl border border-surface-border/60 bg-surface/45 px-3 py-2.5 text-left text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice disabled:opacity-40";

const choiceStyle=(active:boolean)=>active
 ? "flex min-h-12 w-full items-center gap-3 rounded-xl border border-ice bg-ice px-3 py-2.5 text-left text-sm font-semibold text-void focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice"
 : button;
const checkedIcon=<CheckCircle2 className="ml-auto shrink-0" size={18} aria-hidden="true"/>;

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
  <button type="button" aria-pressed={choice?.kind==='scheduled'} onClick={()=>onChoice({kind:'scheduled'})} className={choiceStyle(choice?.kind==='scheduled')}><CalendarClock size={16} aria-hidden="true"/>Horário programado{choice?.kind==='scheduled'&&checkedIcon}</button>
  {row.day===today&&<button type="button" aria-pressed={choice?.kind==='now'} onClick={()=>onChoice({kind:'now'})} className={choiceStyle(choice?.kind==='now')}><Clock3 size={16} aria-hidden="true"/>Horário atual{choice?.kind==='now'&&checkedIcon}</button>}
  <button type="button" aria-pressed={choice?.kind==='custom'} onClick={()=>{if(choice?.kind!=='custom')onChoice({kind:'custom',day:'',hour:''});}} className={choiceStyle(choice?.kind==='custom')}><Pencil size={16} aria-hidden="true"/>Outro horário informado{choice?.kind==='custom'&&checkedIcon}</button>
  {choice?.kind==='custom'&&<ReviewActualDateTimeR3 day={choice.day} hour={choice.hour} today={today} locked={locked} label={"Hora real de "+row.label} onChange={(day,hour)=>onChoice({kind:'custom',day,hour})}/>}
 </fieldset>;
}

/** DP01-R2 visual vocabulary, DP01-R3 paths. No persistence, no default fact.
 * The host owns selection lifetime, live eligibility, explicit final confirmation and result. */
export function PendingReviewPathsR3({scope,rows,selection,choices,today,locked=false,error,issues,onSelection,onChoice,onQuantity,onBulk,onIndividual,onReview}:{
  scope:ReviewScopeR3;rows:readonly PendingReviewPathRowR3[];selection:ReviewSelectionR3|null;
  onQuantity?:(key:string,value:string)=>void;
  onBulk?:(keys:string[],value:ReviewTimeChoiceR3)=>void;
  choices:ReviewTemporalDraftR3;today:string;locked?:boolean;error?:string;issues?:Readonly<Record<string,string>>;
  /** resetChoices=true must clear previous temporal choices atomically with opening/closing. */
  onSelection:(value:ReviewSelectionR3|null,resetChoices:boolean)=>void;onChoice:(key:string,value:ReviewTimeChoiceR3|undefined)=>void;
  onIndividual:()=>void;onReview:()=>void;
}){
  const eligible=rows.filter(r=>r.user_id===scope.user_id&&r.person_id===scope.person_id&&r.eligible);
  const [editingTimes,setEditingTimes]=useState(false);
  const [expanded,setExpanded]=useState<string|null>(null);
  useEffect(()=>{if(!selection){setEditingTimes(false);setExpanded(null)}},[selection]);
  const byDay=new Map<string,PendingReviewPathRowR3[]>();
  for(const row of eligible){const group=byDay.get(row.day);if(group)group.push(row);else byDay.set(row.day,[row]);}
  const groups=[...byDay.entries()].sort(([a],[b])=>b.localeCompare(a));
  if(!rows.length&&(!selection||locked))return null;
  const valid=selection?validateReviewSelectionR3(selection,scope,rows):null;
  const selected=new Set(selection?.keys??[]);
  const chosen=eligible.filter(r=>selected.has(r.key));
  const complete=Boolean(valid?.ok&&chosen.every(r=>{
    const choice=Object.hasOwn(choices,r.key)?choices[r.key]:undefined;
    return !r.invalidAmount&&reviewTimeChoiceReadyR3(choice,r.day,today);
  }));
  const all=eligible.length>0&&chosen.length===eligible.length;
  const missing=chosen.filter(r=>!Object.hasOwn(choices,r.key)||!choices[r.key]);
  const filled=chosen.filter(r=>reviewTimeChoiceReadyR3(choices[r.key],r.day,today)).length;
  const apply=(kind:'scheduled'|'now')=>{
    if(locked||!valid?.ok)return;
    const keys=missing.map(row=>row.key);
    if(onBulk)onBulk(keys,{kind});
    else keys.forEach(key=>onChoice(key,{kind}));
    setExpanded(null);setEditingTimes(true);
  };
  const open=(path:'all'|'specific')=>{setEditingTimes(path==='all');onSelection(openReviewSelectionR3(scope,path,rows),true);};
  const toggle=(key:string,checked:boolean)=>{
    if(!selection||locked)return;
    const keys=checked?[...new Set([...selection.keys,key])]:selection.keys.filter(k=>k!==key);
    if(!checked){if(expanded===key)setExpanded(null);onChoice(key,undefined);}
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
      <div role="region" aria-label="Confirmação coletiva de doses" className="min-w-0 space-y-3">
        <div className="flex justify-around rounded-2xl bg-surface-raised py-4 text-center text-xs text-ink-muted">
          <span><strong className="mb-2 block text-xl text-amber-300">{eligible.length}</strong>A revisar</span>
          <span><strong className="mb-2 block text-xl text-ink-primary">{groups.length}</strong>{groups.length===1?"Dia":"Dias"}</span>
          <span><strong className="mb-2 block text-xl text-ice">{chosen.length}</strong>Selecionados</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">Selecionar registros</h4>
          <button type="button" disabled={locked||!eligible.length} className="min-h-11 rounded-full border border-ink-muted/60 bg-transparent px-3 text-xs text-ink-primary"
            onClick={()=>{
              setExpanded(null);setEditingTimes(false);
              onSelection(openReviewSelectionR3(scope,all?'specific':'all',rows),all);
            }}>{all?"Desmarcar todos":"Selecionar todos"}</button>
        </div>
        <p className="text-xs text-ink-muted">Toque na linha para selecionar. Informe apenas o que aconteceu.</p>
        {groups.map(([day,dayRows])=><section key={day} className="space-y-2" aria-label={"Registros "+day}>
          <h5 className="flex items-center py-1 text-xs font-semibold text-ink-secondary">
            <CalendarClock size={16} className="mr-2 text-sky-300" aria-hidden="true"/>
            {dayLabel(day,today)}
            <span className="ml-auto text-ink-muted">{dayRows.length} {dayRows.length===1?"registro":"registros"}</span>
          </h5>
          {dayRows.map(row=>{
            const checked=selected.has(row.key);
            const choice=Object.hasOwn(choices,row.key)?choices[row.key]:undefined;
            const ready=reviewTimeChoiceReadyR3(choice,row.day,today);
            const editing=expanded===row.key;
            return <div key={row.key} className={"rounded-2xl border "+(checked?"border-ice bg-ice/10":"border-surface-border bg-surface-raised")}>
              <div className="flex items-center">
                <label className="flex min-h-16 min-w-0 flex-1 cursor-pointer items-center space-x-2 p-3 text-sm">
                  <span className="relative grid size-6 shrink-0 place-items-center">
                    <input type="checkbox" disabled={locked} checked={checked} onChange={e=>toggle(row.key,e.target.checked)} className="absolute inset-0 size-6 cursor-pointer appearance-none rounded-md border-2 border-ink-muted bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice checked:border-ice checked:bg-ice"/>
                    {checked&&<Check aria-hidden="true" className="pointer-events-none relative text-void" size={18} strokeWidth={3}/>}
                  </span>
                  {row.icon}
                  <span className="min-w-0 flex-1 break-words">{row.label}
                    <span className="block text-xs text-ink-muted">Programado às {row.hour}{row.detail?' · '+row.detail:''}</span>
                    {checked&&choice&&<span className="block text-xs font-semibold text-ice">
                      {choice.kind==='custom'?(ready?choice.day.split('-').reverse().join('/')+" · "+choice.hour:"Complete o horário"):choice.kind==='now'?"Horário atual":"Horário programado informado"}
                    </span>}
                  </span>
                </label>
                {checked&&<button type="button" disabled={locked} aria-expanded={editing}
                  aria-label={(ready?"Alterar horário":"Informar horário")+" de "+row.label+" "+row.hour}
                  onClick={()=>setExpanded(editing?null:row.key)}
                  className="mr-1 flex bg-transparent min-h-11 min-w-11 flex-col items-center justify-center text-xs text-ice">
                  <Pencil size={15} aria-hidden="true"/>{ready?"Editar":"Hora"}
                </button>}
              </div>
              {checked&&issues?.[row.key]&&<p data-occurrence-error className="px-3 pb-2 text-xs text-amber-200">{issues[row.key]} Desmarque para revisar depois.</p>}
              {checked&&editing&&<div className="p-2">
                {onQuantity&&<label className="block text-xs">Quantidade real
                  <input disabled={locked} inputMode="decimal" value={row.quantity??""} aria-invalid={!!row.invalidAmount}
                    onChange={event=>onQuantity(row.key,event.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-surface-border bg-surface px-3 text-base"/>
                </label>}
                <ReviewTimeFieldsR3 row={row} today={today} choice={choice} locked={locked} onChoice={value=>{
                  if(value.kind!=="custom")setExpanded(null);
                  onChoice(row.key,value);
                }}/>
                {(onQuantity||choice?.kind==='custom')&&<button type="button" disabled={!ready||locked||row.invalidAmount} onClick={()=>setExpanded(null)} className="min-h-11 w-full text-sm text-ice disabled:opacity-40">Concluir edição</button>}
              </div>}
            </div>;
          })}
        </section>)}
        {valid&&!valid.ok&&valid.reason!=='empty'&&<p role="alert" className="text-xs text-coral">Os registros selecionados mudaram. Volte e confira a seleção.</p>}
        <div className="sticky bottom-0 z-10 space-y-2 border-t border-surface-border bg-surface pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <p role="status" className="flex flex-wrap justify-between gap-1 text-xs text-ink-secondary">
            <span>{filled}/{chosen.length} horários informados</span>
            <span className="text-ice">{chosen.length} selecionados</span>
            {chosen.some(r=>r.invalidAmount)&&<span className="text-amber-300">Confira as quantidades</span>}
            {filled<chosen.length&&<span>{chosen.length-filled} a preencher</span>}
          </p>
          {missing.length>0&&<div className="flex space-x-2">
            <button type="button" disabled={locked} aria-label="Usar horários programados nas selecionadas" onClick={()=>apply('scheduled')} className={choiceStyle(false)}>Horário programado · {missing.length}</button>
            {chosen.every(row=>row.day===today)&&<button type="button" disabled={locked} aria-label="Usar horário atual nas selecionadas" onClick={()=>apply('now')} className={choiceStyle(false)}>Horário atual</button>}
          </div>}
        {error&&<p data-collective-error role="alert" className="max-h-24 overflow-y-auto whitespace-pre-line break-words text-xs text-coral">{error}</p>}
          <button type="button" disabled={locked||!complete||expanded!==null}
            onClick={()=>editingTimes?onReview():setEditingTimes(true)}
            className="min-h-12 w-full rounded-full bg-ice px-3 text-sm font-semibold text-void disabled:bg-surface-raised disabled:text-ink-muted">
            {editingTimes?<>Salvar {chosen.length} {chosen.length===1?'registro informado':'registros informados'}</>:<>Conferir {chosen.length} {chosen.length===1?'registro':'registros'}</>}
          </button>
        </div>
      </div>
      <button type="button" disabled={locked} onClick={()=>onSelection(null,true)} className="min-h-11 w-full text-sm font-semibold text-ink-secondary">Voltar à lista de pendências</button>
      <button type="button" disabled={locked} onClick={onIndividual} className="min-h-11 w-full text-sm font-semibold text-ice">Revisar individualmente</button>
    </>}
  </section>;
}
