#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXT_DIR="$ROOT_DIR/extension"
OUT_DIR="$ROOT_DIR/safari-app"

if ! xcrun --find safari-web-extension-converter >/dev/null 2>&1; then
  if [ -d "/Applications/Xcode.app/Contents/Developer" ]; then
    echo "Xcode is installed, but xcode-select is not pointing to it."
    echo "Run: sudo xcode-select -s /Applications/Xcode.app/Contents/Developer"
  else
    echo "Xcode is required to package a Safari Web Extension."
    echo "1. Install Xcode (free) from the Mac App Store."
    echo "2. Open Xcode once to finish installing components."
    echo "3. Re-run this script: ./scripts/build-safari.sh"
  fi
  exit 1
fi

rm -rf "$OUT_DIR"

echo "Converting Web Extension at $EXT_DIR..."
xcrun safari-web-extension-converter "$EXT_DIR" \
  --project-location "$OUT_DIR" \
  --app-name "Dark Mode by TEAM X" \
  --macos-only \
  --no-open \
  --no-prompt \
  --force

echo ""
echo "Done! Xcode project created at: $OUT_DIR"
echo "Next:"
echo "  1. Open $OUT_DIR/Dark Mode by TEAM X/Dark Mode by TEAM X.xcodeproj in Xcode"
echo "  2. Select your Mac target and press Run (Cmd+R)"
echo "  3. Enable 'Dark Mode by TEAM X' in Safari > Settings > Extensions"
