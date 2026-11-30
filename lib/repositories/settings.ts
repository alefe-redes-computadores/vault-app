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

export const settingsRepository = {
  async getByUserId(userId: string): Promise<AppSettings | null> {
    if (!userId) return null;
    return (await db.settings.where("user_id").equals(userId).first()) ?? null;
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
      const existing = selectDefaultPersonSettings(rows, userId) ?? rows[0];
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
