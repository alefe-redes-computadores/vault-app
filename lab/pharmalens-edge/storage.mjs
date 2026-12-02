// The provider is persisted by the authority. Failures never select another provider.
export function storageAdapter({ r2, supabase }) {
  const providers = { r2, supabase };
  return (name) => {
    if (!Object.hasOwn(providers, name) || !providers[name]) throw Error('provider unavailable');
    return providers[name];
  };
}

export function r2Storage(bucket) {
  if (!bucket) return undefined;
  return {
    async get(key) { return (await bucket.get(key))?.body ?? null; },
    async create(key, bytes) {
      const object = await bucket.put(key, bytes, { onlyIf: { etagDoesNotMatch: '*' } });
      return object !== null;
    },
    async remove(key) { await bucket.delete(key); },
    async exists(key) { return (await bucket.head(key)) !== null; },
  };
}

export function supabaseStorage({ url, bucket, token, apiKey, fetcher = fetch }) {
  const origin = new URL(url);
  if (origin.protocol !== 'https:' || origin.username || origin.password ||
      !/^[a-z0-9-]+$/.test(bucket) || !token || !apiKey) throw Error('invalid private storage binding');
  const call = (key, method, body) => {
    if (!/^(staging|final)\/[0-9a-f-]{36}$/.test(key)) throw Error('invalid object key');
    const deleting = method === 'DELETE';
    const path = '/storage/v1/object/' + bucket + (deleting ? '' : '/' + key);
    return fetcher(new URL(path, origin), {
      method, body: deleting ? JSON.stringify({prefixes:[key]}) : body,
      redirect: 'error', signal: AbortSignal.timeout(8_000),
      headers: { Authorization: 'Bearer ' + token, apikey: apiKey,
        'Cache-Control':'no-store', 'Content-Type': deleting ? 'application/json' : 'application/octet-stream',
        'x-upsert': 'false' },
    });
  };
  return {
    async get(key) {
      const response = await call(key,'GET');
      if (response.status === 404) return null;
      if (!response.ok) throw Error('storage read failed');
      return response.body;
    },
    async create(key, bytes) {
      const response = await call(key,'POST',bytes);
      if (response.ok) return true;
      if (response.status === 409) return false;
      if (response.status === 400) {
        const detail = await response.json().catch(() => null);
        if (detail?.error === 'Duplicate' || detail?.code === 'ResourceAlreadyExists') return false;
      }
      throw Error('storage write failed');
    },
    async remove(key) {
      const response = await call(key,'DELETE');
      if (!response.ok && response.status !== 404) throw Error('storage delete failed');
    },
    async exists(key) {
      const response = await call(key,'GET');
      await response.body?.cancel();
      if (response.status === 404) return false;
      if (!response.ok) throw Error('storage inspection failed');
      return true;
    },
  };
}
