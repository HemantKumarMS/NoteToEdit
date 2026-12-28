#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
REVIEW_HOME="$tmp/reviews" MARGIN_SMOKE=1 timeout 40s dist/Margin/Margin --user-data-dir="$tmp/profile" --disable-gpu
