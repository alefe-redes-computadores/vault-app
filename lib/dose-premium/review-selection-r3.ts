/** DP01-R3: ephemeral review selection only. Host owns eligibility, keys and writes. */
export type ReviewScopeR3 = Readonly<{ user_id: string; person_id: string }>;
export type ReviewCandidateR3 = ReviewScopeR3 & Readonly<{ key: string; eligible: boolean }>;
export type ReviewPathR3 = 'all' | 'specific' | 'individual';
export type ReviewSelectionR3 = Readonly<{ scope: ReviewScopeR3; path: ReviewPathR3; keys: readonly string[] }>;
export type ReviewSelectionResultR3 = { ok: true; keys: string[] } | { ok: false; reason: 'scope' | 'duplicate' | 'stale' | 'empty' | 'individual' };

function sameScope(a: ReviewScopeR3, b: ReviewScopeR3): boolean {
  return Boolean(a.user_id && a.person_id && a.user_id === b.user_id && a.person_id === b.person_id);
}

/** Snapshot keys must come from homeReviewKey, not medication names or display indices. */
export function validateReviewSelectionR3(selection: ReviewSelectionR3, scope: ReviewScopeR3, live: readonly ReviewCandidateR3[]): ReviewSelectionResultR3 {
  if (!sameScope(selection.scope, scope)) return { ok: false, reason: 'scope' };
  if (selection.keys.length === 0) return { ok: false, reason: 'empty' };
  if (selection.path === 'individual' && selection.keys.length !== 1) return { ok: false, reason: 'individual' };
  const seen = new Set<string>();
  const byKey = new Map<string, ReviewCandidateR3>();
  for (const row of live) {
    if (!sameScope(row, scope)) continue;
    if (!row.key || seen.has(row.key)) return { ok: false, reason: 'duplicate' };
    seen.add(row.key);
    byKey.set(row.key, row);
  }
  if (new Set(selection.keys).size !== selection.keys.length) return { ok: false, reason: 'duplicate' };
  if (selection.keys.some(key => !key || byKey.get(key)?.eligible !== true)) return { ok: false, reason: 'stale' };
  return { ok: true, keys: [...selection.keys] };
}

/** Only call from an explicit review-path action. Selecting rows is not confirming an outcome. */
export function openReviewSelectionR3(scope: ReviewScopeR3, path: ReviewPathR3, live: readonly ReviewCandidateR3[], individualKey?: string): ReviewSelectionR3 {
  const keys = path === 'all' ? live.filter(row => sameScope(row, scope) && row.eligible).map(row => row.key)
    : path === 'individual' && individualKey ? [individualKey] : [];
  const selection: ReviewSelectionR3 = { scope: { ...scope }, path, keys };
  return keys.length && !validateReviewSelectionR3(selection, scope, live).ok ? { ...selection, keys: [] } : selection;
}

/** Remove only keys explicitly reported as successful; failures and unknown outcomes remain selected. */
export function retainUnfinishedReviewR3(selection: ReviewSelectionR3, scope: ReviewScopeR3, confirmedSuccessKeys: readonly string[]): ReviewSelectionR3 | null {
  if (!sameScope(selection.scope, scope)) return null;
  const success = new Set(confirmedSuccessKeys);
  return { ...selection, keys: selection.keys.filter(key => !success.has(key)) };
}
