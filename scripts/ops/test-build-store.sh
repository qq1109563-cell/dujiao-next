#!/usr/bin/env bash
# Offline contract test. Only the compiler, package managers and git archive/tag data are simulated.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
script=$PWD/scripts/ops/build-store.sh
sha=$(git rev-parse --verify HEAD)
tmp=$(cd "${TMPDIR:-/tmp}" && pwd -P)
root=$(mktemp -d "$tmp/dujiao-build-test.XXXXXXXX")
trap 'rm -rf -- "$root"' EXIT
export FIXTURE="$root/source" LOG="$root/steps" TMPDIR="$root/work" REAL_GIT
REAL_GIT=$(command -v git)
mkdir -p "$FIXTURE"/{internal/web,frontend/admin,frontend/user,integrations/telegram_store} "$root/bin" "$TMPDIR"
printf 'package main\n' > "$FIXTURE/a file.go"
cat > "$root/bin/tool" <<'STUB'
#!/usr/bin/env bash
set -euo pipefail
case ${0##*/} in
    git)
        case $1 in
            rev-parse) exec "$REAL_GIT" "$@" ;;
            tag)
                [[ $2 == --merged && $3 == "$("$REAL_GIT" rev-parse HEAD)" ]]
                printf '%s\n' "${TAGS:-}" ;;
            archive)
                [[ $2 == --format=tar && $3 == "$("$REAL_GIT" rev-parse HEAD)" ]]
                tar -cf - -C "$FIXTURE" . ;;
            *) exit 2 ;;
        esac ;;
    gofmt)
        [[ $1 == -l && $2 == './a file.go' ]]
        echo gofmt >> "$LOG"
        if [[ ${FAIL:-} == gofmt ]]; then echo "$2"; fi ;;
    go)
        echo "go $1" >> "$LOG"
        if [[ $1 == build ]]; then
            [[ $GOOS == linux && $GOARCH == amd64 && $CGO_ENABLED == 0 ]]
            [[ $2 == -trimpath && $3 == -tags && $4 == release,fullstack && $5 == -ldflags ]]
            [[ $6 == *"-X github.com/dujiao-next/internal/version.Version=$EXPECTED "* ]]
            [[ $6 == *'-X github.com/dujiao-next/internal/version.BuildType=source' ]]
            [[ $7 == -o && $9 == ./cmd/server ]]
            [[ -s internal/web/dist/user/index.html && -s internal/web/dist/admin/index.html ]]
            printf '#!/bin/sh\n# %s\n' "$EXPECTED" > "$8"
            chmod +x "$8"
        else
            [[ $2 == ./... ]]
        fi ;;
    pnpm)
        app=${PWD##*/}
        if [[ $1 == --version ]]; then echo 10.34.3; exit 0; fi
        echo "$app $*" >> "$LOG"
        if [[ $1 == run && $2 == build* ]]; then
            mkdir dist
            printf '<base href="__DJ_ADMIN_BASE__/">' > dist/index.html
        fi ;;
    python3)
        [[ $PWD == */integrations/telegram_store && $* == '-B -m unittest discover' ]]
        echo python >> "$LOG"
        [[ ${FAIL:-} != python ]] ;;
    *) exit 2 ;;
esac
STUB
for name in git go gofmt pnpm python3; do
    install -m 755 "$root/bin/tool" "$root/bin/$name"
done
export PATH="$root/bin:$PATH"

reject() {
    if bash "$script" "$@" > "$root/rejected" 2>&1; then
        echo 'unexpected build success' >&2
        exit 1
    fi
}
reject "${sha:0:12}" "$root/invalid"
reject "$(printf '%040d' 0)" "$root/wrong"
reject "$sha" relative
mkdir "$root/busy"
echo keep > "$root/busy/.existing"
reject "$sha" "$root/busy"
[[ $(cat "$root/busy/.existing") == keep && ! -e $LOG ]]
export EXPECTED="v1.6.2-fork.${sha:0:12}"
FAIL=gofmt reject "$sha" "$root/bad-format"
FAIL=python reject "$sha" "$root/bad-python"
[[ ! -e $root/bad-format && ! -e $root/bad-python ]]

out="$root/output dir"
mkdir "$out"
: > "$LOG"
bash "$script" "$sha" "$out"
[[ $(cat "$out/version.txt") == "$EXPECTED" && -x $out/dujiao-next ]]
[[ $(find "$out" -mindepth 1 | wc -l) == 3 ]]
(cd "$out" && sha256sum -c --strict SHA256SUMS)
diff -u - "$LOG" <<'STEPS'
gofmt
go test
go vet
python
admin install --frozen-lockfile
admin run test
admin run build:fullstack
user install --frozen-lockfile
user run test
user run build
go build
STEPS
reject "$sha" "$out"
export EXPECTED="v2.10.0-fork.${sha:0:12}"
TAGS=$'v2.11.0-rc1\nv2.10.0\nv2.9.0' bash "$script" "$sha" "$root/tagged"
[[ $(cat "$root/tagged/version.txt") == "$EXPECTED" ]]
[[ -z $(find "$TMPDIR" -mindepth 1 -print -quit) ]]
echo 'build-store contract checks passed'
