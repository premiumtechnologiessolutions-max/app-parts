#!/usr/bin/env bash
# Usage: deploy/setup.sh demo|live [address] [--private]
# Puts the site on this server. `demo` has invented parts and shops, to try on a phone. `live` starts empty and is for
# real customers. Each has its own database, and one runs at a time. Safe to run again: it never changes settings or data.
MODE=${1:-}
[[ $MODE == live || $MODE == demo ]] || {
  echo 'Usage: deploy/setup.sh demo|live [address] [--private]' >&2
  exit 1
}
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

docker compose version >/dev/null 2>&1 || stop 'Docker is missing. Install it as docs/HOSTING.md says, then run this again.'
project=961-$MODE
if (( $# > 2 )); then
  [[ $# == 3 && $MODE == live && $3 == --private ]] || stop 'Use deploy/setup.sh live ADDRESS --private'
  project=961-private
  private_engine
fi
if [ -f "$ENV_FILE" ] && [ "$(setting PROJECT)" != "$project" ]; then
  stop 'This installation uses another listener. For a shared host, repeat setup with --private. Never rename a live project.'
fi
other=961-$([ "$MODE" = live ] && echo demo || echo live)
[ -z "$(docker ps -q --filter "label=com.docker.compose.project=$other")" ] ||
  stop "The other site is running. Stop it first: MODE=${other#961-} deploy/stop.sh"
if [ "$MODE" = demo ] && [ -n "$(docker ps -q --filter label=com.docker.compose.project=961-private)" ]; then
  stop 'The private site is running. Use a separate host for the demo.'
fi

if [ ! -f "$ENV_FILE" ]; then
  site=${2:-}
  if [ -z "$site" ]; then
    [ "$MODE" = demo ] || stop 'A live site needs its address: deploy/setup.sh live 961autoparts.com'
    ip=$(curl -4fsS --max-time 10 https://api.ipify.org) || stop 'Could not find the address of this server. Give one: deploy/setup.sh demo example.com'
    site=${ip//./-}.sslip.io # a public name that leads to this server, enough to try the site
  fi
  [[ $site =~ ^[A-Za-z0-9.-]+$ ]] || stop 'Give the address alone, without https:// or a path'
  secret() { openssl rand -hex 24; }
  say "Building for $site"
  docker build -q --build-arg "COMMIT=$(commit)" -t "$project-app:current" .. >/dev/null
  keys=$(docker run --rm "$project-app:current" node scripts/push-keys.mjs | grep -E '^VAPID_(PUBLIC|PRIVATE)_KEY=' | tr -d "'\"")
  umask 077
  {
    echo "PROJECT=$project"
    if [ "$project" = 961-private ]; then echo 'ONLY_ON=127.0.0.1'; fi
    echo "SITE=$site"
    echo "OWNER_DB_PASSWORD=$(secret)"
    echo "APP_DB_PASSWORD=$(secret)"
    echo "$keys"
    if [ "$MODE" = demo ]; then
      printf '%s\n' NODE_ENV=development DEMO_DATA=1 PHONE_CODES=test ROBOTS=noindex 'SEED=node scripts/seed-demo.mjs'
    else
      echo "STAFF_AUTH_KEY=$(secret)"
      printf '%s\n' NODE_ENV=production '# To send phone codes, fill these in and run deploy/update.sh. See docs/CUSTOMER-APP.md.' \
        PHONE_CODES= WHATSAPP_TOKEN= WHATSAPP_PHONE_ID=
    fi
  } >"$ENV_FILE.part"
  grep -q '^VAPID_PRIVATE_KEY=.' "$ENV_FILE.part" || stop 'Could not make the notification keys'
  mv "$ENV_FILE.part" "$ENV_FILE"
fi

require_staff_key
mkdir -p "backups/$project"
say 'Starting'
if [ "$project" != 961-private ] && [ -z "$(dc ps -q --status running web)" ]; then
  # Docker would find a taken port only at the very end, and might then start the web server without its ports.
  for _ in 1 2 3 4 5 6; do
    taken=$(ss -ltnpH '( sport = :80 or sport = :443 )' 2>/dev/null | grep -E "${ONLY_ON:+ (0\.0\.0\.0|\*|\[::\]|$ONLY_ON):[0-9]+ }" || true)
    [ -n "$taken" ] || break
    sleep 5
  done
  [ -z "$taken" ] || stop "Another program on this server holds port 80 or 443, often apache2 or nginx. Stop it and run this again:
$taken"
  dc rm -sf web >/dev/null 2>&1 || true # what a failed start left behind
fi
{ dc up -d --build --remove-orphans && healthy; } || {
  dc ps -a
  dc logs --tail 40
  stop 'The site did not answer. The lines above say why.'
}
site=$(setting SITE)
if [ "$project" = 961-private ]; then
  curl -fsS --noproxy '*' --max-time 5 http://127.0.0.1:19610/health/ready >/dev/null ||
    stop 'The private listener did not answer.'
  say "Private origin ready at 127.0.0.1:19610. Configure and verify HTTPS separately. See docs/SHARED-HOST.md."
elif public 20; then # tries, three seconds apart
  say "Ready: https://$site"
else
  say "The site runs on this server, but https://$site cannot be reached yet."
  echo "Check that the name leads to this server, and that ports 80 and 443 are open: docs/HOSTING.md, step 2."
fi
echo 'Your way into the admin side: deploy/admin-link.sh "Your name"'
if [ "$MODE" = live ]; then
  echo 'Enroll the staff authenticator separately. Follow docs/STAFF-ACCESS.md before granting access.'
fi
