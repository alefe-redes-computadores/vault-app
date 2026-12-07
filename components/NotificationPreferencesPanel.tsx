"use client";

import type {ReactNode} from "react";
import { useEffect, useState } from "react";
import { Bell, BellOff, BrainCircuit, CalendarClock, FlaskConical, HeartPulse, FileText, Package, Pill, Stethoscope } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { triggerHaptic } from "@/lib/haptics";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  getVaultNotificationPreferences,
  getVaultBrainNotificationPresentation,
  getVaultExamNotificationPresentation,
  setVaultExamNotificationPresentation,
  setVaultBrainNotificationPresentation,
  type VaultBrainNotificationPresentation,
  setAllVaultNotificationCategories,
  setVaultNotificationCategoryEnabled,
  VAULT_NOTIFICATION_PREFERENCES_EVENT,
  type VaultNotificationCategory,
  type VaultNotificationPreferences,
} from "@/lib/notification-preferences";
import {
  isNotificationPreferenceEnabled,
  setNotificationPreferenceEnabled,
} from "@/lib/notifications";

const CATEGORY_TONE:Record<VaultNotificationCategory,string>={doses:"text-ice",consultas:"text-sky-300",exames:"text-blue-300",retiradas:"text-emerald-300",renovacoes:"text-amber-300",documentos:"text-sky-200",lembretes_saude:"text-teal-300",insights:"text-violet-300"};
const OPTIONS: Array<{
  id: VaultNotificationCategory;
  label: string;
  description: string;
  icon: typeof Bell;
}> = [
  { id: "doses", label: "Doses", description: "Horários dos medicamentos de rotina.", icon: Pill },
  { id: "consultas", label: "Consultas", description: "Avisos antes das consultas agendadas.", icon: Stethoscope },
  { id: "exames", label: "Exames", description: "Avisos de exames com data e horário.", icon: FlaskConical },
  { id: "retiradas", label: "Retiradas", description: "Retiradas programadas de medicamentos.", icon: Package },
  { id: "renovacoes", label: "Renovações", description: "Planejamento de renovação de medicamentos.", icon: CalendarClock },
  { id: "documentos", label: "Documentos", description: "Vencimentos relevantes de documentos.", icon: FileText },
  { id: "lembretes_saude", label: "Lembretes de saúde", description: "Hidratação, medições, sintomas e lembretes criados por você.", icon: HeartPulse },
  { id: "insights", label: "VAULT Brain", description: "Sinais importantes ou críticos selecionados pelo cérebro do Vault.", icon: BrainCircuit },
];

export function NotificationPreferencesPanel({timing,devicePermissions}:{timing?:ReactNode;devicePermissions?:ReactNode}={}) {
  const {user} = useAuth();
  const {activePersonId} = useActivePersonId();
  const userId = user?.id;
  const scope = JSON.stringify([userId,activePersonId]);
  const [brainMode,setBrainMode] = useState<{scope:string;value:VaultBrainNotificationPresentation}>();

  const [examMode,setExamMode]=useState<{scope:string;value:VaultBrainNotificationPresentation}>();
  const [master, setMaster] = useState(false);
  const [prefs, setPrefs] =
    useState<VaultNotificationPreferences>(DEFAULT_NOTIFICATION_PREFERENCES);

  useEffect(() => {
    const refresh = () => {
      setMaster(isNotificationPreferenceEnabled());
      setPrefs(getVaultNotificationPreferences());
      setBrainMode({scope,value:getVaultBrainNotificationPresentation(userId,activePersonId)});
      setExamMode({scope,value:getVaultExamNotificationPresentation(userId,activePersonId)});
    };
    refresh();
    window.addEventListener(VAULT_NOTIFICATION_PREFERENCES_EVENT, refresh);
    return () =>
      window.removeEventListener(VAULT_NOTIFICATION_PREFERENCES_EVENT, refresh);
  }, [scope,userId,activePersonId]);

  const setMasterPreference = (enabled: boolean) => {
    triggerHaptic("light");
    setNotificationPreferenceEnabled(enabled);
    setMaster(enabled);
    window.dispatchEvent(new CustomEvent("vault:health-reminders-reconcile"));
  };

  return (
    <section className="rounded-3xl border border-surface-border bg-surface p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 gap-3">
          <div className="mt-0.5 rounded-xl border border-ice/20 bg-ice/10 p-2 text-ice">
            {master ? <Bell size={18} /> : <BellOff size={18} />}
          </div>
          <div>
            <p className="text-sm font-semibold text-ink-primary">Notificações no dispositivo</p>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">
              Avisos fora do aplicativo. Desativar os avisos não elimina as comunicações internas da Central.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="Ativar ou desativar notificações do Vault"
          aria-checked={master}
          onClick={() => setMasterPreference(!master)}
          className={`relative h-7 w-12 shrink-0 rounded-full border transition ${
            master ? "border-ice/40 bg-ice" : "border-surface-border bg-void"
          }`}
        >
          <span
            className={`absolute top-1 h-5 w-5 rounded-full transition-all ${master?"bg-void":"bg-ink-primary"} ${
              master ? "left-6" : "left-1"
            }`}
          />
        </button>
      </div>

      <p aria-live="polite" className="mt-3 rounded-xl border border-surface-border/50 bg-void/35 px-3 py-2 text-[11px] text-ink-muted">
        {Object.values(prefs).filter(Boolean).length} de {OPTIONS.length} categorias selecionadas · {master ? "preferência geral ativa" : "preferência geral desativada"}.
      </p>
      {devicePermissions}
      <h3 className="mt-5 text-base font-semibold">Categorias automáticas</h3>
      <div className={`mt-3 divide-y divide-surface-border/60 rounded-2xl border border-surface-border bg-surface ${master ? "" : "opacity-50"}`}>
        {OPTIONS.map((option) => {
          const checked = prefs[option.id];
          const Icon = option.icon;
          return (
            <button
              key={option.id}
              type="button"
              disabled={!master}
              role="switch"
              aria-label={`${option.label}: ${checked ? "ativada" : "desativada"}`}
              aria-checked={checked}
              onClick={() => {triggerHaptic("light");setPrefs(setVaultNotificationCategoryEnabled(option.id, !checked));}}
              className="flex min-h-16 w-full items-center justify-between gap-3 px-3 py-3 text-left disabled:cursor-not-allowed"
            >
              <span className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className={`grid size-9 shrink-0 place-items-center rounded-xl border ${checked ? `border-current/20 bg-surface-raised ${CATEGORY_TONE[option.id]}` : "border-surface-border bg-surface-raised text-ink-muted"}`}><Icon size={17}/></span>
                <span className="min-w-0"><span className="block text-xs font-semibold text-ink-primary">
                  {option.label}
                </span>
                <span className="sr-only">
                  {option.description}
                </span></span>
              </span>
              <span
                aria-hidden="true"
                className={`relative h-6 w-10 shrink-0 rounded-full border ${
                  checked
                    ? "border-ice bg-ice/10"
                    : "border-surface-border bg-surface"
                }`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full transition-all ${checked?"bg-ice":"bg-ink-primary"} ${
                    checked ? "left-5" : "left-1"
                  }`}
                />
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          disabled={!master}
          onClick={() => setPrefs(setAllVaultNotificationCategories(true))}
          className="rounded-xl border border-surface-border px-3 py-2 text-[10px] font-semibold text-ink-muted disabled:opacity-40"
        >
          Ativar todas
        </button>
        <button
          type="button"
          disabled={!master}
          onClick={() => setPrefs(setAllVaultNotificationCategories(false))}
          className="rounded-xl border border-surface-border px-3 py-2 text-[10px] font-semibold text-ink-muted disabled:opacity-40"
        >
          Silenciar categorias
        </button>
      </div>
      {timing}
      {userId && activePersonId && <fieldset className="mt-3 rounded-xl border border-surface-border p-3">
        <legend className="px-1 text-xs font-semibold">Privacidade da comunicação · Brain</legend>
        <div className="grid gap-2">
          {([["discreet","Discreto"],["contextual","Contextual"],["detailed","Detalhado"]] as const).map(([value,label]) => {
            const selected = (brainMode?.scope === scope ? brainMode.value : "discreet") === value;
            return <button type="button" key={value} aria-pressed={selected}
              onClick={()=>setVaultBrainNotificationPresentation(userId,activePersonId,value)}
              className={`flex min-h-12 items-center justify-start gap-3 rounded-xl border border-transparent px-2 text-sm font-medium ${selected ? "text-ink-primary" : "text-ink-muted"}`}><span className={`size-4 shrink-0 rounded-full border ${selected?"border-[5px] border-ink-primary bg-void":"border-surface-border"}`}/><span className="text-left">{label}<span className="block text-[11px] font-normal text-ink-muted">{value==="discreet"?"Sem detalhes clínicos.":value==="contextual"?"Categoria e contexto seguro.":"Informações adicionais autorizadas."}</span></span></button>;
          })}
        </div>
        <p className="mt-2 text-xs text-ink-muted">O modo detalhado pode mostrar informações de saúde nas notificações. Só é usado quando o Android confirma um canal oculto na tela bloqueada. Caso contrário, o Vault usa o modo contextual.</p>
      <div className="mt-3 rounded-xl border border-surface-border bg-void/30 p-3"><p className="text-[10px] uppercase tracking-wider text-ink-muted">Prévia do aviso</p><p className="mt-2 flex items-center gap-2 text-xs font-semibold"><Bell size={16} className="text-ice"/> Lembrete do VAULT</p><p className="mt-1 text-xs text-ink-muted">{brainMode?.scope===scope&&brainMode.value==="detailed"?"Texto detalhado quando o canal privado for confirmado.":brainMode?.scope===scope&&brainMode.value==="contextual"?"Seu acompanhamento foi atualizado.":"Abra o aplicativo para conferir."}</p></div><p className="mt-3 text-xs font-semibold">Privacidade na tela bloqueada</p><p className="mt-1 text-xs text-ink-muted">A exposição depende das configurações de canais do Android. Avisos detalhados do Brain exigem canal oculto verificado; a Central não altera essa proteção.</p></fieldset>}
      {userId&&activePersonId&&<fieldset className="mt-3 rounded-xl border border-surface-border p-3"><legend className="px-1 text-xs font-semibold">Privacidade da comunicação · Exames</legend><p className="mb-3 text-xs text-ink-muted">Escolha separadamente. O modo detalhado usa somente o preparo informado e o horário cadastrado, em canal oculto confirmado no Android.</p><div className="grid gap-2">{([["discreet","Discreto"],["contextual","Contextual"],["detailed","Detalhado"]] as const).map(([value,label])=>{const selected=(examMode?.scope===scope?examMode.value:"discreet")===value;return <button type="button" key={value} aria-label={"Exames · "+label} aria-pressed={selected} onClick={()=>{triggerHaptic("light");setVaultExamNotificationPresentation(userId,activePersonId,value);}} className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 text-left text-sm font-semibold ${selected?"border-ice/40 bg-ice/10 text-ice":"border-surface-border text-ink-primary"}`}><span className={`size-4 shrink-0 rounded-full border ${selected?"border-[5px] border-ink-primary bg-void":"border-surface-border"}`}/>{label}</button>;})}</div><div className="mt-3 rounded-xl bg-void/30 p-3 text-xs text-ink-muted">{examMode?.scope===scope&&examMode.value==="detailed"?"Prévia: Horário previsto para iniciar o preparo · Confira a orientação registrada.":examMode?.scope===scope&&examMode.value==="contextual"?"Prévia: Exames · Confira seu compromisso.":"Prévia: Lembrete do VAULT · Abra o aplicativo para conferir."}</div></fieldset>}
    </section>
  );
}
