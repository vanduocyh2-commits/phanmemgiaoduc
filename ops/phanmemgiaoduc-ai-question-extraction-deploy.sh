#!/usr/bin/env bash
set -Eeuo pipefail

APP="/opt/phanmemgiaoduc"
SERVICE="phanmemgiaoduc.service"
SHA="${1:-}"
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "ERROR: one full commit SHA is required" >&2; exit 2; }

exec 9>/run/lock/phanmemgiaoduc-deploy.lock
flock -n 9 || { echo "ERROR: another deployment is running" >&2; exit 1; }

RAW="https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/$SHA"
STAGE="$(mktemp -d /tmp/phanmemgiaoduc-aiqe.XXXXXX)"
BACKUP="/root/phanmemgiaoduc-ai-question-extraction-backups/$SHA-$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$STAGE" "$BACKUP"
install -d -o root -g root -m 0700 "$BACKUP"

FILES=("public/index.html" "portal-server.mjs" "ai-question-extraction.mjs" "public/ai-question-extraction-ui.js")
rollback_needed=0

finish() {
  local rc=$?
  trap - EXIT
  if [[ "$rc" -ne 0 && "$rollback_needed" -eq 1 ]]; then
    echo "AI question extraction deploy failed; restoring the four backed-up source files" >&2
    install -o "$(stat -c %u "$BACKUP/index.html")" -g "$(stat -c %g "$BACKUP/index.html")" -m "$(stat -c %a "$BACKUP/index.html")" "$BACKUP/index.html" "$APP/public/index.html"
    install -o "$(stat -c %u "$BACKUP/portal-server.mjs")" -g "$(stat -c %g "$BACKUP/portal-server.mjs")" -m "$(stat -c %a "$BACKUP/portal-server.mjs")" "$BACKUP/portal-server.mjs" "$APP/portal-server.mjs"
    if [[ -f "$BACKUP/ai-question-extraction.mjs" ]]; then
      install -o centerapp -g centerapp -m 0644 "$BACKUP/ai-question-extraction.mjs" "$APP/ai-question-extraction.mjs"
    else
      rm -f "$APP/ai-question-extraction.mjs"
    fi
    if [[ -f "$BACKUP/ai-question-extraction-ui.js" ]]; then
      install -o centerapp -g centerapp -m 0644 "$BACKUP/ai-question-extraction-ui.js" "$APP/public/ai-question-extraction-ui.js"
    else
      rm -f "$APP/public/ai-question-extraction-ui.js"
    fi
    systemctl restart "$SERVICE" || true
    echo "AI_QUESTION_EXTRACTION_ROLLBACK_COMPLETED" >&2
  fi
  rm -f "$APP/public/index.html.deploy-$SHA" "$APP/portal-server.mjs.deploy-$SHA" "$APP/ai-question-extraction.mjs.deploy-$SHA" "$APP/public/ai-question-extraction-ui.js.deploy-$SHA"
  rm -rf "$STAGE"
  exit "$rc"
}
trap finish EXIT

curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/public/index.html" -o "$STAGE/index.html"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/portal-server.mjs" -o "$STAGE/portal-server.mjs"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/ai-question-extraction.mjs" -o "$STAGE/ai-question-extraction.mjs"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/public/ai-question-extraction-ui.js" -o "$STAGE/ai-question-extraction-ui.js"

test -s "$STAGE/index.html"
test -s "$STAGE/portal-server.mjs"
test -s "$STAGE/ai-question-extraction.mjs"
test -s "$STAGE/ai-question-extraction-ui.js"
grep -Fq 'ai-question-extraction-ui.js' "$STAGE/index.html"
grep -Fq "from './ai-question-extraction.mjs'" "$STAGE/portal-server.mjs"
grep -Fq "/api/ai/extract-questions" "$STAGE/portal-server.mjs"
node --check "$STAGE/portal-server.mjs"
node --check "$STAGE/ai-question-extraction.mjs"
node --check "$STAGE/ai-question-extraction-ui.js"

cp -a "$APP/public/index.html" "$BACKUP/index.html"
cp -a "$APP/portal-server.mjs" "$BACKUP/portal-server.mjs"
if [[ -f "$APP/ai-question-extraction.mjs" ]]; then cp -a "$APP/ai-question-extraction.mjs" "$BACKUP/ai-question-extraction.mjs"; fi
if [[ -f "$APP/public/ai-question-extraction-ui.js" ]]; then cp -a "$APP/public/ai-question-extraction-ui.js" "$BACKUP/ai-question-extraction-ui.js"; fi

install -o "$(stat -c %u "$APP/public/index.html")" -g "$(stat -c %g "$APP/public/index.html")" -m "$(stat -c %a "$APP/public/index.html")" "$STAGE/index.html" "$APP/public/index.html.deploy-$SHA"
install -o "$(stat -c %u "$APP/portal-server.mjs")" -g "$(stat -c %g "$APP/portal-server.mjs")" -m "$(stat -c %a "$APP/portal-server.mjs")" "$STAGE/portal-server.mjs" "$APP/portal-server.mjs.deploy-$SHA"
install -o centerapp -g centerapp -m 0644 "$STAGE/ai-question-extraction.mjs" "$APP/ai-question-extraction.mjs.deploy-$SHA"
install -o centerapp -g centerapp -m 0644 "$STAGE/ai-question-extraction-ui.js" "$APP/public/ai-question-extraction-ui.js.deploy-$SHA"

rollback_needed=1
mv -f "$APP/public/index.html.deploy-$SHA" "$APP/public/index.html"
mv -f "$APP/portal-server.mjs.deploy-$SHA" "$APP/portal-server.mjs"
mv -f "$APP/ai-question-extraction.mjs.deploy-$SHA" "$APP/ai-question-extraction.mjs"
mv -f "$APP/public/ai-question-extraction-ui.js.deploy-$SHA" "$APP/public/ai-question-extraction-ui.js"

systemctl restart "$SERVICE"
READY=0
for attempt in $(seq 1 45); do
  if systemctl is-active --quiet "$SERVICE" && curl -fsS --max-time 3 http://127.0.0.1:3000/api/health >/dev/null; then READY=1; break; fi
  sleep 2
done
if [[ "$READY" -ne 1 ]]; then
  systemctl status "$SERVICE" --no-pager -n 40 || true
  journalctl -u "$SERVICE" -n 80 --no-pager || true
  echo "ERROR: portal did not become healthy" >&2
  exit 1
fi

curl -fsS --max-time 10 http://127.0.0.1:3000/ -o "$STAGE/live.html"
grep -Fq 'ai-question-extraction-ui.js' "$STAGE/live.html"
curl -fsS --max-time 10 http://127.0.0.1:3000/ai-question-extraction-ui.js -o "$STAGE/live-ai-ui.js"
node --check "$STAGE/live-ai-ui.js"
curl -sS --max-time 10 -o "$STAGE/api-probe.json" -w 'AI_EXTRACTION_API_HTTP=%{http_code}\n' -X POST -H 'Content-Type: application/json' --data '{}' http://127.0.0.1:3000/api/ai/extract-questions
if grep -Eq '^[[:space:]]*(export[[:space:]]+)?GEMINI_API_KEY=.+$' "$APP/.env" 2>/dev/null; then
  echo "GEMINI_API_KEY_CONFIGURED=yes"
else
  echo "GEMINI_API_KEY_CONFIGURED=no"
fi

rollback_needed=0
echo "AI_QUESTION_EXTRACTION_DEPLOY_SUCCESS"
echo "COMMIT=$SHA"
echo "BACKUP=$BACKUP"
sha256sum "$APP/public/index.html" "$APP/portal-server.mjs" "$APP/ai-question-extraction.mjs" "$APP/public/ai-question-extraction-ui.js"
