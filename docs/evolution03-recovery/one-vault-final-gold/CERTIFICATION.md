# ONE VAULT — final laboratory certification

2026-12-02 UTC. Product commit `5034d46773dd0052142a3ab150f4b69a1b520454`, tree `08a0a1cd9e4ca48678566a70f7f471da1cba0fdf`. Evidence-only commits follow.

## Strict final execution

`VAULT_V63_COLLECT_ALL=1 npm run test:release` on the exact product checkout, exit 0.

```text
[V63 COLETA] 593/593 | falhas=0
V63_R06_STATIC_OFFLINE_EXTENSION=PASS
V63_COLETA_INTEGRAL_APROVADA | executadas=593 | falhas=0
VAULT RELEASE GATE V63: 593 CONTRATOS OK
VAULT V70 FINAL — COMPLETUDE CONTRACT OK
FINAL_V63_RC=0
```

SHA-256 of the complete laboratory log: `e003200015e6ba3a5fe30a94afc652efa55dfb6f157324186b25c8406ca2e425`. Full log was in temporary sandbox; this document preserves exact terminal excerpts and digest, not the complete log.

First run found only missing historical tree in the shallow checkout. Exact B2247 commit `cb37d9926d982914c48f96a674e34bfe978c17b5` fetched; seven historical checks passed, 81 divergences reproduced (68 representations, 13 material). Historical test unchanged.

TypeScript exit 0; Update360 V34 38/38; H01-H04 15/15; R5 device authority 13/13; Home handler 28/28. Frozen H01 page, operational strip and global CSS byte-equal to B2254. R5 authority engine and adapter byte-equal to base checkpoint. Integrated real hook/core in Chromium with synthetic device/remote ports: transport retries, actual hold and invalid marker blocked, draft preserved, zero writes. J01 rerun after affected UI guards changed: 14 persisted, 12 taken, 2 not taken, exact balances, real outbox and duplicate rejection. J02-J05 laboratory evidence: see VISUAL-AUTHORITY.md and five sheets; not a pixel-identical claim or productive/physical validation.

## Signed-build handoff

HOLD MERGE / PROMOTION. Main remains `dcbfc0aa8c9a4eecc72da9d57b22071535b2da89`. Draft PR #49 is between laboratory branches only. GitHub Actions workflow prepared with versionCode >2254, exact package `com.alefejohsefe.vault`, signer reference B2254 SHA-256 `0ab0832dc5848fed53aef27a9a58259225d549b9488c20c998ba51ade2d5bed1`, and APK identity artifact (actual SHA, signer, commit, tree, versionCode, package, bytes). No new APK or signer result exists as of this evidence: pushes and draft PR yielded no registered workflow run; connector has no workflow_dispatch action, sandbox lacks authorized Git write credentials. Manual Run workflow on `vault-lab/one-vault-gold-b2254-fix` is the remaining operational trigger. Never replace signing key. Physical and productive validation reserved for later.
