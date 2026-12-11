/** One explicit provider selection rule; no failover after an ambiguous operation. */
export function selectStorageProvider(providers,name) {
  if ((name!=='r2'&&name!=='supabase')||!Object.hasOwn(providers,name)||!providers[name])
    throw Error('provider unavailable');
  return providers[name];
}
/** The historical M3 bucket is the persisted Supabase binding. R2 stays synthetic only. */
export function clinicalBucketProvider(bucket) {
  if(bucket!=='clinical-private')throw Error('provider unavailable');
  return 'supabase';
}
