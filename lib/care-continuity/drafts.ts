import {validDay,validHour} from '@/lib/dose-premium/center-view';
import type {ReviewScopeR3} from '@/lib/dose-premium/review-selection-r3';
import type {QuickDoseSessionDraft} from '@/components/saude/QuickDoseModal';
export type CareLooseDraft={id:string;scope:ReviewScopeR3;medicationId:string;day:string;hour:string;status:'draft'|'reviewed'|'persisted';paused?:QuickDoseSessionDraft;receipt?:{id:string;day:string;hour:string};linkedPendingKey?:string};
export const looseDraftSlot=(row:Pick<CareLooseDraft,'scope'|'medicationId'|'day'|'hour'>)=>JSON.stringify([row.scope.user_id,row.scope.person_id,row.medicationId,row.day,row.hour]);
export function addCareLooseDraft(rows:readonly CareLooseDraft[],draft:CareLooseDraft,scope:ReviewScopeR3,today:string):CareLooseDraft[]{
 if(!scope.user_id||!scope.person_id||draft.scope.user_id!==scope.user_id||draft.scope.person_id!==scope.person_id||!draft.id||!draft.medicationId||!validDay(draft.day)||draft.day>=today||!validHour(draft.hour)||draft.status!=='draft')throw Error('Confira a pessoa, o medicamento e o horário anterior.');
 if(rows.some(row=>row.id===draft.id||looseDraftSlot(row)===looseDraftSlot(draft)))throw Error('Esse medicamento e horário já estão na sessão. Edite o rascunho existente.');
 return [...rows,draft];
}
/** A reviewed draft is still not a persisted fact. Only the host's verified canonical read-back supplies a receipt. */
export function looseDraftProgress(rows:readonly CareLooseDraft[],scope:ReviewScopeR3){
 const owned=rows.filter(row=>row.scope.user_id===scope.user_id&&row.scope.person_id===scope.person_id);
 return {drafts:owned.filter(row=>row.status==='draft').length,reviewed:owned.filter(row=>row.status==='reviewed').length,persisted:owned.filter(row=>row.status==='persisted'&&!!row.receipt?.id).length};
}

/** A partial editor snapshot is not a receipt or review. Retain the last
 * valid checkpoint when a slot is incomplete, out of scope or duplicated. */
export function applyCareLooseDraftCheckpoint(rows:CareLooseDraft[],id:string,paused:QuickDoseSessionDraft,scope:ReviewScopeR3,today:string):CareLooseDraft[]{
 const row=rows.find(item=>item.id===id);
 if(!row||row.status==='persisted'||row.scope.user_id!==scope.user_id||row.scope.person_id!==scope.person_id||
    paused.accountId!==scope.user_id||paused.personId!==scope.person_id||!paused.medicationId||
    paused.now||!validDay(paused.day)||paused.day>=today||!validHour(paused.hour))return rows;
 const next:CareLooseDraft={...row,medicationId:paused.medicationId,day:paused.day,hour:paused.hour,paused,status:'draft'};
 if(rows.some(other=>other.id!==id&&looseDraftSlot(other)===looseDraftSlot(next)))return rows;
 if(JSON.stringify(row.paused)===JSON.stringify(paused)&&looseDraftSlot(row)===looseDraftSlot(next))return rows;
 return rows.map(item=>item.id===id?next:item);
}

/** Resume dismissal belongs to unfinished drafts, not the empty dose set.
 * Only a digest is persisted by the discovery hook. */
export function careDraftResumeSignature(rows:readonly CareLooseDraft[],scope:ReviewScopeR3):string {
 if(!scope.user_id||!scope.person_id)return "";
 const owned=rows.filter(row=>row.id&&row.scope.user_id===scope.user_id&&row.scope.person_id===scope.person_id&&(row.status==="draft"||row.status==="reviewed"));
 return owned.length?JSON.stringify([scope.user_id,scope.person_id,owned.map(row=>[row.id,row.medicationId,row.day,row.hour,row.status]).map(row=>JSON.stringify(row)).sort()]):"";
}
