(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.NocturneCore;
  if (!ext || !core) return;

  const STYLE_ID = 'nocturne-darkmode-style';
  const hostname = location.hostname || '';

  let currentSettings = core.normalizeSettings(core.DEFAULT_SETTINGS);
  let lastPageIsDark = false;
  let lastDecision = { shouldApply: false, reason: 'initializing' };
  let isFullscreen = false;

  function getStyleElement() {
    return document.getElementById(STYLE_ID);
  }

  function removeStyle() {
    const existing = getStyleElement();
    if (existing) {
      existing.remove();
    }
  }

  function injectStyle(cssText) {
    let style = getStyleElement();
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      const root = document.documentElement || document.head || document;
      root.appendChild(style);
    }
    if (style.textContent !== cssText) {
      style.textContent = cssText;
    }
  }

  function detectDarkPage() {
    // Temporarily disable our own style while measuring the page's native colors.
    const existing = getStyleElement();
    const wasDisabled = existing ? existing.disabled : false;
    if (existing) {
      existing.disabled = true;
    }

    try {
      const root = document.documentElement;
      const body = document.body;

      // 1. Explicit meta color-scheme="dark" or "only dark"
      const metaScheme = document.querySelector('meta[name="color-scheme"]');
      if (metaScheme) {
        const content = (metaScheme.getAttribute('content') || '').toLowerCase().trim();
        if (content === 'dark' || content === 'only dark' || content.startsWith('dark ')) {
          return true;
        }
      }

      // 2. Computed background colors on body or html
      if (body) {
        const bodyStyle = getComputedStyle(body);
        const bodyBgDark = core.isColorDark(bodyStyle.backgroundColor);
        if (bodyBgDark !== null) {
          return bodyBgDark;
        }
        const bodyTextLight = core.isColorLight(bodyStyle.color);
        if (bodyTextLight === true && bodyStyle.colorScheme && bodyStyle.colorScheme.includes('dark')) {
          return true;
        }
      }

      if (root) {
        const rootStyle = getComputedStyle(root);
        const rootBgDark = core.isColorDark(rootStyle.backgroundColor);
        if (rootBgDark !== null) {
          return rootBgDark;
        }
        if (rootStyle.colorScheme === 'dark' || rootStyle.colorScheme === 'only dark') {
          return true;
        }
      }

      return false;
    } finally {
      if (existing) {
        existing.disabled = wasDisabled;
      }
    }
  }

  function evaluateAndApply() {
    isFullscreen = Boolean(document.fullscreenElement || document.webkitFullscreenElement);

    // Only measure page darkness once DOM elements exist; before body exists,
    // wait unless the user explicitly forced dark mode on for this site.
    const override = hostname ? currentSettings.siteOverrides[hostname] : undefined;
    if (document.body) {
      lastPageIsDark = detectDarkPage();
    } else if (override !== 'on' && currentSettings.skipDarkSites) {
      // Avoid flashing an already-dark site before body paints; re-evaluated on DOMContentLoaded.
      return;
    }

    lastDecision = core.resolvePageDecision({
      settings: currentSettings,
      hostname,
      pageIsDark: lastPageIsDark,
      isFullscreen,
    });

    if (lastDecision.shouldApply) {
      injectStyle(core.buildDarkModeCss(currentSettings));
    } else {
      removeStyle();
    }
  }

  function loadAndApply() {
    ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
      if (ext.runtime && ext.runtime.lastError) return;
      currentSettings = core.normalizeSettings(stored);
      evaluateAndApply();
    });
  }

  // Initial load at document_start
  loadAndApply();

  // Re-evaluate once body / full page settles (handles SPAs and theme classes applied on load)
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', evaluateAndApply, { once: true });
  }
  window.addEventListener('load', () => {
    setTimeout(evaluateAndApply, 150);
  }, { once: true });

  document.addEventListener('fullscreenchange', evaluateAndApply);
  document.addEventListener('webkitfullscreenchange', evaluateAndApply);

  // Sync across tabs when settings change in storage
  if (ext.storage && ext.storage.onChanged) {
    ext.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const updated = { ...currentSettings };
      for (const [key, change] of Object.entries(changes)) {
        updated[key] = change.newValue;
      }
      currentSettings = core.normalizeSettings(updated);
      evaluateAndApply();
    });
  }

  // Respond to popup status queries and live slider updates
  if (ext.runtime && ext.runtime.onMessage) {
    ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message || typeof message !== 'object') return false;

      if (message.type === 'NOCTURNE_GET_STATUS') {
        if (document.body) {
          lastPageIsDark = detectDarkPage();
          lastDecision = core.resolvePageDecision({
            settings: currentSettings,
            hostname,
            pageIsDark: lastPageIsDark,
            isFullscreen,
          });
        }
        sendResponse({
          hostname,
          pageIsDark: lastPageIsDark,
          decision: lastDecision,
          settings: currentSettings,
        });
        return true;
      }

      if (message.type === 'NOCTURNE_APPLY_SETTINGS' && message.settings) {
        currentSettings = core.normalizeSettings(message.settings);
        evaluateAndApply();
        sendResponse({
          hostname,
          pageIsDark: lastPageIsDark,
          decision: lastDecision,
        });
        return true;
      }

      return false;
    });
  }
})();
