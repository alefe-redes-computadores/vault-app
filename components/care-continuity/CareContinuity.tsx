'use client';
import {useEffect,useMemo,useState} from 'react';
import {CalendarDays,ChevronRight,RotateCcw,Plus,AlertCircle} from 'lucide-react';
import {BottomSheet} from '@/components/ui/BottomSheet';
import {CustomDatePicker} from '@/components/DatePicker';
import {MedicationFormatIcon} from '@/components/saude/MedicationFormatIcon';
import {homeReviewKey} from '@/lib/dose-premium/home-review';
import type {PendingDose} from '@/components/PendingDosesModal';
import type {ReviewScopeR3} from '@/lib/dose-premium/review-selection-r3';
import {careReviewProgress,careReviewSelection,careSuggestionSignature,dismissCareSuggestion,isCareSuggestionDismissed,projectCareContinuity,validCarePeriod,type CarePeriod,type CareSession} from '@/lib/care-continuity/review';
import {useHapticFeedback} from '@/lib/haptics';

type Medication={id?:string;nome:string;user_id?:string;person_id?:string};
export function CareContinuity({scope,today,ready,doses,verifiedKeys,returnRevision,onReview,onAdd,onIndividual,medications}:{scope:ReviewScopeR3;today:string;ready:boolean;doses:PendingDose[];verifiedKeys:readonly string[];returnRevision:number;onReview:(keys:readonly string[])=>void;onAdd:(id:string)=>void;onIndividual:()=>void;medications:readonly Medication[]}){
 const {trigger}=useHapticFeedback();
 const full=useMemo(()=>projectCareContinuity(doses,scope,today),[doses,scope.user_id,scope.person_id,today]);
 const signature=useMemo(()=>careSuggestionSignature(full.pending,scope,today),[full,scope.user_id,scope.person_id,today]);
 const [dismissed,setDismissed]=useState<string|null>(null),[open,setOpen]=useState(false),[groupBy,setGroupBy]=useState<'date'|'medication'>('date');
 const [period,setPeriod]=useState<CarePeriod|null>(null),[session,setSession]=useState<CareSession|null>(null),[selected,setSelected]=useState<readonly string[]>([]),[adding,setAdding]=useState(false),[issue,setIssue]=useState('');
 const effectivePeriod=period??full.period;
 const view=useMemo(()=>projectCareContinuity(doses,scope,today,effectivePeriod??undefined),[doses,scope.user_id,scope.person_id,today,effectivePeriod?.from,effectivePeriod?.to]);
 const progress=session?careReviewProgress(session,scope,view.pending,verifiedKeys):{total:view.pending.length,reviewed:0,remaining:view.pending.length,changed:0};
 const openWorkspace=()=>{
  if(!ready)return;
  if(!session&&full.period){setPeriod(full.period);setSession({scope:{...scope},period:full.period,keys:full.pending.map(row=>homeReviewKey(row.review))});setSelected(full.pending.map(row=>homeReviewKey(row.review)));}
  setIssue('');setAdding(false);setOpen(true);trigger('light');
 };
 useEffect(()=>{if(returnRevision>0&&ready){setOpen(true);setAdding(false);}},[returnRevision,ready]);
 useEffect(()=>{
  if(!ready||typeof window==='undefined')return;
  const url=new URL(window.location.href);
  if(url.searchParams.get('open')!=='care-continuity')return;
  openWorkspace();url.searchParams.delete('open');window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash);
 },[ready]);
 const changePeriod=(next:CarePeriod)=>{
  setPeriod(next);setIssue('');const projection=projectCareContinuity(doses,scope,today,next);
  setSelected(projection.pending.map(row=>homeReviewKey(row.review)));setSession({scope:{...scope},period:next,keys:projection.pending.map(row=>homeReviewKey(row.review))});
 };
 const continueReview=()=>{
  try{if(!ready||!effectivePeriod||!validCarePeriod(effectivePeriod,today))throw Error('Confira o período selecionado.');const keys=selected.filter(key=>!verifiedKeys.includes(key));careReviewSelection(view.pending,scope,keys);onReview(keys);setOpen(false);trigger('light');}catch(error){setIssue(error instanceof Error?error.message:'Não foi possível abrir a revisão.');}
 };
 const groups=groupBy==='date'?view.byDate:view.byMedication;
 const selectedSet=new Set(selected),verifiedSet=new Set(verifiedKeys);
 const availableMedications=medications.filter(m=>m.id&&m.user_id===scope.user_id&&m.person_id===scope.person_id);
 const dateLabel=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'long'});
 const visible=ready&&full.pending.length>0&&dismissed!==signature&&!isCareSuggestionDismissed(scope,signature);
 return <>
  {visible&&<section data-vault-care-continuity className="space-y-3 rounded-[22px] border border-surface-border bg-surface p-4">
   <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ice/10 text-ice"><RotateCcw size={22}/></span><div className="min-w-0"><h2 className="font-display text-base font-semibold text-ink-primary">Retome sua rotina</h2><p className="mt-1 text-xs text-ink-muted">Existem registros anteriores para revisar.</p></div></div>
   <div className="flex items-center justify-between text-xs text-ink-secondary"><span>Período disponível</span><strong>{full.days.length} {full.days.length===1?'dia':'dias'}</strong></div>
   <button type="button" onClick={openWorkspace} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-ice px-3 text-sm font-semibold text-void">Revisar período<ChevronRight size={17}/></button>
   <button type="button" onClick={()=>{dismissCareSuggestion(scope,signature);setDismissed(signature);trigger('light');}} className="min-h-11 w-full text-xs text-ink-muted">Agora não</button>
  </section>}
  <BottomSheet isOpen={open} onClose={()=>setOpen(false)} title="Revisar período" titleIcon={<CalendarDays size={24}/>} subtitle="Organize acontecimentos anteriores." height="full" footer={<div className="space-y-2"><div className="flex justify-between text-xs text-ink-secondary"><span>Revisão do período</span><strong>{progress.reviewed} de {progress.total} revisados</strong></div><button type="button" disabled={!ready||!selected.some(key=>!verifiedSet.has(key))||!effectivePeriod||!validCarePeriod(effectivePeriod,today)} onClick={continueReview} className="min-h-12 w-full rounded-xl bg-ice px-3 text-sm font-semibold text-void disabled:opacity-40">Continuar revisão</button></div>}>
   <div className="space-y-4" data-vault-care-workspace>
    {effectivePeriod&&<section className="space-y-2 rounded-2xl border border-surface-border bg-surface-raised/50 p-3"><h3 className="text-xs font-semibold text-ink-secondary">Período selecionado</h3><div className="grid min-w-0 grid-cols-2 gap-2"><CustomDatePicker label="De" value={effectivePeriod.from} maxDate={full.period?.to} onChange={value=>changePeriod({...effectivePeriod,from:value})} className="min-w-0 text-xs"/><CustomDatePicker label="Até" value={effectivePeriod.to} minDate={effectivePeriod.from} maxDate={full.period?.to} onChange={value=>changePeriod({...effectivePeriod,to:value})} className="min-w-0 text-xs"/></div></section>}
    <div className="grid grid-cols-2 rounded-xl bg-surface-raised p-1" role="group" aria-label="Organização do período">{(['date','medication'] as const).map(kind=><button type="button" key={kind} aria-pressed={groupBy===kind} onClick={()=>setGroupBy(kind)} className={`min-h-11 rounded-lg px-2 text-xs font-semibold ${groupBy===kind?'bg-white/10 text-ink-primary':'text-ink-muted'}`}>{kind==='date'?'Por data':'Por medicamento'}</button>)}</div>
    {(!ready||progress.changed>0)&&<p role="status" className="rounded-xl border border-amber-300/25 p-3 text-xs text-amber-200">Alguns registros mudaram. Confira a lista atual antes de continuar. {effectivePeriod&&<button type="button" onClick={()=>changePeriod(effectivePeriod)} className="mt-2 block min-h-11 text-left font-semibold underline">Atualizar lista</button>}</p>}
    {(issue||full.error)&&<p role="alert" className="text-xs text-coral">{issue||full.error}</p>}
    {view.exceptions.length>0&&<p role="status" className="flex gap-2 rounded-xl border border-amber-300/25 p-3 text-xs text-amber-200"><AlertCircle size={17} className="shrink-0"/>Há registros que precisam de conferência individual. Eles permanecem nas doses pendentes.<button type="button" onClick={()=>{setOpen(false);onIndividual();}} className="min-h-11 font-semibold underline">Conferir pendências</button></p>}
    {groups.map(group=><section key={group.id} className="space-y-2"><div className="flex items-center justify-between gap-2 text-xs"><h3 className="min-w-0 break-words font-semibold text-ink-secondary">{groupBy==='date'?dateLabel(group.id):group.items[0].nome}</h3><span className="shrink-0 text-ink-muted">{group.items.length} {group.items.length===1?'pendência':'pendências'}</span></div>{group.items.map(dose=>{const key=homeReviewKey(dose.review);return <label key={key} className="flex min-h-16 items-center gap-3 rounded-2xl border border-surface-border bg-surface px-3 py-2"><input type="checkbox" checked={selectedSet.has(key)} onChange={event=>setSelected(keys=>event.target.checked?[...new Set([...keys,key])]:keys.filter(item=>item!==key))} className="size-5 shrink-0 accent-teal-300" aria-label={`Selecionar ${dose.nome}, ${dose.data}, ${dose.horario}`}/><MedicationFormatIcon formato={dose.formato} cores={dose.cores} size={24}/><span className="min-w-0 flex-1"><strong className="block break-words text-sm text-ink-primary">{dose.nome}</strong><span className="block text-xs text-ink-muted">{groupBy==='medication'?dateLabel(dose.data)+' · ':''}{dose.horario} · Aguardando revisão</span></span></label>;})}</section>)}
    {groups.length===0&&<p className="rounded-xl bg-surface p-4 text-sm text-ink-muted">Não há registros disponíveis neste período. Isso não confirma acontecimentos anteriores.</p>}
    <button type="button" onClick={()=>setAdding(value=>!value)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-surface-border px-3 text-xs font-semibold text-ink-secondary"><Plus size={17}/>Adicionar outro registro ocorrido</button>
    {adding&&<section className="space-y-2 rounded-2xl border border-surface-border p-3"><h3 className="text-sm font-semibold text-ink-primary">Qual medicamento?</h3>{availableMedications.map(m=><button type="button" key={m.id} onClick={()=>{setOpen(false);onAdd(m.id!);}} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-surface-border px-3 text-left text-xs text-ink-primary"><span className="break-words">{m.nome}</span><ChevronRight size={16} className="shrink-0"/></button>)}{availableMedications.length===0&&<p className="text-xs text-ink-muted">Nenhum medicamento disponível para esta pessoa.</p>}</section>}
    <p className="text-[11px] leading-relaxed text-ink-muted">Selecionar não registra uma ocorrência. Confirme somente o que aconteceu, com a data e o horário reais.</p>
   </div>
  </BottomSheet>
 </>;
}
