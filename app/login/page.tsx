"use client";
import { authenticationFeedback } from "@/lib/user-operation-feedback";
import { isVaultNative } from "@/lib/native-runtime";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ArrowRight, Eye, EyeOff, ShieldCheck, AlertCircle, MailCheck, ArrowLeft } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useAuthDeepLink } from "@/lib/hooks/useAuthDeepLink";
import { useHapticFeedback } from "@/lib/haptics";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { supabase } from "@/lib/supabase/client";
import { Browser } from "@capacitor/browser";
import { requestPasswordRecovery } from "@/lib/supabase/password-recovery";
import { HmlEnvironmentBadge } from "@/components/brand/HmlEnvironmentBadge";
import { RECOVERY_SENT, RECOVERY_CONTEXT, PASSWORD_MISMATCH, AUTH_OFFLINE, AUTH_TECHNICAL, LOGIN_CREDENTIALS, validAccountEmail } from "@/lib/supabase/account-contract.mjs";

const GoogleIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 48 48">
    <path fill="#FFC107" d="M43.611,20.083H42V20H24v8h11.303c-1.649,4.657-6.08,8-11.303,8c-6.627,0-12-5.373-12-12c0-6.627,5.373-12,12-12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C12.955,4,4,12.955,4,24c0,11.045,8.955,20,20,20c11.045,0,20-8.955,20-20C44,22.659,43.862,21.35,43.611,20.083z" />
    <path fill="#FF3D00" d="M6.306,14.691l6.571,4.819C14.655,15.108,18.961,12,24,12c3.059,0,5.842,1.154,7.961,3.039l5.657-5.657C34.046,6.053,29.268,4,24,4C16.318,4,9.656,8.337,6.306,14.691z" />
    <path fill="#4CAF50" d="M24,44c5.166,0,9.86-1.977,13.409-5.192l-6.19-5.238C29.211,35.091,26.715,36,24,36c-5.202,0-9.619-3.317-11.283-7.946l-6.522,5.025C9.505,39.556,16.227,44,24,44z" />
    <path fill="#1976D2" d="M43.611,20.083H42V20H24v8h11.303c-0.792,2.237-2.231,4.166-4.087,5.571c0.001-0.001,0.002-0.001,0.003-0.002l6.19,5.238C36.971,39.205,44,34,44,24C44,22.659,43.862,21.35,43.611,20.083z" />
  </svg>
);

export default function LoginPage() {
  const { trigger } = useHapticFeedback();
  const router = useRouter();
  const { login, register } = useAuth();
  const { isProcessing, callbackError, clearCallbackError } = useAuthDeepLink();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [isLogin, setIsLogin] = useState(true);
  const [recovering, setRecovering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [confirmationError, setConfirmationError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const lock = useRef(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const passwordInput = useRef<HTMLInputElement>(null);
  const confirmationInput = useRef<HTMLInputElement>(null);
  const invalidEmail = () => { setEmailError("Informe um e-mail válido."); trigger("error"); emailInput.current?.focus(); };
  const busy = loading || googleLoading || isProcessing;
  const mismatch = !isLogin && confirmation.length > 0 && confirmation !== password;
  const strength = password.length < 8 ? 1 : password.length >= 12 && /[a-z]/.test(password) && /[A-Z]/.test(password) && /[0-9]/.test(password) && /[^a-zA-Z0-9]/.test(password) ? 3 : 2;
  const switchMode = (next: boolean) => {
    if (busy || lock.current || (next === isLogin && !recovering)) return;
    trigger("light"); setRecovering(false);
    setIsLogin(next); setPassword(""); setConfirmation(""); setShowPassword(false);
    setShowConfirmation(false); setError(""); setEmailError(""); setPasswordError(""); setConfirmationError(""); setNotice(""); clearCallbackError();
  };
  const openRecovery = () => {
    if(busy || lock.current) return;
    trigger("light"); setRecovering(true); setPassword(""); setConfirmation(""); setShowPassword(false);
    setShowConfirmation(false); setError(""); setEmailError(""); setPasswordError(""); setConfirmationError(""); setNotice(""); clearCallbackError();
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || lock.current) return;
    setError(""); setEmailError(""); setPasswordError(""); setConfirmationError(""); setNotice(""); clearCallbackError();
    if (!validAccountEmail(email)) { invalidEmail(); return; }
    if (!recovering && !password) { setPasswordError("Informe sua senha."); trigger("error"); passwordInput.current?.focus(); return; }
    if (!recovering && !isLogin && password !== confirmation) { setConfirmationError(PASSWORD_MISMATCH); trigger("error"); confirmationInput.current?.focus(); return; }
    if (typeof navigator !== "undefined" && navigator.onLine === false) { setError(AUTH_OFFLINE); trigger("error"); return; }
    lock.current = true; trigger("light"); setLoading(true);
    try {
      if(recovering){
        const result=await requestPasswordRecovery(email);
        if(result.error){
          const code=result.error.code;
          // Do not distinguish an existing account from an unknown address.
          if(code==="user_not_found"||code==="email_not_confirmed") { setNotice(RECOVERY_SENT); trigger("success"); }
          else if(code==="email_address_invalid") { setEmailError("Informe um e-mail válido."); trigger("error"); }
          else { if(result.error.status===429) setError("Aguarde alguns instantes antes de solicitar outro link.");
            else if(result.error.status && result.error.status>=500) setError("A recuperação de senha está temporariamente indisponível. Tente novamente mais tarde.");
            else setError(AUTH_TECHNICAL);
            trigger("error");
          }
        }else{setNotice(RECOVERY_SENT);trigger("success");}
        return;
      }
      const result = isLogin ? await login(email.trim(), password) : await register(email.trim(), password);
      if (result.error) {
        setError(isLogin&&(result.error.code==="invalid_credentials"||/invalid login credentials/i.test(result.error.message))?LOGIN_CREDENTIALS:authenticationFeedback(result.error));
        trigger("error");
      } else if (result.data?.session) {
        setPassword(""); setConfirmation("");
        setNotice("Sessão estabelecida. Preparando seu Vault…");
        trigger("success"); router.push("/");
      } else if (!isLogin) {
        setPassword(""); setConfirmation("");
        setNotice("Confira sua caixa de entrada. Se houver uma confirmação disponível, siga as instruções do e-mail para continuar.");
      } else {
        setError("Não foi possível confirmar a sessão. Tente entrar novamente.");
      }
    } catch (err) {
      setError(recovering?AUTH_TECHNICAL:authenticationFeedback(err)); trigger("error");
    } finally { lock.current = false; setLoading(false); }
  };
  const handleGoogleLogin = async () => {
    if (busy || lock.current) return;
    setError(""); setEmailError(""); setPasswordError(""); setConfirmationError(""); setNotice(""); clearCallbackError();
    if (typeof navigator !== "undefined" && navigator.onLine === false) { setError(AUTH_OFFLINE); trigger("error"); return; }
    lock.current = true; trigger("light"); setGoogleLoading(true);
    try {
      const isNative = isVaultNative();
      const redirectUrl = isNative ? "vault://callback" : `${window.location.origin}/auth/callback`;
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google", options: { redirectTo: redirectUrl, skipBrowserRedirect: isNative },
      });
      if (error) throw error;
      if (isNative && data?.url) await Browser.open({ url: data.url, presentationStyle: "popover" });
      else if (isNative) throw Error("Google indisponível");
    } catch (err) {
      setError(authenticationFeedback(err)); trigger("error");
    } finally { lock.current = false; setGoogleLoading(false); }
  };
  return (
    <main className="bg-aurora relative vault-auth-surface bg-void px-4 pt-5 pb-6">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-ice/10 to-transparent" />
      <div className="relative mx-auto w-full max-w-md">
        {recovering?<header className="mb-5"><h1 className="font-display text-2xl font-semibold text-ink-primary">Recuperar senha</h1><p className="mt-1 text-sm text-ink-muted">Vault • Acesso seguro</p></header>:<header className="mb-5 text-center">
          <img src="/icon-v2-192x192.png?v=r06" alt="ONE VAULT" width={72} height={72} className="mx-auto mb-2 h-[72px] w-[72px] object-contain" />
          <h1 className="text-gradient font-display text-3xl font-semibold tracking-tight">ONE VAULT</h1>
          <div className="mt-2 flex justify-center"><HmlEnvironmentBadge /></div>
          <p className="mt-3 font-display text-lg font-semibold text-ink-primary">Sua saúde. Sua história. Sua vida.</p>
          <p className="mx-auto mt-1 max-w-xs text-sm leading-relaxed text-ink-muted">Tudo o que importa, protegido e conectado em um só lugar.</p>
        </header>}
        {!recovering && <div role="group" aria-label="Modo de autenticação" className="mb-3 grid grid-cols-2 gap-1 rounded-2xl border border-surface-border bg-surface p-1">
          <button type="button" disabled={busy} aria-label="Selecionar modo Entrar" aria-pressed={isLogin} onClick={()=>switchMode(true)} className={`min-h-11 rounded-xl px-3 text-sm font-semibold transition-colors ${isLogin?"bg-ice/15 text-ice":"text-ink-muted"}`}>Entrar</button>
          <button type="button" disabled={busy} aria-label="Selecionar modo Criar conta" aria-pressed={!isLogin} onClick={()=>switchMode(false)} className={`min-h-11 rounded-xl px-3 text-sm font-semibold transition-colors ${!isLogin?"bg-ice/15 text-ice":"text-ink-muted"}`}>Criar conta</button>
        </div>}
        <section className="shadow-vault rounded-[28px] border border-surface-border/70 bg-surface/95 p-5 sm:p-6">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink-primary">{recovering?(notice?"Confira seu e-mail":"Esqueceu sua senha?"):isLogin?"Bem-vindo de volta":"Crie seu Vault"}</h2>
          <p className="mt-1 mb-5 text-sm leading-relaxed text-ink-muted">{recovering?(notice?RECOVERY_CONTEXT:"Informe seu e-mail para solicitar um link de recuperação de acesso."):isLogin?"Acesse seu espaço pessoal.":"Comece a organizar sua saúde e sua história."}</p>
          {recovering&&notice?<div role="status" className="flex items-start gap-3 rounded-xl border border-ice/20 bg-ice/5 p-4 text-sm leading-relaxed text-ink-primary"><MailCheck size={20} className="mt-0.5 shrink-0 text-ice" aria-hidden="true"/><span>{notice}</span></div>:<form noValidate onSubmit={handleSubmit} aria-busy={busy} className="space-y-4">
            <Input ref={emailInput} label="E-mail" type="email" inputMode="email" name="email" autoComplete="email" autoCapitalize="none" spellCheck={false} enterKeyHint={recovering?"go":"next"} placeholder="seu@email.com" value={email} onChange={e=>{setEmail(e.target.value);setEmailError("");setError("");}} onBlur={()=>{if(email.trim()&&!validAccountEmail(email))setEmailError("Informe um e-mail válido.");}} error={emailError||undefined} required disabled={busy}/>
            {!recovering && <><div className="relative">
              <Input ref={passwordInput} label="Senha" name="password" type={showPassword?"text":"password"} autoComplete={isLogin?"current-password":"new-password"} autoCapitalize="none" spellCheck={false} placeholder="••••••••" value={password} onChange={e=>{setPassword(e.target.value);setPasswordError("");setConfirmationError("");}} required disabled={busy} error={passwordError||undefined} enterKeyHint={isLogin?"go":"next"}
              trailingAction={<button type="button" aria-label={showPassword?"Ocultar senha":"Mostrar senha"} aria-pressed={showPassword} disabled={busy} onPointerDown={e=>e.preventDefault()} onClick={()=>{trigger("light");setShowPassword(v=>!v);}} className="grid h-11 w-11 place-items-center rounded-xl text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button>}/>
            </div>
            {!isLogin && <>
              <div className="space-y-2" aria-live="polite">
                <div className="flex justify-between gap-2 text-xs text-ink-muted"><span>Força estimada da senha</span><strong className="text-ink-primary">{!password?"Não informada":strength===1?"Fraca":strength===2?"Moderada":"Mais forte"}</strong></div>
                <div aria-hidden="true" className="flex gap-1">{[1,2,3].map(n=><span key={n} className={`h-1.5 flex-1 rounded-full ${password&&n<=strength?(strength===1?"bg-coral":strength===2?"bg-amber-300":"bg-ice"):"bg-surface-border"}`}/>)}</div>
                <p className="text-xs leading-relaxed text-ink-muted">Prefira uma senha exclusiva com 12 ou mais caracteres. A estimativa é local; as regras de aceitação são verificadas pelo serviço de autenticação.</p>
              </div>
              <div className="relative">
                <Input ref={confirmationInput} label="Confirmar senha" name="confirmation" type={showConfirmation?"text":"password"} autoComplete="new-password" autoCapitalize="none" spellCheck={false} value={confirmation} onChange={e=>{setConfirmation(e.target.value);setConfirmationError("");}} required disabled={busy} error={mismatch?PASSWORD_MISMATCH:confirmationError||undefined} enterKeyHint="go"
                trailingAction={<button type="button" aria-label={showConfirmation?"Ocultar confirmação":"Mostrar confirmação"} aria-pressed={showConfirmation} disabled={busy} onPointerDown={e=>e.preventDefault()} onClick={()=>{trigger("light");setShowConfirmation(v=>!v);}} className="grid h-11 w-11 place-items-center rounded-xl text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice">{showConfirmation?<EyeOff size={19}/>:<Eye size={19}/>}</button>}/>
              </div>
            </>}
            {isLogin&&<button type="button" disabled={busy} onClick={openRecovery} className="ml-auto block min-h-11 text-sm font-semibold text-ice">Esqueci minha senha</button>}</>}
            {(error || callbackError) && <p role="alert" className="flex items-start gap-2 rounded-xl bg-coral/10 px-3 py-3 text-sm text-coral"><AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true"/><span>{error || callbackError}</span></p>}
            {notice && <p role="status" className="rounded-xl border border-ice/20 bg-ice/5 px-3 py-3 text-sm text-ink-primary">{notice}</p>}
            <Button type="submit" variant="primary" size="lg" fullWidth disabled={busy||(!recovering&&mismatch)} className="glow-ice flex items-center justify-center gap-2">
              {loading?<><Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true"/>{recovering?"Solicitando…":isLogin?"Autenticando…":"Criando conta…"}</>:<>{recovering?"Enviar link de recuperação":isLogin?"Entrar":"Criar conta"}<ArrowRight size={16}/></>}
            </Button>
          </form>}
          {recovering?<Button variant={notice?"primary":"secondary"} size="lg" fullWidth disabled={busy} onClick={()=>switchMode(true)} className="mt-3"><ArrowLeft size={16} aria-hidden="true"/>Voltar ao login</Button>:<><div className="my-5 flex items-center gap-3 text-xs text-ink-muted"><span className="h-px flex-1 bg-surface-border"/>ou<span className="h-px flex-1 bg-surface-border"/></div>
          <Button variant="secondary" size="lg" fullWidth onClick={handleGoogleLogin} disabled={busy} className="flex items-center justify-center gap-3">
            {googleLoading||isProcessing?<Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true"/>:<GoogleIcon />}{googleLoading||isProcessing?"Conectando com Google…":"Entrar com Google"}
          </Button>
          </>}
        </section>
        {!recovering&&<p className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-ink-muted"><ShieldCheck size={15} className="shrink-0 text-ice"/>Seus dados ficam protegidos e sincronizados com segurança.</p>}
      </div>
    </main>
  );
}
