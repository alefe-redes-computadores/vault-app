/** Read-only handoff proposal for the existing Intelligence producer registry.
 * This module creates no alert, ledger, network request or clinical assessment.
 * Adoption of the typed reference belongs to the Foundation owner. */
import type {MealRow,Scope} from '../model';
import {civil,own,requireScope} from '../validation';
import {nutritionObservations} from './consumer-projection';
import {nutritionOverlapReviewIds} from './meal-history';
import {mealFactRef,mealsMayOverlap,pairReviewed} from './overlap-pairs';

export function proposeVitalNutritionEvidence(scope:Scope,from:string,to:string,meals:readonly MealRow[]){
 const s=requireScope(scope);civil(from);civil(to);
 const rows=meals.filter(x=>own(x,s)&&!x.deleted_at);
 const primary=rows.filter(x=>x.day>=from&&x.day<=to);
 const days=[...new Set(primary.map(x=>x.day))];
 const observed=nutritionObservations(s,from,to,rows,[],[],[]);
 const pending=new Set(days.flatMap(day=>nutritionOverlapReviewIds(s,day,rows)));
 const dependencies=rows.filter(x=>primary.some(m=>m.id===x.id||mealsMayOverlap(m,x)&&!pairReviewed(s,m,x)));
 const facts=dependencies.map(x=>({...mealFactRef(s,x),revision:x.revision})).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const quantified=Object.values(observed.coverage).some(x=>x.amount!==null||x.estimatedSubtotal!==null);
 const kind=quantified?'observacao_calculada' as const:'evidencia_insuficiente' as const;
 return {status:'awaiting_foundation_adoption' as const,scope:s,evidence:{
   version:1 as const,producer:'vital-nutrition-observations',kind,
   label:'Cobertura nutricional dos itens registrados',
   limitation:'Somente itens registrados e não ambíguos; não representa a ingestão total, deficiência, causalidade ou orientação clínica.',
   refs:facts.map(x=>({kind:'vital_meal' as const,id:x.id})),window:{from,to}
 },facts,summary:{daysWithMeals:observed.daysWithMeals,periodDays:observed.periodDays,items:observed.items,coverage:observed.coverage,pendingReviewCount:pending.size}};
}
