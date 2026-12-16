#!/usr/bin/env bash
set -euo pipefail
# Offline negative/positive controls for registry selection ONLY; never a
# substitute for the real PostgreSQL image/version, SQL or concurrent tests.
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
mkdir "$tmp/bin"
cat > "$tmp/bin/docker" <<'MOCK'
#!/usr/bin/env bash
set -euo pipefail
reference="${@: -1}"
printf '%s %s\n' "$1" "$reference" >> "$MOCK_CALLS"
digest=sha256:f3bd19c606e442c3d7bdfa8002e03fe260a1023351e0ea4598032022b68dd6e3
case "$reference" in
  "postgres@$digest") source=primary ;;
  "mirror.gcr.io/library/postgres@$digest") source=mirror ;;
  *) exit 70 ;;
esac
case "$1" in
  pull)
    [[ "$MOCK_MODE" != both_denied ]]
    [[ "$MOCK_MODE" != fallback || "$source" != primary ]]
    ;;
  image)
    [[ "$2" == inspect ]]
    if [[ "$MOCK_MODE" == wrong_digest && "$source" == primary || "$MOCK_MODE" == both_wrong ]]; then
      printf 'postgres@sha256:unverified\n'
    else
      printf '%s\n' "$reference"
    fi
    ;;
  *) exit 71 ;;
esac
MOCK
chmod +x "$tmp/bin/docker"
digest=sha256:f3bd19c606e442c3d7bdfa8002e03fe260a1023351e0ea4598032022b68dd6e3
for mode in primary fallback wrong_digest both_denied both_wrong; do
  : > "$tmp/calls"
  set +e
  actual=$(PATH="$tmp/bin:$PATH" MOCK_MODE="$mode" MOCK_CALLS="$tmp/calls" bash "$here/pull-pg17-lab-image.sh" 2>"$tmp/stderr")
  rc=$?
  set -e
  case "$mode" in
    primary) [[ $rc == 0 && "$actual" == "postgres@$digest" ]]; [[ $(wc -l < "$tmp/calls") == 2 ]] ;;
    fallback|wrong_digest)
      [[ $rc == 0 && "$actual" == "mirror.gcr.io/library/postgres@$digest" ]]
      grep -Fx "pull postgres@$digest" "$tmp/calls"
      grep -Fx "pull mirror.gcr.io/library/postgres@$digest" "$tmp/calls"
      ;;
    both_denied|both_wrong)
      [[ $rc != 0 && -z "$actual" ]]
      grep -F 'PG17_EXACT_IMAGE_UNAVAILABLE' "$tmp/stderr"
      ;;
  esac
  echo "PG17_REGISTRY_SELECTION_CONTROL_PASS=$mode"
done
