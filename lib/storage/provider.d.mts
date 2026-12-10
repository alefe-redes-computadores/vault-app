export type StorageProvider='r2'|'supabase';
export function selectStorageProvider<T>(providers:Partial<Record<StorageProvider,T>>,name:unknown):T;
export function clinicalBucketProvider(bucket:unknown):'supabase';
