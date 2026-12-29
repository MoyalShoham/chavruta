#!/usr/bin/env bash
# Boots the stack with the demo library and checks it end to end through nginx.
# Used by CI; runs locally too. Leaves nothing behind (down -v at the end).
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_PROJECT_NAME=chavruta-smoke CHAVRUTA_CORPUS=demo CHAVRUTA_WEB_PORT=3299
cleanup() {
  docker compose logs --tail 40 api ingest || true
  docker compose down -v >/dev/null 2>&1 || true
  # The secrets container writes as root on Linux: remove its files from inside a container.
  docker run --rm -v "$PWD/secrets-smoke:/s" python:3.12-slim sh -c 'rm -f /s/*' >/dev/null 2>&1 || true
  rm -rf secrets-smoke || true
}
trap cleanup EXIT
export CHAVRUTA_SECRETS_DIR=./secrets-smoke
docker compose up -d --build
base=http://localhost:$CHAVRUTA_WEB_PORT
for _ in $(seq 1 180); do
  if curl -fsS "$base/api/health" >/dev/null 2>&1; then break; fi
  sleep 5
done
curl -fsS "$base/api/health"
curl -fsS "$base/api/status" | grep -q '"closed"'
# Without an account: a daf opens from its link, and nothing that costs or is personal does.
page=$(curl -fsS "$base/daf/Berakhot_2a")
grep -q '<div id="root">' <<<"$page"
daf=$(curl -fsS "$base/api/sugya?ref=Berakhot%202a")
grep -q '"Berakhot 2a:1"' <<<"$daf"
guest() { curl -s -o /dev/null -w '%{http_code}' -H 'X-Chavruta-Client: smoke' "$@"; }
[ "$(guest "$base/api/notes")" = 401 ]
[ "$(guest -H 'Content-Type: application/json' -d '{"question":"x"}' "$base/api/ask")" = 401 ]
[ "$(guest -H 'Content-Type: application/json' -d '{"ref":"Berakhot 2a","step":0,"body":"x"}' \
  "$base/api/anatomy/reports")" = 401 ]
# The dictionary is open, for the words of the passage: this is not one, so Sefaria is not asked.
[ "$(guest "$base/api/words?word=x&ref=Berakhot%202a:1")" = 422 ]
pw=$(cat secrets-smoke/learner_password)
jar=$(mktemp)
curl -fsS -c "$jar" -H 'X-Chavruta-Client: smoke' -H 'Content-Type: application/json' \
  -d "{\"username\":\"learner\",\"password\":\"$pw\"}" "$base/api/session" | grep -q LEARNER
curl -fsS -b "$jar" "$base/api/sugya?ref=Berakhot%202a" | grep -q '"Berakhot 2a:1"'
curl -fsS -b "$jar" "$base/api/works" | grep -q Deuteronomy
curl -fsS -b "$jar" "$base/api/shas" | grep -q Niddah  # the list of tractates ships in the image
# Writes need the CSRF header.
code=$(curl -s -o /dev/null -w '%{http_code}' -b "$jar" -H 'Content-Type: application/json' \
  -d '{"ref":"Berakhot 2a:1","body":"x"}' "$base/api/notes")
[ "$code" = 403 ]
# The search can be timed with what the image holds: no database, no key and no network.
timed=$(docker compose run --rm --no-deps -T api python -m chavruta.evaluation latency --n 1 --depths 2)
grep -q 'cpu depth 2: median' <<<"$timed"
echo "smoke test passed"
