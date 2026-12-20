'use client';
import {useEffect,useRef} from 'react';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/lib/db';
import {parseMacro02DeviceR5} from '@/lib/dose-premium/cutover-device-authority-r5';
import {cachedReviewProofs,doseLogsRepository} from '@/lib/repositories/doseLogs';
import type {ScopedStockRow} from '@/lib/dose-premium/stock-context';

export function useStockReviewEpoch(uid?:string|null,person?:string|null){
  const key=uid&&person?JSON.stringify([uid,person]):null;
  const marker=useLiveQuery(async()=>{
    if(!key||!uid)return null;
    try{
      const row=await db.table('macro02_device_enrollment').get(uid);
      return {key,epoch:parseMacro02DeviceR5(row,uid)?.epoch};
    }catch{return null;}
  },[key]);
  return marker?.key===key?marker.epoch:undefined;
}

/** HV06: Bounded automatic stock count proof lookup for pending reviews across Hoje & Historico. */
export function useAutoStockCountProofs(input:{
  enabled:boolean;
  userId?:string|null;
  personId?:string|null;
  epoch?:string;
  medications?:readonly ScopedStockRow[]|null;
  reviewCount?:number|null;
}){
  const attempted=useRef(new Set<string>());
  useEffect(()=>{
    const {enabled,userId,personId,epoch,medications,reviewCount}=input;
    if(!enabled||!userId||!personId||!reviewCount||reviewCount<=0||!medications?.length)return;
    const scope={user_id:userId,person_id:personId};
    const known=epoch?cachedReviewProofs(scope,epoch,medications):new Map();
    const candidates=medications.filter(m=>m.id&&m.user_id===userId&&m.person_id===personId&&m.estoque_ciclo_id&&!known.has(m.id)).slice(0,6);
    for(const med of candidates){
      const key=JSON.stringify([userId,personId,med.id,med.estoque_ciclo_id,med.updated_at]);
      if(attempted.current.has(key))continue;
      attempted.current.add(key);
      void doseLogsRepository.readStockCountProof(personId,med.id!).catch(()=>{});
    }
  },[input.enabled,input.userId,input.personId,input.epoch,input.medications,input.reviewCount]);
}
