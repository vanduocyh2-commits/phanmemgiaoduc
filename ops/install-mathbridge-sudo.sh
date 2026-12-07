#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "${EUID}" -ne 0 || "$#" -ne 1 ]]; then
  echo "Usage: sudo bash install-mathbridge-sudo.sh <GitHub-SSH-user>" >&2
  exit 2
fi

DEPLOY_USER="$1"
if ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  echo "ERROR: user '$DEPLOY_USER' does not exist" >&2
  exit 3
fi

HELPER_SHA="ee4f6141520d1c54f18054ff13295ae1d557ff94"
HELPER_URL="https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/$HELPER_SHA/ops/phanmemgiaoduc-mathbridge-root-helper.sh"
TMP="$(mktemp /root/install-mathbridge-helper.XXXXXX)"
SUDO_TMP="$(mktemp /etc/sudoers.d/phanmemgiaoduc-mathbridge-repair.XXXXXX)"
trap 'rm -f "$TMP" "$SUDO_TMP"' EXIT

curl -fsSL --retry 2 --connect-timeout 10 --max-time 60 "$HELPER_URL" -o "$TMP"
grep -Fq 'phanmemgiaoduc-mathbridge-repair' "$TMP"
install -o root -g root -m 0750 "$TMP" /usr/local/sbin/phanmemgiaoduc-mathbridge-repair

printf '%s ALL=(root) NOPASSWD: /usr/local/sbin/phanmemgiaoduc-mathbridge-repair *\n' "$DEPLOY_USER" > "$SUDO_TMP"
chown root:root "$SUDO_TMP"
chmod 0440 "$SUDO_TMP"
visudo -cf "$SUDO_TMP"
install -o root -g root -m 0440 "$SUDO_TMP" /etc/sudoers.d/phanmemgiaoduc-mathbridge-repair
visudo -c
echo "MATHBRIDGE_SUDO_PERMISSION_INSTALLED"
echo "Allowed command: /usr/local/sbin/phanmemgiaoduc-mathbridge-repair <40-character-commit-sha>"
