#!/usr/bin/env bash
# Usage: deploy/update.sh
# Brings in the newest version of the branch this server follows: a backup first, then the new version, and back to the
# one before if it does not answer. New tables and columns stay when it goes back; the older version ignores them.
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
# As one function, because the download may replace this very file while it runs.
main() {
  needs_site
  image=$(setting PROJECT)-app
  [ -n "${SKIP_PULL:-}" ] || git pull --ff-only
  require_staff_key
  say 'Backup first'
  dc exec -T backup sh /backup.sh now
  docker tag "$image:current" "$image:previous"
  say 'New version'
  dc build -q prepare
  if dc up -d --remove-orphans && healthy; then
    docker image prune -f >/dev/null
    say "Updated: https://$(setting SITE)"
    echo "Running commit $(commit)"
  else
    dc logs --tail 40 prepare app
    docker tag "$image:previous" "$image:current"
    # Not through `prepare`: the older version must not judge a schema that is newer than it.
    dc up -d --no-deps --force-recreate app
    healthy || stop 'Neither version answers. The backup made above is in deploy/backups.'
    stop 'The new version did not answer, so the one before is running again. The lines above say why.'
  fi
}
main
exit
