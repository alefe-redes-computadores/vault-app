# Guardian XVI — Experience & Performance recovery

Base: main 62a4440a210dbb75f00957003459c0adc795e0e3; Work checkpoint 3496b5e1; reconciliation cb50b7a8.

- R07: one account-scoped presentation preference projection; Home, Medication List and Mais share settings/Dexie. Distinct per-field revisions, outbox transaction, existing CAS, receipt required. Route session keeps search/filter/scroll but cannot override density or layout.
- Legacy device-level values remain readable as fallback. They are not evidence of account ownership or a dated explicit choice; never silently upload them. Choosing a value, including the displayed fallback, makes an explicit account preference. No legacy key is deleted.
- Temporary Home section reveal does not overwrite the preference. No clinical data or dose writer changes. Singular heading restored for the existing J01 single-occurrence UI contract; DP01 flow redesign remains out of scope.
- New nullable settings field is a **lab candidate**, not yet applied to production. Apply only after disposable Postgres validation, actual schema/RLS/trigger inspection, reviewed migration and backup/rollback plan. Existing old writers must preserve the column. Do not publish a cloud-enabled build against an unprepared backend.
- Gate status: not run at commit creation. No claim of physical Android, actual remote ACK, complete visual fidelity or publication. Promotion remains the owner's responsibility.

## Recovery 01 and production R07

- Run 48119665026: TypeScript, pure preferences and disposable PostgreSQL PASS. V63 failed 12 contracts, primarily obsolete Home and layout implementation assertions plus the sealed inventory. J01 reached the collapsed secondary editor text ambiguity. No build or merge authorized from this failed run.
- Preserve the exact sealed list of 595 contracts; new R07 contract executes as a mandatory extension. No old contract removed. J01 now asserts one visible primary label, closed disclosure, editor visible when opened and closed again. Independent diagnostics still require every gate in final step.
- Production migration `20261208180137_vault_experience_preferences_r07` applied by authorized Supabase migration action. No automatic backup available and explicitly waived by owner. Additive nullable field only; atomic guarded preflight, 5 enabled guards afterward, RLS true, constraint validated, no populated new field at postflight. No clinical record read/write. Hosted end-to-end receipt and physical Android remain uncertified. Rollback: stop new application writers/revert candidate, retain column and any preferences; do not drop populated data.

## XVI-R2 — recovery 02

- Run 48126547446, exact parent 92544045b1ebde52b95758396efac7ad5965d4f7/tree 248594f8a9237593cd9eae7012b8e4f12d839517: V63 595/595, mandatory R07 pure extension, V70 Super/Final, TypeScript, disposable PostgreSQL, real static Web and Android exports PASS. Guardian XIV Chromium residual 4 viewports PASS. J01 failed at the exact-text summary locator (0 matches); J02–J05 failed at closed More destination; integrated preferences failed opening More at 320/390. J01 collective/singular, quick and authority core passed before the failure. No full lab PASS.
- Correct the nested summary locator without changing the clinical component; retain the closed/open editor assertions and add structural presence and reclose verification. More destination is opened before native hash transition and marked contextual against the existing disclosure restoration. Additional actual link, reload and return assertions; no test skip.
- Sentry privacy block confirmed: replay text/media masking was disabled and raw contexts/user were submitted by the hook. Restore minimal diagnostic authority through shared allowlisted events; no session replay, raw free text, URLs, users, breadcrumbs or tracing. Add mandatory synthetic sentinel gate without changing the historical 595 inventory.
- R07 remains applied; no SQL mutation. Production ACK/readback of an actual synthetic account, full visual fidelity, performance before/after, exact candidate Web/Android certification, signed APK, promotion and physical validation remain pending. No claim of PASS on this candidate until CI evidence.
