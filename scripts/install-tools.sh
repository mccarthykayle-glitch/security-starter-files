#!/usr/bin/env bash
# Download the free tools that check.sh uses into .tools/ (Linux, x86-64).
# Each download must match a known fingerprint, or the script stops.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .tools

get() {
    local name="$1" sha="$2" url="$3" archive
    archive="$(mktemp)"
    curl -fsSL -o "$archive" "$url"
    echo "$sha  $archive" | sha256sum --check --quiet
    tar -xzf "$archive" -C .tools "$name"
    rm -f "$archive"
    echo "Installed $name"
}

github=https://github.com
get tofu 6edc1135bf241ebed97821e0e818fdc0ce4e374e1650af6591002811b3a8b09c \
    "$github/opentofu/opentofu/releases/download/v1.13.14/tofu_1.13.14_linux_amd64.tar.gz"
get gitleaks 551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb \
    "$github/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz"
get actionlint 8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8 \
    "$github/rhysd/actionlint/releases/download/v1.7.12/actionlint_1.7.12_linux_amd64.tar.gz"
