'use client';
import {Loader2,ShieldAlert,X} from 'lucide-react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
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
  return onClose?<div role="dialog" aria-modal="true" aria-label="Preparando registro" className="fixed inset-0 z-[100] flex items-end justify-center overscroll-none bg-void/70 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-sm">{progress}</div>:<main className="flex min-h-[40vh] items-start justify-center bg-void px-4 pt-8">{progress}</main>;
 }
 const title=unavailable?'Conferência temporariamente indisponível':'Novos registros temporariamente indisponíveis';
 const content=<div className="w-full max-w-md rounded-3xl border border-surface-border bg-surface p-5 text-ink-primary shadow-xl" aria-busy={checking}>
  <div className="flex items-start gap-3"><ShieldAlert className="mt-1 shrink-0 text-amber-300" size={23} aria-hidden="true"/><div className="min-w-0 flex-1" role={checking?'status':'alert'}><h2 className="text-base font-semibold">{title}</h2><p className="mt-2 text-sm leading-relaxed text-ink-muted">{unavailable?'A conferência não pôde ser concluída. Isso não confirma um conflito clínico. Seus registros e a fila estão preservados; nenhuma gravação será liberada sem validação.':'Precisamos conferir a autorização deste aparelho ou os envios pendentes antes de salvar novas informações. Nenhuma restauração foi executada.'}</p></div>{onClose&&<button type="button" aria-label="Fechar" onClick={onClose} className="grid min-h-11 min-w-11 place-items-center rounded-xl text-ink-muted"><X size={18}/></button>}</div>
  {unavailable&&!checking&&<button type="button" className="mt-4 flex min-h-11 w-full items-center justify-center rounded-2xl bg-ice px-4 text-sm font-semibold text-void" onClick={()=>window.dispatchEvent(new Event('vault:macro02-device'))}>Tentar novamente</button>}
  {!checking&&!unavailable&&<Link href={returnTo?withReturnTarget('/recuperacao',returnTo):'/recuperacao'} className="mt-4 flex min-h-11 items-center justify-center rounded-2xl border border-surface-border bg-void px-4 text-sm font-semibold text-ice" onClick={onClose}>Resolver acesso</Link>}
 </div>;
 return onClose?<div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[100] flex items-center justify-center overscroll-none bg-void/80 p-4 backdrop-blur-sm">{content}</div>:<main className="flex min-h-screen items-start justify-center bg-void px-4 pb-32 pt-8">{content}</main>;
}

// Same read-only hold and authorized destinations as before. Use the app router
// instead of document navigation: Android static exports use directory routes.
// No clinical authority, queue processing, or new write is implied by a tap.
export function Macro02TodayAuthorityHoldR5({returnTo,children}:{returnTo:string;children?:React.ReactNode}){
 const router=useRouter();
 const open=(href:string)=>router.push(withReturnTarget(href,returnTo));
 return <main className="min-h-screen bg-void px-4 pb-32 pt-6 text-ink-primary"><h1 className="mb-4 text-2xl font-bold">Hoje</h1><section role="status" className="rounded-2xl border border-amber-400/25 bg-amber-400/5 p-4"><h2 className="text-sm font-semibold text-amber-200">Novos registros temporariamente indisponíveis</h2><p className="mt-2 text-xs text-ink-muted">As consultas e o histórico continuam disponíveis. Se o acesso não voltar ao conectar, confira os envios pendentes.</p><button type="button" onClick={()=>open('/recuperacao')} className="mt-3 flex min-h-11 items-center text-sm font-semibold text-amber-300">Resolver acesso</button></section>{children}<section aria-label="Consultas disponíveis" className="mt-4 space-y-3">{[{href:'/saude/consultas',title:'Consultas',detail:'Consultar compromissos existentes'},{href:'/saude/registros',title:'Registros',detail:'Consultar histórico disponível'},{href:'/documentos',title:'Documentos',detail:'Consultar documentos salvos'}].map(item=><button type="button" key={item.href} onClick={()=>open(item.href)} className="block w-full rounded-2xl border border-surface-border bg-surface p-4 text-left"><strong className="text-sm">{item.title}</strong><p className="mt-1 text-xs text-ink-muted">{item.detail}</p></button>)}</section></main>;
}
export function Macro02SessionBannerR5(){
 return <div role="status" className="mx-4 mt-2 flex items-center gap-2 rounded-xl border border-surface-border bg-surface p-3 text-xs text-ink-muted"><span className="flex-1">Sessão em conferência. Exibindo dados locais preservados.</span><button type="button" className="min-h-11 font-semibold text-ice" onClick={()=>window.dispatchEvent(new Event('vault:macro02-device'))}>Conferir novamente</button></div>;
}
