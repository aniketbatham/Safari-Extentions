(function () {
  'use strict';

  if (window.__teamxYtMainLoaded) return;
  window.__teamxYtMainLoaded = true;

  const AD_KEYS = [
    'adPlacements',
    'playerAds',
    'adSlots',
    'adBreakHeartbeatParams',
    'adBreakParams',
    'instreamAdPlayerOverlayRenderer',
    'linearAdSequenceRenderer',
    'playerLegacyDesktopWatchAdsRenderer',
  ];
  let enabled = true;

  function notifyBlocked(count) {
    if (!count || count <= 0) return;
    try {
      window.postMessage({ source: 'teamx-adblock-main', type: 'YT_AD_STRIPPED', count }, '*');
    } catch {
      // Ignore postMessage failure
    }
  }

  function stripAds(obj, visited = new WeakSet()) {
    if (!enabled || !obj || typeof obj !== 'object') return 0;
    if (visited.has(obj)) return 0;
    visited.add(obj);

    let count = 0;

    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        count += stripAds(obj[i], visited);
      }
      return count;
    }

    for (const key of AD_KEYS) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const val = obj[key];
        count += Array.isArray(val) ? Math.max(1, val.length) : 1;
        try {
          delete obj[key];
        } catch {
          try { obj[key] = Array.isArray(val) ? [] : undefined; } catch {}
        }
      }
    }

    if (obj.playerResponse && typeof obj.playerResponse === 'object') {
      count += stripAds(obj.playerResponse, visited);
    }
    if (obj.response && typeof obj.response === 'object') {
      count += stripAds(obj.response, visited);
    }
    return count;
  }

  function trapGlobal(propName) {
    let internalVal;
    if (Object.prototype.hasOwnProperty.call(window, propName)) {
      internalVal = window[propName];
      const count = stripAds(internalVal);
      if (count > 0) notifyBlocked(count);
    }
    try {
      Object.defineProperty(window, propName, {
        configurable: true,
        enumerable: true,
        get() {
          return internalVal;
        },
        set(nextVal) {
          internalVal = nextVal;
          const count = stripAds(internalVal);
          if (count > 0) notifyBlocked(count);
        },
      });
    } catch {
      // Property might already be non-configurable
    }
  }

  trapGlobal('ytInitialPlayerResponse');
  trapGlobal('ytInitialData');

  // Intercept YouTube player/next fetch responses & ad_break requests
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = async function (...args) {
      const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
      if (enabled && reqUrl.includes('/youtubei/v1/player/ad_break')) {
        notifyBlocked(1);
        return new Response('{}', {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const response = await origFetch.apply(this, args);
      if (!enabled) return response;

      try {
        if (
          reqUrl.includes('/youtubei/v1/player') ||
          reqUrl.includes('/youtubei/v1/next') ||
          reqUrl.includes('/youtubei/v1/browse') ||
          reqUrl.includes('/get_video_info')
        ) {
          const clone = response.clone();
          const text = await clone.text();
          if (text && (text.includes('adPlacements') || text.includes('playerAds') || text.includes('adSlots'))) {
            const data = JSON.parse(text);
            const stripped = stripAds(data);
            if (stripped > 0) {
              notifyBlocked(stripped);
              return new Response(JSON.stringify(data), {
                status: response.status,
                statusText: response.statusText,
                headers: response.headers,
              });
            }
          }
        }
      } catch {
        // Fall back to original response on any parse error
      }
      return response;
    };
  }

  // Intercept Response.prototype.json in case player calls .json() directly
  const origJson = Response.prototype.json;
  Response.prototype.json = async function (...args) {
    const data = await origJson.apply(this, args);
    if (enabled && data && typeof data === 'object') {
      const stripped = stripAds(data);
      if (stripped > 0) notifyBlocked(stripped);
    }
    return data;
  };

  // Intercept JSON.parse for YouTube XHR/inline payloads containing ad keys
  const origJsonParse = JSON.parse;
  JSON.parse = function (text, reviver) {
    const parsed = origJsonParse.call(this, text, reviver);
    if (
      enabled &&
      typeof text === 'string' &&
      (text.includes('"adPlacements"') || text.includes('"playerAds"') || text.includes('"adSlots"'))
    ) {
      const stripped = stripAds(parsed);
      if (stripped > 0) notifyBlocked(stripped);
    }
    return parsed;
  };

  window.addEventListener('teamx-adblock-state', (event) => {
    if (event && event.detail && typeof event.detail.enabled === 'boolean') {
      enabled = event.detail.enabled;
    }
  });
})();
