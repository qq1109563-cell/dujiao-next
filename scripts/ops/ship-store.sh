#!/usr/bin/env bash
# SSH client for the restricted receiver. Never execute the candidate on the deploy runner.
set -euo pipefail
umask 077
[[ $MODE == verify || $MODE == deploy || $MODE == rollback ]] || exit 64
[[ $REVISION =~ ^[a-f0-9]{40}$ && $DEPLOY_HOST =~ ^[a-zA-Z0-9.-]+$ ]] || exit 64
work=$(mktemp -d "$RUNNER_TEMP/dujiao-ssh.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
printf '%s\n' "$DEPLOY_KEY" > "$work/identity"
printf '%s\n' "$DEPLOY_KNOWN_HOSTS" > "$work/known_hosts"
unset DEPLOY_KEY DEPLOY_KNOWN_HOSTS
ssh_options=(-T -F /dev/null -o IdentitiesOnly=yes -o BatchMode=yes -o StrictHostKeyChecking=yes
             -o UserKnownHostsFile="$work/known_hosts" -o ConnectTimeout=15 -o ServerAliveInterval=15
             -o ServerAliveCountMax=8 -i "$work/identity" "ggc-deploy@$DEPLOY_HOST")
if [[ $MODE == rollback ]]; then
    ssh "${ssh_options[@]}" rollback </dev/null
else
    cd "$RUNNER_TEMP/store-build"
    version=$(cat version.txt)
    [[ $version =~ ^v[0-9]+\.[0-9]+\.[0-9]+-fork\.[0-9a-f]{12}$ && $version == *"${REVISION:0:12}" ]]
    digest=$(sha256sum dujiao-next | cut -d ' ' -f1)
    [[ $(cat SHA256SUMS) == "$digest  dujiao-next" ]]
    gzip -c -1 dujiao-next | ssh "${ssh_options[@]}" "$MODE $REVISION $digest $version"
fi
