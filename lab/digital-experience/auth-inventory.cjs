#!/usr/bin/env node
"use strict";
// CE08–CE12 read-only administrative inventory. No credentials in stdout, no PATCH, no send.
// Do not run in a shared or unreviewed runner. Use the owner's existing authorized shell.
function auditConfig(cfg){
 if(!cfg||typeof cfg!=="object"||Array.isArray(cfg))throw Error("Invalid Auth configuration");
 const flags=k=>typeof cfg[k]==="boolean"?cfg[k]:null;
 const number=k=>typeof cfg[k]==="number"&&Number.isFinite(cfg[k])?cfg[k]:null;
 const present=k=>typeof cfg[k]==="string"?Boolean(cfg[k].trim()):null;
 const eq=(k,v)=>typeof cfg[k]==="string"?cfg[k].trim()===v:null;
 const ids=["confirmation","invite","magic_link","email_change","recovery","reauthentication","password_changed_notification","email_changed_notification","identity_linked_notification","identity_unlinked_notification","phone_changed_notification","mfa_factor_enrolled_notification","mfa_factor_unenrolled_notification"];
 const official=new Set(["ConfirmationURL","Token","TokenHash","SiteURL","RedirectTo","Data","Email","NewEmail","OldEmail","Phone","OldPhone","Provider","FactorType"]);
 const templates=ids.map(id=>{
  const content=cfg["mailer_templates_"+id+"_content"],subject=cfg["mailer_subjects_"+id];
  const html=typeof content==="string"?content:"",all=(typeof subject==="string"?subject:"")+"\n"+html;
  const vars=[...new Set([...all.matchAll(/\{\{[^{}]*?\.([A-Za-z][A-Za-z0-9_]*)[^{}]*?\}\}/g)].map(x=>x[1]))];
  const hrefs=[...html.matchAll(/\bhref\s*=\s*["']([^"']*)["']/gi)].map(x=>x[1].trim());
  return {id,customBody:typeof content==="string"?Boolean(html.trim()):null,customSubject:typeof subject==="string"?Boolean(subject.trim()):null,
    enabled:id.endsWith("_notification")?flags("mailer_notifications_"+id.replace(/_notification$/,"")+"_enabled"):null,
    documentedVariables:vars.filter(v=>official.has(v)).sort(),unrecognizedVariableCount:vars.filter(v=>!official.has(v)).length,
    directConfirmationHref:hrefs.some(h=>/^\{\{\s*\.ConfirmationURL\s*\}\}$/.test(h)),
    hasUserMetadata:vars.includes("Data"),hasExternalImage:/<img\b[^>]*\bsrc\s*=\s*["']https?:\/\//i.test(html),
    staticHttpLinks:hrefs.filter(h=>/^https?:\/\//i.test(h)).length,
    actionLinkReviewRequired:id==="reauthentication"?!vars.includes("Token"):!id.endsWith("_notification")&&!hrefs.some(h=>/^\{\{\s*\.ConfirmationURL\s*\}\}$/.test(h))};
 });
 const redirects=typeof cfg.uri_allow_list==="string"?cfg.uri_allow_list.split(",").map(v=>v.trim()).filter(Boolean):null;
 const required=["https://my.useonevault.com.br/auth/callback","https://my.useonevault.com.br/auth/callback?recovery=1","https://vault-app-ebon.vercel.app/auth/callback","https://vault-app-ebon.vercel.app/auth/callback?recovery=1","vault://callback","vault://callback?recovery=1"];
 const known=redirects?required.map(uri=>({uri,exact:redirects.includes(uri)})):null;
 const host=typeof cfg.smtp_host==="string"?cfg.smtp_host.trim().toLowerCase():null;
 const port=String(cfg.smtp_port??"");
 return {schema:1,scope:"auth-configuration-only",delivery:"not_tested",siteUrlOfficial:typeof cfg.site_url==="string"?cfg.site_url.replace(/\/$/,"")==="https://my.useonevault.com.br":null,
    smtp:{provider:host===null?null:host==="smtp.resend.com"?"resend":host==="smtp-relay.brevo.com"?"brevo":host?"other":"unset",port:["465","587","25","2525"].includes(port)?Number(port):null,officialSender:eq("smtp_admin_email","noreply@useonevault.com.br"),officialName:eq("smtp_sender_name","VAULT"),minimumIntervalSeconds:number("smtp_max_frequency"),emailRateLimit:number("rate_limit_email_sent")},
    auth:{emailEnabled:flags("external_email_enabled"),signupDisabled:flags("disable_signup"),automaticEmailConfirmation:flags("mailer_autoconfirm"),secureEmailChange:flags("mailer_secure_email_change_enabled"),googleEnabled:flags("external_google_enabled"),googleClientConfigured:present("external_google_client_id"),googleVerification:"not_observed",magicLinkUsage:"not_inferred"},
    redirects:{count:redirects?.length??null,wildcardCount:redirects?.filter(v=>v.includes("*")).length??null,exactRequired:known,otherCount:redirects?redirects.filter(v=>!required.includes(v)).length:null,review:"Exact absence is not failure; effective matching and callback tests are required."},
    templates};
}
function selfTest(){
 const secret="fixture-secret-never-print";
 const cfg={smtp_host:"smtp.resend.com",smtp_port:"465",smtp_admin_email:"noreply@useonevault.com.br",smtp_sender_name:"VAULT",smtp_pass:secret,site_url:"https://my.useonevault.com.br",external_google_enabled:true,external_google_client_id:secret,external_google_secret:secret,mailer_autoconfirm:false,mailer_notifications_password_changed_enabled:false,uri_allow_list:"vault://callback,https://example.invalid/"+secret,mailer_templates_recovery_content:'<a href="{{ .ConfirmationURL }}">Reset</a>',mailer_subjects_recovery:secret,mailer_templates_reauthentication_content:"{{ .Token }}",mailer_templates_email_change_content:"{{ .NewEmail }} {{ .Data.private }} {{ .SecretName }}"};
 const checks=[];
 const ok=(v,label)=>{if(!v)throw Error("FAIL: "+label);checks.push(label);};
 const a=auditConfig(cfg),r=a.templates.find(x=>x.id==="recovery"),e=a.templates.find(x=>x.id==="email_change");
 ok(a.smtp.provider==="resend"&&a.smtp.port===465,"provider and port");
 ok(a.smtp.officialSender&&a.smtp.officialName,"sender identity");
 ok(a.siteUrlOfficial===true,"official Site URL");
 ok(a.auth.automaticEmailConfirmation===false,"explicit false preserved");
 ok(a.auth.googleEnabled&&a.auth.googleClientConfigured,"Google flag without client ID");
 ok(a.auth.googleVerification==="not_observed","no fabricated Google verification");
 ok(a.auth.magicLinkUsage==="not_inferred","no fabricated Magic Link usage");
 ok(a.templates.find(x=>x.id==="password_changed_notification").enabled===false,"disabled security notification stays disabled");
 ok(a.templates.find(x=>x.id==="identity_linked_notification").enabled===null,"unknown flag stays unknown");
 ok(r.directConfirmationHref&&!r.actionLinkReviewRequired,"direct ConfirmationURL detected");
 ok(a.templates.find(x=>x.id==="reauthentication").actionLinkReviewRequired===false,"OTP contract");
 ok(e.hasUserMetadata&&e.unrecognizedVariableCount===1&&e.documentedVariables.includes("NewEmail"),"metadata and variable review");
 ok(a.redirects.count===2&&a.redirects.otherCount===1,"redirect summary");
 ok(a.redirects.exactRequired.find(x=>x.uri==="vault://callback").exact,"native callback");
 ok(!JSON.stringify(a).includes(secret)&&!JSON.stringify(a).includes("SecretName"),"no raw secret, subject, unknown variable name or unknown redirect");
 ok(a.delivery==="not_tested","config is not delivery");
 const empty=auditConfig({});
 ok(empty.smtp.provider===null&&empty.siteUrlOfficial===null&&empty.auth.googleEnabled===null,"missing remains unknown");
 ok(empty.templates.length===13&&empty.templates.every(t=>t.customBody===null),"inventory includes supported templates, no default inference");
 ok(empty.redirects.count===null,"unknown redirects");
 return checks;
}

const PROJECT_REF="gqxqbfkcgfhsqtwjlhvz";
async function dnsAudit(){
 const dns=require("node:dns/promises");
 const domain="useonevault.com.br";
 async function query(type,name){
  try{
   const records=await dns.resolve(name,type);
   if(type==="TXT"){
    const txt=records.map(x=>x.join(""));
    return {state:"observed",count:txt.length,spfCount:txt.filter(v=>/^v=spf1(?:\s|$)/i.test(v)).length,
      dmarcPolicies:txt.filter(v=>/^v=DMARC1(?:;|$)/i.test(v)).map(v=>/;\s*p=(none|quarantine|reject)(?:;|\s|$)/i.exec(v)?.[1]?.toLowerCase()??"unknown"),
      dkimKeyCount:txt.filter(v=>/(?:^|;)\s*p=\S+/i.test(v)&&!/^v=DMARC1/i.test(v)).length};
   }
   if(type==="MX")return {state:"observed",count:records.length,cloudflare:records.filter(x=>/(^|\.)mx\.cloudflare\.net\.?$/i.test(x.exchange)).length};
   return {state:"observed",count:records.length};
  }catch(e){return {state:["ENODATA","ENOTFOUND"].includes(e.code)?"not_found":"unknown",error:["ENODATA","ENOTFOUND","ETIMEOUT","SERVFAIL","REFUSED"].includes(e.code)?e.code:"resolution_error"};}
 }
 const checks=[["MX",domain],["TXT",domain],["TXT","_dmarc."+domain],["TXT","resend._domainkey."+domain],["CNAME","resend._domainkey."+domain],["MX","send."+domain],["TXT","send."+domain],["CNAME","send."+domain],["CNAME","rsend."+domain]];
 const entries=await Promise.all(checks.map(async([type,name])=>({type,name,...await query(type,name)})));
 return {scope:"public-dns-only",entries,delivery:"not_tested",note:"DNS records alone do not establish SPF/DKIM/DMARC alignment, delivered mail or account quotas."};
}
async function main(){
 const mode=process.argv[2];
 if(mode==="--self-test"){const checks=selfTest();console.log(JSON.stringify({mode,checks:checks.length,result:"PASS_SYNTHETIC",checksRun:checks},null,2));return;}
 if(mode==="--dns"){console.log(JSON.stringify(await dnsAudit(),null,2));return;}
 if(mode!=="--remote"){console.error("Use --self-test, --dns, or --remote.");process.exitCode=2;return;}
 const token=process.env.SUPABASE_ACCESS_TOKEN;
 if(!token){console.error("Administrative access unavailable: configure an existing authorized access token locally, never in chat or repository.");process.exitCode=2;return;}
 const response=await fetch("https://api.supabase.com/v1/projects/"+PROJECT_REF+"/config/auth",{method:"GET",headers:{Authorization:"Bearer "+token,Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!response.ok){console.error("Read-only Auth config request failed: HTTP "+response.status);process.exitCode=2;return;}
 const config=await response.json();
 console.log(JSON.stringify(auditConfig(config),null,2));
}
if(require.main===module)main().catch(()=>{console.error("Audit failed without printing credentials or response body.");process.exitCode=2;});
module.exports={auditConfig,selfTest};
