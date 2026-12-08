"use client";
import {useEffect,useMemo,useState} from "react";
import {useRouter} from "next/navigation";
import {Bell,BellRing,BellOff,Check,CheckCheck,ChevronRight,ChevronDown,CalendarDays,FlaskConical,Package,FileClock,FileText,Pill,HeartPulse,BrainCircuit,Stethoscope,Inbox,Search,Archive,SlidersHorizontal} from "lucide-react";
import {BottomSheet} from "@/components/ui/BottomSheet";
import {triggerHaptic} from "@/lib/haptics";
import {useLiveQuery} from "dexie-react-hooks";
import {db} from "@/lib/db";
import {MedicationFormatIcon} from "@/components/saude/MedicationFormatIcon";
import {useNotificationInbox} from "@/hooks/useNotificationInbox";
import {communicationState,inboxDisplayTime,isInboxUnread,INBOX_CATEGORIES,type InboxCategory,type InboxCommunication} from "@/lib/notification-inbox/domain";
import {useNotifications} from "@/hooks/useNotifications";
import {useNotificationPreference} from "@/hooks/useNotificationPreference";
const labels:Record<InboxCategory,string>={doses:"Rotina",consultas:"Consultas",exames:"Exames",retiradas:"Retiradas",renovacoes:"Renovações",documentos:"Documentos",lembretes_saude:"Lembretes de saúde",insights:"Brain"};
const icons={doses:Pill,consultas:Stethoscope,exames:FlaskConical,retiradas:Package,renovacoes:FileClock,documentos:FileText,lembretes_saude:HeartPulse,insights:BrainCircuit};
const tones:Record<InboxCategory,string>={doses:"text-ice",consultas:"text-sky-300",exames:"text-sky-300",retiradas:"text-emerald-300",renovacoes:"text-amber-300",documentos:"text-violet-300",lembretes_saude:"text-ice",insights:"text-violet-300"};
const statusLabels={entrega_confirmada:"Entrega confirmada pelo aplicativo",entrega_desconhecida:"Entrega não confirmada",agendada:"Agendada",produzida:"Comunicação produzida",criada:"Criada",cancelada:"Agendamento cancelado"};
const normalized=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
const localDay=(s:string)=>new Date(s).toLocaleDateString("sv-SE");
const time=(s:string)=>new Date(s).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
const dateHeading=(value:string,now:number)=>{const today=localDay(new Date(now).toISOString()),prev=new Date(now);prev.setDate(prev.getDate()-1);return value===today?"Hoje":value===localDay(prev.toISOString())?"Ontem":value.split("-").reverse().join("/");};
function destinationLabel(r:InboxCommunication){switch(r.destination.kind){case "exam_session":case "exame":case "cirurgia":case "consulta":return "Ver compromisso";case "brain":return "Abrir análise";case "medicamento":return "Consultar medicamento";case "documento":return "Consultar documento";case "retirada":return "Ver retirada";case "renovacao":return "Consultar planejamento";case "checkin":case "lembrete":return "Abrir lembrete";default:return "Abrir rotina";}}
function Empty({history=false,onHistory}:{history?:boolean;onHistory?:()=>void}){
 return <div className="rounded-[22px] border border-surface-border bg-surface p-6 text-center"><Bell size={29} className="mx-auto mb-3 text-ice"/><h2 className="font-display text-lg font-semibold">{history?"Nenhuma comunicação encontrada":"Nenhuma notificação nova"}</h2><p className="mt-2 text-xs leading-relaxed text-ink-muted">{history?"Confira os filtros ou aguarde comunicações produzidas. O VAULT não cria histórico retroativo.":"As próximas comunicações aparecerão aqui."}</p>{onHistory&&<button type="button" className="mt-4 min-h-11 w-full border-t border-surface-border pt-3 text-sm font-semibold text-ice" onClick={onHistory}>Consultar histórico</button>}</div>;
}
function CommunicationCard({row,compact,onOpen,onDismiss,onRead,now}:{row:InboxCommunication;compact?:boolean;onOpen:()=>void;onDismiss?:()=>void;onRead?:()=>void;now:number}){
 const Icon=icons[row.category],tone=tones[row.category],unread=isInboxUnread(row),state=communicationState(row,now);
 const identity=useLiveQuery(async()=>{if(row.destination.kind!=="medicamento")return null;const med=await db.medicamentos.get(row.destination.id);return med?.user_id===row.user_id&&med.person_id===row.person_id?{id:row.id,format:med.formato,colors:med.cores}:null;},[row.id,row.user_id,row.person_id,row.destination.kind,row.destination.id]);
 return <article className={`overflow-hidden rounded-[19px] border ${unread?"vault-cn02-unread":"border-surface-border bg-surface"}`} data-inbox-record={row.id}>
 <button type="button" onClick={onOpen} className="flex min-h-11 w-full items-start gap-3 p-3.5 text-left focus-visible:outline focus-visible:outline-ice">
  <span className={`grid size-10 shrink-0 place-items-center rounded-xl vault-cn02-icon ${tone}`}>{identity?.id===row.id?<MedicationFormatIcon formato={identity.format} cores={identity.colors} size={23}/>:<Icon size={20}/>}</span>
  <span className="min-w-0 flex-1">
   <span className="flex items-start justify-between gap-2"><span className={`min-w-0 break-words text-[11px] font-medium vault-cn02-accent ${tone}`}>{labels[row.category]}</span><span className="flex shrink-0 items-center gap-1.5 text-[11px] text-ink-muted">{dateHeading(localDay(inboxDisplayTime(row)),now)==="Hoje"?time(inboxDisplayTime(row)):dateHeading(localDay(inboxDisplayTime(row)),now)}{unread&&<span aria-label="Não lida" className="size-2.5 rounded-full bg-ice"/>}</span></span>
   <span className="mt-1 block break-words text-sm font-semibold text-ink-primary">{row.title}</span>
   {!!row.body&&<span className={`mt-1 block break-words text-xs leading-relaxed text-ink-muted ${compact?"line-clamp-2":""}`}>{row.body}</span>}

  </span>
 </button>
 {!compact&&<details className="border-t border-surface-border/50 px-3.5"><summary className="min-h-9 cursor-pointer py-2 text-[11px] text-ink-muted">Informações da comunicação</summary><p className="pb-2 text-xs text-ink-muted">{statusLabels[state]}{row.dismissed_at?" · Dispensada":row.read_at?" · Lida":row.viewed_at?" · Visualizada":""}</p></details>}
 {!compact&&<div className="flex items-center border-t border-surface-border/70 px-3.5"><button type="button" onClick={onOpen} className={`flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 text-left text-xs font-medium ${tone}`}><span className="break-words">{destinationLabel(row)}</span><ChevronRight size={17} className="shrink-0"/></button>{unread&&onRead&&<button type="button" aria-label="Marcar como lida" title="Marcar como lida" onClick={onRead} className="grid size-11 shrink-0 place-items-center text-ice"><Check size={17}/></button>}{onDismiss&&!row.dismissed_at&&<button type="button" aria-label="Dispensar comunicação" title="Dispensar comunicação" className="ml-2 grid size-11 shrink-0 place-items-center text-ink-muted" onClick={onDismiss}><Archive size={16}/></button>}</div>}
 </article>;
}
export function NotificationQuickMenu(){
 const data=useNotificationInbox(),router=useRouter(),[open,setOpen]=useState(false);
 useEffect(()=>setOpen(false),[data.scope]);
 const navigate=()=>{setOpen(false);router.push("/saude/notificacoes?return_to=%2F");};
 const recent=data.unread.slice(0,3);
 return <>
 <button type="button" onClick={()=>{triggerHaptic("light");setOpen(true);}} aria-label={`Notificações, ${data.unread.length} não lidas`} className="flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[15px] border border-ice/35 bg-ice/[.09] px-2.5 text-ice active:scale-95"><Bell size={19}/>{data.unread.length>0&&<span className="grid min-h-[20px] min-w-[20px] place-items-center rounded-full bg-ice px-1 text-[9px] font-bold tabular-nums text-void">{data.unread.length>99?"99+":data.unread.length}</span>}</button>
 <BottomSheet isOpen={open} onClose={()=>setOpen(false)} title="Notificações" titleIcon={<BellRing size={25}/>} subtitle={<>{data.unread.length} não {data.unread.length===1?"lida":"lidas"}</>} footer={<div className="space-y-2">{data.unread.length>=3&&!data.loading&&!data.unavailable&&<button type="button" onClick={()=>{triggerHaptic("light");void data.mark(data.unread.map(r=>r.id));}} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-ink-muted/60 text-sm text-ink-secondary disabled:opacity-40"><CheckCheck size={18}/>Marcar todas como lidas</button>}<button type="button" onClick={navigate} className="flex min-h-12 w-full items-center gap-2 rounded-xl bg-ice px-4 text-sm font-semibold text-void"><Inbox size={19}/><span className="flex-1 text-left">Abrir Central completa</span><ChevronRight size={17}/></button></div>}>
 {data.loading?<p className="py-6 text-center text-sm text-ink-muted">Carregando comunicações…</p>:data.unavailable?<p role="status" className="rounded-xl border border-amber-300/25 bg-surface p-3 text-xs text-amber-200">Histórico parcialmente indisponível neste momento.</p>:!recent.length?<Empty onHistory={navigate}/>:null}
 <div className="space-y-2">{recent.map(row=><CommunicationCard key={row.id} row={row} compact now={data.now} onOpen={()=>{triggerHaptic("light");void data.open(row).then(ok=>{if(ok)setOpen(false);});}}/>)}</div>
 </BottomSheet></>;
}
export function NotificationInboxExperience(){
 const data=useNotificationInbox(),router=useRouter(),{isEnabled}=useNotificationPreference(),permission=useNotifications();
 const [search,setSearch]=useState(""),[tab,setTab]=useState<"all"|"unread"|"brain"|"history">("all"),[category,setCategory]=useState<InboxCategory|"all">("all"),[filterOpen,setFilterOpen]=useState(false);
 useEffect(()=>{setSearch("");setTab("all");setCategory("all");setFilterOpen(false);},[data.scope]);
 const groups=useMemo(()=>{
  const q=normalized(search.trim()),map=new Map<string,InboxCommunication[]>();
  for(const row of data.rows){if(tab!=="history"&&(row.dismissed_at||row.cancelled_at)||tab==="unread"&&!isInboxUnread(row)||tab==="brain"&&row.category!=="insights"||category!=="all"&&row.category!==category||q&&!normalized(row.title+" "+row.body+" "+labels[row.category]).includes(q))continue;
   const key=localDay(inboxDisplayTime(row));map.set(key,[...(map.get(key)??[]),row]);
  }
  return [...map.entries()];
 },[data.rows,search,tab,category]);
 const displayedUnread=groups.flatMap(([,rows])=>rows.filter(isInboxUnread));
 const displayedRead=groups.flatMap(([,rows])=>rows.filter(r=>r.read_at&&!r.dismissed_at&&!r.cancelled_at));
 const prefs=()=>router.push("/saude/lembretes?view=preferences&return_to=%2Fsaude%2Fnotificacoes");
 return <div className="mx-auto max-w-xl space-y-4">
 <label className="flex min-h-12 items-center gap-3 rounded-2xl border border-surface-border bg-surface px-3"><Search size={20} className="shrink-0 text-ink-muted"/><input aria-label="Pesquisar notificações" value={search} onChange={e=>setSearch(e.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-ink-muted" placeholder="Pesquisar notificações"/></label>
 <div className="flex flex-wrap gap-2" role="group" aria-label="Estado de leitura">{([["all","Todas"],["unread",`Não lidas (${data.unread.length})`],["brain","Brain"],["history","Histórico"]] as const).map(([value,label])=><button type="button" key={value} aria-pressed={tab===value} onClick={()=>{triggerHaptic("light");setTab(value);setCategory("all");}} className={`min-h-11 rounded-full border px-4 text-sm ${tab===value?"border-transparent bg-white/15 text-ink-primary":"border-transparent text-ink-muted"}`}>{label}</button>)}</div>
 <div className="flex flex-wrap items-center gap-2"><button type="button" onClick={()=>setFilterOpen(true)} className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-full border border-ink-muted/50 px-3 text-left text-xs"><span className="break-words">{category==="all"?"Todas as categorias":labels[category]}</span><ChevronDown size={17} className="shrink-0 text-ink-muted"/></button>{tab!=="history"&&!data.loading&&!data.unavailable&&displayedUnread.length>=3&&<button type="button" onClick={()=>{triggerHaptic("light");void data.mark(displayedUnread.map(r=>r.id));}} className="flex min-h-11 shrink-0 items-center gap-1.5 px-2 text-xs text-ink-secondary disabled:opacity-40"><CheckCheck size={19}/>{category==="all"&&!search.trim()?"Ler todas":"Ler selecionadas"}</button>}</div>
 {tab!=="history"&&!data.loading&&!data.unavailable&&displayedRead.length>1&&<button type="button" className="flex min-h-11 items-center gap-2 text-xs text-ink-secondary" onClick={()=>{triggerHaptic("light");void data.mark(displayedRead.map(r=>r.id),"dismiss");}}><Archive size={16}/>Limpar lidas da visualização</button>}
 {data.unavailable&&<p role="status" className="rounded-xl border border-amber-300/25 bg-surface p-3 text-xs text-amber-200">O histórico pode estar incompleto ou indisponível. Nenhuma entrega foi presumida.</p>}
 {data.loading?<p className="py-8 text-center text-sm text-ink-muted">Carregando comunicações…</p>:groups.length?groups.map(([date,rows])=><section key={date} className="space-y-2"><h2 className="text-xs font-medium text-ink-muted">{dateHeading(date,data.now)}</h2>{rows.map(row=><CommunicationCard key={row.id} row={row} now={data.now} onOpen={()=>{triggerHaptic("light");void data.open(row);}} onRead={()=>{triggerHaptic("light");void data.mark([row.id]);}} onDismiss={()=>{triggerHaptic("light");void data.mark([row.id],"dismiss");}}/>)}</section>):<Empty history={tab==="history"||!!(search||category!=="all")} onHistory={tab!=="history"?()=>setTab("history"):undefined}/>}
 {(!isEnabled||!permission.isLoading&&!permission.permissionGranted)&&<section className="rounded-[20px] border border-amber-300/20 bg-surface p-4"><div className="flex items-start gap-3"><BellOff size={22} className="shrink-0 text-amber-300"/><div><h2 className="text-sm font-semibold">Avisos no dispositivo desativados</h2><p className="mt-1 text-xs text-ink-muted">Você ainda pode consultar suas comunicações internas.</p></div></div><button type="button" onClick={prefs} className="mt-3 min-h-11 w-full rounded-xl border border-surface-border text-xs font-semibold">Configurar permissões</button></section>}
 <button type="button" onClick={prefs} className="flex min-h-14 w-full items-center gap-3 rounded-[20px] border border-surface-border bg-surface px-4 text-left"><SlidersHorizontal size={20} className="shrink-0 text-ink-muted"/><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Preferências de notificações</span><span className="mt-1 block text-xs text-ink-muted">Categorias, horários e permissões</span></span><ChevronRight size={17}/></button>
 <p className="text-[11px] leading-relaxed text-ink-muted">Histórico de comunicações do VAULT, não uma avaliação clínica. Aviso agendado não comprova entrega. A ausência de notificações não indica ausência de pendências.</p>
 <BottomSheet isOpen={filterOpen} onClose={()=>setFilterOpen(false)} title="Categorias"><div className="space-y-1">{(["all",...INBOX_CATEGORIES] as const).map(value=><button type="button" key={value} aria-pressed={category===value} onClick={()=>{setCategory(value);setFilterOpen(false);triggerHaptic("light");}} className={`flex min-h-11 w-full items-center justify-between rounded-xl border px-3 text-left text-sm ${category===value?"border-ice/35 bg-ice/10 text-ice":"border-surface-border text-ink-primary"}`}>{value==="all"?"Todas as categorias":labels[value]}{category===value&&<CheckCheck size={17}/>}</button>)}</div></BottomSheet>
 </div>;
}
