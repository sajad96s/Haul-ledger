#!/usr/bin/env bash
set -euo pipefail

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cache="$root/tools/.cache"
superpowers=22f0b463e7a5e579904dd6211a520321035526f7
impeccable=b3586e502878de60c2bb395b1a46c8e8bf684a47
mkdir -p "$cache"

fetch_snapshot() {
  local url=$1 revision=$2 checkout=$3
  if [[ -d "$checkout/.git" ]]; then
    [[ $(git -C "$checkout" rev-parse HEAD) == "$revision" ]]
    [[ -z $(git -C "$checkout" status --porcelain --untracked-files=no) ]]
    return
  fi
  local staging
  staging=$(mktemp -d "$cache/source.XXXXXX")
  (
    trap 'rm -rf -- "$staging"' EXIT
    git -C "$staging" init -q
    git -C "$staging" fetch -q --depth=1 "$url" "$revision"
    [[ $(git -C "$staging" rev-parse FETCH_HEAD) == "$revision" ]]
    git -C "$staging" -c core.hooksPath=/dev/null checkout -q --detach FETCH_HEAD
    mv -- "$staging" "$checkout"
  )
}

fetch_snapshot https://github.com/obra/superpowers.git "$superpowers" "$cache/superpowers"
fetch_snapshot https://github.com/sajad96s/Haul-ledger.git "$impeccable" "$cache/impeccable-source"
npm --prefix "$root/tools" ci --ignore-scripts --no-audit --no-fund
npm --prefix "$root/push" ci --ignore-scripts --no-audit --no-fund

"$root/tools/impeccable.sh" --version

export PLAYWRIGHT_BROWSERS_PATH="$cache/browsers"
"$root/tools/node_modules/.bin/playwright" install chromium --only-shell
"$root/tools/browser.sh" install-browser chromium
