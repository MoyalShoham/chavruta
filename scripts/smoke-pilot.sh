#!/usr/bin/env bash
# Boots docker-compose.pilot.yml for the host "localhost" (Caddy then signs its own certificate) and
# checks what a closed pilot relies on. Used by CI, after smoke.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME=chavruta-smoke-pilot
export COMPOSE_FILE=docker-compose.yml:docker-compose.pilot.yml:scripts/smoke-pilot.yml
export CHAVRUTA_CORPUS=demo CHAVRUTA_WEB_PORT=3298 CHAVRUTA_LLM_MODE=replay
export CHAVRUTA_HOST=localhost CHAVRUTA_SIGNUP_CODE=smoke-code CHAVRUTA_MODEL_BUDGET_PER_MONTH=1
export CHAVRUTA_SECRETS_DIR=./secrets-smoke
cleanup() {
  docker compose logs --tail 40 api caddy web backup || true
  docker compose down -v >/dev/null 2>&1 || true
  docker run --rm -v "$PWD/secrets-smoke:/s" python:3.12-slim sh -c 'rm -f /s/*' >/dev/null 2>&1 || true
  rm -rf secrets-smoke || true
}
trap cleanup EXIT
docker compose up -d --build
base=https://localhost:3243
for _ in $(seq 1 180); do
  if curl -fsSk "$base/api/health" >/dev/null 2>&1; then break; fi
  sleep 5
done
status=$(curl -fsSk "$base/api/status")
grep -q '"signup_code":true' <<<"$status"
grep -q '"billing":true' <<<"$status"

signup() { # signup CODE [curl options]: prints the HTTP status
  local code=$1; shift
  curl -sk -o /tmp/smoke-signup.json -w '%{http_code}' "$@" -H 'X-Chavruta-Client: smoke' \
    -H 'Content-Type: application/json' \
    -d "{\"username\":\"smoke\",\"password\":\"smoke-password\",\"code\":\"$code\"}" "$base/api/signup"
}
[ "$(signup wrong)" = 403 ]
jar=$(mktemp)
[ "$(signup smoke-code -c "$jar")" = 200 ]
grep -q '"left":3' /tmp/smoke-signup.json
grep -q TRUE "$jar" # the session cookie is Secure
# Mapping a sugya and paying are closed.
post() {
  curl -sk -o /dev/null -w '%{http_code}' -b "$jar" -H 'X-Chavruta-Client: smoke' \
    -H 'Content-Type: application/json' -d "$2" "$base$1"
}
[ "$(post /api/anatomy '{"ref":"Berakhot 3a"}')" = 402 ]
[ "$(post /api/billing/checkout '{}')" = 503 ]
# nginx believes Caddy about who the client is, not Caddy's own address.
docker compose logs web | grep 'POST /api/signup' >/tmp/smoke-web.log
if grep -q '172\.30\.99\.2 ' /tmp/smoke-web.log; then echo "nginx logs the proxy's address"; exit 1; fi
# Plain HTTP goes to HTTPS, and the first backup is there and whole.
[ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3280/)" = 308 ]
docker compose exec -T backup sh -c 'gzip -dc /backups/chavruta-*.sql.gz | grep -q "PostgreSQL database dump complete"'
echo "pilot smoke test passed"
