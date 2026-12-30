#!/usr/bin/env bash
# Ask the real sshd what it makes of the settings file. Changes nothing.
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
sshd="$(PATH="$PATH:/usr/sbin" command -v sshd)"

ssh-keygen -q -t ed25519 -N '' -f "$work/host_key"
# A later file that turns passwords back on, as some cloud images have
mkdir "$work/conf.d"
cp ssh/00-hardening.conf "$work/conf.d/"
echo 'PasswordAuthentication yes' > "$work/conf.d/50-cloud-init.conf"
printf 'HostKey %s\nInclude %s/conf.d/*.conf\n' "$work/host_key" "$work" > "$work/sshd_config"

settings="$("$sshd" -T -f "$work/sshd_config")"
for want in 'permitrootlogin no' 'passwordauthentication no' \
    'kbdinteractiveauthentication no' 'pubkeyauthentication yes'; do
    grep -qx "$want" <<<"$settings" || { echo "FAIL  expected: $want"; exit 1; }
done
ssh -G -T -F ssh/client-config.example my-server | grep -qx 'hostname 203.0.113.10'
echo "PASS  SSH settings"
