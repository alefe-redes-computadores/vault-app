"use client";
import {useLiveQuery} from 'dexie-react-hooks';
import {useAuth} from '@/hooks/useAuth';
import {useActivePersonId} from '@/hooks/useActivePersonId';
import {db} from '@/lib/db';
import {MedicationFormatIcon} from './MedicationFormatIcon';
import {TreatmentIdentityIconR03} from './TreatmentIdentityR03';
import {Stethoscope,MapPin,Hospital,Store,type LucideIcon} from 'lucide-react';
import type {ExperienceContextItem} from '@/lib/health-intelligence/experience-context';
import {LOCAL_TYPE_STYLE} from '@/lib/ui/health-location-identity';
import {resolveExperienceIdentity} from '@/lib/health-intelligence/experience-identity';
/** A single presentation boundary: no name matching, no invented links. Dexie
 * observes the exact linked row; a missing row is retried after sync automatically. */
export function ExperienceEntityIcon({item,fallbackIcon:Fallback,fallbackTone}:{item:ExperienceContextItem;fallbackIcon:LucideIcon;fallbackTone:string}){
 const {user}=useAuth(),{activePersonId}=useActivePersonId();
 const uid=user?.id,pid=activePersonId,link=item.identity??(item.category==='tratamento'&&item.entityId?{kind:'treatment' as const,id:item.entityId}:undefined);
 const kind=link?.kind,id=link?.id;
 const found=useLiveQuery(async()=>{
  if(!uid||!pid||!kind||!id||id!==id.trim()||!id.trim())return null;
  const row=kind==='medication'?await db.medicamentos.get(id):kind==='treatment'?await db.tratamentos.get(id):kind==='professional'?await db.medicos.get(id):kind==='location'?await db.locais.get(id):kind==='hospital'?await db.hospitais.get(id):kind==='pharmacy'?await db.farmacias.get(id):null;
  return {uid,pid,kind,id,row};
 },[uid,pid,kind,id]);
 const row=found&&found.uid===uid&&found.pid===pid&&found.kind===kind&&found.id===id?resolveExperienceIdentity(link,found.row,uid,pid):null;
 const tone=kind==='professional'?'text-sky-300 bg-sky-400/10':kind==='hospital'?'text-rose-300 bg-rose-400/10':kind==='location'||kind==='pharmacy'?'text-emerald-300 bg-emerald-400/10':'bg-surface';
 const localStyle=kind==='location'&&row?LOCAL_TYPE_STYLE[row.tipo??'outro']??LOCAL_TYPE_STYLE.outro:null;
 const DirectoryIcon=localStyle?.icon??(kind==='professional'?Stethoscope:kind==='hospital'?Hospital:kind==='pharmacy'?Store:MapPin);
 return <span data-vault-context-identity={row?kind:'fallback'} className={`grid size-11 shrink-0 place-items-center rounded-xl ${row?tone:fallbackTone}`}>{!row?<Fallback size={21} aria-hidden="true"/>:kind==='medication'?<MedicationFormatIcon formato={row.formato} cores={row.cores} size={24}/>:kind==='treatment'?<TreatmentIdentityIconR03 entity={{id}} size={21}/>:<DirectoryIcon size={21} style={localStyle?{color:localStyle.color}:undefined} aria-hidden="true"/>}</span>;
}
