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
