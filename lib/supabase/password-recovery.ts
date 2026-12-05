"use client";

import { createClient } from "@supabase/supabase-js";
import { isVaultNative } from "@/lib/native-runtime";
import { parseVaultAuthCallback, RECOVERY_INVALID } from "./account-contract.mjs";

const storageKey = "vault-auth-recovery-360";
const memory = new Map<string, string>();
// The only durable value is the PKCE verifier (required for cold Android start).
// Recovery tokens never enter the normal Vault client, IndexedDB or durable storage.
const verifierKey = (key: string) => key.startsWith(storageKey) && key.includes("code-verifier");
const storage = {
  getItem(key: string) {
    return verifierKey(key) ? window.localStorage.getItem(key) : memory.get(key) ?? null;
  },
  setItem(key: string, value: string) {
    if (verifierKey(key)) window.localStorage.setItem(key, value);
    else memory.set(key, value);
  },
  removeItem(key: string) {
    if (verifierKey(key)) window.localStorage.removeItem(key);
    else memory.delete(key);
  },
};
let client: ReturnType<typeof createClient> | undefined;
function recoveryClient() {
  if (!client) client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { storageKey, storage, persistSession: true, autoRefreshToken: false,
      detectSessionInUrl: false, flowType: "pkce" } }
  );
  return client;
}

export async function requestPasswordRecovery(email: string) {
  const redirectTo = isVaultNative() ? "vault://callback?recovery=1" :
    window.location.origin + "/auth/callback?recovery=1";
  return recoveryClient().auth.resetPasswordForEmail(email.trim(), { redirectTo });
}

type Proof = { owner: string; expiresAt: number };
let proof: Proof | null = null;
let attempt: Promise<Proof> | null = null;
let lastUrl: string | null = null;
let saving = false;

export function beginRecovery(raw: string): Promise<Proof> {
  // Native resume + launch URL, React StrictMode and callback re-render share one exchange.
  if (attempt && raw === lastUrl) return attempt;
  if (saving) return Promise.reject(new Error(RECOVERY_INVALID));
  if (attempt && !proof) return Promise.reject(new Error(RECOVERY_INVALID));
  proof = null;
  lastUrl = raw;
  const target = parseVaultAuthCallback(raw, window.location.origin);
  const run = (async () => {
    if (!target?.recovery || target.kind !== "code") throw Error(RECOVERY_INVALID);
    const auth = recoveryClient().auth;
    const { data, error } = await auth.exchangeCodeForSession(target.code,
      target.flowId ? { flowId: target.flowId } : undefined);
    if (error || !data.session || !data.user) throw Error(RECOVERY_INVALID);
    const live = await auth.getUser();
    if (live.error || live.data.user?.id !== data.user.id) throw Error(RECOVERY_INVALID);
    proof = { owner: data.user.id, expiresAt: Math.min(
      Date.now() + 15 * 60_000, (data.session.expires_at ?? 0) * 1000) };
    if (proof.expiresAt <= Date.now()) { proof = null; throw Error(RECOVERY_INVALID); }
    return proof;
  })();
  attempt = run;
  // The promise is retained for the callback page; attach a handler before navigation.
  void run.catch(() => { if (attempt === run) { attempt = null; lastUrl = null; proof = null; } });
  return run;
}

export function pendingNativeRecovery() { return attempt; }

export async function finishPasswordRecovery(owner: string, password: string) {
  if (saving || !proof || proof.owner !== owner || proof.expiresAt <= Date.now())
    throw Error(RECOVERY_INVALID);
  saving = true;
  try {
    const auth = recoveryClient().auth;
    const live = await auth.getUser();
    if (live.error || live.data.user?.id !== owner || proof?.owner !== owner ||
        proof.expiresAt <= Date.now()) throw Error(RECOVERY_INVALID);
    const result = await auth.updateUser({ password });
    if (result.error) return { error: result.error, revoked: false };
    if (result.data.user?.id !== owner) throw Error(RECOVERY_INVALID);
    proof = null;
    attempt = null;
    lastUrl = null;
    // All sessions of the recovered account only; never sign out another Vault owner.
    const revoke = await auth.signOut({ scope: "global" }).catch(() => ({ error: true }));
    if (revoke.error) await auth.signOut({ scope: "local" }).catch(() => {});
    memory.clear();
    client = undefined;
    return { error: null, revoked: !revoke.error };
  } finally { saving = false; }
}

export async function abandonRecovery() {
  if (saving) return;
  const prior = attempt;
  if (prior) await prior.catch(() => {});
  proof = null; attempt = null; lastUrl = null;
  if (client) await client.auth.signOut({ scope: "local" }).catch(() => {});
  memory.clear();
  client = undefined;
}
