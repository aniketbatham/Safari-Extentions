// ==UserScript==
// @name         AdBlock by TEAM X (YouTube, Spotify & Web)
// @namespace    https://github.com/aniketbatham/Safari-Extentions
// @version      1.4.1
// @description  Stealth, fast ad & redirect blocker for YouTube, Spotify Web Player, and web pages with popunder/click-hijack shield and anti-adblock defusal.
// @author       TEAM X
// @match        https://*/*
// @match        http://*/*
// @run-at       document-start
// @grant        none
// @inject-into  page
// @updateURL    https://raw.githubusercontent.com/aniketbatham/Safari-Extentions/main/userscripts/teamx-adblock-yt-spotify.user.js
// @downloadURL  https://raw.githubusercontent.com/aniketbatham/Safari-Extentions/main/userscripts/teamx-adblock-yt-spotify.user.js
// ==/UserScript==

(function () {
  'use strict';

  // 0. Stealth anti-adblock surrogates
  const setFlag = (k, v) => {
    try {
      if (!Object.prototype.hasOwnProperty.call(window, k)) {
        Object.defineProperty(window, k, { configurable: true, enumerable: true, get: () => v, set: () => {} });
      }
    } catch {}
  };
  setFlag('canRunAds', true);
  setFlag('isAdBlockActive', false);
  setFlag('adBlockDetected', false);
  setFlag('noAdBlock', true);
  const noopDetector = {
    on(d, fn) { if (!d && typeof fn === 'function') setTimeout(() => { try { fn(); } catch {} }, 0); return this; },
    onDetected() { return this; },
    onNotDetected(fn) { if (typeof fn === 'function') setTimeout(() => { try { fn(); } catch {} }, 0); return this; },
    check() { return false; },
    emitEvent() { return this; },
    clearEvent() {},
    setOption() { return this; },
  };
  setFlag('blockAdBlock', noopDetector);
  setFlag('fuckAdBlock', noopDetector);

  // 0.5 Redirect, Popunder & Invisible-Overlay Shield
  const KNOWN_POPUNDER_HOSTS = [
    'popads.net', 'popcash.net', 'propellerads.com', 'monetag.com', 'exoclick.com',
    'realsrv.com', 'oclasrv.com', 'tsyndicate.com', 'magsrv.com', 'adsterra.com',
    'highperformanceformat.com', 'profitabledisplaycontent.com', 'clickadu.com',
    'hilltopads.net', 'admaven.com', 'onclkds.com', 'acint.net', 'adcash.com',
    'popmyads.com', 'ero-advertising.com', 'betteradsystem.com', 'trafficjunky.net',
    'juicyads.com', 'doubleclick.net', 'googlesyndication.com', 'googleadservices.com',
    'taboola.com', 'outbrain.com', 'revcontent.com', 'mgid.com', 'bidgear.com',
    'adskeeper.com', 'adskeeper.co.uk',
  ];
  const SAFE_AUTH_PAYMENT_HOSTS = [
    'accounts.google.com', 'appleid.apple.com', 'github.com', 'login.microsoftonline.com',
    'facebook.com', 'discord.com', 'checkout.stripe.com', 'paypal.com', 'razorpay.com', 'paytm.com',
  ];
  const hostMatches = (h, list) => {
    const clean = (h || '').toLowerCase();
    return list.some((d) => clean === d || clean.endsWith('.' + d));
  };
  const isSameSite = (a, b) => {
    if (!a || !b) return false;
    const ca = a.toLowerCase().replace(/^www\./, '');
    const cb = b.toLowerCase().replace(/^www\./, '');
    return ca === cb || ca.endsWith('.' + cb) || cb.endsWith('.' + ca);
  };
  const isKnownAdRedirectUrl = (raw) => {
    if (!raw || typeof raw !== 'string') return false;
    try {
      const parsed = new URL(raw, location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      return hostMatches(parsed.hostname, KNOWN_POPUNDER_HOSTS);
    } catch { return false; }
  };
  let lastExplicitLinkHost = '';
  let lastExplicitLinkTime = 0;
  const shouldBlockCrossOriginPopup = (raw) => {
    if (!raw || raw === 'about:blank') return true;
    try {
      const parsed = new URL(raw, location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      const targetHost = parsed.hostname.toLowerCase();
      if (isSameSite(targetHost, location.hostname)) return false;
      if (hostMatches(targetHost, SAFE_AUTH_PAYMENT_HOSTS)) return false;
      if (hostMatches(targetHost, KNOWN_POPUNDER_HOSTS)) return true;
      if (lastExplicitLinkHost && isSameSite(targetHost, lastExplicitLinkHost)) return false;
      return true;
    } catch { return false; }
  };
  const isInvisibleOverlay = (el) => {
    if (!el || el === document.documentElement || el === document.body) return false;
    try {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (rect.width < window.innerWidth * 0.6 || rect.height < window.innerHeight * 0.6) return false;
      if (el.tagName === 'A') {
        const href = el.getAttribute('href') || '';
        if (href && !isSameSite(new URL(href, location.href).hostname, location.hostname)) return true;
      }
      const z = parseInt(style.zIndex, 10) || 0;
      const opacity = parseFloat(style.opacity);
      const bg = style.backgroundColor || '';
      const isTransparent = opacity < 0.08 || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent';
      const noText = (el.textContent || '').trim().length === 0 && !el.querySelector('video, audio, input, button');
      return (style.position === 'fixed' || style.position === 'absolute') && z >= 999 && isTransparent && noText;
    } catch { return false; }
  };
  const guardPointer = (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (isInvisibleOverlay(target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      target.remove();
      return;
    }
    const anchor = target.closest('a[href]');
    if (anchor) {
      if (isInvisibleOverlay(anchor)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        anchor.remove();
        return;
      }
      try {
        const hrefUrl = new URL(anchor.href, location.href);
        if (isKnownAdRedirectUrl(hrefUrl.href)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          return;
        }
        lastExplicitLinkHost = hrefUrl.hostname;
        lastExplicitLinkTime = Date.now();
      } catch {}
    } else {
      lastExplicitLinkHost = '';
      lastExplicitLinkTime = 0;
    }
  };
  document.addEventListener('pointerdown', guardPointer, true);
  document.addEventListener('click', guardPointer, true);
  const origWindowOpen = window.open;
  if (typeof origWindowOpen === 'function') {
    window.open = function (url, target, features) {
      if (Date.now() - lastExplicitLinkTime > 1500) lastExplicitLinkHost = '';
      if (shouldBlockCrossOriginPopup(typeof url === 'string' ? url : '')) return null;
      return origWindowOpen.call(this, url, target, features);
    };
  }
  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (...args) {
    const href = this.href || '';
    if ((!this.isConnected && shouldBlockCrossOriginPopup(href)) || isKnownAdRedirectUrl(href)) return;
    return origAnchorClick.apply(this, args);
  };

  const host = (location.hostname || '').toLowerCase();
  const isYouTube = host === 'youtube.com' || host.endsWith('.youtube.com');
  const isSpotify = host === 'open.spotify.com';

  const GENERAL_CSS = [
    'ins.adsbygoogle,',
    'iframe[src*="doubleclick.net"],',
    'iframe[src*="googlesyndication.com"],',
    'iframe[src*="amazon-adsystem.com"],',
    'iframe[id^="google_ads_iframe"],',
    '[id^="div-gpt-ad"],',
    '[id^="taboola-"],',
    '.taboola-widget,',
    '.OUTBRAIN,',
    '[data-widget-id^="OUTBRAIN"],',
    'amp-ad,',
    'amp-sticky-ad,',
    'ad-slot,',
    '[data-ad-slot],',
    '[data-ad-unit],',
    '[data-google-query-id],',
    '[aria-label="Advertisement"],',
    '.fc-ab-root,',
    '#adblock-modal,',
    '.adblock-overlay,',
    'img[src*="_ads_banner"],',
    'img[src*="advertising_ads"],',
    'object[data*="_ads_banner"],',
    'embed[src*="_ads_banner"],',
    'object[type="application/x-shockwave-flash"][data*="ads"],',
    'embed[type="application/x-shockwave-flash"][src*="ads"] {',
    '  display: none !important;',
    '}',
  ].join('\n');

  function injectCss(id, cssText) {
    const attach = () => {
      try {
        if (document.getElementById(id)) return true;
        const target = document.head || document.documentElement;
        if (!target) return false;
        const style = document.createElement('style');
        style.id = id;
        style.textContent = cssText;
        target.appendChild(style);
        return true;
      } catch {
        return false;
      }
    };
    if (!attach()) {
      document.addEventListener('DOMContentLoaded', attach, { once: true });
      setTimeout(attach, 50);
    }
  }

  injectCss('teamx-us-cosmetic', GENERAL_CSS);

  // 2. YouTube Ad Blocker (event-driven + zero-idle CPU)
  if (isYouTube) {
    const YT_AD_KEYS = [
      'adPlacements',
      'playerAds',
      'adSlots',
      'adBreakHeartbeatParams',
      'adBreakParams',
      'instreamAdPlayerOverlayRenderer',
      'linearAdSequenceRenderer',
      'playerLegacyDesktopWatchAdsRenderer',
    ];

    function stripYtAds(obj, visited = new WeakSet()) {
      if (!obj || typeof obj !== 'object' || visited.has(obj)) return;
      visited.add(obj);
      if (Array.isArray(obj)) {
        for (let i = 0; i < obj.length; i++) stripYtAds(obj[i], visited);
        return;
      }
      for (const k of YT_AD_KEYS) {
        if (Object.prototype.hasOwnProperty.call(obj, k)) {
          const val = obj[k];
          if (Array.isArray(val)) { try { obj[k] = []; } catch {} }
          else { try { delete obj[k]; } catch {} }
        }
      }
      if (obj.playerResponse) stripYtAds(obj.playerResponse, visited);
      if (obj.response) stripYtAds(obj.response, visited);
    }

    for (const prop of ['ytInitialPlayerResponse', 'ytInitialData']) {
      let val = window[prop];
      if (val) stripYtAds(val);
      try {
        Object.defineProperty(window, prop, {
          configurable: true,
          enumerable: true,
          get() { return val; },
          set(next) { val = next; stripYtAds(val); },
        });
      } catch {}
    }

    const origFetch = window.fetch;
    if (typeof origFetch === 'function') {
      window.fetch = async function (...args) {
        const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
        if (url.includes('/youtubei/v1/player/ad_break')) {
          return new Response('{"adPlacements":[],"playerAds":[]}', { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        const res = await origFetch.apply(this, args);
        try {
          if (url.includes('/youtubei/v1/player') || url.includes('/youtubei/v1/next')) {
            const clone = res.clone();
            const txt = await clone.text();
            if (txt.length > 150 && (txt.includes('"adPlacements"') || txt.includes('"playerAds"') || txt.includes('"adSlots"'))) {
              const data = JSON.parse(txt);
              stripYtAds(data);
              return new Response(JSON.stringify(data), { status: res.status, statusText: res.statusText, headers: res.headers });
            }
          }
        } catch {}
        return res;
      };
    }

    const YT_CSS = [
      '#masthead-ad, #player-ads, ytd-ad-slot-renderer,',
      'ytd-rich-item-renderer:has(ytd-ad-slot-renderer),',
      'ytd-reel-video-renderer:has(ytd-ad-slot-renderer),',
      'ytd-promoted-video-renderer, ytd-compact-promoted-video-renderer,',
      'ytd-banner-promo-renderer, ytd-display-ad-renderer,',
      'ytd-enforcement-message-view-model, tp-yt-paper-dialog:has(ytd-enforcement-message-view-model),',
      '.ytp-ad-module, .ytp-ad-overlay-container, .ytp-ad-player-overlay-layout {',
      '  display: none !important;',
      '}',
    ].join('\n');
    injectCss('teamx-us-yt', YT_CSS);

    let wasAd = false;
    let preMuted = false;
    let fastTimer = null;
    let playerObs = null;

    const checkYt = () => {
      const enforcement = document.querySelector('ytd-enforcement-message-view-model');
      if (enforcement) {
        enforcement.closest('tp-yt-paper-dialog')?.remove();
        document.querySelectorAll('tp-yt-iron-overlay-backdrop').forEach((b) => b.remove());
      }
      const player = document.querySelector('.html5-video-player');
      if (player && !playerObs) {
        playerObs = new MutationObserver(checkYt);
        playerObs.observe(player, { attributes: true, attributeFilter: ['class'] });
      }
      const isAd = Boolean(
        player && (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting'))
      );
      const video = (player && player.querySelector('video')) || document.querySelector('video.html5-main-video');
      if (isAd && video) {
        if (!fastTimer) fastTimer = setInterval(checkYt, 110);
        if (!wasAd) preMuted = video.muted;
        video.muted = true;
        try { video.playbackRate = 16; } catch {}
        if (Number.isFinite(video.duration) && video.duration > 0.25) {
          try { video.currentTime = Math.max(0, video.duration - 0.05); } catch {}
        }
        const skipBtn = document.querySelector('.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, button[id^="skip-button"]');
        if (skipBtn) skipBtn.click();
      } else {
        if (fastTimer) { clearInterval(fastTimer); fastTimer = null; }
        if (wasAd && video) {
          try { video.playbackRate = 1; } catch {}
          video.muted = preMuted;
        }
      }
      wasAd = isAd;
    };

    const startRootObs = () => {
      if (!document.documentElement) return;
      let queued = false;
      new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => { queued = false; checkYt(); });
      }).observe(document.documentElement, { childList: true, subtree: true });
    };
    if (document.documentElement) startRootObs();
    else document.addEventListener('DOMContentLoaded', startRootObs, { once: true });
    window.addEventListener('yt-navigate-finish', () => {
      playerObs?.disconnect();
      playerObs = null;
      checkYt();
    });
  }

  // 3. Spotify Web Player Ad Blocker
  if (isSpotify) {
    const tracked = new Set();
    const OrigAudio = window.Audio;
    if (typeof OrigAudio === 'function') {
      window.Audio = function (...args) {
        const a = new OrigAudio(...args);
        tracked.add(a);
        return a;
      };
      window.Audio.prototype = OrigAudio.prototype;
    }
    const origPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      tracked.add(this);
      return origPlay.apply(this, args);
    };

    const origFetch = window.fetch;
    if (typeof origFetch === 'function') {
      window.fetch = async function (...args) {
        const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
        if (
          url.includes('spclient.wg.spotify.com/ads') ||
          url.includes('spclient.wg.spotify.com/ad-logic') ||
          url.includes('adevent.spotify.com') ||
          url.includes('ads-fa.spotify.com') ||
          url.includes('pixel.spotify.com')
        ) {
          return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
        }
        return origFetch.apply(this, args);
      };
    }

    injectCss(
      'teamx-us-spotify',
      '[data-testid="ad-slot-container"], [data-testid="in-app-ad"], [data-testid="context-item-info-ad"], [aria-label*="Advertisement"] { display: none !important; }'
    );

    let wasSpotifyAd = false;
    setInterval(() => {
      const title = (document.title || '').toLowerCase();
      const isAd =
        title.startsWith('advertisement') ||
        title.includes('spotify – advertisement') ||
        title.includes('spotify - advertisement') ||
        Boolean(document.querySelector('[data-testid="context-item-info-ad"]'));

      const mediaSet = new Set([...tracked, ...document.querySelectorAll('audio, video')]);
      if (isAd) {
        mediaSet.forEach((m) => {
          try {
            m.muted = true;
            if (Number.isFinite(m.duration) && m.duration > 0.2) m.currentTime = m.duration;
            else m.playbackRate = 16;
          } catch {}
        });
      } else if (wasSpotifyAd) {
        mediaSet.forEach((m) => {
          try { m.playbackRate = 1; m.muted = false; } catch {}
        });
      }
      wasSpotifyAd = isAd;
    }, 300);
  }
})();
