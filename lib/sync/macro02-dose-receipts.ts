import { supabase } from '@/lib/supabase/client';
import type { RemoteDoseReceipt } from '@/lib/dose-premium/ingress-guard';
import { runPullReadWithDeadline } from './pull-request-deadline';

/** Bounded on-demand proof lookup. Missing RPC is not permission to accept a conflict. */
export async function readMacro02DoseReceipts(
  userId: string,
  ids: readonly string[],
): Promise<Map<string, RemoteDoseReceipt>> {
  const result = new Map<string, RemoteDoseReceipt>();
  if (!userId) return result;

  const unique = [...new Set(ids)].filter(id => typeof id === 'string' && id.length > 0);
  for (let offset = 0; offset < unique.length; offset += 100) {
    const batch = unique.slice(offset, offset + 100);
    try {
      const { data, error } = await runPullReadWithDeadline(signal =>
        supabase.rpc('vault_macro02_read_dose_receipts', { p_ids: batch }).abortSignal(signal),
      );
      if (error || !Array.isArray(data)) continue;

      const requested = new Set(batch);
      const seen = new Set<string>();
      for (const row of data) {
        if (!row || typeof row !== 'object' || !requested.has(row.id)) continue;
        // Any repeated requested identity is ambiguous, even if one row claims
        // another account. Never let response ordering manufacture a proof.
        if (seen.has(row.id)) {
          result.delete(row.id);
          continue;
        }
        seen.add(row.id);
        if (row.user_id === userId) result.set(row.id, row as RemoteDoseReceipt);
      }
    } catch {
      // Missing evidence leaves the existing conflict decision in place.
    }
  }
  return result;
}
