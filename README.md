# TEAM X Safari Extensions

Free, open-source macOS Safari extensions by **TEAM X**:
1. **AdBlock by TEAM X (`v1.2.0`)** — Blocks YouTube video/banner ads, Spotify Web Player (`open.spotify.com`) ads, trackers, and web ads, with custom domain blocking and automatic filter updates.
2. **Dark Mode by TEAM X** — Smart dark mode for Safari that skips already-dark websites and keeps photos/videos natural.

## Download & Install
1. Download [`TEAM-X-Safari-Extensions.zip`](https://github.com/aniketbatham/Safari-Extentions/raw/main/releases/TEAM-X-Safari-Extensions.zip) and unzip it.
2. Move `AdBlock by TEAM X.app` and `Dark Mode by TEAM X.app` into `/Applications`.
3. Clear macOS Gatekeeper quarantine (since these apps are community-built without a paid Apple Developer ID):
   ```bash
   xattr -cr /Applications/"AdBlock by TEAM X.app" /Applications/"Dark Mode by TEAM X.app"
   ```
   *(Or try opening each app once, then click **Open Anyway** in **System Settings > Privacy & Security**.)*
4. Open both apps once, then in **Safari**:
   - **Safari > Settings > Advanced** → check **Show features for web developers**
   - Menu bar **Develop > Allow Unsigned Extensions**
   - **Safari > Settings > Extensions** → enable both extensions and choose **Always Allow on Every Website**.

## Auto-Updating Filter Rules
AdBlock automatically checks [`updates/version.json`](updates/version.json) and [`updates/remote-rules.json`](updates/remote-rules.json) every 12 hours (or via the **Update** button in the popup).
