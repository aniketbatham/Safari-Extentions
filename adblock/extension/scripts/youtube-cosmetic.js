(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.TeamXAdBlockCore;
  if (!ext || !core) return;

  const STYLE_ID = 'teamx-yt-adblock-style';
  const YT_COSMETIC_CSS = [
    '#masthead-ad,',
    '#player-ads,',
    'ytd-ad-slot-renderer,',
    'ytd-rich-item-renderer:has(ytd-ad-slot-renderer),',
    'ytd-reel-video-renderer:has(ytd-ad-slot-renderer),',
    'ytd-promoted-video-renderer,',
    'ytd-compact-promoted-video-renderer,',
    'ytd-banner-promo-renderer,',
    'ytd-banner-promo-renderer-background,',
    'ytd-promoted-sparkles-web-renderer,',
    'ytd-promoted-sparkles-text-search-renderer,',
    'ytd-display-ad-renderer,',
    'ytd-companion-slot-renderer,',
    'ytd-action-companion-ad-renderer,',
    'ytd-in-feed-ad-layout-renderer,',
    'ytd-video-masthead-ad-v3-renderer,',
    'ytd-statement-banner-renderer,',
    'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"],',
    'ytm-promoted-sparkles-web-renderer,',
    'ytd-enforcement-message-view-model,',
    'tp-yt-paper-dialog:has(ytd-enforcement-message-view-model),',
    'yt-mealbar-promo-renderer,',
    'ytmusic-mealbar-promo-renderer,',
    'ytd-player-legacy-desktop-watch-ads-renderer,',
    '#companion,',
    '#secondary-inner > :has(ytd-ad-slot-renderer),',
    '#secondary-inner > :has(ad-badge-view-model),',
    '#secondary-inner > :has(yt-ad-badge-view-model),',
    '#secondary-inner > :has(feed-ad-metadata-view-model),',
    'ytd-item-section-renderer:has(ytd-ad-slot-renderer),',
    'ytd-rich-item-renderer:has(ad-badge-view-model),',
    'ytd-compact-video-renderer:has(ad-badge-view-model),',
    'ad-badge-view-model,',
    'yt-ad-badge-view-model,',
    'feed-ad-metadata-view-model,',
    '.ytd-merch-shelf-renderer,',
    '.ytp-ad-module,',
    '.ytp-ad-overlay-slot,',
    '.ytp-ad-overlay-container,',
    '.ytp-ad-message-container,',
    '.ytp-ad-image-overlay,',
    '.ytp-ad-player-overlay-layout,',
    '.ytp-ad-action-interstitial {',
    '  display: none !important;',
    '}',
    '.html5-video-player.ad-showing video.html5-main-video,',
    '.html5-video-player.ad-interrupting video.html5-main-video,',
    '.html5-video-player.ad-showing .html5-video-container,',
    '.html5-video-player.ad-interrupting .html5-video-container {',
    '  opacity: 0 !important;',
    '  visibility: hidden !important;',
    '}',
  ].join('\n');

  let active = true;
  let wasAdPlaying = false;
  let preAdMuted = false;
  let rootObserver = null;
  let playerObserver = null;
  let adFastTimer = null;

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

  function injectMainWorldScript() {
    if (document.getElementById('teamx-yt-main-loader')) return;
    try {
      const target = document.head || document.documentElement;
      if (!target) return;
      const script = document.createElement('script');
      script.id = 'teamx-yt-main-loader';
      script.src = ext.runtime.getURL('scripts/youtube-main.js');
      script.async = false;
      script.onload = () => script.remove();
      script.onerror = () => script.remove();
      target.appendChild(script);
    } catch {
      // Background scripting.executeScript also injects
    }
  }

  function syncMainWorld(isEnabled) {
    active = isEnabled;
    window.dispatchEvent(new CustomEvent('teamx-adblock-state', { detail: { enabled: isEnabled } }));
  }

  function ensureStyle(isEnabled) {
    const existing = document.getElementById(STYLE_ID);
    if (!isEnabled) {
      if (existing) existing.remove();
      return;
    }
    if (!existing) {
      const target = document.head || document.documentElement;
      if (!target) return;
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = YT_COSMETIC_CSS;
      target.appendChild(style);
    }
  }

  function clickElement(el) {
    if (!el) return false;
    try {
      el.click();
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
      return true;
    } catch {
      return false;
    }
  }

  function startAdFastLoop() {
    if (adFastTimer) return;
    adFastTimer = setInterval(checkPlayerAdState, 110);
  }

  function stopAdFastLoop() {
    if (adFastTimer) {
      clearInterval(adFastTimer);
      adFastTimer = null;
    }
  }

  function checkPlayerAdState() {
    if (!active) {
      stopAdFastLoop();
      return;
    }

    const enforcement = document.querySelector('ytd-enforcement-message-view-model');
    if (enforcement) {
      enforcement.closest('tp-yt-paper-dialog')?.remove();
      document.querySelectorAll('tp-yt-iron-overlay-backdrop').forEach((b) => b.remove());
      const v = document.querySelector('video');
      if (v && v.paused) v.play().catch(() => {});
    }

    const player = document.querySelector('.html5-video-player');
    attachPlayerObserver(player);

    const isAdPlaying = Boolean(
      player &&
        (player.classList.contains('ad-showing') ||
          player.classList.contains('ad-interrupting') ||
          document.querySelector('.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout'))
    );

    const video = (player && player.querySelector('video')) || document.querySelector('video.html5-main-video');

    if (isAdPlaying) {
      startAdFastLoop();
      if (!wasAdPlaying && video) {
        preAdMuted = video.muted;
        reportBlocked(1);
      }

      if (video) {
        video.muted = true;
        if (video.playbackRate < 16) {
          try { video.playbackRate = 16; } catch {}
        }
        if (Number.isFinite(video.duration) && video.duration > 0.25) {
          const target = Math.max(0, video.duration - 0.05);
          if (video.currentTime < target) {
            try { video.currentTime = target; } catch {}
          }
        }
      }

      const skipSelectors = [
        '.ytp-skip-ad-button',
        '.ytp-ad-skip-button',
        '.ytp-ad-skip-button-modern',
        '.ytp-skip-ad-button__text',
        '.ytp-ad-skip-button-slot button',
        'button[id^="skip-button"]',
        '.videoAdUiSkipButton',
      ];
      for (const selector of skipSelectors) {
        const btn = document.querySelector(selector);
        if (btn && clickElement(btn)) {
          reportBlocked(1);
          break;
        }
      }
    } else {
      stopAdFastLoop();
      if (wasAdPlaying && video) {
        try { video.playbackRate = 1; } catch {}
        video.muted = preAdMuted;
      }
    }

    wasAdPlaying = isAdPlaying;

    const overlayClose = document.querySelector('.ytp-ad-overlay-close-button');
    if (overlayClose && clickElement(overlayClose)) {
      reportBlocked(1);
    }
  }

  function attachPlayerObserver(player) {
    if (!player || playerObserver) return;
    playerObserver = new MutationObserver(() => {
      if (active) checkPlayerAdState();
    });
    playerObserver.observe(player, {
      attributes: true,
      attributeFilter: ['class'],
    });
  }

  function startRootObserver() {
    if (rootObserver || !document.documentElement) return;
    let scheduled = false;
    rootObserver = new MutationObserver(() => {
      if (!active || scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        checkPlayerAdState();
      });
    });
    rootObserver.observe(document.documentElement, { childList: true, subtree: true });
  }

  function evaluateSettings(rawSettings) {
    const settings = core.normalizeSettings(rawSettings);
    const shouldEnable =
      core.shouldBlockOnPage(settings, location.hostname) && settings.blockYouTubeAds;
    syncMainWorld(shouldEnable);
    ensureStyle(shouldEnable);
    if (shouldEnable) {
      startRootObserver();
      checkPlayerAdState();
    } else {
      stopAdFastLoop();
    }
  }

  window.addEventListener('message', (event) => {
    if (
      event.source === window &&
      event.data &&
      event.data.source === 'teamx-adblock-main' &&
      event.data.type === 'YT_AD_STRIPPED'
    ) {
      reportBlocked(Number(event.data.count) || 1);
    }
  });

  window.addEventListener('yt-navigate-start', () => {
    if (active) checkPlayerAdState();
  });

  window.addEventListener('yt-navigate-finish', () => {
    if (active) {
      playerObserver?.disconnect();
      playerObserver = null;
      ensureStyle(true);
      checkPlayerAdState();
    }
  });

  // React instantly on media/next-track transitions so pre-rolls don't flash before the 110ms loop
  document.addEventListener(
    'durationchange',
    (event) => {
      if (active && event.target instanceof HTMLVideoElement) checkPlayerAdState();
    },
    true
  );
  document.addEventListener(
    'play',
    (event) => {
      if (active && event.target instanceof HTMLVideoElement) checkPlayerAdState();
    },
    true
  );
  document.addEventListener(
    'click',
    (event) => {
      if (!active || !(event.target instanceof Element)) return;
      if (event.target.closest('.ytp-next-button, .ytp-prev-button, ytd-playlist-panel-video-renderer')) {
        setTimeout(checkPlayerAdState, 20);
        setTimeout(checkPlayerAdState, 80);
      }
    },
    true
  );

  injectMainWorldScript();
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
