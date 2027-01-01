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
# Some of GitHub's machines keep 127.0.0.2:443 for themselves, which leaves no room for a site on every address.
export ONLY_ON=127.0.0.1
step() { printf '\n== %s\n' "$*"; }
fails() { if "$@" >/tmp/out 2>&1; then cat /tmp/out; echo "should have failed: $*"; exit 1; fi; }

fails "$here/setup.sh" live

step 'Something else already answers on this server'
sudo python3 -m http.server 443 --bind 127.0.0.1 >/dev/null 2>&1 &
sleep 2
fails "$here/setup.sh" live localhost
grep -q 'Another program on this server holds port 80 or 443' /tmp/out
fails "$here/setup.sh" live localhost --private
sudo pkill -f 'http.server 443'

step 'A live site, once the port is free'
"$here/setup.sh" live localhost | tee /tmp/setup-961
grep -q 'Ready: https://localhost' /tmp/setup-961
[ "$(owner 'SELECT mode FROM installation_mode')" = live ]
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

step 'A driver can use everything on a real site'
jar=$(mktemp)
me() { ask -b "$jar" -c "$jar" -H 'X-App-Parts: 1' -H 'Content-Type: application/json' "$@"; }
me -X POST https://localhost/v1/session >/dev/null
variant=$(ask 'https://localhost/v1/shop/vehicles/years?make=Toyota&model=Corolla' | jq -r '.data[0].id')
car=$(me -d "{\"variantId\":\"$variant\"}" https://localhost/v1/me/vehicles | jq -r .data.id)
book=https://localhost/v1/me/cars/$car
entry=$(me -d '{"topic":"oil","on":"2026-01-02","km":80000,"cost":"45","everyKm":5000}' "$book/entries" | jq -r .data.id)
me -X PUT -d '{"km":81000}' "$book/odometer" >/dev/null
me -X PUT -d '{"topic":"insurance","dueOn":"2032-01-02","cost":"300"}' "$book/reminders" >/dev/null
me "$book" | jq -e '.data | (.reminders | length == 2) and (.entries | length == 2) and .odometer.km == 81000' >/dev/null
me "$book/reminders.ics" | grep 'BEGIN:VEVENT' >/dev/null
token=$(me -X POST "$book/share" | jq -r .data.token)
ask "https://localhost/v1/shop/history/$token" | jq -e '.data.entries | length == 1' >/dev/null
me -X DELETE "$book/share" >/dev/null
me -X DELETE "$book/entries/$entry" >/dev/null
person=$(me -d '{"kind":"tow","personName":"CI","phone":"01 000 000"}' https://localhost/v1/me/people | jq -r .data.id)
me -X DELETE "https://localhost/v1/me/people/$person" >/dev/null
me -d '{"kinds":["tow"],"placeName":"CI tow","governorate":"beirut","area":"CI","phone":"01 000 000"}' https://localhost/v1/me/places >/dev/null
ask https://localhost/v1/shop/places | jq -e '.data.places | length == 0' >/dev/null # nobody is listed before an admin calls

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
[ "$(ask https://localhost/health/version | jq -r .commit)" = "$(git -C "$here/.." rev-parse HEAD)" ]
# A link sent in a chat names the site's own address, and its picture is there.
picture="$(ask "https://localhost/parts?kind=battery" | grep -o 'og:image" content="[^"]*' | cut -d'"' -f3)"
[ "$picture" = https://localhost/img/share/battery.jpg ]
[ "$(ask -o /dev/null -w '%{content_type}' "$picture")" = image/jpeg ]
fails dc exec -T app npm --version
echo 'throw new Error("broken on purpose");' >>"$here/../apps/api/src/bootstrap.mjs"
fails env SKIP_PULL=1 "$here/update.sh"
grep -q 'the one before is running again' /tmp/out
git -C "$here/.." checkout -q apps/api/src/bootstrap.mjs
ask https://localhost/health/ready >/dev/null
[ "$(owner "SELECT count(*) FROM organizations WHERE name='Kept'")" = 1 ]

step 'The demo is another site'
MODE=live "$here/stop.sh"
"$here/setup.sh" demo localhost
[ "$(MODE=demo docker compose --env-file "$here/.env.demo" -f "$here/compose.yaml" exec -T db psql -U owner -d parts -Atc 'SELECT mode FROM installation_mode')" = demo ]
docker compose --env-file "$here/.env.demo" -f "$here/compose.yaml" exec -T backup sh /backup.sh now
demo_file=$(find "$here/backups/961-demo" -name '*.dump' | sort | tail -1)
ask https://localhost/v1/shop/parts | jq -e '.data.items | length > 0' >/dev/null
ask -D - -o /dev/null https://localhost/ | grep -i '^x-robots-tag: noindex' >/dev/null
MODE=demo "$here/stop.sh"
"$here/setup.sh" live localhost >/dev/null
fails env YES=1 "$here/restore.sh" "$demo_file"
grep -q 'Wrong or missing installation identity' /tmp/out
ask https://localhost/health/ready >/dev/null
[ "$(owner "SELECT count(*) FROM organizations WHERE name='Kept'")" = 1 ]

step 'A private origin never starts the public listener'
MODE=live "$here/stop.sh"
mv "$here/.env.live" "$here/.env.dedicated-ci"
"$here/setup.sh" live localhost --private
fails "$here/setup.sh" live localhost
sed -i 's/^NODE_ENV=production$/NODE_ENV=development/' "$here/.env.live"
fails env SKIP_PULL=1 "$here/update.sh"
grep -q 'Live deployment requires NODE_ENV=production' /tmp/out
sed -i 's/^NODE_ENV=development$/NODE_ENV=production/' "$here/.env.live"
private_origin() {
  [ -z "$(docker ps -q --filter label=com.docker.compose.project=961-private --filter label=com.docker.compose.service=web)" ]
  [ "$(docker compose --env-file "$here/.env.live" -f "$here/compose.yaml" -f "$here/private.yaml" port app 3000)" = 127.0.0.1:19610 ]
  fails nc -z -w 2 127.0.0.1 5432
  ask http://127.0.0.1:19610/v1/shop/config | jq -e '.data.demo == false and .data.market == "LB"' >/dev/null
  [ "$(owner 'SELECT mode FROM installation_mode')" = live ]
}
private_origin
SKIP_PULL=1 PROJECT=961-live COMPOSE_PROFILES=disabled NODE_ENV=development DEMO_DATA=1 "$here/update.sh"
private_origin
private_file=$(find "$here/backups/961-private" -name '*.dump' | sort | tail -1)
YES=1 "$here/restore.sh" "$private_file"
private_origin
MODE=live "$here/stop.sh"
mv "$here/.env.live" "$here/.env.private-ci"
mv "$here/.env.dedicated-ci" "$here/.env.live"
echo 'Everything docs/HOSTING.md promises works'
