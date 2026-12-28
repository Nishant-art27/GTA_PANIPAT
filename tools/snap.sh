#!/bin/bash
# tools/snap.sh <session> [what]   Keeps the present state of web/, pipeline/ and the documents in data/work/snaps/ (copy-on-write, takes no room until files change). Take only YOUR files back out of it.
cd "$(dirname "$0")/.." || exit 1; [ -n "$1" ] || { echo "tools/snap.sh <session> [what]"; exit 1; }; D="data/work/snaps/$(date +%m%d_%H%M%S)_$(echo "$1" | tr -c 'A-Za-z0-9_\n' '_')"; mkdir -p "$D/pipeline"
cp -cR web "$D/web" && for f in pipeline/*; do [ "$(basename "$f")" = __pycache__ ] || cp -cR "$f" "$D/pipeline/"; done; cp -c *.md server.mjs "$D/"; mkdir -p "$D/tools"; cp -c tools/*.sh tools/*.mjs tools/*.py "$D/tools/"
echo "$(date '+%d %b %H:%M') $1: ${*:2} -> $D" | tee -a data/work/snaps/LOG.txt
