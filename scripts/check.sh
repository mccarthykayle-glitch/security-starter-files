#!/usr/bin/env bash
# Run every check. Needs OpenSSH server, nginx, OpenSSL, ShellCheck, Python and
# Node.js, plus the tools from install-tools.sh. It never touches AWS.
# shellcheck disable=SC2317  # the functions below are called through start()
set -euo pipefail
cd "$(dirname "$0")/.."
PATH="$PWD/.tools:$PATH"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

lint() {
    shellcheck scripts/*.sh tls/*.sh
    actionlint .github/workflows/*.yml github/workflows/*.yml
    python3 -m json.tool github/protect-main.json >/dev/null
    tofu fmt -check -recursive aws
}
secrets() {
    gitleaks dir --no-banner --redact .
    if [[ -d .git ]]; then gitleaks git --no-banner --redact .; fi
}
app() {
    node --test app/tests/*.test.js
    # The app itself is left out, because it is full of examples of mistakes
    node app/cli.js aws docs github scripts ssh tls .github ./*.md
}
aws_folder() {
    tofu -chdir="$1" init -input=false -backend=false -no-color >/dev/null
    tofu -chdir="$1" validate -no-color
    tofu -chdir="$1" test -no-color
}

# Run the parts side by side, then show each one's output
names=()
pids=()
start() {
    local name="$1"
    shift
    (set -e; "$@") >"$work/$name" 2>&1 &
    names+=("$name")
    pids+=("$!")
}
start lint lint
start secrets secrets
start app app
start ssh ./scripts/test-ssh.sh
start tls ./scripts/test-tls.sh
start github-deploy-role aws_folder aws/github-deploy-role
start private-network aws_folder aws/private-network

failed=0
for i in "${!pids[@]}"; do
    if wait "${pids[$i]}"; then result=ok; else result=FAILED; failed=1; fi
    echo "== ${names[$i]}: $result"
    cat "$work/${names[$i]}"
done
if [[ "$failed" -eq 0 ]]; then echo "All checks passed"; fi
exit "$failed"
