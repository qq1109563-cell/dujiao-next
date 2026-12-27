#!/usr/bin/env bash
# Construct the same merge object in the build and trusted publishing jobs.
set -euo pipefail
[[ $# == 2 && $1 =~ ^[0-9a-f]{40}$ && $2 =~ ^[0-9a-f]{40}$ ]] || exit 64
main=$1
custom=$2
[[ $(git rev-parse HEAD) == "$main" ]]
if git merge-base --is-ancestor "$main" "$custom"; then
    printf '%s\n' "$custom"
    exit 0
fi
if ! tree=$(git merge-tree --write-tree "$custom" "$main"); then
    printf 'Manual merge needed. Resolve main into feat/telegram-checkout, then run again.\n%s\n' "$tree" >&2
    exit 1
fi
export GIT_AUTHOR_NAME='github-actions[bot]' GIT_COMMITTER_NAME='github-actions[bot]'
export GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL
stamp=$(git show -s --format=%ct "$main")
export GIT_AUTHOR_DATE="@$stamp +0000" GIT_COMMITTER_DATE="@$stamp +0000"
git commit-tree "$tree" -p "$custom" -p "$main" -m 'chore: merge synchronized main into the custom storefront'
