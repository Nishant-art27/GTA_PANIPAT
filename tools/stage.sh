#!/bin/bash
# tools/stage.sh <folder> [live]   Finished work of one or more sessions goes live in one step, or not at all.
# <folder> holds the new files under the same paths as in the project (web/data/x.json, web/js/world/y.js, pipeline/z.py, data/work/a.pkl ...).
# 1. a complete copy of the live project is made and the new files are laid over it  2. the whole gate runs on the copy  3. with "live" all files are installed together: only when the gate is green
# and only when none of these files was changed in the live folder meanwhile. Every file is written beside its place first and then renamed.
# COPY=<path> uses that place for the copy and leaves it there for pictures (RIDE_ROOT=<path>/web node tools/shot.mjs ...). GATED=1 with COPY: the gate was green on exactly this copy before, it is not run again if nothing in it changed.
cd "$(dirname "$0")/.." || exit 1; R=$PWD; N=$(cd "$1" 2>/dev/null && pwd) || { echo "folder with the new files is missing"; exit 1; }; t0=$(date +%s)
FILES=$(cd "$N" && find web pipeline data/work tools ARCHITECTURE.md README.md server.mjs -type f ! -name '.*' ! -path '*/__pycache__/*' ! -path '*/.venv/*' 2>/dev/null | sort); [ -n "$FILES" ] || { echo "no files under web/, pipeline/, data/work/ or tools/ in $N"; exit 1; }
echo "$FILES" | grep -qx "web/data/edits.json" && { echo "STOP: web/data/edits.json belongs to the owner"; exit 1; }
live() { echo "$FILES" | while read -r f; do [ -e "$R/$f" ] && shasum < "$R/$f" || echo none; done | shasum; }; was=$(live)
mark() { (cd "$1" && find web pipeline -type f ! -path '*/__pycache__/*' ! -path '*/.venv/*' -exec stat -f '%N %z %m' {} + | sort | shasum | cut -c1-40); }
if [ -n "$COPY" ]; then T=$COPY; else T=$(mktemp -d "$R/data/work/trial_stage.XXXXXX") || exit 1; trap 'rm -rf "$T"' EXIT; fi
if [ -n "$GATED" ] && [ -n "$COPY" ] && [ "$(cat "$T/.gate_green" 2>/dev/null)" = "$(mark "$T")" ]; then echo "gate was green on this copy, unchanged since"; ok=0
else
  if [ -n "$COPY" ] && [ -e "$T" ] && [ ! -e "$T/.stage" ]; then echo "STOP: $T exists and was not made by stage.sh"; exit 1; fi
  [ -n "$COPY" ] && rm -rf "$T"; mkdir -p "$T/pipeline" "$T/data/work" "$T/tools"; touch "$T/.stage"
  ln -s "$R/data/raw" "$T/data/raw"; [ -e data/base ] && ln -s "$R/data/base" "$T/data/base"; for f in pipeline/*; do case "$f" in */__pycache__) ;; *) cp -cR "$f" "$T/pipeline/";; esac; done; ln -s "$R/pipeline/.venv" "$T/pipeline/.venv"
  for f in lane_gaps.json road_area.pkl road_struct.pkl; do [ -e "data/work/$f" ] && cp -c "data/work/$f" "$T/data/work/"; done; cp -cR web "$T/web"; cp -c server.mjs ./*.md "$T/"; cp -c tools/*.sh tools/*.mjs tools/*.py "$T/tools/" 2>/dev/null
  [ -e tools/node_modules ] && ln -s "$R/tools/node_modules" "$T/tools/node_modules"; [ -e node_modules ] && ln -s "$R/node_modules" "$T/node_modules"; mkdir -p tools/.locks; ln -s "$R/tools/.locks" "$T/tools/.locks"
  echo "$FILES" | while read -r f; do mkdir -p "$T/$(dirname "$f")"; if [ -e "$f" ]; then cmp -s "$f" "$N/$f" && { echo "same     $f"; continue; }; case "$f" in *.js|*.py|*.mjs|*.sh|*.md|*.css|*.html) echo "changes  $f  $(diff "$f" "$N/$f" | grep -c '^>') lines new, $(diff "$f" "$N/$f" | grep -c '^<') lines gone";; *) echo "changes  $f  $(stat -f %z "$f") -> $(stat -f %z "$N/$f") bytes";; esac; else echo "new      $f"; fi; cp -c "$N/$f" "$T/$f" 2>/dev/null || cp "$N/$f" "$T/$f"; done
  echo "copy ready after $(($(date +%s)-t0)) s: $T"; (cd "$T" && tools/gate.sh); ok=$?; [ $ok = 0 ] && mark "$T" > "$T/.gate_green"
fi
if [ "$2" = live ]; then
  [ $ok = 0 ] || { echo "NOT INSTALLED: the gate is not green"; exit 1; }; [ "$was" = "$(live)" ] || { echo "NOT INSTALLED: somebody changed one of these files in the live folder meanwhile, compare and run it again"; exit 1; }
  echo "$FILES" | while read -r f; do mkdir -p "$(dirname "$f")"; cp "$N/$f" "$f.stage_tmp" || { echo "WRITE FAILED $f"; exit 1; }; done || { echo "$FILES" | while read -r f; do rm -f "$f.stage_tmp"; done; echo "NOT INSTALLED: could not write"; exit 1; }
  echo "$FILES" | while read -r f; do [ -x "$f" ] && chmod +x "$f.stage_tmp"; mv "$f.stage_tmp" "$f"; done; echo "INSTALLED $(date +%H:%M): $(echo "$FILES" | wc -l | tr -d ' ') files"
fi
echo "whole run $(($(date +%s)-t0)) s"; exit $ok
