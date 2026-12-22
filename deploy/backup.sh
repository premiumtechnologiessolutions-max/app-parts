#!/bin/sh
# Runs inside the backup container. `backup.sh now` makes one backup; without it, one at the start and one every
# night at 03:30, Beirut time. Fourteen are kept. A backup counts only once it has been read back.
set -eu
umask 077

one() {
  name="/backups/$(date +%Y-%m-%d-%H%M%S)"
  # Joined, because a shell that is asked "did it work?" does not stop at the first failure by itself.
  pg_dump --format=custom --file="$name.part" &&
    pg_restore --list "$name.part" | grep -q 'TABLE DATA public orders ' &&
    chown "$(stat -c %u:%g /backups)" "$name.part" &&
    mv "$name.part" "$name.dump" || return 1
  echo "Backup ready: $(basename "$name").dump"
  # shellcheck disable=SC2012 # the names are ours, from the line above
  ls -1 /backups/*.dump | sort -r | tail -n +15 | while read -r old; do rm -f "$old"; done
}

if [ "${1:-}" = now ]; then
  one
  exit
fi
# At the very first start there is nothing to keep yet: the tables are still being made.
until psql -Atc "SELECT 1 FROM schema_migrations LIMIT 1" 2>/dev/null | grep -q 1; do sleep 5; done
sleep 20
while true; do
  one || echo 'BACKUP FAILED' >&2
  now=$(date +%s)
  next=$(date -d "$(date +%Y-%m-%d) 03:30:00" +%s)
  [ "$next" -gt "$now" ] || next=$((next + 86400))
  sleep $((next - now))
done
