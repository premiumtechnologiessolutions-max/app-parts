#!/usr/bin/env bash
# Usage: deploy/restore.sh deploy/backups/961-live/2026-12-22-033000.dump
# Puts the database back to that backup. What happened since is lost, so it first backs up what is there now.
file=$(realpath "${1:?Give the backup to go back to}")
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
needs_site
require_staff_key
if [ "$(setting PROJECT)" = 961-private ]; then private_engine; fi
[ -s "$file" ] || stop "There is no backup at $file"
if [ -z "${YES:-}" ]; then
  read -rp "Everything since $(basename "$file" .dump) will be lost from https://$(setting SITE). Type yes: " sure
  [ "$sure" = yes ] || stop 'Nothing was changed'
fi
say 'Checking the archive in a separate database'
# Keep the original application running until a verified LB archive for this mode is available.
sql() { dc exec -T db psql -v ON_ERROR_STOP=1 -qU owner -d postgres "$@"; }
sql -c 'DROP DATABASE IF EXISTS incoming' -c 'CREATE DATABASE incoming'
dc exec -T db pg_restore --exit-on-error --no-owner -U owner -d incoming <"$file" || {
  sql -c 'DROP DATABASE incoming'
  stop 'That file could not be restored. Nothing was changed.'
}
if ! identity=$(dc exec -T db psql -v ON_ERROR_STOP=1 -XAt -U owner -d incoming \
  -c "SELECT code || ':' || mode FROM public.installation_market CROSS JOIN public.installation_mode") ||
  [ "$identity" != "LB:$MODE" ]; then
  sql -c 'DROP DATABASE incoming'
  stop 'Wrong or missing installation identity. Original database retained. See docs/HOSTING.md for older archives.'
fi
say 'Backing up what is there now'
dc exec -T backup sh /backup.sh now
dc stop app
say 'Restoring'
sql -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='parts'" >/dev/null
sql -c 'DROP DATABASE parts' -c 'ALTER DATABASE incoming RENAME TO parts'
dc up -d
healthy || stop 'The site did not answer after the restore'
say 'Restored'
