#!/bin/bash
# rec.sh <name> <query with rec=..> <web root>   one recording: numbers + picture
H=$(cd "$(dirname "$0")" && pwd); cd "$H/../.." || exit 1; OUT=${OUT:-$(mktemp -d)}
OUT=$OUT RIDE_ROOT=$3 CHROME=testing data/work/player/tests/film.sh "rec_$1" "$2" data/work/team/main/tests/sound_rec.js --w 640 --h 400 > $OUT/rec_$1.txt 2>&1; pipeline/.venv/bin/python tools/sound/wav.py $OUT/rec_$1.json $OUT/rec_$1 | cut -c1-500
