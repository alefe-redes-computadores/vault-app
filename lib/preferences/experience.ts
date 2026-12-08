/** Account-scoped presentation choices. No clinical content or event timestamps. */
export const EXPERIENCE_OPTIONS = {
  home_mode: ["complete", "essential"],
  medication_density: ["compact", "comfortable"],
  medication_layout: ["list", "groups"],
} as const;
export type ExperienceKey = keyof typeof EXPERIENCE_OPTIONS;
export type ExperienceValue<K extends ExperienceKey> = (typeof EXPERIENCE_OPTIONS)[K][number];
export type ExperienceValues = { [K in ExperienceKey]: ExperienceValue<K> };
export type ExperiencePreference = { [K in ExperienceKey]: { key: K; value: ExperienceValue<K>; revision: string } }[ExperienceKey];
export const EXPERIENCE_DEFAULTS: ExperienceValues = { home_mode: "complete", medication_density: "compact", medication_layout: "list" };
type SettingsRow = { user_id: string; experience_preferences?: unknown };

export function validExperienceValue<K extends ExperienceKey>(key: K, value: unknown): value is ExperienceValue<K> {
  return Object.prototype.hasOwnProperty.call(EXPERIENCE_OPTIONS, key) && (EXPERIENCE_OPTIONS[key] as readonly unknown[]).includes(value);
}
export function validExperiencePreference(raw: unknown): raw is ExperiencePreference {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const r = raw as Record<string, unknown>;
  if (Object.keys(r).sort().join(",") !== "key,revision,value" || typeof r.key !== "string" || !validExperienceValue(r.key as ExperienceKey, r.value) || typeof r.revision !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z\|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(r.revision)) return false;
  const stamp = r.revision.split("|")[0];
  return Number.isFinite(Date.parse(stamp)) && new Date(stamp).toISOString() === stamp;
}
export function mergeExperiencePreferences(rows: readonly SettingsRow[], userId: string): ExperiencePreference[] {
  const choices = new Map<ExperienceKey, ExperiencePreference>();
  if (!userId) return [];
  for (const row of rows) {
    if (row.user_id !== userId || !Array.isArray(row.experience_preferences)) continue;
    for (const item of row.experience_preferences) {
      if (!validExperiencePreference(item)) continue;
      const previous = choices.get(item.key);
      if (!previous || item.revision > previous.revision || item.revision === previous.revision && item.value > previous.value)
        choices.set(item.key, { ...item });
    }
  }
  return [...choices.values()].sort((a, b) => a.key.localeCompare(b.key));
}
export function nextExperiencePreference<K extends ExperienceKey>(choices: readonly ExperiencePreference[], key: K, value: ExperienceValue<K>, now: string, nonce: string): ExperiencePreference {
  if (!validExperienceValue(key, value)) throw Error("Preferência inválida.");
  const previous = choices.find(item => item.key === key);
  const old = previous ? Date.parse(previous.revision.split("|")[0]) : 0;
  const revision = new Date(Math.max(Date.parse(now), old + 1)).toISOString() + "|" + nonce;
  const result = { key, value, revision };
  if (!validExperiencePreference(result)) throw Error("Revisão de preferência inválida.");
  return result;
}
export function experiencePreferencesAcknowledged(sent: unknown, receipt: unknown): boolean {
  if (!Array.isArray(sent) || !Array.isArray(receipt) || !sent.every(validExperiencePreference) || !receipt.every(validExperiencePreference)) return false;
  if (new Set(sent.map(x => x.key)).size !== sent.length || new Set(receipt.map(x => x.key)).size !== receipt.length) return false;
  return sent.every(item => receipt.some(r => r.key === item.key && (r.revision > item.revision || r.revision === item.revision && r.value === item.value)));
}
/** Legacy choices are device defaults, not proven account-owned preferences.
 * Preserve them as fallback without inventing a cloud revision. */
export function readLegacyExperience(storage?: Pick<Storage, "getItem">): ExperienceValues {
  const result = { ...EXPERIENCE_DEFAULTS };
  if (!storage) return result;
  try { if (storage.getItem("vault:home:essential:v1") === "1") result.home_mode = "essential"; } catch { /* optional display fallback */ }
  try { if (storage.getItem("@vault:meds_density_v1") === "comfortable") result.medication_density = "comfortable"; } catch { /* optional display fallback */ }
  return result;
}
export function projectExperience(choices: readonly ExperiencePreference[], legacy: ExperienceValues): ExperienceValues {
  const result = { ...legacy };
  for (const item of choices) {
    if (item.key === "home_mode") result.home_mode = item.value;
    else if (item.key === "medication_density") result.medication_density = item.value;
    else if (item.key === "medication_layout") result.medication_layout = item.value;
  }
  return result;
}
