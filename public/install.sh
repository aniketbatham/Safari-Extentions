#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-https://github.com/aniketbatham/Safari-Extentions/raw/main}"
DEST_DIR="$HOME/Documents/TEAM-X-Userscripts"

mkdir -p "$DEST_DIR"

echo "Downloading TEAM X Userscripts to $DEST_DIR..."
curl -fsSL "$BASE_URL/userscripts/teamx-adblock-yt-spotify.user.js" -o "$DEST_DIR/teamx-adblock-yt-spotify.user.js"
curl -fsSL "$BASE_URL/userscripts/teamx-darkmode.user.js" -o "$DEST_DIR/teamx-darkmode.user.js"
curl -fsSL "$BASE_URL/userscripts/teamx-soundboost.user.js" -o "$DEST_DIR/teamx-soundboost.user.js"

echo ""
echo "Saved:"
echo "  - $DEST_DIR/teamx-adblock-yt-spotify.user.js"
echo "  - $DEST_DIR/teamx-darkmode.user.js"
echo "  - $DEST_DIR/teamx-soundboost.user.js"
echo ""
echo "Next steps in Safari:"
echo "  1. Install 'Userscripts' (free from the Mac App Store) if you haven't already."
echo "  2. Open Userscripts in Applications -> click 'Change Save Location' -> select:"
echo "     $DEST_DIR"
echo "  3. Enable Userscripts in Safari > Settings > Extensions (Always Allow on Every Website)."

open "$DEST_DIR" 2>/dev/null || true
if [ -d "/Applications/Userscripts.app" ]; then
  open -a "/Applications/Userscripts.app" 2>/dev/null || true
fi
