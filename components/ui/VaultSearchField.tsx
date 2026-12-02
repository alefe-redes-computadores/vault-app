"use client";
import {Search} from "lucide-react";
import type {InputHTMLAttributes,Ref} from "react";
/** The original VAULT Brain command search, shared without its domain/voice logic. */
export function VaultSearchField({inputRef,reserveTrailing=false,containerClassName="",...props}:Omit<InputHTMLAttributes<HTMLInputElement>,"type"|"className"|"ref">&{inputRef?:Ref<HTMLInputElement>;reserveTrailing?:boolean;containerClassName?:string}){
 return <span data-vault-search-field="brain" className={"relative block min-w-0 flex-1 "+containerClassName}>
  <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-violet-200" aria-hidden="true"/>
  <input {...props} ref={inputRef} type="search" autoComplete="off" autoCorrect="off" spellCheck={false}
   className={"h-12 w-full rounded-2xl border border-surface-border/70 bg-surface pl-10 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-violet-300/60 focus:ring-2 focus:ring-violet-300/15 "+(reserveTrailing?"pr-12":"pr-3")}/>
 </span>;
}
