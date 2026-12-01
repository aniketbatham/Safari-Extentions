(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.TeamXAdBlockCore;
  if (!ext || !core) return;

  const STYLE_ID = 'teamx-spotify-adblock-style';
  const SPOTIFY_CSS = [
    '[data-testid="ad-slot-container"],',
    '[data-testid="in-app-ad"],',
    '[data-testid="context-item-info-ad"],',
    '[data-testid="billboard-ad"],',
    '[aria-label*="Advertisement"],',
    '.ad-slot,',
    'iframe[src*="doubleclick"],',
    'iframe[src*="googlesyndication"] {',
    '  display: none !important;',
    '}',
  ].join('\n');

  let active = true;
  let wasAdPlaying = false;
  let observer = null;
  let pollTimer = null;

  function reportBlocked(count) {
    if (!count || count <= 0) return;
    try {
      ext.runtime.sendMessage({ type: 'ADBLOCK_RECORD_BLOCK', count }, () => {
        void ext.runtime.lastError;
      });
    } catch {
      // Ignore
    }
  }

  function injectMainScript() {
    if (document.getElementById('teamx-spotify-main-loader')) return;
    try {
      const script = document.createElement('script');
      script.id = 'teamx-spotify-main-loader';
      script.src = ext.runtime.getURL('scripts/spotify-main.js');
      script.async = false;
      script.onload = () => script.remove();
      script.onerror = () => script.remove();
      (document.head || document.documentElement).appendChild(script);
    } catch {
      // Ignore if injection blocked
    }
  }

  function ensureStyle(isEnabled) {
    const existing = document.getElementById(STYLE_ID);
    if (!isEnabled) {
      if (existing) existing.remove();
      return;
    }
    if (!existing) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = SPOTIFY_CSS;
      (document.documentElement || document.head || document).appendChild(style);
    }
  }

  function detectSpotifyAdPlaying() {
    const title = (document.title || '').toLowerCase();
    if (title.startsWith('advertisement') || title.includes('spotify – advertisement') || title.includes('spotify - advertisement')) {
      return true;
    }
    if (document.querySelector('[data-testid="context-item-info-ad"], [data-testid="ad-slot-container"]')) {
      return true;
    }
    const nowPlaying = document.querySelector('[data-testid="now-playing-widget"]');
    if (nowPlaying) {
      const aria = (nowPlaying.getAttribute('aria-label') || '').toLowerCase();
      if (aria.includes('advertisement')) return true;
      if (nowPlaying.querySelector('a[href*="spotify.com/ad"], a[href*="adclick"]')) return true;
    }
    return false;
  }

  function checkAndSkipAd() {
    if (!active) return;
    const isAd = detectSpotifyAdPlaying();

    window.dispatchEvent(
      new CustomEvent('teamx-spotify-state', { detail: { enabled: active, adActive: isAd } })
    );

    if (isAd) {
      for (const media of document.querySelectorAll('audio, video')) {
        try {
          media.muted = true;
          if (Number.isFinite(media.duration) && media.duration > 0 && media.currentTime < media.duration - 0.15) {
            media.currentTime = media.duration;
          } else if (media.playbackRate < 16) {
            media.playbackRate = 16;
          }
        } catch {
          // Ignore
        }
      }
      if (!wasAdPlaying) {
        reportBlocked(1);
      }
    } else if (wasAdPlaying) {
      for (const media of document.querySelectorAll('audio, video')) {
        try {
          media.playbackRate = 1;
          media.muted = false;
        } catch {
          // Ignore
        }
      }
    }

    wasAdPlaying = isAd;
  }

  function startWatchers() {
    if (!observer && document.documentElement) {
      observer = new MutationObserver(() => {
        if (active) checkAndSkipAd();
      });
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
    if (!pollTimer) {
      pollTimer = setInterval(checkAndSkipAd, 350);
    }
  }

  function evaluateSettings(rawSettings) {
    const settings = core.normalizeSettings(rawSettings);
    const shouldEnable =
      core.shouldBlockOnPage(settings, location.hostname) && settings.blockSpotifyAds;
    active = shouldEnable;
    window.dispatchEvent(
      new CustomEvent('teamx-spotify-state', { detail: { enabled: shouldEnable, adActive: false } })
    );
    ensureStyle(shouldEnable);
    if (shouldEnable) {
      startWatchers();
      checkAndSkipAd();
    }
  }

  window.addEventListener('message', (event) => {
    if (
      event.source === window &&
      event.data &&
      event.data.source === 'teamx-adblock-spotify' &&
      event.data.type === 'SPOTIFY_AD_BLOCKED'
    ) {
      reportBlocked(Number(event.data.count) || 1);
    }
  });

  injectMainScript();
  ensureStyle(true);

  ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
    if (ext.runtime && ext.runtime.lastError) return;
    evaluateSettings(stored);
  });

  if (ext.storage && ext.storage.onChanged) {
    ext.storage.onChanged.addListener((_changes, area) => {
      if (area !== 'local') return;
      ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
        if (ext.runtime && ext.runtime.lastError) return;
        evaluateSettings(stored);
      });
    });
  }
})();
