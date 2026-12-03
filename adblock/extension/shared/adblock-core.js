(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TeamXAdBlockCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_UPDATE_FEED_URL = 'https://raw.githubusercontent.com/aniketbatham/Safari-Extentions/main/updates';

  const DEFAULT_SETTINGS = Object.freeze({
    globalEnabled: true,
    blockTrackers: true,
    blockYouTubeAds: true,
    blockSpotifyAds: true,
    cosmeticFiltering: true,
    blockPopups: true,
    allowlistedSites: [],
    customBlockedDomains: [],
    updateFeedUrl: DEFAULT_UPDATE_FEED_URL,
    remoteBlockedDomains: [],
    remoteCosmeticSelectors: [],
    remoteRulesVersion: 0,
  });

  const YT_AD_KEYS = ['adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams', 'adBreakParams'];

  function normalizeHostname(host) {
    if (typeof host !== 'string') return '';
    return host.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '');
  }

  function sanitizeHostList(list) {
    const seen = new Set();
    const out = [];
    if (!Array.isArray(list)) return out;
    for (const item of list) {
      const clean = normalizeHostname(item);
      if (clean && clean.includes('.') && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
    return out;
  }

  function sanitizeUrlFilterList(list) {
    const seen = new Set();
    const out = [];
    if (!Array.isArray(list)) return out;
    for (const item of list) {
      if (typeof item !== 'string') continue;
      const clean = item.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^\|\|/, '').replace(/\^$/, '');
      if (clean && clean.includes('.') && !/\s/.test(clean) && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
    return out;
  }

  function sanitizeCssSelectors(list) {
    const seen = new Set();
    const out = [];
    if (!Array.isArray(list)) return out;
    for (const sel of list) {
      if (typeof sel !== 'string') continue;
      const clean = sel.trim();
      if (!clean || clean.length > 160 || /[{}<>]/.test(clean)) continue;
      if (!seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
    return out;
  }

  function normalizeFeedUrl(url) {
    if (typeof url !== 'string') return '';
    const trimmed = url.trim().replace(/\/+$/, '');
    if (!trimmed) return '';
    return /^https?:\/\//i.test(trimmed) ? trimmed : '';
  }

  function compareSemver(a, b) {
    const pa = String(a || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0.0.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length, 3);
    for (let i = 0; i < len; i++) {
      const va = pa[i] || 0;
      const vb = pb[i] || 0;
      if (va > vb) return 1;
      if (va < vb) return -1;
    }
    return 0;
  }

  function normalizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};

    return {
      globalEnabled:
        typeof src.globalEnabled === 'boolean' ? src.globalEnabled : DEFAULT_SETTINGS.globalEnabled,
      blockTrackers:
        typeof src.blockTrackers === 'boolean' ? src.blockTrackers : DEFAULT_SETTINGS.blockTrackers,
      blockYouTubeAds:
        typeof src.blockYouTubeAds === 'boolean' ? src.blockYouTubeAds : DEFAULT_SETTINGS.blockYouTubeAds,
      blockSpotifyAds:
        typeof src.blockSpotifyAds === 'boolean' ? src.blockSpotifyAds : DEFAULT_SETTINGS.blockSpotifyAds,
      cosmeticFiltering:
        typeof src.cosmeticFiltering === 'boolean'
          ? src.cosmeticFiltering
          : DEFAULT_SETTINGS.cosmeticFiltering,
      blockPopups:
        typeof src.blockPopups === 'boolean' ? src.blockPopups : DEFAULT_SETTINGS.blockPopups,
      allowlistedSites: sanitizeHostList(src.allowlistedSites),
      customBlockedDomains: sanitizeHostList(src.customBlockedDomains),
      updateFeedUrl: normalizeFeedUrl(src.updateFeedUrl),
      remoteBlockedDomains: sanitizeUrlFilterList(src.remoteBlockedDomains),
      remoteCosmeticSelectors: sanitizeCssSelectors(src.remoteCosmeticSelectors),
      remoteRulesVersion: Number.isFinite(Number(src.remoteRulesVersion))
        ? Math.max(0, Number(src.remoteRulesVersion))
        : 0,
    };
  }

  function isSiteAllowlisted(settings, hostname) {
    const clean = normalizeHostname(hostname);
    if (!clean) return false;
    const normalized = normalizeSettings(settings);
    return normalized.allowlistedSites.some(
      (entry) => clean === entry || clean.endsWith(`.${entry}`)
    );
  }

  function shouldBlockOnPage(settings, hostname) {
    const normalized = normalizeSettings(settings);
    if (!normalized.globalEnabled) return false;
    if (isSiteAllowlisted(normalized, hostname)) return false;
    return true;
  }

  function stripYouTubeAdData(payload, visited = new WeakSet()) {
    if (!payload || typeof payload !== 'object') return 0;
    if (visited.has(payload)) return 0;
    visited.add(payload);

    let strippedCount = 0;

    if (Array.isArray(payload)) {
      for (let i = 0; i < payload.length; i++) {
        strippedCount += stripYouTubeAdData(payload[i], visited);
      }
      return strippedCount;
    }

    for (const key of YT_AD_KEYS) {
      if (Object.prototype.hasOwnProperty.call(payload, key)) {
        const val = payload[key];
        if (Array.isArray(val)) {
          strippedCount += val.length > 0 ? val.length : 1;
        } else if (val !== undefined && val !== null) {
          strippedCount += 1;
        }
        try {
          delete payload[key];
        } catch {
          // Ignore non-configurable properties
        }
      }
    }

    const nestedKeys = ['playerResponse', 'response', 'onResponseReceivedEndpoints'];
    for (const key of nestedKeys) {
      if (payload[key] && typeof payload[key] === 'object') {
        strippedCount += stripYouTubeAdData(payload[key], visited);
      }
    }

    return strippedCount;
  }

  function buildDynamicAllowRules(allowlistedSites) {
    const rules = [];
    let ruleId = 10000;

    for (const host of sanitizeHostList(allowlistedSites)) {
      const domains = [host, `www.${host}`];
      rules.push({
        id: ruleId++,
        priority: 1000,
        action: { type: 'allowAllRequests' },
        condition: {
          requestDomains: domains,
          resourceTypes: ['main_frame', 'sub_frame'],
        },
      });
      rules.push({
        id: ruleId++,
        priority: 1000,
        action: { type: 'allow' },
        condition: {
          initiatorDomains: domains,
        },
      });
    }

    return rules;
  }

  function buildCustomBlockRules(customBlockedDomains) {
    const rules = [];
    let ruleId = 20000;

    for (const host of sanitizeHostList(customBlockedDomains)) {
      rules.push({
        id: ruleId++,
        priority: 10,
        action: { type: 'block' },
        condition: {
          urlFilter: `||${host}^`,
          resourceTypes: ['script', 'image', 'xmlhttprequest', 'sub_frame', 'media', 'ping', 'other'],
        },
      });
    }

    return rules;
  }

  function buildRemoteBlockRules(remoteBlockedDomains) {
    const rules = [];
    let ruleId = 30000;

    for (const pattern of sanitizeUrlFilterList(remoteBlockedDomains)) {
      const filter = pattern.includes('/') ? `||${pattern}` : `||${pattern}^`;
      rules.push({
        id: ruleId++,
        priority: 5,
        action: { type: 'block' },
        condition: {
          urlFilter: filter,
          resourceTypes: ['script', 'image', 'xmlhttprequest', 'sub_frame', 'media', 'ping', 'other'],
        },
      });
    }

    return rules;
  }

  return {
    DEFAULT_UPDATE_FEED_URL,
    DEFAULT_SETTINGS,
    YT_AD_KEYS,
    normalizeHostname,
    normalizeFeedUrl,
    sanitizeCssSelectors,
    compareSemver,
    normalizeSettings,
    isSiteAllowlisted,
    shouldBlockOnPage,
    stripYouTubeAdData,
    buildDynamicAllowRules,
    buildCustomBlockRules,
    buildRemoteBlockRules,
  };
});
