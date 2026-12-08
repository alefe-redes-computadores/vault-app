/** Ephemeral search invocation; no query in storage, URL or telemetry. */
export const VAULT_CONTEXT_SEARCH_EVENT="vault:context-search";
export type VaultContextSearchRequest={query:string;origin:string;trigger:HTMLElement|null};
export function requestVaultContextSearch(query=""):boolean{
 if(typeof window==="undefined")return false;
 const detail:VaultContextSearchRequest={query:query.slice(0,160),origin:window.location.pathname+window.location.search+window.location.hash,trigger:document.activeElement instanceof HTMLElement?document.activeElement:null};
 return !window.dispatchEvent(new CustomEvent(VAULT_CONTEXT_SEARCH_EVENT,{detail,cancelable:true}));
}
