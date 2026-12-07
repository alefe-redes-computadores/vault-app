import type {A10Fact} from './longitudinal';
/** Group only the chronological projection's known civil dates. Unknown dates stay separate from factual days. */
export function groupA10Days(facts:readonly A10Fact[]){
 const groups:{key:string;label:string;facts:A10Fact[]}[]=[];
 for(const fact of facts){const day=fact.day;const key=day??'unknown';const last=groups[groups.length-1];
 if(last?.key===key){last.facts.push(fact);continue;}
 groups.push({key,label:day?day.split('-').reverse().join('/'):'Data efetiva não confirmada',facts:[fact]});}
 return groups.map((group,index)=>({...group,key:group.key+':'+index}));
}
