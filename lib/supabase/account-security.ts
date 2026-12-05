"use client";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "./client";
import { authenticationFeedback } from "@/lib/user-operation-feedback";

type AccountResult={ok:true}|{ok:false;message:string};
const failure=(message:string):AccountResult=>({ok:false,message});
const changed="A conta mudou ou a sessão precisa ser renovada. Abra novamente os ajustes da conta.";

function ephemeralClient(){
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{
      auth:{storageKey:"vault-account-operation-360",persistSession:false,
        autoRefreshToken:false,detectSessionInUrl:false,flowType:"pkce"}
    });
}

// Server-side password verification is mandatory even if the deployment has
// not enabled require_current_password. Verify by a fresh Supabase sign-in
// in an ephemeral client; never replace the active Vault owner or its session.
export async function changeAccountPassword(owner:string,currentPassword:string,password:string):Promise<AccountResult>{
  const live=await supabase.auth.getUser();
  if(live.error||live.data.user?.id!==owner)return failure(changed);
  const email=live.data.user.email;
  if(!email)return failure("Esta conta não possui e-mail disponível para confirmar a senha. Revise o acesso à conta.");
  if(!currentPassword||currentPassword===password)return failure("Informe a senha atual e escolha uma nova senha diferente.");
  const isolated=ephemeralClient();
  try{
    const verified=await isolated.auth.signInWithPassword({email,password:currentPassword});
    if(verified.error||!verified.data.session||verified.data.user?.id!==owner){
      if(verified.error?.code==="invalid_credentials")return failure("A senha atual não confere. Confira ou solicite um link de recuperação.");
      return failure("Não foi possível confirmar sua senha atual. Confira a conexão ou solicite um link de recuperação.");
    }
    const current=await supabase.auth.getUser();
    if(current.error||current.data.user?.id!==owner)return failure(changed);
    const {data,error}=await isolated.auth.updateUser({current_password:currentPassword,password});
    if(error)return failure(authenticationFeedback(error));
    if(data.user?.id!==owner)return failure(changed);
    return {ok:true};
  }finally{
    // Revoke only the temporary proof session, even when validation failed.
    await isolated.auth.signOut({scope:"local"}).catch(()=>{});
  }
}

// Other-session revocation is tied to the initiating session, not a new login.
// A fresh login would cause the server to revoke the actual device session.
async function accountOperationClient(owner:string){
  const live=await supabase.auth.getUser();
  if(live.error||live.data.user?.id!==owner)return null;
  const {data,error}=await supabase.auth.getSession();
  const session=data.session;
  if(error||!session||session.user.id!==owner||
     (session.expires_at??0)*1000-Date.now()<120_000)return null;
  const isolated=ephemeralClient();
  const attached=await isolated.auth.setSession({
    access_token:session.access_token,refresh_token:session.refresh_token
  });
  if(attached.error||attached.data.user?.id!==owner)return null;
  const current=await supabase.auth.getSession();
  if(current.error||current.data.session?.user.id!==owner||
     current.data.session.access_token!==session.access_token)return null;
  return isolated;
}

export async function revokeOtherAccountSessions(owner:string):Promise<AccountResult>{
  const isolated=await accountOperationClient(owner);
  if(!isolated)return failure(changed);
  const {error}=await isolated.auth.signOut({scope:"others"});
  if(error)return failure("Não foi possível confirmar o encerramento das outras sessões. Tente novamente.");
  return {ok:true};
}
