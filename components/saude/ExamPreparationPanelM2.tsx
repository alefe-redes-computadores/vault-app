'use client';
import {useState,useEffect,useRef} from 'react';
import {Bell,ChevronRight,ClipboardCheck,FileText,Plus,Timer,Copy} from 'lucide-react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/lib/db';
import type {ExamSessionM1} from '@/lib/clinical-exams-m1/types';
import {projectExamPreparationM2} from '@/lib/clinical-exams-m2/domain';
import {updateExamPreparationM2,type ExamPreparationActionM2} from '@/lib/clinical-exams-m2/repository';
import {HealthRelationPicker} from '@/components/saude/HealthRelationPicker';
import {openClinicalAssetBlobM3} from '@/lib/clinical-exams-m3/repository';

export function ExamPreparationPanelM2({session,onMessage,disabled=false}:{session:ExamSessionM1;onMessage:(message:string)=>void;disabled?:boolean}){
  const [label,setLabel]=useState(''),[source,setSource]=useState(''),[busy,setBusy]=useState(false);
  const [doc,setDoc]=useState(''),[instructions,setInstructions]=useState(''),[minutes,setMinutes]=useState(''),[reviewed,setReviewed]=useState(false),[reminder,setReminder]=useState(false),[reading,setReading]=useState(false);
  const docScope=JSON.stringify([session.id,session.user_id,session.person_id,session.updated_at,doc]);
  const readScope=useRef(docScope);readScope.current=docScope;
  useEffect(()=>{setLabel('');setSource('');setDoc('');setInstructions('');setMinutes('');setReviewed(false);setReminder(false);},[session.id,session.person_id,session.user_id]);
  const prep=projectExamPreparationM2(session),items=prep.checklist?.items??[];
  const documents=useLiveQuery(async()=>{
    const [assets,links]=await Promise.all([db.clinical_assets.where('person_id').equals(session.person_id).toArray(),db.clinical_asset_links.where('person_id').equals(session.person_id).toArray()]);
    const ids=new Set(links.filter(l=>l.user_id===session.user_id&&!l.deleted_at&&['request','protocol','supporting'].includes(l.role)&&((l.entity_type==='exam_order'&&l.entity_id===session.order_id)||(l.entity_type==='exam_session'&&l.entity_id===session.id))).map(l=>l.asset_id));
    return assets.filter(a=>a.user_id===session.user_id&&a.person_id===session.person_id&&!a.deleted_at&&ids.has(a.id));
  },[session.user_id,session.person_id,session.order_id,session.id],[]);
  const editable=session.status==='scheduled'&&prep.checklist!==null&&!disabled&&!busy;
  const save=async(action:ExamPreparationActionM2)=>{
    if(!editable)return;
    setBusy(true);try{await updateExamPreparationM2(session.person_id,session.id,session.updated_at,action);onMessage(action.kind==='reminder'?'Preferência de lembrete salva neste aparelho.':'Preparo registrado neste aparelho. Sincronização pela fila existente.');if(action.kind==='add'){setLabel('');setSource('');}}
    catch(e){onMessage(e instanceof Error?e.message:'Não foi possível salvar o preparo.');}finally{setBusy(false);}
  };
  const canImport=editable&&!session.prep_instructions?.trim()&&session.prep_minutes===null&&!session.prep_confirmed_by_user&&!prep.checklist?.reportedAt;
  const readDocument=async()=>{
    if(!canImport||!doc||reading)return;
    const scope=docScope;setReading(true);setReviewed(false);let bitmap:ImageBitmap|null=null;
    try{
      const D=(window as Window&{TextDetector?:new()=>{detect:(bitmap:ImageBitmap)=>Promise<Array<{rawValue?:string}>>}}).TextDetector;
      if(!D||typeof createImageBitmap!=='function')throw Error('Leitura local indisponível. Abra o documento e transcreva o trecho.');
      const blob=await openClinicalAssetBlobM3(session.person_id,doc);
      if(!blob.type.startsWith('image/'))throw Error('Para PDF, abra o documento e transcreva o trecho de preparo.');
      bitmap=await createImageBitmap(blob);
      const text=(await new D().detect(bitmap)).map(row=>row.rawValue||'').join('\n').trim();
      if(!text)throw Error('Nenhum texto identificado. Transcreva a orientação.');
      if(readScope.current===scope){setInstructions(text.slice(0,2000));onMessage('Texto candidato. Revise e mantenha somente a orientação real de preparo.');}
    }catch(e){if(readScope.current===scope)onMessage(e instanceof Error?e.message:'Leitura local não concluída.');}
    finally{bitmap?.close();setReading(false);}
  };
  const start=prep.startsAt===null?null:new Date(prep.startsAt);
  const prepTime=start?.toLocaleTimeString('pt-BR',{timeStyle:'short',timeZone:session.timezone_name});
  const prepDate=start?.toLocaleDateString('pt-BR',{dateStyle:'short',timeZone:session.timezone_name});
  const checked=items.filter(x=>x.checkedAt).length;
  const stateLabel=prep.state==='cancelled'?'Preparo cancelado':prep.state==='reported'?'Preparo confirmado por relato':prep.state==='planned'?'Horário previsto · realização não confirmada':'Preparo não confirmado';
  return <div className="mt-3 space-y-3">
    {(session.prep_instructions||session.prep_minutes!=null)&&<section aria-label="Preparo para coleta" className="space-y-3 rounded-2xl border border-amber-300/30 bg-amber-300/[.06] p-3.5">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-200"><Timer size={19}/> Preparo para coleta</h3>
      <p className="text-xs text-ink-muted">{stateLabel}</p>
      {prep.startsAt!==null&&prep.state!=='cancelled'&&<div className="grid grid-cols-2 gap-3">
        <div className="min-w-0"><p className="text-[11px] text-ink-muted">Início previsto</p><p className="mt-1 break-words text-xl font-semibold tabular-nums text-amber-200">{prepTime}</p><p className="mt-1 text-xs text-ink-muted">{prepDate}</p></div>
        <div><p className="text-[11px] text-ink-muted">Duração indicada</p><p className="mt-1 text-xl font-semibold tabular-nums">{session.prep_minutes!%60===0?session.prep_minutes!/60+' h':session.prep_minutes+' min'}</p></div>
      </div>}
      {session.prep_instructions&&<p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-ink-secondary">{session.prep_instructions}</p>}
      {session.status==='scheduled'&&(session.prep_reminder_opt_in||(prep.state==='planned'&&prep.startsAt!==null&&prep.startsAt>Date.now()))&&<button type="button" disabled={!editable} className="flex min-h-11 w-full items-center gap-2 border-t border-amber-300/30 pt-2 text-left text-sm text-amber-200 disabled:opacity-50" onClick={()=>void save({kind:'reminder',enabled:!session.prep_reminder_opt_in})}>
        <Bell size={18} className="shrink-0"/><span className="flex-1">{session.prep_reminder_opt_in?'Desativar lembrete de preparo':'Configurar lembrete de preparo'}</span><ChevronRight size={16} className="shrink-0"/>
      </button>}
      {session.prep_reminder_opt_in&&<p className="text-xs text-ink-muted">Preferência ativada · confira as permissões de notificação do aparelho.</p>}
      {session.status==='scheduled'&&prep.documented&&<button type="button" disabled={!editable} className="min-h-11 w-full rounded-xl border border-amber-300/30 px-3 text-xs text-amber-200 disabled:opacity-50" onClick={()=>void save({kind:'report',confirmed:!prep.checklist?.reportedAt})}>{prep.checklist?.reportedAt?'Retirar confirmação de preparo':'Confirmar preparo realizado (relato)'}</button>}
      <p className="text-[11px] text-ink-muted">A previsão é calculada somente a partir da orientação informada. Não confirma jejum nem coleta.</p>
    </section>}
    {canImport&&documents.length>0&&<section aria-label="Importar preparo documentado" className="space-y-2 rounded-2xl border border-amber-300/30 bg-surface p-3.5">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-200"><FileText size={18}/>Orientação de preparo do documento</h3>
      <HealthRelationPicker title="Documento para revisar" kind="status" value={doc} onValueChange={v=>{setDoc(v);setInstructions('');setMinutes('');setReviewed(false);setReminder(false);}} className="min-h-11 w-full rounded-xl border border-surface-border px-3 text-xs"><option value="">Escolher documento</option>{documents.map(d=><option key={d.id} value={d.id}>{d.filename}</option>)}</HealthRelationPicker>
      <button type="button" disabled={!doc||reading} onClick={()=>void readDocument()} className="min-h-11 w-full rounded-xl border border-surface-border text-xs disabled:opacity-40">{reading?'Lendo…':'Sugerir texto da imagem local'}</button>
      <label className="block text-xs">Orientação real conferida<textarea rows={3} value={instructions} maxLength={2000} onChange={e=>{setInstructions(e.target.value);setReviewed(false);}} className="mt-1 w-full rounded-xl border border-surface-border bg-surface-raised p-3 text-xs" placeholder="Transcreva somente a orientação do documento"/></label>
      <label className="block text-xs">Duração explicitamente indicada, em minutos (opcional)<input inputMode="numeric" value={minutes} onChange={e=>{setMinutes(e.target.value);setReviewed(false);if(!e.target.value.trim())setReminder(false);}} className="mt-1 min-h-11 w-full rounded-xl border border-surface-border bg-surface-raised px-3 text-xs" placeholder="Não informado"/></label>
      <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={reminder} disabled={!minutes.trim()} onChange={e=>setReminder(e.target.checked)}/>Solicitar aviso conforme duração informada</label>
      <label className="flex min-h-11 items-start gap-2 text-xs"><input type="checkbox" className="mt-1" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/>Conferi a orientação e duração no documento. Não confirma realização.</label>
      <button type="button" disabled={!doc||!reviewed||!instructions.trim()||reading||busy} onClick={()=>void save({kind:'document-preparation',sourceAssetId:doc,instructions,minutes:minutes.trim()?Number(minutes):null,reminder,confirmed:true})} className="min-h-11 w-full rounded-xl border border-amber-300/30 text-xs font-semibold text-amber-200 disabled:opacity-40">Registrar preparo conferido</button>
      <p className="text-[11px] text-ink-muted">Não há sugestão automática de jejum, dose ou duração. PDF requer conferência manual; a leitura de imagens depende do aparelho.</p>
    </section>}
    {prep.checklist?.instructionSourceAssetId&&<p className="break-words text-xs text-ink-muted">Fonte do preparo: {documents.find(d=>d.id===prep.checklist?.instructionSourceAssetId)?.filename||'Documento não disponível ou desvinculado; confira a orientação registrada.'}</p>}
    <section aria-label="Checklist da sessão" className="space-y-3 rounded-2xl border border-surface-border bg-surface p-3.5">
      <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold"><ClipboardCheck size={19} className="text-ice"/> Checklist da sessão</h3><span className="text-xs tabular-nums text-ice">{checked}/{items.length}</span></div>
      {items.length>0&&<progress aria-label="Itens conferidos" value={checked} max={items.length} className="h-2 w-full accent-teal-400"/>}
      {!items.length&&<p className="text-xs text-ink-muted">Adicione somente materiais, documentos ou orientações que você conferiu.</p>}
      {items.map(item=><label key={item.id} className="flex min-h-11 items-start gap-3 border-b border-surface-border/50 py-2 text-sm"><input className="mt-1 size-5 accent-teal-400" type="checkbox" disabled={!editable} checked={!!item.checkedAt} onChange={e=>void save({kind:'toggle',id:item.id,checked:e.target.checked})}/><span className="min-w-0 break-words">{item.label}<span className="block text-[11px] text-ink-muted">{item.sourceAssetId?(documents.find(d=>d.id===item.sourceAssetId)?.filename||'Documento de origem não disponível'):'Informação conferida pela pessoa'}</span></span></label>)}
      {session.status==='scheduled'&&prep.checklist&&<div className="space-y-2"><label className="block text-xs">Item conferido<input value={label} maxLength={240} onChange={e=>setLabel(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-surface-border bg-surface-raised px-3 text-sm" placeholder="Ex.: documento exigido"/></label>
      <HealthRelationPicker title="Documento de origem" kind="status" value={source} onValueChange={setSource} disabled={!editable} className="min-h-11 w-full rounded-xl border border-surface-border px-3 text-xs"><option value="">Conferência manual</option>{documents.map(d=><option key={d.id} value={d.id}>{d.filename}</option>)}</HealthRelationPicker>
      <button type="button" disabled={!editable||!label.trim()} onClick={()=>void save({kind:'add',id:crypto.randomUUID(),label,sourceAssetId:source||null})} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-teal-300/30 text-sm text-ice disabled:opacity-40"><Plus size={16}/>Adicionar item conferido</button></div>}
      {session.lab_protocol_code&&<div className="flex items-center justify-between gap-3 border-t border-surface-border pt-3"><div className="min-w-0"><p className="text-xs text-ink-muted">Protocolo / chave informada</p><p className="mt-1 break-all text-lg">{session.lab_protocol_code}</p></div><button type="button" aria-label="Copiar protocolo" className="grid size-11 shrink-0 place-items-center rounded-xl border border-surface-border" onClick={async()=>{try{await navigator.clipboard.writeText(session.lab_protocol_code!);onMessage('Protocolo copiado.');}catch{onMessage('Não foi possível copiar automaticamente.');}}}><Copy size={17}/></button></div>}
      {documents.length>0&&<div className="space-y-1 border-t border-surface-border pt-3"><p className="text-xs font-semibold">Documentos vinculados</p>{documents.map(d=><button type="button" key={d.id} onClick={()=>document.getElementById('exam-asset-'+d.id)?.scrollIntoView({block:'start',behavior:'smooth'})} className="flex min-h-11 w-full items-center gap-2 break-all text-left text-xs text-ink-secondary"><FileText size={15} className="shrink-0 text-violet-300"/>{d.filename}</button>)}</div>}
      <p className="text-[11px] text-ink-muted">Conferir itens não confirma preparo clínico, realização do exame ou resultado.</p>
    </section>
  </div>;
}
