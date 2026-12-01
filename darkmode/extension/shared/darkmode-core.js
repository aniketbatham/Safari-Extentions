(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.NocturneCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_SETTINGS = Object.freeze({
    globalEnabled: true,
    skipDarkSites: true,
    mode: 'smart-invert',
    brightness: 95,
    contrast: 100,
    sepia: 0,
    siteOverrides: {},
  });

  function clampNumber(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(max, Math.max(min, Math.round(num)));
  }

  function normalizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const overrides = {};
    if (src.siteOverrides && typeof src.siteOverrides === 'object') {
      for (const [host, state] of Object.entries(src.siteOverrides)) {
        if (host && (state === 'on' || state === 'off')) {
          overrides[host] = state;
        }
      }
    }

    return {
      globalEnabled:
        typeof src.globalEnabled === 'boolean'
          ? src.globalEnabled
          : DEFAULT_SETTINGS.globalEnabled,
      skipDarkSites:
        typeof src.skipDarkSites === 'boolean'
          ? src.skipDarkSites
          : DEFAULT_SETTINGS.skipDarkSites,
      mode: src.mode === 'dim' ? 'dim' : 'smart-invert',
      brightness: clampNumber(src.brightness, 60, 115, DEFAULT_SETTINGS.brightness),
      contrast: clampNumber(src.contrast, 75, 130, DEFAULT_SETTINGS.contrast),
      sepia: clampNumber(src.sepia, 0, 50, DEFAULT_SETTINGS.sepia),
      siteOverrides: overrides,
    };
  }

  function parseRgba(colorStr) {
    if (typeof colorStr !== 'string') return null;
    const match = colorStr
      .trim()
      .match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
    if (!match) return null;

    return {
      r: Math.min(255, Math.max(0, Number(match[1]))),
      g: Math.min(255, Math.max(0, Number(match[2]))),
      b: Math.min(255, Math.max(0, Number(match[3]))),
      a: match[4] !== undefined ? Math.min(1, Math.max(0, Number(match[4]))) : 1,
    };
  }

  function relativeLuminance(rgb) {
    if (!rgb) return 1;
    const toLinear = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLinear(rgb.r) + 0.7152 * toLinear(rgb.g) + 0.0722 * toLinear(rgb.b);
  }

  function isColorDark(colorStr, threshold = 0.25) {
    const rgba = parseRgba(colorStr);
    if (!rgba || rgba.a < 0.15) return null;
    return relativeLuminance(rgba) < threshold;
  }

  function isColorLight(colorStr, threshold = 0.45) {
    const rgba = parseRgba(colorStr);
    if (!rgba || rgba.a < 0.15) return null;
    return relativeLuminance(rgba) > threshold;
  }

  function resolvePageDecision({ settings, hostname, pageIsDark, isFullscreen }) {
    const normalized = normalizeSettings(settings);
    if (isFullscreen) {
      return { shouldApply: false, reason: 'fullscreen' };
    }

    const override = hostname ? normalized.siteOverrides[hostname] : undefined;
    if (override === 'off') {
      return { shouldApply: false, reason: 'site-off' };
    }
    if (override === 'on') {
      return { shouldApply: true, reason: 'site-on' };
    }
    if (!normalized.globalEnabled) {
      return { shouldApply: false, reason: 'global-off' };
    }
    if (normalized.skipDarkSites && pageIsDark) {
      return { shouldApply: false, reason: 'already-dark' };
    }
    return { shouldApply: true, reason: 'auto-on' };
  }

  function buildDarkModeCss(settings) {
    const s = normalizeSettings(settings);
    const brightness = (s.brightness / 100).toFixed(2);
    const contrast = (s.contrast / 100).toFixed(2);
    const sepia = (s.sepia / 100).toFixed(2);

    if (s.mode === 'dim') {
      const dimBrightness = Math.max(0.45, Math.min(0.95, (s.brightness / 100) * 0.82)).toFixed(2);
      return [
        'html {',
        `  filter: brightness(${dimBrightness}) contrast(${contrast}) sepia(${sepia}) !important;`,
        '}',
      ].join('\n');
    }

    // In smart-invert mode, html's own background is inverted by its filter,
    // so #f2f2f2 becomes a comfortable #0d0d0d dark charcoal canvas.
    return [
      'html {',
      '  color-scheme: dark !important;',
      '  background-color: #f2f2f2 !important;',
      `  filter: invert(1) hue-rotate(180deg) brightness(${brightness}) contrast(${contrast}) sepia(${sepia}) !important;`,
      '}',
      'img, video, canvas, iframe, embed, object {',
      '  filter: invert(1) hue-rotate(180deg) !important;',
      '}',
    ].join('\n');
  }

  return {
    DEFAULT_SETTINGS,
    normalizeSettings,
    parseRgba,
    relativeLuminance,
    isColorDark,
    isColorLight,
    resolvePageDecision,
    buildDarkModeCss,
  };
});
