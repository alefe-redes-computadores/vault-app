"use client";
import {useState} from "react";
import type {DoseLog} from "@/lib/types";
import type {RemoteDoseReceipt} from "@/lib/dose-premium/ingress-guard";
import {readMacro02DoseReceipts} from "@/lib/sync/macro02-dose-receipts";
import {projectDoseReceiptTemporalEvidence} from "@/lib/dose-receipt-temporal-evidence";
import {projectDoseTemporalEvidence} from "@/lib/health-intelligence/clinical-temporal-evidence";

const format=(value:string|null)=>value?new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"medium"}).format(new Date(value)):"Não comprovado";
export function DoseTemporalEvidenceDetailsR3({row,userId,personId}:{row:DoseLog;userId:string;personId:string}){
 const [proof,setProof]=useState<RemoteDoseReceipt>();
 const [busy,setBusy]=useState(false);
 const [checked,setChecked]=useState(false);
 if(!row.id||row.user_id!==userId||row.person_id!==personId)return null;
 const local=projectDoseTemporalEvidence(row);
 const remote=projectDoseReceiptTemporalEvidence({user_id:userId,person_id:personId},row as unknown as Record<string,unknown>,proof);
 const verify=async()=>{
  if(busy||!row.id)return;
  setBusy(true);setProof(undefined);setChecked(false);
  try{setProof((await readMacro02DoseReceipts(userId,[row.id])).get(row.id));}
  catch{setProof(undefined);}
  finally{setBusy(false);setChecked(true);}
 };
 return <details className="mt-2 text-xs text-ink-muted">
  <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-ink-secondary">Horários e origem do registro</summary>
  <dl className="space-y-2 break-words">
   <div><dt>Registro desta ocorrência (relógio do dispositivo)</dt><dd className="text-ink-primary">{format(remote.factRecordedAt)}</dd></div>
   <div><dt>Criação da linha</dt><dd>{format(local.rowCreatedAt)}</dd></div>
   <div><dt>Última revisão da linha</dt><dd>{format(local.rowUpdatedAt)}</dd></div>
   <div><dt>Confirmação da revisão na nuvem</dt><dd className="text-ink-primary">{format(remote.remoteCommittedAt)}</dd></div>
   <div><dt>Estado local de sincronização</dt><dd>{local.syncState==="synced"?"Sincronizado":local.syncState==="pending"?"Pendente":"Não comprovado"}</dd></div>
  </dl>
  <p className="mt-2">Criação e atualização da linha não substituem o horário real informado. O recibo remoto comprova a revisão correspondente, não o instante em que o dispositivo recebeu a confirmação.</p>
  <button type="button" disabled={busy} onClick={()=>void verify()} className="mt-2 min-h-11 rounded-lg border border-ice/30 px-3 font-semibold text-ice">{busy?"Conferindo…":"Conferir recibo na nuvem"}</button>
  {checked&&!remote.remoteCommittedAt&&<p role="status" className="mt-1 text-amber-300">Recibo correspondente não comprovado. Os horários desconhecidos permanecem em aberto.</p>}
 </details>;
}
