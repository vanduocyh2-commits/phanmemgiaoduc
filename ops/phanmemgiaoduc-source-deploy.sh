#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "${EUID}" -ne 0 || "$#" -ne 1 || ! "$1" =~ ^[0-9a-fA-F]{40}$ ]]; then
  echo "ERROR: root access and one full Git commit SHA are required" >&2
  exit 2
fi

SHA="$1"
APP="/opt/phanmemgiaoduc"
SERVICE="phanmemgiaoduc.service"
RAW="https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/$SHA"
test -f "$APP/public/index.html"
test -f "$APP/portal-server.mjs"
test -f "$APP/class-reports.mjs"

exec 9>/run/lock/phanmemgiaoduc-source-deploy.lock
flock -n 9 || { echo "ERROR: another deployment is running" >&2; exit 1; }

TMP="$(mktemp -d /tmp/phanmemgiaoduc-deploy.XXXXXX)"
BACKUP=""
ROLLBACK=0
HAD_BACKUP_INTEGRITY=0
INDEX_STAGE="$APP/public/index.html.deploy-$SHA"
SERVER_STAGE="$APP/portal-server.mjs.deploy-$SHA"
CLASS_STAGE="$APP/class-reports.mjs.deploy-$SHA"
BACKUP_INTEGRITY_STAGE="$APP/backup-integrity.mjs.deploy-$SHA"

finish() {
  local rc=$?
  trap - EXIT
  if [[ "$rc" -ne 0 && "$ROLLBACK" -eq 1 && -n "$BACKUP" ]]; then
    echo "DEPLOY_FAILED: restoring previous source files"
    cp -a "$BACKUP/public/index.html" "$APP/public/index.html"
    cp -a "$BACKUP/portal-server.mjs" "$APP/portal-server.mjs"
    cp -a "$BACKUP/class-reports.mjs" "$APP/class-reports.mjs"
    if [[ "$HAD_BACKUP_INTEGRITY" -eq 1 ]]; then cp -a "$BACKUP/backup-integrity.mjs" "$APP/backup-integrity.mjs"; else rm -f "$APP/backup-integrity.mjs"; fi
    systemctl restart "$SERVICE" || true
    echo "ROLLBACK_COMPLETED"
  fi
  rm -f "$INDEX_STAGE" "$SERVER_STAGE" "$CLASS_STAGE" "$BACKUP_INTEGRITY_STAGE"
  rm -rf "$TMP"
  exit "$rc"
}
trap finish EXIT

curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/public/index.html" -o "$TMP/index.html"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/portal-server.mjs" -o "$TMP/server.mjs"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/class-reports.mjs" -o "$TMP/class-reports.mjs"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/backup-integrity.mjs" -o "$TMP/backup-integrity.mjs"

test -s "$TMP/index.html"
test -s "$TMP/server.mjs"
test -s "$TMP/class-reports.mjs"
test -s "$TMP/backup-integrity.mjs"
node --check "$TMP/backup-integrity.mjs"
grep -Fq "ts-submission-select" "$TMP/index.html"
grep -Fq "Chọn tất cả các đánh giá" "$TMP/index.html"
grep -Fq "/api/submissions/bulk-delete" "$TMP/server.mjs"
grep -Fq "buildFamilyPortalReport" "$TMP/server.mjs"
grep -Fq "export function buildFamilyPortalReport" "$TMP/class-reports.mjs"
node --check "$TMP/server.mjs"
node --check "$TMP/class-reports.mjs"
node --check "$TMP/backup-integrity.mjs"

BACKUP="/root/phanmemgiaoduc-deploy-backups/bulk-delete-$SHA-$(date -u +%Y%m%dT%H%M%SZ)"
install -d -o root -g root -m 0700 "$BACKUP"
mkdir -p "$BACKUP/public"
cp -a "$APP/public/index.html" "$BACKUP/public/index.html"
cp -a "$APP/portal-server.mjs" "$BACKUP/portal-server.mjs"
cp -a "$APP/class-reports.mjs" "$BACKUP/class-reports.mjs"
if [[ -f "$APP/backup-integrity.mjs" ]]; then cp -a "$APP/backup-integrity.mjs" "$BACKUP/backup-integrity.mjs"; HAD_BACKUP_INTEGRITY=1; fi

install -o "$(stat -c %u "$APP/public/index.html")" -g "$(stat -c %g "$APP/public/index.html")" -m "$(stat -c %a "$APP/public/index.html")" "$TMP/index.html" "$INDEX_STAGE"
install -o "$(stat -c %u "$APP/portal-server.mjs")" -g "$(stat -c %g "$APP/portal-server.mjs")" -m "$(stat -c %a "$APP/portal-server.mjs")" "$TMP/server.mjs" "$SERVER_STAGE"
install -o "$(stat -c %u "$APP/class-reports.mjs")" -g "$(stat -c %g "$APP/class-reports.mjs")" -m "$(stat -c %a "$APP/class-reports.mjs")" "$TMP/class-reports.mjs" "$CLASS_STAGE"
install -o "$(stat -c %u "$APP/portal-server.mjs")" -g "$(stat -c %g "$APP/portal-server.mjs")" -m 0644 "$TMP/backup-integrity.mjs" "$BACKUP_INTEGRITY_STAGE"

ROLLBACK=1
mv -f "$INDEX_STAGE" "$APP/public/index.html"
mv -f "$SERVER_STAGE" "$APP/portal-server.mjs"
mv -f "$CLASS_STAGE" "$APP/class-reports.mjs"
mv -f "$BACKUP_INTEGRITY_STAGE" "$APP/backup-integrity.mjs"

grep -Fq "export function buildFamilyPortalReport" "$APP/class-reports.mjs"
systemctl restart "$SERVICE"

HEALTH=0
for attempt in $(seq 1 30); do
  if curl -fsS --max-time 3 http://127.0.0.1:3000/api/health >/dev/null; then HEALTH=1; break; fi
  sleep 1
done
if [[ "$HEALTH" -ne 1 ]] || ! systemctl is-active --quiet "$SERVICE"; then
  echo "ERROR: service did not become healthy" >&2
  systemctl status "$SERVICE" --no-pager -n 40 || true
  journalctl -u "$SERVICE" -n 80 --no-pager || true
  exit 1
fi

curl -fsS --max-time 10 http://127.0.0.1:3000/ -o "$TMP/live.html"
grep -Fq "ts-submission-select" "$TMP/live.html"
grep -Fq "Chọn tất cả các đánh giá" "$TMP/live.html"
grep -Fq "Tải Excel điểm danh & học phí" "$TMP/live.html"
ROLLBACK=0
echo "SOURCE_DEPLOY_SUCCESS"
echo "COMMIT=$SHA"
echo "BACKUP=$BACKUP"
sha256sum "$APP/public/index.html" "$APP/portal-server.mjs" "$APP/class-reports.mjs"
