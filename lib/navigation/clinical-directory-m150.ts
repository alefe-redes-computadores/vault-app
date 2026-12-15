/**
 * M150 P1 — directory of ACTUAL existing clinical routes.
 * Pure presentation metadata. No fetches, writes, dosage or clinical inference.
 * Group by task, not by implementation names. Keep each route in one section.
 */
export type ClinicalMapIconM150 =
  | 'clock' | 'pill' | 'heart' | 'file' | 'truck' | 'calendar' | 'activity'
  | 'stethoscope' | 'flask' | 'droplet' | 'bell' | 'users' | 'shield'
  | 'brain' | 'eye' | 'layers' | 'factory' | 'clipboard' | 'syringe' | 'bed' | 'rehab' | 'dumbbell' | 'utensils' | 'target' | 'trend';
export type ClinicalMapEntryM150 = {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: ClinicalMapIconM150;
};
export type ClinicalMapSectionM150 = {
  id: string;
  title: string;
  description: string;
  items: readonly ClinicalMapEntryM150[];
};
export const clinicalDirectoryM150: readonly ClinicalMapSectionM150[] = [
  {
    id: 'rotina', title: 'Rotina e medicamentos',
    description: 'Doses, tratamento, receita, estoque e retirada',
    items: [
      {id:'hoje',label:'Hoje',description:'Linha do tempo e registros do dia',href:'/hoje',icon:'clock'},
      {id:'medicamentos',label:'Medicamentos',description:'Identidade, doses e saldo registrado',href:'/saude/medicamentos',icon:'pill'},
      {id:'tratamentos',label:'Tratamentos',description:'Vínculos e acompanhamento',href:'/saude/tratamentos',icon:'heart'},
      {id:'retiradas',label:'Retiradas',description:'Compromissos e fornecimento',href:'/saude/retiradas',icon:'truck'},
      {id:'renovacao',label:'Receitas e aquisições',description:'Renovação e histórico documental',href:'/saude/renovacao',icon:'file'},
      {id:'fornecimento',label:'Fornecimento e SUS',description:'Processos e próximas etapas',href:'/saude/fornecimento',icon:'shield'},
    ],
  },
  {
    id: 'saude', title: 'Consultas e registros',
    description: 'Perfil clínico, fatos observados e compromissos',
    items: [
      {id:'minha-saude',label:'Fênix e Perfil Clínico',description:'Avatar, medidas e histórico',href:'/saude/fenix',icon:'eye'},
      {id:'registros',label:'Diário de saúde',description:'Registros e relatos informados',href:'/saude/registros',icon:'clipboard'},
      {id:'consultas',label:'Consultas',description:'Agenda e profissionais',href:'/saude/consultas',icon:'stethoscope'},
      {id:'exames',label:'Exames',description:'Pedidos e resultados',href:'/saude/exames',icon:'flask'},
      {id:'cirurgias',label:'Procedimentos',description:'Cirurgias e histórico',href:'/saude/cirurgias',icon:'calendar'},
      {id:'hidratacao',label:'Hidratação',description:'Registros de consumo',href:'/saude/hidratacao',icon:'droplet'},
      {id:'lembretes',label:'Lembretes',description:'Avisos e configurações',href:'/saude/lembretes',icon:'bell'},
      {id:'rede',label:'Profissionais e locais',description:'Médicos, farmácias e unidades',href:'/saude/rede',icon:'users'},
    ],
  },
  {
    id: 'evidencias', title: 'Inteligência e evidências',
    description: 'Análises não substituem registros de origem',
    items: [
      {id:'brain',label:'VAULT Brain',description:'Análise e explicação dos sinais',href:'/saude/brain-v7',icon:'brain'},
      {id:'studio',label:'Visual Studio e quatro eixos',description:'Evolução, visualização e PillStudio',href:'/saude/visual-studio',icon:'eye'},
      {id:'pharmalens',label:'Conferência e bula',description:'PharmaLens e documentos',href:'/saude/pharmalens',icon:'factory'},
      {id:'ocorrencias',label:'Ocorrências, ciclos e vacinas',description:'Histórico e observações registradas',href:'/saude/central-m144',icon:'syringe'},
      {id:'escudo',label:'Estoque e embalagens',description:'Unidades, informações e conferência',href:'/saude/supply-shield',icon:'layers'},
      {id:'resumo',label:'Resumo longitudinal',description:'Registros ao longo do tempo',href:'/saude/registros/relatorio',icon:'activity'},
    ],
  },
  {
    id: 'careflow', title: 'Acompanhamento e histórico',
    description: 'Episódios, sintomas, pressão, Brain e relatórios',
    items: [
      {id:'careflow',label:'Acompanhamento clínico',description:'Consultas e histórico',href:'/saude/careflow',icon:'activity'},
      {id:'internacoes',label:'Internações',description:'Admissões, permanência e alta hospitalar',href:'/saude/internacoes',icon:'bed'},
      {id:'episodios',label:'Episódio de atendimento',description:'Consulta e desdobramentos reais',href:'/saude/careflow/episodios',icon:'calendar'},
      {id:'modo-medico',label:'Modo Médico',description:'Resumo para consulta e PDF',href:'/saude/careflow/modo-medico',icon:'stethoscope'},
      {id:'linha-do-tempo',label:'Brain longitudinal',description:'História clínica rastreável',href:'/saude/careflow/linha-do-tempo',icon:'brain'},
      {id:'dossie',label:'Dossiê de acompanhamento',description:'Linha do tempo da pessoa',href:'/saude/careflow/dossie',icon:'file'},
      {id:'exames-360',label:'Pedidos e resultados',description:'Itens de exame e estados reais',href:'/saude/careflow/exames',icon:'flask'},
      {id:'pressao',label:'Pressão e planos',description:'Medições reais e planos finitos',href:'/saude/careflow/pressao',icon:'heart'},
      {id:'sintomas',label:'Sintomas e evolução',description:'Relatos com horário e intensidade',href:'/saude/careflow/sintomas',icon:'activity'},
      {id:'biblioteca',label:'Biblioteca de PDFs',description:'Arquivos clínicos locais',href:'/saude/careflow/relatorios',icon:'file'},
    ],
  },
  {id:'historicos-especializados',title:'Jornadas e registros especializados',description:'Acessos existentes para consulta e acompanhamento',items:[
      {"id":"linha-clinica","label":"Linha Clínica","description":"Leitura longitudinal de fatos clínicos","href":"/saude/linha-clinica","icon":"activity"},
      {"id":"linha-registros","label":"Linha do tempo dos registros","description":"Consulta de eventos registrados","href":"/saude/timeline","icon":"clock"},
      {"id":"jornada-clinica","label":"Jornada clínica","description":"Percurso clínico e registros relacionados","href":"/saude/jornada","icon":"activity"},
      {"id":"jornada-cirurgica","label":"Jornada Cirúrgica","description":"Acompanhamento de cirurgias","href":"/saude/cirurgias/jornada","icon":"stethoscope"},
      {"id":"encaminhamentos-cirurgicos","label":"Encaminhamentos cirúrgicos","description":"Consultar encaminhamentos","href":"/saude/cirurgias/encaminhamentos","icon":"file"},
      {"id":"diario-pessoal","label":"Diário para conversas difíceis","description":"Espaço privado para expressão e notas","href":"/saude/diario","icon":"clipboard"},
      {"id":"pedidos-exames","label":"Pedidos, sessões e resultados","description":"Consultar pedidos de exames","href":"/saude/exames/pedidos","icon":"flask"},
      {"id":"cids","label":"CIDs e Diagnósticos","description":"Consultar registros de diagnósticos","href":"/saude/cids","icon":"clipboard"},
      {"id":"locais","label":"Locais de saúde","description":"Consultar locais cadastrados","href":"/saude/locais","icon":"users"},
      {"id":"evolucao-registros","label":"Evolução de saúde","description":"Consultar séries de registros","href":"/saude/registros/evolucao","icon":"activity"}
    ]},
  {
    id: 'documentos', title: 'Documentos e proteção',
    description: 'Arquivos de saúde e suporte pessoal',
    items: [
      {id:'documentos',label:'Documentos de saúde',description:'Acervo clínico e anexos',href:'/saude/documentos',icon:'file'},
      {id:'plano',label:'Plano pessoal de segurança',description:'Contatos e informações escolhidas',href:'/saude/plano-seguranca',icon:'shield'},
    ],
  },
];

export function normalizeClinicalSearchM150(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('pt-BR').trim();
}

/** P5 P5: aliases populares apenas para localizacao de rotas existentes.
 * Nao criam rotas, resultados clinicos, medicamentos nem correspondencia fuzzy arriscada. */
const clinicalSearchAliasesM150P5P5: Readonly<Record<string, readonly string[]>> = {
  hoje: ['minhas doses','horario da dose','dose de hoje','rotina de hoje'],
  medicamentos: ['remedio','remedios','medicacao','medicacoes','comprimido','comprimidos'],
  tratamentos: ['meus tratamentos','plano de tratamento','acompanhamento'],
  retiradas: ['pegar remedio','buscar remedio','retirar na farmacia','retirada do sus'],
  renovacao: ['renovar receita','pedir receita','nova receita','anexar receita'],
  fornecimento: ['sus','medicamento gratuito','fornecimento publico','processo de fornecimento'],
  consultas: ['consulta medica','agendar medico','atendimento medico'],
  internacoes: ['internacao','hospitalizacao','alta hospitalar','admissao hospitalar','leito'],
  exames: ['resultado de exame','pedido de exame'],
  rede: ['farmacia','farmacias','medico','medicos','hospitais'],
  brain: ['inteligencia','analise de medicamentos','alertas do brain'],
  pharmalens: ['fabricante','laboratorio','laboratorios'],
  documentos: ['receitas anexadas','arquivo clinico','documentos clinicos'],
  episodios: ['episodio','pos consulta','retorno'],
  'modo-medico': ['medico','relatorio medico','resumo de consulta'],
  'linha-do-tempo': ['brain','linha do tempo','historico'],
  dossie: ['dossie','historia clinica','pdf'],
  'exames-360': ['laboratorio','pedido de exames','resultado'],
  biblioteca: ['biblioteca de pdf','laudo','arquivo'],
  pressao: ['pressao arterial','afericao'],
  sintomas: ['dor','evolucao','relato'],
};

/** Complementary Hub routes: searchable without flooding the initial 31-card map.
 * All entries point to existing destinations; IDs of original favorites remain untouched.
 */
export const clinicalAdditionalSectionsM150: readonly ClinicalMapSectionM150[] = [
  {id:"vital",title:"Vital",description:"Atividade, alimentação e evolução corporal",items:[
    {"id":"vital","label":"Vital","description":"Atividade, alimentação e evolução corporal","href":"/saude/vital","icon":"activity"},
    {"id":"vital-treinos","label":"Treinos","description":"Sessões, fichas e exercícios","href":"/saude/vital/treinos","icon":"dumbbell"},
    {"id":"vital-nutricao","label":"Nutrição","description":"Planos e refeições","href":"/saude/vital/nutricao","icon":"utensils"},
    {"id":"vital-evolucao","label":"Evolução corporal","description":"Histórico de atividade e medidas","href":"/saude/vital/evolucao","icon":"trend"},
    {"id":"vital-planos","label":"Planos e metas","description":"Fichas e planos versionados","href":"/saude/vital/planos","icon":"target"},
  ]},
  {id:'complementares',title:'Outras áreas de saúde',description:'Profissionais, reabilitação, documentos e Fênix',items:[
    {id:'reabilitacao',label:'Reabilitação',description:'Programas, equipe e sessões clínicas',href:'/saude/reabilitacao',icon:'rehab'},
    {id:'vacinas',label:'Vacinação',description:'Carteira e aplicações declaradas',href:'/saude/vacinas',icon:'syringe'},
    {id:'procedimentos-a9',label:'Procedimentos não cirúrgicos',description:'Registros e planejamento',href:'/saude/procedimentos',icon:'stethoscope'},
    {id:'reacoes-a9',label:'Alergias e reações',description:'Relatos e sensibilidades',href:'/saude/reacoes',icon:'heart'},
    {id:'engenharia-clinica',label:'Engenharia Clínica',description:'Fases de tratamento e vínculos',href:'/saude/engenharia-clinica',icon:'activity'},
    {id:'relatorio',label:'Relatório clínico',description:'Resumo revisável e PDF',href:'/saude/relatorios',icon:'file'},
    {id:'rede-medicos',label:'Profissionais de saúde',description:'Médicos e especialidades',href:'/saude/medicos',icon:'users'},
    {id:'rede-hospitais',label:'Hospitais e unidades',description:'Unidades e locais de atendimento',href:'/saude/hospitais',icon:'users'},
    {id:'rede-farmacias',label:'Farmácias e SUS',description:'Farmácias e fornecimento',href:'/saude/farmacias',icon:'users'},
    {id:'fenix-indicadores',label:'Indicadores do corpo',description:'Medidas, peso e sono na Fênix',href:'/saude/fenix#indicadores',icon:'activity'},
    {id:'fenix-fontes',label:'Fontes de saúde',description:'Relógios e dispositivos na Fênix',href:'/saude/fenix#fontes',icon:'eye'},
  ]},
];
const additionalSearchAliasesM150: Readonly<Record<string,readonly string[]>> = {
 "vital":["vital", "academia", "treinos", "nutricao", "dieta", "evolucao"],
 "vital-treinos":["academia", "cardio", "musculacao", "aparelhos"],
 "vital-nutricao":["alimentacao", "dieta", "cetogenica", "refeicoes"],
 "vital-evolucao":["peso", "medidas", "progresso"],
 "vital-planos":["ficha", "objetivo", "plano alimentar"],
 reabilitacao:['fisioterapia','terapia ocupacional','sessao','recuperacao funcional','fonoaudiologia','fisiatra','reabilitacao fisica'],
 vacinas:['vacina','imunizacao','carteira vacinal','reforco'],
 'procedimentos-a9':['curativo','ambulatorial','intervencao'],
 'reacoes-a9':['intolerancia','alergia','efeito adverso'],
 'engenharia-clinica':['fases','receitas vinculadas','fornecimento'],
 relatorio:['relatorio medico','resumo para consulta','pdf'],
 'rede-medicos':['medicos','doutor','crm','especialidade'],
 'rede-hospitais':['hospital','clinica','unidade','laboratorio'],
 'rede-farmacias':['farmacia','farmacias','farmaceutico'],
 'fenix-indicadores':['sono','peso','altura','biometria'],
 'fenix-fontes':['samsung','health connect','relogio','anel'],
};
/** STB-02: promote an existing complementary entry in the visible catalog; keep its canonical ID and historical inventory. */
export function clinicalVisibleSectionsSTB(showAdditional:boolean):readonly ClinicalMapSectionM150[] {
  const promoted=clinicalAdditionalSectionsM150.flatMap(g=>g.items).filter(item=>item.id==='reabilitacao');
  const primary=clinicalDirectoryM150.map(group=>group.id==='careflow'?{...group,items:[...group.items,...promoted]}:group);
  void showAdditional; // Presentation density only; never hides destinations.
  const additional=clinicalAdditionalSectionsM150.map(group=>({...group,items:group.items.filter(item=>item.id!=='reabilitacao')})).filter(group=>group.items.length>0);
  return [...primary.slice(0,2),...additional.filter(g=>g.id==='vital'),...primary.slice(2),...additional.filter(g=>g.id!=='vital')];
}
export function clinicalHiddenCountSTB():number {
  return clinicalVisibleSectionsSTB(true).reduce((sum,group)=>sum+group.items.length,0)-clinicalVisibleSectionsSTB(false).reduce((sum,group)=>sum+group.items.length,0);
}
// Only public directory metadata is cached. A query or personal context is never retained.
type IndexedSectionH = {section:ClinicalMapSectionM150; terms:readonly string[]};
let mapSearchH:readonly IndexedSectionH[]|undefined;
function indexedDirectoryH():readonly IndexedSectionH[]{
  return mapSearchH ??= [...clinicalDirectoryM150,...clinicalAdditionalSectionsM150].map(section=>({
    section,terms:section.items.map(item=>normalizeClinicalSearchM150([
      item.label,item.description,section.title,...(clinicalSearchAliasesM150P5P5[item.id] || []),
      ...(additionalSearchAliasesM150[item.id] || [])
    ].join(' ')))
  }));
}
const actionTermsH:Readonly<Record<string,readonly string[]>>={
  "dossie": [
    "buscar no histórico completo",
    "pesquisar no dossiê",
    "buscar no dossiê"
  ],
  "modo-medico": [
    "filtrar registros por área",
    "buscar registro ou fonte",
    "preparar modo médico"
  ],
  "biblioteca": [
    "filtrar relatórios por ano",
    "pesquisar pdf arquivado",
    "buscar relatório por ano"
  ],
  "exames-360": [
    "filtrar ano dos exames",
    "buscar exames por ano",
    "selecionar consulta no exame"
  ],
  "pressao": [
    "vincular medição a uma consulta",
    "relacionar um sintoma à medição",
    "vincular esta medição a uma consulta"
  ],
  "pedidos-exames": [
    "vincular retorno",
    "consulta de revisão",
    "consulta de origem"
  ],
  "diario-pessoal": [
    "copiar resumo escolhido",
    "resumo escolhido para terapia"
  ],
  "documentos": [
    "filtrar documentos",
    "buscar documento por médico"
  ],
  "engenharia-clinica": [
    "vincular versões existentes"
  ],
  "medicamentos": [
    "abrir filtros de medicamentos",
    "filtrar medicamentos"
  ],
  "consultas": [
    "buscar consulta por local",
    "buscar consulta por motivo"
  ],
  "registros": [
    "buscar registros do cuidado"
  ],
  "rede-medicos": [
    "buscar médico por conselho"
  ],
  "sintomas": [
    "escolher sintoma para evolução"
  ]
};
let exactActionH:Map<string,string>|undefined;
function actionIdH(needle:string){
  if(!exactActionH){
    const terms=new Map<string,string>();
    for(const [id,values] of Object.entries(actionTermsH))for(const term of values){
      const key=normalizeClinicalSearchM150(term);
      terms.set(key,terms.has(key)&&terms.get(key)!==id?'':id);
    }
    exactActionH=terms;
  }
  return exactActionH.get(needle);
}
export function searchClinicalDirectoryM150(query: string): readonly ClinicalMapSectionM150[] {
  const needle = normalizeClinicalSearchM150(query);
  if (!needle) return clinicalVisibleSectionsSTB(false);
  const indexed=indexedDirectoryH();
  const found=indexed.map(({section,terms})=>({...section,items:section.items.filter((_,i)=>terms[i].includes(needle))})).filter(section=>section.items.length>0);
  if(found.length)return found;
  const id=actionIdH(needle);
  if(!id)return found;
  return indexed.map(({section})=>({...section,items:section.items.filter(item=>item.id===id)})).filter(section=>section.items.length>0);
}

/** Canonical route lookup shared by Mapa and contextual discovery. The directory
 * remains the authority; there is no secondary persistent catalogue. */
const clinicalCapabilitiesByIdM150 = new Map([...clinicalDirectoryM150,...clinicalAdditionalSectionsM150].flatMap(section=>section.items).map(entry=>[entry.id,entry] as const));
export function clinicalCapabilityHrefM150(id:string):string {
  const entry=clinicalCapabilitiesByIdM150.get(id);
  if(!entry) throw new Error("Unknown clinical capability: "+id);
  return entry.href;
}

/** Read-only identity projection, not a second editable catalogue. */
export function clinicalCapabilitiesM150(){return [...clinicalDirectoryM150,...clinicalAdditionalSectionsM150].flatMap(section=>section.items.map(entry=>({entry,domain:section.id})));}
