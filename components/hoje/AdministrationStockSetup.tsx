"use client";
import {useEffect,useRef,useState} from 'react';
import {db} from '@/lib/db';
import {operationFeedback} from '@/lib/user-operation-feedback';
import {medicamentosRepository} from '@/lib/repositories/medicamentos';
import {homeDoseDefaultKey,readHomeDoseDefault,canonicalHomeDoseDefault,retireAcknowledgedHomeDoseDefault,administrationReview,type AdministrationMedication,type HomeDoseReview} from '@/lib/dose-premium/home-review';
import {captureStockCount,cycleIdentity,explicitStockUnit,type StockCountSnapshot} from '@/lib/dose-premium/stock-cycle';
import {readDoseUnit} from '@/lib/dose-premium/historical-unit';
import {DoseHistoricalUnitField,unitDraftSnapshot,type UnitDraft} from './DoseHistoricalUnitField';
/** Existing canonical medication writer and count transaction only. */
export function AdministrationStockSetup({review,draft,reviewed,disabled=false,onBusy,autoMigrate=true}:{review:HomeDoseReview;draft:UnitDraft;reviewed:boolean;disabled?:boolean;onBusy:(busy:boolean)=>void;autoMigrate?:boolean}){
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[count,setCount]=useState<{key:string;expected:StockCountSnapshot;value:string;unit:string}|null>(null);
 const lock=useRef(false),attempt=useRef<string|null>(null),key=homeDoseDefaultKey(review),row=review.stockRow;
 const busyState=(value:boolean)=>{lock.current=value;setBusy(value);onBusy(value);};
 const persist=async(onlyIfAbsent:boolean)=>{
  if(!key||!review.presentation||lock.current||disabled)return;
  busyState(true);setNotice('');
  try{const unit=onlyIfAbsent?readHomeDoseDefault(review,window.localStorage):unitDraftSnapshot(draft);
   if(!unit||readDoseUnit(unit).state!=='known'){setNotice('Confira a unidade.');return;}
   await medicamentosRepository.saveHabitualDoseUnit(review.scope.medicamento_id,review.scope.person_id,review.presentation,unit,onlyIfAbsent);setNotice('Unidade habitual salva no cadastro; aguardando sincronização. Nenhuma tomada registrada.');}
  catch(error){setNotice(operationFeedback(error,'Não foi possível confirmar a preferência'));}
  finally{busyState(false);}
 };
 useEffect(()=>{if(typeof window==='undefined'||!key)return;retireAcknowledgedHomeDoseDefault(review,window.localStorage);if(autoMigrate&&attempt.current!==key&&!disabled&&!busy&&review.habitual===undefined&&readHomeDoseDefault(review,window.localStorage)){attempt.current=key;void persist(true);}},[key,disabled,busy,review.habitual,review.stockRow?.synced,autoMigrate]);
 const openCount=async()=>{
  if(!key||disabled||lock.current)return;
  busyState(true);setNotice('');
  try{const live=await db.medicamentos.get(review.scope.medicamento_id);if(!live||live.user_id!==review.scope.user_id||live.person_id!==review.scope.person_id||!explicitStockUnit(live.estoque_unidade_medida)){setNotice('Confira o cadastro e a unidade do estoque.');return;}setCount({key,expected:captureStockCount(live),value:'',unit:live.estoque_unidade_medida!});}
  catch(error){setNotice(operationFeedback(error,'Não foi possível consultar o estoque'));}finally{busyState(false);}
 };
 const saveCount=async()=>{
  if(!count||count.key!==key||disabled||lock.current)return;
  if(!/^\d+(?:[.,]\d+)?$/.test(count.value.trim())){setNotice('Informe o saldo físico atual.');return;}
  busyState(true);setNotice('');
  try{await medicamentosRepository.confirmStockCount(review.scope.medicamento_id,review.scope.person_id,Number(count.value.replace(',','.')),count.expected);setCount(null);setNotice('Contagem física registrada neste aparelho. O escritor conferirá o instante da tomada antes de criar uma baixa. Aguardando sincronização.');}
  catch(error){setNotice(operationFeedback(error,'Não foi possível confirmar a contagem',true));}finally{busyState(false);}
 };
 if(!key)return null;
 const savedUnit=canonicalHomeDoseDefault(review);
 const draftChanged= !savedUnit||draft.code!==savedUnit.unidade_dose||(draft.code==='custom'&&draft.customLabel.trim()!==(savedUnit.unidade_dose_rotulo??''));
 const needsCount=Boolean(row&&!cycleIdentity(row.estoque_ciclo_id)&&explicitStockUnit(row.estoque_unidade_medida));
 return <section className="space-y-2" aria-label="Cadastro habitual e regularização do estoque">
  {reviewed&&draft.code!==null&&draftChanged&&<button type="button" disabled={disabled||busy} onClick={()=>void persist(false)} className="min-h-11 w-full rounded-xl border border-ice/40 px-3 text-xs font-semibold text-ice disabled:opacity-40">{canonicalHomeDoseDefault(review)?'Atualizar unidade habitual no cadastro':'Salvar unidade habitual no cadastro'}</button>}
  {needsCount&&<div className="space-y-2 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3 text-xs text-amber-200"><p>O saldo cadastrado ainda não possui contagem confirmada. Regularize uma vez neste medicamento, sem criar uma tomada.</p>{count?.key===key?<><label className="block">Saldo físico atual ({count.unit})<input value={count.value} inputMode="decimal" disabled={disabled||busy} onChange={e=>setCount({...count,value:e.target.value})} className="mt-1 min-h-11 w-full rounded-lg border border-surface-border bg-surface px-3 text-base"/></label><button type="button" disabled={disabled||busy} onClick={()=>void saveCount()} className="min-h-11 w-full rounded-xl bg-ice font-semibold text-void disabled:opacity-40">Confirmar contagem física</button><button type="button" disabled={busy} onClick={()=>setCount(null)} className="min-h-11">Cancelar</button></>:<button type="button" disabled={disabled||busy} onClick={()=>void openCount()} className="min-h-11 w-full rounded-xl border border-amber-400/40 disabled:opacity-40">Regularizar estoque</button>}</div>}
  {busy&&<p role="status" className="text-xs text-ice">Salvando cadastro…</p>}{notice&&<p role="status" className="text-xs text-ink-secondary">{notice}</p>}
 </section>;
}

/** Menu-only editor: uses the same presentation-scoped preference writer, never a dose or a stock movement. */
export function MedicationHabitualUnitEditor({medication,owner,disabled=false}:{medication:AdministrationMedication;owner:{user_id:string;person_id:string};disabled?:boolean}){
 const review=administrationReview(medication,owner),saved=canonicalHomeDoseDefault(review),key=homeDoseDefaultKey(review);
 const [draft,setDraft]=useState<UnitDraft>(()=>({code:saved?.unidade_dose??null,customLabel:saved?.unidade_dose_rotulo??''}));
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');const lock=useRef(false);
 useEffect(()=>{setDraft({code:saved?.unidade_dose??null,customLabel:saved?.unidade_dose_rotulo??''});setNotice('');},[key,saved?.unidade_dose,saved?.unidade_dose_rotulo]);
 if(!key||!review.presentation)return null;
 const persist=async(remove:boolean)=>{
  if(disabled||lock.current)return;
  lock.current=true;setBusy(true);setNotice('');
  try{const unit=remove?null:unitDraftSnapshot(draft);
   if(!remove&&(!unit||readDoseUnit(unit).state!=='known')){setNotice('Selecione uma unidade válida.');return;}
   await medicamentosRepository.saveHabitualDoseUnit(review.scope.medicamento_id,review.scope.person_id,review.presentation!,unit);
   setNotice(remove?'Preferência removida do cadastro.':'Preferência salva no cadastro. Nenhuma tomada registrada.');
  }catch(error){setNotice(operationFeedback(error,'Não foi possível confirmar a preferência'));}
  finally{lock.current=false;setBusy(false);}
 };
 return <section className="space-y-3 rounded-2xl border border-surface-border bg-surface p-4"><h3 className="text-sm font-bold">Unidade habitual da dose</h3><p className="text-xs text-ink-muted">{saved?'Preferência cadastrada para esta apresentação.':'Sem preferência explícita para esta apresentação.'} A unidade será sugerida, sem alterar doses anteriores.</p><DoseHistoricalUnitField compact value={draft} onChange={setDraft} disabled={disabled||busy}/><div className="flex flex-wrap gap-2"><button type="button" disabled={disabled||busy||!draft.code} onClick={()=>void persist(false)} className="min-h-11 rounded-xl bg-ice/10 px-3 text-sm font-semibold text-ice disabled:opacity-40">Salvar unidade habitual</button>{saved&&<button type="button" disabled={disabled||busy} onClick={()=>void persist(true)} className="min-h-11 rounded-xl px-3 text-sm text-ink-muted disabled:opacity-40">Remover preferência</button>}</div>{notice&&<p role="status" className="text-xs text-ink-muted">{notice}</p>}</section>;
}
