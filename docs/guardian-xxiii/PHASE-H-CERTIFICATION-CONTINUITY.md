# Phase H — certification continuity / 2026-12-15

Authority: owner mandate (Local First restoration, no regression to satisfy legacy tests). Candidate remains isolated; no publication.

## Evidence preserved

- 95c8412a15b8779b38d2d4f8684fc9f6e5878e7b: focused run 49644959126 SUCCESS; integrated run 49644959108 FAILURE. Do not relabel the latter as a pass.
- Integrated browser RC01/Discovery/BR04 passed; DP01 and quick dose passed before the SOS disclosure assertion. The assertion expected the former exact button text, not the new compact trigger plus selected option.
- Integrated clinical: RX04 PostgreSQL concurrency, care continuity in three zones and P0 lifecycle passed. V63/V70 aggregate failed: isolated TypeScript import resolution and M128/SS7/V219 source assertions. Preserve full logs.
- Premium PERF11, simulated 80ms delay, eight items: prior P50/P95 1478.92/1493.40ms; candidate 22.63/30.37ms. Remote requests 18 -> 0 in timed local path; one wake per individual, at most two per eight items. Historical exact-call gate (18 -> 6) failed; material timing improvement and wake contract passed. No physical Android or remote ACK latency was measured.

## Contract migration, not regression

- Historical call-count evidence retained. New verified Premium local-intent gate requires **zero** remote authorization/enrollment calls in **every** measured local action, keeping the existing P50/P95 improvement floors, exact baseline counts, wake limits, scope, local outbox and stock assertions. The historical legacy-compatible path keeps its original gate.
- Chromium paired source harness invokes the actual source-specific authority method, uses an actual IndexedDB device-marker table and exact scoped record lookup with synthetic identities; historical source stays on its original strict method. No fabricated remote ACK. UI timing and physical device timing remain distinct.
- M128/SS7 validate the common executable quantity contract, exact applied proof, scope, edited totals and absent proof. No stale numeric total may pass as an applied package. V219 follows the centralized prescription projection, preserving exact source ID and owner/medication guards. SOS browser tests open the compact unit picker and confirm the retained selection; no old redundant controls restored.
- Strict transport, ACK-CAS, server denial, integrity, RLS, and all cumulative gates remain mandatory. Nothing in this checkpoint authorizes merge or promotion.

## Next evidence boundary

New candidate must pass directed and cumulative labs, exported routes and design, actual browser metrics, and protected Android export. Certification is not physical owner homologation. The separate emergency PR #73 remains untouched.

## Second certification and common compiler dependency

- 2d3ad8a7: run 49647725989 directed SUCCESS; integrated 49647725986 performance SUCCESS. All Premium local samples used zero remote calls; historical legacy gate also passed. Clinical RX04/P0/care passed, but aggregate V63/V70 failed. M128/SS7/V219 now passed. The remaining ten suites shared a standalone compiler dependency on the application's alias-based type graph; changing the import to relative in the previous commit had exposed this graph rather than isolating it.
- 5532f09d: pure wire provenance moved into the existing dose-premium domain and re-exported by the application helper. Original literals, scope/stock/receipt validation and standalone compiler options retained. No tests removed. Explicit auth rejection still fails closed; SDK retryable fetch, 429 and 5xx response errors are now transient rather than durable denial. Existing exact-token checks retained.
- Exact-source isolated check: Git blob hashes matched 4d173c6189d198ad846f71df2c01a8ec0fe8a20e (enrollment), 2ffe8309a980b363dec32faa0a3bcacac76dc2e6 (provenance), 84b5bb36a638ba870d777ddd101e4b0ea65ddb0c (lifecycle), 2cb4fcefc4949904f111ee71d47d326a258ddc34 (parser). Node 22.16 / TypeScript 5.8: strict compilation of the pure provenance/lifecycle modules PASS, 37/37 isolated checks PASS with synthetic SDK ports, including transport errors, denied tokens, foreign identity, coalescing and exact provenance. This is not the V63/V70 aggregate or physical certification.
- Browser RC01/Discovery/BR04 and canonical writer/modal journeys and Web export passed at 2d3ad8a7. The visual/export job was in_progress when this checkpoint was recorded. Preserve that run rather than cancel it for the corrected head. Production and emergency PR #73 untouched.

## Exported acquisition route — second integrated run

- H01 design fidelity passed all 32 cells at 2d3ad8a7, after Web export and canonical Chromium journeys passed. AQ01/AQ02/AQ03/ST03 stopped at the appearance action. The former fixture expected a universal appearance CTA on the latest Aché receipt even though its predecessor was Ache (same canonical manufacturer); it also expected the former button label. The Phase H rule must not regress.
- Updated the actual exported route fixture to use a genuine latest manufacturer change and check the current action, existing editor readback and origin return. Added separate negative journeys for historical change, same manufacturer alias and manufacturer receipt mismatch. Existing package quantity, history exclusion, stock preview, foreign receipt and immutable fact assertions retained. No production application change for this test repair.
- Full rerun required on the corrected head; previous integrated run remains FAILURE. Android export and paired browser performance were skipped after AQ03 failure and cannot be claimed as passes.

## Third integrated run — legacy policy extraction dependencies

- 6d2e520b: directed 49651968024 SUCCESS; integrated 49651968087 performance SUCCESS; Web, canonical Chromium, H01 and AQ01–AQ03/ST03 exported journeys SUCCESS. The ten standalone Macro02 compilation failures are no longer present. Aggregate clinical remains FAILURE due to V215 and V203 extracting the production policy function body without its newly imported real mirror projection; both report ReferenceError projectSUSMirrorM2. TypeScript PASS. No clinical assertion failure or other distinct failing suite was identified in the completed clinical log.
- Corrected the two harnesses to bind the actual pure projection from the candidate, retaining deterministic clock/base-policy ports and all existing checks, and added composed-policy assertions for exact closed mirror, open same-day commitment, cross-person isolation and stored date preservation. No app code change, no identity stub, no clinical logic rollback.
- Preserve in-flight paired browser performance/Android export evidence rather than cancelling it. The cumulative rerun on the corrected source is still mandatory.

## Third integrated run — browser and export completion

- Run 49651968087 finished: browser-and-exports SUCCESS (job 152926932589), performance SUCCESS (job 152926933320), clinical FAILURE (job 152926933262, V203/V215 extraction errors described above). Directed 49651968024 SUCCESS. Both Web and unsigned Android static export passed, H01 32/32 and AQ01–AQ03/ST03 passed. No physical Android or production acceptance is claimed.
- Actual source-matched Chromium PERF11 at simulated 80ms: individual action-to-visible P95 297.064 -> 66.929ms (77.47% lower), three actions 1056.386 -> 111.347ms (89.46% lower). All six paired cells retained, verified local authority calls 3/12 -> 0. At 0ms the candidate P95 is 78.668 vs 73.585ms for individual, 108.703 vs 108.493ms for three; candidate P50 for three is 106.451 vs 93.194ms. These adverse zero-latency samples are retained, not called improvements. Synthetic remote delay, no remote ACK timing or physical device evidence. PERF09 paired gate and exported navigation performance gate passed.
- Separate real domain laboratory Premium at 80ms: P95 reductions 97.80% (individual) and 97.82% (eight), remote precommit calls 3/18 -> 0 and eight sync wakes -> two. This is a different measurement boundary, not a UI or ACK timing.
- HEAD 71a1d5f2 changed only tests/documentation. This checkpoint triggers the mandatory full candidate recertification, now that the previous browser job completed. No gate removed or weakened, no production mutation, PR #73 untouched. Await actual cumulative results and MASTER coordination before release.

## Fourth integrated run — exact allowlist and DP01 wording

- HEAD 700a766b: directed 49655837049 SUCCESS; integrated 49655836925 performance SUCCESS; RX04, care, P0 and TypeScript PASS. V63 explicitly reported 595 collected, two failures (M66, V272). V203/V215 now pass. M66 rejected the newly pure provenance module because its exact test-only allowlist had not yet been updated. V272 required obsolete literal wording from the earlier guided review. Neither indicates a demonstrated runtime regression.
- Admit only independent-acquisition-provenance to the strict pure loader; no wildcard or mock. V272 now verifies the actual Phase H review language, no persistence at selection, final save, validated selection and explicit time. The original final guided action guard, temporal resolution and all unrelated assertions remain intact. Existing real Chromium guided/collective journeys already exercise no writes before Save, disabled incomplete submissions and durable writes after explicit confirmation. No app code changed.
- Add V203/V215/M66/V272 to the existing Phase H focused gate so these exact suites are verified before the full cumulative collection. Keep the same integrated concurrency group; for H only queue rather than interrupt the in-flight browser evidence. No gate removed. Current browser run at last inspection was executing H01; prior 6d2e520b full browser/Android SUCCESS retained. No promotion or merge.

## Focused follow-up — one remaining loader failure

- a47b074d focused run 49657483623: M66 56 checks PASS, V272 PASS, V203 PASS, PostgreSQL R7 and TypeScript PASS. Only V215 failed before its assertions because the old standalone access-action evaluator still delegated the real @/lib/careflow-m2/withdrawal-coherence import to Node. This is distinct from the prior extracted policy binding failure.
- Consolidate V215/V218 on an exact allowlisted real-module loader for the withdrawal policy graph. Keep all existing assertions and production code unchanged. Validate both fixtures against the exact candidate source before publication of the correction where tooling permits. The queued cumulative run for a47b074d is superseded by this correction in the same concurrency group; preserve the in-flight prior browser run.

## Certified checkpoint and MASTER terminal delta

- Exact HEAD 84f87058a4ef3a2cdacff8293ef501dd296a532c: focused 49658971116 SUCCESS, integrated 49658971171 3/3 SUCCESS, V63 595/595 zero failures, V63/V70 canonical PASS, TSC PASS, H01 32/32, AQ/ST and Web/unsigned Android export PASS. PERF11 browser 80ms P95 single 296.556→69.932 ms and three 1057.063→134.985 ms, 3/12→0 calls; zero-latency individual P95 74.910→91.729 ms adverse sample retained. No physical or remote ACK measurement. MASTER #7752084059 independently confirms tested contracts and directs outstanding coverage. Preserve exact SHA, no merge/promotion authorization.
- Terminal delta: consultation status/delete now use scoped safe ONE TOAST and prevent duplicate delete while pending; deletion checks actual owner and same row revision within transaction, preserves contextual return. Withdrawal receipt-link errors no longer expose raw exceptions. Reminder settlement distinguishes failure from successful completion, waits for all ports and suppresses stale completion events; native status query is latest-request guarded and explicitly marks incomplete attempt, no delivery claim. Supply overview now scope-gates retained live-query results (not yet shared read measurement). New focused fixture added. Further route inventory, shared navigation/picker, shared supply reads, alert dedup and physical validation remain outstanding; no claim of terminal coverage.

## Terminal continuation — receipt identity and navigation

- 0e371586 runs 49666673368/49666673424: diff preflight failed on trailing whitespace in this checkpoint. Clinical/performance/focused did not reach valid test execution; browser-and-exports SUCCESS. Correct the whitespace, not the gate. Certified 84f87058 remains unchanged.
- Acquisition withdrawal picker now projects exact account/person/medication/public commitment IDs, excludes completed-linked/foreign/duplicate IDs, localizes civil date and status, renders medication icon for the selected commitment rather than treating its ID as a medication ID, hides search for short lists, and blocks invalid selected relation instead of silently clearing it. No receipt, acquisition or stock inference. Existing repository authority unchanged.
- Acquisition receipt success presentation compacted with medication identity and progressive disclosure of persistence details; existing review/return actions and manufacturer guards preserved. Uses shared compact navigation and secondary disclosure. Narrow and large-font browser recertification remains required. No change to treatment H05 freeze.
- Shared supply read measurement remains outstanding: verified existing shared Brain context has all nine collections; reuse must preserve current-scope readiness and fallback availability, not merely remove independent reads. No latency claim.

## Terminal continuation — reuse shared supply snapshot

- HEAD 2811c71d focused 49671599124 SUCCESS; integrated 49671598934 clinical and performance SUCCESS, browser/export ongoing at H01 at inspection. Preserve previous exact evidence, including V63/V70 and the new feedback/receipt tests.
- Existing HealthIntelligenceProvider encloses the authenticated app and loads all nine supply collections in the same owner/person transaction. Both supply hooks now reuse that complete current-scope snapshot, preserving the original 9-collection and 4-collection independent reads when the shared engine is absent, unavailable or still loading. Cold navigation retains the former direct local queries rather than waiting for a larger intelligence calculation. A pending or cross-scope snapshot never publishes another person's data or a false-ready empty result. No duplicate provider, new write authority, or network dependency. No mutation of shared arrays.
- Added real hook-body synthetic-port test counting 13 redundant reads to zero for one overview plus one supply consumer when ready, cold direct availability, scope switches and fallback. This is query-count evidence only once executed, not a timing or physical claim. Warm navigation/large-text evidence and remaining route/feedback/alert coverage still required.

## Terminal continuation — shared feedback and width

- HEAD 2811c71d: integrated 49671598934 all three jobs SUCCESS, focused 49671599124 SUCCESS. HEAD 94a08474: focused 49673193984 SUCCESS (real hook-body synthetic ports 13 redundant reads to 0, cold fallback and scope fence PASS); integrated 49673194033 performance SUCCESS, clinical/browser still running at inspection.
- In this delta, reuse safe operation feedback across clinical exam/record/document, personal document/account/card and medication details. Medication name correction distinguishes the confirmed first write from an unconfirmed subsequent review; remove page-specific toast/timers and use ONE TOAST without adding a second loading indicator. Preserve confirmation and identity gates. Compact existing personal/clinical document navigation, safe-area medication header, remove extra horizontal maintenance wrapper while preserving owner disclosure, confirmation and existing advanced page access. No claim of all-route visual proof.
- Remove redundant page-level prescription notification cancellation; repository requests canonical reminder reprojection after logical deletion. Legacy native cancellation currently best-effort; confirmed removal of old notifications and full persisted reconciliation still require separate evidence. No delivery claim.
- Added focused safe-error projection and structural contracts. Further route inventory/width, native lifecycle reconciliation and physical warm-navigation/resume still outstanding. No production mutation, merge or promotion.

- Exam doctor/location creation also distinguishes a returned directory record ID from an incomplete subsequent link; if that ID is known, exit creation mode and direct review of the existing relationship rather than immediately inviting duplicate creation. No automatic linkage or rollback claim.

## Terminal continuation — contextual alert lifecycle

- Exact 94a08474 focused 49673193984 and integrated 49673194033 all SUCCESS; shared supply synthetic query-count evidence certified. Exact a4a19df1 focused 49675720461 SUCCESS; integrated 49675720688 performance SUCCESS, clinical/browser in progress at inspection. Preserve both completed and pending evidence separately.
- Supply insight index excludes stale agendada rows carrying explicit receipt/completion evidence, invalid civil dates and foreign owners; an unlinked private pharmacy appointment does not implicitly inherit a public supply process. Explicit pharmacy/process relations and independently open public commitments remain actionable. No historical mutation, no inferred withdrawal completion or authorization. Extend actual V102 producer tests for closure, reopening, independent purchase, scope and explicit relationship; include V102 in directed gate.
- Prescription native projection rejects ambiguous document identities across the authenticated account while retaining unique ownership IDs for legacy reminder cleanup; foreign account rows do not influence a valid local projection. Extend existing real lifecycle tests for contradictory identity and completed commitment evidence. Contextual reconciler indexes insight IDs once instead of repeated search and reports failed reconciliation through existing sanitized inbox error event rather than raw exception logs. This delta does not claim native delivery, full orphan removal, or physical validation.

## Terminal continuation — verify native pending cancellation

- Exact c781130b focused 49678534061 and integrated 49678534502 all SUCCESS; V63 595/595 zero failures, V63/V70 and TSC PASS. Preserve checkpoint. Night automation first cycle completed without confirmed GitHub access or modifications; branch remained identical at inspection.
- Existing serialized native reconciliation now reads back the pending set only after cancellation. A successful plugin call with remaining IDs no longer produces a false cancellation fact or replaces those alarms. Partial removal records only confirmed absent IDs; subsequent scoped reconciliation retries remaining IDs. The authenticated shell's foreign contextual cleanup reuses the same verification. No new native store or periodic polling; unchanged sets retain a single read. This confirms pending-set removal only, not delivery or clinical resolution.
- Added executable synthetic native-port fixture for accepted, no-op, partial, rejected, failed readback, retry and scope isolation; added to directed gate. Legacy document cancellation outside the canonical reconciler, native device behavior, warm navigation and coverage matrix remain to be evidenced. No release.
