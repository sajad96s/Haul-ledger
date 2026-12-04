#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
cache="$root/tools/.cache"
export IMPECCABLE_HOME="$cache/impeccable-home"
export DO_NOT_TRACK=1 IMPECCABLE_NO_TELEMETRY=1
exec env -u IMPECCABLE_BIN -u IMPECCABLE_DOWNLOAD_BASE \
  "$cache/impeccable-source/.claude/skills/impeccable/scripts/impeccable" "$@"
