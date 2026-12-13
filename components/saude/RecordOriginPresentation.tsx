"use client";
import {useLiveQuery} from "dexie-react-hooks";
import {Smartphone} from "lucide-react";
import {db} from "@/lib/db";
import {useAuth} from "@/hooks/useAuth";
import {useActivePersonId} from "@/hooks/useActivePersonId";
import {recordOriginPresentation} from "@/lib/health-connect/record-origin-presentation";
import type {RegistroSaude} from "@/lib/types";
export function RecordOriginPresentation({record}:{record:RegistroSaude}){
 const {user}=useAuth(),{activePersonId}=useActivePersonId();
 const uid=user?.id??"",pid=activePersonId??"",scope=JSON.stringify([uid,pid,record.id,record.device_id]);
 const device=useLiveQuery(async()=>({scope,value:uid&&pid&&record.user_id===uid&&record.person_id===pid&&record.device_id?await db.health_devices.get(record.device_id):undefined}),[scope,uid,pid,record.user_id,record.person_id,record.device_id]);
 if(!record.source&&!record.device_id)return null;
 const info=recordOriginPresentation(record,device?.scope===scope?device.value:undefined,uid,pid);
 if(!info)return null;
 return <div className="mt-3 rounded-xl border border-surface-border bg-surface-raised/40 p-3"><div className="flex items-start gap-2"><Smartphone size={18} className="shrink-0 text-ice"/><div className="min-w-0 flex-1"><p className="text-[11px] text-ink-muted">Origem registrada</p><p className="mt-0.5 break-words text-sm font-semibold">{info.origin}</p>{info.linked&&<p className="mt-1 break-words text-xs text-ink-secondary">Aparelho associado: {info.linked}</p>}</div></div>{info.limitation&&<p className="mt-2 text-[11px] leading-relaxed text-ink-muted">{info.limitation}</p>}</div>;
}
