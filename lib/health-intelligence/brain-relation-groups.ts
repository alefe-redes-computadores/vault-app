import type { BrainEvidenceContext } from './brain-evidence-context';
type Relation = BrainEvidenceContext['relations'][number];
export const brainRelationGroups = [
 {key:'professionals',label:'Profissionais'},
 {key:'treatments',label:'Tratamentos'},
 {key:'medications',label:'Medicamentos'},
 {key:'pharmacies',label:'Farmácias'},
 {key:'prescriptions',label:'Receitas e renovações'},
 {key:'documents',label:'Documentos'},
 {key:'other',label:'Outras relações'},
] as const;
export type BrainRelationGroup = typeof brainRelationGroups[number]['key'];
export function brainRelationGroup(row:Relation):BrainRelationGroup {
 switch(row.kind){
 case 'medico':return 'professionals';
 case 'tratamento':return 'treatments';
 case 'medicamento':return 'medications';
 case 'farmacia':return 'pharmacies';
 case 'renovacao':return 'prescriptions';
 case 'documento':return row.documentType==='receita'?'prescriptions':'documents';
 default:return 'other';
 }
}
/** Only already resolved canonical references; no text matching, no new edges. */
export function groupBrainRelations(rows:readonly Relation[]){
 const groups=new Map<BrainRelationGroup,Relation[]>();const seen=new Set<string>();
 for(const row of rows){
  if(!row.id?.trim())continue;
  const key=JSON.stringify([row.kind,row.id,row.revision??null,row.digest??null]);
  if(seen.has(key))continue;seen.add(key);
  const category=brainRelationGroup(row);const list=groups.get(category)??[];list.push(row);groups.set(category,list);
 }
 return brainRelationGroups.flatMap(g=>{const items=groups.get(g.key);return items?.length?[{...g,items}]:[]});
}

/** R01 presentation: a single identity card, with every distinct canonical
 * evidence reference still available. Does not alter the relation graph. */
export type BrainRelationCard = { entity: Relation; references: Relation[] };
export function groupBrainRelationCards(groups:ReturnType<typeof groupBrainRelations>){
 const cards=new Map<string,BrainRelationCard>();
 const categories=new Map<BrainRelationGroup,BrainRelationCard[]>();
 for(const group of groups)for(const entity of group.items){
  const key=JSON.stringify([entity.kind,entity.id]);
  const existing=cards.get(key);
  if(existing){existing.references.push(entity);continue;}
  const card={entity,references:[entity]};
  cards.set(key,card);
  const items=categories.get(group.key)??[];items.push(card);categories.set(group.key,items);
 }
 return brainRelationGroups.flatMap(group=>{
  const items=categories.get(group.key);return items?.length?[{...group,items}]:[];
 });
}
