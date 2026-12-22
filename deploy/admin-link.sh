#!/usr/bin/env bash
# Usage: deploy/admin-link.sh "Your name"
# Prints a link that works once, within an hour. The device that opens it runs the site for 30 days.
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
needs_site
dc run --rm --no-deps -T prepare node scripts/invite-admin.mjs "${1:?Give your name: deploy/admin-link.sh \"Your name\"}" "https://$(setting SITE)"
