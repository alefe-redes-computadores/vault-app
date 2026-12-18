#!/usr/bin/env bash
# DC15 fail-closed pre-signing gate: blocks Android keystore recovery and assembleDebug
# unless both Phase H integrated and focused workflows are completed/success on the exact SHA.
set -Eeuo pipefail

REPO="${VAULT_REPO:-alefe-redes-computadores/vault-app}"
EXPECTED_SHA="${VAULT_EXPECTED_SHA:-$(git rev-parse HEAD)}"
if [[ ! "$EXPECTED_SHA" =~ ^[0-9a-fA-F]{40}$ ]]; then
  echo "VAULT_RELEASE_STOP: VAULT_EXPECTED_SHA inválido para gate pré-assinatura: $EXPECTED_SHA" >&2
  exit 1
fi
EXPECTED_SHA="$(printf '%s' "$EXPECTED_SHA" | tr '[:upper:]' '[:lower:]')"

if [ "${VAULT_SIGNING_GATE_SKIP_GIT_MATCH:-0}" != '1' ]; then
  CHECKOUT_SHA="$(git rev-parse HEAD | tr '[:upper:]' '[:lower:]')"
  if [ "$CHECKOUT_SHA" != "$EXPECTED_SHA" ]; then
    echo "VAULT_RELEASE_STOP: HEAD local ($CHECKOUT_SHA) diverge de VAULT_EXPECTED_SHA ($EXPECTED_SHA)" >&2
    exit 1
  fi
fi

if [ -n "${VAULT_SIGNING_GATE_RUNS_FILE:-}" ]; then
  RUNS_FILE="$VAULT_SIGNING_GATE_RUNS_FILE"
  if [ ! -f "$RUNS_FILE" ]; then
    echo "VAULT_RELEASE_STOP: arquivo de workflows pré-assinatura ausente: $RUNS_FILE" >&2
    exit 1
  fi
  node scripts/vault-android-release-policy.cjs check-signing "$EXPECTED_SHA" "$RUNS_FILE" >/dev/null
  echo "DC15_PRE_SIGNING_GATE_PASS sha=$EXPECTED_SHA source=file"
  exit 0
fi

: "${GH_TOKEN:?VAULT_RELEASE_STOP: GH_TOKEN com actions:read requerido antes da assinatura Android}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

gh api --paginate --slurp "repos/$REPO/actions/runs?head_sha=$EXPECTED_SHA&per_page=100" > "$TMP/pages.json"
node - "$TMP/pages.json" "$TMP/sha-runs.json" <<'NODE'
const fs = require('node:fs');
const pages = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const flat = [];
for (const page of Array.isArray(pages) ? pages : [pages]) {
  if (Array.isArray(page?.workflow_runs)) flat.push(...page.workflow_runs);
}
fs.writeFileSync(process.argv[3], JSON.stringify({ workflow_runs: flat }));
NODE

node scripts/vault-android-release-policy.cjs check-signing "$EXPECTED_SHA" "$TMP/sha-runs.json" >/dev/null
echo "DC15_PRE_SIGNING_GATE_PASS sha=$EXPECTED_SHA source=github"
