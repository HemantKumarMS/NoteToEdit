#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
REVIEW_HOME="$tmp/reviews" NOTETOEDIT_SMOKE=1 timeout 40s dist/NoteToEdit/NoteToEdit --user-data-dir="$tmp/profile" --disable-gpu
