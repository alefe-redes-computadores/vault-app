"use client";
import { supabase } from "./client";
import { authenticationFeedback } from "@/lib/user-operation-feedback";

type AccountResult={ok:true}|{ok:false;message:string};
const failure=(message:string):AccountResult=>({ok:false,message});
const changed="A conta mudou durante a operação. Abra novamente os ajustes da sua conta.";

export async function changeAccountPassword(owner:string,currentPassword:string,password:string):Promise<AccountResult>{
  const before=await supabase.auth.getUser();
  if(before.error||before.data.user?.id!==owner)return failure(changed);
  const {data,error}=await supabase.auth.updateUser({current_password:currentPassword,password});
  if(error)return failure(authenticationFeedback(error));
  if(data.user?.id!==owner)return failure(changed);
  return {ok:true};
}

export async function revokeOtherAccountSessions(owner:string):Promise<AccountResult>{
  const before=await supabase.auth.getUser();
  if(before.error||before.data.user?.id!==owner)return failure(changed);
  const {error}=await supabase.auth.signOut({scope:"others"});
  if(error)return failure("Não foi possível confirmar o encerramento das outras sessões. Tente novamente.");
  const after=await supabase.auth.getUser();
  if(after.error||after.data.user?.id!==owner)return failure(changed);
  return {ok:true};
}
