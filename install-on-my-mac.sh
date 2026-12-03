#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if ! xcrun --find safari-web-extension-converter >/dev/null 2>&1; then
  echo "Xcode is required for this installer."
  echo "If you don't want to install Xcode, use the free Userscripts method in README.md instead!"
  exit 1
fi

TEAM_ID="$(defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier 2>/dev/null | grep -oE 'teamID = [A-Z0-9]+' | head -n 1 | awk '{print $3}' || true)"

if [ -z "$TEAM_ID" ]; then
  echo "No Apple ID Personal Team found in Xcode."
  echo "1. Open Xcode > Settings (Cmd+,) > Accounts"
  echo "2. Click '+' > Apple Account and sign in with your free Apple ID"
  echo "3. Re-run: ./install-on-my-mac.sh"
  exit 1
fi

echo "Found Personal Team ID: $TEAM_ID"
PREFIX="com.teamx.user.$(echo "$TEAM_ID" | tr '[:upper:]' '[:lower:]')."

build_and_install() {
  local sub="$1"
  local app_name="$2"
  local dir="$ROOT_DIR/$sub"

  (
    cd "$dir"
    ./scripts/build-safari.sh
    cd "safari-app/$app_name"
    sed -i '' "s/com\.yourCompany\./$PREFIX/g" "$app_name.xcodeproj/project.xcproj" "$app_name/ViewController.swift"
    xcodebuild -project "$app_name.xcodeproj" -scheme "$app_name" -configuration Release -derivedDataPath ../build DEVELOPMENT_TEAM="$TEAM_ID" CODE_SIGN_STYLE=Automatic -allowProvisioningUpdates build | tail -n 8
    rm -rf "/Applications/$app_name.app"
    cp -R "../build/Build/Products/Release/$app_name.app" "/Applications/$app_name.app"
  )
  echo "Installed /Applications/$app_name.app"
}

build_and_install "adblock" "AdBlock by TEAM X"
build_and_install "darkmode" "Dark Mode by TEAM X"
build_and_install "soundboost" "SoundBoost by TEAM X"

echo ""
echo "Done! Both apps are signed with your Apple ID and installed in /Applications."
echo "Open them once, then enable them in Safari > Settings > Extensions (they will stay enabled permanently!)."
