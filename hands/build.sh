#!/bin/sh
set -eu
cd "$(dirname "$0")"
output=../public/wasm/glass.wasm.js
case "$#:${1:-}" in
    0:) ;;
    1:--check)
        case "$(rustc --version)" in
            "rustc 1.98.0 "*) ;;
            *) echo "照合には rustc 1.98.0 が必要です" >&2; exit 2 ;;
        esac ;;
    *) echo "usage: hands/build.sh [--check]" >&2; exit 2 ;;
esac
work=$(mktemp -d)
trap 'rm -f "$work/glass.wasm" "$work/glass.wasm.js"; rmdir "$work"' EXIT
rustc --edition=2021 --target wasm32-unknown-unknown --crate-type=cdylib \
    -C opt-level=3 -C panic=abort -C strip=symbols glass.rs -o "$work/glass.wasm"
# file:// でも動かすため、バイナリを通常の script として読み込めるようにする。
base64 < "$work/glass.wasm" > "$work/glass.wasm.js"
encoded=$(tr -d '\n\r' < "$work/glass.wasm.js")
test -n "$encoded"
{
    printf '%s\n' '// Generated from hands/glass.rs by hands/build.sh'
    printf 'const glassBinary = "%s";\n' "$encoded"
} > "$work/glass.wasm.js"
if [ "$#" = 1 ]; then
    cmp "$work/glass.wasm.js" "$output"
    echo "glass.wasm.js 一致"
else
    cp "$work/glass.wasm.js" "$output"
fi
