/**
 * M44 — Comandos do VAULT Brain.
 * Navegação determinística e leitura exclusivamente local, sem chamadas externas,
 * criação de registros, alterações clínicas ou inferência de vínculos de receita.
 */
import { normalizeLocalSearch, createLocalSearchIndex, filterLocalSearchIndex } from "@/lib/local-search";
import { getDocumentTypeSearchTerms } from "@/lib/health-documents/document-type-labels";
import { medicationRestockHref, medicationStockCountHref } from "@/lib/health-intelligence/medication-restock-navigation";
import type { Medicamento, Document, Tratamento, Consulta, Exame, Renovacao, Retirada, Cirurgia, Medico, Farmacia, Hospital, LocalSaude, Credential, BankCard, Vault, RegistroSaude, Cid, Person } from "@/lib/types";
import type { SupplyProcess } from "@/lib/health-supply/types";
import type { CanonicalEntityIdentity } from "@/lib/ui/entity-identity";

const medEntity = (med: Medicamento): CanonicalEntityIdentity => ({
  id: med.id ?? "",
  kind: "medicamento",
  name: med.nome?.trim() || "Medicamento",
  subtitle: med.dosagem?.trim() || undefined,
  semanticDomain: "medicamentos",
  avatar: { type: "medication", formato: med.formato ?? med.forma_farmaceutica ?? undefined, cores: med.cores ?? undefined },
});
const docEntity = (doc: { id?: string; title?: string; type?: string }): CanonicalEntityIdentity => ({
  id: doc.id ?? "",
  kind: "documento",
  name: doc.title?.trim() || "Documento",
  semanticDomain: "documentos",
  avatar: { type: "document" },
});
const treatmentEntity = (t: Tratamento): CanonicalEntityIdentity => ({
  id: t.id ?? "",
  kind: "tratamento",
  name: t.nome?.trim() || "Tratamento",
  semanticDomain: "saude",
  avatar: { type: "treatment", cor: t.cor ?? undefined },
});
const doctorEntity = (d: Medico): CanonicalEntityIdentity => ({
  id: d.id ?? "",
  kind: "medico",
  name: d.nome?.trim() || "Profissional",
  subtitle: d.especialidade?.trim() || undefined,
  semanticDomain: "consultas",
  avatar: { type: "doctor" },
});
const pharmacyEntity = (f: Farmacia): CanonicalEntityIdentity => ({
  id: f.id ?? "",
  kind: "farmacia",
  name: f.nome?.trim() || "Farmácia",
  semanticDomain: "farmacias",
  avatar: { type: "pharmacy" },
});

export type VaultBrainCommandItem = {
  id: string;
  title: string;
  detail: string;
  categoryLabel?: string;
  categoryGroup?: string;
  href: string;
  kind: "navigate" | "person" | "medication" | "document" | "prescription" | "treatment" | "appointment" | "exam" | "prepare" | "withdrawal" | "surgery" | "provider" | "supply" | "credential" | "card" | "vault" | "brain" | "record" | "cid" | "dose";
  treatment?: Tratamento;
  relatedTreatment?: string;
  entity?: CanonicalEntityIdentity;
  section?: "Saúde" | "Pessoal" | "Financeiro" | "Cofres";
};
export type VaultBrainCommandData = {
  userId: string | null | undefined;
  personId: string | null | undefined;
  persons?: readonly Person[];
  medications: readonly Medicamento[];
  documents: readonly Document[];
  treatments: readonly Tratamento[];
  appointments: readonly Consulta[];
  exams: readonly Exame[];
  renewals: readonly Renovacao[];
  withdrawals?: readonly Retirada[];
  surgeries?: readonly Cirurgia[];
  doctors?: readonly Medico[];
  pharmacies?: readonly Farmacia[];
  hospitals?: readonly Hospital[];
  careLocations?: readonly LocalSaude[];
  supplyProcesses?: readonly SupplyProcess[];
  credentials?: readonly Credential[];
  bankCards?: readonly BankCard[];
  vaults?: readonly Vault[];
  healthRecords?:readonly RegistroSaude[];
  conditions?:readonly Cid[];
  /** Already verified person-scoped ledger; never a second Brain writer. */
  brainObservations?:readonly {user_id:string;person_id:string;insight_id:string;alertKey:string;episode:number;title:string;detail:string;category:string}[];
  /** Existing canonical timeline observations, with exact scoped dose IDs. */
  timelineDoses?:readonly {user_id:string;person_id:string;eventId:string;medicationId:string;date:string;title:string;detail:string;terms:readonly string[]}[];
  /** Only proven terms from a compatible exact reference, not a remote lookup. */
  documentedMedicationTerms?:Readonly<Record<string,readonly string[]>>;
};
export type VaultSearchScope = "global"|"medications"|"more"|"today"|"documents"|"treatments"|"appointments"|"exams"|"brain"|"renewals"|"withdrawals"|"surgeries"|"providers"|"supply"|"records"|"finance"|"vaults"|"conditions"|"timeline"|"doctors"|"pharmacies"|"hospitals"|"careLocations"|"cards"|"accounts";
export const VAULT_SEARCH_SCOPE:Readonly<Record<VaultSearchScope,{title:string;label:string}>>={
 global:{title:"Buscar no VAULT",label:"Todo o VAULT"},
 medications:{title:"Buscar em Medicamentos",label:"Medicamentos"},
 more:{title:"Buscar em Mais",label:"Mais"},
 today:{title:"Buscar em Hoje",label:"Hoje"},
 documents:{title:"Buscar em Documentos",label:"Documentos"},
 treatments:{title:"Buscar em Tratamentos",label:"Tratamentos"},
 appointments:{title:"Buscar em Consultas",label:"Consultas"},
 exams:{title:"Buscar em Exames",label:"Exames"},
 brain:{title:"Buscar no Brain",label:"Brain"},
 renewals:{title:"Buscar em Receitas",label:"Receitas"},
 withdrawals:{title:"Buscar em Retiradas",label:"Retiradas"},
 surgeries:{title:"Buscar em Cirurgias",label:"Cirurgias"},
 providers:{title:"Buscar na Rede de saúde",label:"Rede de saúde"},
 supply:{title:"Buscar em Fornecimento",label:"Fornecimento"},
 records:{title:"Buscar em Registros",label:"Registros"},
 finance:{title:"Buscar em Contas e Cartões",label:"Finanças"},
 vaults:{title:"Buscar em Cofres",label:"Cofres"},
 conditions:{title:"Buscar em Diagnósticos",label:"Diagnósticos"},
 timeline:{title:"Buscar no Histórico clínico",label:"Histórico clínico"},
 doctors:{title:"Buscar em Médicos",label:"Médicos"},
 pharmacies:{title:"Buscar em Farmácias",label:"Farmácias"},
 hospitals:{title:"Buscar em Hospitais",label:"Hospitais"},
 careLocations:{title:"Buscar em Locais de saúde",label:"Locais de saúde"},
 cards:{title:"Buscar em Cartões",label:"Cartões"},
 accounts:{title:"Buscar em Contas",label:"Contas"},
};
const ROUTE_SCOPES:readonly [string,VaultSearchScope][]=[
 ["/saude/medicamentos","medications"],["/mais","more"],["/hoje","today"],
 ["/saude/documentos","documents"],["/documentos","documents"],
 ["/saude/tratamentos","treatments"],["/saude/consultas","appointments"],
 ["/saude/exames","exams"],["/inteligencia","brain"],["/saude/renovacao","renewals"],
 ["/saude/retiradas","withdrawals"],["/saude/cirurgias","surgeries"],
 ["/saude/medicos","doctors"],["/saude/farmacias","pharmacies"],["/saude/hospitais","hospitals"],["/saude/locais","careLocations"],["/saude/rede","providers"],
 ["/saude/fornecimento","supply"],["/saude/registros","records"],
 ["/cartoes","cards"],["/contas","accounts"],["/vaults","vaults"],["/saude/cids","conditions"],["/saude/timeline","timeline"],["/saude/brain-v7","brain"]
];
export function vaultSearchScopeForRoute(route:string):VaultSearchScope|null{
 const path=route.split(/[?#]/,1)[0].replace(/\/+$/,"")||"/";
 if(path==="/")return "global";
 return ROUTE_SCOPES.find(([prefix])=>path===prefix||path.startsWith(prefix+"/"))?.[1]??null;
}
/** More's actual destinations are stable anchors, never operations. */
export const VAULT_MORE_SEARCH_SECTIONS=[
 {id:"minha-conta",label:"Minha conta",terms:"perfil informações pessoais sair"},
 {id:"pessoas",label:"Pessoas",terms:"perfil pessoa ativa gerenciar vinculados",href:"/pessoas"},
 {id:"cuidado",label:"Cuidado e inteligência",terms:"saúde brain mapa"},
 {id:"cofre",label:"Cofre pessoal",terms:"ferramentas registros documentos"},
 {id:"preferencias",label:"Aparência e experiência",terms:"preferências configuração tema aparência personalização densidade compacto conforto apresentação medicamentos"},
 {id:"notificacoes",label:"Notificações e lembretes",terms:"comunicações preferências alarmes categorias permissões notificacao"},
 {id:"seguranca",label:"Segurança e privacidade",terms:"biometria proteção digital autenticação"},
 {id:"dados",label:"Dados e sincronização",terms:"sincronização sincronizar sync exportação estado fila diagnóstico"},
 {id:"backup",label:"Backup e recuperação",terms:"proteção cópia restaurar segurança",href:"/recuperacao"},
 {id:"evolucoes",label:"Evoluções do VAULT",terms:"novidades histórico versões evolução desempenho experiência inteligência integridade"},
 {id:"atualizacoes",label:"Atualizações",terms:"versão apk instalação"},
 {id:"ajuda",label:"Ajuda e guias",terms:"suporte guias"},
 {id:"avancadas",label:"Ferramentas avançadas",terms:"diagnóstico manutenção logs limpeza"},
] as const;
export type VaultSearchIndexRow={item:VaultBrainCommandItem;scopes:readonly VaultSearchScope[];titleKey:string;text:string};
export type VaultSearchIndex={userId:string|null;personId:string|null;rows:readonly VaultSearchIndexRow[]};

export type VaultBrainCommandIntent = {
  kind: "browse" | "replenish" | "count" | "prescription" | "pending" | "search";
  term: string;
};

const MODULES: ReadonlyArray<{ id: string; label: string; href: string; aliases: readonly string[] }> = [
  { id: "ajuda", label: "Ajuda e guias do Vault", href: "/ajuda", aliases: ["ajuda", "como usar", "guias", "tutorial", "conhecer o vault"] },
  { id: "brain", label: "VAULT Brain", href: "/inteligencia", aliases: ["brain", "inteligencia", "observacoes"] },
  { id: "hoje", label: "Hoje · doses e rotina", href: "/hoje", aliases: ["hoje", "doses", "rotina", "agenda de hoje"] },
  { id: "medicamentos", label: "Medicamentos", href: "/saude/medicamentos", aliases: ["medicamentos", "remedios", "remedio", "medicacao"] },
  { id: "receitas", label: "Receitas e aquisições", href: "/saude/renovacao", aliases: ["receita", "receitas", "renovacao", "prescricao", "aquisicoes"] },
  { id: "retiradas", label: "Retiradas e agendamentos", href: "/saude/retiradas", aliases: ["retiradas", "retirada", "sus", "agendamentos"] },
  { id: "cirurgias", label: "Cirurgias", href: "/saude/cirurgias", aliases: ["cirurgia", "cirurgias", "operacao"] },
  { id: "farmacias", label: "Farmácias", href: "/saude/farmacias", aliases: ["farmacia", "farmacias", "drogaria", "drogarias"] },
  { id: "medicos", label: "Médicos", href: "/saude/medicos", aliases: ["medicos", "medico", "profissionais"] },
  { id: "hospitais", label: "Hospitais", href: "/saude/hospitais", aliases: ["hospital", "hospitais"] },
  { id: "locais", label: "Locais de saúde", href: "/saude/locais", aliases: ["locais", "posto de saude", "ubs", "caps"] },
  { id: "cids", label: "Diagnósticos registrados", href: "/saude/cids", aliases: ["cid", "diagnostico", "diagnosticos"] },
  { id: "timeline", label: "Histórico clínico", href: "/saude/timeline", aliases: ["linha do tempo", "historico clinico"] },
  { id: "rede", label: "Rede de saúde", href: "/saude/rede", aliases: ["rede de saude", "rede"] },
  { id: "tratamentos", label: "Tratamentos", href: "/saude/tratamentos", aliases: ["tratamentos", "tratamento"] },
  { id: "consultas", label: "Consultas", href: "/saude/consultas", aliases: ["consultas", "consulta", "medico"] },
  { id: "exames", label: "Exames", href: "/saude/exames", aliases: ["exames", "exame"] },
  { id: "documentos", label: "Documentos", href: "/documentos", aliases: ["documentos", "documento", "arquivos", "anexos"] },
  { id: "fornecimento", label: "Fornecimento", href: "/saude/fornecimento", aliases: ["fornecimento", "farmacia popular", "processos"] },
  { id: "registros", label: "Registros de saúde", href: "/saude/registros", aliases: ["registros", "historico de saude", "historico clinico"] },
  { id: "senhas", label: "Senhas", href: "/senhas", aliases: ["senhas", "senhas pessoais", "credenciais", "logins", "sites"] },
  { id: "cartoes", label: "Cartões", href: "/cartoes", aliases: ["cartoes", "cartao de credito", "cartao de debito"] },
  { id: "contas", label: "Contas bancárias", href: "/contas", aliases: ["contas bancarias", "conta corrente", "banco", "bancos"] },
  { id: "cofres", label: "Cofres", href: "/vaults", aliases: ["cofre", "cofres", "compartilhamento"] },
  { id: "mais", label: "Todas as áreas", href: "/mais", aliases: ["mais", "areas", "menu"] },
];

const LEADING = /^(?:(?:por favor|brain|vault brain|vault)\s+)?(?:(?:quero|preciso|pode|gostaria de)\s+)?/;
const ACTION = /^(?:abrir|abre|ir para|navegar para|mostrar|mostra|ver|buscar|procurar|encontrar|consultar|pesquisar)\s+/;
const PREPOSITIONS = /^(?:meus?|minhas?|o|a|os|as|de|da|do|dos|das|para|no|na)\s+/;
function normalize(value: string): string { return normalizeLocalSearch(value); }
function queryNormalize(value: string): string { return normalize(value).slice(0, 160); }
function stripCommonWords(input: string): string {
  let value = queryNormalize(input).replace(LEADING, "");
  value = value.replace(ACTION, "");
  for (let i = 0; i < 3; i++) value = value.replace(PREPOSITIONS, "");
  return value.trim();
}
export function parseVaultBrainCommand(raw: string): VaultBrainCommandIntent {
  const clean = queryNormalize(raw).replace(LEADING, "");
  if (/^(?:mostrar|ver|abrir|revisar|consultar)?\s*(?:as |minhas )?doses?\s+(?:pendentes?|atrasadas?|sem confirmacao)/.test(clean)) return { kind: "pending", term: "" };
  const replenish = clean.match(/^(?:repor|comprar|adquirir|registrar compra de|registrar retirada de)\s+(?:(?:estoque|medicamento|remedio|medicacao)\s+(?:de|do|da)\s+)?(.+)$/);
  if (replenish) return { kind: "replenish", term: stripCommonWords(replenish[1]) };
  if (/^(?:repor|comprar|adquirir)\s+(?:estoque|medicamentos?|remedios?)$/.test(clean)) return { kind: "replenish", term: "" };
  const count = clean.match(/^(?:informar|conferir|contar|corrigir|atualizar)\s+(?:o\s+)?saldo(?:\s+(?:de|do|da))?\s*(.*)$/);
  if (count) return { kind: "count", term: stripCommonWords(count[1]) };
  const rx = clean.match(/^(?:(?:ver|abrir|mostrar|buscar|encontrar|consultar)\s+)?(?:(?:minha|ultima|a)\s+)?(?:receita|receitas|prescricao|prescricoes)(?:\s+(?:de|do|da|para))?\s*(.*)$/);
  if (rx) return { kind: "prescription", term: stripCommonWords(rx[1]) };
  const term = stripCommonWords(clean);
  if (MODULES.some(item => item.aliases.some(alias => normalize(alias) === term))) return { kind: "browse", term };
  return { kind: "search", term };
}

function owned<T extends { user_id?: string; person_id?: string }>(items: readonly T[], userId: string, personId: string): T[] {
  return items.filter(item => item.person_id === personId && item.user_id === userId);
}
function matches(term: string, ...fields: Array<unknown>): boolean {
  const words = normalize(term).split(" ").filter(Boolean);
  // M63: do not truncate an entire record at the query's 160-character limit.
  const candidate = normalize(fields.filter(value => typeof value === "string" || typeof value === "number").join(" "));
  return words.length > 0 && words.every(word => candidate.includes(word));
}
function unique(items: VaultBrainCommandItem[]): VaultBrainCommandItem[] {
  const seen = new Set<string>();
  return items.filter(item => { if (seen.has(item.href)) return false; seen.add(item.href); return true; }).slice(0, 18);
}
function link(kind: VaultBrainCommandItem["kind"], id: string, title: string, detail: string, href: string, section?: VaultBrainCommandItem["section"]): VaultBrainCommandItem {
  return { id: `${kind}:${id}`, kind, title, detail, href, section };
}
function medicationMatches(term: string, medications: Medicamento[]): Medicamento[] {
  return medications.filter(item => item.id && matches(term, item.nome, item.dosagem)).slice(0, 12);
}
const HOME_SHORTCUTS: VaultBrainCommandItem[] = [
  link("navigate", "today", "Ver rotina de hoje", "Horários, doses e compromissos", "/hoje"),
  link("navigate", "medications", "Abrir medicamentos", "Rotinas e estoque", "/saude/medicamentos"),
  link("navigate", "prescriptions", "Ver receitas", "Receitas e renovações registradas", "/saude/renovacao"),
  link("navigate", "brain", "Abrir VAULT Brain", "Inteligência contextual", "/inteligencia"),
];

/** Ação somente depois de toque explícito. Resultado não é uma decisão clínica. */
export function searchVaultBrainCommands(raw: string, input: VaultBrainCommandData, kinds?: readonly VaultBrainCommandItem["kind"][], options?:{scope?:VaultSearchScope;index?:VaultSearchIndex}): VaultBrainCommandItem[] {
  if (!input.personId || !input.userId) return [];
  const q = raw.trim().slice(0, 160);
  const scope=options?.scope??"global";
  const provided=options?.index;
  const index=provided?.userId===input.userId&&provided?.personId===input.personId?provided:undefined;
  if(scope!=="global"){
    return queryVaultSearchIndex(index??buildVaultSearchIndex(input),q,scope,kinds).items;
  }
  if (!q && !kinds) return HOME_SHORTCUTS;
  const intent = kinds ? { kind: "search", term: normalize(q) } : parseVaultBrainCommand(q);
  if(intent.kind==="search")return queryVaultSearchIndex(index??buildVaultSearchIndex(input),intent.term,"global",kinds).items;
  const medications = owned(input.medications, input.userId, input.personId);
  const documents = owned(input.documents, input.userId, input.personId);
  const renewals = owned(input.renewals, input.userId, input.personId);
  if (intent.kind === "pending") return [link("navigate", "pending", "Revisar doses pendentes", "Abrir a lista e aplicar o filtro pendentes", "/hoje?focus=doses&status=pendentes")];
  if (intent.kind === "replenish" || intent.kind === "count") {
    if (!intent.term || ["estoque", "medicamento", "remedio", "medicamentos"].includes(intent.term))
      return [link("navigate", "select-medication", "Escolher medicamento", "Selecione qual saldo deseja conferir ou repor", "/saude/medicamentos")];
    const found = medicationMatches(intent.term, medications);
    return found.length ? found.map(med => link("prepare", med.id!, `${intent.kind === "count" ? "Informar saldo" : "Repor estoque"} · ${med.nome}`, `Preparar formulário, sem gravar movimentação · ${med.dosagem}`, intent.kind === "count" ? medicationStockCountHref(med.id!, "/") : medicationRestockHref(med.id!, "/")))
      : [link("navigate", "choose-medication", "Medicamento não identificado", "Abrir lista para escolher o item correto", "/saude/medicamentos")];
  }
  if (intent.kind === "prescription") {
    if (!intent.term) return [link("navigate", "prescriptions", "Abrir receitas", "Receitas, aquisições e renovações", "/saude/renovacao")];
    const found = medicationMatches(intent.term, medications);
    const results: VaultBrainCommandItem[] = [];
    for (const med of found) {
      const linkedDocs = documents.filter(doc => doc.id && doc.type === "receita" && (doc.id === med.document_id || (doc.entidade_tipo === "medicamento" && doc.entidade_id === med.id)));
      for (const doc of linkedDocs) results.push(link("document", doc.id!, doc.title || "Receita anexada", `Documento vinculado a ${med.nome}`, `/saude/documentos/detalhes?id=${encodeURIComponent(doc.id!)}`));
      const linkedRenewals = renewals.filter(item => item.id && item.medicamento_id === med.id);
      for (const renewal of linkedRenewals.slice(0, 4)) results.push(link("prescription", renewal.id!, `Registro de receita · ${med.nome}`, renewal.data ? `Referência: ${renewal.data.slice(0,10)}` : "Ver registro vinculado", `/saude/renovacao/detalhes?id=${encodeURIComponent(renewal.id!)}`));
      results.push(link("medication", med.id!, `Conferir receitas · ${med.nome}`, "Abrir detalhes do medicamento e documentos relacionados", `/saude/medicamentos/detalhes?id=${encodeURIComponent(med.id!)}`));
    }
    if (results.length) return unique(results);
    const indexed = queryVaultSearchIndex(index??buildVaultSearchIndex(input),q,"global",kinds).items;
    return indexed.length ? indexed : [link("navigate", "prescriptions", "Ver receitas cadastradas", "Nenhum vínculo exato identificado; escolha o registro", "/saude/renovacao")];
  }
  if (intent.kind === "browse") {
    const match = MODULES.find(item => item.aliases.some(alias => normalize(alias) === intent.term));
    const idx = index??buildVaultSearchIndex(input);
    const entityItems = queryVaultSearchIndex(idx,intent.term,"global",kinds).items;
    if (match) {
      const moduleScope = vaultSearchScopeForRoute(match.href);
      const scopedEntities = moduleScope
        ? queryVaultSearchIndex(idx,"",moduleScope,kinds ?? ["provider"]).items.filter(item => item.kind !== "navigate")
        : [];
      const shortcut = link("navigate", match.id, `Abrir ${match.label}`, "Navegação sem alterar registros", match.href,
        match.href.startsWith("/senhas") ? "Pessoal" : match.href.startsWith("/cartoes") || match.href.startsWith("/contas") ? "Financeiro" : match.href.startsWith("/vaults") ? "Cofres" : "Saúde");
      return unique([shortcut, ...entityItems, ...scopedEntities]);
    }
    return entityItems;
  }
  return queryVaultSearchIndex(index??buildVaultSearchIndex(input),intent.term,"global",kinds).items;
}

/** Single read-only search authority. Scope and ownership precede rank/limit.
 * Only designated fields are normalized; never serialize arbitrary records. */
export function buildVaultSearchIndex(input:VaultBrainCommandData):VaultSearchIndex{
 const userId=input.userId??null,personId=input.personId??null;
 const rows:VaultSearchIndexRow[]=[];
 if(!userId||!personId)return {userId,personId,rows};
 const add=(item:VaultBrainCommandItem,fields:readonly unknown[],scopes:readonly VaultSearchScope[])=>{
  const indexed=createLocalSearchIndex([item],()=>[item.title,item.categoryLabel,...fields])[0];
  rows.push({...indexed,titleKey:normalize(item.title),scopes:[...new Set(scopes)]});
 };
 const medications=owned(input.medications,userId,personId),documents=owned(input.documents,userId,personId);
 const treatments=owned(input.treatments,userId,personId),appointments=owned(input.appointments,userId,personId),exams=owned(input.exams,userId,personId);
 const renewals=owned(input.renewals,userId,personId),withdrawals=owned(input.withdrawals??[],userId,personId);
 const surgeries=owned(input.surgeries??[],userId,personId),supplies=owned(input.supplyProcesses??[],userId,personId);
 const bankCards=owned(input.bankCards??[],userId,personId),vaults=owned(input.vaults??[],userId,personId);
 const medicationById=new Map(medications.filter(m=>m.id).map(m=>[m.id!,m]));
 const treatmentById=new Map(treatments.filter(t=>t.id).map(t=>[t.id!,t]));
 const linkedTreatment=(ids:readonly string[]|undefined)=>Boolean(ids?.some(id=>treatmentById.has(id)));
 const clinicalScopes=(base:VaultSearchScope,when?:string,ids?:readonly string[]):VaultSearchScope[]=>[base,"timeline",...(when===day?["today" as const]:[]),...(linkedTreatment(ids)?["treatments" as const]:[])];
 const ownedNetwork=<T extends {user_id:string}>(items:readonly T[])=>items.filter(x=>x.user_id===userId);
 const today=new Date(),day=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
 for(const m of MODULES){
  const scope=vaultSearchScopeForRoute(m.href);
  add(link("navigate",m.id,m.label,"Abrir área",m.href),m.aliases,scope?[scope]:[]);
 }
 // The same section catalogue also drives More's own presentation. Advanced
 // owner-only controls are not indexed by the general search.
 for(const section of VAULT_MORE_SEARCH_SECTIONS){
  if(section.id==="avancadas")continue;
  const href="href" in section?section.href:"/mais#mais-destino-"+section.id;
  const preference=["preferencias","notificacoes","seguranca"].includes(section.id);
  const categoryGroup=preference?"Preferências":"Gerenciamento";
  add({...link("navigate","more:"+section.id,section.label,preference?"Preferências do aplicativo":"Configuração ou destino de Mais",href),categoryLabel:categoryGroup,categoryGroup},[section.terms],["more"]);
 }
 // Credential objects (including titles) are intentionally not indexed.
 // The fixed Senhas module remains navigable, with its own authentication.
 for(const card of bankCards)if(card.id){
  const account=["conta_corrente","conta_poupanca","conta_digital"].includes(card.type);
  add(link("card",card.id,card.title,(account?"Conta":"Cartão")+" · "+card.bank_name,(account?"/contas":"/cartoes")+"/detalhes?id="+encodeURIComponent(card.id),"Financeiro"),[card.bank_name,card.type],["finance",account?"accounts":"cards"]);
 }
 for(const v of vaults)if(v.id)add(link("vault",v.id,v.name,"Cofre da pessoa ativa","/vaults/detalhes?id="+encodeURIComponent(v.id),"Cofres"),[],["vaults"]);
 for(const med of medications)if(med.id){
  const scopes:VaultSearchScope[]=["medications"];
  const terms=input.documentedMedicationTerms?.[med.id]??[];
  if(linkedTreatment(med.tratamento_ids)||treatments.some(t=>t.medicamento_ids?.includes(med.id!)))scopes.push("treatments");
  add({...link("medication",med.id,med.nome,"Medicamento · "+(med.dosagem||""),"/saude/medicamentos/detalhes?id="+encodeURIComponent(med.id)),entity:medEntity(med)},[med.dosagem,med.medico,...terms],scopes);
 }
 for(const doc of documents)if(doc.id){
  const treatment=treatmentById.get((doc.entidade_tipo==="tratamento"?doc.entidade_id:typeof doc.metadata?.tratamento_id==="string"?doc.metadata.tratamento_id:undefined)??"");
  const relatedMedication=medications.some(m=>m.document_id===doc.id||(doc.entidade_tipo==="medicamento"&&doc.entidade_id===m.id));
  const relatedAppointment=appointments.some(a=>a.document_id===doc.id||(doc.entidade_tipo==="consulta"&&doc.entidade_id===a.id));
  const relatedExam=exams.some(e=>e.document_id===doc.id||(doc.entidade_tipo==="exame"&&doc.entidade_id===e.id));
  const scopes:VaultSearchScope[]=["documents"];
  if(treatment)scopes.push("treatments");if(relatedMedication)scopes.push("medications");if(relatedAppointment)scopes.push("appointments");if(relatedExam)scopes.push("exams");if(doc.type==="receita")scopes.push("renewals");
  const docAttachments=Array.isArray(doc.attachments)?doc.attachments.flatMap(att=>[att?.name||"",att?.original_name||"",att?.display_name||""]):[];
  add({...link("document",doc.id,doc.title,"Documento · "+doc.type,(doc.category_id==="saude"?"/saude":"")+"/documentos/detalhes?id="+encodeURIComponent(doc.id),doc.category_id==="saude"?"Saúde":"Pessoal"),
    categoryLabel:doc.type==="receita"?"Receita":doc.type==="laudo"?"Laudo":"Documento",categoryGroup:doc.type==="receita"?"Receitas":doc.type==="laudo"?"Laudos":"Outros documentos",relatedTreatment:treatment?.nome,entity:docEntity(doc)},[doc.description,...getDocumentTypeSearchTerms(doc.type),doc.category_id,treatment?.nome,...docAttachments],scopes);
 }
 for(const t of treatments)if(t.id)add({...link("treatment",t.id,t.nome,"Tratamento registrado","/saude/tratamentos/detalhes?id="+encodeURIComponent(t.id)),treatment:t,entity:treatmentEntity(t)},[t.condicao,t.data_inicio],["treatments",...(t.data_inicio?["timeline" as const]:[])]);
 for(const a of appointments)if(a.id)add({...link("appointment",a.id,a.especialidade,"Consulta · "+(a.medico||""),"/saude/consultas/detalhes?id="+encodeURIComponent(a.id)),entity:{id:a.id,kind:"consulta",name:a.especialidade,subtitle:a.medico||undefined,semanticDomain:"consultas",personId,avatar:{type:"consulta"}}},[a.medico,a.data,a.motivo],clinicalScopes("appointments",a.data,a.tratamento_ids));
 for(const e of exams)if(e.id)add({...link("exam",e.id,e.nome,"Exame registrado","/saude/exames/detalhes?id="+encodeURIComponent(e.id)),entity:{id:e.id,kind:"exame",name:e.nome,subtitle:e.laboratorio||undefined,semanticDomain:"exames",personId,avatar:{type:"exam"}}},["exame",e.laboratorio,e.medico,e.data,e.motivo],clinicalScopes("exams",e.data,e.tratamento_ids));
 for(const rx of renewals)if(rx.id){
  const med=medicationById.get(rx.medicamento_id);
  add({...link("prescription",rx.id,med?"Registro de receita · "+med.nome:"Registro de receita","Receita registrada","/saude/renovacao/detalhes?id="+encodeURIComponent(rx.id)),entity:med?medEntity(med):docEntity({id:rx.id,title:"Receita",type:"receita"})},[med?.nome,rx.data,"receita"],[...clinicalScopes("renewals",rx.data),...(med?["medications" as const]:[])]);
 }
 for(const w of withdrawals)if(w.id){
  const med=medicationById.get(w.medicamento_id),name=med?.nome||w.medicamento_nome||"medicamento";
  add({...link("withdrawal",w.id,"Retirada · "+name,w.data+" · "+w.status,"/saude/retiradas/detalhes?id="+encodeURIComponent(w.id)),entity:{id:w.id,kind:"farmacia",name,semanticDomain:"farmacias",personId,avatar:{type:"pharmacy"}}},["retirada sus agendamento",name,w.medicamento_dosagem,w.data,w.tipo,w.status,w.observacoes],[...clinicalScopes("withdrawals",w.data),...(med?["medications" as const]:[])]);
 }
 for(const c of surgeries)if(c.id)add({...link("surgery",c.id,c.procedimento,"Cirurgia · "+c.data,"/saude/cirurgias/detalhes?id="+encodeURIComponent(c.id)),entity:{id:c.id,kind:"cirurgia",name:c.procedimento,semanticDomain:"registros",personId,avatar:{type:"surgery"}}},["cirurgia",c.data,c.status,c.observacoes],clinicalScopes("surgeries",c.data,c.tratamento_ids));
 for(const p of supplies)if(p.id)add({...link("supply",p.id,p.titulo,"Fornecimento · "+p.status,"/saude/fornecimento?id="+encodeURIComponent(p.id)),entity:{id:p.id,kind:"farmacia",name:p.titulo,semanticDomain:"farmacias",personId,avatar:{type:"pharmacy"}}},["fornecimento sus processo protocolo",p.protocolo,p.origem,p.status,p.observacoes],["supply"]);
 for(const d of ownedNetwork(input.doctors??[]))if(d.id)add({...link("provider","medico:"+d.id,d.nome,"Médico · "+(d.especialidade||"rede de saúde"),"/saude/medicos/detalhes?id="+encodeURIComponent(d.id)),entity:doctorEntity(d)},["medico profissional",d.especialidade,d.crm,d.observacoes],["providers","doctors",...(appointments.some(a=>a.medico_id===d.id)?["appointments" as const]:[]),...(exams.some(e=>e.medico_id===d.id)?["exams" as const]:[]),...(medications.some(m=>m.medico_id===d.id)?["medications" as const]:[]),...(treatments.some(t=>t.medico_ids?.includes(d.id!))?["treatments" as const]:[])]);
 for(const f of ownedNetwork(input.pharmacies??[]))if(f.id)add({...link("provider","farmacia:"+f.id,f.nome,"Farmácia cadastrada","/saude/farmacias/detalhes?id="+encodeURIComponent(f.id)),entity:pharmacyEntity(f)},["farmacia drogaria sus",f.endereco,f.tipo],["providers","pharmacies",...(medications.some(m=>m.farmacia_id===f.id)?["medications" as const]:[])]);
 for(const p of ownedNetwork(input.persons??[]))if(p.id&&p.name)add({...link("person","person:"+p.id,p.name,p.isDefault?"Perfil principal":"Pessoa cadastrada","/pessoas?person="+encodeURIComponent(p.id),"Pessoal")},["pessoa perfil vinculado",p.name,p.isDefault?"principal titular":""],["global"]);
 for(const h of ownedNetwork(input.hospitals??[]))if(h.id)add({...link("provider","hospital:"+h.id,h.nome,"Hospital cadastrado","/saude/hospitais/detalhes?id="+encodeURIComponent(h.id)),entity:{id:h.id,kind:"hospital",name:h.nome,semanticDomain:"farmacias",avatar:{type:"location"}}},["hospital local de saude locais",h.endereco,h.tipo],["providers","hospitals","careLocations",...(appointments.some(a=>a.hospital_id===h.id)?["appointments" as const]:[]),...(medications.some(m=>m.hospital_id===h.id)?["medications" as const]:[]),...(treatments.some(t=>t.hospital_ids?.includes(h.id!))?["treatments" as const]:[])]);
 for(const l of ownedNetwork(input.careLocations??[]))if(l.id)add({...link("provider","local:"+l.id,l.nome,"Local de saúde cadastrado","/saude/locais/detalhes?id="+encodeURIComponent(l.id)),entity:{id:l.id,kind:"local_saude",name:l.nome,semanticDomain:"farmacias",avatar:{type:"location"}}},["local de saude posto ubs caps clinica",l.endereco,l.tipo],["providers","careLocations",...(appointments.some(a=>a.local_id===l.id)?["appointments" as const]:[]),...(exams.some(e=>e.local_id===l.id)?["exams" as const]:[]),...(medications.some(m=>m.local_id===l.id)?["medications" as const]:[]),...(treatments.some(t=>t.local_ids?.includes(l.id!))?["treatments" as const]:[])]);
 for(const record of owned(input.healthRecords??[],userId,personId))if(record.id){
  const med=record.medicamento_id?medicationById.get(record.medicamento_id):undefined;
  add(link("record",record.id,record.nome,"Registro de saúde · "+record.data,"/saude/registros/detalhes?id="+encodeURIComponent(record.id)),[record.categoria,record.tipo,record.data],[...clinicalScopes("records",record.data,record.tratamento_ids),...(med?["medications" as const]:[])]);
 }
 for(const cid of owned(input.conditions??[],userId,personId))if(cid.id)
  add(link("cid",cid.id,cid.codigo+" · "+cid.descricao,"Diagnóstico registrado","/saude/cids/detalhes?id="+encodeURIComponent(cid.id)),[cid.codigo,cid.descricao],["conditions","timeline",...(treatments.some(t=>t.cid_ids?.includes(cid.id!))?["treatments" as const]:[])]);
 for(const dose of input.timelineDoses??[])if(dose.user_id===userId&&dose.person_id===personId&&dose.eventId.startsWith("dose:")&&dose.eventId.length>5&&dose.medicationId){
  add(link("dose",dose.eventId,dose.title,dose.detail,"/saude/timeline?event="+encodeURIComponent(dose.eventId)),dose.terms,["timeline",...(dose.date===day?["today" as const]:[])]);
 }
 for(const observation of input.brainObservations??[])if(observation.user_id===userId&&observation.person_id===personId&&observation.insight_id&&observation.alertKey&&Number.isInteger(observation.episode)&&observation.episode>=1)
  add(link("brain",observation.alertKey,observation.title,"Observação do Brain","/inteligencia/alertas?insight="+encodeURIComponent(observation.insight_id)+"&alert_key="+encodeURIComponent(observation.alertKey)+"&episode="+observation.episode),[observation.category,observation.detail],["brain"]);
 return {userId,personId,rows};
}
export function queryVaultSearchIndex(index:VaultSearchIndex,raw:string,scope:VaultSearchScope,kinds?:readonly VaultBrainCommandItem["kind"][],limit=18,categoryGroups?:readonly string[]):{items:VaultBrainCommandItem[];total:number}{
 if(!index.userId||!index.personId)return {items:[],total:0};
 const term=queryNormalize(raw);
 // Filter before matching/ranking/limiting; contextual results never leak across scopes.
 const scoped=index.rows.filter(row=>(scope==="global"||row.scopes.includes(scope))&&(!kinds||kinds.includes(row.item.kind))&&(!categoryGroups||Boolean(row.item.categoryGroup&&categoryGroups.includes(row.item.categoryGroup))));
 const candidates=filterLocalSearchIndex(scoped.map(row=>({item:row,text:row.text})),term)
   .filter(row=>term||kinds||categoryGroups||row.item.kind==="navigate");
 const ranked=candidates.map((row,order)=>({row,order,score:row.titleKey===term?3:row.titleKey.startsWith(term)?2:row.titleKey.includes(term)?1:0}));
 ranked.sort((a,b)=>b.score-a.score||a.order-b.order);
 const seen=new Set<string>(),items:VaultBrainCommandItem[]=[];
 for(const {row} of ranked)if(!seen.has(row.item.href)){seen.add(row.item.href);items.push(row.item);}
 return {items:items.slice(0,Math.max(1,Math.min(100,limit))),total:items.length};
}
