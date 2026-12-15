#!/bin/sh
# Finder からの起動にも対応する。
cd "$(dirname "$0")" || exit 1
exec ./ipad.command --all --open "$@"
