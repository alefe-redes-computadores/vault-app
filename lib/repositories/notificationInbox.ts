import {db,safeAddSettings,safeUpdateSettings} from "@/lib/db";
import {enfileirarOperacao,solicitarProcessamentoSync} from "@/lib/sync/enfileirarOperacao";
import {requireLocalFirstUserId} from "@/lib/supabase/local-auth";
import {selectSettingsWriteTarget} from "./settings";
import {mergeInboxCommunications,markInboxRows,validInboxCommunication,expandInboxSelection,inboxReceiptContains,type InboxCommunication} from "@/lib/notification-inbox/domain";

export async function readNotificationInbox(userId:string){
 if(!userId)return [];
 if(await requireLocalFirstUserId()!==userId)throw Error("Conta fora do escopo.");
 const rows=await db.settings.where("user_id").equals(userId).toArray();
 return mergeInboxCommunications(rows.map(r=>r.notification_inbox),userId);
}
async function mutate(userId:string,personId:string,fn:(rows:InboxCommunication[])=>InboxCommunication[]){
 if(!userId||!personId||await requireLocalFirstUserId()!==userId)throw Error("Conta ou pessoa indisponível.");
 let changed=false;
 await db.transaction("rw",[db.settings,db.persons,db.syncQueue],async()=>{
  const person=await db.persons.get(personId);
  if(person?.user_id!==userId)throw Error("Pessoa fora da conta.");
  const rows=await db.settings.where("user_id").equals(userId).toArray();
  const current=mergeInboxCommunications(rows.map(r=>r.notification_inbox),userId);
  const next=mergeInboxCommunications([fn(current)],userId);
  if(JSON.stringify(current)===JSON.stringify(next))return;
  const target=selectSettingsWriteTarget(rows,userId);
  const id=target?target.id:await safeAddSettings({user_id:userId,notification_inbox:next});
  if(target)await safeUpdateSettings(id,{notification_inbox:next});
  for(const r of rows)if(r.id!==id)await db.settings.update(r.id,{notification_inbox:next});
  const saved=await db.settings.get(id);
  if(!saved||!inboxReceiptContains(next,saved.notification_inbox,userId))throw Error("Falha ao persistir comunicação.");
  if(typeof window!=="undefined"&&window.__isCloudUpdate)throw Error("CN02_SYNC_BUSY");
  await enfileirarOperacao("settings",target?"update":"add",{id,user_id:userId,updated_at:saved.updated_at,notification_inbox:next},{dispatchSync:false});
  changed=true;
 });
 if(changed)solicitarProcessamentoSync();
}
export async function recordInboxCommunication(row:InboxCommunication){
 if(!validInboxCommunication(row))throw Error("Comunicação inválida.");
 await mutate(row.user_id,row.person_id,all=>mergeInboxCommunications([all,[row]],row.user_id));
}
export async function markInboxCommunication(userId:string,personId:string,ids:readonly string[],action:"read"|"view"|"dismiss"|"open",at=new Date().toISOString()){
 // Capture the selected IDs at the gesture, never a global read watermark.
 // Retry only the anti-echo collision; all writes remain in the existing transaction/outbox.
 for(let attempt=0;;attempt++)try{
  await mutate(userId,personId,all=>{
   const targets=expandInboxSelection(all,userId,personId,ids);
   if(ids.length&&!targets.length)throw Error("Comunicação não localizada no escopo.");
   return action==="open"?markInboxRows(markInboxRows(all,userId,personId,targets,"view",at),userId,personId,targets,"read",at):markInboxRows(all,userId,personId,targets,action,at);
  });return;
 }catch(error){if(!(error instanceof Error)||error.message!=="CN02_SYNC_BUSY"||attempt>=5)throw error;await new Promise(resolve=>setTimeout(resolve,100*2**attempt));}
}
export async function recordInboxNativeFact(userId:string,personId:string,id:string,field:"accepted_at"|"delivered_at"|"cancelled_at",at=new Date().toISOString()){
 await mutate(userId,personId,all=>all.map(r=>r.user_id===userId&&r.person_id===personId&&r.id===id?{...r,[field]:r[field]&&r[field]!<at?r[field]:at}:r));
}

export async function recordInboxBatch(rows:InboxCommunication[]){
 const groups=new Map<string,InboxCommunication[]>();
 for(const row of rows){
  if(!validInboxCommunication(row))throw Error("Comunicação inválida.");
  const key=JSON.stringify([row.user_id,row.person_id]);groups.set(key,[...(groups.get(key)??[]),row]);
 }
 for(const group of groups.values()){
  const {user_id,person_id}=group[0];
  await mutate(user_id,person_id,all=>mergeInboxCommunications([all,group],user_id));
 }
}
