(function () {
  'use strict';

  if (window.__teamxStealthLoaded) return;
  window.__teamxStealthLoaded = true;

  let popupShieldEnabled = true;
  let customBlocked = [];

  const KNOWN_POPUNDER_HOSTS = [
    'popads.net',
    'popcash.net',
    'propellerads.com',
    'monetag.com',
    'exoclick.com',
    'realsrv.com',
    'oclasrv.com',
    'tsyndicate.com',
    'magsrv.com',
    'adsterra.com',
    'highperformanceformat.com',
    'profitabledisplaycontent.com',
    'clickadu.com',
    'hilltopads.net',
    'admaven.com',
    'onclkds.com',
    'acint.net',
    'adcash.com',
    'popmyads.com',
    'trafficjunky.net',
    'juicyads.com',
    'doubleclick.net',
    'googlesyndication.com',
    'googleadservices.com',
    'taboola.com',
    'outbrain.com',
    'revcontent.com',
    'mgid.com',
    'bidgear.com',
  ];

  const SAFE_AUTH_PAYMENT_HOSTS = [
    'accounts.google.com',
    'appleid.apple.com',
    'github.com',
    'login.microsoftonline.com',
    'facebook.com',
    'discord.com',
    'checkout.stripe.com',
    'paypal.com',
    'razorpay.com',
    'paytm.com',
  ];

  function notifyPopupBlocked(count = 1) {
    try {
      window.postMessage({ source: 'teamx-adblock-popup', type: 'POPUP_BLOCKED', count }, '*');
    } catch {
      // Ignore
    }
  }

  function hostMatches(hostname, list) {
    const h = (hostname || '').toLowerCase();
    return list.some((d) => h === d || h.endsWith('.' + d));
  }

  function isSameSite(hostA, hostB) {
    if (!hostA || !hostB) return false;
    const a = hostA.toLowerCase().replace(/^www\./, '');
    const b = hostB.toLowerCase().replace(/^www\./, '');
    return a === b || a.endsWith('.' + b) || b.endsWith('.' + a);
  }

  function isKnownAdRedirectUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
      const parsed = new URL(rawUrl, location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      return hostMatches(host, KNOWN_POPUNDER_HOSTS) || hostMatches(host, customBlocked);
    } catch {
      return false;
    }
  }

  function isSafeAuthOrPaymentUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
      const parsed = new URL(rawUrl, location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      return hostMatches(parsed.hostname, SAFE_AUTH_PAYMENT_HOSTS);
    } catch {
      return false;
    }
  }

  let lastExplicitLinkHost = '';
  let lastExplicitLinkTime = 0;
  let lastTrustedGestureTime = 0;
  let gestureConsumed = true;
  let lastGestureInteractive = false;
  let lastOpenedPopup = null;
  let lastOpenedPopupAt = 0;

  function hasFreshTrustedGesture(maxAgeMs = 450) {
    if (gestureConsumed) return false;
    if (!lastGestureInteractive) return false;
    return Date.now() - lastTrustedGestureTime <= maxAgeMs;
  }

  function shouldAllowWindowOpen(rawUrl) {
    if (isKnownAdRedirectUrl(rawUrl)) return false;

    const cleanUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';
    const authOrPayment = isSafeAuthOrPaymentUrl(cleanUrl);
    if (authOrPayment && Date.now() - lastTrustedGestureTime <= 2500 && lastGestureInteractive) {
      return true;
    }

    // Must originate from a fresh, unconsumed, trusted user click/key on an interactive control
    if (!hasFreshTrustedGesture(450)) {
      return false;
    }

    if (!cleanUrl || cleanUrl === 'about:blank') {
      return true;
    }

    try {
      const parsed = new URL(cleanUrl, location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return parsed.protocol === 'blob:' || parsed.protocol === 'data:';
      }
      const host = parsed.hostname.toLowerCase();
      if (isSameSite(host, location.hostname)) return true;
      if (authOrPayment) return true;
      if (lastExplicitLinkHost && isSameSite(host, lastExplicitLinkHost)) return true;
      return false;
    } catch {
      return false;
    }
  }

  function isInvisibleOverlay(el) {
    if (!el || el === document.documentElement || el === document.body) return false;
    try {
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      const coversScreen =
        rect.width >= window.innerWidth * 0.6 && rect.height >= window.innerHeight * 0.6;
      if (!coversScreen) return false;

      if (el.tagName === 'A') {
        const href = el.getAttribute('href') || '';
        if (href && !isSameSite(new URL(href, location.href).hostname, location.hostname)) {
          return true;
        }
      }

      const z = parseInt(style.zIndex, 10) || 0;
      const opacity = parseFloat(style.opacity);
      const bg = style.backgroundColor || '';
      const isTransparent = opacity < 0.08 || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent';
      const noText = (el.textContent || '').trim().length === 0 && !el.querySelector('video, audio, input, button');
      const fixedOrAbs = style.position === 'fixed' || style.position === 'absolute';

      return fixedOrAbs && z >= 999 && isTransparent && noText;
    } catch {
      return false;
    }
  }

  // Track trusted gestures & block invisible overlays + synthetic <a> clicks
  const handleUserPointerDown = (event) => {
    if (!popupShieldEnabled) return;
    if (!event.isTrusted) return;
    const target = event.target;
    if (!(target instanceof Element)) return;

    if (isInvisibleOverlay(target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      target.remove();
      notifyPopupBlocked(1);
      return;
    }
    const anchor = target.closest('a[href]');
    if (anchor && isInvisibleOverlay(anchor)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      anchor.remove();
      notifyPopupBlocked(1);
    }
  };

  const handleUserClick = (event) => {
    if (!popupShieldEnabled) return;
    const target = event.target;
    if (!(target instanceof Element)) return;

    const anchor = target.closest('a[href]');
    if (!event.isTrusted) {
      if (anchor) {
        const href = anchor.href || '';
        const isDownload = anchor.hasAttribute('download') || href.startsWith('blob:') || href.startsWith('data:');
        if (
          isKnownAdRedirectUrl(href) ||
          anchor.target === '_blank' ||
          (!isDownload && !hasFreshTrustedGesture(450))
        ) {
          event.preventDefault();
          event.stopImmediatePropagation();
          notifyPopupBlocked(1);
        }
      }
      return;
    }

    if (isInvisibleOverlay(target) || (anchor && isInvisibleOverlay(anchor))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      (anchor && isInvisibleOverlay(anchor) ? anchor : target).remove();
      notifyPopupBlocked(1);
      lastTrustedGestureTime = 0;
      gestureConsumed = true;
      lastGestureInteractive = false;
      return;
    }

    if (anchor) {
      try {
        const hrefUrl = new URL(anchor.href, location.href);
        if (isKnownAdRedirectUrl(hrefUrl.href)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          notifyPopupBlocked(1);
          lastTrustedGestureTime = 0;
          gestureConsumed = true;
          lastGestureInteractive = false;
          return;
        }
        const rawHref = (anchor.getAttribute('href') || '').trim();
        const isButtonLikeAnchor =
          rawHref === '#' || rawHref === '' || rawHref.startsWith('javascript:');
        lastExplicitLinkHost = isButtonLikeAnchor ? '' : hrefUrl.hostname;
        lastExplicitLinkTime = Date.now();
      } catch {}
    } else {
      lastExplicitLinkHost = '';
      lastExplicitLinkTime = 0;
    }

    const interactive = Boolean(
      target.closest(
        'a[href], button, [role="button"], input[type="button"], input[type="submit"], input[type="image"], summary, label'
      )
    );
    lastTrustedGestureTime = Date.now();
    gestureConsumed = false;
    lastGestureInteractive = interactive;
  };

  const handleUserKeyDown = (event) => {
    if (!popupShieldEnabled || !event.isTrusted) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    const target = event.target;
    const interactive =
      target instanceof Element &&
      Boolean(
        target.closest(
          'a[href], button, [role="button"], input[type="button"], input[type="submit"], summary'
        )
      );
    lastTrustedGestureTime = Date.now();
    gestureConsumed = false;
    lastGestureInteractive = interactive;
  };

  document.addEventListener('pointerdown', handleUserPointerDown, true);
  document.addEventListener('click', handleUserClick, true);
  document.addEventListener('keydown', handleUserKeyDown, true);

  // Guard window.open against unrequested, timed, late, and popunder redirects
  const origWindowOpen = window.open;
  if (typeof origWindowOpen === 'function') {
    window.open = function (url, target, features) {
      if (popupShieldEnabled) {
        if (Date.now() - lastExplicitLinkTime > 1500) {
          lastExplicitLinkHost = '';
        }
        const rawUrl = typeof url === 'string' ? url : '';
        if (!shouldAllowWindowOpen(rawUrl)) {
          notifyPopupBlocked(1);
          return null;
        }
        gestureConsumed = true;
      }
      const win = origWindowOpen.call(this, url, target, features);
      if (popupShieldEnabled && win) {
        lastOpenedPopup = win;
        lastOpenedPopupAt = Date.now();
        try {
          const origPopupBlur = win.blur;
          Object.defineProperty(win, 'blur', {
            configurable: true,
            value: function (...bArgs) {
              if (popupShieldEnabled && Date.now() - lastOpenedPopupAt < 1500) {
                try {
                  if (!win.closed) {
                    win.close();
                    notifyPopupBlocked(1);
                  }
                } catch {}
                lastOpenedPopup = null;
                return;
              }
              if (typeof origPopupBlur === 'function') {
                return origPopupBlur.apply(this, bArgs);
              }
            },
          });
        } catch {}
      }
      return win;
    };
  }

  // Catch pop-under attempts that open a window then immediately pull parent window back to focus
  const origWindowFocus = window.focus;
  if (typeof origWindowFocus === 'function') {
    window.focus = function (...args) {
      if (popupShieldEnabled && lastOpenedPopup && Date.now() - lastOpenedPopupAt < 1500) {
        try {
          if (!lastOpenedPopup.closed) {
            lastOpenedPopup.close();
            notifyPopupBlocked(1);
          }
        } catch {}
        lastOpenedPopup = null;
      }
      return origWindowFocus.apply(this, args);
    };
  }

  // Guard programmatic <a href="...">.click() and synthetic dispatchEvent(new MouseEvent('click'))
  function isAllowedAnchorProgrammaticClick(anchor) {
    const href = anchor.href || '';
    if (isKnownAdRedirectUrl(href)) return false;
    if (!hasFreshTrustedGesture(500)) return false;
    if (anchor.hasAttribute('download') || href.startsWith('blob:') || href.startsWith('data:')) {
      return true;
    }
    if (!anchor.target || anchor.target === '_self') {
      try {
        return isSameSite(new URL(href, location.href).hostname, location.hostname);
      } catch {
        return false;
      }
    }
    return false;
  }

  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (...args) {
    if (popupShieldEnabled) {
      if (!isAllowedAnchorProgrammaticClick(this)) {
        notifyPopupBlocked(1);
        return;
      }
      gestureConsumed = true;
    }
    return origAnchorClick.apply(this, args);
  };

  const origDispatchEvent = EventTarget.prototype.dispatchEvent;
  if (typeof origDispatchEvent === 'function') {
    EventTarget.prototype.dispatchEvent = function (event) {
      if (
        popupShieldEnabled &&
        event &&
        event.type === 'click' &&
        this instanceof HTMLAnchorElement
      ) {
        if (!isAllowedAnchorProgrammaticClick(this)) {
          notifyPopupBlocked(1);
          return false;
        }
        gestureConsumed = true;
      }
      return origDispatchEvent.call(this, event);
    };
  }

  window.addEventListener('teamx-popup-shield-state', (event) => {
    if (!event || !event.detail) return;
    if (typeof event.detail.enabled === 'boolean') {
      popupShieldEnabled = event.detail.enabled;
    }
    if (Array.isArray(event.detail.customBlocked)) {
      customBlocked = event.detail.customBlocked;
    }
  });

  function defineSafeProp(target, prop, value) {
    try {
      if (Object.prototype.hasOwnProperty.call(target, prop)) return;
      Object.defineProperty(target, prop, {
        configurable: true,
        enumerable: true,
        get() {
          return value;
        },
        set() {},
      });
    } catch {}
  }

  // Common adblock detector flags & BlockAdBlock neutralizers
  defineSafeProp(window, 'canRunAds', true);
  defineSafeProp(window, 'isAdBlockActive', false);
  defineSafeProp(window, 'adBlockDetected', false);
  defineSafeProp(window, 'noAdBlock', true);

  const noopDetector = {
    on(detected, fn) {
      if (!detected && typeof fn === 'function') {
        setTimeout(() => { try { fn(); } catch {} }, 0);
      }
      return this;
    },
    onDetected() { return this; },
    onNotDetected(fn) {
      if (typeof fn === 'function') {
        setTimeout(() => { try { fn(); } catch {} }, 0);
      }
      return this;
    },
    check() { return false; },
    emitEvent() { return this; },
    clearEvent() {},
    setOption() { return this; },
  };
  defineSafeProp(window, 'blockAdBlock', noopDetector);
  defineSafeProp(window, 'fuckAdBlock', noopDetector);
  defineSafeProp(window, 'sniffAdBlock', noopDetector);

  if (!window.adsbygoogle) {
    const abg = [];
    abg.loaded = true;
    abg.push = function () { return abg.length; };
    defineSafeProp(window, 'adsbygoogle', abg);
  }

  if (!window.googletag) {
    const slotStub = {
      addService() { return this; },
      defineSizeMapping() { return this; },
      setTargeting() { return this; },
      setCollapseEmptyDiv() { return this; },
      clearTargeting() { return this; },
    };
    const pubadsStub = {
      enableSingleRequest() {},
      collapseEmptyDivs() {},
      setTargeting() { return this; },
      addEventListener() {},
      refresh() {},
      clear() {},
      getSlots() { return []; },
    };
    const cmdStub = [];
    cmdStub.push = function (fn) {
      if (typeof fn === 'function') { try { fn(); } catch {} }
      return 0;
    };
    defineSafeProp(window, 'googletag', {
      apiReady: true,
      pubadsReady: true,
      cmd: cmdStub,
      pubads() { return pubadsStub; },
      defineSlot() { return slotStub; },
      defineOutOfPageSlot() { return slotStub; },
      sizeMapping() { return { addSize() { return this; }, build() { return []; } }; },
      enableServices() {},
      display() {},
      destroySlots() {},
    });
  }

  if (!window.google || !window.google.ima) {
    window.google = window.google || {};
    const EventTypes = {
      LOADED: 'loaded',
      STARTED: 'start',
      COMPLETE: 'complete',
      ALL_ADS_COMPLETED: 'allAdsCompleted',
      CONTENT_RESUME_REQUESTED: 'contentResumeRequested',
      CONTENT_PAUSE_REQUESTED: 'contentPauseRequested',
    };
    function DummyAdsManager() { this._listeners = {}; }
    DummyAdsManager.prototype.addEventListener = function (type, fn) {
      (this._listeners[type] = this._listeners[type] || []).push(fn);
    };
    DummyAdsManager.prototype.init = function () {};
    DummyAdsManager.prototype.start = function () {
      const cbs = (this._listeners.contentResumeRequested || []).concat(this._listeners.allAdsCompleted || []);
      cbs.forEach((fn) => { try { fn({}); } catch {} });
    };
    DummyAdsManager.prototype.destroy = function () {};
    DummyAdsManager.prototype.resize = function () {};
    DummyAdsManager.prototype.setVolume = function () {};

    function DummyAdsLoader() { this._listeners = {}; }
    DummyAdsLoader.prototype.addEventListener = function (type, fn) {
      (this._listeners[type] = this._listeners[type] || []).push(fn);
    };
    DummyAdsLoader.prototype.requestAds = function () {
      const mgr = new DummyAdsManager();
      setTimeout(() => {
        (this._listeners.adsManagerLoaded || []).forEach((fn) => {
          try { fn({ getAdsManager: () => mgr }); } catch {}
        });
      }, 0);
    };
    DummyAdsLoader.prototype.contentComplete = function () {};
    DummyAdsLoader.prototype.destroy = function () {};

    window.google.ima = {
      AdDisplayContainer: function () { this.initialize = function () {}; },
      AdsLoader: DummyAdsLoader,
      AdsRequest: function () {},
      AdsRenderingSettings: function () {},
      AdsManagerLoadedEvent: { Type: { ADS_MANAGER_LOADED: 'adsManagerLoaded' } },
      AdEvent: { Type: EventTypes },
      AdErrorEvent: { Type: { AD_ERROR: 'adError' } },
      ViewMode: { NORMAL: 'normal', FULLSCREEN: 'fullscreen' },
      settings: { setVpaidMode() {}, setLocale() {} },
    };
  }

  // 1. Privacy Opt-out Signals (Global Privacy Control + Do Not Track)
  try {
    Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {
      configurable: true,
      enumerable: true,
      get() {
        return true;
      },
    });
  } catch {}
  try {
    Object.defineProperty(Navigator.prototype, 'doNotTrack', {
      configurable: true,
      enumerable: true,
      get() {
        return '1';
      },
    });
  } catch {}

  // 2. Beacon Transport & Background Ping Shield (navigator.sendBeacon)
  const KNOWN_TRACKER_BEACON_HOSTS = [
    'google-analytics.com',
    'analytics.google.com',
    'googletagmanager.com',
    'facebook.com',
    'clarity.ms',
    'hotjar.com',
    'hotjar.io',
    'scorecardresearch.com',
    'quantserve.com',
    'mixpanel.com',
    'mxpnl.com',
    'amplitude.com',
    'segment.io',
    'segment.com',
    'sentry.io',
    'datadoghq.com',
    'browser-intake-datadoghq.com',
    'nr-data.net',
    'posthog.com',
    'cloudflareinsights.com',
    'tiktok.com',
    'byteoversea.com',
    'reddit.com',
    'redditmedia.com',
    'pinimg.com',
    'snapchat.com',
    'ads-twitter.com',
    'linkedin.com',
    'mc.yandex.ru',
    'amazon-adsystem.com',
  ];
  const origSendBeacon = navigator.sendBeacon;
  if (typeof origSendBeacon === 'function') {
    Navigator.prototype.sendBeacon = function (url, data) {
      if (popupShieldEnabled && typeof url === 'string') {
        try {
          const parsed = new URL(url, location.href);
          const h = parsed.hostname.toLowerCase();
          if (
            hostMatches(h, KNOWN_POPUNDER_HOSTS) ||
            hostMatches(h, KNOWN_TRACKER_BEACON_HOSTS) ||
            hostMatches(h, customBlocked)
          ) {
            notifyPopupBlocked(1);
            return false;
          }
        } catch {}
      }
      return origSendBeacon.call(this, url, data);
    };
  }

  // 3. Canvas & Audio Anti-Fingerprinting (imperceptible per-session LSB farbling)
  const fpSeed = ((Math.random() * 1e6) | 0) + 1;
  const origGetImageData = CanvasRenderingContext2D.prototype.getImageData;
  if (typeof origGetImageData === 'function') {
    CanvasRenderingContext2D.prototype.getImageData = function (sx, sy, sw, sh, settings) {
      const img = origGetImageData.call(this, sx, sy, sw, sh, settings);
      try {
        const d = img.data;
        if (d && d.length >= 16) {
          for (let i = 0; i < d.length; i += Math.max(4, ((d.length / 16) | 0) * 4)) {
            if (d[i + 3] > 0) {
              d[i] = d[i] > 0 ? d[i] - 1 : 1;
              break;
            }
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
            if (px.data[3] > 0) {
              px.data[0] = px.data[0] > 0 ? px.data[0] - 1 : 1;
              ctx.putImageData(px, 0, 0);
            }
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
            if (data[i] !== 0) {
              hasNonZero = true;
              break;
            }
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
})();
