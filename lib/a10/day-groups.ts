import {A10_DOMAIN_LABELS,type A10Fact,type A10Authority} from './longitudinal';
/** Group only the chronological projection's known civil dates. Unknown dates stay separate from factual days. */
export function groupA10Days(facts:readonly A10Fact[]){
 const groups:{key:string;label:string;facts:A10Fact[]}[]=[];
 for(const fact of facts){const day=fact.day;const key=day??'unknown';const last=groups[groups.length-1];
 if(last?.key===key){last.facts.push(fact);continue;}
 groups.push({key,label:day?day.split('-').reverse().join('/'):'Data efetiva não confirmada',facts:[fact]});}
 return groups.map((group,index)=>({...group,key:group.key+':'+index}));
}

/** Within a day preserve projection order. A named episode exists only when a typed parent
 * edge resolves to a current, same-account, same-person parent in the canonical projection. */
const episodeParents=new Set<A10Authority>(['hospitalizations_a5','cirurgias','rehab_sessions_m5','exam_orders','consultas']);
export function groupA10Episodes(facts:readonly A10Fact[],projection:readonly A10Fact[]){
 const index=new Map<string,A10Fact>();for(const f of projection)if(f.revision==='current'&&episodeParents.has(f.authority))index.set(JSON.stringify([f.userId,f.personId,f.authority,f.id]),f);
 const groups:{key:string;label:string;facts:A10Fact[]}[]=[];
 for(const f of facts){
  const parents=f.relationTargets.filter(r=>episodeParents.has(r.authority)).map(r=>index.get(JSON.stringify([f.userId,f.personId,r.authority,r.id]))).filter((p):p is A10Fact=>Boolean(p));
  const parent=parents.length===1?parents[0]:episodeParents.has(f.authority)&&f.revision==='current'?index.get(JSON.stringify([f.userId,f.personId,f.authority,f.id])):undefined;
  const key=parent?'episode:'+parent.key:'domain:'+f.domain;
  const label=parent?A10_DOMAIN_LABELS[parent.domain]+' · '+parent.title:A10_DOMAIN_LABELS[f.domain];
  const last=groups[groups.length-1];if(last?.key===key)last.facts.push(f);else groups.push({key,label,facts:[f]});
 }
 return groups.map((g,i)=>({...g,key:g.key+':'+i}));
}
