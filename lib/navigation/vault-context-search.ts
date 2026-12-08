/** Ephemeral search invocation; no query in storage, URL or telemetry. */
export const VAULT_CONTEXT_SEARCH_EVENT="vault:context-search";
export type VaultContextSearchRequest={query:string;origin:string;trigger:HTMLElement|null;applyLocal?:(query:string)=>void};
export function requestVaultContextSearch(query="",applyLocal?:(query:string)=>void):boolean{
 if(typeof window==="undefined")return false;
 const detail:VaultContextSearchRequest={query:query.slice(0,160),origin:window.location.pathname+window.location.search+window.location.hash,trigger:document.activeElement instanceof HTMLElement?document.activeElement:null,applyLocal};
 return !window.dispatchEvent(new CustomEvent(VAULT_CONTEXT_SEARCH_EVENT,{detail,cancelable:true}));
}
