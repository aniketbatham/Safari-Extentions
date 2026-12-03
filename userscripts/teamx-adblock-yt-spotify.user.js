// ==UserScript==
// @name         AdBlock by TEAM X (YouTube, Spotify & Web)
// @namespace    https://github.com/aniketbatham/Safari-Extentions
// @version      1.7.0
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

  // 0.2 Privacy Opt-out Signals (GPC + DNT) & Beacon/Fingerprint Shields
  try { Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { configurable: true, enumerable: true, get: () => true }); } catch {}
  try { Object.defineProperty(Navigator.prototype, 'doNotTrack', { configurable: true, enumerable: true, get: () => '1' }); } catch {}
  const TRACKER_BEACON_HOSTS = [
    'google-analytics.com', 'analytics.google.com', 'googletagmanager.com', 'facebook.com',
    'clarity.ms', 'hotjar.com', 'hotjar.io', 'scorecardresearch.com', 'quantserve.com',
    'mixpanel.com', 'mxpnl.com', 'amplitude.com', 'segment.io', 'segment.com', 'sentry.io',
    'datadoghq.com', 'browser-intake-datadoghq.com', 'nr-data.net', 'posthog.com',
    'cloudflareinsights.com', 'tiktok.com', 'byteoversea.com', 'reddit.com', 'redditmedia.com',
    'pinimg.com', 'snapchat.com', 'ads-twitter.com', 'linkedin.com', 'mc.yandex.ru', 'amazon-adsystem.com',
  ];
  const fpSeed = ((Math.random() * 1e6) | 0) + 1;
  const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
  if (typeof origGetImageData === 'function') {
    CanvasRenderingContext2D.prototype.getImageData = function (sx, sy, sw, sh, settings) {
      const img = origGetImageData.call(this, sx, sy, sw, sh, settings);
      try {
        const d = img.data;
        if (d && d.length >= 16) {
          for (let i = 0; i < d.length; i += Math.max(4, ((d.length / 16) | 0) * 4)) {
            if (d[i + 3] > 0) { d[i] = d[i] > 0 ? d[i] - 1 : 1; break; }
          }
        }
      } catch {}
      return img;
    };
  }
  const origToDataURL = HTMLCanvasElement.prototype.toDataURL;
  if (typeof origToDataURL === 'function') {
    HTMLCanvasElement.prototype.toDataURL = function (...args) {
      try {
        if (this.width >= 16 && this.height >= 16) {
          const ctx = this.getContext('2d');
          if (ctx) {
            const px = origGetImageData.call(ctx, 0, 0, 1, 1);
            if (px.data[3] > 0) { px.data[0] = px.data[0] > 0 ? px.data[0] - 1 : 1; ctx.putImageData(px, 0, 0); }
          }
        }
      } catch {}
      return origToDataURL.apply(this, args);
    };
  }
  const farbledAudioBuffers = new WeakSet();
  const origGetChannelData = AudioBuffer.prototype.getChannelData;
  if (typeof origGetChannelData === 'function') {
    AudioBuffer.prototype.getChannelData = function (channel) {
      const data = origGetChannelData.call(this, channel);
      try {
        if (!farbledAudioBuffers.has(this) && data && data.length > 0) {
          let hasNonZero = false;
          const step = Math.max(1, (data.length / 32) | 0);
          for (let i = 0; i < data.length; i += step) {
            if (data[i] !== 0) { hasNonZero = true; break; }
          }
          if (hasNonZero) {
            const delta = ((fpSeed % 7) + 1) * 1e-6;
            data[0] += delta;
            if (data.length > 4) data[data.length >> 1] -= delta;
            farbledAudioBuffers.add(this);
          }
        }
      } catch {}
      return data;
    };
  }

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
  const origSendBeacon = navigator.sendBeacon;
  if (typeof origSendBeacon === 'function') {
    Navigator.prototype.sendBeacon = function (url, data) {
      if (typeof url === 'string') {
        try {
          const h = new URL(url, location.href).hostname.toLowerCase();
          if (hostMatches(h, KNOWN_POPUNDER_HOSTS) || hostMatches(h, TRACKER_BEACON_HOSTS)) return false;
        } catch {}
      }
      return origSendBeacon.call(this, url, data);
    };
  }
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
  const isSafeAuthOrPaymentUrl = (raw) => {
    if (!raw || typeof raw !== 'string') return false;
    try {
      const parsed = new URL(raw, location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      return hostMatches(parsed.hostname, SAFE_AUTH_PAYMENT_HOSTS);
    } catch { return false; }
  };
  let lastExplicitLinkHost = '';
  let lastExplicitLinkTime = 0;
  let lastTrustedGestureTime = 0;
  let gestureConsumed = true;
  let lastGestureInteractive = false;
  let lastOpenedPopup = null;
  let lastOpenedPopupAt = 0;
  const hasFreshTrustedGesture = (maxAgeMs = 450) =>
    !gestureConsumed && lastGestureInteractive && (Date.now() - lastTrustedGestureTime <= maxAgeMs);
  const shouldAllowWindowOpen = (raw) => {
    if (isKnownAdRedirectUrl(raw)) return false;
    const cleanUrl = typeof raw === 'string' ? raw.trim() : '';
    const authOrPayment = isSafeAuthOrPaymentUrl(cleanUrl);
    if (authOrPayment && Date.now() - lastTrustedGestureTime <= 2500 && lastGestureInteractive) return true;
    if (!hasFreshTrustedGesture(450)) return false;
    if (!cleanUrl || cleanUrl === 'about:blank') return true;
    try {
      const parsed = new URL(cleanUrl, location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return parsed.protocol === 'blob:' || parsed.protocol === 'data:';
      }
      const targetHost = parsed.hostname.toLowerCase();
      if (isSameSite(targetHost, location.hostname)) return true;
      if (authOrPayment) return true;
      if (lastExplicitLinkHost && isSameSite(targetHost, lastExplicitLinkHost)) return true;
      return false;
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
  const guardPointerDown = (event) => {
    if (!event.isTrusted) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (isInvisibleOverlay(target)) {
      event.preventDefault(); event.stopImmediatePropagation(); target.remove(); return;
    }
    const anchor = target.closest('a[href]');
    if (anchor && isInvisibleOverlay(anchor)) {
      event.preventDefault(); event.stopImmediatePropagation(); anchor.remove();
    }
  };
  const guardClick = (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest('a[href]');
    if (!event.isTrusted) {
      if (anchor) {
        const href = anchor.href || '';
        const isDownload = anchor.hasAttribute('download') || href.startsWith('blob:') || href.startsWith('data:');
        if (isKnownAdRedirectUrl(href) || anchor.target === '_blank' || (!isDownload && !hasFreshTrustedGesture(450))) {
          event.preventDefault(); event.stopImmediatePropagation();
        }
      }
      return;
    }
    if (isInvisibleOverlay(target) || (anchor && isInvisibleOverlay(anchor))) {
      event.preventDefault(); event.stopImmediatePropagation();
      (anchor && isInvisibleOverlay(anchor) ? anchor : target).remove();
      lastTrustedGestureTime = 0; gestureConsumed = true; lastGestureInteractive = false;
      return;
    }
    if (anchor) {
      try {
        const hrefUrl = new URL(anchor.href, location.href);
        if (isKnownAdRedirectUrl(hrefUrl.href)) {
          event.preventDefault(); event.stopImmediatePropagation();
          lastTrustedGestureTime = 0; gestureConsumed = true; lastGestureInteractive = false;
          return;
        }
        const rawHref = (anchor.getAttribute('href') || '').trim();
        const isBtnAnchor = rawHref === '#' || rawHref === '' || rawHref.startsWith('javascript:');
        lastExplicitLinkHost = isBtnAnchor ? '' : hrefUrl.hostname;
        lastExplicitLinkTime = Date.now();
      } catch {}
    } else {
      lastExplicitLinkHost = ''; lastExplicitLinkTime = 0;
    }
    lastTrustedGestureTime = Date.now();
    gestureConsumed = false;
    lastGestureInteractive = Boolean(target.closest('a[href], button, [role="button"], input[type="button"], input[type="submit"], input[type="image"], summary, label'));
  };
  const guardKeyDown = (event) => {
    if (!event.isTrusted || (event.key !== 'Enter' && event.key !== ' ')) return;
    lastTrustedGestureTime = Date.now();
    gestureConsumed = false;
    lastGestureInteractive = event.target instanceof Element && Boolean(event.target.closest('a[href], button, [role="button"], input[type="button"], input[type="submit"], summary'));
  };
  document.addEventListener('pointerdown', guardPointerDown, true);
  document.addEventListener('click', guardClick, true);
  document.addEventListener('keydown', guardKeyDown, true);
  const origWindowOpen = window.open;
  if (typeof origWindowOpen === 'function') {
    window.open = function (url, target, features) {
      if (Date.now() - lastExplicitLinkTime > 1500) lastExplicitLinkHost = '';
      if (!shouldAllowWindowOpen(typeof url === 'string' ? url : '')) return null;
      gestureConsumed = true;
      const win = origWindowOpen.call(this, url, target, features);
      if (win) {
        lastOpenedPopup = win; lastOpenedPopupAt = Date.now();
        try {
          const origBlur = win.blur;
          Object.defineProperty(win, 'blur', {
            configurable: true,
            value: function (...bArgs) {
              if (Date.now() - lastOpenedPopupAt < 1500) {
                try { if (!win.closed) win.close(); } catch {}
                lastOpenedPopup = null;
                return;
              }
              if (typeof origBlur === 'function') return origBlur.apply(this, bArgs);
            },
          });
        } catch {}
      }
      return win;
    };
  }
  const origWindowFocus = window.focus;
  if (typeof origWindowFocus === 'function') {
    window.focus = function (...args) {
      if (lastOpenedPopup && Date.now() - lastOpenedPopupAt < 1500) {
        try { if (!lastOpenedPopup.closed) lastOpenedPopup.close(); } catch {}
        lastOpenedPopup = null;
      }
      return origWindowFocus.apply(this, args);
    };
  }
  const isAllowedAnchorProgrammaticClick = (anchor) => {
    const href = anchor.href || '';
    if (isKnownAdRedirectUrl(href) || !hasFreshTrustedGesture(500)) return false;
    if (anchor.hasAttribute('download') || href.startsWith('blob:') || href.startsWith('data:')) return true;
    if (!anchor.target || anchor.target === '_self') {
      try { return isSameSite(new URL(href, location.href).hostname, location.hostname); } catch { return false; }
    }
    return false;
  };
  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (...args) {
    if (!isAllowedAnchorProgrammaticClick(this)) return;
    gestureConsumed = true;
    return origAnchorClick.apply(this, args);
  };
  const origDispatchEvent = EventTarget.prototype.dispatchEvent;
  if (typeof origDispatchEvent === 'function') {
    EventTarget.prototype.dispatchEvent = function (event) {
      if (event && event.type === 'click' && this instanceof HTMLAnchorElement) {
        if (!isAllowedAnchorProgrammaticClick(this)) return false;
        gestureConsumed = true;
      }
      return origDispatchEvent.call(this, event);
    };
  }

  const host = (location.hostname || '').toLowerCase();
  const isYouTube = host === 'youtube.com' || host.endsWith('.youtube.com');
  const isSpotify = host === 'open.spotify.com';

  const GENERAL_CSS = [
    'ins.adsbygoogle,',
    '.adsbygoogle,',
    'iframe[src*="doubleclick.net"],',
    'iframe[src*="googlesyndication.com"],',
    'iframe[src*="amazon-adsystem.com"],',
    '[id^="google_ads_iframe"],',
    '[id^="div-gpt-ad"],',
    '.dfp-ad,',
    '.dfp-slot,',
    '.gpt-ad,',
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
    '.video-ad-container,',
    '.player-ad-wrapper,',
    '.ad-video-slot,',
    '.ima-ad-container,',
    '[data-ad-type="video"],',
    '.interstitial-ad,',
    '.fullscreen-ad,',
    '.ad-overlay,',
    '.popup-ad,',
    '.modal-ad,',
    '[data-ad-type="interstitial"],',
    '.sticky-ad-container,',
    '.anchor-ad,',
    '.sticky-footer-ad,',
    '.bottom-ad-unit,',
    '[data-ad-type="anchor"],',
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
  if (
    host === 'adblock.turtlecute.org' ||
    host.endsWith('.turtlecute.org') ||
    host === 'd3ward.github.io' ||
    host === 'adelajdo.com' ||
    host.endsWith('.adelajdo.com') ||
    host === 'adblockbench.com' ||
    host.endsWith('.adblockbench.com')
  ) {
    injectCss(
      'teamx-us-turtlecute',
      [
        '.adbox.banner_ads.adsbox, .pub_300x250, .pub_300x250m, .pub_728x90,',
        '.adsbox, .adsense, .ad-banner, .banner-ad, .banner_ads, .banner_ad, .ad_banner,',
        '.ad-placement, .sponsored_ad, .affiliate-ad, .partner-links, .sponsored-links, [data-ad-type="affiliate"],',
        '.textads, .text-ad, .textAd, .text_ad, .text_ads, .text-ads, .text-ad-links,',
        '.ad-slot, .ad-container, .ad-unit, .ad-placeholder, .advertisement,',
        '.sponsored, .sponsored-content, .promoted, .native-ad, .nativeAd, .native_ad,',
        '.sponsored-post, .sticky-ad, .stickyAd, .sticky_ads, .banner-ads, .ad-zone, .ad-space {',
        '  display: none !important;',
        '}',
      ].join('\n')
    );
  }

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

    const YT_SKIP_KEYS = new Set([
      'streamingData', 'formats', 'adaptiveFormats', 'thumbnails', 'thumbnail',
      'runs', 'storyboards', 'captions', 'videoDetails', 'microformat', 'heatmap',
      'colorInfo', 'playbackTracking', 'trackingParams',
    ]);
    const ytStripped = new WeakSet();

    function stripYtAds(obj, visited = new WeakSet(), depth = 0) {
      if (!obj || typeof obj !== 'object' || depth > 14 || visited.has(obj) || ytStripped.has(obj)) return;
      visited.add(obj);
      if (Array.isArray(obj)) {
        for (let i = 0; i < obj.length; i++) stripYtAds(obj[i], visited, depth + 1);
        if (depth === 0) ytStripped.add(obj);
        return;
      }
      for (const k of YT_AD_KEYS) {
        if (Object.prototype.hasOwnProperty.call(obj, k)) {
          const val = obj[k];
          if (Array.isArray(val)) { try { obj[k] = []; } catch {} }
          else { try { delete obj[k]; } catch {} }
        }
      }
      const keys = Object.keys(obj);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (YT_SKIP_KEYS.has(k)) continue;
        const val = obj[k];
        if (val && typeof val === 'object') stripYtAds(val, visited, depth + 1);
      }
      if (depth === 0) ytStripped.add(obj);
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
        return origFetch.apply(this, args);
      };
    }

    const origJson = Response.prototype.json;
    Response.prototype.json = async function (...args) {
      const data = await origJson.apply(this, args);
      if (data && typeof data === 'object') stripYtAds(data);
      return data;
    };

    const origJsonParse = JSON.parse;
    JSON.parse = function (text, reviver) {
      const parsed = origJsonParse.call(this, text, reviver);
      if (typeof text === 'string' && text.length > 200 &&
        (text.includes('"adPlacements"') || text.includes('"playerAds"') || text.includes('"adSlots"') || text.includes('"adBreakParams"'))) {
        stripYtAds(parsed);
      }
      return parsed;
    };

    const YT_CSS = [
      '#masthead-ad, #player-ads, ytd-ad-slot-renderer, ytd-companion-slot-renderer,',
      'ytd-player-legacy-desktop-watch-ads-renderer, #companion,',
      'yt-mealbar-promo-renderer, ytmusic-mealbar-promo-renderer,',
      '#secondary-inner > :has(ytd-ad-slot-renderer),',
      '#secondary-inner > :has(ad-badge-view-model),',
      '#secondary-inner > :has(yt-ad-badge-view-model),',
      '#secondary-inner > :has(feed-ad-metadata-view-model),',
      'ytd-item-section-renderer:has(ytd-ad-slot-renderer),',
      'ytd-rich-item-renderer:has(ytd-ad-slot-renderer),',
      'ytd-rich-item-renderer:has(ad-badge-view-model),',
      'ytd-compact-video-renderer:has(ad-badge-view-model),',
      'ad-badge-view-model, yt-ad-badge-view-model, feed-ad-metadata-view-model,',
      'ytd-reel-video-renderer:has(ytd-ad-slot-renderer),',
      'ytd-promoted-video-renderer, ytd-compact-promoted-video-renderer,',
      'ytd-banner-promo-renderer, ytd-display-ad-renderer,',
      'ytd-enforcement-message-view-model, tp-yt-paper-dialog:has(ytd-enforcement-message-view-model),',
      '.ytp-ad-module, .ytp-ad-overlay-container, .ytp-ad-player-overlay-layout {',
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
    window.addEventListener('yt-navigate-start', checkYt);
    window.addEventListener('yt-navigate-finish', () => {
      playerObs?.disconnect();
      playerObs = null;
      checkYt();
    });
    document.addEventListener('durationchange', (e) => {
      if (e.target instanceof HTMLVideoElement) checkYt();
    }, true);
    document.addEventListener('play', (e) => {
      if (e.target instanceof HTMLVideoElement) checkYt();
    }, true);
    document.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('.ytp-next-button, .ytp-prev-button, ytd-playlist-panel-video-renderer')) {
        setTimeout(checkYt, 20);
        setTimeout(checkYt, 80);
      }
    }, true);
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
