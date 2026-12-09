import type { VaultApprovedRelease } from "./release-registry";

export const EVOLUTION_CATEGORIES_XIX = ["Todas","Desempenho","Experiência","Inteligência","Integridade"] as const;
export type EvolutionCategoryXIX = typeof EVOLUTION_CATEGORIES_XIX[number];
export type EvolutionBenefitXIX = Readonly<{id:string;category:Exclude<EvolutionCategoryXIX,"Todas">;title:string;description:string}>;
export type CuratedDelivery = Readonly<{build:number;version:string;commit:string;publishedAt:string;benefits:readonly EvolutionBenefitXIX[]}>;
/** Curated explanations of actual published delivery receipts, never Actions runs.
 * Receipt PR #63 / issuecomment-7533661564: B2410 published after Web parity.
 * Receipt PR #64 / issuecomment-7553606364: B2411 published after protected revalidation.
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
}];
export type EvolutionRuntimeXIX = Readonly<{
  runtime:"android"|"web";
  version:string;
  build:number|null;
  // Only accept a build-embedded Web commit, never a separately fetched
  // origin identity that might describe a newer deployment than cached code.
  embeddedWebCommit?:string|null;
  confirmedRelease:VaultApprovedRelease|null;
}>;
function sameDelivery(row:CuratedDelivery,release:VaultApprovedRelease):boolean {
  return row.build===release.build&&row.version===release.version&&row.commit===release.commit&&release.tag==="vault-android-b"+row.build;
}
/** Android requires the exact distributed release plus the installed build.
 * Web may use the same certified parity receipt only with embedded code SHA. */
export function resolveInstalledEvolutionXIX(runtime:EvolutionRuntimeXIX):CuratedDelivery|null {
  const release=runtime.confirmedRelease;
  if(runtime.runtime==="android"){
    if(!release||release.build!==runtime.build||release.version!==runtime.version)return null;
    return deliveries.find(row=>sameDelivery(row,release))??null;
  }
  return deliveries.find(row=>row.version===runtime.version&&row.commit===runtime.embeddedWebCommit)??null;
}
/** Historical records remain separate from the installed-version announcement.
 * Never interpret history as an installation or update entitlement. */
export function evolutionHistoryXIX():readonly CuratedDelivery[] {return deliveries;}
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
  const previous=deliveries.find(row=>installedEvolutionKeyXIX(row,input.runtime)===input.previousKey);
  // Previous identity must be proven. A new distributed build can have the same
  // visible semantic version. Downgrades and repeated builds never announce.
  return !!previous&&previous.build<input.current.build&&!input.seenKeys.includes(key);
}

const POST_UPDATE_KEY_XIX="vault:update:confirmed-installation:xix:v1";
type ReceiptStoreXIX=Pick<Storage,"getItem"|"setItem">;
/** A single local nonclinical high-water receipt. Claim before rendering. */
export function claimPostUpdateReceiptXIX(storage:ReceiptStoreXIX|null,current:CuratedDelivery|null,enabled:boolean,safeSurface:boolean):boolean{
 if(!storage||!current||!safeSurface)return false;
 const key=installedEvolutionKeyXIX(current,"android");
 try{
  const prior=storage.getItem(POST_UPDATE_KEY_XIX);
  const previous=deliveries.find(row=>installedEvolutionKeyXIX(row,"android")===prior);
  if(previous&&previous.build>=current.build)return false;
  const offer=shouldOfferPostUpdateXIX({current,runtime:"android",previousKey:prior,seenKeys:[],enabled,storageAvailable:true,safeSurface});
  storage.setItem(POST_UPDATE_KEY_XIX,key);
  return storage.getItem(POST_UPDATE_KEY_XIX)===key&&offer;
 }catch{return false;}
}
