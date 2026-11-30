'use client';
import { useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/lib/db';
import { useAuth } from '@/hooks/useAuth';
import { useActivePersonId } from '@/hooks/useActivePersonId';
import { careflowM2Repository } from '@/lib/repositories/careflowM2';
import type { CareFlowEventInputM2, CareFlowEventM2 } from '@/lib/careflow-m2/domain';
export function useCareFlowM2(){
  const {user}=useAuth();const {activePersonId}=useActivePersonId();
  const scoped=useLiveQuery(async()=>{
    const userId=user?.id,personId=activePersonId;
    if(!userId||!personId)return {userId,personId,rows:[]};
    const rows=await db.careflow_events_m2.where('person_id').equals(personId).toArray();
    return {userId,personId,rows:rows.filter(e=>e.user_id===userId&&e.person_id===personId).sort((a,b)=>b.created_at.localeCompare(a.created_at))};
  },[user?.id,activePersonId]);
  // Dexie may retain the previous result while a new scope is loading.
  const events=scoped&&scoped.userId===user?.id&&scoped.personId===activePersonId?scoped.rows:undefined;
  const append=useCallback(async(input:CareFlowEventInputM2)=>{
    if(!activePersonId||!user?.id)throw new Error('Pessoa não identificada.');
    return careflowM2Repository.append(activePersonId,input);
  },[activePersonId,user?.id]);
  const appendMany=useCallback(async(inputs:readonly CareFlowEventInputM2[])=>{
    if(!activePersonId||!user?.id)throw new Error('Pessoa não identificada.');
    return careflowM2Repository.appendMany(activePersonId,inputs);
  },[activePersonId,user?.id]);
  return {events:events as CareFlowEventM2[]|undefined,loading:events===undefined,append,appendMany,activePersonId,userId:user?.id||''};
}
