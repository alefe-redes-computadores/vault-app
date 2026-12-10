# Guardian XX — ONE STORAGE & EDGE 360 | candidate checkpoint

Scope: independent Phase E branch, based on f76f38fb94dfd36dda004c15ea120eda5d1902b6. Phase D remains under its own authority. No production deployment, database write, bucket change, credential rotation or data migration is authorized by this candidate.

## P0 first unit: fail-closed Edge acknowledgements

The existing R5 transport previously interpreted successful HTTP responses without checking the returned intent and phase, and did not revalidate the credential after receiving the response. Preserve the existing outbox identity and conditional-create semantics. Validate the exact intent ID and expected phase, bound JSON acknowledgements and synthetic downloads, and refuse to acknowledge a successful response after session rotation. The previous 256 KiB synthetic PNG limit remains intact. No new format, provider, public route or clinical data is enabled.

## Gates and residuals

Directed synthetic client/Worker, queue and M3 tests plus TypeScript are required on the exact tree. Historical R5 evidence is preserved but not transferred to this candidate. Cumulative V63/V70/H01, PostgreSQL/Miniflare, Web/Android and physical validation remain separate requirements. A production cutover, public-legacy compatibility, provider persistence, commercial headroom, remote configuration identity and recovery verification remain open. This document contains no personal records, access tokens or live storage paths.

## P0 second unit: identity protection

A11 now resolves exact first-party public locators only for the existing legacy helper's known attachment/avatar buckets, with explicit authenticated owner and decoded segment checks. Ambiguous, foreign, signed or traversal-like locators fail closed. Existing reads and bucket visibility remain unchanged. New physical deletions and migrations are not performed by this branch. The legacy random-ID upload no longer permits overwriting a collision and error responses omit raw provider details.

M3 verifies immutable content identity and current owner before applying remote ACKs or exposing downloaded/cached content. A stale failure cannot downgrade a newer synced asset. Remote owner is rechecked before confirmation. The existing M1/M3 schema, outbox and native cache are preserved. The directed gate includes A11 and M3 existing suites with additional identity tests. This is not a complete legacy cutover or proof of all concurrency paths; physical Web/Android and failure-injection coverage are still required.
