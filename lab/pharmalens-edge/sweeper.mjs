const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Private scheduled job. Only the database supplies object keys and deletion scope. */
export async function sweep({ authority, storage, limit = 4 }) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 16) throw Error('invalid batch size');
  const counts = { completed: 0, deferred: 0 };
  for (let index = 0; index < limit; index++) {
    const claim = await authority({ op: 'claim' });
    if (!claim?.ok) return { ...counts, stopped: true };
    if (claim.item === null) break;
    const { lease, key, provider, state } = claim.item;
    if (!uuid.test(lease) || !uuid.test(key) || !['active','deleted'].includes(state)) throw Error('invalid cleanup claim');
    try {
      const adapter = storage(provider);
      const targets = state === 'deleted' ? ['staging/'+key, 'final/'+key] : ['staging/'+key];
      for (const target of targets) {
        await adapter.remove(target);
        if (await adapter.exists(target)) throw Error('object remains');
      }
      const ack = await authority({ op:'ack', lease, state });
      if (!ack?.ok) throw Error('cleanup not acknowledged');
      counts.completed++;
    } catch {
      // Lease expiration retries the same tombstone without reopening access.
      counts.deferred++;
    }
  }
  return { ...counts, stopped: false };
}

export function sweepAuthority(env, fetcher = fetch) {
  const origin = new URL(env.SUPABASE_URL);
  if (origin.protocol !== 'https:' || origin.username || origin.password ||
      !env.EDGE_SWEEP_JWT || !env.EDGE_SWEEP_PROOF || !env.SUPABASE_ANON_KEY) throw Error('missing sweep bindings');
  return async input => {
    const response = await fetcher(new URL('/rest/v1/rpc/vault_edge_lab_sweep', origin), {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(8_000),
      headers:{authorization:'Bearer '+env.EDGE_SWEEP_JWT,apikey:env.SUPABASE_ANON_KEY,
        'x-vault-edge-sweep-proof':env.EDGE_SWEEP_PROOF,'content-type':'application/json'},
      body:JSON.stringify({p_input:input}),
    });
    if (!response.ok) throw Error('sweep authority unavailable');
    return response.json();
  };
}
