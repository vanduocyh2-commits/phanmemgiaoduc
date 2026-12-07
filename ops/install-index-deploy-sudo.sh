#!/usr/bin/env bash
set -Eeuo pipefail
if [[ "${EUID}" -ne 0 || "$#" -ne 1 ]]; then
  echo "Usage: bash install-index-deploy-sudo.sh <GitHub-SSH-user>" >&2
  exit 2
fi
DEPLOY_USER="$1"
id "$DEPLOY_USER" >/dev/null 2>&1 || { echo "ERROR: unknown SSH user: $DEPLOY_USER" >&2; exit 3; }
HELPER_SHA="970930f7d0f63bc642a0607d1b2456816f5d34e4"
URL="https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/$HELPER_SHA/ops/phanmemgiaoduc-index-deploy-root.sh"
TMP="$(mktemp /root/install-index-helper.XXXXXX)"
SUDO_TMP="$(mktemp /etc/sudoers.d/phanmemgiaoduc-index-deploy.XXXXXX)"
trap 'rm -f "$TMP" "$SUDO_TMP"' EXIT
curl -fsSL --retry 2 --connect-timeout 10 --max-time 60 "$URL" -o "$TMP"
grep -Fq 'INDEX_ONLY_DEPLOY_SUCCESS' "$TMP"
install -o root -g root -m 0750 "$TMP" /usr/local/sbin/phanmemgiaoduc-index-deploy
printf '%s ALL=(root) NOPASSWD: /usr/local/sbin/phanmemgiaoduc-index-deploy *\n' "$DEPLOY_USER" > "$SUDO_TMP"
chown root:root "$SUDO_TMP"
chmod 0440 "$SUDO_TMP"
visudo -cf "$SUDO_TMP"
install -o root -g root -m 0440 "$SUDO_TMP" /etc/sudoers.d/phanmemgiaoduc-index-deploy
visudo -c
echo "INDEX_DEPLOY_SUDO_INSTALLED"
echo "Allowed: /usr/local/sbin/phanmemgiaoduc-index-deploy <full-commit-sha>"
