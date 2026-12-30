#!/usr/bin/env bash
# Start nginx with the example file and a throwaway certificate, then test it.
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"
nginx="$(PATH="$PATH:/usr/sbin" command -v nginx)"
conf="$work/nginx.conf"
stop() {
    if [[ -f "$work/nginx.pid" ]]; then
        kill "$(cat "$work/nginx.pid")" || true
    fi
    rm -rf "$work"
}
trap stop EXIT

make_certificate() {
    openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
        -days "$1" -subj /CN=localhost -addext subjectAltName=DNS:localhost \
        -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
}
make_certificate 30
mkdir "$work/www"
echo hello > "$work/www/index.html"

sed -e "s#/etc/letsencrypt/live/example.com/fullchain.pem#$work/cert.pem#" \
    -e "s#/etc/letsencrypt/live/example.com/privkey.pem#$work/key.pem#" \
    -e "s#/var/www/example.com#$work/www#" \
    -e 's/example\.com/localhost/g' \
    -e 's/:443 ssl/:18443 ssl/; s/listen 443 ssl/listen 18443 ssl/' \
    -e 's/:80;/:18080;/; s/listen 80;/listen 18080;/' \
    tls/nginx-https.conf > "$work/site.conf"
# Machines without IPv6 cannot open the [::] addresses
[[ -e /proc/net/if_inet6 ]] || sed -i '/\[::\]/d' "$work/site.conf"

cat > "$conf" <<CONF
pid $work/nginx.pid;
error_log $work/error.log;
events {}
http {
    access_log off;
    client_body_temp_path $work/body;
    proxy_temp_path $work/proxy;
    fastcgi_temp_path $work/fastcgi;
    uwsgi_temp_path $work/uwsgi;
    scgi_temp_path $work/scgi;
    include $work/site.conf;
}
CONF
chmod 755 "$work"
"$nginx" -e "$work/error.log" -c "$conf"
export CA_FILE="$work/cert.pem"

tls/check-tls.sh localhost 18443
get() { curl -sS --noproxy localhost --cacert "$work/cert.pem" "$@"; }
[[ "$(get https://localhost:18443/)" == hello ]]
get -I https://localhost:18443/ | grep -qi '^strict-transport-security: max-age=86400'
get -I http://localhost:18080/page | grep -q '^HTTP/1.1 301'

# The check must also be able to fail: use an untrusted certificate
if CA_FILE=/dev/null tls/check-tls.sh localhost 18443 >/dev/null 2>&1; then
    echo "FAIL  the check accepted an untrusted certificate"; exit 1
fi
# ...and one that is about to expire
make_certificate 3
"$nginx" -e "$work/error.log" -c "$conf" -s reload
sleep 1
output="$(tls/check-tls.sh localhost 18443 || true)"
grep -q 'FAIL  certificate expires' <<<"$output" || { echo "FAIL  the check missed an expiring certificate"; exit 1; }
echo "PASS  TLS settings"
