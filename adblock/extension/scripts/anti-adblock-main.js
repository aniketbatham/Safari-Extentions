(function () {
  'use strict';

  if (window.__teamxStealthLoaded) return;
  window.__teamxStealthLoaded = true;

  function defineSafeProp(target, prop, value) {
    try {
      if (Object.prototype.hasOwnProperty.call(target, prop)) return;
      Object.defineProperty(target, prop, {
        configurable: true,
        enumerable: true,
        get() {
          return value;
        },
        set() {
          // Ignore attempts by detectors to overwrite
        },
      });
    } catch {
      // Ignore non-configurable properties
    }
  }

  // 1. Common adblock detector flags
  defineSafeProp(window, 'canRunAds', true);
  defineSafeProp(window, 'isAdBlockActive', false);
  defineSafeProp(window, 'adBlockDetected', false);
  defineSafeProp(window, 'noAdBlock', true);

  // 2. Neutralize BlockAdBlock / FuckAdBlock libraries
  const noopDetector = {
    on(detected, fn) {
      if (!detected && typeof fn === 'function') {
        setTimeout(() => { try { fn(); } catch {} }, 0);
      }
      return this;
    },
    onDetected() {
      return this;
    },
    onNotDetected(fn) {
      if (typeof fn === 'function') {
        setTimeout(() => { try { fn(); } catch {} }, 0);
      }
      return this;
    },
    check() {
      return false;
    },
    emitEvent() {
      return this;
    },
    clearEvent() {},
    setOption() {
      return this;
    },
  };
  defineSafeProp(window, 'blockAdBlock', noopDetector);
  defineSafeProp(window, 'fuckAdBlock', noopDetector);
  defineSafeProp(window, 'sniffAdBlock', noopDetector);

  // 3. Google AdSense surrogate so scripts expecting adsbygoogle.push() don't error
  if (!window.adsbygoogle) {
    const abg = [];
    abg.loaded = true;
    abg.push = function () {
      return abg.length;
    };
    defineSafeProp(window, 'adsbygoogle', abg);
  }

  // 4. Google Publisher Tag (googletag) surrogate for news/blog sites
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
      if (typeof fn === 'function') {
        try { fn(); } catch {}
      }
      return 0;
    };
    defineSafeProp(window, 'googletag', {
      apiReady: true,
      pubadsReady: true,
      cmd: cmdStub,
      pubads() { return pubadsStub; },
      defineSlot() { return slotStub; },
      defineOutOfPageSlot() { return slotStub; },
      sizeMapping() {
        return { addSize() { return this; }, build() { return []; } };
      },
      enableServices() {},
      display() {},
      destroySlots() {},
    });
  }

  // 5. Google IMA SDK surrogate so video players skip pre-roll waits cleanly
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
    function DummyAdsManager() {
      this._listeners = {};
    }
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

    function DummyAdsLoader() {
      this._listeners = {};
    }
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
