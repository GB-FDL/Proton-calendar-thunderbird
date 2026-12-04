#!/bin/sh
# Builds the installable add-on package into dist/.
set -e
cd "$(dirname "$0")"
version=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' src/manifest.json)
out="dist/proton-calendar-thunderbird-$version.xpi"
mkdir -p dist
rm -f "$out"
cp LICENSE src/LICENSE
(cd src && zip -q -r -X "../$out" manifest.json background.js mime.js content.js icon.svg _locales LICENSE)
rm -f src/LICENSE
echo "Built $out"
