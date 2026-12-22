#!/bin/sh
# Usage : ./scripts/smoke-test.sh [URL]
# Variables : EXPECTED_VERSION (facultatif), RETRIES (défaut 30).
set -eu

BASE_URL="${1:-${BASE_URL:-http://localhost:8080}}"
RETRIES="${RETRIES:-30}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail() { echo "ÉCHEC : $*" >&2; exit 1; }
ok() { echo "OK : $*"; }

# fetch CHEMIN CODE_ATTENDU : écrit $TMP/body et $TMP/headers
fetch() {
  code="$(curl -sS --max-time 5 -H 'Accept-Encoding: identity' \
    -D "$TMP/headers" -o "$TMP/body" -w '%{http_code}' "$BASE_URL$1")" || fail "requête impossible : $1"
  [ "$code" = "$2" ] || fail "$1 : HTTP $code (attendu $2)"
}

contains() { grep -qF -- "$1" "$TMP/body" || fail "contenu absent : $1"; }
header() { grep -qiE -- "$1" "$TMP/headers" || fail "en-tête absent : $1"; }

echo "Attente de $BASE_URL ..."
i=0
until curl -fsS --max-time 2 -o /dev/null "$BASE_URL/health.json" 2>/dev/null; do
  i=$((i + 1))
  [ "$i" -lt "$RETRIES" ] || fail "le serveur ne répond pas après $RETRIES essais"
  sleep 1
done

fetch /health.json 200
grep -qE '"status"[[:space:]]*:[[:space:]]*"ok"' "$TMP/body" || fail "health.json : statut incorrect"
header '^cache-control: *no-store'
ok "health.json"

fetch / 200
contains "DevOps Minimal Blog"
contains 'id="posts"'
header '^content-security-policy:'
header '^x-content-type-options: *nosniff'
header '^cache-control: *no-cache'
ok "page d'accueil et en-têtes"

asset="$(grep -oE 'app\.js\?v=[^"]+' "$TMP/body" | head -n 1)"
[ -n "$asset" ] || fail "app.js non versionné dans index.html"
fetch "/$asset" 200
header '^cache-control:.*immutable'
ok "assets versionnés et mis en cache"

fetch /posts.json 200
count="$(grep -c '"slug"' "$TMP/body")"
[ "$count" -ge 3 ] || fail "posts.json : $count article(s)"
ok "posts.json ($count articles)"

fetch /version.json 200
contains '"version"'
if [ -n "${EXPECTED_VERSION:-}" ]; then
  contains "\"version\": \"$EXPECTED_VERSION\""
fi
ok "version.json"

curl -sS --max-time 5 -H 'Accept-Encoding: gzip' -D "$TMP/headers" -o /dev/null "$BASE_URL/posts.json"
header '^content-encoding: *gzip'
ok "compression gzip"

fetch /absent-xyz 404
ok "404 sur une ressource absente"

echo "Smoke test réussi."
