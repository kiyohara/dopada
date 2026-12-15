#!/bin/sh
# rustup target add wasm32-unknown-unknown
set -eu
cd "$(dirname "$0")"
work=$(mktemp -d)
trap 'rm -f "$work/glass.wasm"; rmdir "$work"' EXIT
rustc --edition=2021 --target wasm32-unknown-unknown --crate-type=cdylib \
    -C opt-level=3 -C panic=abort -C strip=symbols glass.rs -o "$work/glass.wasm"
# file:// でも動かすため、バイナリを通常の script として読み込めるようにする。
{
    printf '%s\n' '// Generated from hands/glass.rs by hands/build.sh'
    printf 'const glassBinary = "'
    base64 < "$work/glass.wasm" | tr -d '\n\r'
    printf '";\n'
} > ../public/wasm/glass.wasm.js
