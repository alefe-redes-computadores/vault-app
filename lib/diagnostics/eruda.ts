import { EVIDENCE_OWNER_EMAIL } from "@/lib/diagnostics/macro02-evidence/owner-scope";
const ERUDA_SCRIPT_ID = "vault-eruda-script";
const ERUDA_STORAGE_KEY = "@vault:diagnostics:eruda-enabled";
const ERUDA_SOURCE =
  "https://cdnjs.cloudflare.com/ajax/libs/eruda/3.0.1/eruda.min.js";

type ErudaApi = {
  init: () => void;
  destroy: () => void;
};

type ErudaWindow = Window & {
  eruda?: ErudaApi;
  __vaultErudaInitialized?: boolean;
};

function browserWindow(): ErudaWindow | null {
  return typeof window === "undefined" ? null : (window as ErudaWindow);
}

// Ephemeral consent. A cold start and a change of session both revoke it.
let generation=0;
let owner:string|null=null;
let cancelLoad:(()=>void)|undefined;
let unsubscribe:(()=>void)|undefined;
function onVisibility(){
  if(document.visibilityState==="hidden")disableEruda();
}
export function isErudaPreferenceEnabled(uid:string):boolean {
  return owner===uid && !!browserWindow()?.__vaultErudaInitialized;
}
export async function enableEruda(uid:string):Promise<void> {
  const target=browserWindow();
  if(!target||!uid||document.visibilityState==="hidden")throw Error("Console indisponível.");
  if(isErudaPreferenceEnabled(uid))return;
  disableEruda();
  const requested=generation;
  const {supabase}=await import("@/lib/supabase/client");
  const session=await supabase.auth.getSession();
  if(requested!==generation||session.error||session.data.session?.user.id!==uid||
    session.data.session.user.email?.trim().toLowerCase()!==EVIDENCE_OWNER_EMAIL||document.hidden)
    throw Error("Sessão indisponível.");
  owner=uid;
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,current)=>{
    if(event==="SIGNED_OUT"||current?.user.id!==uid||current.user.email?.trim().toLowerCase()!==EVIDENCE_OWNER_EMAIL)disableEruda();
  });
  unsubscribe=()=>subscription.unsubscribe();
  window.addEventListener("pagehide",disableEruda);
  document.addEventListener("visibilitychange",onVisibility);
  try {
    if(!target.eruda)await new Promise<void>((resolve,reject)=>{
      const script=document.createElement("script");
      const settle=(ok:boolean)=>{
        clearTimeout(timeout);
        script.onload=script.onerror=null;
        cancelLoad=undefined;
        if(ok)resolve();else reject(Error("Console indisponível."));
      };
      const timeout=window.setTimeout(()=>settle(false),15000);
      cancelLoad=()=>settle(false);
      script.id=ERUDA_SCRIPT_ID;
      script.referrerPolicy="no-referrer";
      script.src=ERUDA_SOURCE;
      script.async=true;
      script.onload=()=>settle(true);
      script.onerror=()=>settle(false);
      document.body.appendChild(script);
    });
    if(!target.eruda||owner!==uid||document.hidden)throw Error("Ativação cancelada.");
    target.eruda.init();
    target.__vaultErudaInitialized=true;
  }catch(error){if(requested===generation)disableEruda();throw error;}
}

export function disableEruda():void {
  const target=browserWindow();
  if(!target)return;
  generation++;
  owner=null;
  cancelLoad?.();
  const stop=unsubscribe;
  unsubscribe=undefined;
  stop?.();
  window.removeEventListener("pagehide",disableEruda);
  document.removeEventListener("visibilitychange",onVisibility);
  try{target.eruda?.destroy();}catch{}
  document.getElementById(ERUDA_SCRIPT_ID)?.remove();
  document.querySelectorAll(".eruda-container, .eruda-entry-btn").forEach(node=>node.remove());
  target.__vaultErudaInitialized=false;
  try{target.localStorage.removeItem(ERUDA_STORAGE_KEY);}catch{}
}
