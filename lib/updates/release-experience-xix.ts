import type { VaultUpdateSnapshot } from "./client";
export type ReleaseExperienceXIX = "checking"|"offline"|"unconfirmed"|"available"|"current"|"ahead"|"preparing"|"failed"|"unknown_installed"|"web";
export function releaseExperienceXIX(s:VaultUpdateSnapshot):ReleaseExperienceXIX {
  if(s.phase==="checking")return "checking";
  if(s.phase==="error")return s.errorCode==="VAULT-UPD-OFFLINE"?"offline":"unconfirmed";
  if(s.phase!=="ready")return "unconfirmed";
  if(s.runtime==="web")return "web";
  if(s.installedBuild===null)return "unknown_installed";
  if(s.release){
    if(s.release.build>s.installedBuild)return "available";
    if(s.release.build<s.installedBuild)return "ahead";
    // A build number alone cannot certify the installed release identity.
    return s.decision==="current" && Boolean(s.installedVersion) && s.installedVersion===s.release.version ? "current" : "unconfirmed";
  }
  if(s.decision==="preparing")return "preparing";
  if(s.decision==="failed")return "failed";
  return "unconfirmed";
}
export const releaseExperienceLabelsXIX:Record<ReleaseExperienceXIX,string>={
  checking:"Verificando atualizações…",offline:"Sem conexão para verificar atualizações",unconfirmed:"Atualização ainda não confirmada",
  available:"Atualização disponível",current:"Última versão distribuída instalada",ahead:"Versão instalada superior à última distribuição confirmada",
  preparing:"Uma nova versão está sendo preparada",failed:"Nova versão ainda não disponível",unknown_installed:"Versão instalada não identificada",web:"Atualizações pelo navegador",
};
