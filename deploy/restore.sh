#!/usr/bin/env bash
# Usage: deploy/restore.sh deploy/backups/961-live/2026-12-22-033000.dump
# Puts the database back to that backup. What happened since is lost, so it first backs up what is there now.
file=$(realpath "${1:?Give the backup to go back to}")
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
needs_site
[ -s "$file" ] || stop "There is no backup at $file"
if [ -z "${YES:-}" ]; then
  read -rp "Everything since $(basename "$file" .dump) will be lost from https://$(setting SITE). Type yes: " sure
  [ "$sure" = yes ] || stop 'Nothing was changed'
fi
say 'Backing up what is there now'
dc exec -T backup sh /backup.sh now
dc stop app
say 'Restoring'
# Into a database of its own first: a file that turns out to be broken changes nothing.
sql() { dc exec -T db psql -v ON_ERROR_STOP=1 -qU owner -d postgres "$@"; }
sql -c 'DROP DATABASE IF EXISTS incoming' -c 'CREATE DATABASE incoming'
dc exec -T db pg_restore --exit-on-error --no-owner -U owner -d incoming <"$file" || {
  sql -c 'DROP DATABASE incoming'
  dc start app
  stop 'That file could not be restored. Nothing was changed.'
}
sql -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='parts'" >/dev/null
sql -c 'DROP DATABASE parts' -c 'ALTER DATABASE incoming RENAME TO parts'
dc up -d
healthy || stop 'The site did not answer after the restore'
say 'Restored'
