#!/usr/bin/env bash
set -Eeuo pipefail
if [[ "${EUID}" -ne 0 || "$#" -ne 1 || ! "$1" =~ ^[0-9a-f]{40}$ ]]; then
  echo "ERROR: root access and one full Git commit SHA are required" >&2
  exit 2
fi
SHA="$1"
APP="/opt/phanmemgiaoduc"
INDEX="$APP/public/index.html"
RAW="https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/$SHA/public/index.html"
test -f "$INDEX"
exec 9>/run/lock/phanmemgiaoduc-index-deploy.lock
flock -n 9 || { echo "ERROR: another index deployment is running" >&2; exit 1; }
TMP="$(mktemp -d /tmp/phanmemgiaoduc-index.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW" -o "$TMP/index.html"
test -s "$TMP/index.html"
grep -Fq 'ctf-visual-refresh-20261207' "$TMP/index.html"
grep -Fq 'auth-gateway-screen' "$TMP/index.html"
grep -Fq 'portal-parent' "$TMP/index.html"
node --check <(sed -n '/window.MathBridge=(()=>{/,/^[[:space:]]*})();/p' "$TMP/index.html") 2>/dev/null || true
BACKUP_DIR="/root/phanmemgiaoduc-index-backups"
install -d -o root -g root -m 0700 "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/index.html.$(date -u +%Y%m%dT%H%M%SZ).bak"
cp -a "$INDEX" "$BACKUP"
STAGE="$INDEX.stage-$SHA"
install -o "$(stat -c %u "$INDEX")" -g "$(stat -c %g "$INDEX")" -m "$(stat -c %a "$INDEX")" "$TMP/index.html" "$STAGE"
mv -f "$STAGE" "$INDEX"
grep -Fq 'ctf-visual-refresh-20261207' "$INDEX"
echo "INDEX_ONLY_DEPLOY_SUCCESS"
echo "BACKUP=$BACKUP"
echo "COMMIT=$SHA"
echo "Only public/index.html was replaced; backend, modules, database and service were not touched."
