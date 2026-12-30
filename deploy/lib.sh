# Shared by the scripts here. Works out which site is meant, and runs Docker Compose with its settings.
# shellcheck shell=bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
stop() {
  printf '\n\033[31m%s\033[0m\n' "$*" >&2
  exit 1
}
MODE=${MODE:-$( [ -f .env.live ] && echo live || echo demo )}
[[ $MODE == live || $MODE == demo ]] || stop "The site is either live or demo"
ENV_FILE=.env.$MODE
# Which commit this is, for /health/version. Asked each time, because an update brings another one.
commit() { git -C .. rev-parse HEAD 2>/dev/null || true; }
dc() { COMMIT=$(commit) docker compose --env-file "$ENV_FILE" -f compose.yaml "$@"; }
needs_site() { [ -f "$ENV_FILE" ] || stop "Run deploy/setup.sh first"; }
setting() { sed -n "s/^$1=//p" "$ENV_FILE"; }
# Whether the app answers and reaches its database. Says nothing about the address or its certificate.
require_staff_key() {
  if [ "$MODE" = live ]; then
    [[ $(setting STAFF_AUTH_KEY) =~ ^([0-9a-f]{2}){24,64}$ ]] ||
      stop 'Live staff access requires a provisioning key. Follow the upgrade steps in docs/STAFF-ACCESS.md before deploying.'
  fi
}
healthy() {
  for _ in $(seq 1 45); do
    if dc exec -T app wget -qO- http://127.0.0.1:3000/health/ready >/dev/null 2>&1; then return 0; fi
    sleep 2
  done
  return 1
}
# Whether anyone can open it. A new address takes up to a minute to get its certificate.
public() {
  local site
  site=$(setting SITE)
  for _ in $(seq 1 "$1"); do
    if curl -sSf --max-time 5 "https://$site/health/ready" >/dev/null 2>&1; then return 0; fi
    sleep 3
  done
  return 1
}
