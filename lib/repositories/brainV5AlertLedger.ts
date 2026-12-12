import { db, safeAddSettings, safeUpdateSettings } from "@/lib/db";
import { enfileirarOperacao, solicitarProcessamentoSync } from "@/lib/sync/enfileirarOperacao";
import type { AppSettings } from "@/lib/types";
import type { HealthInsight } from "@/lib/health-insights";
import { brainV5Key, brainV5RequiresAttention, brainV5ProtectsCondition, brainV5AllowsUserLifecyclePatch, reconcileBrainV5, recordBrainV5Review, brainV5ReviewVersion, type BrainV5Alert, type BrainV5Feedback, type BrainV5State } from "@/lib/health-intelligence/brain-v5";
import { mergeBrainV5SettingsLedger, selectSettingsWriteTarget, readScopedBrainV5Settings } from "./settings";
type Settings = AppSettings & { brain_v5_alert_ledger?: BrainV5Alert[] };

/** Read, reconcile and queue atomically, using the latest persisted feedback. */
async function updateLedger(userId: string, transform: (current: BrainV5Alert[]) => BrainV5Alert[]) {
  if (!userId) throw new Error("Conta não identificada.");
  let changed = false;
  const result = await db.transaction("rw", [db.settings, db.syncQueue], async () => {
    const rows = await db.settings.where("user_id").equals(userId).toArray();
    const old = selectSettingsWriteTarget(rows,userId);
    const current = mergeBrainV5SettingsLedger(rows,userId);
    const next = transform(current);
    if (JSON.stringify(next) === JSON.stringify(current)) return current;
    const now = new Date().toISOString();
    let id: string;
    if (old) {
      id = old.id;
      await safeUpdateSettings(id, { brain_v5_alert_ledger: next, updated_at: now, synced: false } as Partial<Settings>);
    } else {
      // safeAddSettings generates the ID: queue the actual saved row.
      id = await safeAddSettings({ user_id: userId, brain_v5_alert_ledger: next } as Settings);
    }
    const saved = await db.settings.get(id) as Settings | undefined;
    if (!saved) throw new Error("Não foi possível salvar a memória do cérebro.");
    // Keep existing local aliases coherent without overwriting preference or other attributes.
    for(const row of rows) if(row.user_id===userId && row.id!==id)
      await db.settings.update(row.id,{brain_v5_alert_ledger:next});
    await enfileirarOperacao("settings", old ? "update" : "add", {id:saved.id,user_id:userId,updated_at:saved.updated_at,brain_v5_alert_ledger:next}, { dispatchSync: false });
    changed = true;
    return next;
  });
  if (changed) solicitarProcessamentoSync();
  return result;
}
type Patch = Partial<Pick<BrainV5Alert, "state" | "feedback" | "feedback_updated_at" | "last_seen_at" | "resolved_at" | "snoozed_until" | "closure_reason">>;
const mutate = (userId: string, personId: string, key: string, patch: Patch) => updateLedger(userId, (all) => {
  const now = new Date().toISOString();
  return all.map((item) => item.person_id === personId && item.key === key && brainV5AllowsUserLifecyclePatch(item,patch)
    ? { ...item, ...patch, ...(patch.state!==undefined?{state_updated_at:now}:{}), last_seen_at: patch.last_seen_at ?? item.last_seen_at ?? now } : item);
});
const mutateMany = (userId: string, personId: string, keys: readonly string[], patch: Patch) => updateLedger(userId, (all) => {
  const now = new Date().toISOString(), owned = new Set(keys);
  return all.map((item) => item.person_id === personId && owned.has(item.key) &&
    !(patch.snoozed_until && brainV5RequiresAttention(item)) && brainV5AllowsUserLifecyclePatch(item,patch)
    ? { ...item, ...patch, ...(patch.state!==undefined?{state_updated_at:now}:{}), last_seen_at: patch.last_seen_at ?? item.last_seen_at ?? now } : item);
});
export const brainV5AlertLedgerRepository = {
  async getAll(userId: string) { return (await readScopedBrainV5Settings(userId)).brain_v5_alert_ledger; },
  reconcile(userId: string, personId: string, insights: HealthInsight[],isCurrent:()=>boolean=()=>true, unknownStockIds?: ReadonlySet<string>) {
    return updateLedger(userId, (current) => isCurrent()?reconcileBrainV5(personId, insights, current, undefined, { unknownStockIds }):current);
  },
  // M95: safely merge only confirmed-quantity insights. Do not resolve other Brain families.
  reconcileDoseSafetyEpisodes(userId: string, personId: string, insights: HealthInsight[]) {
    return updateLedger(userId, (current) => {
      const currentEpisodes = insights.filter(item => item.id.startsWith("quantidade-confirmada-"));
      const now = new Date().toISOString();
      const merged = reconcileBrainV5(personId, currentEpisodes, current, now, { complete: false });
      const activeKeys = new Set(currentEpisodes.map(item => brainV5Key(personId, item)));
      return merged.map(item => item.person_id === personId &&
        item.insight_id.startsWith("quantidade-confirmada-") &&
        !activeKeys.has(item.key) && item.state !== "resolved"
        ? { ...item, state: "resolved" as const, state_updated_at:now,resolved_at: now, closure_reason: "dose_episode_not_reported" as const }
        : item);
    });
  },
  mutate,
  mutateMany,
  review(userId: string, personId: string, alert: Pick<BrainV5Alert, "key" | "episode" | "material_fingerprint" | "last_detected_at" | "occurrences">) {
    return updateLedger(userId, all => recordBrainV5Review(all, personId, alert.key, alert.episode, brainV5ReviewVersion(alert), new Date().toISOString()));
  },
  markSeen(userId: string, personId: string, key: string) { return mutate(userId, personId, key, { last_seen_at: new Date().toISOString() }); },
  markSeenMany(userId: string, personId: string, keys: readonly string[]) { return mutateMany(userId, personId, keys, { last_seen_at: new Date().toISOString() }); },
  feedback(userId: string, personId: string, key: string, feedback: BrainV5Feedback) {
    return mutate(userId, personId, key, { feedback, feedback_updated_at: new Date().toISOString(), state: feedback === "review_later" ? "monitoring" : "acknowledged", snoozed_until: undefined });
  },
  feedbackMany(userId: string, personId: string, keys: readonly string[], feedback: BrainV5Feedback) {
    return mutateMany(userId, personId, keys, { feedback, feedback_updated_at: new Date().toISOString(), state: feedback === "review_later" ? "monitoring" : "acknowledged", snoozed_until: feedback === "review_later" ? undefined : undefined });
  },
  snoozeMany(userId: string, personId: string, keys: readonly string[], until: string) {
    const date = new Date(until);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) throw new Error("Escolha uma data futura para revisar.");
    return mutateMany(userId, personId, keys, { feedback: "review_later", feedback_updated_at: new Date().toISOString(), state: "monitoring", snoozed_until: date.toISOString() });
  },
  feedbackForInsight(userId: string, personId: string, insight: HealthInsight, feedback: BrainV5Feedback) {
    return updateLedger(userId, (all) => {
      const key = brainV5Key(personId, insight);
      const previous = all.filter((item) => item.person_id === personId && item.key === key);
      const entry = reconcileBrainV5(personId, [insight], previous)[0];
      if(brainV5ProtectsCondition(entry))return [...all.filter((item)=>item.key!==key),entry];
      return [...all.filter((item) => item.key !== key), { ...entry, feedback,
        feedback_updated_at: new Date().toISOString(), state_updated_at:new Date().toISOString(),state: feedback === "review_later" ? "monitoring" as const : "acknowledged" as const, snoozed_until: undefined }];
    });
  },
  state(userId: string, personId: string, key: string, state: BrainV5State) {
    return mutate(userId, personId, key, { state, resolved_at: state === "resolved" ? new Date().toISOString() : undefined, closure_reason: state === "resolved" ? "user_marked" : undefined, snoozed_until: undefined });
  },
  stateMany(userId: string, personId: string, keys: readonly string[], state: BrainV5State) {
    return mutateMany(userId, personId, keys, { state, resolved_at: state === "resolved" ? new Date().toISOString() : undefined, closure_reason: state === "resolved" ? "user_marked" : undefined, snoozed_until: undefined });
  },
};
