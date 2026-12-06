/** M2 canonical projections. Facts only; dates do not imply collection or results. */
import type { ExamOrderM1, ExamOrderItemM1, ExamSessionM1, ExamSessionItemM1 } from '@/lib/clinical-exams-m1/types';

export type ExamWorkspaceM2 = {
  order: ExamOrderM1;
  items: ExamOrderItemM1[];
  sessions: Array<{ session: ExamSessionM1; links: ExamSessionItemM1[] }>;
  pending: number;
  scheduled: number;
  collected: number;
  resulted: number;
};
export function projectExamWorkspaceM2(
  orders:readonly ExamOrderM1[],items:readonly ExamOrderItemM1[],sessions:readonly ExamSessionM1[],
  links:readonly ExamSessionItemM1[],userId:string,personId:string
):ExamWorkspaceM2[]{
  if(!userId||!personId)return [];
  const owned=(v:{user_id:string;person_id:string;deleted_at:string|null})=>v.user_id===userId&&v.person_id===personId&&!v.deleted_at;
  return orders.filter(owned).map(order=>{
    const ownItems=items.filter(row=>owned(row)&&row.order_id===order.id);
    const ids=new Set(ownItems.map(x=>x.id));
    const ownSessions=sessions.filter(row=>owned(row)&&row.order_id===order.id).map(session=>({
      session,links:links.filter(link=>owned(link)&&link.session_id===session.id&&link.order_id===order.id&&ids.has(link.exam_order_item_id))
    }));
    return {
      order,items:ownItems,sessions:ownSessions,
      pending:ownItems.filter(x=>x.status==='pending'||x.status==='recollection_needed').length,
      scheduled:ownItems.filter(x=>x.status==='scheduled').length,
      collected:ownItems.filter(x=>x.status==='collected'||x.status==='result_pending').length,
      resulted:ownItems.filter(x=>x.status==='result_received').length,
    };
  }).sort((a,b)=>b.order.created_at.localeCompare(a.order.created_at));
}

export type ExamReminderKindM2='prep'|'session'|'result';
export type ExamReminderPlanM2={key:string;sessionId:string;kind:ExamReminderKindM2;at:number;title:string;targetRoute:string};
export function planExamRemindersM2(
  rows:readonly ExamWorkspaceM2[], now:number=Date.now(),
):ExamReminderPlanM2[]{
  const notices:ExamReminderPlanM2[]=[];
  for(const row of rows)for(const {session,links} of row.sessions){
    if(session.deleted_at||!['scheduled','completed'].includes(session.status))continue;
    const live=links.filter(l=>l.status==='scheduled'||l.status==='collected');
    if(!live.length)continue;
    const scheduled=Date.parse(session.scheduled_at);
    if(!Number.isFinite(scheduled))continue;
    const base={sessionId:session.id,targetRoute:`/saude/exames/pedidos?id=${encodeURIComponent(row.order.id)}&sessao=${encodeURIComponent(session.id)}`};
    const add=(kind:ExamReminderKindM2,at:number,title:string)=>{
      if(at>now && Number.isFinite(at))notices.push({...base,kind,at,key:`${row.order.user_id}:${row.order.person_id}:${session.id}:${kind}`,title});
    };
    const pending=live.filter(l=>l.status==='scheduled').length;
    if(pending>0&&session.status==='scheduled'){
      if(session.appointment_reminder_opt_in)add('session',scheduled,`Exames agendados · ${session.laboratory_name||'Sessão confirmada'}`);
      const preparation=projectExamPreparationM2(session,now);
      if(session.prep_reminder_opt_in && preparation.state==='planned' && preparation.startsAt!==null)
        add('prep',preparation.startsAt,'Preparo informado para exames');
    }
    const pendingResults=live.some(l=>{
      const item=row.items.find(x=>x.id===l.exam_order_item_id);
      return item && (item.status==='collected'||item.status==='result_pending');
    });
    // A forecast never becomes a factual result, and a session with all results received has no result alarm.
    if(session.result_reminder_opt_in&&session.expected_result_at&&pendingResults)
      add('result',Date.parse(session.expected_result_at),'Previsão de disponibilização de laudos');
  }
  const ordered=notices.sort((a,b)=>a.at-b.at||a.key.localeCompare(b.key));
  const grouped:ExamReminderPlanM2[]=[];
  // Doze can throttle alarms inside a 9-minute window. One user-facing notice for
  // very close categories of the SAME session, without suppressing other sessions.
  for(const notice of ordered){
    const same=grouped.find(x=>x.sessionId===notice.sessionId && x.key.split(':').slice(0,2).join(':')===notice.key.split(':').slice(0,2).join(':') && Math.abs(x.at-notice.at)<9*60_000);
    if(same){
      same.title='Preparo / sessão de exames · alertas agrupados';
      same.key= `${same.key}+${notice.kind}`;
      continue;
    }
    grouped.push({...notice});
  }
  return grouped;
}

export function localCivilToIsoM2(value:string):string{
  // HTML datetime-local intentionally uses device's civil timezone; reject DST gaps.
  if(!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error('Informe data e horário válidos.');
  const d=new Date(value);
  if(!Number.isFinite(d.getTime()))throw Error('Data fora do calendário.');
  const pad=(n:number)=>String(n).padStart(2,'0');
  const round=`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if(round!==value)throw Error('Horário inexistente no fuso deste aparelho.');
  return d.toISOString();
}
export function displayCivilM2(value:string,timeZone?:string):string{
  const d=new Date(value);
  try{return Number.isFinite(d.getTime())?d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short',...(timeZone?{timeZone}:{})}):'Data não informada';}
  catch{return 'Data ou fuso não informado';}
}
export function examCivilDayM2(value:string,timeZone:string):string|null{
  if(!timeZone?.trim())return null;
  try{
    const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));
    const get=(type:string)=>parts.find(p=>p.type===type)?.value;
    return get('year')+'-'+get('month')+'-'+get('day');
  }catch{return null;}
}
export function validPrepSourceM2(value:string):boolean{return ['laboratorio','profissional','documento'].includes(value);}
export function prepSourceNoteM2(value:string,notes:string):string{
  if(!validPrepSourceM2(value))throw Error('Informe a origem real do preparo.');
  const labels:Record<string,string>={laboratorio:'laboratório',profissional:'profissional de saúde',documento:'documento do pedido'};
  return `Fonte declarada do preparo: ${labels[value]}.${notes.trim()?` Observação: ${notes.trim().slice(0,400)}`:''}`;
}

/** Reuse the canonical session note column and M1 sync envelope. Legacy free text
 * is preserved verbatim; new structured checklist is never an exam result.
 * Unknown/malformed reserved versions are read-only, not overwritten. */
const PREPARATION_NOTE_PREFIX='VAULT_EXAM_PREPARATION_V1\n';
export type ExamChecklistItemM2={id:string;label:string;sourceAssetId:string|null;checkedAt:string|null};
export type ExamPreparationNoteM2={version:1;legacyNote:string|null;items:ExamChecklistItemM2[];reportedAt:string|null;instructionSourceAssetId?:string|null};
const isoInstant=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
export function readExamPreparationNoteM2(note:string|null|undefined):ExamPreparationNoteM2|null{
  if(!note?.startsWith('VAULT_EXAM_PREPARATION_'))return {version:1,legacyNote:note??null,items:[],reportedAt:null};
  if(!note.startsWith(PREPARATION_NOTE_PREFIX))return null;
  try{
    const p=JSON.parse(note.slice(PREPARATION_NOTE_PREFIX.length)) as ExamPreparationNoteM2;
    if(p?.version!==1||(p.legacyNote!==null&&typeof p.legacyNote!=='string')||(p.reportedAt!==null&&!isoInstant(p.reportedAt))||!Array.isArray(p.items)||p.items.length>60)return null;
    if(p.instructionSourceAssetId!==undefined&&p.instructionSourceAssetId!==null&&(typeof p.instructionSourceAssetId!=='string'||!p.instructionSourceAssetId))return null;
    if(p.items.some(x=>!x||typeof x.id!=='string'||!x.id||typeof x.label!=='string'||!x.label.trim()||x.label.length>240||(x.sourceAssetId!==null&&(typeof x.sourceAssetId!=='string'||!x.sourceAssetId))||(x.checkedAt!==null&&!isoInstant(x.checkedAt))))return null;
    if(new Set(p.items.map(x=>x.id)).size!==p.items.length)return null;
    return p;
  }catch{return null;}
}
export function writeExamPreparationNoteM2(note:ExamPreparationNoteM2):string{
  const value=PREPARATION_NOTE_PREFIX+JSON.stringify(note);
  if(!readExamPreparationNoteM2(value))throw Error('Checklist de preparo inválido.');
  return value;
}
export function projectExamPreparationM2(session:Pick<ExamSessionM1,'scheduled_at'|'timezone_name'|'status'|'prep_minutes'|'prep_instructions'|'prep_confirmed_by_user'|'note'>,asOf=Date.now()){
  const checklist=readExamPreparationNoteM2(session.note);
  const at=isoInstant(session.scheduled_at)?Date.parse(session.scheduled_at):NaN;
  const minutes=session.prep_minutes;
  const validZone=examCivilDayM2(session.scheduled_at,session.timezone_name)!==null;
  const documented=Boolean(session.prep_confirmed_by_user&&session.prep_instructions?.trim());
  const startsAt=validZone&&Number.isFinite(at)&&documented&&typeof minutes==='number'&&Number.isInteger(minutes)&&minutes>=0&&minutes<=10080?at-minutes*60000:null;
  const reported=documented&&checklist?.reportedAt&&Date.parse(checklist.reportedAt)<=asOf;
  const state=session.status==='cancelled'||session.status==='missed'?'cancelled' as const:
    reported?'reported' as const:session.status==='scheduled'&&startsAt!==null&&at>asOf?'planned' as const:'unconfirmed' as const;
  return {startsAt,state,documented,checklist};
}

/** Only confirmed source and valid appointment data contribute to detailed copy.
 * A timer is never evidence of fasting, completed preparation or a returned result. */
export function examReminderCopyM2(item:ExamReminderPlanM2,session:ExamSessionM1|undefined,mode:"discreet"|"contextual"|"detailed",now:number){
 const discreet={title:"Lembrete do VAULT",body:"Você tem um lembrete programado. Abra o VAULT para conferir."};
 if(mode==="discreet"||!session)return discreet;
 const generic={title:"Exames · VAULT",body:"Confira seu compromisso ou acompanhamento na área de exames."};
 if(mode!=="detailed")return generic;
 const appointment=displayCivilM2(session.scheduled_at,session.timezone_name);
 if(item.kind==="prep"){
  const prep=projectExamPreparationM2(session,now);
  if(prep.state!=="planned"||prep.startsAt!==item.at||!prep.documented)return generic;
  const minutes=session.prep_minutes!;
  const duration=minutes%60===0?(minutes/60)+" h":minutes+" min";
  return {title:"Horário previsto para iniciar o preparo",body:"Sessão: "+appointment+". Duração informada: "+duration+". Confira a orientação registrada: "+(session.prep_instructions??"").trim().slice(0,320)};
 }
 if(item.kind==="session")return {title:"Sessão de exames agendada",body:"Horário informado: "+appointment+". Confira local e instruções no VAULT."};
 if(item.kind==="result")return {title:"Previsão de laudos",body:"Confira a previsão cadastrada. Este aviso não confirma que os resultados estão disponíveis."};
 return generic;
}
