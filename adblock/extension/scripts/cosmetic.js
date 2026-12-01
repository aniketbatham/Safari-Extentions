(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.TeamXAdBlockCore;
  if (!ext || !core) return;

  const STYLE_ID = 'teamx-cosmetic-style';
  const AD_SELECTORS = [
    'ins.adsbygoogle',
    'iframe[src*="doubleclick.net"]',
    'iframe[src*="googlesyndication.com"]',
    'iframe[src*="amazon-adsystem.com"]',
    'iframe[id^="google_ads_iframe"]',
    '[id^="div-gpt-ad"]',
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
  ];

  let activeSelectors = AD_SELECTORS;
  const counted = new WeakSet();

  let enabled = true;
  let observer = null;

  function buildCss(selectors) {
    return `${selectors.join(',\n')} {\n  display: none !important;\n}`;
  }

  function reportBlocked(count) {
    if (!count || count <= 0) return;
    try {
      ext.runtime.sendMessage({ type: 'ADBLOCK_RECORD_BLOCK', count }, () => {
        void ext.runtime.lastError;
      });
    } catch {
      // Ignore messaging errors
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
    } catch {
      // Ignore invalid selector edge cases
    }
    if (newlyHidden > 0) {
      reportBlocked(newlyHidden);
    }
  }

  function applyCosmeticCss(shouldEnable) {
    enabled = shouldEnable;
    const existing = document.getElementById(STYLE_ID);
    if (!shouldEnable) {
      if (existing) existing.remove();
      return;
    }
    const cssText = buildCss(activeSelectors);
    if (!existing) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = cssText;
      (document.documentElement || document.head || document).appendChild(style);
    } else if (existing.textContent !== cssText) {
      existing.textContent = cssText;
    }
    scanAndCountHiddenAds();
  }

  function startObserver() {
    if (observer || !document.documentElement) return;
    let scheduled = false;
    observer = new MutationObserver(() => {
      if (!enabled || scheduled) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        scanAndCountHiddenAds();
      }, 300);
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  function evaluate(rawSettings) {
    const settings = core.normalizeSettings(rawSettings);
    activeSelectors = [...AD_SELECTORS, ...settings.remoteCosmeticSelectors];
    const shouldEnable =
      core.shouldBlockOnPage(settings, location.hostname) && settings.cosmeticFiltering;
    applyCosmeticCss(shouldEnable);
    if (shouldEnable) startObserver();
  }

  ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
    if (ext.runtime && ext.runtime.lastError) return;
    evaluate(stored);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanAndCountHiddenAds, { once: true });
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
