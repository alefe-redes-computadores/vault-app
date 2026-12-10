import type {VaultUpdateSnapshot} from "./client";
import {publishedEvolution} from "./evolution-xix";

/** EC08 is a read receipt for a published delivery, not an installed-APK receipt.
 * Account and complete immutable release identity; no person or clinical data. */
export function eligibleEvolutionXX(snapshot:VaultUpdateSnapshot){
  if(snapshot.phase!=="ready"||!snapshot.release)return null;
  const release=snapshot.release;
  if(!/^[a-f0-9]{40}$/i.test(release.commit)||! /^[a-f0-9]{64}$/i.test(release.checksum)||!Number.isSafeInteger(release.bytes)||release.bytes<100000)return null;
  const delivery=publishedEvolution(release);
  if(!delivery||!delivery.benefits.length)return null;
  const identity=JSON.stringify([release.tag,release.build,release.version,release.commit,release.checksum,release.bytes,release.appId??null,release.signerSha256??null]);
  return {delivery,identity};
}
export function evolutionReceiptKeyXX(accountId:string|null|undefined,identity:string|null|undefined):string|null{
  if(!accountId||!accountId.trim()||accountId.length>128||!identity)return null;
  return "vault:evolution-read:xx:v1:"+JSON.stringify([accountId,identity]);
}
type Store=Pick<Storage,"getItem"|"setItem">;
export type EvolutionReadStateXX="seen"|"unseen"|"unavailable";
export function readEvolutionXX(store:Store|null,key:string|null):EvolutionReadStateXX{
  if(!store||!key)return "unavailable";
  try{return store.getItem(key)==="1"?"seen":"unseen"}catch{return "unavailable"}
}
export function markEvolutionReadXX(store:Store|null,key:string|null):boolean{
  if(!store||!key)return false;
  try{if(store.getItem(key)!=="1")store.setItem(key,"1");return store.getItem(key)==="1"}catch{return false}
}
export const EVOLUTION_READ_EVENT_XX="vault:evolution-read-xx";
export function evolutionStorageXX():Storage|null{try{return typeof window==="undefined"?null:window.localStorage}catch{return null}}
export function subscribeEvolutionReadXX(notify:()=>void){
  window.addEventListener("storage",notify);window.addEventListener(EVOLUTION_READ_EVENT_XX,notify);
  return ()=>{window.removeEventListener("storage",notify);window.removeEventListener(EVOLUTION_READ_EVENT_XX,notify)};
}
