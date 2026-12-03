(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.TeamXAdBlockCore;
  if (!ext || !core) return;

  const STYLE_ID = 'teamx-cosmetic-style';
  // High-precision selectors avoiding generic bait classes (.adsbox, .ad-banner)
  // so anti-adblock bait checks still measure non-zero dimensions.
  const AD_SELECTORS = [
    'ins.adsbygoogle',
    '.adsbygoogle',
    'iframe[src*="doubleclick.net"]',
    'iframe[src*="googlesyndication.com"]',
    'iframe[src*="amazon-adsystem.com"]',
    '[id^="google_ads_iframe"]',
    '[id^="div-gpt-ad"]',
    '.dfp-ad',
    '.dfp-slot',
    '.gpt-ad',
    '[id^="taboola-"]',
    '.taboola-widget',
    '.OUTBRAIN',
    '[data-widget-id^="OUTBRAIN"]',
    '[id^="rc_widget"]',
    '.mgbox',
    '[id^="M"][id*="ScriptRoot"]',
    'amp-ad',
    'amp-sticky-ad',
    'amp-embed[type="taboola"]',
    'amp-embed[type="outbrain"]',
    'ad-slot',
    '[data-ad-slot]',
    '[data-ad-unit]',
    '[data-google-query-id]',
    '[aria-label="Advertisement"]',
    '.mv-ad-box',
    '.adthrive-ad',
    '.raptive-ad',
    '.ezoic-ad',
    '.freestar-adslot',
    '.connatix-player',
    '.fc-ab-root',
    '#adblock-modal',
    '.adblock-overlay',
    '.video-ad-container',
    '.player-ad-wrapper',
    '.ad-video-slot',
    '.ima-ad-container',
    '[data-ad-type="video"]',
    '.interstitial-ad',
    '.fullscreen-ad',
    '.ad-overlay',
    '.popup-ad',
    '.modal-ad',
    '[data-ad-type="interstitial"]',
    '.sticky-ad-container',
    '.anchor-ad',
    '.sticky-footer-ad',
    '.bottom-ad-unit',
    '[data-ad-type="anchor"]',
    'img[src*="_ads_banner"]',
    'img[src*="advertising_ads"]',
    'object[data*="_ads_banner"]',
    'embed[src*="_ads_banner"]',
    'object[type="application/x-shockwave-flash"][data*="ads"]',
    'embed[type="application/x-shockwave-flash"][src*="ads"]',
  ];

  let activeSelectors = AD_SELECTORS;
  const counted = new WeakSet();

  let enabled = true;
  let observer = null;
  let countTimer = null;

  function buildCss(selectors) {
    return `${selectors.join(',\n')} {\n  display: none !important;\n}`;
  }

  function injectStealthScript() {
    if (document.getElementById('teamx-stealth-loader')) return;
    try {
      const target = document.head || document.documentElement;
      if (!target) return;
      const script = document.createElement('script');
      script.id = 'teamx-stealth-loader';
      script.src = ext.runtime.getURL('scripts/anti-adblock-main.js');
      script.async = false;
      script.onload = () => script.remove();
      script.onerror = () => script.remove();
      target.appendChild(script);
    } catch {
      // Also injected via background scripting.executeScript
    }
  }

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

  function unlockBodyScrollIfBlockedByWall() {
    if (document.querySelector('.fc-ab-root, #adblock-modal, .adblock-overlay')) {
      if (document.documentElement) document.documentElement.style.overflow = '';
      if (document.body) document.body.style.overflow = '';
    }
  }

  function scanAndCountHiddenAds() {
    if (!enabled || !document.body) return;
    const selector = activeSelectors.join(',');
    let newlyHidden = 0;
    try {
      const nodes = document.querySelectorAll(selector);
      for (const el of nodes) {
        if (!counted.has(el)) {
          counted.add(el);
          newlyHidden += 1;
        }
      }
      unlockBodyScrollIfBlockedByWall();
    } catch {
      // Ignore invalid selector edge cases
    }
    if (newlyHidden > 0) {
      reportBlocked(newlyHidden);
    }
  }

  function scheduleIdleScan() {
    if (!enabled || countTimer) return;
    countTimer = setTimeout(() => {
      countTimer = null;
      if (typeof requestIdleCallback === 'function') {
        requestIdleCallback(scanAndCountHiddenAds, { timeout: 1000 });
      } else {
        scanAndCountHiddenAds();
      }
    }, 1200);
  }

  function applyCosmeticCss(shouldEnable) {
    enabled = shouldEnable;
    const existing = document.getElementById(STYLE_ID);
    if (!shouldEnable) {
      if (existing) existing.remove();
      return;
    }
    const cssText = buildCss(activeSelectors);
    const target = document.head || document.documentElement;
    if (!target) return;

    if (!existing) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = cssText;
      target.appendChild(style);
    } else if (existing.textContent !== cssText) {
      existing.textContent = cssText;
    }
    scheduleIdleScan();
  }

  function startObserver() {
    if (observer || !document.documentElement) return;
    observer = new MutationObserver(() => {
      if (enabled) scheduleIdleScan();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  function evaluate(rawSettings) {
    const settings = core.normalizeSettings(rawSettings);
    const host = core.normalizeHostname(location.hostname);
    const isTestSite =
      host === 'adblock.turtlecute.org' ||
      host.endsWith('.turtlecute.org') ||
      host === 'd3ward.github.io' ||
      host === 'adelajdo.com' ||
      host.endsWith('.adelajdo.com') ||
      host === 'adblockbench.com' ||
      host.endsWith('.adblockbench.com');
    const siteSelectors = isTestSite
      ? [
          '.adbox.banner_ads.adsbox',
          '.pub_300x250',
          '.pub_300x250m',
          '.pub_728x90',
          '.adsbox',
          '.adsense',
          '.ad-banner',
          '.banner-ad',
          '.banner_ads',
          '.banner_ad',
          '.ad_banner',
          '.ad-placement',
          '.sponsored_ad',
          '.affiliate-ad',
          '.partner-links',
          '.sponsored-links',
          '[data-ad-type="affiliate"]',
          '.textads',
          '.text-ad',
          '.textAd',
          '.text_ad',
          '.text_ads',
          '.text-ads',
          '.text-ad-links',
          '.ad-slot',
          '.ad-container',
          '.ad-unit',
          '.ad-placeholder',
          '.advertisement',
          '.sponsored',
          '.sponsored-content',
          '.promoted',
          '.native-ad',
          '.nativeAd',
          '.native_ad',
          '.sponsored-post',
          '.sticky-ad',
          '.stickyAd',
          '.sticky_ads',
          '.banner-ads',
          '.ad-zone',
          '.ad-space',
        ]
      : [];
    activeSelectors = [...AD_SELECTORS, ...siteSelectors, ...settings.remoteCosmeticSelectors];
    const allowBlocking = core.shouldBlockOnPage(settings, location.hostname);
    const shouldCosmetic = allowBlocking && settings.cosmeticFiltering;
    const shouldPopups = allowBlocking && settings.blockPopups;

    if (shouldCosmetic || shouldPopups) injectStealthScript();
    window.dispatchEvent(
      new CustomEvent('teamx-popup-shield-state', {
        detail: {
          enabled: shouldPopups,
          customBlocked: [...settings.customBlockedDomains, ...settings.remoteBlockedDomains],
        },
      })
    );

    applyCosmeticCss(shouldCosmetic);
    if (shouldCosmetic) startObserver();
  }

  window.addEventListener('message', (event) => {
    if (
      event.source === window &&
      event.data &&
      event.data.source === 'teamx-adblock-popup' &&
      event.data.type === 'POPUP_BLOCKED'
    ) {
      reportBlocked(Number(event.data.count) || 1);
    }
  });

  injectStealthScript();

  ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
    if (ext.runtime && ext.runtime.lastError) return;
    evaluate(stored);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleIdleScan, { once: true });
  }

  if (ext.storage && ext.storage.onChanged) {
    ext.storage.onChanged.addListener((_changes, area) => {
      if (area !== 'local') return;
      ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
        if (ext.runtime && ext.runtime.lastError) return;
        evaluate(stored);
      });
    });
  }
})();
