#!/bin/bash
# tools/tour.sh spots.json outDir "query"   Headless Chrome on this Mac quits by itself after ~30 s (also with an empty page), so go in groups of 3 places per browser.
cd "$(dirname "$0")/.." || exit 1; mkdir -p "$2"; T=$(mktemp -d "$2/.parts.XXXX")
python3 - "$1" "$T" <<'P'
import json,sys
s=json.load(open(sys.argv[1]))
for i in range(0,len(s),3): json.dump(s[i:i+3],open(f'{sys.argv[2]}/{i:03d}.json','w'))
P
ls "$T"/*.json | xargs -P 2 -I{} node tools/shot.mjs - "$3" --tour {} --dir "$2" | grep -E '^[0-9A-Za-z_]+ [0-9]+ \||error:|warn:|late|failed|PAGE' | cut -c1-260; rm -r "$T"
