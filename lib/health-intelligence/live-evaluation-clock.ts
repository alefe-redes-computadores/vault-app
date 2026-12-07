import type { HealthInsightContext } from "@/lib/health-insights";
import { canonicalExamBoundaries } from "./canonical-exam-context";
import { classifyDoseRealization } from "@/lib/dose-slot-authority";
// Boundaries already used by medication-safety, V52 and longitudinal risk.
// No timer is installed for an empty context; each wake is a single factual boundary.
const WINDOWS=[24,48,168,336,672].map(h=>h*3600000);
export function nextBrainEvaluationAt(context:HealthInsightContext,now:number):number|null{
  if(!context.userId||!context.personId||!Number.isFinite(now))return null;
  let next=Infinity;
  for(const log of context.doseLogs){
    if(log.user_id!==context.userId||log.person_id!==context.personId)continue;
    const evidence=classifyDoseRealization(log);
    if(evidence.state!=="taken"&&evidence.state!=="ignored")continue;
    const stamp=Date.parse(evidence.confirmedAt||"");
    if(!Number.isFinite(stamp)||stamp>now)continue;
    for(const duration of WINDOWS){
      const boundary=stamp+duration+1;
      if(boundary>now&&boundary<next)next=boundary;
    }
  }
  for(const at of canonicalExamBoundaries(context,now))next=Math.min(next,at);
  return Number.isFinite(next)?next:null;
}
