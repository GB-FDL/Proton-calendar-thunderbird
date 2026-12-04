#!/bin/sh
# Builds the installable add-on package into dist/.
set -e
cd "$(dirname "$0")"
version=$(sed -n 's/.*"version": *"\([^"]*\)".*/\1/p' src/manifest.json)
out="dist/proton-calendar-thunderbird-$version.xpi"
mkdir -p dist
rm -f "$out"
(cd src && zip -q -X "../$out" manifest.json background.js mime.js content.js icon.svg)
echo "Built $out"
