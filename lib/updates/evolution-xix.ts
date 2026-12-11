import type { VaultApprovedRelease, VaultReleaseBenefit } from "./release-registry";

export const EVOLUTION_CATEGORIES_XIX = ["Todas","Desempenho","Experiência","Inteligência","Integridade"] as const;
export type EvolutionCategoryXIX = typeof EVOLUTION_CATEGORIES_XIX[number];
export type EvolutionBenefitXIX = VaultReleaseBenefit;
export type CuratedDelivery = Readonly<{build:number;version:string;commit:string;publishedAt:string;benefits:readonly EvolutionBenefitXIX[]}>;
/** Curated explanations of actual published delivery receipts, never Actions runs.
 * Receipt PR #63 / issuecomment-7533661564: B2410 published after Web parity.
 * Receipt PR #64 / issuecomment-7553606364: B2411 published after protected revalidation.
 * Receipt PR #65: B2412 published by protected run 48375165207; exact release identity read back.
 * Do not add an unpublished candidate, a speculative benefit or a lab percentage.
 */
const deliveries:readonly CuratedDelivery[] = [{
  build:2410,version:"1.4.0",commit:"f1b1a4a22bc05ba0b1ffe0f4bfcd825d02937140",publishedAt:"2026-12-08T22:44:34Z",
  benefits:[
    {id:"b2410-local",category:"Desempenho",title:"Menos esperas desnecessárias",description:"O processamento local foi reorganizado, preservando as verificações e a fila de sincronização."},
    {id:"b2410-experience",category:"Experiência",title:"Navegação mais integrada",description:"Mais organiza destinos e preferências; a busca e os avisos seguem componentes compartilhados."},
    {id:"b2410-search",category:"Inteligência",title:"Busca com contexto",description:"Os resultados consideram relevância e vínculos reais dentro do contexto autorizado."},
    {id:"b2410-integrity",category:"Integridade",title:"Continuidade dos registros",description:"Operações coletivas preservam as verificações de persistência e mostram um resumo de resultados."},
  ],
},{
  // Protected publisher 48302860088 / PR64 receipt 7553606364.
  build:2411,version:"1.4.0",commit:"86660d329587e0b85a52de56fec547c178fc7b73",publishedAt:"2026-12-09T14:05:05Z",
  benefits:[
    {id:"b2411-batch",category:"Desempenho",title:"Confirmações com menos repetição",description:"Ações individuais e coletivas seguem um fluxo compartilhado, com resumo de resultados."},
    {id:"b2411-navigation",category:"Experiência",title:"Encontre o que precisa no contexto certo",description:"A busca contextual cobre os módulos e mantém o caminho de retorno."},
    {id:"b2411-documentary",category:"Inteligência",title:"Referências de medicamentos em conferência",description:"Quando a identidade é ambígua, o cadastro permite conferir a referência documental sem alterar outras informações."},
    {id:"b2411-history",category:"Integridade",title:"Histórico com evidências distintas",description:"O planejamento, o registro confirmado e a situação da sincronização são apresentados separadamente."},
  ],
},{
  // Protected publisher 48375165207, build 48372283200; immutable release vault-android-b2412.
  build:2412,version:"1.4.0",commit:"f76f38fb94dfd36dda004c15ea120eda5d1902b6",publishedAt:"2026-12-09T19:05:46Z",
  benefits:[
    {id:"b2412-transactions",category:"Desempenho",title:"Conferências coletivas mais eficientes",description:"A preparação de operações coletivas reduz leituras repetidas e preserva a conferência de cada registro."},
    {id:"b2412-profile",category:"Experiência",title:"Acesso direto ao gerenciamento local",description:"O Perfil encaminha ao gerenciamento de dados sem confirmação de navegação redundante; a exclusão mantém suas proteções."},
    {id:"b2412-context",category:"Inteligência",title:"Referências com contexto preservado",description:"A reconciliação dos vínculos usa identificadores reais e mantém as informações existentes quando não há confirmação suficiente."},
    {id:"b2412-history",category:"Integridade",title:"Histórico protegido durante a sincronização",description:"Uma atualização concorrente não deve substituir vínculos já confirmados; leituras incompletas preservam os registros e sinalizam a pendência."},
  ],
}];
export type EvolutionRuntimeXIX = Readonly<{
  runtime:"android"|"web";
  version:string;
  build:number|null;
  // Only accept a build-embedded Web commit, never a separately fetched
  // origin identity that might describe a newer deployment than cached code.
  embeddedWebCommit?:string|null;
  embeddedCommit?:string|null;
  confirmedRelease:VaultApprovedRelease|null;
}>;
function sameDelivery(row:CuratedDelivery,release:VaultApprovedRelease):boolean {
  return row.build===release.build&&row.version===release.version&&row.commit===release.commit&&release.tag==="vault-android-b"+row.build;
}
/** Android requires the exact distributed release plus the installed build.
 * Web may use the same certified parity receipt only with embedded code SHA. */
export function publishedEvolution(release:VaultApprovedRelease|null):CuratedDelivery|null{
 if(!release)return null;
 const known=deliveries.find(row=>sameDelivery(row,release));
 if(known)return known;
 // A conflicting historical identity is not a new delivery.
 if(release.tag!=="vault-android-b"+release.build||deliveries.some(row=>row.build===release.build||row.commit===release.commit))return null;
 if(!release.evolution?.length)return null;
 return {build:release.build,version:release.version,commit:release.commit,publishedAt:release.publishedAt,benefits:release.evolution};
}
export function resolveInstalledEvolutionXIX(runtime:EvolutionRuntimeXIX):CuratedDelivery|null {
 const release=runtime.confirmedRelease;
 const embedded=runtime.embeddedCommit??runtime.embeddedWebCommit;
 if(runtime.runtime==="android"){
  if(runtime.build===null)return null;
  const historical=embedded?deliveries.find(row=>row.commit===embedded&&row.build===runtime.build&&row.version===runtime.version):null;
  if(historical)return historical;
  if(!release||release.build!==runtime.build||release.version!==runtime.version||embedded&&release.commit!==embedded)return null;
  return publishedEvolution(release);
 }
 if(!embedded)return null;
 return evolutionHistoryXIX(release).find(row=>row.commit===embedded&&row.version===runtime.version)??null;
}
/** Historical entries do not establish installation or update entitlement. */
export function evolutionHistoryXIX(release:VaultApprovedRelease|null=null,history:readonly VaultApprovedRelease[]=[]):readonly CuratedDelivery[] {
 const result:CuratedDelivery[]=[...deliveries];
 const rows=[...(release?[release]:[]),...history];
 const conflicting=new Set<number>(),seen=new Map<number,VaultApprovedRelease>();
 for(const row of rows){
  const other=seen.get(row.build);
  if(other&&(other.commit!==row.commit||other.version!==row.version||other.tag!==row.tag||other.checksum!==row.checksum||other.bytes!==row.bytes||other.appId!==row.appId||other.signerSha256!==row.signerSha256))conflicting.add(row.build);
  if(!other)seen.set(row.build,row);
 }
 const builds=new Set(result.map(d=>d.build)),commits=new Set(result.map(d=>d.commit));
 for(const candidate of seen.values()){
  if(conflicting.has(candidate.build))continue;
  const row=publishedEvolution(candidate);
  if(row&&!commits.has(row.commit)&&!builds.has(row.build)){result.push(row);commits.add(row.commit);builds.add(row.build)}
 }
 return result;
}
export function filterEvolutionXIX(benefits:readonly EvolutionBenefitXIX[],category:EvolutionCategoryXIX):readonly EvolutionBenefitXIX[] {
  return category==="Todas"?benefits:benefits.filter(row=>row.category===category);
}
export function installedEvolutionKeyXIX(row:CuratedDelivery,runtime:"web"|"android"):string {
  return runtime+":"+row.version+":"+row.build+":"+row.commit;
}
/** Policy only; caller must use the existing nonblocking UI and explicit
 * preference, persist the receipt and never send an Inbox notification.
 * A fresh install, unknown identity or storage failure does not trigger a prompt.
 */
export function shouldOfferPostUpdateXIX(input:{current:CuratedDelivery|null;runtime:"web"|"android";previousKey:string|null;seenKeys:readonly string[];enabled:boolean;storageAvailable:boolean;safeSurface:boolean}):boolean {
  if(!input.current||!input.enabled||!input.storageAvailable||!input.safeSurface||!input.previousKey)return false;
  const key=installedEvolutionKeyXIX(input.current,input.runtime);
  const previous=readInstallationKeyXIX(input.previousKey,input.runtime);
  // Previous identity must be proven. A new distributed build can have the same
  // visible semantic version. Downgrades and repeated builds never announce.
  return !!previous&&previous.build<input.current.build&&!input.seenKeys.includes(key);
}

function readInstallationKeyXIX(value:string|null,runtime:"android"|"web"):{build:number}|null{
 if(!value)return null;
 const parts=value.split(":");
 if(parts.length!==4||parts[0]!==runtime||!/^\d+\.\d+\.\d+$/.test(parts[1])||! /^[1-9]\d{0,9}$/.test(parts[2])||! /^[a-f0-9]{40}$/.test(parts[3]))return null;
 const build=Number(parts[2]);return Number.isSafeInteger(build)?{build}:null;
}
const POST_UPDATE_KEY_XIX="vault:update:confirmed-installation:xix:v1";
type ReceiptStoreXIX=Pick<Storage,"getItem"|"setItem">;
/** A single local nonclinical high-water receipt. Claim before rendering. */
export function claimPostUpdateReceiptXIX(storage:ReceiptStoreXIX|null,current:CuratedDelivery|null,enabled:boolean,safeSurface:boolean):boolean{
 if(!storage||!current||!safeSurface)return false;
 const key=installedEvolutionKeyXIX(current,"android");
 try{
  const prior=storage.getItem(POST_UPDATE_KEY_XIX);
  const previous=readInstallationKeyXIX(prior,"android");
  if(previous&&previous.build>=current.build)return false;
  const offer=shouldOfferPostUpdateXIX({current,runtime:"android",previousKey:prior,seenKeys:[],enabled,storageAvailable:true,safeSurface});
  storage.setItem(POST_UPDATE_KEY_XIX,key);
  return storage.getItem(POST_UPDATE_KEY_XIX)===key&&offer;
 }catch{return false;}
}
