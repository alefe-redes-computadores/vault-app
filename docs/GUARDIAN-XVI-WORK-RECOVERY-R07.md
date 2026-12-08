# Guardian XVI — Experience & Performance recovery

Base: main 62a4440a210dbb75f00957003459c0adc795e0e3; Work checkpoint 3496b5e1; reconciliation cb50b7a8.

- R07: one account-scoped presentation preference projection; Home, Medication List and Mais share settings/Dexie. Distinct per-field revisions, outbox transaction, existing CAS, receipt required. Route session keeps search/filter/scroll but cannot override density or layout.
- Legacy device-level values remain readable as fallback. They are not evidence of account ownership or a dated explicit choice; never silently upload them. Choosing a value, including the displayed fallback, makes an explicit account preference. No legacy key is deleted.
- Temporary Home section reveal does not overwrite the preference. No clinical data or dose writer changes. Singular heading restored for the existing J01 single-occurrence UI contract; DP01 flow redesign remains out of scope.
- New nullable settings field is a **lab candidate**, not yet applied to production. Apply only after disposable Postgres validation, actual schema/RLS/trigger inspection, reviewed migration and backup/rollback plan. Existing old writers must preserve the column. Do not publish a cloud-enabled build against an unprepared backend.
- Gate status: not run at commit creation. No claim of physical Android, actual remote ACK, complete visual fidelity or publication. Promotion remains the owner's responsibility.
