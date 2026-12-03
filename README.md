# TEAM X Safari Extensions

Free, open-source extensions by **TEAM X**:
1. **AdBlock by TEAM X (`v1.2.0`)** — Blocks YouTube video/banner ads, Spotify Web Player (`open.spotify.com`) ads, trackers, and web ads, with custom domain blocking and automatic filter updates.
2. **Dark Mode by TEAM X (`v1.1.0`)** — Smart dark mode that skips already-dark websites and keeps photos/videos natural.
3. **SoundBoost by TEAM X (`v1.0.0`)** — Amplifies audio/video up to **600%** with anti-clipping limiter, Bass Boost, Voice Clarity, and Mono mode (`Cmd + Shift + B` in Userscripts).

---

## Choose Your Free Permanent Setup

### Option 1: Safari via **Userscripts** (Free, No Xcode, Stays Enabled Forever!)
Apple disables unsigned Safari `.app` extensions when you quit Safari unless signed by your own Apple ID. To avoid that completely **without Xcode**:
1. Install the free, open-source **Userscripts** extension from the **Mac App Store** and enable it in **Safari > Settings > Extensions** (set to **Always Allow on Every Website**).
2. Download [`TEAM-X-Userscripts.zip`](https://github.com/aniketbatham/Safari-Extentions/raw/main/releases/TEAM-X-Userscripts.zip) and double-click it to unzip `teamx-adblock-yt-spotify.user.js` and `teamx-darkmode.user.js`.
3. Click the **Userscripts** icon in Safari's toolbar → click **Open Save Location** (or check which folder it uses in Userscripts settings) → move both `.user.js` files into that folder.
4. They stay enabled permanently across Safari restarts and auto-update from GitHub!

---

### Option 2: Chrome / Brave / Arc / Edge / Orion (Free, No Xcode, Full Features)
1. Download or clone this repository.
2. Open `chrome://extensions` (or `arc://extensions` / `brave://extensions`).
3. Turn on **Developer mode** → click **Load unpacked** → select [`adblock/extension`](adblock/extension) and [`darkmode/extension`](darkmode/extension).
4. Both stay enabled permanently across restarts with zero warnings.

---

### Option 3: Full Native Safari Apps (Free with Xcode — Permanent on Your Mac)
If you have **Xcode** installed and signed in with your free Apple ID (**Xcode > Settings > Accounts**):
```bash
git clone https://github.com/aniketbatham/Safari-Extentions.git
cd Safari-Extentions
./install-on-my-mac.sh
```
This signs both apps with *your* Apple ID Personal Team and installs them to `/Applications` so they stay enabled permanently when Safari quits.

---

### Option 4: Quick Safari Try-Out (No Xcode, Resets on Quit)
1. Download [`TEAM-X-Safari-Extensions.zip`](https://github.com/aniketbatham/Safari-Extentions/raw/main/releases/TEAM-X-Safari-Extensions.zip) and unzip it.
2. Move both `.app` files into `/Applications` and run:
   ```bash
   xattr -cr /Applications/"AdBlock by TEAM X.app" /Applications/"Dark Mode by TEAM X.app"
   ```
3. Open both apps once, turn on **Develop > Allow Unsigned Extensions** in Safari, and enable both in **Safari > Settings > Extensions**.
