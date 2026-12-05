"use client";
import { useRef,useState } from "react";
import { KeyRound, ShieldCheck, Mail, Laptop, ChevronRight } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import { NewPasswordFields,PasswordField } from "@/components/auth/PasswordFields";
import { passwordAssessment,RECOVERY_SENT,RECOVERY_CONTEXT,PASSWORD_UPDATED,AUTH_OFFLINE,AUTH_TECHNICAL } from "@/lib/supabase/account-contract.mjs";
import { changeAccountPassword,revokeOtherAccountSessions } from "@/lib/supabase/account-security";
import { requestPasswordRecovery } from "@/lib/supabase/password-recovery";

export function AccountSecurityPanel({owner,email}:{owner:string;email:string}){
  const [open,setOpen]=useState(false);
  const [passwordForm,setPasswordForm]=useState(false);
  const [passwordDone,setPasswordDone]=useState(false);
  const [current,setCurrent]=useState("");
  const [password,setPassword]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const [busy,setBusy]=useState(false);
  const [revoke,setRevoke]=useState(false);
  const [confirmRevoke,setConfirmRevoke]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const lock=useRef(false);
  const clear=()=>{setCurrent("");setPassword("");setConfirmation("");};
  const execute=async(task:()=>Promise<void>)=>{
    if(lock.current)return;
    if(navigator.onLine===false){setError(AUTH_OFFLINE);return;}
    lock.current=true;setBusy(true);setError("");setNotice("");
    try{await task();}catch{setError(AUTH_TECHNICAL);}
    finally{lock.current=false;setBusy(false);}
  };
  return <div className="space-y-2">
    <button type="button" disabled={busy} aria-expanded={open} onClick={()=>{setOpen(v=>!v);setRevoke(false);setPasswordForm(false);setPasswordDone(false);clear();setError("");setNotice("");}}
      className="flex w-full items-center gap-3 rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left">
      <KeyRound size={18} className="text-ice"/><span className="flex-1 text-sm text-ink-primary">Alterar senha</span><ChevronRight size={16} className="text-ink-faint"/>
    </button>
    {open&&<div className="rounded-2xl border border-surface-border/50 p-3 space-y-4">
      <p className="text-xs text-ink-muted">Gerencie sua credencial de acesso. Nenhum perfil ou dado local será apagado.</p>
      {passwordDone&&notice&&<p role="status" className="rounded-xl border border-ice/20 bg-ice/5 p-3 text-sm text-ink-primary">{notice}</p>}
      {passwordDone?<Button type="button" variant="primary" size="lg" fullWidth onClick={()=>{setOpen(false);setPasswordDone(false);setNotice("");}}>Voltar à segurança</Button>:passwordForm?<><p className="text-xs text-ink-muted">A senha atual será verificada ao confirmar a alteração.</p><form aria-busy={busy} className="space-y-3" onSubmit={e=>{
        e.preventDefault();
        if(!current||!passwordAssessment(password,confirmation).valid)return;
        void execute(async()=>{
          const result=await changeAccountPassword(owner,current,password);
          if(!result.ok){setError(result.message);return;}
          clear();setPasswordForm(false);setPasswordDone(true);setNotice(PASSWORD_UPDATED);
        });
      }}>
        <PasswordField name="current-password" label="Senha atual" value={current} onChange={setCurrent} busy={busy} current/>
        <NewPasswordFields password={password} confirmation={confirmation} setPassword={setPassword} setConfirmation={setConfirmation} busy={busy}/>
        <Button type="submit" variant="primary" size="lg" fullWidth disabled={busy||!current||!passwordAssessment(password,confirmation).valid}>{busy?"Processando…":"Alterar senha"}</Button>
      </form><Button type="button" variant="secondary" size="lg" fullWidth disabled={busy} onClick={()=>{clear();setPasswordForm(false);setError("");setNotice("");}}>Cancelar</Button></>:<>
      <Button type="button" variant="primary" size="lg" fullWidth disabled={busy} onClick={()=>{setPasswordForm(true);setError("");setNotice("");}}>Usar senha atual</Button>
      <p className="text-xs text-ink-muted">Se você não tem uma senha ou entra com Google, pode solicitar um link de recuperação para o e-mail associado à conta.</p>
      {email&&<Button variant="secondary" size="lg" fullWidth disabled={busy} onClick={()=>void execute(async()=>{
        const result=await requestPasswordRecovery(email);
        if(result.error){setError("Não foi possível confirmar o envio. Confira sua conexão e tente novamente.");return;}
        setPasswordDone(true);setNotice(RECOVERY_SENT+" "+RECOVERY_CONTEXT);
      })} className="flex items-center justify-center gap-2"><Mail size={16}/>Receber link de recuperação</Button>}</>}
    </div>}
    <button type="button" disabled={busy} aria-expanded={revoke} onClick={()=>{setRevoke(v=>!v);setOpen(false);setPasswordForm(false);setPasswordDone(false);clear();setError("");setNotice("");}}
      className="flex w-full items-center gap-3 rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left">
      <Laptop size={18} className="text-ice"/><span className="flex-1 text-sm text-ink-primary">Sessões</span><ChevronRight size={16} className="text-ink-faint"/>
    </button>
    {revoke&&<div className="rounded-2xl border border-surface-border/50 p-3 space-y-3">
      <p className="text-sm font-medium text-ink-primary">Sessão atual</p>
      <p className="text-xs text-ink-muted">Este dispositivo</p>
      <p className="text-sm font-medium text-ink-primary">Outras sessões</p>
      <p className="text-xs text-ink-muted">A listagem de outros dispositivos não está disponível. Você pode solicitar o encerramento das outras sessões.</p>
      <Button type="button" variant="danger" size="lg" fullWidth disabled={busy} onClick={()=>{setError("");setNotice("");setConfirmRevoke(true);}}>Encerrar outras sessões</Button>
    </div>}
    <BottomSheet isOpen={confirmRevoke} title="Encerrar outras sessões?" compact dismissible={!busy} onClose={()=>{if(!busy)setConfirmRevoke(false);}}>
      <div className="space-y-3">
      <p className="text-xs text-ink-muted">Este aparelho permanece conectado. As outras sessões não poderão renovar seus tokens; tokens já emitidos podem continuar válidos até expirarem.</p>
      <Button variant="danger" size="lg" fullWidth disabled={busy} onClick={()=>void execute(async()=>{
        const result=await revokeOtherAccountSessions(owner);
        if(!result.ok){setError(result.message);return;}
        setConfirmRevoke(false);setNotice("Encerramento das outras sessões confirmado pelo serviço de autenticação.");
      })}>{busy?"Encerrando…":"Encerrar outras sessões"}</Button>
      {error&&<p role="alert" className="rounded-xl bg-coral/10 p-3 text-sm text-coral">{error}</p>}
      <Button variant="secondary" size="lg" fullWidth disabled={busy} onClick={()=>setConfirmRevoke(false)}>Cancelar</Button>
      </div>
    </BottomSheet>
    {error&&!confirmRevoke&&<p role="alert" className="rounded-xl bg-coral/10 p-3 text-sm text-coral">{error}</p>}
    {notice&&!(open&&passwordDone)&&<p role="status" className="flex gap-2 rounded-xl bg-ice/5 p-3 text-sm text-ink-primary"><ShieldCheck size={17} className="shrink-0 text-ice"/>{notice}</p>}
  </div>;
}
