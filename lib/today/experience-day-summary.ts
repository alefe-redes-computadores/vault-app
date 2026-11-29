import type {DoseCenterView} from '../dose-premium/center-view';
import type {TodayDoseEvidence} from '../dose-premium/today-adapter';
import {isScheduledRoutineEvidence} from '@/lib/today/timeline-summary';

/** Read-only consumer of Macro02, not a new slot or stock authority. */
export function premiumRoutineEvidence(item:TodayDoseEvidence){
 return item.scheduleOrigin==='continuous'||item.scheduleOrigin==='temporary_course'||item.scheduleOrigin==='ad_hoc'||isScheduledRoutineEvidence(item)||Boolean(item.isExpectedUnconfirmed&&!item.isAvulsa&&!item.isSintoma);
}
export function projectPremiumDaySummary(view:DoseCenterView){
 const ready=view.ready, conflict=view.dataConflict, r=view.routineSummary;
 const isToday=view.day===view.today;
 const count=(rows:readonly {routine:boolean}[])=>rows.filter(row=>row.routine).length;
 const pending=ready&&isToday?count(view.groups.overdue)+count(view.groups.due_now):0;
 const upcoming=ready&&isToday?count(view.groups.upcoming):0;
 const extra=ready?view.groups.confirmed.filter(row=>row.origin==='sos'||row.origin==='extra').length:0;
 return {ready,conflict,pending,upcoming,extra,total:r.total,taken:r.taken,ignored:r.ignored,unresolved:r.unresolved,adherencePercent:r.adherencePercent,resolutionPercent:r.resolutionPercent,railPending:ready&&isToday?pending:0};
}
export type PremiumDaySummary=ReturnType<typeof projectPremiumDaySummary>;
export function homeRoutineDestination(ready:boolean,pending:number):'review'|'today'{
 return ready&&pending>0?'review':'today';
}
