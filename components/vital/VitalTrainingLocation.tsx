"use client";
import {useRef,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {MapPin,Dumbbell,Trees,House,Search,Plus,ChevronRight,CheckCircle2} from 'lucide-react';
import {db} from '@/lib/db';
import {locaisRepository} from '@/lib/repositories/locais';
import {BottomSheet} from '@/components/ui/BottomSheet';
import {Choice,button,field,useVitalAction} from './VitalPrimitives';

const kinds=[
 {id:'academia',label:'Academia',description:'Ambiente esportivo',Icon:Dumbbell,tone:'text-amber-300'},
 {id:'espaco_esportivo',label:'Espaço esportivo',description:'Atividade física',Icon:Dumbbell,tone:'text-amber-300'},
 {id:'ao_ar_livre',label:'Ao ar livre',description:'Atividade externa',Icon:Trees,tone:'text-emerald-300'},
 {id:'residencial',label:'Residencial',description:'Ambiente residencial',Icon:House,tone:'text-sky-300'},
] as const;
type Kind=typeof kinds[number]['id'];
export function VitalTrainingLocation({userId,id,label,onSelect,manageOnly=false}:{userId:string;id:string|null;label:string|null;onSelect:(id:string|null,label:string|null)=>void;manageOnly?:boolean}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[creating,setCreating]=useState(false),[name,setName]=useState(''),[kind,setKind]=useState<Kind>('academia'),[invalid,setInvalid]=useState(false);
 const draftId=useRef<string|null>(null),action=useVitalAction();
 const rows=useLiveQuery(async()=>({uid:userId,rows:await db.locais.where('user_id').equals(userId).toArray()}),[userId]);
 const compatible=rows?.uid===userId?rows.rows.filter(row=>row.user_id===userId&&row.id&&kinds.some(k=>k.id===row.tipo)):[];
 const matches=compatible.filter(row=>row.nome.toLocaleLowerCase('pt-BR').includes(query.trim().toLocaleLowerCase('pt-BR')));
 const close=()=>{if(!action.busy){setOpen(false);}};
 function create(){
  const clean=name.trim();
  if(!clean){setInvalid(true);return;}
  if(!draftId.current)draftId.current=crypto.randomUUID();
  return action.run(async()=>{
   if(compatible.some(row=>row.tipo===kind&&row.nome.trim().toLocaleLowerCase('pt-BR')===clean.toLocaleLowerCase('pt-BR')))throw Error('Já existe um local com esse nome e categoria. Selecione o cadastro existente.');
   const result=await locaisRepository.create({id:draftId.current!,nome:clean,tipo:kind,medico_ids:[]},userId);
   const saved=await db.locais.get(result);
   if(!saved||saved.user_id!==userId||saved.tipo!==kind||saved.nome!==clean)throw Error('Não foi possível confirmar o local cadastrado.');
   return result;
  },'Local cadastrado',result=>{if(!manageOnly)onSelect(result,clean);draftId.current=null;setName('');setCreating(false);if(!manageOnly)setOpen(false);});
 }
 return <div className="space-y-2">
  <button type="button" onClick={()=>{setOpen(true);setQuery('');}} className="flex min-h-[70px] w-full min-w-0 items-center gap-3 rounded-2xl border border-surface-border bg-surface p-3 text-left">
   <MapPin size={22} className="shrink-0 text-sky-300"/><span className="min-w-0 flex-1">{manageOnly?<><strong className="block text-sm">Locais de treino</strong><span className="block text-xs text-ink-muted">Locais vinculados às atividades</span></>:<><span className="block text-xs text-ink-muted">Local do treino (opcional)</span><strong className="mt-1 block break-words text-sm font-medium">{id?label||'Local vinculado':'Selecionar local cadastrado'}</strong></>}</span><ChevronRight size={19} className="text-ink-muted"/>
  </button>
  {!manageOnly&&(id?<button type="button" className="min-h-11 text-xs text-ink-muted" onClick={()=>onSelect(null,null)}>Desvincular local</button>:<label className="block text-xs text-ink-muted">Local informado (opcional)<input className={`${field} mt-1`} value={label??''} onChange={event=>onSelect(null,event.target.value)}/></label>)}
  {open&&<BottomSheet isOpen onClose={close} title={creating?'Cadastrar local':'Local do treino'}>
   <div className="space-y-3">{creating?<><label className="block text-sm">Nome do local *<input className={`${field} mt-1 ${invalid?'border-coral':''}`} aria-invalid={invalid} value={name} onChange={e=>{setName(e.target.value);setInvalid(false);}} disabled={action.busy}/></label>{invalid&&<p role="alert" className="text-xs text-coral">Informe o nome do local.</p>}<Choice label="Categoria" value={kind} options={kinds} onChange={setKind}/><button type="button" className={`${button} w-full border-ice bg-ice text-void`} disabled={action.busy} onClick={()=>void create()}>{manageOnly?'Salvar local':'Salvar local e vincular'}</button><button type="button" className={`${button} w-full`} disabled={action.busy} onClick={()=>setCreating(false)}>Voltar aos locais</button></>:<>
    <label className="flex min-h-12 items-center gap-2 rounded-xl border border-surface-border bg-surface px-3"><Search size={20} className="text-ink-muted"/><input aria-label="Buscar local" placeholder="Buscar local…" className="min-w-0 flex-1 bg-transparent outline-none" value={query} onChange={e=>setQuery(e.target.value)}/></label><p className="text-xs text-ink-muted">Locais compatíveis com atividade física</p>
    {matches.map(row=>{const identity=kinds.find(k=>k.id===row.tipo)!;return <button type="button" key={row.id} disabled={manageOnly} onClick={()=>{onSelect(row.id!,row.nome);close();}} className="flex min-h-[70px] w-full items-center gap-3 rounded-2xl bg-surface p-3 text-left"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface-raised"><identity.Icon size={22} className={identity.tone}/></span><span className="min-w-0 flex-1"><strong className="block break-words text-sm">{row.nome}</strong><span className="block text-xs text-ink-muted">{identity.description}</span></span>{!manageOnly&&(row.id===id?<CheckCircle2 size={20} className="text-ice"/>:<ChevronRight size={18} className="text-ink-muted"/>)}</button>})}
    {!matches.length&&<p className="text-sm text-ink-muted">{rows?'Nenhum local compatível encontrado.':'Carregando locais…'}</p>}
    <button type="button" className={`${button} w-full border-ice/30 bg-ice/10 text-ice`} onClick={()=>{setName(query);setCreating(true);}}><Plus size={17} className="mr-2 inline"/>Cadastrar novo local</button>
   </>}{action.error&&<p role="alert" className="text-xs text-coral">{action.error}</p>}</div>
  </BottomSheet>}
 </div>;
}
