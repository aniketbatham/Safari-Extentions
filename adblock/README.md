# AdBlock by TEAM X — Safari Web Extension

A Safari Manifest V3 ad and tracker blocker by **TEAM X**, combining native `declarativeNetRequest` network blocking, YouTube player ad stripping + auto-skip, and cosmetic ad hiding.

## Features
- **Network Ad & Tracker Blocking:** Uses Safari's native `declarativeNetRequest` rulesets (`ads_ruleset` and `trackers_ruleset`) to block major ad servers, tracking pixels, and YouTube ad/ping endpoints before they load.
- **YouTube Ad Shield:** Strips `adPlacements`, `playerAds`, and `adSlots` from YouTube player JSON (`ytInitialPlayerResponse`, `fetch`, `JSON.parse`), hides ad containers, and fast-skips/mutes any video ad fallback.
- **Cosmetic Ad Hiding:** Collapses leftover ad slots (`ins.adsbygoogle`, `div-gpt-ad`, Taboola, Outbrain, ad iframes) across websites.
- **Per-Site Pause / Resume:** Pause or resume blocking on any domain in one click using dynamic `declarativeNetRequest` allowlist rules.

## Testing
```bash
node --test tests/adblock.test.mjs
```

## Building for Safari
```bash
./scripts/build-safari.sh
```
Then build with Xcode (`AdBlock by TEAM X.xcodeproj`) and enable **AdBlock by TEAM X** in **Safari > Settings > Extensions**.
