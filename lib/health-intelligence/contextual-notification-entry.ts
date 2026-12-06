import type { BrainCarePlan } from "./care-plan";
import type { HealthInsight } from "@/lib/health-insights";
import { isEligibleCarePlanNotification } from "./care-plan-notification";

export type ContextualNotificationIntent={kind:"care_plan"|"health_insight";userId:string;personId:string;itemId:string;expiresAt:number};
type ContextualPayload={type?:string;vaultCarePlan?:boolean;vaultHealthInsight?:boolean;userId?:string;personId?:string;carePlanItemId?:string;insightId?:string;actionId?:string};
const validId=(value:unknown):value is string=>typeof value==="string"&&value.length>0&&value.length<=512&&value.trim()===value&&!/[\u0000-\u001f\u007f]/.test(value);
const INTENT_TTL=15*60*1000;
export function parseContextualNotificationIntent(data:ContextualPayload,now=Date.now()):ContextualNotificationIntent|null{
  const care=data.type==="care_plan"||data.vaultCarePlan===true;
  const brain=data.type==="health_insight"||data.vaultHealthInsight===true;
  if(care===brain||!validId(data.userId)||!validId(data.personId)||!Number.isFinite(now)||data.actionId&&data.actionId!=="tap")return null;
  const itemId=care?data.carePlanItemId:data.insightId;
  return validId(itemId)?{kind:care?"care_plan":"health_insight",userId:data.userId,personId:data.personId,itemId,expiresAt:now+INTENT_TTL}:null;
}
type Scope={userId?:string|null;personId?:string|null;ready:boolean};
export type ContextualEntryDecision={state:"wait"|"discard"}|{state:"open"|"unavailable";href:string};
const SAFE_DETAIL_ROUTES=new Set(["/saude/retiradas/detalhes","/saude/medicamentos/detalhes","/saude/renovacao/detalhes","/saude/documentos/detalhes","/documentos/detalhes","/saude/consultas/detalhes","/saude/exames/detalhes","/saude/tratamentos/detalhes"]);
const SAFE_LIST_ROUTES=new Set(["/saude/retiradas","/saude/renovacao"]);
function currentCareHref(href:string):string|null{
  if(!href.startsWith("/")||href.startsWith("//")||/[\\\u0000-\u001f\u007f]/.test(href))return null;
  try{
    const route=new URL(href,"https://vault.invalid");
    if(route.origin!=="https://vault.invalid"||route.hash)return null;
    const detail=SAFE_DETAIL_ROUTES.has(route.pathname),list=SAFE_LIST_ROUTES.has(route.pathname);
    if(!detail&&!list)return null;
    const key=detail?"id":"medicamento_id";
    const values=route.searchParams.getAll(key);
    if(values.length!==1||!validId(values[0]))return null;
    return route.pathname+"?"+key+"="+encodeURIComponent(values[0]);
  }catch{return null;}
}
export function resolveContextualNotificationIntent(intent:ContextualNotificationIntent,scope:Scope,plan:BrainCarePlan|null,insights:readonly HealthInsight[],now=Date.now()):ContextualEntryDecision{
  if(!Number.isFinite(now)||now>=intent.expiresAt)return {state:"discard"};
  if(scope.userId&&scope.userId!==intent.userId)return {state:"discard"};
  if(!scope.ready||!scope.userId||!scope.personId)return {state:"wait"};
  if(scope.personId!==intent.personId)return {state:"discard"};
  if(intent.kind==="health_insight"){
    // Existing intelligence sheet owns exact ID resolution and its unavailable state.
    const href="/inteligencia?healthInsight="+encodeURIComponent(intent.itemId);
    return {state:insights.some(item=>item.id===intent.itemId)?"open":"unavailable",href};
  }
  if(!plan||plan.ownerKey!==intent.userId+":"+intent.personId)return {state:"wait"};
  const item=plan.items.find(row=>row.id===intent.itemId);
  const href=item&&isEligibleCarePlanNotification(item)?currentCareHref(item.href):null;
  return href?{state:"open",href}:{state:"unavailable",href:"/inteligencia#insight-decisoes"};
}
