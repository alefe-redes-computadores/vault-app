"use client";
import {useEffect,useState} from 'react';
import {History,ChevronDown,Trash2} from 'lucide-react';
import {ConfirmationModal} from '@/components/ConfirmationModal';
import type {DraftStorage} from '@/hooks/useVitalDraft';
import type {DraftKind,DraftRecord} from '@/lib/vital/drafts';
import type {Scope} from '@/lib/vital/model';
import {button,panel,useVitalAction} from './VitalPrimitives';
export function VitalDraftRecovery<T>({storage,scope,kind,validate,onRecover,disabled=false}:{storage:DraftStorage;scope:Scope;kind:DraftKind;validate:(v:unknown)=>T;onRecover:(record:DraftRecord,value:T)=>void;disabled?:boolean}){
 type Listed=Awaited<ReturnType<DraftStorage['list']>>[number];
 const [rows,setRows]=useState<(Listed&{label:string})[]>([]),[error,setError]=useState(false);const action=useVitalAction();const [discard,setDiscard]=useState<Listed|null>(null);
 const label=(value:unknown)=>{
  const payload=value as {data?:{title?:string;day?:string;kind?:string;custom_label?:string;items?:unknown[];clock?:{stopped_ms:number|null}|null};name?:string}|null;
  const d=payload?.data;
  if(kind==='workout')return d?.title?.trim()|| (d?.clock?.stopped_ms===null?'Treino com cronômetro em andamento':'Treino não concluído');
  if(kind==='meal'||kind==='meal_f2')return d?.custom_label?.trim()||'Refeição não concluída';
  return payload?.name?.trim()||(kind==='training_plan'?'Ficha de treino':kind==='nutrition_plan'?'Plano alimentar':'Receita');
 };
 useEffect(()=>{let active=true;storage.list(scope,kind).then(async r=>{const enriched=await Promise.all(r.map(async row=>{let name=label(null);try{const loaded=await storage.load(scope,row.id,kind,validate);if(loaded)name=label(loaded.value);}catch{/* Invalid drafts remain visible and explicitly discardable. */}return {...row,label:name};}));if(active){setRows(enriched.sort((a,b)=>b.updated_at-a.updated_at));setError(false);}}).catch(()=>{if(active)setError(true);});return()=>{active=false;};},[storage,scope.user_id,scope.person_id,kind,disabled]);
 if(disabled||!rows.length&&!error)return null;

 return <section className={panel}><details className="group"><summary className="flex min-h-11 cursor-pointer list-none items-center gap-2"><History size={18} className="text-ice"/><span className="flex-1 font-semibold">Rascunhos neste dispositivo</span><span className="text-xs text-ink-muted">{rows.length}</span><ChevronDown size={17} className="text-ink-muted group-open:rotate-180"/></summary>
 <p className="pb-2 text-xs text-ink-muted">Não sincronizados · retome ou descarte quando desejar.</p>
 {error&&<p role="alert" className="text-sm text-coral">Não foi possível consultar os rascunhos.</p>}
 {rows.map(r=><div key={r.id} className="flex min-w-0 items-center gap-2 border-t border-surface-border py-2"><button type="button" disabled={action.busy} className="min-h-11 min-w-0 flex-1 text-left" onClick={()=>action.run(async()=>{const result=await storage.load(scope,r.id,kind,validate);if(!result)throw Error('Rascunho expirou ou não está disponível.');return result;},'Rascunho recuperado',x=>onRecover(x.record,x.value))}><strong className="block break-words text-sm">{r.label}</strong><span className="block text-xs text-ink-muted">{new Date(r.updated_at).toLocaleString('pt-BR')} · Retomar</span></button><button type="button" aria-label="Descartar rascunho" disabled={action.busy} onClick={()=>setDiscard(r)} className="grid size-11 shrink-0 place-items-center rounded-xl text-coral"><Trash2 size={17}/></button></div>)}
 </details>{action.error&&<p role="alert" className="text-xs text-coral">{action.error}</p>}<ConfirmationModal aboveSheet isOpen={!!discard} onClose={()=>setDiscard(null)} onConfirm={async()=>{if(discard)await action.run(()=>storage.discard(scope,discard.id,discard.draft_revision),'Rascunho descartado',()=>{setRows(old=>old.filter(row=>row.id!==discard.id));setDiscard(null);});}} title="Descartar rascunho?" message="Somente este rascunho local será removido. Registros salvos e sincronizados serão preservados." type="danger" isLoading={action.busy}/></section>;
}
