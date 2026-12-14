import type {Table} from 'dexie';
import {db} from '@/lib/db';
import {getLocalFirstAuthUser} from '@/lib/supabase/local-auth';
import {validDay,validHour} from '@/lib/dose-premium/center-view';
import {DOSE_UNITS} from '@/lib/dose-premium/historical-unit';
import type {ReviewScopeR3} from '@/lib/dose-premium/review-selection-r3';
import {looseDraftSlot,type CareLooseDraft} from './drafts';

const KIND='care_continuity_g01',TTL=7*24*60*60*1000;
const key=(s:ReviewScopeR3)=>'care-continuity:'+JSON.stringify([s.user_id,s.person_id]);
type Journal=ReviewScopeR3&{id:string;kind:typeof KIND;schema_version:1;draft_revision:number;updated_at:number;expires_at:number;payload:CareLooseDraft[]};
const fail=():never=>{throw Error('Não foi possível preservar os rascunhos desta sessão. Confira o contexto antes de continuar.');};
const short=(x:unknown,n=512):x is string=>typeof x==='string'&&x.length<=n;
function normalized(rows:readonly CareLooseDraft[],s:ReviewScopeR3,today:string):CareLooseDraft[]{
 if(!Array.isArray(rows)||rows.length>500||!validDay(today))return fail();
 const ids=new Set<string>(),slots=new Set<string>(),out:CareLooseDraft[]=[];
 for(const row of rows){
  if(!row||row.scope?.user_id!==s.user_id||row.scope.person_id!==s.person_id||!short(row.id)||!row.id||
     !short(row.medicationId)||!row.medicationId||!validDay(row.day)||row.day>=today||!validHour(row.hour)||
     !['draft','reviewed','persisted'].includes(row.status))return fail();
  if(row.status==='persisted')continue; // never reconstruct receipts from a draft
  const slot=looseDraftSlot(row);if(ids.has(row.id)||slots.has(slot))return fail();ids.add(row.id);slots.add(slot);
  const draft:CareLooseDraft={id:row.id,scope:{...s},medicationId:row.medicationId,day:row.day,hour:row.hour,status:'draft'};
  if(row.paused){
   const p=row.paused,u=p.unitChoice,a=p.actualDraft;
   if(p.accountId!==s.user_id||p.personId!==s.person_id||p.medicationId!==row.medicationId||p.day!==row.day||p.hour!==row.hour||
      typeof p.quantity!=='number'||!Number.isFinite(p.quantity)&&!Number.isNaN(p.quantity)||
      typeof p.extra!=='boolean'||!short(p.reason,4000)||p.quantityText!=null&&!short(p.quantityText,128))return fail();
   if(u&&(!short(u.key,4096)||typeof u.touched!=='boolean'||!u.draft||
      u.draft.code!==null&&u.draft.code!=='custom'&&!Object.hasOwn(DOSE_UNITS,u.draft.code)||!short(u.draft.customLabel,128)))return fail();
   if(a&&(!short(a.context,4096)||!short(a.value,128)))return fail();
   draft.paused={accountId:p.accountId,personId:p.personId,medicationId:p.medicationId,day:p.day,hour:p.hour,
      now:false,quantity:p.quantity,extra:p.extra,reason:p.reason,unitChoice:u?structuredClone(u):null,
      quantityText:p.quantityText??null,actualDraft:a?structuredClone(a):null};
  }
  out.push(draft);
 }
 return out;
}
async function transact<T>(s:ReviewScopeR3,guard:()=>boolean,mode:'r'|'rw',run:(t:Table<Journal,string>)=>Promise<T>):Promise<T>{
 const {data,error}=await getLocalFirstAuthUser();
 const check=()=>{if(error||!guard()||!s.user_id||!s.person_id||data.user?.id!==s.user_id)fail();};
 check();const t=db.table<Journal,string>('vital_drafts');
 return db.transaction(mode,[db.persons,t],async()=>{check();if((await db.persons.get(s.person_id))?.user_id!==s.user_id)fail();const result=await run(t);check();return result;});
}
function inspect(row:Journal|undefined,s:ReviewScopeR3){
 if(row&&(row.id!==key(s)||row.user_id!==s.user_id||row.person_id!==s.person_id||row.kind!==KIND||row.schema_version!==1||
   !Number.isSafeInteger(row.draft_revision)||row.draft_revision<1||!Number.isFinite(row.expires_at)))fail();
 return row;
}
export async function readCareDraftJournal(s:ReviewScopeR3,today:string,guard:()=>boolean,now=Date.now()){
 return transact(s,guard,'r',async t=>{const row=inspect(await t.get(key(s)),s);
  return {revision:row?.draft_revision??null,drafts:row&&row.expires_at>now?normalized(row.payload,s,today):[],expired:!!row&&row.expires_at<=now};
 });
}
export async function writeCareDraftJournal(s:ReviewScopeR3,today:string,guard:()=>boolean,expected:number|null,rows:readonly CareLooseDraft[],now=Date.now()){
 const payload=normalized(rows,s,today);
 return transact(s,guard,'rw',async t=>{
  const row=inspect(await t.get(key(s)),s);if((row?.draft_revision??null)!==expected)fail();
  const revision=(row?.draft_revision??0)+1;
  await t.put({id:key(s),...s,kind:KIND,schema_version:1,draft_revision:revision,updated_at:now,expires_at:now+TTL,payload});
  return revision;
 });
}

/** A scoped, revision-bound reference to a durable, explicitly reviewed draft.
 * Never a writer grant or a remote receipt. */
export type CareDraftCommit={id:string;revision:number};
export async function consumeCareDraftJournal(commit:CareDraftCommit,scope:ReviewScopeR3,today:string,expected:{medicationId:string;day:string;hour:string},savedId:string){
 // Only called inside the canonical local dose transaction. Failure rolls
 // back the fact, stock and outbox too; never consume in a UI callback.
 if(!short(commit.id)||!commit.id||!Number.isSafeInteger(commit.revision)||commit.revision<1||!validDay(today))return fail();
 const t=db.table<Journal,string>('vital_drafts');
 if((await db.persons.get(scope.person_id))?.user_id!==scope.user_id)return fail();
 const row=inspect(await t.get(key(scope)),scope);
 if(!row||row.draft_revision!==commit.revision||row.expires_at<=Date.now())return fail();
 const drafts=normalized(row.payload,scope,today),draft=drafts.find(item=>item.id===commit.id);
 if(!draft||draft.medicationId!==expected.medicationId||draft.day!==expected.day||draft.hour!==expected.hour||!draft.paused)return fail();
 const saved=await db.doseLogs.get(savedId);
 if(!saved||saved.user_id!==scope.user_id||saved.person_id!==scope.person_id||saved.medicamento_id!==expected.medicationId||
    saved.data!==expected.day||saved.horario.slice(0,5)!==expected.hour||
    Boolean(saved.tomado_em)===Boolean(saved.ignorado_em)||
    (saved.tomado_em&&saved.quantidade!==draft.paused.quantity))return fail();
 await t.put({...row,draft_revision:row.draft_revision+1,updated_at:Date.now(),payload:drafts.filter(item=>item.id!==draft.id)});
}
