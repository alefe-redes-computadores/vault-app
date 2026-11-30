/** Pure projection for explicit existing-fact conflicts. No deletion or implicit coalescing.
 * Consumers must use the same projection; if review authority is unavailable, ambiguity remains. */
import type {RegistroSaude} from '../types';
import {manualExternalOverlapIds} from './import-overlap';
import {activeHealthReview,healthFactDigest,type HealthFactRef,type HealthReviewCase,type HealthReviewResult,type ReviewScope} from './review-authority';
export function healthReviewProjection(scope:ReviewScope,rows:readonly RegistroSaude[],heads:readonly HealthFactRef[],receipts:readonly HealthReviewResult[],online:boolean){
 const owned=rows.filter(x=>x.user_id===scope.user_id&&x.person_id===scope.person_id&&x.id);
 if(new Set(owned.map(x=>x.id)).size!==owned.length)throw Error('Identidade de medida duplicada.');
 const excluded=new Set<string>(),unresolved=new Set<string>(),reviewed=new Set<string>();
 for(const manual of owned.filter(x=>x.source!=='health_connect')){
  for(const id of manualExternalOverlapIds(scope,manual,owned)){
   const ext=owned.find(x=>x.id===id)!;
   const refs=[manual,ext].map(x=>heads.find(h=>h.id===x.id&&h.digest===healthFactDigest(scope,x)));
   let choice=null;
   if(refs.every(Boolean)){
    const c:HealthReviewCase={scope,facts:refs as HealthFactRef[],source:null};
    for(const receipt of receipts){const active=activeHealthReview(scope,c,receipt,online);if(active){if(choice&&JSON.stringify(choice)!==JSON.stringify(active))throw Error('Decisões HC divergentes.');choice=active;}}
   }
   if(!choice){unresolved.add(manual.id!);unresolved.add(id);}
   else if(choice.kind==='keep_fact'){excluded.add(choice.id===id?manual.id!:id);reviewed.add(choice.id);}
   else {reviewed.add(manual.id!);reviewed.add(id);}
  }
 }
 // An excluded fact cannot itself authorize exclusion of another fact.
 // Multi-edge conflicts are not silently collapsed through transitive similarity.
 for(const id of excluded)if(reviewed.has(id)){unresolved.add(id);excluded.delete(id);}
 return {rows:owned,excludedIds:[...excluded].sort(),unresolvedIds:[...unresolved].sort(),aggregateRows:owned.filter(x=>!excluded.has(x.id!)&&!unresolved.has(x.id!))};
}
