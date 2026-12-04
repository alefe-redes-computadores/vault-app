/** Presentation only. No clinical inference or treatment mutation. */
export const HOME_SHORTCUTS = {
  routine:{label:"Rotina de hoje",href:"/hoje"},
  prescriptions:{label:"Receitas",href:"/saude/renovacao"},
  supply:{label:"Fornecimento",href:"/saude/fornecimento"},
  symptoms:{label:"Registrar sintoma",href:"/saude/registros/novo?preset=sintoma"},
  pressure:{label:"Registrar pressão",href:"/saude/careflow/pressao?novo=1"},
  consultations:{label:"Consultas",href:"/saude/consultas"},
} as const;
export type HomeShortcut=keyof typeof HOME_SHORTCUTS;
export type HomeMode="auto"|"hybrid"|"fixed";
export type HomeContextChoice={mode:HomeMode;primary:HomeShortcut;secondary:HomeShortcut};
export type HomeContextPreference=HomeContextChoice&{person_id:string;revision:string};
export const HOME_DEFAULT:HomeContextChoice={mode:"auto",primary:"routine",secondary:"supply"};
export const isShortcut=(x:unknown):x is HomeShortcut=>typeof x==="string"&&Object.prototype.hasOwnProperty.call(HOME_SHORTCUTS,x);
export function validHomeChoice(x:unknown):x is HomeContextChoice{
  if(!x||typeof x!=="object")return false;
  const r=x as HomeContextChoice;
  return ["auto","hybrid","fixed"].includes(r.mode)&&isShortcut(r.primary)&&isShortcut(r.secondary)&&r.primary!==r.secondary;
}
export function validPreference(x:unknown):x is HomeContextPreference{
  if(!validHomeChoice(x))return false;
  const r=x as HomeContextPreference;
  return typeof r.person_id==="string"&&!!r.person_id&&typeof r.revision==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z\|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(r.revision)&&Number.isFinite(Date.parse(r.revision.split("|")[0]))&&new Date(r.revision.split("|")[0]).toISOString()===r.revision.split("|")[0];
}
type SettingsRow={user_id:string;home_context_preferences?:HomeContextPreference[]};
export function mergeHomeContextPreferences(rows:readonly SettingsRow[],userId:string):HomeContextPreference[]{
  const result=new Map<string,HomeContextPreference>();
  for(const row of rows)if(row.user_id===userId&&Array.isArray(row.home_context_preferences))for(const p of row.home_context_preferences){
    if(!validPreference(p))continue;
    const old=result.get(p.person_id);
    if(!old||p.revision>old.revision||p.revision===old.revision&&[p.mode,p.primary,p.secondary].join("|")>[old.mode,old.primary,old.secondary].join("|"))
      result.set(p.person_id,{person_id:p.person_id,revision:p.revision,mode:p.mode,primary:p.primary,secondary:p.secondary});
  }
  return [...result.values()].sort((a,b)=>a.person_id.localeCompare(b.person_id));
}
export type HomeUse = Partial<Record<HomeShortcut,{days:string[]}>> & {resetAt?:string};
/** Presentation evidence only; contains no clinical record IDs or content. */
export type HomeUseFact={shortcut:HomeShortcut;at:string};
const civil=(d:string)=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+"T12:00:00Z").toISOString().slice(0,10)===d;
export function pruneHomeUse(value:unknown,today:string):HomeUse{
  const out:HomeUse={};if(!value||typeof value!=="object"||!civil(today))return out;
  const start=new Date(Date.parse(today+"T12:00:00Z")-13*86400000).toISOString().slice(0,10);
  const reset=(value as HomeUse).resetAt;
  // UTC timestamps may be one civil day ahead of the device near midnight.
  const next=new Date(Date.parse(today+"T12:00:00Z")+86400000).toISOString().slice(0,10);
  if(typeof reset==="string"&&Number.isFinite(Date.parse(reset))&&civil(reset.slice(0,10))&&reset.slice(0,10)>=start&&reset.slice(0,10)<=next)out.resetAt=reset;
  for(const key of Object.keys(HOME_SHORTCUTS) as HomeShortcut[]){
    const days=(value as HomeUse)[key]?.days;
    if(Array.isArray(days)){const retained=[...new Set(days.filter(d=>typeof d==="string"&&civil(d)&&d>=start&&d<=today))].sort();if(retained.length)out[key]={days:retained};}
  }return out;
}
export function recordHomeUse(value:unknown,key:HomeShortcut,today:string):HomeUse{
  const out=pruneHomeUse(value,today);if(!civil(today)||!isShortcut(key))return out;
  out[key]={days:[...new Set([...(out[key]?.days??[]),today])].sort()};return out;
}
/** Combine existing owner-scoped facts with local access days, without persisting clinical events. */
export function mergeHomeUseFacts(usage:HomeUse,facts:readonly HomeUseFact[],today:string):HomeUse{
  const out=pruneHomeUse(usage,today);
  for(const fact of facts){
    if(!isShortcut(fact.shortcut)||typeof fact.at!=="string")continue;
    const day=fact.at.slice(0,10);if(!civil(day)||day>today)continue;
    if(fact.at.length!==10&&!Number.isFinite(Date.parse(fact.at)))continue;
    if(out.resetAt&&(fact.at.length===10?day<=out.resetAt.slice(0,10):Date.parse(fact.at)<=Date.parse(out.resetAt)))continue;
    const days=out[fact.shortcut]?.days??[];if(!days.includes(day))out[fact.shortcut]={days:[...days,day]};
  }
  return pruneHomeUse(out,today);
}
/** Require repeated use on distinct days and a two-day advantage over default.
 * A click cannot promote a clinical episode, nor influence urgent actions. */
export function homeShortcutPair(choice:HomeContextChoice,usage:HomeUse,today:string):[HomeShortcut,HomeShortcut]{
  const p=validHomeChoice(choice)?choice:HOME_DEFAULT;if(p.mode==="fixed")return [p.primary,p.secondary];
  const history=pruneHomeUse(usage,today);const count=(k:HomeShortcut)=>history[k]?.days.length??0;
  const rank=(Object.keys(HOME_SHORTCUTS) as HomeShortcut[]).sort((a,b)=>count(b)-count(a)||a.localeCompare(b));
  const pick=(fallback:HomeShortcut,exclude?:HomeShortcut)=>{
    const base=fallback!==exclude?fallback:([HOME_DEFAULT.primary,HOME_DEFAULT.secondary,...rank].find(k=>k!==exclude)!);
    // Acute-entry shortcuts must not become a permanent routine through clicks alone.
    return rank.find(k=>k!==exclude&&k!=="symptoms"&&k!=="pressure"&&count(k)>=3&&count(k)>=count(base)+2)??base;
  };
  const first=p.mode==="hybrid"?p.primary:pick(HOME_DEFAULT.primary);
  return [first,pick(p.mode==="hybrid"?p.secondary:HOME_DEFAULT.secondary,first)];
}

/** Only whitelisted navigation categories, never URLs with clinical IDs. */
export function homeShortcutFromHref(href:string):HomeShortcut|null{
  const path=href.split("?")[0];
  if(path==="/hoje")return "routine";
  if(path.startsWith("/saude/renovacao")||path.startsWith("/saude/documentos"))return "prescriptions";
  if(path.startsWith("/saude/retiradas")||path.startsWith("/saude/fornecimento"))return "supply";
  if(path==="/saude/registros/novo"&&new URLSearchParams(href.split("?")[1]??"").get("preset")==="sintoma"||path.startsWith("/saude/careflow/sintomas"))return "symptoms";
  if(path.startsWith("/saude/careflow/pressao")||href==="/saude/registros?foco=pressao")return "pressure";
  if(path.startsWith("/saude/consultas"))return "consultations";
  return null;
}
export const HOME_USE_EVENT="vault:home-use-changed";
const usageKey=(u:string,p:string)=>u&&p?"vault:home-use:v1:"+JSON.stringify([u,p]):null;
export function readHomeUse(user:string,person:string,today:string):HomeUse{
  const key=usageKey(user,person);if(!key||typeof window==="undefined")return {};
  try{return pruneHomeUse(JSON.parse(window.localStorage.getItem(key)??"null"),today)}catch{return {}}
}
export function learnHomeNavigation(user:string,person:string,today:string,href:string):void{
  const key=usageKey(user,person),shortcut=homeShortcutFromHref(href);if(!key||!shortcut||typeof window==="undefined")return;
  try{const old=readHomeUse(user,person,today);const next=recordHomeUse(old,shortcut,today);if(JSON.stringify(old)===JSON.stringify(next))return;
    window.localStorage.setItem(key,JSON.stringify(next));window.dispatchEvent(new Event(HOME_USE_EVENT));}catch{/* preference learning must not block navigation */}
}
export function clearHomeUse(user:string,person:string):boolean{
  const key=usageKey(user,person);if(!key||typeof window==="undefined")return false;
  try{window.localStorage.setItem(key,JSON.stringify({resetAt:new Date().toISOString()}));window.dispatchEvent(new Event(HOME_USE_EVENT));return true}catch{return false}
}
export type HomeActionChoice={key:string;label:string;href:string;shortcut?:HomeShortcut};
export function selectHomeActions(choice:HomeContextChoice,usage:HomeUse,today:string,contextual:HomeActionChoice|null):[HomeActionChoice,HomeActionChoice]{
  const [primary,secondary]=homeShortcutPair(choice,usage,today);
  const action=(key:HomeShortcut):HomeActionChoice=>({key,...HOME_SHORTCUTS[key],shortcut:key});
  if(choice.mode==="fixed"||!contextual)return [action(primary),action(secondary)];
  const same=(key:HomeShortcut)=>contextual.shortcut===key||homeShortcutFromHref(contextual.href)===key||HOME_SHORTCUTS[key].href===contextual.href;
  const alternate=([secondary,primary,HOME_DEFAULT.primary,HOME_DEFAULT.secondary,...Object.keys(HOME_SHORTCUTS)] as HomeShortcut[]).find(k=>!same(k))!;
  if(choice.mode==="hybrid")return [action(primary),same(primary)?action(secondary):contextual];
  // A contextual promotion of an already visible secondary category keeps the first slot stable.
  if(same(secondary)&&!same(primary))return [action(primary),contextual];
  return [contextual,action(alternate)];
}

/** The receipt must include every requested preference, or a valid newer revision. */
export function homePreferencesAcknowledged(expected:unknown,received:unknown):boolean{
  if(!Array.isArray(expected)||!Array.isArray(received)||!expected.every(validPreference)||!received.every(validPreference))return false;
  if(new Set(received.map(p=>p.person_id)).size!==received.length)return false;
  return expected.every(p=>received.some(q=>q.person_id===p.person_id&&(q.revision>p.revision||(q.revision===p.revision&&q.mode===p.mode&&q.primary===p.primary&&q.secondary===p.secondary))));
}
