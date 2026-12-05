"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { passwordAssessment } from "@/lib/supabase/account-contract.mjs";

export function PasswordField({ label, value, onChange, busy, current = false, error, name, final = false }: {
  label: string; value: string; onChange: (v: string) => void; busy: boolean;
  current?: boolean; error?: string; name: string; final?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return <div className="relative">
    <Input label={label} name={name} type={visible ? "text" : "password"}
      autoComplete={current ? "current-password" : "new-password"} className="pr-14"
      autoCapitalize="none" spellCheck={false} value={value} onChange={e=>onChange(e.target.value)}
      required disabled={busy} error={error} enterKeyHint={final ? "go" : "next"} />
    <button type="button" aria-label={(visible ? "Ocultar " : "Mostrar ") + label.toLowerCase()}
      aria-pressed={visible} disabled={busy} onClick={()=>setVisible(v=>!v)}
      className="absolute right-1 top-7 grid min-h-11 min-w-11 place-items-center rounded-xl text-ink-muted">
      {visible ? <EyeOff size={19}/> : <Eye size={19}/>}
    </button>
  </div>;
}
export function NewPasswordFields({ password, confirmation, setPassword, setConfirmation, busy }: {
  password: string; confirmation: string; setPassword: (v:string)=>void;
  setConfirmation: (v:string)=>void; busy:boolean;
}) {
  const state=passwordAssessment(password,confirmation);
  return <>
    <PasswordField name="new-password" label="Nova senha" value={password} onChange={setPassword} busy={busy}/>
    <div className="space-y-2" aria-live="polite">
      <div className="flex justify-between gap-2 text-xs text-ink-muted"><span>Força estimada da senha</span>
        <strong className="text-ink-primary">{["Não informada","Fraca","Moderada","Mais forte"][state.strength]}</strong></div>
      <div aria-hidden="true" className="flex gap-1">{[1,2,3].map(n=><span key={n} className={`h-1.5 flex-1 rounded-full ${n<=state.strength?(state.strength===1?"bg-coral":state.strength===2?"bg-amber-300":"bg-ice"):"bg-surface-border"}`}/>)}</div>
      <p className="text-xs text-ink-muted">Use ao menos 8 caracteres. Prefira uma senha exclusiva com 12 ou mais. O serviço de autenticação também verifica os requisitos de segurança.</p>
    </div>
    <PasswordField name="confirm-password" label="Confirmar nova senha" value={confirmation}
      onChange={setConfirmation} busy={busy} final error={state.mismatch?"As senhas ainda não coincidem.":undefined}/>
  </>;
}
