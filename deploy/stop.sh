#!/usr/bin/env bash
# Usage: deploy/stop.sh, or MODE=demo deploy/stop.sh
# Stops the site. Its data, certificates and settings stay; deploy/setup.sh starts it again.
# shellcheck source=deploy/lib.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib.sh"
needs_site
dc down
