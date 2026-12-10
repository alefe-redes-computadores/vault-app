# Guardian XX — ONE STORAGE & EDGE 360 | candidate checkpoint

Scope: independent Phase E branch, based on f76f38fb94dfd36dda004c15ea120eda5d1902b6. Phase D remains under its own authority. No production deployment, database write, bucket change, credential rotation or data migration is authorized by this candidate.

## P0 first unit: fail-closed Edge acknowledgements

The existing R5 transport previously interpreted successful HTTP responses without checking the returned intent and phase, and did not revalidate the credential after receiving the response. Preserve the existing outbox identity and conditional-create semantics. Validate the exact intent ID and expected phase, bound JSON acknowledgements and synthetic downloads, and refuse to acknowledge a successful response after session rotation. The previous 256 KiB synthetic PNG limit remains intact. No new format, provider, public route or clinical data is enabled.

## Gates and residuals

Directed synthetic client/Worker, queue and M3 tests plus TypeScript are required on the exact tree. Historical R5 evidence is preserved but not transferred to this candidate. Cumulative V63/V70/H01, PostgreSQL/Miniflare, Web/Android and physical validation remain separate requirements. A production cutover, public-legacy compatibility, provider persistence, commercial headroom, remote configuration identity and recovery verification remain open. This document contains no personal records, access tokens or live storage paths.

## P0 second unit: identity protection

A11 now resolves exact first-party public locators only for the existing legacy helper's known attachment/avatar buckets, with explicit authenticated owner and decoded segment checks. Ambiguous, foreign, signed or traversal-like locators fail closed. Existing reads and bucket visibility remain unchanged. New physical deletions and migrations are not performed by this branch. The legacy random-ID upload no longer permits overwriting a collision and error responses omit raw provider details.

M3 verifies immutable content identity and current owner before applying remote ACKs or exposing downloaded/cached content. A stale failure cannot downgrade a newer synced asset. Remote owner is rechecked before confirmation. The existing M1/M3 schema, outbox and native cache are preserved. The directed gate includes A11 and M3 existing suites with additional identity tests. This is not a complete legacy cutover or proof of all concurrency paths; physical Web/Android and failure-injection coverage are still required.

## P0/P1 third unit: provider selection and native recovery

The existing R5 provider selector is extracted as a shared pure rule, used by the R5 adapter and M3. The persisted M3 bucket maps only to Supabase; the R5 ledger retains its explicit synthetic provider. Unknown or unavailable providers fail closed; there is no fallback write. Clinical R2 selection is deliberately not enabled, and extending the M1 sync/schema contract remains a separate candidate requirement.

M3 requires an exact upload response path or canonical checksum read-back on an ambiguous successful response. Native cache writes use immutable digest-addressed paths; legacy cache files remain readable only if size and SHA match. A conflicting file cannot replace the valid older file through ID reuse. No cache migration or physical cloud deletion is performed. Synthetic runtime tests exercise the actual M3 repository with isolated Dexie and mocked storage, including lost ACK, stale content, account rotation, and verified cache resolution. This is not a physical-device or real-provider certification.

## P0/P2 fourth unit: stale configuration containment and cost preflight

The runtime now requires a short explicitly bounded synthetic canary window, matching run ID and fresh account-wide commercial snapshot before its write flag can take effect. A stale flag on its own remains closed. Origin configuration must be an exact array of canonical origins. Technical diagnostic headers are disabled unless explicitly enabled inside the open synthetic window. No production routes, formats or remote bindings are changed.

Commercial policy reserves 20% headroom as a proposed engineering margin across Standard R2 storage peak, forecast byte-months, Class A/B, Workers Free daily requests and shared daily observability ingestion. It also requires a positive allowance for expected workload/recovery in each dimension. This is an operator-attested preflight, not live billing telemetry or an account-wide spending guarantee. Expiry/absence blocks writes while preserving existing SQL authorization for reads and recovery; a pending synthetic write may require a renewed authorized window. A separate remote read-back and authorization are mandatory. The official December 2026 Observability model is byte-based, not the earlier event-count allowance. Sources: https://developers.cloudflare.com/r2/pricing/ ; https://developers.cloudflare.com/workers/platform/limits/ ; https://developers.cloudflare.com/observability/pricing/ .

The candidate workflow now includes the existing canonical cumulative release matrix. Its outcome must be read back on the exact candidate. H01, real isolated PostgreSQL/Miniflare, physical devices and publication remain separate.

## Isolated recovery certification gate

Reuse the existing `run-isolated.sh`, without applying SQL to the remote LAB or production. The candidate workflow provisions only an ephemeral hosted runner with PostgreSQL 17, pinned PostgREST v16.8 (official binary SHA-256 checked), and the historical Miniflare version 4.20260730.0; it records the resolved temporary dependency lock digest. Three existing suites exercise real local PostgreSQL/PostgREST plus emulated R2, including recovery, leases, tombstones and revocation. This is a new certification attempt with recorded tools; it is not a real remote Cloudflare test. Its outcome must be checked, not assumed.

## PostgreSQL runner bootstrap correction

Run 48543591080 failed before any database suite executed: Ubuntu APT returned `Unable to locate package postgresql-17`. Preserve PostgreSQL 17 as the required major version; add the official PGDG noble repository with its verified signing-key fingerprint, only on the disposable CI runner. Capture candidate identity before tool installation so a bootstrap failure still has evidence. No SQL, recovery assertion or certification requirement is removed. Reference: https://www.postgresql.org/download/linux/ubuntu/ and https://wiki.postgresql.org/wiki/Apt .

## XX-T11 — consolidated security and storage compatibility unit

Run 48544925147: directed and cumulative gate passed. PG17.12 and PostgREST 16.8 bootstrap passed; emulated R2/Worker and administrative sweep passed; signed restore and PostgreSQL quarantine/revocation passed. Historical terminal session-rotation assertion failed (retry instead of needs_session when the credential rotated alongside an invalid ACK). Fix the transport before interpreting any response; retain existing ID/phase checks and post-body session check. Keep the historical assertion unchanged and include it in directed tests (the PG-specific test is still executed separately by the isolated job). Additional directed cases cover invalid ACK and non-success with a changed credential.

Legacy security consolidation: use one upload transport for gallery, documents and avatars, safe folder/file identity and account checks before/after transfer; preserve old public locators for all legacy readers, use conservative cache metadata for non-avatar writes and no upsert. Gallery verifies person ownership before the upload and before metadata write; synchronous lock prevents concurrent submissions; selection generation prevents stale thumbnail/file results. No old objects are changed or removed. No migration or real R2 activation is authorized by this candidate. Residual: public URLs remain until a separately certified compatibility cutover; legacy lost ACK, cross-device recovery and destructive operations still require the full authority lifecycle. No claim of completed security containment.

Permanent execution methodology: consolidate coherent units, use directed tests during implementation, preserve the exact candidate during cumulative certification, avoid redundant gates and micro-commits, never weaken historical requirements, and close objectively when mandatory requirements are met. No asynchronous work claim. Phase D precedence is unchanged.

## XX-R2 — EC07-R2 direct destination and geometry

B2414 baseline 11a8378dc98ab44898f494fbbf9935cd5f6afa26, reconciled candidate 701d75d49c8c128fac7221cb575749bcf1499be9; prior laboratory 48589487904 SUCCESS. R1 visual reference recovered privately, pages 8 and 11–15. The source explicitly distinguishes reproduced reference from pixel-exact physical evidence. Owner confirmed redundant disclosure after B2414. Remove the redundant intermediate accordion and cumulative wrappers, preserve canonical native flow, history, manual checks, deep links, and identity guards; expose the distributed version on the current card. Existing historical disclosure test is updated only for the superseded wrapper; its behavioral identity cases remain. Existing actual-component Chromium matrix now requires direct visibility without a second click and equal main card widths, with the same eight viewport/font combinations and ten states. No clinical changes, configuration, data, catalog or provider cutover. K10 and later EC08 original remain outstanding; physical device and final visual comparison not certified.

## XX-R2 — feedback and shared modal intervention

EC07-R2 exact previous candidate 70693bee298f7c82ae7200964699913c5ed6580e, run 48591718265 SUCCESS (directed, edge-postgresql, ec07-direct-visual). TO01-R3: canonical ToastProvider, receipt snapshot, terse routine outcome, explicit stock exceptions, independent synchronization status in details; partial and zero-completion distinguished. No writer, queue, stock, account or schema change. BS01-R2: backdrop dismissal consumes the completed click, requires primary same-target press/release, excludes drag/cancel and portal bubbling; protected shared Escape is consumed. Actual-component Chromium harness adds touch/mouse, cancellation, nested protected editor and details journey, synthetic counters and receipt only. Candidate pending gates and physical Android; no claim of causal physical reproduction. DP01 and EC08 remaining. No live provider cutover or R03 change.


## XX-R2 — M54 and DP01-R4 integrated candidate

Prior exact head 73ba52924406e3e18f46d09cce48e79ae39abb41, run 48598032963: Chromium and Edge/PostgreSQL SUCCESS; TSC PASS; cumulative 594/595, only M54 expected protected Escape not consumed. Preserve product guard, require no closure AND consumed event, add nested and native Back checks. DP01: older slots enter draft only with conservative scoped preview, explicit time, quantity/unit, verified stock eligibility and strict canonical receipt-based chronology. No inferred factual event or writer change. Group dates, accurate session counts, explicit selection before time review, single entry reuses individual review, guided path preserved under optional disclosure; verified local readback summary with live remaining and retained failures, not remote ACK. Real UI synthetic J01 adds historical dates and receipt/stock assertions. Pending complete candidate gates, K10/EC08 and physical Android. No live provider or R03 changes.


## XX-R2 — J01 laboratory correction

Run 48604579587 on 7287750cf7f7173a95619e891bb9eebab0834481: directed (canonical cumulative + TSC) and edge-postgresql SUCCESS; EC07 visual matrix and BS01/TO01 actual-component checks PASS. New J01 invocation failed before browser launch because inner `const entry` shadows top-level fixture string inside async block (temporal dead zone at line 80). Rename only locator; specific selection test uses synthetic medication identity instead of positional row index and adds explicit no-movement state assertion for historical receipt. No product change and no relaxation of checks. Exact candidate full rerun required.


## XX-R2 — historical case evidence and DP01 projection

Run 48606715030, exact 79108966928fe4a909b0839d0b29be9fec041dc1: directed and edge SUCCESS; EC07 8/8, BS01/TO01 mouse/touch PASS. Downloaded artifact 16433454797: historical capture exists, successful result captures for scheduled/now/mixed/specific, insufficient capture, single/guided and one local action-to-feedback sample 288.59 ms (not a percentile or real ACK). Historical case timed out at remaining-count wait; no post-failure UI evidence in prior artifact. Do not infer cause or weaken writer. Extend synthetic fixture with exact validated count receipt, coherent reference, per-stage trace (preflight, receipt, writer), case failure capture and missing-proof rejection. Persist partial timings even on failure, not a certification of P50/P95 or real ACK. Group by date once instead of repeated filters; no writer, scope, quantity, timestamp, stock policy or ACK change. All gates remain mandatory.

## XX-R2 — exact historical preflight transaction root cause

Run 48624668148, head 1fb995d1a4bd24a8162be4ed769e0f1ea1005d7e: directed and Edge/PostgreSQL SUCCESS, EC07 and BS01/TO01 PASS; J01 scheduled/now/insufficient/mixed/specific PASS; historical rejected before any write with PrematureCommitError following two verified historical count receipts. This is a real browser IndexedDB transaction lifetime failure, not a stock policy rejection. Correction: start both scoped IDB requests immediately in each read-only transaction; async callback explicitly awaits the second capture; keep asynchronous authority checks outside read-only transactions, before remote lookup/revalidation and after final read. Preserve the exact fingerprint, global metadata protection, scope, receipt verification, per-write atomic authority and final queue checks. Tests require authority outside preview and inside writer, cover invalidation at all three historical boundaries, keep prior local/remote read counts, and simulate a non-IDB asynchronous authority delay outside writes in browser. No clinical write behavior changed. Full exact-head certification required. Owner authorization extends refinement quality within Fase E, not new scope or permission to bypass gates.
