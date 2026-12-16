#!/usr/bin/env bash
set -euo pipefail
# Content identity shared by both clinical labs. No mutable tag fallback,
# registry login, paid account or production endpoint. Only the exact image
# already used by active R7, even if obtained from Google's public Hub cache.
digest=sha256:f3bd19c606e442c3d7bdfa8002e03fe260a1023351e0ea4598032022b68dd6e3
for reference in "postgres@$digest" "mirror.gcr.io/library/postgres@$digest"; do
  echo "PG17_IMAGE_SOURCE=$reference" >&2
  if docker pull "$reference" >&2 &&
     docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$reference" | grep -E "@${digest}$" >&2; then
    printf '%s\n' "$reference"
    exit 0
  fi
  echo "PG17_IMAGE_UNAVAILABLE_OR_UNVERIFIED=$reference" >&2
done
echo 'PG17_EXACT_IMAGE_UNAVAILABLE: required laboratory cannot execute' >&2
exit 1
