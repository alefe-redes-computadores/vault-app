import {db,safeAddSettings,safeUpdateSettings} from "@/lib/db";
import {enfileirarOperacao,solicitarProcessamentoSync} from "@/lib/sync/enfileirarOperacao";
import {selectSettingsWriteTarget} from "./settings";
import {mergeInboxCommunications,markInboxRows,validInboxCommunication,type InboxCommunication} from "@/lib/notification-inbox/domain";

export async function readNotificationInbox(userId:string){
 if(!userId)return [];
 const rows=await db.settings.where("user_id").equals(userId).toArray();
 return mergeInboxCommunications(rows.map(r=>r.notification_inbox),userId);
}
async function mutate(userId:string,personId:string,fn:(rows:InboxCommunication[])=>InboxCommunication[]){
 if(!userId||!personId)throw Error("Conta ou pessoa indisponível.");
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
  if(!saved)throw Error("Falha ao persistir comunicação.");
  await enfileirarOperacao("settings",target?"update":"add",{id,user_id:userId,updated_at:saved.updated_at,notification_inbox:next},{dispatchSync:false});
  changed=true;
 });
 if(changed)solicitarProcessamentoSync();
}
export async function recordInboxCommunication(row:InboxCommunication){
 if(!validInboxCommunication(row))throw Error("Comunicação inválida.");
 await mutate(row.user_id,row.person_id,all=>mergeInboxCommunications([all,[row]],row.user_id));
}
export async function markInboxCommunication(userId:string,personId:string,ids:readonly string[],action:"read"|"view"|"dismiss",at=new Date().toISOString()){
 await mutate(userId,personId,all=>markInboxRows(all,userId,personId,ids,action,at));
}
export async function recordInboxNativeFact(userId:string,personId:string,id:string,field:"accepted_at"|"delivered_at"|"cancelled_at",at=new Date().toISOString()){
 await mutate(userId,personId,all=>all.map(r=>r.user_id===userId&&r.person_id===personId&&r.id===id?{...r,[field]:r[field]&&r[field]!<at?r[field]:at}:r));
}
