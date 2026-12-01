#!/usr/bin/env bash
set -euo pipefail
root="$GITHUB_WORKSPACE"
base=e3925010a08a9d010de358ca10f7f9c996c69af3
oldmain=3f79080fa24ac9582b009db809b95cd65fe9e5ac
main=ea098520b56dda12bdfd97b3c3c9d21f382eb454
test "$(git rev-parse "$base^{tree}")" = 11ff248020c80521d9157e9a4c5fe1f35c28cca5
base64 -d "$root/docs/evolution03-recovery/lab/b2253/union.patch.gz.b64" | gzip -d > "$RUNNER_TEMP/union.patch"
echo "8b5db495f15afd773b4e11fb3db9b6819be07542be41f6c0ea36bdeae36768e9  $RUNNER_TEMP/union.patch" | sha256sum -c -
git worktree add --detach "$RUNNER_TEMP/candidate" "$base"
cd "$RUNNER_TEMP/candidate"
git apply --index --binary "$RUNNER_TEMP/union.patch"
test "$(git write-tree)" = 8a4048515a79ae1f3da9a2b5b58559af32192a43
git diff --cached --check
base64 -d "$root/docs/evolution03-recovery/lab/b2253/followup.patch.gz.b64" | gzip -d > "$RUNNER_TEMP/followup.patch"
echo "6881b8ef76e5fd4bba5a79e311260f3f8905d0ba94dfc4cea31fbc823c818313  $RUNNER_TEMP/followup.patch" | sha256sum -c -
git apply --index --binary "$RUNNER_TEMP/followup.patch"
test "$(git write-tree)" = 48247e81cac9ab3b85aca357fdd522e1ebad35c3
git diff --cached --check
base64 -d "$root/docs/evolution03-recovery/lab/b2253/contracts.patch.gz.b64" | gzip -d > "$RUNNER_TEMP/contracts.patch"
echo "f5e5361b9b53c695e0024d8bda64165946748ebd7b62fb68bdf0818e5ad60fd0  $RUNNER_TEMP/contracts.patch" | sha256sum -c -
git apply --index --binary "$RUNNER_TEMP/contracts.patch"
test "$(git write-tree)" = 9845f7449318212c0951a567c0260add08651fea
git diff --binary "$oldmain" "$main" | git apply --index --binary
git diff --cached --check
git diff --name-only "$oldmain" "$main" | while IFS= read -r p; do test "$(git hash-object "$p")" = "$(git rev-parse "$main:$p")"; done
base64 -d "$root/docs/evolution03-recovery/lab/b2253/visual-label.patch.gz.b64" | gzip -d > "$RUNNER_TEMP/visual-label.patch"
echo "72968c8c345d76f7bb362335a5a0e33bc3d369ee44ab05a96b53f8ab3ad5d4ba  $RUNNER_TEMP/visual-label.patch" | sha256sum -c -
git apply --index --binary "$RUNNER_TEMP/visual-label.patch"
test "$(git write-tree)" = 417cca659381747dbc0e2f29b1c5ed636406f813
node -e 'if(require("./vercel.json").git.deploymentEnabled["vault-lab/guardian-final-integration-b2253"]!==false)process.exit(1)'
mkdir -p "$RUNNER_TEMP/evidence"
git write-tree | tee "$RUNNER_TEMP/evidence/candidate-tree.txt"
git diff --cached --binary > "$RUNNER_TEMP/evidence/candidate.patch"
git diff --cached --stat > "$RUNNER_TEMP/evidence/diff-stat.txt"
git -c user.name="Guardian Lab" -c user.email="lab@vault.invalid" commit -m "lab: materialize exact Work integration plus latest main CI (HOLD)"
git rev-parse HEAD >> "$RUNNER_TEMP/evidence/candidate-tree.txt"
