#!/usr/bin/env bash
# Check the HTTPS setup of a server that you run.
# Usage: ./check-tls.sh example.com [port]
# Set CA_FILE to trust a private certificate authority.
set -euo pipefail

host="${1:-}"
port="${2:-443}"
warn_days=14

if [[ ! "$host" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ || ! "$port" =~ ^[0-9]+$ ]]; then
    echo "Usage: $0 example.com [port]" >&2
    exit 2
fi

trust=()
[[ -n "${CA_FILE:-}" ]] && trust=(-CAfile "$CA_FILE")
failed=0

connect() {
    timeout 15 openssl s_client -connect "$host:$port" -servername "$host" \
        "${trust[@]}" "$@" </dev/null 2>&1 || true
}
# A finished handshake names a real cipher. A refused one says "(NONE)" or nothing.
connected() { grep -Eq 'Cipher is [A-Z0-9]' <<<"$1"; }
pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; failed=1; }

result="$(connect -verify_hostname "$host" -verify_return_error)"
if connected "$result"; then
    pass "certificate is trusted and matches $host"
else
    fail "no trusted connection to $host:$port"
fi

certificate="$(connect | openssl x509 2>/dev/null || true)"
if [[ -z "$certificate" ]]; then
    fail "no certificate received"
    exit 1
fi
if openssl x509 -noout -checkend $((warn_days * 86400)) <<<"$certificate" >/dev/null; then
    pass "certificate is valid for more than $warn_days days"
else
    fail "certificate expires within $warn_days days, or already has"
fi

if connected "$(connect -tls1_2)" || connected "$(connect -tls1_3)"; then
    pass "a modern TLS version works"
else
    fail "neither TLS 1.2 nor TLS 1.3 works"
fi

# SECLEVEL=0 lets this computer offer the old versions, so that a refusal
# comes from the server and not from here.
for old in tls1 tls1_1; do
    if connected "$(connect "-$old" -cipher 'ALL:@SECLEVEL=0')"; then
        fail "server still accepts obsolete $old"
    else
        pass "server refuses obsolete $old"
    fi
done

exit "$failed"
