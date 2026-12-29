#!/usr/bin/env bash
# Boots docker-compose.pilot.yml for the host "localhost" (Caddy then signs its own certificate) and
# checks what a closed pilot relies on. Used by CI, after smoke.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME=chavruta-smoke-pilot
export COMPOSE_FILE=docker-compose.yml:docker-compose.pilot.yml:scripts/smoke-pilot.yml
export CHAVRUTA_CORPUS=demo CHAVRUTA_WEB_PORT=3298 CHAVRUTA_LLM_MODE=replay
export CHAVRUTA_HOST=localhost CHAVRUTA_SIGNUP_CODE=smoke-code CHAVRUTA_MODEL_BUDGET_PER_MONTH=1
export CHAVRUTA_LEGAL_UPDATED=2027-01-01 CHAVRUTA_LEGAL_BUSINESS_NUMBER='עוסק 000'
export CHAVRUTA_LEGAL_POSTAL_ADDRESS='1 Test St, Testville' CHAVRUTA_LEGAL_HOSTING='Test Host'
export CHAVRUTA_SECRETS_DIR=./secrets-smoke CHAVRUTA_BACKUP_COPY=/a-second-disk # smoke-pilot.yml puts a tmpfs there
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
grep -q '"guest_reading":true' <<<"$status"
# The policy is on, and what it leaves open comes from the environment, Hebrew and commas included.
grep -q '"legal":true' <<<"$status"
legal=$(curl -fsSk "$base/api/legal")
for value in 2027-01-01 'עוסק 000' '1 Test St, Testville' 'Test Host'; do grep -qF "\"$value\"" <<<"$legal"; done

signup() { # signup CODE CONSENT [curl options]: prints the HTTP status
  local code=$1 consent=$2; shift 2
  curl -sk -o /tmp/smoke-signup.json -w '%{http_code}' "$@" -H 'X-Chavruta-Client: smoke' \
    -H 'Content-Type: application/json' \
    -d "{\"username\":\"smoke\",\"password\":\"smoke-password\",\"code\":\"$code\",\"consent\":$consent}" "$base/api/signup"
}
[ "$(signup wrong true)" = 403 ]
[ "$(signup smoke-code false)" = 422 ]
jar=$(mktemp)
[ "$(signup smoke-code true -c "$jar")" = 200 ]
grep -q '"left":3' /tmp/smoke-signup.json
grep -q TRUE "$jar" # the session cookie is Secure
# Mapping a sugya and paying are closed.
post() {
  curl -sk -o /dev/null -w '%{http_code}' -b "$jar" -H 'X-Chavruta-Client: smoke' \
    -H 'Content-Type: application/json' -d "$2" "$base$1"
}
[ "$(post /api/anatomy '{"ref":"Berakhot 3a"}')" = 402 ]
[ "$(post /api/billing/checkout '{}')" = 503 ]
# A one-time link from the server's own command line, for someone locked out: it ends the session that
# is open, works once, and is in no access log.
link=$(docker compose exec -T api python -m chavruta.reset_link smoke 2>/dev/null)
grep -q '^https://localhost/reset#' <<<"$link"
token=${link#*#}
reset() { post /api/password/reset "{\"token\":\"$token\",\"new_password\":\"another-password\"}"; }
[ "$(reset)" = 200 ]
[ "$(curl -sk -o /dev/null -w '%{http_code}' -b "$jar" "$base/api/me")" = 401 ]
[ "$(reset)" = 410 ]
docker compose logs web caddy api >/tmp/smoke-all.log
if grep -qF -- "$token" /tmp/smoke-all.log; then echo "a reset token is in a log"; exit 1; fi
# nginx believes Caddy about who the client is, not Caddy's own address.
docker compose logs web | grep 'POST /api/signup' >/tmp/smoke-web.log
if grep -q '172\.30\.99\.2 ' /tmp/smoke-web.log; then echo "nginx logs the proxy's address"; exit 1; fi
# Plain HTTP goes to HTTPS, and the first backup is there and whole.
[ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3280/)" = 308 ]
docker compose exec -T backup sh -c 'gzip -dc /backups/chavruta-*.sql.gz | grep -q "PostgreSQL database dump complete"'
# Every service logs to the journal, which deletes by age.
# shellcheck disable=SC2046
drivers=$(docker inspect --format '{{.HostConfig.LogConfig.Type}}' $(docker compose ps -aq) | sort -u)
[ "$drivers" = journald ]
# A backup is deleted before it is 14 days old, and not long before.
docker compose exec -T backup sh -c '
  touch -d "13 days ago" /backups/chavruta-old.sql.gz && touch -d "12 days ago" /backups/chavruta-kept.sql.gz'
docker compose restart backup
for _ in $(seq 1 30); do
  if docker compose exec -T backup test ! -e /backups/chavruta-old.sql.gz; then break; fi
  sleep 1
done
docker compose exec -T backup sh -c 'test ! -e /backups/chavruta-old.sql.gz && test -e /backups/chavruta-kept.sql.gz'
# With a second disk (a tmpfs here), the backup is there too.
docker compose exec -T backup sh -c 'gzip -dc /copy/chavruta-*.sql.gz | grep -q "PostgreSQL database dump complete"'

# On a computer at home: the same pilot, with Cloudflare's tunnel in place of the open ports. There is no
# account here, so a request is sent as the tunnel would send it, from inside its network.
export COMPOSE_FILE=$COMPOSE_FILE:docker-compose.tunnel.yml CHAVRUTA_TUNNEL_TOKEN=not-a-token
docker compose up -d --scale cloudflared=0
[ -z "$(docker port "$(docker compose ps -q caddy)")" ] # nothing is open
visit() { # visit SCHEME PATH: prints the HTTP status, and where it leads
  docker compose exec -T web curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -H 'Host: localhost' \
    -H "X-Forwarded-Proto: $1" -H 'CF-Connecting-IP: 203.0.113.7' -H 'X-Forwarded-For: 198.51.100.9' "http://caddy$2"
}
for _ in $(seq 1 30); do
  if [ "$(visit https '/api/status?through=tunnel')" = '200 ' ]; then break; fi
  sleep 1
done
[ "$(visit https '/api/status?through=tunnel')" = '200 ' ]
[ "$(visit http /daf/Berakhot_2a)" = '308 https://localhost/daf/Berakhot_2a' ]
# The visitor is who Cloudflare says, not who the visitor says.
docker compose logs web | grep 'through=tunnel' >/tmp/smoke-tunnel.log
grep -q '| 203\.0\.113\.7 - ' /tmp/smoke-tunnel.log
if grep -qF 198.51.100.9 /tmp/smoke-tunnel.log; then echo "a visitor chose their own address"; exit 1; fi
# cloudflared reads the token it is given (and refuses this one).
refused=$(timeout 60 docker compose run --rm --no-deps -T cloudflared 2>&1 || true)
if ! grep -qi 'token is not valid' <<<"$refused"; then echo "$refused"; exit 1; fi
echo "pilot smoke test passed"
