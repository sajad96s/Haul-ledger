#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
export XDG_CACHE_HOME="$root/tools/.cache/cli"
export PLAYWRIGHT_BROWSERS_PATH="$root/tools/.cache/browsers"
mkdir -p "$XDG_CACHE_HOME"
exec "$root/tools/node_modules/.bin/playwright-cli" "$@"
