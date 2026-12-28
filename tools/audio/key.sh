#!/bin/bash
# tools/audio/key.sh ask    a Mac window asks for the ElevenLabs key and puts it into the Keychain (service "panipat-elevenlabs"). It is never printed, never written into a file of the project.
# tools/audio/key.sh have   says yes or no
# tools/audio/key.sh run <command ...>   runs a command that finds the key in ELEVENLABS_API_KEY
N=${KEY_SERVICE:-panipat-elevenlabs}
case "$1" in
  ask) K=$(osascript -e 'text returned of (display dialog "ElevenLabs API key yahan paste karo (Cmd+V), phir Save dabao." & return & return & "Ye sirf is Mac ke Keychain mein rahegi." with title "GTA Panipat" default answer "" with hidden answer buttons {"Baad mein", "Save"} default button "Save" cancel button "Baad mein")' 2>/dev/null) || { echo "not given"; exit 1; }
    K=$(printf '%s' "$K" | tr -d '[:space:]'); case "$K" in ''|*[!A-Za-z0-9_-]*) echo "that does not look like a key"; exit 1;; esac
    printf 'add-generic-password -U -a panipat -s %s -w %s\n' "$N" "$K" | security -i >/dev/null 2>&1; exec "$0" have;;
  have) security find-generic-password -s "$N" >/dev/null 2>&1 && echo yes || { echo no; exit 1; };;
  run) shift; ELEVENLABS_API_KEY=$(security find-generic-password -s "$N" -w 2>/dev/null) || { echo "no key yet: tools/audio/key.sh ask"; exit 1; }; export ELEVENLABS_API_KEY; exec "$@";;
  *) sed -n '2,4p' "$0";;
esac
