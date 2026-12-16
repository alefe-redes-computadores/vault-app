'use client';
import {useLiveQuery} from 'dexie-react-hooks';
import {db} from '@/lib/db';
import {parseMacro02DeviceR5} from '@/lib/dose-premium/cutover-device-authority-r5';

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
