import type { VaultApprovedRelease } from "./release-registry";

export const EVOLUTION_CATEGORIES_XIX = ["Todas","Desempenho","Experiência","Inteligência","Integridade"] as const;
export type EvolutionCategoryXIX = typeof EVOLUTION_CATEGORIES_XIX[number];
type Benefit = Readonly<{id:string;category:Exclude<EvolutionCategoryXIX,"Todas">;title:string;description:string}>;
type CuratedDelivery = Readonly<{build:number;version:string;commit:string;benefits:readonly Benefit[]}>;
/** Curated explanations of actual published delivery receipts, never Actions runs.
 * Receipt PR #63 / issuecomment-7533661564: B2410 published after Web parity.
 * Do not add an unpublished candidate, a speculative benefit or a lab percentage.
 */
const deliveries:readonly CuratedDelivery[] = [{
  build:2410,version:"1.4.0",commit:"f1b1a4a22bc05ba0b1ffe0f4bfcd825d02937140",
  benefits:[
    {id:"b2410-local",category:"Desempenho",title:"Menos esperas desnecessárias",description:"O processamento local foi reorganizado, preservando as verificações e a fila de sincronização."},
    {id:"b2410-experience",category:"Experiência",title:"Navegação mais integrada",description:"Mais organiza destinos e preferências; a busca e os avisos seguem componentes compartilhados."},
    {id:"b2410-search",category:"Inteligência",title:"Busca com contexto",description:"Os resultados consideram relevância e vínculos reais dentro do contexto autorizado."},
    {id:"b2410-integrity",category:"Integridade",title:"Continuidade dos registros",description:"Operações coletivas preservam as verificações de persistência e mostram um resumo de resultados."},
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
export function filterEvolutionXIX(benefits:readonly Benefit[],category:EvolutionCategoryXIX):readonly Benefit[] {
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
  // Previous identity must be proven; same-version rebuilds and downgrades
  // are not announcements. New delivery manifests can extend this history.
  return !!previous&&previous.build<input.current.build&&!input.seenKeys.includes(key);
}
