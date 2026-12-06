'use client';
/** M3 document workflow inside the existing canonical exam order; never creates a second order. */
import { useEffect,useMemo,useRef,useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { FilePlus2, FileCheck2, ShieldCheck, Unlink, CheckCircle2 } from 'lucide-react';
import { db } from '@/lib/db';
import { useAuth } from '@/hooks/useAuth';
import { useActivePersonId } from '@/hooks/useActivePersonId';
import type { ClinicalAssetM1,ClinicalAssetLinkM1 } from '@/lib/clinical-exams-m1/types';
import { registerClinicalAssetM3,unlinkClinicalAssetM3 } from '@/lib/clinical-exams-m3/repository';
import { ConfirmationModal } from '@/components/ConfirmationModal';
import { useScopedConfirmation } from '@/hooks/useScopedConfirmation';
import { ClinicalAssetViewerM3 } from './ClinicalAssetViewerM3';
import { EXAM_AUTHORIZATION_NOTE_M3,authorizedExamItemIdsM3 } from '@/lib/clinical-exams-m3/policy';

type Item={id:string;name:string;status:string;updated_at:string};
type Session={id:string;label:string;itemIds:string[]};
const field='min-h-11 w-full rounded-xl border border-surface-border bg-surface-raised px-3 text-xs text-ink-primary';
export function ExamClinicalDocumentsM3({orderId,items,sessions}:{orderId:string;items:readonly Item[];sessions:readonly Session[]}){
 const {user}=useAuth(),{activePersonId}=useActivePersonId();const uid=user?.id||'',pid=activePersonId||'';
 const [file,setFile]=useState<File|null>(null),[role,setRole]=useState<'request'|'result'|'supporting'|'protocol'>('result');
 const [protocolSession,setProtocolSession]=useState('');
 const [selected,setSelected]=useState<string[]>([]),[confirmed,setConfirmed]=useState(false),[message,setMessage]=useState('');
 const stableIntent=useRef<{key:string;id:string}|null>(null);
 useEffect(()=>{setSelected([]);setProtocolSession('');setFile(null);setConfirmed(false);setMessage('');stableIntent.current=null;},[uid,pid,orderId]);
 const list=useLiveQuery(async()=>{
  if(!uid||!pid||!orderId)return {assets:[] as ClinicalAssetM1[],links:[] as ClinicalAssetLinkM1[]};
  const [assets,links,order]=await Promise.all([
    db.clinical_assets.where('person_id').equals(pid).toArray(),
    db.clinical_asset_links.where('person_id').equals(pid).toArray(),
    db.exam_orders.get(orderId)
  ]);
  if(!order||order.user_id!==uid||order.person_id!==pid||order.deleted_at)return {assets:[],links:[]};
  const itemIds=new Set(items.map(item=>item.id));const sessionIds=new Set(sessions.map(s=>s.id));
  const relevant=links.filter(l=>l.user_id===uid&&l.person_id===pid&&!l.deleted_at&&(
     (l.entity_type==='exam_order'&&l.entity_id===orderId)||
     (l.entity_type==='exam_order_item'&&itemIds.has(l.entity_id))||
     (l.entity_type==='exam_session'&&sessionIds.has(l.entity_id))));
  const assetIds=new Set(relevant.map(x=>x.asset_id));
  return {assets:assets.filter(a=>a.user_id===uid&&a.person_id===pid&&!a.deleted_at&&assetIds.has(a.id)),links:relevant};
 },[uid,pid,orderId,items.map(x=>x.id).join('|'),sessions.map(x=>x.id).join('|')]);
 const targetIds=useMemo(()=>new Set(items.map(x=>x.id)),[items]);
 const candidates=(role==='result'||role==='protocol')?selected.filter(id=>targetIds.has(id)):[];
 const authorized=authorizedExamItemIdsM3(list?.assets||[],list?.links||[],items.map(x=>x.id),uid,pid);
 const confirmation=useScopedConfirmation([uid,pid,orderId],[file,role,protocolSession,confirmed,JSON.stringify(candidates),JSON.stringify(items.map(i=>[i.id,i.updated_at,i.status])),JSON.stringify(list?.links.map(l=>[l.id,l.updated_at,l.deleted_at]))],()=>setMessage('Confirmação invalidada: confira os dados atuais.'));
 const busy=confirmation.busy;
 const canSubmit=Boolean(pid&&uid&&file&&confirmed&&(role!=='result'||candidates.length>0)&&(role!=='protocol'||!protocolSession||sessions.some(s=>s.id===protocolSession))&&!busy);
 const attach=async()=>{
  if(!canSubmit||!file)return;
  const itemTargets=candidates.map(id=>({entity_type:'exam_order_item' as const,entity_id:id}));
  const orderTarget={entity_type:'exam_order' as const,entity_id:orderId};
  const targets=role==='result'?itemTargets:role==='protocol'?[protocolSession?{entity_type:'exam_session' as const,entity_id:protocolSession}:orderTarget,...itemTargets]:[orderTarget];
  const key=JSON.stringify([uid,pid,orderId,file.name,file.size,file.lastModified,role,targets]);
  const validate=async()=>{
    const order=await db.exam_orders.get(orderId);
    if(!order||order.user_id!==uid||order.person_id!==pid||order.deleted_at)return false;
    if(role==='protocol'&&protocolSession){const session=await db.exam_sessions.get(protocolSession);if(!session||session.user_id!==uid||session.person_id!==pid||session.order_id!==orderId||session.deleted_at)return false;}
    if(role!=='result'&&role!=='protocol')return true;
    const actual=await db.exam_order_items.bulkGet(candidates);
    return actual.every((r,i)=>!!r&&r.user_id===uid&&r.person_id===pid&&r.order_id===orderId&&!r.deleted_at&&r.updated_at===items.find(x=>x.id===candidates[i])?.updated_at&&r.status===items.find(x=>x.id===candidates[i])?.status);
  };
  const execute=async(isCurrent:()=>boolean)=>{
    if(stableIntent.current?.key!==key)stableIntent.current={key,id:crypto.randomUUID()};
    const outcome=await registerClinicalAssetM3({personId:pid,file,targets,role,note:role==='protocol'&&candidates.length?EXAM_AUTHORIZATION_NOTE_M3:null,intentId:stableIntent.current.id});
    if(!isCurrent())return;
    setMessage(outcome.uploaded?`${outcome.links} vínculo(s) registrado(s). Documento privado sincronizado.`:`${outcome.links} vínculo(s) salvo(s). ${outcome.message}`);
    if(outcome.uploaded){setFile(null);setConfirmed(false);setSelected([]);stableIntent.current=null;}
  };
  const onError=(error:unknown)=>setMessage(error instanceof Error?error.message:'Não foi possível vincular o arquivo.');
  if(role==='result'){
    confirmation.request({title:'Vincular laudo?',message:`Vincular este laudo a ${targets.length} exame(s) selecionado(s)? Nenhum resultado será interpretado automaticamente.`,confirmLabel:'Vincular',type:'info',validate,execute,onError});return;
  }
  const op=confirmation.begin();if(!op)return;
  try{if(await validate()&&op.isCurrent())await execute(op.isCurrent);else if(op.isCurrent())setMessage('Confira os dados atuais.');}
  catch(error){if(op.isCurrent())onError(error);}finally{op.finish();}
 };
 const unlink=(link:ClinicalAssetLinkM1)=>{
   confirmation.request({title:'Remover vínculo?',message:'Remover somente este vínculo? O arquivo será preservado para os outros exames.',confirmLabel:'Desvincular',type:'warning',
   validate:async()=>{const row=await db.clinical_asset_links.get(link.id);return !!row&&row.user_id===uid&&row.person_id===pid&&!row.deleted_at&&row.updated_at===link.updated_at&&row.asset_id===link.asset_id&&row.entity_type===link.entity_type&&row.entity_id===link.entity_id&&row.role===link.role;},
   execute:async(isCurrent)=>{await unlinkClinicalAssetM3(pid,link.id);const row=await db.clinical_asset_links.get(link.id);if(!row?.deleted_at||row.user_id!==uid||row.person_id!==pid)throw Error('Não foi possível confirmar a remoção do vínculo.');if(isCurrent())setMessage('Vínculo removido. O arquivo compartilhado foi preservado.');},
   onError:error=>setMessage(error instanceof Error?error.message:'Falha ao desvincular.')});
 };
 return <section className="space-y-3 rounded-2xl border border-amber-300/20 bg-surface p-4" aria-label="Laudos e documentos do pedido">
  <header className="flex items-center gap-2"><FileCheck2 size={19} className="text-amber-300"/><div><h2 className="text-sm font-bold">Laudos e documentos privados</h2><p className="text-[11px] text-ink-muted">Uma cópia física, vários vínculos explícitos · sem diagnóstico automático</p></div></header>
  <div className="space-y-2 rounded-xl border border-surface-border/60 p-3">
   <label className="block text-xs font-semibold">Selecionar PDF ou imagem (até 12 MB)
    <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" aria-label="Escolher laudo ou pedido" className={`${field} mt-1 block py-2.5`} onChange={e=>{setFile(e.target.files?.[0]||null);setConfirmed(false);stableIntent.current=null;}}/></label>
   <fieldset className="space-y-2"><legend className="text-xs font-semibold">Finalidade do documento</legend>
    <div className="flex flex-wrap gap-2">{([['request','Pedido médico'],['result','Laudo / resultado'],['protocol','Autorização / preparo da sessão'],['supporting','Anexo complementar']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={role===id} onClick={()=>{setRole(id);setSelected([]);setConfirmed(false);}} className={`min-h-11 rounded-xl border px-3 text-xs ${role===id?'border-amber-300 bg-amber-300/10 text-amber-200':'border-surface-border text-ink-muted'}`}>{label}</button>)}</div>
   </fieldset>
   {role==='protocol'&&<fieldset className="space-y-1 rounded-xl border border-surface-border/50 p-2"><legend className="text-xs font-semibold">Sessão relacionada (opcional)</legend><label className="flex min-h-11 items-center gap-2 text-xs"><input type="radio" name={'protocol-'+orderId} checked={!protocolSession} onChange={()=>{setProtocolSession('');setConfirmed(false);}}/>Documento do pedido, sem sessão específica</label>{sessions.map(s=><label key={s.id} className="flex min-h-11 items-center gap-2 text-xs"><input type="radio" name={'protocol-'+orderId} checked={protocolSession===s.id} onChange={()=>{setProtocolSession(s.id);setConfirmed(false);}}/>{s.label}</label>)}{!sessions.length&&<p className="text-xs text-ink-muted">A autorização pode ser vinculada ao pedido antes do agendamento.</p>}</fieldset>}
   {role==='protocol'&&<fieldset className="space-y-2 rounded-xl border border-surface-border/50 p-3"><legend className="text-xs font-semibold">Exames individualmente autorizados</legend><p className="text-[11px] text-ink-muted">Selecione somente os itens explicitamente autorizados no documento. Nenhum item é marcado automaticamente; ausência de vínculo não significa negativa.</p>{items.map(item=><label key={item.id} className="flex min-h-11 items-start gap-2 border-b border-surface-border/30 py-2 text-xs"><input type="checkbox" className="mt-1" checked={selected.includes(item.id)} onChange={e=>{setSelected(prev=>e.target.checked?[...prev,item.id]:prev.filter(id=>id!==item.id));setConfirmed(false);}}/><span className="min-w-0 break-words">{item.name}<span className="block text-[11px] text-ink-muted">{authorized.has(item.id)?'Autorização conferida vinculada':'Sem autorização conferida vinculada'}</span></span></label>)}</fieldset>}
   {role==='result'&&<div className="space-y-2 rounded-xl border border-surface-border/50 p-2">
    <p className="text-xs font-semibold">Selecionar exatamente quais exames constam deste laudo</p>
    <div className="flex flex-wrap gap-1.5"><button type="button" className="min-h-11 rounded-lg border border-surface-border px-2.5 text-[11px]" onClick={()=>setSelected(items.filter(x=>['collected','result_pending','result_received'].includes(x.status)).map(x=>x.id))}>Todos coletados / com resultado</button>
     {sessions.map(s=><button type="button" key={s.id} className="min-h-11 rounded-lg border border-surface-border px-2.5 text-[11px]" onClick={()=>setSelected(s.itemIds.filter(id=>targetIds.has(id)))}>{s.label}</button>)}
     <button type="button" className="min-h-11 rounded-lg border border-surface-border px-2.5 text-[11px]" onClick={()=>setSelected([])}>Limpar</button></div>
    <div className="max-h-56 space-y-1 overflow-y-auto">{items.map(item=><label key={item.id} className="flex min-h-10 items-center gap-2 border-b border-surface-border/30 p-1 text-xs"><input type="checkbox" checked={selected.includes(item.id)} onChange={e=>setSelected(prev=>e.target.checked?[...prev,item.id]:prev.filter(id=>id!==item.id))}/><span className="min-w-0 break-words">{item.name} · <span className="text-ink-muted">{item.status}</span></span></label>)}</div>
    <p className="text-[11px] text-amber-200">{candidates.length} exame(s) selecionado(s). O arquivo não altera o estado clínico dos itens.</p>
   </div>}
   <label className="flex min-h-11 items-start gap-2 text-xs"><input type="checkbox" className="mt-1" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Conferi o arquivo e os vínculos com o pedido real; autorizo o armazenamento privado.</label>
   <button type="button" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-300 px-3 text-sm font-bold text-void disabled:opacity-40" disabled={!canSubmit} onClick={()=>void attach()}><FilePlus2 size={17}/>{busy?'Salvando e conferindo…':'Salvar um arquivo e vincular'}</button>
   <p className="text-[11px] text-ink-muted">No APK, o PDF pode ser preservado offline no armazenamento privado do aplicativo. No PWA, se o upload falhar, mantenha o original e selecione-o novamente.</p>
  </div>
  {message&&<p role="status" className="rounded-xl bg-amber-300/[.06] p-3 text-xs text-amber-200">{message}</p>}
  {items.length>0&&<p className="text-[11px] text-ink-secondary">{authorized.size} de {items.length} itens solicitados com autorização individual conferida e vinculada. Os estados de agendamento e realização permanecem independentes.</p>}
  <div className="space-y-3">{!list?.assets.length?<p className="text-xs text-ink-muted">Nenhum arquivo privado vinculado a este pedido.</p>:list.assets.map(asset=><div key={asset.id} id={'exam-asset-'+asset.id} className="scroll-mt-20 space-y-2">
   <ClinicalAssetViewerM3 personId={pid} asset={asset}/>
   <div className="flex flex-wrap items-center gap-1.5">{list.links.filter(l=>l.asset_id===asset.id).map(l=><div key={l.id} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-surface-border/50 px-2 text-[11px]">
    <span className="max-w-[170px] truncate">{l.entity_type==='exam_order'?(l.role==='request'?'Pedido médico':'Anexo do pedido'):l.entity_type==='exam_session'?(sessions.find(s=>s.id===l.entity_id)?.label||'Sessão'):items.find(x=>x.id===l.entity_id)?.name||'Exame'}</span>
    <button type="button" className="grid size-9 place-items-center text-rose-300" aria-label="Desvincular sem apagar o arquivo" disabled={busy} onClick={()=>unlink(l)}><Unlink size={14}/></button></div>)}</div>
  </div>)}
  </div>
  <p className="flex items-start gap-1 text-[11px] text-ink-muted"><ShieldCheck size={14}/> Nenhum botão desta tela executa exclusão física do PDF compartilhado no servidor.</p>
  <ConfirmationModal {...confirmation.modalProps} aboveSheet />
 </section>;
}
