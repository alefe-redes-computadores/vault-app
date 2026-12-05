# Digital identity and publication parity — Guardian XIII
Status: candidate, HOLD merge. No production code promoted by this lab.

- Default deny: git.deploymentEnabled=false is documented by Vercel for all automatic Git deployments. Every preview or production deploy now requires intentional creation after gates. Existing branches predating this config must inherit it before any push; project-wide Git policy remains a separate operational check.
- Main remains the source of authorized releases. Use exact SHA, query existing READY/BUILDING deployments first, reuse exact production artifact when valid, never force a duplicate. Stage a production build, verify static gates and SHA, then explicitly promote. A P0 follows the same minimal path, without bypassing gates or waiting for unrelated work.
- Web export emits /vault-release.json from actual git HEAD after static gate. no-store headers. Vercel commit env mismatch fails closed. No secrets, user data, or tokens in identity.
- Protected Android publisher checks both public origins against exact APK source SHA immediately before release. Failure blocks promotion, no override for stale or missing web. No new service or token required for this verification.
- For scheduled monitoring, run the verification against the latest authorized release SHA; do not automatically roll back when Web is ahead intentionally. Keep existing deployment ID as rollback and reconcile both aliases after promotion.
- Compatibility: old origin remains live. No cross-origin copying of tokens, drafts or queues; local-only drafts require an independently verified owner-safe migration or continued use of old origin. No redirect forced.
- B2382 web repaired externally on exact 78905427, not rebuilt just to add marker. The identity endpoint is for subsequent certified release.
- Classification: GitHub release/API, Supabase, vault://callback, relative SW/manifest, native package/signing = PRESERVE; old PWA address = COMPATIBILITY; institutional public marketing URLs = MIGRATE only on explicitly reviewed call sites; old evidence/docs = HISTORICAL. No blind replacement.
