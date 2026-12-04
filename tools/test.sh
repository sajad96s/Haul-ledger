#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root"
export NODE_PATH="$root/tools/node_modules"
export PLAYWRIGHT_BROWSERS_PATH="$root/tools/.cache/browsers"
node --test tests/*.test.mjs
