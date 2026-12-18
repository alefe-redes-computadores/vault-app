"use client";
import {Search} from "lucide-react";
import type {InputHTMLAttributes,Ref} from "react";
import {requestVaultContextSearch} from "@/lib/navigation/vault-context-search";
/** The original VAULT Brain command search, shared without its domain/voice logic. */
export function VaultSearchField({inputRef,reserveTrailing=false,containerClassName="",contextualSearch=false,...props}:Omit<InputHTMLAttributes<HTMLInputElement>,"type"|"className"|"ref">&{inputRef?:Ref<HTMLInputElement>;reserveTrailing?:boolean;containerClassName?:string;contextualSearch?:boolean}){
 return <span data-vault-search-field="brain" className={"relative block min-w-0 flex-1 "+containerClassName}>
  {contextualSearch?<button type="button" aria-label="Abrir pesquisa contextual" title="Abrir pesquisa contextual" className="absolute left-0 top-0 z-10 flex h-12 w-10 items-center justify-center rounded-l-2xl text-violet-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300" onClick={event=>{if(!requestVaultContextSearch(typeof props.value==="string"?props.value:""))event.currentTarget.parentElement?.querySelector("input")?.focus();}}><Search size={17} aria-hidden="true"/></button>:<Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true"/>}
  <input {...props} ref={inputRef} type="search" autoComplete="off" autoCorrect="off" spellCheck={false}
   className={"h-12 w-full rounded-2xl border border-surface-border/70 bg-surface pl-10 text-sm text-ink-primary outline-none placeholder:text-ink-muted "+(contextualSearch?"focus:border-violet-300/60 focus:ring-2 focus:ring-violet-300/15 ":"focus:border-ice/50 focus:ring-2 focus:ring-ice/15 ")+(reserveTrailing?"pr-12":"pr-3")}/>
 </span>;
}
