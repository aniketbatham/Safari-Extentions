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

  function shouldBlockCrossOriginPopup(rawUrl) {
    if (!rawUrl || rawUrl === 'about:blank') return true;
    try {
      const parsed = new URL(rawUrl, location.href);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      const host = parsed.hostname.toLowerCase();
      if (isSameSite(host, location.hostname)) return false;
      if (hostMatches(host, SAFE_AUTH_PAYMENT_HOSTS)) return false;
      if (hostMatches(host, KNOWN_POPUNDER_HOSTS) || hostMatches(host, customBlocked)) return true;

      // Block suspicious cross-origin window.open if user didn't click an explicit matching <a> link
      if (lastExplicitLinkHost && isSameSite(host, lastExplicitLinkHost)) return false;
      return true;
    } catch {
      return false;
    }
  }

  let lastExplicitLinkHost = '';
  let lastExplicitLinkTime = 0;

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

  // Capture clicks on invisible full-screen overlays and track explicit visible <a> clicks
  const handleUserPointer = (event) => {
    if (!popupShieldEnabled) return;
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
    if (anchor) {
      if (isInvisibleOverlay(anchor)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        anchor.remove();
        notifyPopupBlocked(1);
        return;
      }
      try {
        const hrefUrl = new URL(anchor.href, location.href);
        if (isKnownAdRedirectUrl(hrefUrl.href)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          notifyPopupBlocked(1);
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

  document.addEventListener('pointerdown', handleUserPointer, true);
  document.addEventListener('click', handleUserPointer, true);

  // Guard window.open against popunder / click-hijack redirects
  const origWindowOpen = window.open;
  if (typeof origWindowOpen === 'function') {
    window.open = function (url, target, features) {
      if (popupShieldEnabled) {
        if (Date.now() - lastExplicitLinkTime > 1500) {
          lastExplicitLinkHost = '';
        }
        if (shouldBlockCrossOriginPopup(typeof url === 'string' ? url : '')) {
          notifyPopupBlocked(1);
          return null;
        }
      }
      return origWindowOpen.call(this, url, target, features);
    };
  }

  // Guard synthetic hidden <a href="..." target="_blank">.click() redirects
  const origAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (...args) {
    if (popupShieldEnabled) {
      const href = this.href || '';
      if ((!this.isConnected && shouldBlockCrossOriginPopup(href)) || isKnownAdRedirectUrl(href)) {
        notifyPopupBlocked(1);
        return;
      }
    }
    return origAnchorClick.apply(this, args);
  };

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
})();
