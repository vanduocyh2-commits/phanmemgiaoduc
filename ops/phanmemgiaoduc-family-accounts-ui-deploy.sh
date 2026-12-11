#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "${EUID}" -ne 0 || "$#" -ne 1 || ! "$1" =~ ^[0-9a-f]{40}$ ]]; then
  echo "ERROR: root access and one full Git commit SHA are required" >&2
  exit 2
fi

SHA="$1"
APP="/opt/phanmemgiaoduc"
TARGET="$APP/public/family-accounts-ui.mjs"
RAW="https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/$SHA/public/family-accounts-ui.mjs"
BACKUP_DIR="/root/phanmemgiaoduc-family-account-ui-backups"
test -f "$TARGET"
exec 9>/run/lock/phanmemgiaoduc-family-account-ui.lock
flock -n 9 || { echo "ERROR: another family account UI deployment is running" >&2; exit 1; }

TMP="$(mktemp -d /tmp/phanmemgiaoduc-family-ui.XXXXXX)"
BACKUP=""
ROLLBACK=0
finish() {
  local rc=$?
  trap - EXIT
  if [[ "$rc" -ne 0 && "$ROLLBACK" -eq 1 && -n "$BACKUP" ]]; then
    cp -a "$BACKUP" "$TARGET"
    echo "FAMILY_ACCOUNT_UI_ROLLBACK_COMPLETED" >&2
  fi
  rm -rf "$TMP"
  exit "$rc"
}
trap finish EXIT

curl -fsSL --retry 2 --connect-timeout 10 --max-time 60 "$RAW" -o "$TMP/family-accounts-ui.mjs"
test -s "$TMP/family-accounts-ui.mjs"
node --check "$TMP/family-accounts-ui.mjs"
grep -Fq "function loginName(row){return row.role==='parent'?'PH'+row.sbd" "$TMP/family-accounts-ui.mjs"

install -d -o root -g root -m 0700 "$BACKUP_DIR"
BACKUP="$BACKUP_DIR/family-accounts-ui.mjs.$(date -u +%Y%m%dT%H%M%SZ).bak"
cp -a "$TARGET" "$BACKUP"
STAGE="$TARGET.stage-$SHA"
install -o "$(stat -c %u "$TARGET")" -g "$(stat -c %g "$TARGET")" -m "$(stat -c %a "$TARGET")" "$TMP/family-accounts-ui.mjs" "$STAGE"
ROLLBACK=1
mv -f "$STAGE" "$TARGET"

curl --fail --silent --show-error --max-time 10 http://127.0.0.1:3000/family-accounts-ui.mjs -o "$TMP/live.mjs"
node --check "$TMP/live.mjs"
grep -Fq "function loginName(row){return row.role==='parent'?'PH'+row.sbd" "$TMP/live.mjs"
curl --fail --silent --show-error --max-time 5 http://127.0.0.1:3000/api/health -o /dev/null

ROLLBACK=0
echo "FAMILY_ACCOUNT_UI_DEPLOY_SUCCESS"
echo "BACKUP=$BACKUP"
echo "COMMIT=$SHA"
echo "Only public/family-accounts-ui.mjs was replaced. No service restart, account data, passwords, database, tuition, attendance, or grades were changed."
