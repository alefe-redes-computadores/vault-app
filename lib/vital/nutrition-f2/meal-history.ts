import type {MealRow,NutritionCheckin,Scope,MealKind} from '../model';
import {civil,own,requireId,requireScope} from '../validation';
import {coverageDetailed,UNITS,type Nutrient,type Profile} from './nutrition';
import {verifyExternalRow,externalEvidenceOf,externalIdentity} from './external-meal';
import {mealProfiles,type LegacyItem} from './persistence';
import {lastPortion,type FoodIdentity,type ConfirmedItem,type DraftItem,type MealDraft} from './meal-draft';
const keys=Object.keys(UNITS) as Nutrient[];
const assert=(ok:unknown,msg:string)=>{if(!ok)throw Error(msg);};
function scopedMeals(s:Scope,rows:readonly MealRow[]){const visible=rows.filter(r=>own(r,s)&&!r.deleted_at);assert(new Set(visible.map(x=>x.id)).size===visible.length,'Projeção de refeições duplicada');return visible;}
function profiles(s:Scope,m:MealRow):Profile[]{if(m.nutrition_f2){const result=mealProfiles(s,m.items as LegacyItem[],m.nutrition_f2);verifyExternalRow(s,{day:m.day,time:m.time,kind:m.kind,custom_label:m.custom_label,plan_version_id:m.plan_version_id,notes:m.notes,items:m.items,nutrition_f2:m.nutrition_f2});return result;}return m.items.map(i=>Object.fromEntries(Object.entries(i.nutrients).map(([k,amount])=>[k,{state:'known',amount,unit:UNITS[k as Nutrient]}])) as Profile);}
/** Reconcile both arrival orders and merged device snapshots without mutating facts.
 * A prior legacy confirmation only covers records already present before that review.
 * A later edit or import makes the pair ambiguous again.
 */
export function nutritionOverlapReviewIds(scope:Scope,day:string,rows:readonly MealRow[]):string[]{
 const s=requireScope(scope);civil(day);const visible=scopedMeals(s,rows).filter(m=>m.day===day);
 const result=new Set<string>();
 for(let i=0;i<visible.length;i++)for(let j=i+1;j<visible.length;j++){
  const a=visible[i],b=visible[j],ea=externalEvidenceOf(a),eb=externalEvidenceOf(b);
  if(!ea&&!eb)continue;
  const external=ea?a:b,other=ea?b:a,e=ea??eb!;
  const overlap=ea&&eb?externalIdentity(ea)===externalIdentity(eb)||Date.parse(ea.record.start)<Date.parse(eb.record.end)&&Date.parse(eb.record.start)<Date.parse(ea.record.end):external.kind===other.kind||other.time===null||other.kind==='custom'||external.kind==='custom';
  if(!overlap)continue;
  const knownBefore=(first:MealRow,second:NonNullable<typeof ea>)=>Number.isFinite(Date.parse(first.updated_at))&&Date.parse(first.updated_at)<Date.parse(second.reviewedAt)&&second.overlapConfirmed===true;
  const reviewed=ea&&eb?externalIdentity(ea)!==externalIdentity(eb)&&(knownBefore(a,eb)||knownBefore(b,ea)):knownBefore(other,e);
  if(!reviewed){result.add(a.id);result.add(b.id);}
 }
 return [...result].sort();
}
/** Ambiguous items keep their coverage slots but no quantified values enter aggregates. */
export function nutritionDayProfiles(scope:Scope,day:string,rows:readonly MealRow[]):Profile[]{const s=requireScope(scope);civil(day);const pending=new Set(nutritionOverlapReviewIds(s,day,rows));return scopedMeals(s,rows).filter(m=>m.day===day).flatMap(m=>profiles(s,m).map(p=>pending.has(m.id)?{}:p));}
/** Canonical meal projection, no store or write. Explicit partial totals and separate F1 declaration. */
export function nutritionDayF2(scope:Scope,day:string,rows:readonly MealRow[],checkins:readonly NutritionCheckin[]){const s=requireScope(scope);civil(day);const meals=scopedMeals(s,rows).filter(x=>x.day===day).sort((a,b)=>(a.time??'99:99').localeCompare(b.time??'99:99')||a.created_at.localeCompare(b.created_at));const ps=nutritionDayProfiles(s,day,meals);const declarations=checkins.filter(x=>own(x,s)&&!x.deleted_at&&x.day===day);return {day,meals,overlapReviewIds:nutritionOverlapReviewIds(s,day,meals),coverage:Object.fromEntries(keys.map(k=>[k,coverageDetailed(k,ps)])) as Record<Nutrient,ReturnType<typeof coverageDetailed>>,declared:declarations.length===1?structuredClone(declarations[0].daily_totals):null,declarationConflict:declarations.length>1,recordedItems:ps.length,scope:'recorded_items_only' as const};}
export function nutritionHistoryF2(scope:Scope,from:string,to:string,rows:readonly MealRow[],key:Nutrient){const s=requireScope(scope);civil(from);civil(to);const days=(Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000+1;assert(days>=1&&days<=366,'Período inválido');const visible=scopedMeals(s,rows).filter(x=>x.day>=from&&x.day<=to);return Array.from({length:days},(_,i)=>{const day=new Date(Date.parse(from+'T00:00:00Z')+i*86400000).toISOString().slice(0,10);const r=nutritionDayF2(s,day,visible,[]);return {day,recorded:r.meals.length>0,overlapReviewIds:r.overlapReviewIds,coverage:r.coverage[key]};});}
/** Last portion derives from the latest live canonical snapshot, not a second preference store. */
export function rememberedPortion(scope:Scope,identity:FoodIdentity,rows:readonly MealRow[]){const s=requireScope(scope);const history:ConfirmedItem[]=scopedMeals(s,rows).flatMap(m=>Object.values(m.nutrition_f2?.items??{}).map(x=>({scope:s,identity:x.identity,quantity:x.payload.consumed,confirmedAt:x.reviewedAt,itemId:x.payload.itemId,state:'confirmed' as const})));return lastPortion(s,identity,history);}
export function recentMeals(scope:Scope,kind:MealKind,rows:readonly MealRow[],limit=5){assert(Number.isInteger(limit)&&limit>=1&&limit<=20,'Limite inválido');return scopedMeals(requireScope(scope),rows).filter(x=>x.kind===kind).sort((a,b)=>b.day.localeCompare(a.day)||(b.time??'').localeCompare(a.time??'')||b.created_at.localeCompare(a.created_at)).slice(0,limit);}
/** Repeat copies compositions into a fresh review draft. No auto-consumption and no silent source refresh. F1 qualitative items stay explicit. */
export function repeatMealDraft(scope:Scope,meal:MealRow,newId:()=>string){const s=requireScope(scope);assert(own(meal,s)&&!meal.deleted_at,'Refeição indisponível');assert(!Object.values(meal.nutrition_f2?.items??{}).some(x=>x.payload.composition.source.provider==='health_connect'),'Total externo não pode ser repetido como prato.');const mealId=requireId(newId()),operationId=requireId(newId());const issued=new Set([mealId,operationId,meal.id,...meal.items.map(i=>i.id)]);assert(mealId!==operationId&&mealId!==meal.id&&operationId!==meal.id&&!meal.items.some(i=>i.id===mealId||i.id===operationId),'Identidades repetidas');function next(){const x=requireId(newId());assert(!issued.has(x),'Identidade repetida');issued.add(x);return x;}
 const items:DraftItem[]=[],legacy:LegacyItem[]=[];if(meal.nutrition_f2)mealProfiles(s,meal.items as LegacyItem[],meal.nutrition_f2);for(const i of meal.items){const r=meal.nutrition_f2?.items[i.id];if(r)items.push({id:next(),identity:structuredClone(r.identity),composition:structuredClone(r.payload.composition),quantity:structuredClone(r.payload.consumed),reviewed:false});else legacy.push({...structuredClone(i),id:next()});}return {draft:{scope:s,mealId,operationId,items} satisfies MealDraft,legacyForReview:legacy,requiresReview:true as const};}
