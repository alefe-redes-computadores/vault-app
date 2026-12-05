"use client";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "./client";
import { authenticationFeedback } from "@/lib/user-operation-feedback";

type AccountResult={ok:true}|{ok:false;message:string};
const failure=(message:string):AccountResult=>({ok:false,message});
const changed="A conta mudou ou a sessão precisa ser renovada. Abra novamente os ajustes da conta.";

// The operation client is ephemeral, uses the same Supabase Auth authority,
// and is bound to the verified initiating session. It cannot follow an
// account switch in another tab. Never persist or broadcast its session.
async function accountOperationClient(owner:string){
  const live=await supabase.auth.getUser();
  if(live.error||live.data.user?.id!==owner)return null;
  const {data,error}=await supabase.auth.getSession();
  const session=data.session;
  if(error||!session||session.user.id!==owner||
     (session.expires_at??0)*1000-Date.now()<120_000)return null;
  const isolated=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,{
      auth:{storageKey:"vault-account-operation-360",persistSession:false,
        autoRefreshToken:false,detectSessionInUrl:false,flowType:"pkce"}
    });
  const attached=await isolated.auth.setSession({
    access_token:session.access_token,refresh_token:session.refresh_token
  });
  if(attached.error||attached.data.user?.id!==owner)return null;
  return isolated;
}

export async function changeAccountPassword(owner:string,currentPassword:string,password:string):Promise<AccountResult>{
  const isolated=await accountOperationClient(owner);
  if(!isolated)return failure(changed);
  const {data,error}=await isolated.auth.updateUser({current_password:currentPassword,password});
  if(error)return failure(authenticationFeedback(error));
  if(data.user?.id!==owner)return failure(changed);
  return {ok:true};
}

export async function revokeOtherAccountSessions(owner:string):Promise<AccountResult>{
  const isolated=await accountOperationClient(owner);
  if(!isolated)return failure(changed);
  const {error}=await isolated.auth.signOut({scope:"others"});
  if(error)return failure("Não foi possível confirmar o encerramento das outras sessões. Tente novamente.");
  return {ok:true};
}
