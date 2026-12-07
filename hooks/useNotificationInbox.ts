"use client";
import {useEffect,useMemo,useState,useRef,useCallback} from "react";
import {useLiveQuery} from "dexie-react-hooks";
import {useAuth} from "@/hooks/useAuth";
import {useActivePersonId} from "@/hooks/useActivePersonId";
import {markInboxCommunication} from "@/lib/repositories/notificationInbox";
import {db} from "@/lib/db";
import {inboxRows,isInboxUnread,mergeInboxCommunications,projectInboxRows,type InboxCommunication} from "@/lib/notification-inbox/domain";
import {resolveInboxDestination} from "@/lib/notification-inbox/navigation";
import {useRouter} from "next/navigation";
import {useToast} from "@/components/ToastProvider";
export function useNotificationInbox(){
 const {user}=useAuth(),{activePersonId}=useActivePersonId(),router=useRouter(),{showToast}=useToast();
 const uid=user?.id??"",pid=activePersonId??"",scope=JSON.stringify([uid,pid]);
 const current=useRef(scope);current.current=scope;
 const [now,setNow]=useState(Date.now),[storageError,setStorageError]=useState(false);
 const snapshot=useLiveQuery(async()=>{
  if(!uid||!pid)return {scope,rows:[] as InboxCommunication[],error:false};
  try{const person=await db.persons.get(pid);if(person?.user_id!==uid)return {scope,rows:[] as InboxCommunication[],error:true};const settings=await db.settings.where("user_id").equals(uid).toArray();return {scope,rows:mergeInboxCommunications(settings.map(r=>r.notification_inbox),uid),error:false};}catch{return {scope,rows:[] as InboxCommunication[],error:true};}
 },[uid,pid,scope]);
 useEffect(()=>{
  setStorageError(false);
  const refresh=()=>setNow(Date.now()),failed=()=>setStorageError(true);
  const tick=window.setInterval(refresh,30000);
  window.addEventListener("focus",refresh);window.addEventListener("vault:inbox-storage-error",failed);
  return()=>{window.clearInterval(tick);window.removeEventListener("focus",refresh);window.removeEventListener("vault:inbox-storage-error",failed);};
 },[scope]);
 const rows=useMemo(()=>snapshot?.scope===scope?projectInboxRows(inboxRows(snapshot.rows,uid,pid,now)):[],[snapshot,scope,uid,pid,now]);
 const unread=rows.filter(isInboxUnread);
 const mark=useCallback(async(ids:readonly string[],action:"read"|"dismiss"|"view"="read")=>{
  if(!uid||!pid||current.current!==scope||!ids.length)return;
  try{await markInboxCommunication(uid,pid,ids,action);if(current.current===scope){setStorageError(false);setNow(Date.now());}}catch{if(current.current===scope)showToast("Não foi possível atualizar a leitura.","error");}
 },[uid,pid,scope,showToast]);
 const open=useCallback(async(row:InboxCommunication)=>{
  if(current.current!==scope||row.user_id!==uid||row.person_id!==pid)return false;
  try{
   const href=await resolveInboxDestination(row,uid,pid);
   if(current.current!==scope)return false;
   await markInboxCommunication(uid,pid,[row.id],"open");
   if(current.current!==scope)return false;
   if(!href){showToast("O registro original não está disponível para esta pessoa.","info");return false;}
   router.push(href);return true;
  }catch{if(current.current===scope)showToast("Não foi possível abrir a comunicação.","error");return false;}
 },[scope,uid,pid,router,showToast]);
 return {scope,rows,unread,now,loading:!!uid&&!!pid&&snapshot?.scope!==scope,unavailable:!uid||!pid||snapshot?.scope===scope&&snapshot.error||storageError,mark,open};
}
