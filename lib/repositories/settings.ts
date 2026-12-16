import { mergeInboxCommunications } from "@/lib/notification-inbox/domain";
import type { BrainV5Episode, BrainV5MaterialChange } from "@/lib/health-intelligence/brain-v5";
// lib/repositories/settings.ts
import { db } from "@/lib/db";
import { mergeHomeContextPreferences, validHomeChoice, type HomeContextChoice } from "@/lib/home/context-preferences";
import {mergeExperiencePreferences,nextExperiencePreference,validExperienceValue,type ExperienceKey,type ExperienceValue} from "@/lib/preferences/experience";
import { enfileirarOperacao, solicitarProcessamentoSync } from "@/lib/sync/enfileirarOperacao";
import type { AppSettings, HealthIntelligenceDecision, SyncQueueItem } from "@/lib/types";

/** A revision is created only by an explicit preference writer. The random
 * suffix breaks simultaneous-clock ties across devices without a global counter.
 * Legacy rows deliberately have no fabricated selection date. */
export function validDefaultPersonRevision(value:unknown):value is string {
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z\|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value))return false;
  const time=value.split("|")[0];const stamp=Date.parse(time);
  return Number.isFinite(stamp)&&new Date(stamp).toISOString()===time;
}
const revision=(row:AppSettings)=>validDefaultPersonRevision(row.default_person_revision)?row.default_person_revision:"";
const lexical=(a:string,b:string)=>a===b?0:a<b?-1:1;

/** Hybrid ordering token, not an event timestamp. A new explicit choice must
 * succeed even after observing a remote clock ahead of this device. */
export function nextDefaultPersonRevision(rows:readonly AppSettings[],userId:string,now:string,nonce:string):string {
  const last=rows.filter(row=>row.user_id===userId).map(revision).sort().at(-1);
  const previous=last?Date.parse(last.split("|")[0]):0;
  const current=Date.parse(now);
  const result=new Date(Math.max(current,previous+1)).toISOString()+"|"+nonce;
  if(!validDefaultPersonRevision(result))throw Error("Revisão de preferência inválida.");
  return result;
}

// IndexedDB can temporarily contain a locally created row and the remote
// canonical UUID. Primary-key order is not preference recency. Preserve every
// row (including its ledger); select the latest explicit preference by account.
export function selectDefaultPersonSettings(rows: readonly AppSettings[], userId: string): AppSettings | null {
  const time = (value: string | undefined) => {
    const result = Date.parse(value || "");
    return Number.isFinite(result) ? result : Number.NEGATIVE_INFINITY;
  };
  return rows.filter(row => row.user_id === userId && !!row.default_person_id)
    .sort((a,b) => {
      const ar=revision(a),br=revision(b);
      if(ar!==br)return lexical(br,ar);
      // A stamped selection is independent of later changes to the physical row.
      if(ar)return lexical(a.default_person_id!,b.default_person_id!)||lexical(a.id,b.id);
      const at = time(a.updated_at), bt = time(b.updated_at);
      if (at !== bt) return bt > at ? 1 : -1;
      const ac = time(a.created_at), bc = time(b.created_at);
      if (ac !== bc) return bc > ac ? 1 : -1;
      return a.id.localeCompare(b.id);
    })[0] ?? null;
}


/** Settings UUIDs are physical storage, not a second account or clinical ledger. */
export function selectSettingsWriteTarget(rows: readonly AppSettings[], userId: string): AppSettings | null {
  return selectDefaultPersonSettings(rows,userId) ?? rows.filter(row=>row.user_id===userId)
    .sort((a,b)=>String(b.updated_at||"").localeCompare(String(a.updated_at||""))||a.id.localeCompare(b.id))[0] ?? null;
}

type Alert = NonNullable<AppSettings["brain_v5_alert_ledger"]>[number];
const stamp = (value?:string) => { const n=Date.parse(value||""); return Number.isFinite(n)?n:-Infinity; };
const latest = (rows:Alert[], score:(row:Alert)=>number) => rows.reduce((best,row)=>score(row)>score(best)?row:best);

// Preserve real observations from parallel writers. Canonical object order makes
// replay idempotent even when JSON storage reorders keys.
function stableRevision(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableRevision);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,stableRevision(v)]));
  return value;
}
function mergeMaterialChanges(changes: BrainV5MaterialChange[]): BrainV5MaterialChange[] {
  const byIdentity = new Map<string, BrainV5MaterialChange>();
  for (const change of changes) {
    const identity=JSON.stringify(stableRevision(change));
    if (!byIdentity.has(identity)) byIdentity.set(identity, change);
  }
  return [...byIdentity.entries()].sort(([a,x],[b,y])=>x.at.localeCompare(y.at)||a.localeCompare(b)).map(([,change])=>change);
}
function mergeBrainV5Episodes(episodes: BrainV5Episode[]): BrainV5Episode[] {
  const byEpisode = new Map<number, BrainV5Episode>();
  for (const episode of episodes) {
    const existing = byEpisode.get(episode.episode);
    const winner = !existing || episode.closed_at > existing.closed_at ? episode : existing;
    const changes = mergeMaterialChanges([...(existing?.material_changes ?? []), ...(episode.material_changes ?? [])]);
    byEpisode.set(episode.episode, {...winner, ...(changes.length ? {material_changes:changes} : {})});
  }
  return [...byEpisode.values()].sort((a,b)=>a.episode-b.episode);
}

/** One logical ledger per account. Never let an unrelated settings updated_at
 * decide the state of an alert. Merge only identical (person,key,episode)
 * identities; independent signals survive. No synthetic dates or new episodes. */
export function mergeBrainV5SettingsLedger(rows:readonly AppSettings[],userId:string):Alert[] {
  const owned=rows.filter(row=>row.user_id===userId);
  if(owned.length<=1) return Array.isArray(owned[0]?.brain_v5_alert_ledger)?owned[0].brain_v5_alert_ledger:[];
  const ordered=[...owned].sort((a,b)=>a.id.localeCompare(b.id));
  const groups=new Map<string,Alert[]>();
  for(const row of ordered) for(const entry of Array.isArray(row.brain_v5_alert_ledger)?row.brain_v5_alert_ledger:[]) {
    if(!entry?.person_id||!entry.key)continue;
    const key=JSON.stringify([entry.person_id,entry.key]);
    const group=groups.get(key)||[];group.push(entry);groups.set(key,group);
  }
  return [...groups.values()].map(all=>{
    if(all.length===1)return all[0];
    const episode=Math.max(...all.map(x=>x.episode||1));
    const group=all.filter(x=>(x.episode||1)===episode);
    if(group.every(x=>JSON.stringify(x)===JSON.stringify(group[0]))&&all.length===group.length)return group[0];
    const material=latest(group,x=>stamp(x.last_detected_at));
    const state=latest(group,x=>Number.isFinite(stamp(x.state_updated_at))?stamp(x.state_updated_at):Math.max(stamp(x.resolved_at),stamp(x.feedback_updated_at),stamp(x.feedback_reset_at),stamp(x.last_detected_at)));
    const feedback=latest(group,x=>Math.max(stamp(x.feedback_updated_at),stamp(x.feedback_reset_at)));
    const seen=latest(group,x=>stamp(x.last_seen_at));
    const first=all.reduce((best,row)=>Number.isFinite(stamp(row.first_detected_at))&&(!Number.isFinite(stamp(best.first_detected_at))||stamp(row.first_detected_at)<stamp(best.first_detected_at))?row:best);
    const feedbackKnown=Number.isFinite(Math.max(stamp(feedback.feedback_updated_at),stamp(feedback.feedback_reset_at)));
    const previousEpisodes = mergeBrainV5Episodes(all.flatMap(item=>item.previous_episodes ?? [])).map(item=>{
      // Only enrich an already documented closed episode; do not invent a closure.
      const changes=mergeMaterialChanges([...(item.material_changes ?? []), ...all.filter(row=>(row.episode||1)===item.episode).flatMap(row=>row.episode_material_changes ?? [])]);
      return changes.length?{...item,material_changes:changes}:item;
    });
    const currentChanges=mergeMaterialChanges(group.flatMap(item=>item.episode_material_changes ?? []));
    const reviewed = latest(group.filter(item=>item.material_fingerprint===material.material_fingerprint&&item.last_detected_at===material.last_detected_at&&(item.occurrences||1)===(material.occurrences||1)),x=>stamp(x.reviewed_at));
    return {...material,reviewed_at:reviewed.reviewed_at,
       ...(currentChanges.length ? {episode_material_changes:currentChanges} : {}),
      ...(previousEpisodes.length ? {previous_episodes:previousEpisodes} : {}),first_detected_at:first.first_detected_at,occurrences:Math.max(...group.map(x=>x.occurrences||1)),
      state:state.state,state_updated_at:state.state_updated_at,resolved_at:state.resolved_at,closure_reason:state.closure_reason,
      snoozed_until:state.snoozed_until,last_seen_at:seen.last_seen_at,
      ...(feedbackKnown?{feedback:feedback.feedback,feedback_updated_at:feedback.feedback_updated_at,feedback_reset_at:feedback.feedback_reset_at}:{})};
  });
}

export async function readScopedBrainV5Settings(userId:string):Promise<{user_id:string;brain_v5_alert_ledger:Alert[]}> {
  const rows=await db.settings.where("user_id").equals(userId).toArray();
  return {user_id:userId,brain_v5_alert_ledger:mergeBrainV5SettingsLedger(rows,userId)};
}

/** Preserve V4 decisions across physical settings aliases and incoming snapshots. */
export function mergeHealthIntelligenceDecisions(rows:readonly AppSettings[],userId:string):HealthIntelligenceDecision[] {
  const normalized=(value?:string|null)=>String(value??"").trim().normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/\s+/g," ");
  const result=new Map<string,HealthIntelligenceDecision>();
  for(const row of rows)if(row.user_id===userId&&Array.isArray(row.health_intelligence_decisions))for(const item of row.health_intelligence_decisions){
    const key=JSON.stringify([item.person_id,item.entity_type,item.entity_id,item.issue_key,normalized(item.detected_value),normalized(item.suggested_value)]);
    const previous=result.get(key);
    if(!previous||stamp(item.reviewed_at)>stamp(previous.reviewed_at))result.set(key,item);
  }
  return [...result.values()];
}

/** Same-ID ingress: preserve newer local generic fields and reconcile the
 * preference and Brain memory independently. Only an account-owned row can
 * participate. Caller holds the settings/syncQueue transaction. */
export function mergeIncomingSettings(local:AppSettings|undefined,remote:AppSettings,userId:string,pending:boolean):AppSettings {
  if(remote.user_id!==userId||!remote.id||local&&(local.user_id!==userId||local.id!==remote.id))throw Error("Settings de outra conta ou identidade.");
  if(!local)return {...remote,synced:true};
  const preserve=pending||local.synced===false||stamp(local.updated_at)>=stamp(remote.updated_at);
  const result:AppSettings=preserve?{...local}:{...local,...remote,synced:true};
  const chosen=pending&&!revision(local)&&!revision(remote)&&local.default_person_id?local:selectDefaultPersonSettings([local,remote],userId);
  if(chosen){
    result.default_person_id=chosen.default_person_id;
    result.default_person_revision=chosen.default_person_revision;
  }
  if(Array.isArray(local.brain_v5_alert_ledger)||Array.isArray(remote.brain_v5_alert_ledger))
    result.brain_v5_alert_ledger=mergeBrainV5SettingsLedger([local,remote],userId);
  if(Array.isArray(local.health_intelligence_decisions)||Array.isArray(remote.health_intelligence_decisions))
    result.health_intelligence_decisions=mergeHealthIntelligenceDecisions([local,remote],userId);
  if(Array.isArray(local.notification_inbox)||Array.isArray(remote.notification_inbox)) result.notification_inbox=mergeInboxCommunications([local.notification_inbox,remote.notification_inbox],userId);
  if(Array.isArray(local.home_context_preferences)||Array.isArray(remote.home_context_preferences)) result.home_context_preferences=mergeHomeContextPreferences([local,remote],userId);
  if(Array.isArray(local.experience_preferences)||Array.isArray(remote.experience_preferences)) result.experience_preferences=mergeExperiencePreferences([local,remote],userId);
  return result;
}

/** Transport-only proof of the exact row read by the existing CAS writer.
 * Queued snapshots are included even if their physical local alias disappeared.
 * A missing field is not an instruction to clear the other ledger. */
export function buildSettingsLedgerPatch(queued:AppSettings,rows:readonly AppSettings[],remoteRows:readonly AppSettings[],remote:AppSettings|undefined):Record<string,unknown> {
  if(!queued.user_id||remoteRows.some(row=>row.user_id!==queued.user_id)||remote&&remote.user_id!==queued.user_id)throw Error("Settings ledger scope mismatch.");
  const candidates=[...rows,...remoteRows,queued];
  const patch:Record<string,unknown>={};
  if(Object.prototype.hasOwnProperty.call(queued,"brain_v5_alert_ledger"))
    patch.brain_v5_alert_ledger=mergeBrainV5SettingsLedger(candidates,queued.user_id);
  if(Object.prototype.hasOwnProperty.call(queued,"health_intelligence_decisions"))
    patch.health_intelligence_decisions=mergeHealthIntelligenceDecisions(candidates,queued.user_id);
  if(Object.prototype.hasOwnProperty.call(queued,"home_context_preferences")) patch.home_context_preferences=mergeHomeContextPreferences(candidates,queued.user_id);
  if(Object.prototype.hasOwnProperty.call(queued,"experience_preferences")) patch.experience_preferences=mergeExperiencePreferences(candidates,queued.user_id);
  if(Object.prototype.hasOwnProperty.call(queued,"notification_inbox")) patch.notification_inbox=mergeInboxCommunications(candidates.filter(row=>row.user_id===queued.user_id).map(row=>row.notification_inbox),queued.user_id);
  // Even preference-only/no-op transport must prove the new writer: an old V4
  // queue can omit its decision from the request, and cannot receive a false ACK.
  patch.settings_ledger_cas=remote?(remote.updated_at||"null"):"insert";
  return patch;
}

/** Only the exact previous-writer containment receipt is eligible for upgrade
 * replay. Never retry a foreign item, delete, scope violation, or generic failure. */
export function canReplayObsoleteSettingsWriter(item:SyncQueueItem,userId:string):boolean {
  return !!userId&&item.table==="settings"&&(item.operation==="add"||item.operation==="update")&&
    item.payload.user_id===userId&&
    typeof item.payload.id==="string"&&!!item.payload.id&&
    typeof item.error==="string"&&item.error.includes("VAULT_SETTINGS_LEDGER_GUARD: obsolete writer; ledger not acknowledged");
}

export const settingsRepository = {
  /** Presentation only; local transaction and existing settings outbox/CAS. */
  async setExperiencePreference<K extends ExperienceKey>(userId:string,key:K,value:ExperienceValue<K>,guard:()=>void=()=>{}):Promise<boolean>{
    if(!userId||!validExperienceValue(key,value))throw Error("Preferência inválida.");
    guard();
    const changed=await db.transaction("rw",[db.settings,db.syncQueue],async()=>{
      guard();
      const rows=await db.settings.where("user_id").equals(userId).toArray();
      guard();
      const existing=selectSettingsWriteTarget(rows,userId);
      const choices=mergeExperiencePreferences(rows,userId);
      if(choices.some(item=>item.key===key&&item.value===value))return false;
      const now=new Date().toISOString();
      const choice=nextExperiencePreference(choices,key,value,now,crypto.randomUUID());
      const experience_preferences=[...choices.filter(item=>item.key!==key),choice];
      const payload={id:existing?.id??crypto.randomUUID(),user_id:userId,experience_preferences,updated_at:now,synced:false};
      if(existing)await db.settings.update(existing.id,payload);
      else await db.settings.add({...payload,created_at:now});
      await enfileirarOperacao("settings",existing?"update":"add",payload,{dispatchSync:false});
      guard();
      return true;
    });
    if(changed)solicitarProcessamentoSync();
    return changed;
  },
  async setHomeContextPreference(userId:string,personId:string,choice:HomeContextChoice):Promise<void>{
    if(!userId||!personId||!validHomeChoice(choice))throw Error("Preferência inválida.");
    await db.transaction("rw",[db.settings,db.persons,db.syncQueue],async()=>{
      const person=await db.persons.get(personId);
      if(!person||person.user_id!==userId)throw Error("Pessoa fora da conta.");
      const rows=await db.settings.where("user_id").equals(userId).toArray();
      const existing=selectSettingsWriteTarget(rows,userId);
      const all=mergeHomeContextPreferences(rows,userId);
      const previous=all.find(p=>p.person_id===personId);
      const now=new Date().toISOString();
      const revision=new Date(Math.max(Date.parse(now),previous?Date.parse(previous.revision.split("|")[0])+1:0)).toISOString()+"|"+crypto.randomUUID();
      const home_context_preferences=[...all.filter(p=>p.person_id!==personId),{person_id:personId,revision,mode:choice.mode,primary:choice.primary,secondary:choice.secondary}];
      const payload={id:existing?.id??crypto.randomUUID(),user_id:userId,home_context_preferences,updated_at:now,synced:false};
      if(existing)await db.settings.update(existing.id,payload);
      else await db.settings.add({...payload,created_at:now});
      await enfileirarOperacao("settings",existing?"update":"add",payload,{dispatchSync:false});
    });
    solicitarProcessamentoSync();
  },
  async getByUserId(userId: string): Promise<AppSettings | null> {
    if (!userId) return null;
    return selectSettingsWriteTarget(await db.settings.where("user_id").equals(userId).toArray(),userId);
  },

  async getDefaultPersonId(userId: string): Promise<string | null> {
    if (!userId) return null;
    const rows = await db.settings.where("user_id").equals(userId).toArray();
    return selectDefaultPersonSettings(rows, userId)?.default_person_id || null;
  },

  async setDefaultPersonId(userId: string, personId: string, options:{explicit?:boolean;assertCurrent?:()=>void}={}): Promise<void> {
    if (!userId || !personId) throw new Error("User ID e pessoa são obrigatórios");

    // Select inside the same write transaction as the ledger writer; a
    // concurrent first-use initialization must not create a second local UUID.
    const guard=options.assertCurrent??(()=>{});
    guard();
    await db.transaction("rw", [db.settings, db.syncQueue,...(options.assertCurrent?[db.persons]:[])], async () => {
      guard();
      if(options.assertCurrent&&(await db.persons.get(personId))?.user_id!==userId)throw Error("Pessoa fora da conta ativa.");
      guard();
      const rows = await db.settings.where("user_id").equals(userId).toArray();
      guard();
      const existing = selectSettingsWriteTarget(rows, userId);
      const now = new Date().toISOString();
      // Bootstrap is not evidence of an explicit selection, and must not overwrite a known preference.
      if(options.explicit===false&&selectDefaultPersonSettings(rows,userId))return;
      const selectionRevision = options.explicit===false?undefined:nextDefaultPersonRevision(rows,userId,now,crypto.randomUUID());

      if (!existing) {
        const id = crypto.randomUUID();
        const newSettings: AppSettings = {
          id,
          user_id: userId,
          default_person_id: personId,
          default_person_revision: selectionRevision,
          created_at: now,
          updated_at: now,
          synced: false,
        };

        await db.settings.add(newSettings);
        await enfileirarOperacao("settings", "add", newSettings, { dispatchSync: false });
      } else {
        const payload = {
          default_person_id: personId,
          default_person_revision: selectionRevision,
          updated_at: now,
          synced: false,
        };

        await db.settings.update(existing.id!, payload);
        // Mirror only the explicitly selected attribute across competing local UUIDs.
        // Other fields and their timestamps remain independent.
        for(const row of rows) if(row.user_id===userId && row.id!==existing.id)
          await db.settings.update(row.id,{default_person_id:personId,default_person_revision:selectionRevision});
        await enfileirarOperacao("settings", "update", {
          id: existing.id,
          user_id: userId,
          default_person_id: personId,
          default_person_revision: selectionRevision,
          updated_at: now,
        }, { dispatchSync: false });
      }
      guard();
    });
    solicitarProcessamentoSync();
  },
};
