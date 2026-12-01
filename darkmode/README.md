# Dark Mode by TEAM X — Safari Web Extension

A lightweight, free Safari Web Extension that brings dark mode to light websites while skipping sites that already use a dark theme and keeping photos and videos natural.

## Features
- **Smart Dark Mode:** Inverts light pages into a dark charcoal canvas (`#0d0d0d`) while restoring `<img>`, `<video>`, `<canvas>`, and `<iframe>` elements.
- **Warm Dim Mode:** Softens bright pages without inverting colors.
- **Auto-Skip Dark Sites:** Inspects page `color-scheme` and background luminance so sites already in dark mode aren't double-inverted.
- **Per-Site Overrides:** Set any domain to **Auto**, **Force On**, or **Off** (or toggle quickly with `Cmd + Shift + L`).
- **Live Controls:** Adjust Brightness, Contrast, and Warmth (Sepia) directly from the toolbar popup.

## Project Structure
- `extension/manifest.json` — Manifest V3 extension definition
- `extension/shared/darkmode-core.js` — Decision engine, color luminance checks, and CSS builder
- `extension/content.js` — Page detection, style injection, and fullscreen handling
- `extension/background.js` — Keyboard shortcut (`Cmd + Shift + L`) handler
- `extension/popup/` — Native macOS-styled toolbar popup UI
- `extension/icons/` — Generated PNG icons (`16` to `512` px)
- `scripts/build-safari.sh` — Converts `extension/` into a macOS Xcode app via `xcrun safari-web-extension-converter`
- `tests/extension.test.mjs` — Unit and manifest verification tests

## Loading in Safari
1. Install **Xcode** (free from the Mac App Store) and open it once to complete setup.
2. Run the converter script:
   ```bash
   ./scripts/build-safari.sh
   ```
3. Open the generated Xcode project (`safari-app/Dark Mode by TEAM X/Dark Mode by TEAM X.xcodeproj`) and click **Run** (`Cmd + R`).
   - If you don't have a paid Apple Developer account, you can either sign it with your free Apple ID in Xcode (**Signing & Capabilities**) or enable **Safari > Settings > Advanced > Show features for web developers** and check **Develop > Allow Unsigned Extensions**.
4. Open **Safari > Settings > Extensions** and enable **Dark Mode by TEAM X**.

## Running Tests
```bash
node --test tests/extension.test.mjs
```
