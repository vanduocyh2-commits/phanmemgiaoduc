#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "${EUID}" -ne 0 || "$#" -ne 1 || ! "$1" =~ ^[0-9a-f]{40}$ ]]; then
  echo "ERROR: root access and one full lowercase commit SHA are required" >&2
  exit 2
fi

SHA="$1"
TMP="$(mktemp -d /root/phanmemgiaoduc-mathbridge.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
SCRIPT="$TMP/repair-mathbridge-vps.mjs"
URL="https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/$SHA/ops/repair-mathbridge-vps.mjs"

curl -fsSL --retry 2 --connect-timeout 10 --max-time 60 "$URL" -o "$SCRIPT"
test -s "$SCRIPT"
/usr/bin/node --check "$SCRIPT"
/usr/bin/node "$SCRIPT" "$SHA"
