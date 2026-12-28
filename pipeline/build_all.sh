#!/bin/bash
# Rebuilds all data after a change of roads, houses or lane widths, in the right order. Logs: data/work/log_*.txt. About 3 minutes.
cd "$(dirname "$0")/.." || exit 1; P=pipeline/.venv/bin/python; L=data/work
run() { $P pipeline/$1.py > $L/log_$1.txt 2>&1 || { echo "FAILED $1"; tail -5 $L/log_$1.txt; exit 1; }; echo "ok $1 $(date +%T)"; }
run build_roads; run build_landuse; run build_buildings; run build_roads; node pipeline/underpass.mjs || exit 1; node pipeline/mandi_road.mjs || exit 1; run vikas_place   # underpass: the railway underpasses beside the grain market. At the very end, when roads have changed: build_parking.mjs, check_lanes.mjs --build
run build_nature & A=$!; wait $A || exit 1
node pipeline/no_phones.mjs || exit 1; run build_lights; run check_roads; grep problems $L/log_check_roads.txt
