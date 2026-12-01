#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EXT_DIR="$ROOT_DIR/extension"
OUT_DIR="$ROOT_DIR/safari-app"

if ! xcrun --find safari-web-extension-converter >/dev/null 2>&1; then
  echo "Xcode is required to package a Safari Web Extension."
  exit 1
fi

rm -rf "$OUT_DIR"

echo "Converting Web Extension at $EXT_DIR..."
xcrun safari-web-extension-converter "$EXT_DIR" \
  --project-location "$OUT_DIR" \
  --app-name "AdBlock by TEAM X" \
  --macos-only \
  --no-open \
  --no-prompt \
  --force

echo ""
echo "Done! Xcode project created at: $OUT_DIR"
