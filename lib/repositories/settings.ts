// lib/repositories/settings.ts
import { db } from "@/lib/db";
import { enfileirarOperacao, solicitarProcessamentoSync } from "@/lib/sync/enfileirarOperacao";
import type { AppSettings } from "@/lib/types";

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
    return {...material,first_detected_at:first.first_detected_at,occurrences:Math.max(...group.map(x=>x.occurrences||1)),
      state:state.state,state_updated_at:state.state_updated_at,resolved_at:state.resolved_at,closure_reason:state.closure_reason,
      snoozed_until:state.snoozed_until,last_seen_at:seen.last_seen_at,
      ...(feedbackKnown?{feedback:feedback.feedback,feedback_updated_at:feedback.feedback_updated_at,feedback_reset_at:feedback.feedback_reset_at}:{})};
  });
}

export async function readScopedBrainV5Settings(userId:string):Promise<{user_id:string;brain_v5_alert_ledger:Alert[]}> {
  const rows=await db.settings.where("user_id").equals(userId).toArray();
  return {user_id:userId,brain_v5_alert_ledger:mergeBrainV5SettingsLedger(rows,userId)};
}

export const settingsRepository = {
  async getByUserId(userId: string): Promise<AppSettings | null> {
    if (!userId) return null;
    return selectSettingsWriteTarget(await db.settings.where("user_id").equals(userId).toArray(),userId);
  },

  async getDefaultPersonId(userId: string): Promise<string | null> {
    if (!userId) return null;
    const rows = await db.settings.where("user_id").equals(userId).toArray();
    return selectDefaultPersonSettings(rows, userId)?.default_person_id || null;
  },

  async setDefaultPersonId(userId: string, personId: string): Promise<void> {
    if (!userId) throw new Error("User ID é obrigatório");

    // Select inside the same write transaction as the ledger writer; a
    // concurrent first-use initialization must not create a second local UUID.
    await db.transaction("rw", [db.settings, db.syncQueue], async () => {
      const rows = await db.settings.where("user_id").equals(userId).toArray();
      const existing = selectSettingsWriteTarget(rows, userId);
      const now = new Date().toISOString();

      if (!existing) {
        const id = crypto.randomUUID();
        const newSettings: AppSettings = {
          id,
          user_id: userId,
          default_person_id: personId,
          created_at: now,
          updated_at: now,
          synced: false,
        };

        await db.settings.add(newSettings);
        await enfileirarOperacao("settings", "add", newSettings, { dispatchSync: false });
      } else {
        const payload = {
          default_person_id: personId,
          updated_at: now,
          synced: false,
        };

        await db.settings.update(existing.id!, payload);
        // Mirror only the explicitly selected attribute across competing local UUIDs.
        // Other fields and their timestamps remain independent.
        for(const row of rows) if(row.user_id===userId && row.id!==existing.id && row.default_person_id!==personId)
          await db.settings.update(row.id,{default_person_id:personId});
        await enfileirarOperacao("settings", "update", {
          id: existing.id,
          user_id: userId,
          default_person_id: personId,
          updated_at: now,
        }, { dispatchSync: false });
      }
    });
    solicitarProcessamentoSync();
  },
};
