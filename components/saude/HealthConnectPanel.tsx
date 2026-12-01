"use client";
import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, Link2, RefreshCw, ShieldCheck, Unplug } from "lucide-react";
import { db } from "@/lib/db";
import { CONNECT_METRICS, type ConnectStatus } from "@/lib/health-connect/types";
import { connectStatus, healthConnectBridge } from "@/lib/health-connect/bridge";
import { saveConnectConnection, disconnectHealthConnect, minimizeStoredConnectReviews, resolveConnectOverlap, type ConnectReviewLab } from "@/lib/repositories/healthConnect";
import {canSeparateConnectOverlap} from "@/lib/health-connect/import-overlap";
import { syncHealthConnect } from "@/lib/health-connect/sync";
import { METRICS, type HealthMetric, type HealthDevice } from "@/lib/health-profile/types";
import { useAuth } from "@/hooks/useAuth";
import { useHapticFeedback } from "@/lib/haptics";
import { HealthMetricIcon, HealthDeviceIcon, METRIC_TONES } from "./HealthDeviceIcon";
import { HealthRelationPicker } from "./HealthRelationPicker";
import { HealthConnectEvidenceM100 } from "./HealthConnectEvidenceM100";
import { HealthConnectCoverageM101 } from "./HealthConnectCoverageM101";
export function HealthConnectPanel({ personId, personName, devices, reviewLab }: { personId:string; personName:string; devices:HealthDevice[]; reviewLab?:ConnectReviewLab }) {
  const { user } = useAuth(), { trigger } = useHapticFeedback();
  const connectionCandidate = useLiveQuery(() => user?.id ? db.health_connect_connections.get(user.id) : undefined,[user?.id]);
  const connection=connectionCandidate?.user_id===user?.id?connectionCandidate:undefined;
  const [status,setStatus] = useState<ConnectStatus | null>(null), [expanded,setExpanded] = useState(false), [types,setTypes] = useState<HealthMetric[]>(["sono","caminhada"]), [deviceIds,setDeviceIds] = useState<Partial<Record<HealthMetric,string>>>({}), [auto,setAuto] = useState(true), [confirmed,setConfirmed] = useState(false), [busy,setBusy] = useState(false), [message,setMessage] = useState<string | null>(null), [failure,setFailure] = useState<string | null>(null);
  const lock = useRef(false), mounted = useRef(true);
  const scopeKey=JSON.stringify([user?.id,personId]);
  const currentScope=useRef(scopeKey);currentScope.current=scopeKey;
  useEffect(()=>{setConfirmed(false);setExpanded(false);setMessage(null);setFailure(null);},[scopeKey]);
  // M101: permissão do Android pode mudar fora do VAULT. Revalidar ao retornar.
  useEffect(() => {
    mounted.current = true;
    let alive = true;
    let inFlight = false;
    const refreshStatus = async () => {
      if (!alive || inFlight) return;
      inFlight = true;
      try { const next = await connectStatus(); if (alive) setStatus(next); }
      catch { if (alive) setFailure("Não foi possível verificar as permissões Health Connect."); }
      finally { inFlight = false; }
    };
    const onReturn = () => { if (document.visibilityState === "visible") void refreshStatus(); };
    void refreshStatus();
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    return () => {
      alive = false; mounted.current = false;
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, []);
  useEffect(() => {
    if (!user?.id || !personId) return;
    const activeScope = scopeKey;
    void minimizeStoredConnectReviews(personId).catch(() => {
      if (mounted.current && currentScope.current === activeScope) setFailure("Não foi possível revisar os dados locais do Health Connect.");
    });
  }, [user?.id, personId, scopeKey]);
  const linked = !!user?.id&&connection?.person_id === personId;
  const pendingCandidates=useLiveQuery(async()=>user?.id?(await db.health_connect_imports.where("user_id").equals(user.id).toArray()).filter(r=>r.person_id===personId&&(r.review?.state==="pending"||r.review?.state==="source_conflict")):[],[user?.id,personId])??[];
  const pendingReviews=pendingCandidates.filter(r=>r.user_id===user?.id&&r.person_id===personId);
  const visibleRecords=(useLiveQuery(()=>user?.id?db.registros_saude.where("person_id").equals(personId).toArray():[],[user?.id,personId])??[]).filter(r=>r.user_id===user?.id&&r.person_id===personId);
  const native = status?.availability === "available" && status.scopeBindingVersion===1;
  async function action(task:()=>Promise<void>) {
    if(lock.current)return;const actionScope=scopeKey;lock.current=true;setBusy(true);setFailure(null);setMessage(null);
    try { await task();if(mounted.current&&currentScope.current===actionScope)trigger("success"); }
    catch(e) { if(mounted.current&&currentScope.current===actionScope)setFailure(e instanceof Error ? e.message : "Não foi possível conectar."); }
    finally { lock.current=false;if(mounted.current)setBusy(false); }
  }
  async function readNow() {
    if (!user?.id) throw new Error("Conta não identificada.");
    const result=await syncHealthConnect(user.id,personId,false,reviewLab);if(mounted.current && currentScope.current===scopeKey && result)setMessage(!result.added && !result.updated && !result.duplicate && !result.deleted && !result.invalid && !result.ambiguous && !result.kept ? "Nenhum dado do Samsung Health disponível neste período. Confira o compartilhamento com Health Connect no Samsung Health." : `${result.added} novo(s) · ${result.updated} atualizado(s) · ${result.duplicate} já registrado(s)${result.deleted ? ` · ${result.deleted} excluído(s) preservado(s)` : ""}${result.invalid ? ` · ${result.invalid} ignorado(s)` : ""}${result.ambiguous ? ` · ${result.ambiguous} para revisão` : ""}${result.kept ? ` · ${result.kept} mantido(s) sem importação` : ""}`);
  }
  function edit() {
    if(linked && connection) { setTypes(connection.types);setDeviceIds(connection.device_ids);setAuto(connection.auto_sync); }
    setConfirmed(false);setExpanded(v => !v);trigger("vibrate");
  }
  return <section className="rounded-[24px] border border-emerald-400/15 bg-surface p-4">
    <div className="flex items-center gap-3"><span className="rounded-xl bg-emerald-400/10 p-3 text-emerald-400"><Link2 size={21}/></span><div className="min-w-0 flex-1"><h2 className="text-sm font-semibold">Samsung Health</h2><p className="mt-1 text-[11px] text-ink-muted">Via Health Connect · leitura autorizada</p></div><ShieldCheck size={18} className="text-ink-muted"/></div>
    <HealthConnectEvidenceM100 connection={linked ? connection : undefined} status={status} personId={personId} />
    <HealthConnectCoverageM101 userId={user?.id} personId={personId} connection={linked ? connection : undefined} status={status} />
    {status?.availability === "web" ? <p className="mt-3 text-xs leading-relaxed text-ink-muted">Conecte pelo APK Android. Os registros importados aparecem aqui após a sincronização da sua conta; o registro manual continua disponível.</p> : status?.availability === "apk_update" ? <p className="mt-3 text-xs text-ink-muted">Instale o novo APK Vault para habilitar esta conexão.</p> : status?.availability==="available"&&status.scopeBindingVersion!==1 ? <p role="alert" className="mt-3 text-xs text-amber-300">Atualize o APK para confirmar o vínculo seguro deste aparelho. Seus registros anteriores permanecem disponíveis.</p> : status && !native ? <div className="mt-3 space-y-3"><p className="text-xs text-ink-muted">{status.availability === "update_required" ? "Instale ou atualize o Health Connect no Android." : "Health Connect indisponível neste aparelho ou perfil do Android."}</p>{status.availability === "update_required" && <button type="button" disabled={busy} onClick={() => void action(() => healthConnectBridge.openSettings())} className="rounded-xl border border-surface-border px-3 py-2 text-xs">Abrir Health Connect</button>}</div> : !status ? <p className="mt-3 text-xs text-ink-muted">Verificando conexão…</p> : <>
      <p className="mt-3 text-xs leading-relaxed text-ink-muted">{linked ? `Vinculado a ${personName}. ${connection?.auto_sync ? "Atualização automática ao abrir ou voltar ao Vault, com intervalo mínimo de 10 minutos." : "Sincronização manual."}` : connection ? "Este celular está vinculado a outra pessoa. A importação neste perfil permanece bloqueada." : "Conecte os dados publicados pelo Samsung Health ao histórico desta pessoa."}</p>
      {linked&&pendingReviews.length>0&&<details className="mt-3 rounded-xl border border-amber-400/25 p-3"><summary className="cursor-pointer min-h-11 text-xs font-medium text-amber-200">Possíveis sobreposições · {pendingReviews.length}</summary><p className="mb-2 text-xs text-ink-muted">Não foram somadas ao histórico. Semelhança não prova que sejam a mesma medida.</p>{pendingReviews.map(entry=>{const review=entry.review!;return <article key={entry.id} className="space-y-2 border-t border-surface-border py-3"><p className="break-words text-xs">{METRICS[review.record.type].label} · {new Date(review.record.time).toLocaleString("pt-BR")} · {review.record.value}</p><p className="text-xs text-ink-muted">{review.candidate_ids.length} registro(s) com possível sobreposição. Compare com o histórico antes de decidir.</p>{review.state==="source_conflict"&&!reviewLab?<p role="alert" className="text-xs text-amber-200">A versão anterior não está comprovada neste aparelho. O registro já existente permanece intacto; confira a origem antes de reconciliar.</p>:<>{visibleRecords.flatMap(r=>typeof r.id==="string"&&r.id.trim()&&review.candidate_ids.includes(r.id)&&(!reviewLab||review.candidate_ids.length===1)?[{row:r,id:r.id}]:[]).map(({row:r,id})=><button key={id} type="button" disabled={busy} className="min-h-11 w-full rounded-xl border border-surface-border p-2 text-xs text-left" onClick={()=>void action(async()=>{const result=await resolveConnectOverlap(personId,connection!.revision,entry.id,"keep",id,reviewLab);if(mounted.current&&currentScope.current===scopeKey&&result.kept)setMessage("Registro existente mantido; nenhuma medida foi sobrescrita.");})}>Manter registro existente · {r.data} {r.horario??""} · {r.valor_medicao??r.nome} ({r.source==="health_connect"?"Health Connect":"Registro Vault"})</button>)}{reviewLab&&review.candidate_ids.length!==1&&<p role="status" className="text-xs text-amber-200">Conflito com múltiplos registros: exige revisão individual antes de qualquer decisão.</p>}{entry.canonical_pending&&<p role="status" className="text-xs text-amber-300">Separação aguardando confirmação conjunta; nenhum fato novo foi publicado.</p>}{reviewLab&&!reviewLab.canonical&&<p className="text-xs text-ink-muted">Separação depende da proteção canônica. Nenhum registro será sobrescrito.</p>}{!entry.canonical_pending&&review.state==="pending"&&(!reviewLab||!!reviewLab.canonical)&&canSeparateConnectOverlap(review.record)&&<button type="button" disabled={busy} className="min-h-11 w-full rounded-xl border border-surface-border p-2 text-xs" onClick={()=>void action(async()=>{const result=await resolveConnectOverlap(personId,connection!.revision,entry.id,"distinct",undefined,reviewLab);if(result.staged&&mounted.current&&currentScope.current===scopeKey)setMessage("Decisão enfileirada; aguardando confirmação conjunta.");})}>Confirmo que são medidas distintas</button>}</>}</article>})}</details>}
      {linked && connection?.auto_sync && <p className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-400"><Check size={13}/>Sincronização automática ativa</p>}
      {linked && connection?.last_synced && <p className="mt-2 text-[10px] text-ink-muted">Última leitura concluída: {new Date(connection.last_synced).toLocaleString("pt-BR")}</p>}
      {linked && Boolean(connection?.sync_history?.length) && <details className="mt-3 rounded-xl border border-surface-border px-3 py-2">
        <summary className="cursor-pointer text-[11px] font-medium">Histórico de sincronização · {connection?.sync_history?.length}</summary>
        <ul className="mt-2 space-y-2">
          {connection?.sync_history?.slice(0, 5).map(run => <li key={run.id} className="border-t border-surface-border pt-2 text-[10px] leading-relaxed text-ink-muted">
            <p>{new Date(run.started_at).toLocaleString("pt-BR")} · {run.status === "success" ? "Concluída" : run.status === "error" ? "Falhou" : "Em andamento"}</p>
            {run.status === "success" && <p>{run.added || 0} novo(s) · {run.updated || 0} atualizado(s) · {run.duplicate || 0} já registrado(s) · {run.deleted || 0} preservado(s) · {run.invalid || 0} ignorado(s) · {run.ambiguous || 0} para revisão · {run.kept || 0} mantido(s)</p>}
            {run.status === "error" && <p className="text-amber-300">{run.error}</p>}
          </li>)}
        </ul>
      </details>}
      <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={edit} aria-expanded={expanded} className="rounded-xl border border-surface-border px-3 py-2 text-xs">{linked ? "Configurar conexão" : "Conectar meus dados"}</button>{linked && native && <button type="button" disabled={busy} onClick={() => void action(readNow)} className="flex items-center gap-2 rounded-xl bg-emerald-400/10 px-3 py-2 text-xs text-emerald-400"><RefreshCw size={15} className={busy ? "animate-spin" : ""}/>{busy ? "Lendo…" : "Sincronizar agora"}</button>}</div>
      {expanded && <div className="mt-4 space-y-3 border-t border-surface-border pt-4"><p className="text-xs text-ink-muted">Escolha os tipos. Batimentos são médias diárias; sono representa o intervalo da sessão. Passos são totais diários da origem Samsung, sem atribuir dispositivo e sem preencher dias sem leitura com zero. HRV (RMSSD) é leitura pontual em ms, não batimentos nem diagnóstico. A disponibilidade depende do que o Samsung Health publica.</p>
        {status?.availability === "available" && !status.supported?.includes("hrv_rmssd") && <p className="rounded-xl bg-surface-raised px-3 py-2 text-[11px] text-ink-muted">HRV RMSSD exige o APK atualizado; os indicadores anteriores continuam disponíveis.</p>}
        {CONNECT_METRICS.filter(type => type !== "hrv_rmssd" || Boolean(status?.supported?.includes("hrv_rmssd"))).map(type => <div key={type} className="rounded-2xl border border-surface-border p-3"><button type="button" disabled={busy} aria-pressed={types.includes(type)} onClick={() => {setTypes(v => v.includes(type) ? v.filter(t => t !== type) : [...v,type]);trigger("vibrate");}} className="flex w-full items-center gap-3 text-left text-xs"><span className={METRIC_TONES[type]}><HealthMetricIcon type={type} size={19}/></span><span className="flex-1">{METRICS[type].label}</span><span className={`flex h-5 w-5 items-center justify-center rounded-md border ${types.includes(type) ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-400" : "border-surface-border"}`}>{types.includes(type) && <Check size={14}/>}</span></button>{types.includes(type) && <div className="mt-3"><HealthRelationPicker value={deviceIds[type] || ""} onValueChange={id => setDeviceIds(v => ({...v,[type]:id}))} title={`Aparelho de origem · ${METRICS[type].label}`} disabled={busy} renderIcon={id => {const d=devices.find(d=>d.id===id);return d ? <HealthDeviceIcon kind={d.kind} color={d.color}/> : <Link2 size={18} className="text-ink-muted"/>;}} className="w-full rounded-xl bg-surface-raised px-3 py-2 text-[11px]"><option value="">Samsung Health · sem atribuir aparelho</option>{devices.filter(d=>d.active && d.capabilities.includes(type)).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</HealthRelationPicker></div>}</div>)}
        <p className="text-[10px] leading-relaxed text-ink-muted">Se o Samsung Health combina relógio e anel, deixe sem aparelho. Só atribua um acessório quando souber a origem; o Vault não adivinha qual mediu.</p>
        <button type="button" disabled={busy} aria-pressed={auto} onClick={()=>setAuto(v=>!v)} className="flex w-full items-center gap-2 rounded-xl border border-surface-border p-3 text-left text-xs"><span className={auto ? "text-emerald-400" : "text-ink-muted"}>{auto ? <Check size={16}/> : <RefreshCw size={16}/>}</span>Sincronizar ao abrir o Vault</button>
        <button type="button" disabled={busy} aria-pressed={confirmed} onClick={()=>setConfirmed(v=>!v)} className="flex w-full items-start gap-2 rounded-xl border border-surface-border p-3 text-left text-xs"><ShieldCheck size={18} className={confirmed ? "text-emerald-400" : "text-ink-muted"}/><span>Confirmo que os dados do Samsung Health neste celular pertencem a <strong>{personName}</strong>.</span>{confirmed && <Check size={16} className="shrink-0 text-emerald-400"/>}</button>
        <button type="button" disabled={busy || !confirmed || !types.length} onClick={() => void action(async () => {const requestedScope=scopeKey;const eligibleTypes=types.filter(type=>type!=="hrv_rmssd"||Boolean(status?.supported?.includes("hrv_rmssd")));const next=await healthConnectBridge.requestPermissions({types:eligibleTypes});if(!mounted.current||currentScope.current!==requestedScope)return;setStatus(next);const granted=eligibleTypes.filter(t=>next.granted.includes(t));if(!granted.length)throw new Error("Nenhuma permissão concedida. Você pode continuar registrando manualmente.");await saveConnectConnection({person_id:personId,types:granted,device_ids:deviceIds,auto_sync:auto},confirmed);if(!mounted.current||currentScope.current!==requestedScope)return;setExpanded(false);setMessage("Vínculo salvo. Importando os dados disponíveis…");
await readNow(); })} className="w-full rounded-xl bg-emerald-400/15 p-3 text-xs font-semibold text-emerald-400 disabled:opacity-40">{busy ? "Conectando…" : "Autorizar e salvar vínculo"}</button>
        {connection && <button type="button" disabled={busy} onClick={() => void action(async () => {await disconnectHealthConnect();if(mounted.current&&currentScope.current===scopeKey){setExpanded(false);setMessage("Sincronização pausada neste aparelho. O histórico e as permissões do Android continuam ativos.");} })} className="flex items-center gap-2 px-2 py-2 text-xs text-ink-muted"><Unplug size={15}/>Pausar sincronização neste aparelho</button>}
        <button type="button" disabled={busy} onClick={() => void action(() => healthConnectBridge.openSettings())} className="px-2 py-2 text-xs text-ink-muted">Abrir Health Connect para alterar ou revogar permissões do Android</button>
      </div>}
    </>}
    {busy && <p role="status" className="mt-3 text-[11px] text-ink-muted">Aguarde a leitura; repetir o toque não duplica os registros.</p>}
    {message && <p role="status" className="mt-3 text-xs text-emerald-400">{message}</p>}
    {(failure || (linked && connection?.last_error)) && <p role="alert" className="mt-3 text-xs text-amber-300">{failure || connection?.last_error}</p>}
  </section>;
}
