import { createRoot } from "react-dom/client";
import LoginPage from "../../app/login/page";
import AuthCallbackPage from "../../app/auth/callback/page";
import { AuthProvider,useAuth } from "../../hooks/useAuth";
import { AccountSecurityPanel } from "../../components/auth/AccountSecurityPanel";
import { supabase } from "../../lib/supabase/client";

function AccountFixture(){
  const {user,loading}=useAuth();
  if(loading)return <p role="status">Preparando conta…</p>;
  if(!user)return <p role="alert">Nenhuma sessão</p>;
  return <main className="mx-auto max-w-md px-4 py-5"><h1 className="mb-4 text-xl">Segurança da conta</h1><AccountSecurityPanel key={user.id} owner={user.id} email={user.email??""}/></main>;
}
Object.assign(window,{vaultCv01:{sessionOwner:async()=> (await supabase.auth.getSession()).data.session?.user.id??null}});
const target=document.getElementById("root");
if(!target)throw Error("Missing synthetic fixture root");
createRoot(target).render(<AuthProvider>{location.pathname.startsWith("/auth/callback")?<AuthCallbackPage/>:location.pathname==="/login"?<LoginPage/>:<AccountFixture/>}</AuthProvider>);
