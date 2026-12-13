"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Loader2, ShieldCheck, XCircle, ArrowRight } from "lucide-react";
import type { PluginListenerHandle } from "@capacitor/core";
import type { VaultApprovedRelease } from "@/lib/updates/release-registry";
import { getVaultUpdateSnapshot } from "@/lib/updates/client";
import { releaseAuthorizationKeyXIX,liveReleaseAuthorizationXIX,verifiedDownloadProgressXIX } from "@/lib/updates/release-authorization-xix";
import {
  getVaultNativeUpdater, nativeMetadataForRelease, type VaultNativeDownloadProgress,
} from "@/lib/updates/native-apk-updater";

type Stage = "idle" | "preparing" | "downloading" | "cancelling" | "verified" | "permission" | "permitted" | "installing" | "opened" | "error";

/** Read-only until explicitly tapped. Native plugin owns integrity, version and signer checks. */
export function VaultNativeUpdateFlow({ release, installedBuild, installedVersion, available }: {
  release: VaultApprovedRelease | null;
  installedBuild: number | null;
  installedVersion?: string;
  available: boolean;
}) {
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const [received, setReceived] = useState(0);
  const [problem, setProblem] = useState("");
  const busy = useRef(false);
  const [working,setWorking]=useState(false);
  const cancelled=useRef(false);
  const receivedHighWater=useRef(0);
  const mounted=useRef(false);
  const metadata = release ? nativeMetadataForRelease(release, installedBuild) : null;
  const native = getVaultNativeUpdater();
  const enabled = Boolean(available && metadata && native);
  const authorizationKey=releaseAuthorizationKeyXIX(release,installedBuild,enabled);
  const currentKey=useRef(authorizationKey);
  currentKey.current=authorizationKey;
  const isCurrent=(key:string|null)=>Boolean(key&&mounted.current&&currentKey.current===key&&liveReleaseAuthorizationXIX(getVaultUpdateSnapshot())===key&&!cancelled.current);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;cancelled.current=true;};},[]);
  useEffect(() => {
    // Never clear a running native operation lock merely because release changed.
    cancelled.current=true;
    setStage("idle");setProgress(0);setReceived(0);setProblem("");
  }, [authorizationKey]);

  // M117: check permission only after returning from Android settings.
  // Missing method on pre-M117 APKs is tolerated; the manual retry remains available.
  useEffect(() => {
    if (stage !== "permission" || !native) return;
    let active = true;
    const check = async () => {
      try {
        const status = await native.checkInstallPermission();
        if (active && status.granted && currentKey.current===authorizationKey && liveReleaseAuthorizationXIX(getVaultUpdateSnapshot())===authorizationKey) setStage("permitted");
      } catch { /* Old APK bridge: continue using manual installation retry. */ }
    };
    const onFocus = () => { void check(); };
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    void check();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [stage, native, authorizationKey]);

  async function download() {
    if (!enabled || !native || !metadata || !authorizationKey || busy.current) return;
    cancelled.current=false;
    if(!isCurrent(authorizationKey))return;
    busy.current = true;setWorking(true);
    let listener:PluginListenerHandle|null=null;
    receivedHighWater.current=0;
    setProblem(""); setStage("preparing"); setProgress(0); setReceived(0);
    try {
      listener = await native.addListener("downloadProgress", (event: VaultNativeDownloadProgress) => {
        if(!isCurrent(authorizationKey))return;
        const actual=verifiedDownloadProgressXIX(metadata,event);
        if(!actual||actual.received<receivedHighWater.current)return;
        receivedHighWater.current=actual.received;
        setProgress(actual.percent);setReceived(actual.received);
      });
      if(!isCurrent(authorizationKey))return;
      setStage("downloading");
      const result = await native.downloadVerified(metadata);
      if (!result.verified || result.build !== metadata.build) throw new Error("O Android não confirmou a integridade do arquivo.");
      // Release revocation, refresh failure, unmount or cancellation cannot open the installer.
      if(!isCurrent(authorizationKey))return;
      setProgress(100); setReceived(metadata.bytes); setStage("verified");
      try {
        if(!isCurrent(authorizationKey))return;
        const opened = await native.installVerified(metadata);
        if(!isCurrent(authorizationKey))return;
        if (opened.permissionRequired) setStage("permission");
        else if (!opened.opened) throw new Error("O Android não abriu o instalador.");
        else setStage("opened");
      } catch (error) {
        if(!isCurrent(authorizationKey))return;
        setStage("verified");
        setProblem("Não foi possível abrir o instalador. Confira novamente para continuar.");
      }
    } catch (err) {
      if(isCurrent(authorizationKey)){setProblem("Falha no download ou na verificação. Confira a conexão e tente novamente.");setStage("error");}
    } finally {
      try{await listener?.remove();}catch{/* Native listener cleanup must not retain the lock. */}
      busy.current=false;
      if(mounted.current){setWorking(false);if(!isCurrent(authorizationKey)&&currentKey.current===authorizationKey){setStage("idle");setProblem("");}}
    }
  }
  async function install() {
    if (!enabled || !native || !metadata || !authorizationKey || busy.current || !["verified","permission","permitted","opened"].includes(stage)) return;
    cancelled.current=false;
    if(!isCurrent(authorizationKey))return;
    busy.current = true;setWorking(true);setProblem("");setStage("installing");
    try {
      const result = await native.installVerified(metadata);
      if(!isCurrent(authorizationKey))return;
      if (result.permissionRequired) { setStage("permission"); return; }
      if (!result.opened) throw new Error("O Android não conseguiu abrir a tela de instalação.");
      setStage("opened");
    } catch (err) {
      if(isCurrent(authorizationKey)){setProblem("O instalador não pôde ser aberto. Tente novamente.");setStage("verified");}
    } finally { busy.current = false;if(mounted.current)setWorking(false); }
  }
  async function permit() {
    if (!enabled || !native || busy.current || stage!=="permission" || !isCurrent(authorizationKey)) return;
    busy.current = true;setWorking(true);
    try { await native.openInstallSettings(); }
    catch (err) { if(isCurrent(authorizationKey))setProblem("Permissão indisponível."); }
    finally { busy.current = false;if(mounted.current)setWorking(false); }
  }
  async function cancel() {
    if (!native || !["preparing","downloading"].includes(stage) || !busy.current || cancelled.current) return;
    cancelled.current=true;
    setStage("cancelling");
    setProblem("");
    try { await native.cancelDownload(); }
    catch { if(mounted.current&&busy.current&&cancelled.current)setProblem("Cancelamento solicitado. Aguarde o encerramento do download."); }
  }

  if (!available || !release) return null;
  const activeStage = stage!=="idle"&&stage!=="error";
  const comparison=<div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 border-t border-surface-border/60 pt-3" aria-label="Versões de origem e destino">
    <div className="min-w-0"><p className="text-xs text-ink-muted">Versão instalada</p><p className="mt-1 break-words text-sm font-medium text-ink-primary">{installedVersion||"Versão não identificada"} · {installedBuild===null?"Build não identificado":"B"+installedBuild}</p></div>
    <ArrowRight size={16} className="text-ink-muted" aria-hidden="true"/>
    <div className="min-w-0"><p className="text-xs text-ink-muted">Nova versão</p><p className="mt-1 break-words text-sm font-medium text-violet-300">{`${release.version} · B${release.build}`}</p></div>
  </div>;
  if (!metadata || !native) return <section className="mt-3 space-y-3 rounded-[22px] border border-surface-border/70 bg-surface-raised/45 p-4"><p className="text-xs font-semibold text-violet-300">Nova versão</p><h3 className="font-display text-lg font-semibold text-ink-primary">Uma nova evolução chegou</h3>{comparison}<p className="text-xs text-amber-200">{!metadata?"Esta release não possui todos os metadados exigidos para instalação nativa. Use o download manual certificado.":"Este APK ainda não contém a ponte nativa M111. Instale esta versão manualmente; as próximas atualizações poderão ocorrer aqui."}</p></section>;

  return <section aria-label="Atualização nativa verificada" className="mt-3 min-w-0 space-y-3 rounded-[22px] border border-surface-border/70 bg-surface-raised/45 p-4">
    <span className="grid size-12 place-items-center rounded-2xl bg-violet-400/10 text-violet-300">{activeStage?<Loader2 size={24} aria-hidden="true"/>:<Download size={24} aria-hidden="true"/>}</span>
    <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-300">{stage==="error"?"Tente novamente":activeStage?"Em andamento":"Nova versão"}</p>
    <h3 className="break-words font-display text-lg font-semibold text-ink-primary">{stage==="error"?"Atualização interrompida":stage==="preparing"?"Preparando atualização":stage==="downloading"?"Atualizando o VAULT":stage==="cancelling"?"Encerrando atualização":activeStage?"Continuar atualização":"Uma nova evolução chegou"}</h3>
    <p className="text-xs leading-relaxed text-ink-secondary">{activeStage?"A versão instalada permanece distinta até a confirmação do Android.":"Uma nova versão publicada está disponível para este aparelho."}</p>
    {comparison}
    <p className="text-[11px] leading-relaxed text-ink-muted">Arquivo privado. A integridade, a versão e a assinatura são conferidas antes da instalação. O instalador oficial do Android solicitará sua confirmação.</p>
    {stage === "preparing" && <div className="space-y-2">
      <p role="status" className="flex items-center gap-2 text-xs text-ink-secondary"><Loader2 size={15} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true"/>Preparando atualização…</p>
      <button type="button" onClick={()=>void cancel()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-surface-border px-3 text-xs font-semibold text-ink-secondary"><XCircle size={15}/> Cancelar download</button>
    </div>}
    {stage === "cancelling" && <p role="status" className="flex min-h-11 items-center gap-2 text-xs text-ink-secondary"><Loader2 size={15} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true"/>Encerrando atualização…</p>}
    {stage === "downloading" && <div className="space-y-1.5">
      <div className="flex justify-between text-xs tabular-nums text-ink-secondary"><span>{progress===100?"Conferindo integridade…":received===0?"Aguardando download…":"Baixando APK…"}</span><span>{progress}%</span></div>
      <div role="progressbar" aria-label="Progresso do download do APK" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-surface-border"><div className="h-full rounded-full bg-violet-400 transition-[width] duration-200 motion-reduce:transition-none" style={{width:`${progress}%`}}/></div>
      <p className="text-[10px] text-ink-muted">{(received / 1048576).toFixed(1)} de {(metadata.bytes / 1048576).toFixed(1)} MB. Se a rede cair, você pode tentar novamente.</p>
      <button type="button" onClick={() => void cancel()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-surface-border px-3 text-xs font-semibold text-ink-secondary"><XCircle size={15}/> Cancelar download</button>
    </div>}
    {(stage === "idle" || stage === "error") && <button type="button" disabled={working} onClick={() => void download()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-400 text-sm font-bold text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><Download size={17}/>{stage === "error" ? "Tentar baixar novamente" : `Atualizar VAULT · Build ${metadata.build}`}</button>}
    {(stage === "verified" || stage === "installing" || stage === "permission" || stage === "permitted" || stage === "opened") && <div className="space-y-2">
      <p className="flex items-center gap-2 text-xs font-semibold text-emerald-300"><CheckCircle2 size={16}/> APK íntegro e assinatura conferida</p>
      {stage === "opened" && <p role="status" className="text-xs text-ink-secondary">Instalador aberto. A versão instalada será confirmada em nova leitura do Android.</p>}
      {stage === "permission" && <p className="text-xs leading-relaxed text-amber-200">Autorize instalações desta origem nas configurações do Android. Ao retornar, o VAULT verificará a permissão.</p>}
      {stage === "permitted" && <p role="status" className="flex min-h-11 items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/[.08] px-3 text-xs font-bold text-emerald-300"><CheckCircle2 size={16}/> Permissão concedida</p>}
      {stage === "permission" && <button type="button" disabled={working} onClick={() => void permit()} className="flex min-h-11 w-full items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/[.07] text-xs font-semibold text-amber-200">Autorizar instalação no Android</button>}
      {stage !== "permission" ? <button type="button" disabled={working || stage === "installing"} onClick={() => void install()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-400/15 text-sm font-bold text-emerald-300 disabled:opacity-60"><ShieldCheck size={17}/>{stage === "installing" ? "Conferindo APK…" : stage === "permitted" ? "Continuar instalação" : "Abrir instalador do Android"}</button> : <button type="button" disabled={working} onClick={() => void install()} className="min-h-11 w-full rounded-xl border border-surface-border text-xs font-semibold text-ink-secondary">Já autorizei · continuar</button>}
    </div>}
    {problem && <p role="alert" className="flex items-start gap-2 text-xs leading-relaxed text-amber-200"><AlertTriangle size={15} className="mt-0.5 shrink-0"/>{problem}</p>}
    {stage === "downloading" && <span className="sr-only"><Loader2/>Download em andamento</span>}
  </section>;
}
