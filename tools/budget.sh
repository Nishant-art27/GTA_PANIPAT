#!/bin/bash
# tools/budget.sh [day|night] [session]   Frame time, draw calls and triangles at the same five heavy places for everybody, in one browser that runs alone (--bench), about 40 s. Limits: 11 ms, 900 draws, 3.5 M triangles at 1280x720.
# The frame time is "row" (tools/frame_time.js): 40 frames one after the other, one wait for the graphics chip at the end, the best of five rows. "single" is the method until 24 Dec 2026, 17:45 (a wait after every frame); the chip clocks down
# in the pauses, so it reads up to three times too high and is only there to compare with the old lines. "shown" = pictures per second that reach a 60 Hz screen, and the longest pause.
# Each result is added to data/work/board/budget.txt. RIDE_ROOT=<web folder> measures a copy. Two versions: compare draws and triangles, or run them directly one after the other.
cd "$(dirname "$0")/.." || exit 1; W=${1:-day}
SPOTS='[["vikas_start",-112.2,3827.6,97],["gohana_mod",390.9,1303,167],["flyover_top",273.3,940.7,161,8.4],["bazaar",-198.5,-492.8,277],["anaj_mandi",268,2655,340]]'
R=$(CHROME=${CHROME-testing} node tools/shot.mjs - "time=$W" --wait 300 --bench --eval "window.__spots=$SPOTS; $(cat tools/frame_time.js)"); L=$(uptime | sed 's/.*averages*: //; s/ .*//')
P=$(echo "$R" | sed -n 's/.*"ROWS \(.*\) ;".*/\1/p' | sed 's/ ; /\n/g')
if [ -z "$P" ]; then echo "no result"; echo "$R" | tail -c 700; exit 1; fi
echo "$P" | awk '{printf "%-12s row %5s ms (script %s, worst row %s) | single %5s ms | shown %s per s, longest pause %s ms | %4d draws %5.2f M%s\n", $1, $2, $3, $4, $5, $6, $7, $8, $9, ($10 == "-" ? "" : "  TILES LATE")}'
echo "$(date '+%d %b %H:%M') ${2:-}${RIDE_ROOT:+ (copy)} $W load $L$(echo "$P" | awk '{printf " | %s row %s ms (single %s) %d %.2f M, %s/s", $1, $2, $5, $8, $9, $6}')" >> data/work/board/budget.txt
echo "$R" | grep -E 'late|PAGE|failed|BROWSER'
awk -v l="$L" 'BEGIN {if (l > 12) print "The Mac is busy now (load " l "): row can still be too high. Measure again when the load is under 12, or trust only draws and triangles."}'
exit 0
