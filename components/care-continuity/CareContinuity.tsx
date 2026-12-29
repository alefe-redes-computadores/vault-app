'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {CalendarDays,ChevronRight,ChevronDown,Plus,AlertCircle} from 'lucide-react';
import {BottomSheet} from '@/components/ui/BottomSheet';
import {SelectionModal} from '@/components/SelectionModal';
import {CustomDatePicker} from '@/components/DatePicker';
import {homeReviewKey} from '@/lib/dose-premium/home-review';
import type {PendingDose} from '@/components/PendingDosesModal';
import type {ReviewScopeR3} from '@/lib/dose-premium/review-selection-r3';
import {careReviewProgress,careReviewSelection,careSuggestionSignature,projectCareContinuity,validCarePeriod,type CarePeriod,type CareSession} from '@/lib/care-continuity/review';
import {useCareOpportunityDismissals} from '@/lib/care-continuity/discovery';
import {useVaultDiscoveryPreferences} from '@/hooks/useVaultDiscoveryPreferences';
import {useCareSessionState} from '@/lib/care-continuity/session';
import {useCareDraftJournal} from '@/lib/care-continuity/use-draft-journal';
import {useExperiencePreferences} from '@/components/ExperiencePreferencesProvider';
import dynamic from 'next/dynamic';
const QuickDoseModal=dynamic(()=>import('@/components/saude/QuickDoseModal').then(module=>module.QuickDoseModal),{ssr:false});
import {HealthTimePicker} from '@/components/saude/HealthTimePicker';
import {addCareLooseDraft,looseDraftProgress,applyCareLooseDraftCheckpoint,careDraftResumeSignature,type CareLooseDraft} from '@/lib/care-continuity/drafts';
import {useHapticFeedback} from '@/lib/haptics';

type Medication={id?:string;nome:string;user_id?:string;person_id?:string};
export function CareContinuity({scope,today,ready,doses,verifiedKeys,returnRevision,onReview,onAdd,onIndividual,medications}:{scope:ReviewScopeR3;today:string;ready:boolean;doses:PendingDose[];verifiedKeys:readonly string[];returnRevision:number;onReview:(keys:readonly string[])=>void;onAdd:(id:string)=>void;onIndividual:()=>void;medications:readonly Medication[]}){
 const {trigger}=useHapticFeedback();
 const {values}=useExperiencePreferences();
 const comfortable=values.medication_density==='comfortable';
 const sessionScope=JSON.stringify([scope.user_id,scope.person_id]);
 const useScopedState=<T,>(field:string,initial:T)=>useCareSessionState<T>(sessionScope,field,initial);
 const journal=useCareDraftJournal(scope,today,ready),drafts=journal.drafts,setDrafts=journal.update;
 const [editor,setEditor]=useScopedState<string|null>('editor',null),[draftMed,setDraftMed]=useState(''),[pickingMedication,setPickingMedication]=useState(false),[draftDay,setDraftDay]=useState(''),[draftHour,setDraftHour]=useState(''),[expanded,setExpanded]=useScopedState<Record<string,boolean>>('expanded',{}),[limits,setLimits]=useScopedState<Record<string,number>>('limits',{});
 const [draftSelection,setDraftSelection]=useScopedState<readonly string[]>('draftSelection',[]);
 const [credited,setCredited]=useScopedState<readonly string[]>('credited',[]);
 useEffect(()=>{setCredited(old=>verifiedKeys.every(key=>old.includes(key))?old:[...new Set([...old,...verifiedKeys])]);},[verifiedKeys]);
 const persistedEditor=useRef(false);
 const activeDraft=drafts.find(row=>row.id===editor);
 // Keep the initial editor input stable across local checkpoint writes.
 // Reopening a different editor takes a new seed, not a new clinical fact.
 const editorSeed=useRef<CareLooseDraft|null>(null);
 if(!activeDraft)editorSeed.current=null;else if(editorSeed.current?.id!==activeDraft.id)editorSeed.current=activeDraft;
 const seed=editorSeed.current;
 const looseProgress=looseDraftProgress(drafts,scope);
 const full=useMemo(()=>projectCareContinuity(doses,scope,today),[doses,scope.user_id,scope.person_id,today]);
 const signature=useMemo(()=>careSuggestionSignature(full.pending,scope,today),[full,scope.user_id,scope.person_id,today]);
 const resumeSignature=useMemo(()=>careDraftResumeSignature(drafts,scope),[drafts,scope.user_id,scope.person_id]);
 const dismissal=useCareOpportunityDismissals(scope,[{id:"care",signature},...(resumeSignature?[{id:"care-resume",signature:resumeSignature}]:[])]);
 const opportunity={ready:dismissal.ready,dismissed:dismissal.dismissed.has("care"),dismiss:()=>dismissal.dismiss("care")};
 const resumeOpportunity={ready:dismissal.ready&&!!resumeSignature,dismissed:dismissal.dismissed.has("care-resume"),dismiss:()=>dismissal.dismiss("care-resume")};
 const discovery=useVaultDiscoveryPreferences(scope.user_id,scope.person_id);
 const [open,setOpen]=useState(false),[groupBy,setGroupBy]=useScopedState<'date'|'medication'>('groupBy','date');
 const [period,setPeriod]=useScopedState<CarePeriod|null>('period',null),[session,setSession]=useScopedState<CareSession|null>('session',null),[selected,setSelected]=useScopedState<readonly string[]>('selected',[]),[adding,setAdding]=useState(false),[periodEditing,setPeriodEditing]=useState(false),[issue,setIssue]=useState('');
 const scrollPosition=useRef(0);
 const [savedScroll,setSavedScroll]=useScopedState<number>('scroll',0);
 const workspaceRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const parent=workspaceRef.current?.parentElement;if(!parent)return;parent.scrollTop=savedScroll;const save=()=>{scrollPosition.current=parent.scrollTop;};parent.addEventListener('scroll',save,{passive:true});return()=>{parent.removeEventListener('scroll',save);setSavedScroll(scrollPosition.current);};},[open]);
 const effectivePeriod=period??full.period;
 const view=useMemo(()=>projectCareContinuity(doses,scope,today,effectivePeriod??undefined),[doses,scope.user_id,scope.person_id,today,effectivePeriod?.from,effectivePeriod?.to]);
 const progress=session?careReviewProgress(session,scope,view.pending,credited):{total:view.pending.length,reviewed:0,remaining:view.pending.length,changed:0};
 const openWorkspace=()=>{
  if(!ready)return;
  if(!session&&full.period){setPeriod(full.period);setSession({scope:{...scope},period:full.period,keys:full.pending.map(row=>homeReviewKey(row.review))});setSelected(full.pending.map(row=>homeReviewKey(row.review)));}
  setIssue('');setAdding(false);setOpen(true);trigger('light');
 };
 const handledReturnRevision=useRef(0);
 useEffect(()=>{if(returnRevision>handledReturnRevision.current&&ready){handledReturnRevision.current=returnRevision;setOpen(true);setAdding(false);}},[returnRevision,ready]);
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
  try{const nextDraft=drafts.find(row=>draftSelection.includes(row.id)&&row.status!=='persisted');const pendingKeys=selected.filter(key=>!credited.includes(key));if(!pendingKeys.length&&nextDraft){if(journal.status!=='ready'||!medications.some(m=>m.id===nextDraft.medicationId&&m.user_id===scope.user_id&&m.person_id===scope.person_id))throw Error('Confira o rascunho e o medicamento antes de continuar.');setEditor(nextDraft.id);setOpen(false);return;}if(!ready||!effectivePeriod||!validCarePeriod(effectivePeriod,today))throw Error('Confira o período selecionado.');const keys=pendingKeys;careReviewSelection(view.pending,scope,keys);onReview(keys);setOpen(false);trigger('light');}catch(error){setIssue(error instanceof Error?error.message:'Não foi possível abrir a revisão.');}
 };
 const groups=groupBy==='date'?view.byDate:view.byMedication;
 const verifiedSet=useMemo(()=>new Set(credited),[credited]);
 const selectedSet=useMemo(()=>new Set(selected),[selected]);
 const reviewedCount=progress.reviewed+looseProgress.persisted,totalCount=progress.total+drafts.length;
 const reviewOne=(key:string)=>{try{careReviewSelection(view.pending,scope,[key]);onReview([key]);setOpen(false);trigger('light');}catch(error){setIssue(error instanceof Error?error.message:'Confira o registro novamente.');}};
 const availableMedications=medications.filter(m=>m.id&&m.user_id===scope.user_id&&m.person_id===scope.person_id);
 const dateLabel=(day:string)=>new Date(day+'T12:00:00').toLocaleDateString('pt-BR',{day:'2-digit',month:'long',...(day.slice(0,4)!==today.slice(0,4)?{year:'numeric' as const}:{})});
 const allowHome=ready&&opportunity.ready&&!opportunity.dismissed&&discovery.ready&&discovery.values.home;
 const visible=allowHome&&full.pending.length>0;
 const unfinishedDrafts=looseProgress.drafts+looseProgress.reviewed;
 const resumeDrafts=ready&&journal.status==="ready"&&discovery.ready&&discovery.values.home&&resumeOpportunity.ready&&!resumeOpportunity.dismissed&&full.pending.length===0&&unfinishedDrafts>0;
 return <>
  {visible&&<section data-vault-care-continuity className="space-y-3 rounded-[22px] border border-violet-300/35 bg-violet-400/[.06] p-4">
   <div className="flex items-start gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-violet-400/15 text-violet-300"><CalendarDays size={22}/></span><div className="min-w-0"><h2 className="font-display text-base font-semibold text-ink-primary">Retome sua rotina</h2><p className="mt-1 text-xs text-ink-muted">Existem registros anteriores para revisar.</p></div></div>
   <div className="flex min-h-12 items-center justify-between rounded-xl bg-surface-raised/70 px-3 text-xs text-ink-secondary"><span>Período disponível</span><strong>{full.days.length} {full.days.length===1?'dia':'dias'}</strong></div>
   <button type="button" onClick={openWorkspace} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-400 px-3 text-sm font-semibold text-void">Revisar período</button>
   <button type="button" onClick={()=>{opportunity.dismiss();trigger('light');}} className="min-h-11 w-full text-xs text-ink-muted">Agora não</button>
  </section>}
  {resumeDrafts&&<section data-vault-care-resume className="flex items-center gap-2 rounded-xl border border-violet-300/25 px-3">
   <button type="button" onClick={openWorkspace} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-left text-sm text-violet-300"><CalendarDays size={18} className="shrink-0"/><span className="min-w-0 flex-1">Retomar revisão<span className="block text-xs text-ink-muted">{unfinishedDrafts} {unfinishedDrafts===1?'rascunho pendente':'rascunhos pendentes'}</span></span><ChevronRight size={16} className="shrink-0"/></button>
   <button type="button" onClick={()=>{resumeOpportunity.dismiss();trigger('light');}} className="min-h-11 shrink-0 px-2 text-xs text-ink-muted">Agora não</button>
  </section>}
  <BottomSheet isOpen={open} onClose={()=>setOpen(false)} title="Revisar período" subtitle="Organize acontecimentos anteriores." height="full" footer={<div className="space-y-2"><div className="flex justify-between text-xs text-ink-secondary"><span>Revisão do período</span><strong>{reviewedCount} de {totalCount} revisados</strong></div><div role="progressbar" aria-label="Progresso do período" aria-valuemin={0} aria-valuemax={Math.max(1,totalCount)} aria-valuenow={reviewedCount} className="h-2 overflow-hidden rounded-full bg-surface-raised"><div className="h-full rounded-full bg-ice" style={{width:100*reviewedCount/Math.max(1,totalCount)+"%"}}/></div><button type="button" disabled={!ready||(!selected.some(key=>!verifiedSet.has(key))&&!drafts.some(row=>draftSelection.includes(row.id)&&row.status!=='persisted'))} onClick={continueReview} className="min-h-12 w-full rounded-xl bg-ice px-3 text-sm font-semibold text-void disabled:opacity-40">Continuar revisão</button></div>}>
   <div ref={workspaceRef} className="space-y-4" data-vault-care-workspace>
    <div className="grid min-w-0 grid-cols-3 gap-2" aria-label="Resumo do período">{[{label:"Registros",value:totalCount,tone:"text-ink-primary"},{label:"Dias",value:view.days.length,tone:"text-sky-300"},{label:"Revisados",value:reviewedCount,tone:"text-emerald-300"}].map(metric=><div key={metric.label} className="flex min-h-[84px] min-w-0 flex-col items-center justify-center gap-2 rounded-[16px] border border-surface-border/50 bg-surface-raised px-1.5 py-3 text-center"><strong className={"text-xl font-semibold tabular-nums "+metric.tone}>{metric.value}</strong><span className="break-words text-[11px] leading-tight text-ink-muted">{metric.label}</span></div>)}</div>
    {effectivePeriod&&<section className="space-y-2 rounded-2xl border border-surface-border bg-surface-raised/50 p-3"><h3 className="text-xs font-semibold text-ink-secondary">Período selecionado</h3><button type="button" aria-expanded={periodEditing} onClick={()=>setPeriodEditing(value=>!value)} className="flex min-h-12 w-full items-center gap-3 text-left text-sm font-semibold text-ink-primary"><CalendarDays size={21} className="shrink-0 text-sky-400"/><span className="min-w-0 flex-1 break-words">{effectivePeriod.from===effectivePeriod.to?dateLabel(effectivePeriod.from):`${effectivePeriod.from.slice(0,7)===effectivePeriod.to.slice(0,7)?effectivePeriod.from.slice(8):dateLabel(effectivePeriod.from)} a ${dateLabel(effectivePeriod.to)}`}</span><ChevronDown size={18} className="shrink-0 text-ink-muted"/></button>{periodEditing&&<div className="grid min-w-0 grid-cols-2 gap-2"><CustomDatePicker label="De" value={effectivePeriod.from} maxDate={full.period?.to} onChange={value=>changePeriod({...effectivePeriod,from:value})} className="min-w-0 text-xs"/><CustomDatePicker label="Até" value={effectivePeriod.to} minDate={effectivePeriod.from} maxDate={full.period?.to} onChange={value=>changePeriod({...effectivePeriod,to:value})} className="min-w-0 text-xs"/></div>}</section>}
    <div className="grid grid-cols-2 rounded-xl bg-surface-raised p-1" role="group" aria-label="Organização do período">{(['date','medication'] as const).map(kind=><button type="button" key={kind} aria-pressed={groupBy===kind} onClick={()=>setGroupBy(kind)} className={`min-h-11 rounded-lg px-2 text-xs font-semibold ${groupBy===kind?'bg-white/10 text-ink-primary':'text-ink-muted'}`}>{kind==='date'?'Por data':'Por medicamento'}</button>)}</div>
    {(!ready||progress.changed>0)&&<p role="status" className="rounded-xl border border-amber-300/25 p-3 text-xs text-amber-200">Alguns registros mudaram. Confira a lista atual antes de continuar. {effectivePeriod&&<button type="button" onClick={()=>changePeriod(effectivePeriod)} className="mt-2 block min-h-11 text-left font-semibold underline">Atualizar lista</button>}</p>}
    {journal.status==='saving'&&<p role="status" className="text-xs text-ink-muted">Preservando rascunhos neste aparelho…</p>}
    {journal.status==='error'&&<p role="alert" className="text-xs text-amber-200">Não foi possível preservar os rascunhos. Os registros confirmados não foram alterados. <button type="button" className="min-h-11 underline" onClick={journal.reload}>Reabrir rascunhos salvos</button></p>}
    {journal.expired&&<p className="text-xs text-ink-muted">A sessão anterior expirou. Revise os registros atuais antes de continuar.</p>}
    {(issue||full.error)&&<p role="alert" className="text-xs text-coral">{issue||full.error}</p>}
    {view.exceptions.length>0&&<p role="status" className="flex gap-2 rounded-xl border border-amber-300/25 p-3 text-xs text-amber-200"><AlertCircle size={17} className="shrink-0"/>Há registros que precisam de conferência individual. Eles permanecem nas doses pendentes.<button type="button" onClick={()=>{setOpen(false);onIndividual();}} className="min-h-11 font-semibold underline">Conferir pendências</button></p>}
    {(view.pending.length>0||drafts.length>0)&&<div className="flex items-center justify-between gap-2 text-xs text-ink-secondary"><span>{selected.filter(key=>!verifiedSet.has(key)).length+drafts.filter(row=>draftSelection.includes(row.id)&&row.status!=='persisted').length} selecionados</span><button type="button" className="min-h-11 px-2 text-ice" onClick={()=>{const clear=selected.length>0||draftSelection.length>0;setSelected(clear?[]:view.pending.map(row=>homeReviewKey(row.review)));setDraftSelection(clear?[]:drafts.filter(row=>row.status!=='persisted').map(row=>row.id));}}>{selected.length||draftSelection.length?'Desmarcar todos':'Selecionar todos'}</button></div>}
    {groups.map((group,index)=>{const groupKey=groupBy+':'+group.id,isExpanded=expanded[groupKey]??(groups.length<4||index===0),limit=limits[groupKey]??30;return <section key={groupKey} className="overflow-hidden rounded-2xl border border-surface-border bg-surface-raised/30"><button type="button" aria-expanded={isExpanded} onClick={()=>setExpanded(old=>({...old,[groupKey]:!isExpanded}))} className="flex min-h-14 w-full items-center gap-2 px-3 py-2 text-left text-xs"><CalendarDays size={19} className="shrink-0 text-violet-300"/><span className="min-w-0 flex-1 break-words font-semibold text-ink-primary">{groupBy==='date'?dateLabel(group.id):group.items[0].nome}</span><span className="shrink-0 text-ink-muted">{group.items.length}</span><ChevronDown size={17} className={isExpanded?'rotate-180':''}/></button>{isExpanded&&<div className="divide-y divide-surface-border px-3">{group.items.slice(0,limit).map(dose=>{const key=homeReviewKey(dose.review);return <div data-care-record key={key} className={`flex items-center gap-2 ${comfortable?'min-h-20 py-2':'min-h-14'}`}><label className="grid size-11 shrink-0 place-items-center"><input type="checkbox" aria-label={`Selecionar ${dose.nome}, ${dose.data}, ${dose.horario}`} checked={selectedSet.has(key)} disabled={verifiedSet.has(key)} onChange={()=>setSelected(old=>old.includes(key)?old.filter(value=>value!==key):[...old,key])} className="size-5 accent-violet-400"/></label><button type="button" onClick={()=>reviewOne(key)} className="flex min-h-14 min-w-0 flex-1 items-center gap-2 py-2 text-left"><span className="min-w-0 flex-1"><strong className="block break-words text-sm text-ink-primary">{dose.nome}</strong><span className="block text-xs text-ink-muted">{groupBy==='medication'?dateLabel(dose.data)+' · ':''}{dose.horario} · Aguardando revisão</span></span><ChevronRight size={17} className="shrink-0 text-ink-muted"/></button></div>;})}{group.items.length>limit&&<button type="button" className="min-h-11 w-full text-xs text-ice" onClick={()=>setLimits(old=>({...old,[groupKey]:limit+30}))}>Mostrar mais ({group.items.length-limit})</button>}</div>}</section>;})}
    {groups.length===0&&<p className="rounded-xl bg-surface p-4 text-sm text-ink-muted">Não há registros disponíveis neste período. Isso não confirma acontecimentos anteriores.</p>}
    <button type="button" disabled={journal.status!=='ready'} onClick={()=>setAdding(value=>!value)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-surface-border px-3 text-xs font-semibold text-ink-secondary"><Plus size={17}/>Adicionar outro registro ocorrido</button>
    {adding&&<section className="space-y-3 rounded-2xl border border-surface-border p-3"><h3 className="text-sm font-semibold text-ink-primary">Novo rascunho</h3><button type="button" aria-label="Medicamento do registro" onClick={()=>{setPickingMedication(true);setOpen(false);}} className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-surface-raised px-3 text-left text-sm text-ink-primary"><span>{availableMedications.find(m=>m.id===draftMed)?.nome??'Escolha o medicamento'}</span><ChevronDown size={16}/></button><CustomDatePicker label="Data do acontecimento" value={draftDay} maxDate={today} onChange={setDraftDay}/><HealthTimePicker value={draftHour} onChange={setDraftHour}/><button type="button" disabled={journal.status!=='ready'} className="min-h-11 w-full rounded-xl bg-violet-400/15 px-3 text-sm text-violet-300" onClick={()=>{try{if(!availableMedications.some(m=>m.id===draftMed))throw Error('Escolha um medicamento desta pessoa.');const pending=full.pending.find(row=>row.medicamentoId===draftMed&&row.data===draftDay&&row.horario===draftHour);if(pending){reviewOne(homeReviewKey(pending.review));return;}const added=setDrafts(old=>addCareLooseDraft(old,{id:crypto.randomUUID(),scope:{...scope},medicationId:draftMed,day:draftDay,hour:draftHour,status:'draft'},scope,today));if(!added)throw Error('Não foi possível adicionar o rascunho agora. Confira a sessão e tente novamente.');setPeriod(old=>({from:old&&old.from<draftDay?old.from:draftDay,to:old&&old.to>draftDay?old.to:draftDay}));setAdding(false);setIssue('');}catch(error){setIssue(error instanceof Error?error.message:'Confira o rascunho.');}}}>Adicionar à sessão</button><p className="text-xs text-ink-muted">Rascunhos ainda precisam da sua confirmação. Nenhum acontecimento é registrado nesta etapa.</p></section>}
    {drafts.length>0&&<section className="space-y-2"><h3 className="text-xs font-semibold text-ink-secondary">Registros adicionados · {looseProgress.persisted} de {drafts.length} persistidos</h3>{drafts.map(draft=><div key={draft.id} className="flex items-center gap-2 rounded-xl bg-surface-raised px-3"><label className="grid size-11 shrink-0 place-items-center"><input type="checkbox" aria-label={`Selecionar rascunho ${draft.day}, ${draft.hour}`} checked={draftSelection.includes(draft.id)} disabled={draft.status==='persisted'} onChange={()=>setDraftSelection(old=>old.includes(draft.id)?old.filter(id=>id!==draft.id):[...old,draft.id])} className="size-5 accent-violet-400"/></label><button type="button" disabled={draft.status==='persisted'||journal.status!=='ready'||!availableMedications.some(m=>m.id===draft.medicationId)} onClick={()=>{setEditor(draft.id);setOpen(false);}} className="min-h-14 min-w-0 flex-1 py-2 text-left"><strong className="block break-words text-sm text-ink-primary">{availableMedications.find(m=>m.id===draft.medicationId)?.nome??'Medicamento'}</strong><span className="block text-xs text-ink-muted">{dateLabel(draft.day)} · {draft.hour} · {draft.status==='persisted'?'Persistido neste dispositivo':draft.status==='reviewed'?'Revisado · confirmação pendente':'Rascunho'}</span></button>{draft.status!=='persisted'&&<button type="button" aria-label="Remover rascunho" disabled={journal.status!=='ready'} onClick={()=>setDrafts(old=>old.filter(row=>row.id!==draft.id))} className="min-h-11 px-2 text-xs text-ink-muted">Remover</button>}</div>)}</section>}
    <details className="text-[11px] text-ink-muted"><summary className="min-h-10 cursor-pointer py-2">Sobre esta revisão</summary><p>Selecionar não registra uma ocorrência. Confirme somente o que aconteceu, com a data e o horário reais.</p></details>
   </div>
  </BottomSheet>
  {pickingMedication&&<SelectionModal isOpen onClose={()=>{setPickingMedication(false);setOpen(true);}} onSelect={medication=>setDraftMed(medication.id!)} items={availableMedications} title="Medicamento do registro" placeholder="Buscar medicamento" getItemId={medication=>medication.id!} getItemLabel={medication=>medication.nome} renderItem={medication=><span className="break-words text-sm">{medication.nome}</span>}/>}
  {activeDraft&&seed&&<QuickDoseModal key={activeDraft.id} isOpen={true} preselectedMedicamentoId={seed.medicationId} initialSlot={{day:seed.day,hour:seed.hour}} sessionDraft={seed.paused} onHistoryNavigation={()=>setOpen(false)} onSessionCheckpoint={paused=>setDrafts(old=>applyCareLooseDraftCheckpoint(old,activeDraft.id,paused,scope,today))} onSessionDraft={paused=>setDrafts(old=>applyCareLooseDraftCheckpoint(old,activeDraft.id,paused,scope,today))} prepareCareCommit={paused=>journal.prepareCommit(activeDraft.id,paused)} settleCareCommit={record=>journal.settleCommit(activeDraft.id,record)} onPersisted={()=>{persistedEditor.current=true;}} onClose={()=>{const next=persistedEditor.current?drafts.find(row=>row.id!==activeDraft.id&&draftSelection.includes(row.id)&&row.status!=='persisted'):null;persistedEditor.current=false;setEditor(next?.id??null);setOpen(!next);}}/>}
 </>;
}
