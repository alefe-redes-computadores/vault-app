"use client";
import { db } from "@/lib/db";
import { getLocalFirstAuthUser } from "@/lib/supabase/local-auth";
import { healthConnectBridge, connectAvailable, connectStatus } from "./bridge";
import { filterReadableConnectTypesM101P3 } from "./supported-m101p3";
import { importConnectRecords, type ConnectReviewLab } from "@/lib/repositories/healthConnect";
import type { ConnectSyncRun } from "./types";
import {verifyConnectDevice} from "./device-scope";
const flights = new Map<string,Promise<Awaited<ReturnType<typeof importConnectRecords>>>>();
const flightScopes=new Map<string,{personId:string;revision:string;lab:ConnectReviewLab|undefined}>();
const COOLDOWN_MS = 600000;
export async function syncHealthConnect(uid: string, personId: string, automatic = false, lab?:ConnectReviewLab) {
  if(automatic&&lab)throw Error("A autoridade HC experimental só pode ser usada em primeiro plano.");
  if (!connectAvailable()) throw new Error("Instale o APK atualizado para conectar o Samsung Health.");
  if((await getLocalFirstAuthUser()).data.user?.id!==uid)throw Error("Conta ativa mudou.");
  const connection = await db.health_connect_connections.get(uid);
  if (!connection || connection.person_id !== personId) throw new Error("Confirme o vínculo desta pessoa em Minha saúde.");
  const lastAttempt = Date.parse(connection.last_attempt_at || connection.last_synced || "");
  if (automatic && (!connection.auto_sync || (Number.isFinite(lastAttempt) && Date.now() - lastAttempt < COOLDOWN_MS))) return null;
  // Recheck after async IndexedDB read: foreground event and button share one flight.
  if (flights.has(uid)) {
    const active=flightScopes.get(uid);
    if(!active||active.personId!==personId||active.revision!==connection.revision||active.lab!==lab)throw Error("Há outra leitura HC em andamento; aguarde sem misturar vínculos ou autoridades.");
    return flights.get(uid)!;
  }
  const promise = (async () => {
    const startedAt = new Date().toISOString(), runId = crypto.randomUUID();
    try {
      await db.transaction("rw", db.health_connect_connections, async () => {
        const fresh = await db.health_connect_connections.get(uid);
        if (fresh?.revision !== connection.revision) throw new Error("O vínculo mudou antes da leitura. Tente novamente.");
        await db.health_connect_connections.update(uid, {
          last_attempt_at: startedAt,
          sync_history: [{ id: runId, started_at: startedAt, status: "running" as const }, ...(fresh.sync_history || []).map(run => run.status === "running" ? { ...run, completed_at: startedAt, status: "error" as const, error: "Interrompida antes de concluir; esta tentativa foi retomada." } : run)].slice(0, 10),
        });
      });
      // APK antigo não suporta HRV; mantém os tipos anteriores em operação.
      const nativeStatus = await connectStatus();
      if(nativeStatus.scopeBindingVersion!==1)throw Error("Atualize o APK para confirmar o vínculo seguro do aparelho.");
      const readTypes = filterReadableConnectTypesM101P3(connection.types, nativeStatus.supported);
      if (!readTypes.length) throw new Error("Este indicador exige o APK atualizado do Vault.");
      const scopeToken=await verifyConnectDevice(healthConnectBridge,uid,personId);
      const response = await healthConnectBridge.read({types:readTypes,days:28,scopeToken});
      await verifyConnectDevice(healthConnectBridge,uid,personId);
      if (!response.granted.some(t => readTypes.includes(t))) throw new Error("Autorize ao menos um tipo de dado no Health Connect.");
      const result = await importConnectRecords(connection,response.records,undefined,lab);
      const completedAt = new Date().toISOString();
      await db.transaction("rw", db.health_connect_connections, async () => {
        const fresh = await db.health_connect_connections.get(uid);
        if (fresh?.revision === connection.revision) {
          await db.health_connect_connections.update(uid, {
            sync_history: (fresh.sync_history || []).map(run => run.id === runId ? { ...run, ...result, completed_at: completedAt, status: "success" } : run),
          });
        }
      });
      if (readTypes.some(t => !response.granted.includes(t))) {
        await db.transaction("rw",db.health_connect_connections,async () => {
          if ((await db.health_connect_connections.get(uid))?.revision === connection.revision) await db.health_connect_connections.update(uid,{last_error:"Algumas permissões não estão ativas. A leitura incluiu apenas os tipos autorizados."});
        });
      }
      return result;
    } catch(error) {
      const message = error instanceof Error ? error.message : "Não foi possível sincronizar.";
      const completedAt = new Date().toISOString();
      const auth = await getLocalFirstAuthUser();
      if (auth.data.user?.id === uid) await db.transaction("rw",db.health_connect_connections,async () => {
        const fresh = await db.health_connect_connections.get(uid);
        if (fresh?.revision === connection.revision) {
          await db.health_connect_connections.update(uid, {
            last_error: message,
            sync_history: (fresh.sync_history || []).map(run => run.id === runId ? { ...run, completed_at: completedAt, status: "error", error: message } : run),
          });
        }
      });
      throw error;
    } finally { flights.delete(uid);flightScopes.delete(uid); }
  })();
  flightScopes.set(uid,{personId,revision:connection.revision,lab});
  flights.set(uid,promise);
  return promise;
}
