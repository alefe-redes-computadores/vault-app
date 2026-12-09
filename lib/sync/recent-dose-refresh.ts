"use client";
// V234: catch-up de doses recentes ao voltar ao PWA; não requer reconciliação manual.
// Sem alteração de estoque, sem regravação remota e sem atualização destrutiva.
import { db } from "@/lib/db";
import { supabase } from "@/lib/supabase/client";
import type { DoseLog } from "@/lib/types";
import {metadataPendingProtection} from "@/lib/dose-premium/cutover-metadata-pending";
import {readMacro02DoseReceipts} from "@/lib/sync/macro02-dose-receipts";
import { runPullReadWithDeadline } from "./pull-request-deadline";
import { checkDoseIngress, acceptDosePage, verifyRemoteDoseReceipt } from "@/lib/dose-premium/ingress-guard";
import { isSameRecentCloudDose } from "@/lib/sync/recent-dose-merge";
import { noteRecentDoseRefreshStart, noteRecentDoseRefreshComplete, noteRecentDoseRefreshError } from "@/lib/sync/recent-dose-status";

let running: Promise<number> | null = null;
let runningUser: string | null = null;

function earliestDate(): string {
  const today = new Date();
  today.setDate(today.getDate() - 14);
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

export async function refreshRecentCloudDoses(userId: string): Promise<number> {
  if (!userId) throw new Error("Atualização de doses exige conta autenticada.");
  if (running) {
    if (runningUser !== userId) throw new Error("Outra conta possui atualização em andamento.");
    return running;
  }
  runningUser = userId;
  noteRecentDoseRefreshStart(userId);
  running = (async () => {
    // This read is scoped to the original account for its entire lifetime.
    // Refreshing a token for the same account is not a change of ownership.
    // Once a foreign session or logout is seen, switching back cannot revive it.
    let invalidated = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "INITIAL_SESSION" && (event === "SIGNED_OUT" || session?.user.id !== userId)) invalidated = true;
    });
    const assertCurrent = () => {
      if (invalidated) throw new Error("A conta mudou durante a atualização de doses.");
    };
    try {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || sessionData.session?.user.id !== userId) throw new Error("A conta mudou durante a atualização de doses.");
      assertCurrent();
      const rows: DoseLog[] = [];
      const seenDoseIds = new Set<string>();
      const pageSize = 300;
      let completed = false;
      const earliest = earliestDate();
      // Limite explícito; se for alcançado, não anunciar dados incompletos como completos.
      for (let offset = 0; offset < 30000; offset += pageSize) {
        const response = await runPullReadWithDeadline(signal => supabase.from("dose_logs").select("*")
          .eq("user_id", userId).gte("data", earliest)
          .order("id", { ascending: true }).range(offset, offset + pageSize - 1).abortSignal(signal));
        assertCurrent();
        if (response.error) throw new Error(`Não foi possível atualizar doses: ${response.error.message}`);
        if (response.data === null) throw new Error("A nuvem não retornou uma página de doses; a conferência não está completa.");
        acceptDosePage(userId, response.data, seenDoseIds);
        const batch = response.data as DoseLog[];
        rows.push(...batch);
        if (batch.length < pageSize) { completed = true; break; }
      }
      if (!completed) throw new Error("Atualização de doses excedeu o limite de páginas.");
      let imported = 0;
      let unchanged = 0;
      let protectedLocal = 0;
      let consulted = 0;
      let evidenceConflicts = 0;
      const scoped=rows.filter(row=>row.id&&row.user_id===userId);const observed=await db.doseLogs.bulkGet(scoped.map(row=>row.id!));
      const proofs=await readMacro02DoseReceipts(userId,scoped.filter((row,i)=>observed[i]&&checkDoseIngress(userId,observed[i] as unknown as Record<string,unknown>,row as unknown as Record<string,unknown>)==="review").map(row=>row.id!));
      assertCurrent();
      await db.transaction("rw", db.doseLogs, db.syncQueue, async () => {
        assertCurrent();
        // Nunca sobrepor tomada pendente, mesmo que ainda não tenha marcado synced=false.
        const allQueued = await db.syncQueue.toArray();
        const metadata = metadataPendingProtection(allQueued,userId);
        const queued = allQueued.filter(item => item.table === "doseLogs");
        const queuedIds = new Set(queued.map(item => {
          const data = item.payload as {id?: unknown} | null;
          return typeof data?.id === "string" ? data.id : null;
        }).filter((id): id is string => !!id));
        const incoming = rows.filter(row => row.id && row.user_id === userId && row.person_id && row.medicamento_id);
        consulted = incoming.length;
        const previous = await db.doseLogs.bulkGet(incoming.map(row => row.id!));
        const writes: DoseLog[] = [];
        for (let i = 0; i < incoming.length; i++) {
          const remote = incoming[i];
          const local = previous[i];
          if (metadata.has("doseLogs",remote.id!) || queuedIds.has(remote.id!)) { protectedLocal++; continue; }
          if (local?.synced === false) { protectedLocal++; continue; }
          if (local && local.user_id !== userId) { evidenceConflicts++; continue; }
          if (checkDoseIngress(userId, local as unknown as Record<string,unknown> | undefined, remote as unknown as Record<string,unknown>) === "review" && !verifyRemoteDoseReceipt(userId,local as unknown as Record<string,unknown>|undefined,remote as unknown as Record<string,unknown>,proofs.get(remote.id!))) { evidenceConflicts++; continue; }
          const localTime = Date.parse(local?.updated_at || "");
          const remoteTime = Date.parse(remote.updated_at || "");
          if (Number.isFinite(localTime) && Number.isFinite(remoteTime) && localTime > remoteTime) { protectedLocal++; continue; }
          if (isSameRecentCloudDose(local, remote)) { unchanged++; continue; }
          writes.push({ ...remote, synced: true });
        }
        assertCurrent();
        if (writes.length) {
          await db.doseLogs.bulkPut(writes);
          assertCurrent(); // Throw inside the transaction so Dexie rolls back.
          imported = writes.length;
        }
      });
      assertCurrent();
      if (evidenceConflicts) throw new Error("Evidência de dose divergente; registros locais preservados para revisão.");
      noteRecentDoseRefreshComplete(userId, { consulted, imported, unchanged, protectedLocal });
      return imported;
    } finally {
      subscription.unsubscribe();
    }
  })();
  try { return await running; }
  catch (error) { noteRecentDoseRefreshError(userId); throw error; }
  finally { running = null; runningUser = null; }
}
