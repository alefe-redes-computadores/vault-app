"use client";
import { useRef,useState } from "react";
import { KeyRound, ShieldCheck, Mail, Laptop, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { NewPasswordFields,PasswordField } from "@/components/auth/PasswordFields";
import { passwordAssessment,RECOVERY_SENT } from "@/lib/supabase/account-contract.mjs";
import { changeAccountPassword,revokeOtherAccountSessions } from "@/lib/supabase/account-security";
import { requestPasswordRecovery } from "@/lib/supabase/password-recovery";

export function AccountSecurityPanel({owner,email}:{owner:string;email:string}){
  const [open,setOpen]=useState(false);
  const [current,setCurrent]=useState("");
  const [password,setPassword]=useState("");
  const [confirmation,setConfirmation]=useState("");
  const [busy,setBusy]=useState(false);
  const [revoke,setRevoke]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const lock=useRef(false);
  const clear=()=>{setCurrent("");setPassword("");setConfirmation("");};
  const execute=async(task:()=>Promise<void>)=>{
    if(lock.current)return;
    lock.current=true;setBusy(true);setError("");setNotice("");
    try{await task();}catch{setError("Não foi possível confirmar a operação. Confira sua conexão e se a conta continua ativa.");}
    finally{lock.current=false;setBusy(false);}
  };
  return <div className="space-y-2">
    <button type="button" disabled={busy} aria-expanded={open} onClick={()=>{setOpen(v=>!v);clear();setError("");setNotice("");}}
      className="flex w-full items-center gap-3 rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left">
      <KeyRound size={18} className="text-ice"/><span className="flex-1 text-sm text-ink-primary">Senha e acesso</span><ChevronRight size={16} className="text-ink-faint"/>
    </button>
    {open&&<div className="rounded-2xl border border-surface-border/50 p-3 space-y-4">
      <p className="text-xs text-ink-muted">Confirme a senha atual para alterá-la. Nenhum perfil ou dado local será apagado.</p>
      <form aria-busy={busy} className="space-y-3" onSubmit={e=>{
        e.preventDefault();
        if(!current||!passwordAssessment(password,confirmation).valid)return;
        void execute(async()=>{
          const result=await changeAccountPassword(owner,current,password);
          if(!result.ok){setError(result.message);return;}
          clear();setNotice("Senha alterada. Você pode revisar e encerrar outras sessões abaixo.");
        });
      }}>
        <PasswordField name="current-password" label="Senha atual" value={current} onChange={setCurrent} busy={busy} current/>
        <NewPasswordFields password={password} confirmation={confirmation} setPassword={setPassword} setConfirmation={setConfirmation} busy={busy}/>
        <Button type="submit" variant="primary" size="lg" fullWidth disabled={busy||!current||!passwordAssessment(password,confirmation).valid}>{busy?"Processando…":"Alterar senha"}</Button>
      </form>
      {email&&<Button variant="secondary" size="lg" fullWidth disabled={busy} onClick={()=>void execute(async()=>{
        const result=await requestPasswordRecovery(email);
        if(result.error){setError("Não foi possível confirmar o envio. Confira sua conexão e tente novamente.");return;}
        setNotice(RECOVERY_SENT);
      })} className="flex items-center justify-center gap-2"><Mail size={16}/>Receber link de recuperação</Button>}
    </div>}
    <button type="button" disabled={busy} aria-expanded={revoke} onClick={()=>{setRevoke(v=>!v);setError("");setNotice("");}}
      className="flex w-full items-center gap-3 rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3.5 text-left">
      <Laptop size={18} className="text-ice"/><span className="flex-1 text-sm text-ink-primary">Outras sessões</span><ChevronRight size={16} className="text-ink-faint"/>
    </button>
    {revoke&&<div className="rounded-2xl border border-surface-border/50 p-3 space-y-3">
      <p className="text-sm text-ink-primary">Encerrar sessões em outros aparelhos?</p>
      <p className="text-xs text-ink-muted">Este aparelho permanece conectado. As outras sessões não poderão renovar seus tokens; tokens já emitidos podem continuar válidos até expirarem.</p>
      <Button variant="secondary" size="lg" fullWidth disabled={busy} onClick={()=>void execute(async()=>{
        const result=await revokeOtherAccountSessions(owner);
        if(!result.ok){setError(result.message);return;}
        setRevoke(false);setNotice("Encerramento das outras sessões confirmado pelo serviço de autenticação.");
      })}>Confirmar encerramento</Button>
      <Button variant="secondary" size="lg" fullWidth disabled={busy} onClick={()=>setRevoke(false)}>Cancelar</Button>
    </div>}
    {error&&<p role="alert" className="rounded-xl bg-coral/10 p-3 text-sm text-coral">{error}</p>}
    {notice&&<p role="status" className="flex gap-2 rounded-xl bg-ice/5 p-3 text-sm text-ink-primary"><ShieldCheck size={17} className="shrink-0 text-ice"/>{notice}</p>}
  </div>;
}
