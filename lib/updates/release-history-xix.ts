"use client";
import {parseVaultApprovedRelease, VAULT_REPO, type VaultApprovedRelease} from "./release-registry";

type HistoryPhase = "idle" | "loading" | "ready" | "error";
type HistoryMode = "initial" | "more" | "retry";
export type VaultReleaseHistoryXIX = Readonly<{
  phase:HistoryPhase; rows:readonly VaultApprovedRelease[]; nextPage:number|null; failedPage:number|null;
  conflictingTags:readonly string[];
}>;
const PAGE_SIZE=20;
const EMPTY:VaultReleaseHistoryXIX={phase:"idle",rows:[],nextPage:1,failedPage:null,conflictingTags:[]};
let state=EMPTY;
let pending:Promise<VaultReleaseHistoryXIX>|null=null;
const listeners=new Set<()=>void>();
export function getVaultReleaseHistoryXIX(){return state}
export function getVaultReleaseHistoryServerXIX(){return EMPTY}
export function subscribeVaultReleaseHistoryXIX(notify:()=>void){
  listeners.add(notify);return ()=>{listeners.delete(notify)};
}
function publish(next:VaultReleaseHistoryXIX){state=next;for(const notify of listeners)notify()}
/** Historical display only. Never supplies update/installation authorization. */
export function mergeVaultHistoryXIX(previous:readonly VaultApprovedRelease[], incoming:readonly VaultApprovedRelease[], blocked=new Set<string>()):VaultApprovedRelease[]{
  const rows=new Map<string,VaultApprovedRelease>();
  for(const row of [...previous,...incoming]){
    const old=rows.get(row.tag);
    if(old&&(old.commit!==row.commit||old.build!==row.build||old.version!==row.version||old.checksum!==row.checksum||
      old.bytes!==row.bytes||old.appId!==row.appId||old.signerSha256!==row.signerSha256))blocked.add(row.tag);
    if(!old)rows.set(row.tag,row);
  }
  return [...rows.values()].filter(row=>!blocked.has(row.tag)).sort((a,b)=>b.build-a.build);
}
/** Both existing history surfaces share one demand-driven page request. No polling,
 * private data, credentials or changes to the canonical release eligibility check. */
export function loadVaultReleaseHistoryXIX(mode:HistoryMode="initial"):Promise<VaultReleaseHistoryXIX>{
  if(pending)return pending;
  if(typeof window==="undefined")return Promise.resolve(state);
  const page=mode==="initial"?(state.phase==="idle"?1:null):mode==="more"?(state.phase==="ready"?state.nextPage:null):state.failedPage;
  if(page===null)return Promise.resolve(state);
  const previous=state;
  pending=Promise.resolve().then(async()=>{
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),12000);
    try{
      const response=await fetch(`https://api.github.com/repos/${VAULT_REPO}/releases?per_page=${PAGE_SIZE}&page=${page}`,{
        headers:{Accept:"application/vnd.github+json"},cache:"no-store",signal:controller.signal});
      if(!response.ok)throw Error("Histórico indisponível");
      const raw:unknown=await response.json();
      if(controller.signal.aborted||!Array.isArray(raw)||raw.length>PAGE_SIZE)throw Error("Resposta inesperada");
      const valid=raw.map(parseVaultApprovedRelease).filter((row):row is VaultApprovedRelease=>row!==null);
      // A page with rejected entries still consumes the original API page.
      const blocked=new Set(previous.conflictingTags);
      const rows=mergeVaultHistoryXIX(previous.rows,valid,blocked);
      publish({phase:"ready",rows,nextPage:raw.length===PAGE_SIZE?page+1:null,failedPage:null,conflictingTags:[...blocked]});
    }catch{
      publish({...previous,phase:"error",failedPage:page});
    }finally{window.clearTimeout(timeout)}
    return state;
  }).finally(()=>{pending=null});
  publish({...previous,phase:"loading",failedPage:null});
  return pending;
}
