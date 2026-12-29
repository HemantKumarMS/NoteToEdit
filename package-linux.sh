#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
version=v45.8.2
file="electron-$version-linux-x64.zip"
mkdir -p dist
if [ ! -f "dist/$file" ]; then
 curl -fSL "https://github.com/electron/electron/releases/download/$version/$file" -o "dist/$file.partial"
 mv "dist/$file.partial" "dist/$file"
fi
echo "fac4e412c83c71d4fe78c098aba46486db84e76e7511bce28dfe914ee2c737a3  dist/$file" | sha256sum -c -
stage=$(mktemp -d dist/stage.XXXXXX)
dir="$stage/NoteToEdit"
mkdir -p "$dir"
unzip -oq "dist/$file" -d "$dir"
mv "$dir/electron" "$dir/NoteToEdit"
dest="$dir/resources/app"
mkdir -p "$dest"
cp -R public "$dest/"
mkdir -p "$dest/examples"
cp examples/Welcome.md "$dest/examples/"
echo '{"name":"notetoedit","productName":"NoteToEdit","version":"0.1.0","main":"desktop.mjs","type":"module"}' > "$dest/package.json"
node_modules/.bin/esbuild desktop.js --platform=node --bundle --format=esm --external:electron --legal-comments=linked --banner:js='import { createRequire } from "node:module"; const require=createRequire(import.meta.url);' --outfile="$dest/desktop.mjs"
for asset in node_modules/{mermaid/dist/mermaid.min.js,pdfjs-dist/build/pdf.min.mjs,pdfjs-dist/build/pdf.worker.min.mjs,pdfjs-dist/web/pdf_viewer.css}; do
 cp --parents "$asset" "$dest/"
done
for pkg in node_modules/.pnpm/*/node_modules/*; do
 if [[ -d "$pkg" && ! -L "$pkg" ]]; then
  mkdir -p "$dest/licenses/$(basename "$(dirname "$(dirname "$pkg")")")"
  find "$pkg" -maxdepth 1 -iname 'license*' -type f -exec cp '{}' "$dest/licenses/$(basename "$(dirname "$(dirname "$pkg")")")/" \;
 fi
done
tar -cf - -C "$stage" NoteToEdit | gzip -1 > "$stage/NoteToEdit-linux-x64.tar.gz"
if [ -e dist/NoteToEdit ]; then mv dist/NoteToEdit "$stage/previous"; fi
mv "$dir" dist/NoteToEdit
mv "$stage/NoteToEdit-linux-x64.tar.gz" dist/
if [ ! -e "$stage/previous" ]; then rmdir "$stage"; fi
echo "Built dist/NoteToEdit-linux-x64.tar.gz"
