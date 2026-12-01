#!/usr/bin/env bash
set -euo pipefail
cd "$RUNNER_TEMP/candidate"
export CAPACITOR_BUILD=0 VAULT_WEB_STATIC_BUILD=1 NEXT_PUBLIC_VAULT_NATIVE_RUNTIME=web TZ=America/Sao_Paulo
export UI_GATE_DIR="$RUNNER_TEMP/macro02-ui"
mkdir "$UI_GATE_DIR"
for f in bootstrap.cjs browser.cjs run.sh queue-contract.cjs profile-contract.cjs; do git -C "$GITHUB_WORKSPACE" show "d2a024e72b0a4796ed06ae3064b538c2960d2aeb:.github/macro02-ui/$f" > "$UI_GATE_DIR/$f"; done
git -C "$GITHUB_WORKSPACE" show f5a07eeefb655f59f84ca33bc2437c990bdb7a02:.vault-evo03-r20/input.zip > "$RUNNER_TEMP/input.zip"
echo "8eb5ba484a547aca71e15af18ca45094abbcebcf9881ac7b202af91e13356bd7  $RUNNER_TEMP/input.zip" | sha256sum -c -
unzip -q "$RUNNER_TEMP/input.zip" -d "$RUNNER_TEMP/original"
cp "$RUNNER_TEMP/original/r20/static-export-resolver.cjs" "$UI_GATE_DIR/"
python3 "$RUNNER_TEMP/original/r20/adapt-r26-static.py" "$UI_GATE_DIR"
python3 "$GITHUB_WORKSPACE/docs/evolution03-recovery/lab/b2253/adapt-browser-visual-final.py" "$UI_GATE_DIR"
export ESBUILD_MODULE="$UI_GATE_DIR/tools/node_modules/esbuild" PLAYWRIGHT_MODULE="$UI_GATE_DIR/tools/node_modules/playwright" BOOTSTRAP_BUNDLE="$UI_GATE_DIR/bootstrap.js"
node "$UI_GATE_DIR/queue-contract.cjs" "$PWD"
node "$UI_GATE_DIR/profile-contract.cjs" "$PWD"
node scripts/h01-recovery/prepare-next-font-ci.cjs "$PWD"
node scripts/ci-build-web-resilient.cjs
node scripts/verify-static-release-stability.cjs web
npm install --prefix "$UI_GATE_DIR/tools" --no-audit --no-fund --save-exact playwright@1.56.1 esbuild@0.25.12
"$UI_GATE_DIR/tools/node_modules/.bin/playwright" install --with-deps chromium
node "$UI_GATE_DIR/bootstrap.cjs"
bash "$UI_GATE_DIR/run.sh" 2>&1 | tee "$RUNNER_TEMP/evidence/browser.log"
for m in UI_OFFLINE_RELOAD_AND_HISTORY_PASS UI_COLD_OFFLINE_PROFILE_AND_OUTBOX_PASS UI_BACKUP_ACTIVE_RECEIPT_READ_PASS UI_RECONNECT_EXACT_RETRY_NO_DUPLICATE_PASS MACRO02_ACTIVE_PREMIUM_BROWSER_PG17_GATE_PASS B2253_P0_NO_TAKE_PASS B2253_UNIT_REUSE_PASS B2253_PARTIAL_BATCH_PASS B2253_HOME_NO_TAKE_PASS B2253_REAL_FORM_GEOMETRY_PASS B2253_UNIT_PREVIEW_PASS; do grep -Fxq "$m" "$RUNNER_TEMP/evidence/browser.log"; done
