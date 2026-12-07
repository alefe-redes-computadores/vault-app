import {db} from '@/lib/db';
import {getLocalFirstAuthUser} from '@/lib/supabase/local-auth';
import {enfileirarOperacao,solicitarProcessamentoSync} from '@/lib/sync/enfileirarOperacao';
import type {ExamSessionM1} from '@/lib/clinical-exams-m1/types';
import {projectExamPreparationM2,readExamPreparationNoteM2,writeExamPreparationNoteM2,type ExamPreparationNoteM2} from './domain';

export type ExamPreparationActionM2={kind:'add';id:string;label:string;sourceAssetId:string|null}|{kind:'toggle';id:string;checked:boolean}|{kind:'reminder';enabled:boolean}|{kind:'report';confirmed:boolean}|{kind:'document-preparation';sourceAssetId:string;instructions:string;minutes:number|null;reminder:boolean;confirmed:true};
/** Atomic update of an existing scoped session. No clinical outcome mutation. */
export async function updateExamPreparationM2(personId:string,sessionId:string,expectedUpdatedAt:string,action:ExamPreparationActionM2):Promise<void>{
  const {data,error}=await getLocalFirstAuthUser();
  const uid=data.user?.id;
  if(error||!uid||!personId)throw Error('Identifique sua conta e pessoa ativa.');
  await db.transaction('rw',[db.persons,db.exam_orders,db.exam_sessions,db.clinical_assets,db.clinical_asset_links,db.syncQueue],async()=>{
    const owner=await db.persons.get(personId);
    if(owner?.user_id!==uid)throw Error('Pessoa não pertence à conta autenticada.');
    const session=await db.exam_sessions.get(sessionId);
    if(!session||session.user_id!==uid||session.person_id!==personId||session.deleted_at||session.status!=='scheduled'||session.updated_at!==expectedUpdatedAt)throw Error('Sessão alterada ou indisponível. Confira novamente.');
    const order=await db.exam_orders.get(session.order_id);
    if(!order||order.user_id!==uid||order.person_id!==personId||order.deleted_at)throw Error('Pedido indisponível.');
    const previous=readExamPreparationNoteM2(session.note);
    if(!previous)throw Error('Formato de checklist desconhecido. Nenhum dado foi substituído.');
    const previousAt=Date.parse(session.updated_at);
    if(!Number.isFinite(previousAt))throw Error('Versão da sessão inválida.');
    const at=new Date(Math.max(Date.now(),previousAt+1)).toISOString();
    let next:ExamPreparationNoteM2=previous;
    let preparationPatch:Partial<ExamSessionM1>={};
    const verifySource=async(sourceAssetId:string)=>{
      const asset=await db.clinical_assets.get(sourceAssetId);
      const links=await db.clinical_asset_links.where('asset_id').equals(sourceAssetId).toArray();
      if(!asset||asset.user_id!==uid||asset.person_id!==personId||asset.deleted_at||!links.some(l=>l.user_id===uid&&l.person_id===personId&&!l.deleted_at&&['request','protocol','supporting'].includes(l.role)&&((l.entity_type==='exam_order'&&l.entity_id===order.id)||(l.entity_type==='exam_session'&&l.entity_id===session.id))))throw Error('Documento de origem não vinculado a esta sessão ou pedido.');
    };
    if(action.kind==='add'){
      const label=action.label.trim();
      if(!action.id||!label||label.length>240||previous.items.length>=60)throw Error('Informe um item válido do checklist.');
      const prior=previous.items.find(x=>x.id===action.id);
      if(prior){if(prior.label===label&&prior.sourceAssetId===action.sourceAssetId)return;throw Error('Identidade de item já utilizada.');}
      if(action.sourceAssetId)await verifySource(action.sourceAssetId);
      next={...previous,items:[...previous.items,{id:action.id,label,sourceAssetId:action.sourceAssetId,checkedAt:null}]};
    }else if(action.kind==='toggle'){
      const item=previous.items.find(x=>x.id===action.id);
      if(!item)throw Error('Item não encontrado.');
      if(Boolean(item.checkedAt)===action.checked)return;
      next={...previous,items:previous.items.map(x=>x.id===action.id?{...x,checkedAt:action.checked?at:null}:x)};
    }else if(action.kind==='document-preparation'){
      if(session.prep_instructions?.trim()||session.prep_minutes!==null||session.prep_confirmed_by_user||previous.reportedAt)throw Error('Já existe preparo registrado. Preserve a orientação original.');
      const instructions=action.instructions.trim();
      if(action.confirmed!==true||!instructions||instructions.length>2000||!action.sourceAssetId)throw Error('Revise e confirme a orientação documental.');
      if(action.minutes!==null&&(!Number.isInteger(action.minutes)||action.minutes<0||action.minutes>10080))throw Error('Duração de preparo inválida.');
      if(action.reminder&&action.minutes===null)throw Error('Aviso exige duração explicitamente informada.');
      await verifySource(action.sourceAssetId);
      next={...previous,instructionSourceAssetId:action.sourceAssetId};
      preparationPatch={prep_instructions:instructions,prep_minutes:action.minutes,prep_confirmed_by_user:true,prep_reminder_opt_in:action.reminder};
    }else if(action.kind==='reminder'){
      const now=Date.now();
      const prep=projectExamPreparationM2(session,now);
      if(action.enabled&&(prep.state!=='planned'||prep.startsAt===null||prep.startsAt<=now))throw Error('O aviso exige preparo conferido com início previsto no futuro.');
      if(Boolean(session.prep_reminder_opt_in)===action.enabled)return;
      preparationPatch={prep_reminder_opt_in:action.enabled};
    }else if(action.kind==='report'){
      if(!session.prep_confirmed_by_user||!session.prep_instructions?.trim())throw Error('Nenhuma orientação de preparo confirmada nesta sessão.');
      if(Boolean(previous.reportedAt)===action.confirmed)return;
      next={...previous,reportedAt:action.confirmed?at:null};
    }
    const updated:ExamSessionM1={...session,...preparationPatch,note:writeExamPreparationNoteM2(next),updated_at:at,synced:false};
    await db.exam_sessions.put(updated);
    await enfileirarOperacao('exam_sessions','update',updated,{dispatchSync:false});
  });
  solicitarProcessamentoSync();
  if(typeof window!=='undefined')window.dispatchEvent(new Event('vault:health-reminders-reconcile'));
}
