#!/usr/bin/env bash
# Build the checked-out commit on an Ubuntu amd64 runner without touching its worktree.
set -euo pipefail

die() { printf 'build-store: %s\n' "$1" >&2; exit 1; }
[[ $# == 2 ]] || die 'usage: bash scripts/ops/build-store.sh <40-hex-commit> <absolute-output-dir>'
sha=$1
out=$2
[[ $sha =~ ^[0-9a-f]{40}$ ]] || die 'expected a full lowercase commit SHA'
[[ $out == /* ]] || die 'output directory must be absolute'

cd "$(dirname "${BASH_SOURCE[0]}")/../.."
[[ $(git rev-parse --verify HEAD) == "$sha" ]] || die 'checkout does not match the requested commit'
check_output() {
    if [[ -e $out || -L $out ]]; then
        [[ -d $out && ! -L $out ]] || die 'expected an output directory'
        local first
        first=$(find "$out" -mindepth 1 -maxdepth 1 -print -quit)
        [[ -z $first ]] || die 'refusing to overwrite a nonempty output directory'
    fi
}
check_output

# Ignore unreachable tags and prereleases. A shallow checkout may have no tags.
base=v1.6.2
tags=$(git tag --merged "$sha" --list 'v[0-9]*' --sort=-version:refname)
while IFS= read -r tag; do
    if [[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
        base=$tag
        break
    fi
done <<< "$tags"
version="$base-fork.${sha:0:12}"
printf 'Building %s (%s) for linux/amd64\n' "$version" "$sha"

tmp=$(cd "${TMPDIR:-/tmp}" && pwd -P)
work=$(mktemp -d "$tmp/dujiao-build.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
mkdir "$work/src" "$work/output"
git archive --format=tar "$sha" | tar -xf - -C "$work/src"
cd "$work/src"
export GOWORK=off CGO_ENABLED=0 GOOS=linux GOARCH=amd64 GOAMD64=v1
unformatted=$(find . -type f -name '*.go' -print0 | xargs -0 -r gofmt -l)
if [[ -n $unformatted ]]; then
    printf '%s\n' "$unformatted" >&2
    die 'Go formatting check failed'
fi
go test ./...
go vet ./...
if [[ -d integrations/telegram_store ]]; then
    (cd integrations/telegram_store && python3 -B -m unittest discover)
fi

for app in admin user; do
    (
        cd "frontend/$app"
        [[ $(pnpm --version) == 10.34.3 ]] || die 'expected pnpm 10.34.3'
        pnpm install --frozen-lockfile
        pnpm run test
        if [[ $app == admin ]]; then
            pnpm run build:fullstack
            grep -Fq '__DJ_ADMIN_BASE__/' dist/index.html || die 'admin base placeholder missing'
        else
            pnpm run build
        fi
        [[ -s dist/index.html ]] || die 'missing frontend index'
    )
done
mkdir internal/web/dist
cp -a frontend/admin/dist internal/web/dist/admin
cp -a frontend/user/dist internal/web/dist/user

# The fork is published by our workflow. Disable the upstream release updater.
pkg=github.com/dujiao-next/internal/version
go build -trimpath -tags release,fullstack \
    -ldflags "-s -w -X $pkg.Version=$version -X $pkg.BuildType=source" \
    -o "$work/output/dujiao-next" ./cmd/server
cd "$work/output"
[[ -x dujiao-next ]] || die 'missing executable'
LC_ALL=C grep -aFq -- "$version" dujiao-next || die 'missing embedded version'
printf '%s\n' "$version" > version.txt
sha256sum dujiao-next > SHA256SUMS
check_output
mkdir -p -- "$out"
set -C
for file in dujiao-next version.txt SHA256SUMS; do
    cat "$file" > "$out/$file"
done
chmod 755 "$out/dujiao-next"
cd "$out"
sha256sum --check --strict SHA256SUMS
cat SHA256SUMS
