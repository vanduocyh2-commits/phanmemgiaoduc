#!/usr/bin/env bash
set -Eeuo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run with sudo: curl ... | sudo bash" >&2
  exit 2
fi
DEPLOY_USER="${SUDO_USER:-}"
if [[ -z "$DEPLOY_USER" || "$DEPLOY_USER" == "root" ]] || ! id "$DEPLOY_USER" >/dev/null 2>&1; then
  echo "ERROR: run this installer through sudo from the SSH deployment account." >&2
  exit 3
fi

APP="/opt/phanmemgiaoduc"
HELPER="$APP/ops/phanmemgiaoduc-family-accounts-ui-deploy.sh"
SHA="a33f64c62ea841b4a01fcd6396b0d0395e08abef"
TMP="$(mktemp -d /tmp/phanmemgiaoduc-family-ui-install.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
curl -fsSL --retry 2 --connect-timeout 10 --max-time 60 "https://raw.githubusercontent.com/vanduocyh2-commits/phanmemgiaoduc/$SHA/ops/phanmemgiaoduc-family-accounts-ui-deploy.sh" -o "$TMP/helper.sh"
bash -n "$TMP/helper.sh"
grep -Fq "FAMILY_ACCOUNT_UI_DEPLOY_SUCCESS" "$TMP/helper.sh"
install -o root -g root -m 0750 "$TMP/helper.sh" "$HELPER"

printf '%s ALL=(root) NOPASSWD: /usr/bin/bash %s *\n' "$DEPLOY_USER" "$HELPER" > "$TMP/sudoers"
chown root:root "$TMP/sudoers"
chmod 0440 "$TMP/sudoers"
visudo -cf "$TMP/sudoers"
install -o root -g root -m 0440 "$TMP/sudoers" /etc/sudoers.d/phanmemgiaoduc-family-accounts-ui
visudo -c
echo "FAMILY_ACCOUNT_UI_DEPLOY_HELPER_INSTALLED"
echo "Allowed command: sudo -n /usr/bin/bash $HELPER <full-commit-sha>"
echo "Only this one helper is authorized; no general file-write or shell sudo permission is added."
