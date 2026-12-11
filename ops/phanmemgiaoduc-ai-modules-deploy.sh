#!/usr/bin/env bash
set -Eeuo pipefail

APP="/opt/phanmemgiaoduc"
SERVICE="phanmemgiaoduc.service"
SHA="${1:-}"
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || { echo "ERROR: invalid commit SHA" >&2; exit 2; }

exec 9>/run/lock/phanmemgiaoduc-deploy.lock
flock -n 9 || { echo "ERROR: another deployment is running" >&2; exit 1; }

RAW="https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/$SHA"
ROOT_MODULE="$APP/ai-math-lessons.mjs"
PUBLIC_MODULE="$APP/public/ai-math-lessons-ui.mjs"
GEOMETRY_MODULE="$APP/public/geometry-studio.mjs"
WORD_EXPORT_MODULE="$APP/public/word-docx-export.mjs"
QUESTION_EXTRACTION_MODULE="$APP/ai-question-extraction.mjs"
QUESTION_EXTRACTION_UI="$APP/public/ai-question-extraction-ui.js"
BACKUP_INTEGRITY_MODULE="$APP/backup-integrity.mjs"
STAGE="$(mktemp -d /tmp/phanmemgiaoduc-ai.XXXXXX)"
BACKUP="$STAGE/backup"
mkdir -p "$BACKUP"
had_root=0
had_public=0
had_geometry=0
had_word_export=0
had_question_extraction=0
had_question_extraction_ui=0
had_backup_integrity=0
[[ ! -f "$ROOT_MODULE" ]] || { cp -a "$ROOT_MODULE" "$BACKUP/root"; had_root=1; }
[[ ! -f "$PUBLIC_MODULE" ]] || { cp -a "$PUBLIC_MODULE" "$BACKUP/public"; had_public=1; }
[[ ! -f "$GEOMETRY_MODULE" ]] || { cp -a "$GEOMETRY_MODULE" "$BACKUP/geometry"; had_geometry=1; }
[[ ! -f "$WORD_EXPORT_MODULE" ]] || { cp -a "$WORD_EXPORT_MODULE" "$BACKUP/word-export"; had_word_export=1; }
[[ ! -f "$QUESTION_EXTRACTION_MODULE" ]] || { cp -a "$QUESTION_EXTRACTION_MODULE" "$BACKUP/question-extraction"; had_question_extraction=1; }
[[ ! -f "$QUESTION_EXTRACTION_UI" ]] || { cp -a "$QUESTION_EXTRACTION_UI" "$BACKUP/question-extraction-ui"; had_question_extraction_ui=1; }
[[ ! -f "$BACKUP_INTEGRITY_MODULE" ]] || { cp -a "$BACKUP_INTEGRITY_MODULE" "$BACKUP/backup-integrity"; had_backup_integrity=1; }

rollback() {
  status=$?
  if [[ "$status" -ne 0 ]]; then
    echo "Deployment failed; restoring AI module files" >&2
    if [[ "$had_root" -eq 1 ]]; then cp -a "$BACKUP/root" "$ROOT_MODULE"; else rm -f "$ROOT_MODULE"; fi
    if [[ "$had_public" -eq 1 ]]; then cp -a "$BACKUP/public" "$PUBLIC_MODULE"; else rm -f "$PUBLIC_MODULE"; fi
    if [[ "$had_geometry" -eq 1 ]]; then cp -a "$BACKUP/geometry" "$GEOMETRY_MODULE"; else rm -f "$GEOMETRY_MODULE"; fi
    if [[ "$had_word_export" -eq 1 ]]; then cp -a "$BACKUP/word-export" "$WORD_EXPORT_MODULE"; else rm -f "$WORD_EXPORT_MODULE"; fi
    if [[ "$had_question_extraction" -eq 1 ]]; then cp -a "$BACKUP/question-extraction" "$QUESTION_EXTRACTION_MODULE"; else rm -f "$QUESTION_EXTRACTION_MODULE"; fi
    if [[ "$had_question_extraction_ui" -eq 1 ]]; then cp -a "$BACKUP/question-extraction-ui" "$QUESTION_EXTRACTION_UI"; else rm -f "$QUESTION_EXTRACTION_UI"; fi
    if [[ "$had_backup_integrity" -eq 1 ]]; then cp -a "$BACKUP/backup-integrity" "$BACKUP_INTEGRITY_MODULE"; else rm -f "$BACKUP_INTEGRITY_MODULE"; fi
    chown centerapp:centerapp "$ROOT_MODULE" "$PUBLIC_MODULE" "$GEOMETRY_MODULE" "$WORD_EXPORT_MODULE" "$QUESTION_EXTRACTION_MODULE" "$QUESTION_EXTRACTION_UI" 2>/dev/null || true
    echo "AI_MODULE_ROLLBACK_COMPLETED" >&2
  fi
  rm -rf "$STAGE"
  exit "$status"
}
trap rollback EXIT

curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/ai-math-lessons.mjs" -o "$STAGE/ai-math-lessons.mjs"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/public/ai-math-lessons-ui.mjs" -o "$STAGE/ai-math-lessons-ui.mjs"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/public/geometry-studio.mjs" -o "$STAGE/geometry-studio.mjs"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/public/word-docx-export.mjs" -o "$STAGE/word-docx-export.mjs"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/ai-question-extraction.mjs" -o "$STAGE/ai-question-extraction.mjs"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/public/ai-question-extraction-ui.js" -o "$STAGE/ai-question-extraction-ui.js"
curl -fsSL --retry 2 --connect-timeout 10 --max-time 120 "$RAW/backup-integrity.mjs" -o "$STAGE/backup-integrity.mjs"
node --check "$STAGE/ai-math-lessons.mjs"
node --check "$STAGE/ai-math-lessons-ui.mjs"
node --check "$STAGE/geometry-studio.mjs"
node --check "$STAGE/word-docx-export.mjs"
node --check "$STAGE/ai-question-extraction.mjs"
node --check "$STAGE/ai-question-extraction-ui.js"
node --check "$STAGE/backup-integrity.mjs"

install -o centerapp -g centerapp -m 0644 "$STAGE/ai-math-lessons.mjs" "$ROOT_MODULE"
install -o centerapp -g centerapp -m 0644 "$STAGE/ai-math-lessons-ui.mjs" "$PUBLIC_MODULE"
install -o centerapp -g centerapp -m 0644 "$STAGE/geometry-studio.mjs" "$GEOMETRY_MODULE"
install -o centerapp -g centerapp -m 0644 "$STAGE/word-docx-export.mjs" "$WORD_EXPORT_MODULE"
install -o centerapp -g centerapp -m 0644 "$STAGE/ai-question-extraction.mjs" "$QUESTION_EXTRACTION_MODULE"
install -o centerapp -g centerapp -m 0644 "$STAGE/ai-question-extraction-ui.js" "$QUESTION_EXTRACTION_UI"
install -o centerapp -g centerapp -m 0644 "$STAGE/backup-integrity.mjs" "$BACKUP_INTEGRITY_MODULE"

echo "=== Deploying public/index.html and portal-server.mjs ==="
/usr/local/sbin/phanmemgiaoduc-source-deploy "$SHA"
systemctl is-active --quiet "$SERVICE"
echo "AI_MODULES_INSTALLED"
echo "AI_QUESTION_EXTRACTION_MODULES_INSTALLED"
echo "COMMIT=$SHA"
