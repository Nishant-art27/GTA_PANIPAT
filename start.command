#!/bin/bash
# Double-click me. Starts the ride and opens it in your browser. Close this window to stop.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
command -v node >/dev/null || { echo "Node.js nahi mila. https://nodejs.org se install karein."; read -r; exit 1; }
node server.mjs 8420 | while read -r line; do echo "$line"; url=$(echo "$line" | grep -o 'http://[^ ]*'); [ -n "$url" ] && open "$url"; done
