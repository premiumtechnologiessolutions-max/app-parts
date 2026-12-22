#!/usr/bin/env bash
# Does to an empty machine what docs/HOSTING.md tells people to do, and what may go wrong later. For CI: it deletes
# the sites it makes, so never run it on the real server.
set -euo pipefail
[ -n "${CI:-}" ] || { echo 'Only for CI: this deletes the site it finds'; exit 1; }
here=$(dirname "$0")
dc() { docker compose --env-file "$here/.env.live" -f "$here/compose.yaml" "$@"; }
owner() { dc exec -T db psql -U owner -d parts -v ON_ERROR_STOP=1 -Atc "$1"; }
as_app() { dc exec -T db psql "postgres://app_web:$(sed -n 's/^APP_DB_PASSWORD=//p' "$here/.env.live")@127.0.0.1/parts" -v ON_ERROR_STOP=1 -Atc "$1"; }
ask() { curl -ksSf --retry 15 --retry-all-errors --retry-delay 2 "$@"; }
step() { printf '\n== %s\n' "$*"; }
fails() { if "$@" >/tmp/out 2>&1; then cat /tmp/out; echo "should have failed: $*"; exit 1; fi; }

step 'A live site from nothing'
fails "$here/setup.sh" live
"$here/setup.sh" live localhost
[ "$(ask -o /dev/null -w '%{http_version}' https://localhost/)" = 2 ]
[ "$(curl -s -o /dev/null -w '%{http_code}' http://localhost/)" = 308 ]
ask -D - -o /dev/null https://localhost/ | grep -i '^strict-transport-security' >/dev/null
ask https://localhost/v1/shop/vehicles | jq -e '.data | length > 50' >/dev/null
ask https://localhost/v1/shop/parts | jq -e '.data.items | length == 0' >/dev/null # real customers never see demo parts
ask -D - -o /dev/null -X POST -H 'X-App-Parts: 1' https://localhost/v1/session | grep -i '^set-cookie' | grep Secure >/dev/null
[ "$(stat -c %a "$here/.env.live")" = 600 ]
fails nc -z -w 2 127.0.0.1 5432
fails nc -z -w 2 127.0.0.1 3000
"$here/admin-link.sh" CI | grep -E '^https://localhost/admin#invite=.{43}$' >/dev/null

step 'The app owns nothing'
as_app 'SELECT count(*) FROM vehicle_variants' >/dev/null
for sql in 'DROP TABLE orders' 'TRUNCATE orders' 'CREATE TABLE x(y int)' 'DELETE FROM admin_actions' 'DELETE FROM orders' \
  'ALTER TABLE admin_actions DISABLE TRIGGER ALL' 'SELECT * FROM journal_entries' 'CREATE ROLE x'; do fails as_app "$sql"; done

step 'A second setup changes nothing'
before=$(md5sum "$here/.env.live")
"$here/setup.sh" live localhost >/dev/null
[ "$before" = "$(md5sum "$here/.env.live")" ]
fails "$here/setup.sh" demo localhost

step 'Back up, lose something, restore'
owner "INSERT INTO organizations(id,name,status) VALUES(gen_random_uuid(),'Kept','active')" >/dev/null
dc exec -T backup sh /backup.sh now
file=$(find "$here/backups/961-live" -name '*.dump' | sort | tail -1)
[ -r "$file" ]
owner "DELETE FROM organizations WHERE name='Kept'" >/dev/null
sleep 1
echo rubbish >/tmp/broken.dump
fails env YES=1 "$here/restore.sh" /tmp/broken.dump
ask https://localhost/health/ready >/dev/null
YES=1 "$here/restore.sh" "$file"
[ "$(owner "SELECT count(*) FROM organizations WHERE name='Kept'")" = 1 ]
as_app 'SELECT count(*) FROM orders' >/dev/null
ask https://localhost/health/ready >/dev/null

step 'Update, then an update that does not start'
SKIP_PULL=1 "$here/update.sh"
echo 'throw new Error("broken on purpose");' >>"$here/../apps/api/src/bootstrap.mjs"
fails env SKIP_PULL=1 "$here/update.sh"
grep -q 'the one before is running again' /tmp/out
git -C "$here/.." checkout -q apps/api/src/bootstrap.mjs
ask https://localhost/health/ready >/dev/null
[ "$(owner "SELECT count(*) FROM organizations WHERE name='Kept'")" = 1 ]

step 'The demo is another site'
MODE=live "$here/stop.sh"
"$here/setup.sh" demo localhost
ask https://localhost/v1/shop/parts | jq -e '.data.items | length > 0' >/dev/null
ask -D - -o /dev/null https://localhost/ | grep -i '^x-robots-tag: noindex' >/dev/null
MODE=demo "$here/stop.sh"
"$here/setup.sh" live localhost >/dev/null
[ "$(owner "SELECT count(*) FROM organizations WHERE name='Kept'")" = 1 ]
echo 'Everything docs/HOSTING.md promises works'
