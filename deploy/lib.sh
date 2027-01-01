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
needs_site() { [ -f "$ENV_FILE" ] || stop "Run deploy/setup.sh first"; }
setting() { sed -n "s/^$1=//p" "$ENV_FILE"; }
private_engine() {
  local version
  version=$(docker version --format '{{.Server.Version}}')
  if [[ ! ${version%%.*} =~ ^[0-9]+$ ]] || (( ${version%%.*} < 28 )); then
    stop 'Private origins require Docker Engine 28 or later for loopback port isolation.'
  fi
}
# The project name pins both the volumes and the listener. Never let a caller's shell
# override the saved project or accidentally start the bundled proxy on a shared host.
dc() (
  local project
  local -a files=(-f compose.yaml)
  project=$(setting PROJECT)
  case "$MODE:$project" in
    live:961-private)
      files+=(-f private.yaml)
      case ${1:-} in up|start|run|restart) private_engine ;; esac
      ;;
    live:961-live|demo:961-demo) ;;
    *) stop 'Invalid deployment project for this mode.' ;;
  esac
  unset NODE_ENV DEMO_DATA SEED PHONE_CODES SITE STAFF_AUTH_KEY VAPID_PUBLIC_KEY VAPID_PRIVATE_KEY
  unset APP_DB_PASSWORD OWNER_DB_PASSWORD WHATSAPP_TOKEN WHATSAPP_PHONE_ID COMPOSE_PROFILES
  # A copied development file must never disable secure cookies or staff authorization.
  if [ "$MODE" = live ]; then export NODE_ENV=production DEMO_DATA='' SEED=true; fi
  COMMIT=$(commit) PROJECT="$project" docker compose -p "$project" --env-file "$ENV_FILE" "${files[@]}" "$@"
)
require_staff_key() {
  if [ "$MODE" = live ]; then
    [[ $(setting NODE_ENV) == production && -z $(setting DEMO_DATA) && -z $(setting SEED) ]] ||
      stop 'Live deployment requires NODE_ENV=production and no demo flags or seed command.'
    [[ $(setting STAFF_AUTH_KEY) =~ ^([0-9a-f]{2}){24,64}$ ]] ||
      stop 'Live staff access requires a provisioning key. Follow the upgrade steps in docs/STAFF-ACCESS.md before deploying.'
  fi
}
# Whether the app answers and reaches its database. Says nothing about the address or its certificate.
healthy() {
  for _ in $(seq 1 45); do
    if dc exec -T app wget -qO- http://127.0.0.1:3000/health/ready >/dev/null 2>&1; then return 0; fi
    sleep 2
  done
  return 1
}
# Verify TLS and the running release together. A different healthy site may still own the address.
public() (
  local site sha ca
  local -a options=(-fsS --max-time 5)
  site=$(setting SITE)
  sha=$(commit)
  if [ "$site" = localhost ]; then
    # Trust Caddy's local root just for this probe. Never add it to the host trust store.
    ca=$(mktemp) || return 1
    trap 'rm -f "$ca"' EXIT
    options+=(--noproxy '*' --cacert "$ca")
  fi
  for _ in $(seq 1 "$1"); do
    if [ "$site" = localhost ]; then
      dc exec -T web cat /data/caddy/pki/authorities/local/root.crt >"$ca" 2>/dev/null || true
    fi
    if [[ $sha =~ ^[0-9a-f]{40}$ ]] &&
      curl "${options[@]}" "https://$site/health/ready" 2>/dev/null | grep -Fxq '{"status":"ready"}' &&
      curl "${options[@]}" "https://$site/health/version" 2>/dev/null | grep -Fq "\"commit\":\"$sha\""; then
      return 0
    fi
    sleep 3
  done
  return 1
)
