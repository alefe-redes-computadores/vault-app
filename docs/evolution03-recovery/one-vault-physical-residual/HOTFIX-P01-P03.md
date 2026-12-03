# ONE VAULT — B2326 physical residual P01–P03

Baseline 22e62e1197469c8e0f33f804583a2956156bb399. HOLD merge/promotion.
No production clinical facts, balances or queue entries were manually edited.

## P01
PostgreSQL logs 2026-12-02 23:03–23:11 UTC: ten P0001 M02_R5_PREIMAGE_CAS errors from commit_metadata_r5. HTTP 400 was hidden by M02_METADATA_REMOTE_UNAVAILABLE. No request body or patient identifiers were extracted. Aggregate catalog: 14 medication rows with NULL treatment projection, 9 with 11 persisted relations, no cross-person/account relations. Local pull hydrates treatment IDs from those links. This reproducible representation mismatch is corrected without relaxing comparison of any other field, revision or scope. Exact pending intent/operation/ACK preserved. No claim that the physical queued item is confirmed until a real receipt and device finalization exist.

Migration applied 20261202232641_one_vault_metadata_legacy_treatment_cas in VAULT production. Preimage MD5 b9c495101deea53d2c7ea76b8a778e25; postimage 21d7a0b249d4d2f21f88a26bea57c8ab. Owner vault_macro02_worker; existing ACL unchanged; worker has no schema CREATE after commit. Temporary schema CREATE + SET ROLE inside transaction only. Applied twice inside a rolled-back preflight; rollback script verified against live postimage inside a rolled-back transaction. No clinical rows or receipts written by migration. Diagnostic DETAIL contains field names only. Client displays safe M02_R5 classification and holds CAS conflicts immediately for review; manual retry retains original outbox.

Reproduction: npm install --prefix /tmp/vault-p01-pg @electric-sql/pglite@0.3.14; VAULT_PGLITE_MODULES=/tmp/vault-p01-pg node scripts/macro02-activation-lab/one-vault-p01-legacy-treatment-cas.cjs
Synthetic PG17.5, actual metadata writer/policy/epoch/ACL, bootstrap superuser only for fixture; separate unrelated visual R04 bridge omitted in this focused fixture, not in product. Authenticated RPC reproduces original CAS, migration/idempotency, rejects relation mismatch/duplicates, stock and revision mismatch, account/epoch mismatch, accepts exact persisted relation set and empty set, verifies exact receipt replay, stock/cycle and join identity unchanged.

## P02
Removed A11 link from normal synchronization diagnostics. Direct production route returns to diagnostics; original checklist and collectors remain in development only. A11 gate still verifies privacy, local read-only collection, and the preserved historical gate inventory.

## P03
ExperienceContextPanel uses the canonical auto sheet (max 90dvh, existing internal scroll and safe-area). No BottomSheet global modifications. Chromium delta asserts the short category contracts in height and preserves long category identity/pagination.

No merge, promotion or production release authorized by this report.
