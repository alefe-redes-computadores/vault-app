"use client";
import {useState} from "react";
import {Check, RotateCcw} from "lucide-react";
import {BottomSheet} from "@/components/ui/BottomSheet";
import {HOME_DEFAULT, HOME_SHORTCUTS, clearHomeUse, type HomeContextChoice, type HomeShortcut, type HomeMode} from "@/lib/home/context-preferences";
import {settingsRepository} from "@/lib/repositories/settings";
import {useToast} from "@/components/ToastProvider";
const MODES:{id:HomeMode;title:string;detail:string}[]=[
  {id:"auto",title:"Automático",detail:"O contexto e o uso recente orientam os acessos."},
  {id:"hybrid",title:"Híbrido",detail:"O primeiro acesso fica fixo; o segundo acompanha o contexto."},
  {id:"fixed",title:"Fixado",detail:"Os dois acessos ficam como você escolher."}
];
export function HomeShortcutPreferences({userId,personId,choice,onClose}:{userId:string;personId:string;choice:HomeContextChoice;onClose:()=>void}){
  const {showSuccess,showError}=useToast();
  const [draft,setDraft]=useState<HomeContextChoice>({...choice});
  const [saving,setSaving]=useState(false);
  const [message,setMessage]=useState("");
  const choose=(slot:"primary"|"secondary",key:HomeShortcut)=>setDraft(old=>{
    const other=slot==="primary"?"secondary":"primary";
    return old[other]===key?{...old,[slot]:key,[other]:old[slot]}:{...old,[slot]:key};
  });
  const save=async()=>{
    if(saving)return;setSaving(true);setMessage("");
    try{await settingsRepository.setHomeContextPreference(userId,personId,draft);showSuccess("Preferências salvas neste dispositivo.");onClose();}
    catch{setMessage("Não foi possível salvar agora. Suas escolhas foram mantidas para tentar novamente.");}
    finally{setSaving(false)}
  };
  return <BottomSheet isOpen onClose={onClose} dismissible={!saving} title="Personalizar acessos" footer={<button type="button" disabled={saving} onClick={()=>void save()} className="min-h-12 w-full rounded-xl bg-ice/15 px-4 text-sm font-semibold text-ice disabled:opacity-50 focus-visible:outline focus-visible:outline-2">{saving?"Salvando…":"Salvar preferências"}</button>}>
    <div className="min-w-0 space-y-3">
      <p className="text-xs leading-relaxed text-ink-muted">Seus acessos são separados por pessoa. Doses, alertas necessários e demais áreas continuam disponíveis em todos os modos.</p>
      <div role="group" aria-label="Modo de organização" className="space-y-2">{MODES.map(m=><button type="button" disabled={saving} key={m.id} aria-pressed={draft.mode===m.id} onClick={()=>setDraft(v=>({...v,mode:m.id}))} className={`flex min-h-14 w-full items-center gap-2 rounded-xl border p-3 text-left focus-visible:outline focus-visible:outline-2 ${draft.mode===m.id?"border-ice/40 bg-ice/10":"border-surface-border bg-surface"}`}><span className="min-w-0 flex-1"><strong className="block text-sm text-ink-primary">{m.title}</strong><span className="block text-xs text-ink-muted">{m.detail}</span></span>{draft.mode===m.id&&<Check size={18} className="shrink-0 text-ice"/>}</button>)}</div>
      {draft.mode!=="auto"&&(["primary","secondary"] as const).map(slot=><div key={slot} role="group" aria-label={slot==="primary"?"Acesso principal":"Acesso secundário"} className="space-y-2"><h3 className="text-xs font-semibold text-ink-primary">{slot==="primary"?"Acesso principal":"Acesso secundário"}</h3><div className="grid grid-cols-2 gap-2">{(Object.keys(HOME_SHORTCUTS) as HomeShortcut[]).map(key=><button type="button" key={key} disabled={saving} aria-pressed={draft[slot]===key} onClick={()=>choose(slot,key)} className={`min-h-11 min-w-0 rounded-xl border px-2 py-2 text-xs focus-visible:outline focus-visible:outline-2 ${draft[slot]===key?"border-ice/40 bg-ice/10 text-ice":"border-surface-border text-ink-secondary"}`}>{HOME_SHORTCUTS[key].label}</button>)}</div></div>)}
      <div className="space-y-2 border-t border-surface-border pt-3"><p className="text-xs text-ink-muted">O aprendizado combina dias recentes de acesso neste dispositivo com ações já registradas, como reagendamentos e recebimentos. Não cria histórico de sintomas, diagnósticos ou conteúdo clínico.</p>
      <button type="button" disabled={saving} onClick={()=>{if(clearHomeUse(userId,personId))showSuccess("Aprendizado de acessos reiniciado.");else showError("Não foi possível reiniciar o aprendizado.");}} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-surface-border px-3 text-left text-xs text-ink-secondary"><RotateCcw size={15}/>Limpar aprendizado de acessos</button>
      <button type="button" disabled={saving} onClick={()=>setDraft({...HOME_DEFAULT})} className="min-h-11 w-full text-left text-xs font-semibold text-ice">Restaurar organização padrão</button></div>
      {message&&<p role="alert" className="rounded-xl border border-amber-300/25 p-3 text-xs text-amber-200">{message}</p>}
    </div>
  </BottomSheet>
}
