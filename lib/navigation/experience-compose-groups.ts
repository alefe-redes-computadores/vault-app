type Option={id:string};
const categories=[
 {id:'daily',label:'Rotina e registros',ids:['dose-rapida','dose-unica','sintoma','vital-treino','vital-refeicao','hidratacao','lembrete','novo-registro']},
 {id:'care',label:'Medicamentos e tratamentos',ids:['medicamento','tratamento','renovacao','retirada','documento','novo-medicamento','novo-tratamento','nova-renovacao','nova-retirada','novo-fornecimento']},
 {id:'clinical',label:'Consultas e procedimentos',ids:['exame','consulta','cirurgia','cid','vacina','procedimento','alergia','novo-exame','nova-consulta','nova-cirurgia','novo-cid']},
 {id:'network',label:'Rede e locais',ids:['medico','farmacia','hospital','local','novo-medico','nova-farmacia','novo-hospital','novo-local']},
] as const;
export function groupExperienceCompose<T extends Option>(options:readonly T[]){
 if(options.length<=5)return [{id:'all',label:'Destinos disponíveis',options:[...options]}];
 const assigned=new Set<string>();
 const result=categories.map(group=>({id:group.id as string,label:group.label as string,options:options.filter(option=>{if(assigned.has(option.id)||!group.ids.some(id=>id===option.id))return false;assigned.add(option.id);return true;})})).filter(group=>group.options.length>0);
 const other=options.filter(option=>!assigned.has(option.id));
 if(other.length)result.push({id:'other',label:'Outros registros',options:other});
 return result;
}
