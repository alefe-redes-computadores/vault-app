import type {ExperienceContextItem} from './experience-context';
type IdentityRow={id?:string;user_id?:string;person_id?:string|null;formato?:string;cores?:string[];nome?:string;tipo?:string;deleted_at?:string|null};
export function resolveExperienceIdentity(link:ExperienceContextItem['identity'],row:IdentityRow|null|undefined,uid:string|undefined,pid:string|null|undefined):IdentityRow|null{
 if(!link||!uid||!pid||!row||!link.id||link.id!==link.id.trim()||row.id!==link.id||row.user_id!==uid||row.deleted_at)return null;
 if(link.kind==='medication'||link.kind==='treatment'){if(row.person_id!==pid)return null;}
 else if(row.person_id&&row.person_id!==pid)return null;
 if(link.kind==='medication'&&!row.formato?.trim())return null;
 if(link.kind!=='medication'&&link.kind!=='treatment'&&!row.nome?.trim())return null;
 return row;
}
