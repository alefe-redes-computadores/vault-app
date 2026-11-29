"use client";
import {useEffect,useState} from "react";
import {FileWarning} from "lucide-react";
/** Read-only historical evidence. It never implies an existing document,
 * verified deletion, valid prescription or authorization to restore an ID. */
export function Macro02HistoricalReferenceNotice({uid,personId,renewalId,medicationId,localMissing}:{uid:string;personId:string;renewalId:string;medicationId:string;localMissing:boolean}){
 const [archived,setArchived]=useState(false);
 useEffect(()=>{
  let current=true;setArchived(false);
  if(!navigator.onLine||!uid||!personId||!renewalId)return;
  const guard=()=>{if(!current||document.visibilityState!=="visible")throw Error("inactive")};
  void import("@/lib/sync/macro02-legacy-history").then(async m=>{
   const proofs=await m.readAuthenticatedLegacyHistoryByIds(uid,[renewalId],guard);
   if(current)setArchived(proofs.some(p=>p.kind==="document"&&p.record_id===renewalId&&p.user_id===uid&&p.person_id===personId&&p.medication_id===medicationId));
  }).catch(()=>{ /* absent or unavailable proof is never a positive result */ });
  return()=>{current=false};
 },[uid,personId,renewalId,medicationId]);
 if(!localMissing&&!archived)return null;
 return <aside aria-label="Referência documental indisponível" className="mx-5 mt-4 flex items-start gap-3 rounded-2xl border border-amber-400/20 bg-surface p-4"><FileWarning size={18} className="mt-0.5 shrink-0 text-amber-300"/><div><p className="text-sm font-semibold text-ink-primary">{archived?"Referência histórica preservada":"Documento vinculado indisponível"}</p><p className="mt-1 text-xs leading-relaxed text-ink-secondary">{archived?"A referência original foi preservada como evidência histórica. Nenhum documento foi restaurado e não há confirmação de exclusão.":"O documento não está disponível na base deste aparelho. A ausência não confirma exclusão nem validade da receita."}</p></div></aside>;
}
