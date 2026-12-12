'use client';
import {Loader2,ShieldAlert,X} from 'lucide-react';
import Link from 'next/link';
import {withReturnTarget} from '@/lib/navigation/return-context';
export function Macro02AuthorityHoldR5({onClose,checking=false,unavailable=false,returnTo}:{onClose?:()=>void;checking?:boolean;unavailable?:boolean;returnTo?:string}){
 // Routine preparation is neutral and compact. No authority is implied by
 // the loading state, and the user can dismiss it without a write.
 if(checking){
  const progress=<div role="status" aria-live="polite" aria-busy="true" className="flex w-full max-w-sm items-center gap-3 rounded-2xl border border-surface-border bg-surface px-4 py-3 text-ink-primary">
   <Loader2 size={19} aria-hidden="true" className="shrink-0 text-ice motion-safe:animate-spin"/>
   <span className="min-w-0 flex-1 text-sm font-medium">Preparando registro…</span>
   {onClose&&<button type="button" aria-label="Fechar" onClick={onClose} className="grid min-h-11 min-w-11 place-items-center rounded-xl text-ink-muted"><X size={18}/></button>}
  </div>;
  return onClose?<div role="dialog" aria-modal="true" aria-label="Preparando registro" className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{progress}</div>:<main className="flex min-h-[40vh] items-start justify-center bg-void px-4 pt-8">{progress}</main>;
 }
 const title=unavailable?'Conferência temporariamente indisponível':'Novos registros temporariamente indisponíveis';
 const content=<div className="w-full max-w-md rounded-3xl border border-surface-border bg-surface p-5 text-ink-primary shadow-xl" aria-busy={checking}>
  <div className="flex items-start gap-3"><ShieldAlert className="mt-1 shrink-0 text-amber-300" size={23} aria-hidden="true"/><div className="min-w-0 flex-1" role={checking?'status':'alert'}><h2 className="text-base font-semibold">{title}</h2><p className="mt-2 text-sm leading-relaxed text-ink-muted">{unavailable?'A conferência não pôde ser concluída. Isso não confirma um conflito clínico. Seus registros e a fila estão preservados; nenhuma gravação será liberada sem validação.':'Precisamos conferir a autorização deste aparelho ou os envios pendentes antes de salvar novas informações. Nenhuma restauração foi executada.'}</p></div>{onClose&&<button type="button" aria-label="Fechar" onClick={onClose} className="grid min-h-11 min-w-11 place-items-center rounded-xl text-ink-muted"><X size={18}/></button>}</div>
  {unavailable&&!checking&&<button type="button" className="mt-4 flex min-h-11 w-full items-center justify-center rounded-2xl bg-ice px-4 text-sm font-semibold text-void" onClick={()=>window.dispatchEvent(new Event('vault:macro02-device'))}>Tentar novamente</button>}
  {!checking&&!unavailable&&<Link href={returnTo?withReturnTarget('/recuperacao',returnTo):'/recuperacao'} className="mt-4 flex min-h-11 items-center justify-center rounded-2xl border border-surface-border bg-void px-4 text-sm font-semibold text-ice" onClick={onClose}>Resolver acesso</Link>}
 </div>;
 return onClose?<div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">{content}</div>:<main className="flex min-h-screen items-start justify-center bg-void px-4 pb-32 pt-8">{content}</main>;
}
