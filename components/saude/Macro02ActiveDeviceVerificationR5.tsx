'use client';
import {useEffect,useRef,useState} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {ShieldCheck,Smartphone,RefreshCw,Database,UserCheck,TriangleAlert,ChevronDown} from 'lucide-react';
import {verifyMacro02ActiveDeviceR5,macro02DeviceAuthorityR5} from '@/lib/sync/macro02-device-r5';
import {db} from '@/lib/db';
import {countMacro02ActivePending} from '@/lib/dose-premium/cutover-active-queue-r5';
import {macro02PreflightDiagnostic} from '@/lib/dose-premium/cutover-preflight-diagnostic';
import {operationFeedback,safeOperationDiagnostic} from '@/lib/user-operation-feedback';
import {useMacro02AuthorityStatusR5} from '@/hooks/useMacro02ModeR5';
import {queueEligibilityText} from '@/lib/sync/queue-health';
import {getLocalFirstAuthUser} from '@/lib/supabase/local-auth';
export function Macro02ActiveDeviceVerificationR5({uid,synchronize,syncBusy}:{uid:string;synchronize:()=>Promise<boolean>;syncBusy:boolean}){
 const {mode,reason}=useMacro02AuthorityStatusR5();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[diagnostic,setDiagnostic]=useState('');
 const alive=useRef(false),running=useRef(false);
 const [authorityDetails,setAuthorityDetails]=useState<{uid:string;lines:string[]}|null>(null);
 const queue=useLiveQuery(async()=>{const rows=await db.syncQueue.toArray();const own=rows.filter(r=>r.payload?.user_id===uid);return {owned:own.length,unknown:rows.filter(r=>!r.payload?.user_id).length,blocks:(['dependency','authority','transport','ambiguous'] as const).filter(reason=>own.some(r=>r.eligibility_block===reason))};},[uid]);
 const sessionMatches=async()=>{const a=await getLocalFirstAuthUser();return !a.error&&a.data.user?.id===uid;};
 async function verify(){
  if(running.current||syncBusy||reason!=='new-device')return;
  running.current=true;setBusy(true);setMessage('');setDiagnostic('');
  try{
   if(!await sessionMatches())throw Error('M02_R5_DEVICE_AUTH');
   const initial=await macro02DeviceAuthorityR5().resolve(uid);
   if(initial.mode==='premium'){if(alive.current){window.dispatchEvent(new Event('vault:macro02-device'));}return;}
   if(!initial.online){if(alive.current)setMessage('Conecte-se para verificar este aparelho.');return;}
   if(initial.enrollment?.state!=='premium')throw Error('M02_R5_DEVICE_ACCOUNT_NOT_ACTIVE');
   // Do not re-enroll an already valid device, and never drain incompatible
   // intents by changing their authority. Use the existing pull/push/ACK path.
   const rows=await db.syncQueue.toArray();
   if(rows.some(r=>!r.payload?.user_id)){if(alive.current)setMessage('Existem envios de origem não comprovada. A fila permanece preservada para conferência.');return;}
   const classified=countMacro02ActivePending(rows,uid,initial.enrollment.epoch!);
   if(classified.legacy||classified.unclassified){if(alive.current){setMessage('Há envios incompatíveis com a autorização atual. Os registros e a fila foram preservados para conferência.');setDiagnostic('Envios anteriores: '+classified.legacy+' · Origem ou autorização não comprovada: '+classified.unclassified+' · Envios compatíveis: '+classified.premium);}return;}
   const needsSync=rows.some(r=>r.payload?.user_id===uid);
   if(needsSync){
    if(!alive.current||!await sessionMatches())return;
    if(alive.current)setMessage('Conferindo os envios existentes…');
    if(!await synchronize()){
     // Partial synchronization can coexist with a valid device. Never
     // re-enroll or replay here. Refresh all surfaces on a positive read.
     if(!alive.current||!await sessionMatches())return;
     const current=await macro02DeviceAuthorityR5().resolve(uid);
     if(!alive.current)return;
     setMessage('Ainda existem envios ou leituras a conferir.');
     if(current.mode==='premium')window.dispatchEvent(new Event('vault:macro02-device'));
     return;
    }
   }
   if(!alive.current||!await sessionMatches())return;
   const afterSync=needsSync?await macro02DeviceAuthorityR5().resolve(uid):initial;
   if(afterSync.mode==='premium'){
    if(alive.current)window.dispatchEvent(new Event('vault:macro02-device'));
    return;
   }
   if(!afterSync.online||afterSync.enrollment?.state!=='premium')throw Error('M02_R5_DEVICE_ACCOUNT_NOT_ACTIVE');
   if(!alive.current)return;
   if(afterSync.enrollment.epoch!==initial.enrollment.epoch||afterSync.enrollment.generation!==initial.enrollment.generation){
    window.dispatchEvent(new Event('vault:macro02-device'));
    setMessage('O acesso mudou durante a sincronização. Aguarde a nova verificação.');
    return;
   }
   await verifyMacro02ActiveDeviceR5(uid,afterSync.enrollment);
   // The verified marker dispatches vault:macro02-device. Only the shared
   // hook's fresh resolution may display success, including after a resume.
   if(alive.current)setMessage('');
  }catch(e){if(alive.current){setMessage(macro02PreflightDiagnostic(e)?'Os dados ainda não correspondem integralmente. Confira as categorias abaixo; nenhuma restauração foi executada.':operationFeedback(e,'Não foi possível conferir a autorização'));setDiagnostic(macro02PreflightDiagnostic(e)??(e instanceof Error?safeOperationDiagnostic(e.message)??'':''));}}
  finally{running.current=false;if(alive.current)setBusy(false);}
 }
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[uid]);
 useEffect(()=>{
  let active=true;setAuthorityDetails(null);
  if(mode==='hold'&&reason==='pending'&&queue?.blocks.includes('authority'))void import('@/lib/sync/macro02-authority-recovery-r5').then(api=>api.readAuthorityConflictDiagnosticR5(uid)).then(lines=>{if(active)setAuthorityDetails({uid,lines});},()=>{});
  return()=>{active=false;};
 },[uid,mode,reason,queue?.owned,queue?.blocks.join(',')]);
 useEffect(()=>{if(mode==='premium'){setMessage('');setDiagnostic('');}},[mode]);
 if(mode==='legacy')return null;
 const status=mode==='premium'?'Acesso autorizado':mode==='checking'?'Preparando acesso':reason==='new-device'?'Novo aparelho':reason==='denied'?'Acesso restrito':reason==='pending'?'Envios pendentes':reason==='offline'||reason==='unavailable'?'Aguardando conexão':'Acesso precisa de revisão';
 return <section aria-label="Autorização do aparelho" className="mx-auto mt-4 max-w-2xl space-y-3 rounded-[26px] border border-surface-border bg-surface p-4">
  <h2 className="flex items-center gap-2 text-base font-semibold"><ShieldCheck size={20} className="text-ice"/>Proteção e recuperação</h2>
  <div className="flex items-center gap-3 rounded-xl bg-void p-3"><UserCheck size={19} className="text-ice"/><div><p className="text-sm font-medium">Conta</p><p className="text-xs text-ink-muted">Sessão local selecionada</p></div></div>
  <div className="flex items-center gap-3 rounded-xl bg-void p-3"><Database size={19} className="text-ice"/><div><p className="text-sm font-medium">Registros locais</p><p className="text-xs text-ink-muted">Não serão apagados por esta conferência</p></div></div>
  <div className="flex items-center gap-3 rounded-xl bg-void p-3"><RefreshCw size={19} className="text-ice"/><div><p className="text-sm font-medium">Envios pendentes</p><p className="text-xs text-ink-muted">{queue?queue.owned+' da conta'+(queue.unknown?' · origem de outros envios a conferir':''):'Consultando fila'}</p></div></div>
  <div className="flex items-center gap-3 rounded-xl bg-void p-3"><Smartphone size={19} className={mode==='premium'?'text-emerald-300':'text-amber-300'}/><div><p className="text-sm font-medium">Autorização do aparelho</p><p className={mode==='premium'?'text-xs text-emerald-300':'text-xs text-amber-300'}>{status}</p></div></div>
  {mode==='unavailable'||reason==='offline'?<p role="status" className="text-xs text-ink-muted">Os registros estão preservados. O acesso será reavaliado quando a conexão voltar.</p>:null}
  {mode==='hold'&&reason==='new-device'&&<div className="rounded-2xl border border-ice/20 bg-ice/5 p-3 space-y-2"><h3 className="text-sm font-semibold">Ativar este aparelho</h3><p className="text-xs text-ink-muted">A primeira autorização compara os registros deste aparelho com a conta. Não repete registros nem apaga dados.</p><button type="button" disabled={busy||syncBusy} onClick={()=>void verify()} className="min-h-12 w-full rounded-xl bg-ice px-3 text-sm font-semibold text-void disabled:opacity-50">{busy?'Preparando…':'Autorizar novo aparelho'}</button></div>}
  {mode==='hold'&&reason==='pending'&&<div role="status" className="rounded-xl bg-void p-3 text-xs text-ink-muted space-y-2">{queue?.blocks.length?queue.blocks.map(block=><p key={block}>{queueEligibilityText[block]}</p>):<p>O acesso será reavaliado automaticamente após a confirmação dos envios.</p>}{queue?.unknown?<p>Há envios cuja conta não foi comprovada. Nenhum registro será descartado.</p>:null}</div>}
  {mode==='hold'&&authorityDetails?.uid===uid&&<details className="rounded-xl border border-surface-border p-3"><summary className="cursor-pointer text-sm">Situação do envio preservado</summary><div className="mt-2 space-y-1 text-xs text-ink-muted">{authorityDetails.lines.map(line=><p key={line}>{line}</p>)}<p>Nenhuma autorização será alterada para forçar a conclusão.</p></div></details>}
  {mode==='hold'&&reason==='denied'&&<p role="alert" className="text-xs text-ink-muted">A conta não autoriza novas gravações neste momento. Os dados permanecem preservados.</p>}
  {mode==='hold'&&reason==='review'&&<p role="alert" className="text-xs text-ink-muted">A identidade do aparelho ou dos registros não foi comprovada. Preserve os dados e consulte o diagnóstico para identificar a condição.</p>}
  {mode==='hold'&&message&&<p role="status" className="flex gap-2 rounded-xl bg-void p-3 text-xs text-ink-secondary"><TriangleAlert size={16} className="shrink-0 text-amber-300"/>{message}</p>}
  {mode!=='premium'&&diagnostic&&<details className="rounded-xl border border-surface-border p-3"><summary className="flex min-h-9 cursor-pointer items-center justify-between text-sm">Detalhes do diagnóstico<ChevronDown size={16}/></summary><p className="mt-2 break-words text-xs text-ink-muted">{diagnostic}</p></details>}
 </section>;
}
