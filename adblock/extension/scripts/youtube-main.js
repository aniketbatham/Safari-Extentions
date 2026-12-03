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

  function stripAds(obj, visited = new WeakSet(), depth = 0) {
    if (!enabled || !obj || typeof obj !== 'object' || depth > 14) return 0;
    if (visited.has(obj)) return 0;
    visited.add(obj);

    let count = 0;

    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        count += stripAds(obj[i], visited, depth + 1);
      }
      return count;
    }

    for (const key of AD_KEYS) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const val = obj[key];
        const hadItems = Array.isArray(val) ? val.length > 0 : Boolean(val);
        if (hadItems) {
          count += Array.isArray(val) ? val.length : 1;
        }
        // Replacing arrays with [] avoids breaking YouTube player checks expecting arrays
        if (Array.isArray(val)) {
          try { obj[key] = []; } catch {}
        } else {
          try { delete obj[key]; } catch {}
        }
      }
    }

    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i++) {
      const val = obj[keys[i]];
      if (val && typeof val === 'object') {
        count += stripAds(val, visited, depth + 1);
      }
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

  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = async function (...args) {
      const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
      if (enabled && reqUrl.includes('/youtubei/v1/player/ad_break')) {
        notifyBlocked(1);
        return new Response('{"adPlacements":[],"playerAds":[]}', {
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
          reqUrl.includes('/youtubei/v1/get_watch') ||
          reqUrl.includes('/youtubei/v1/browse') ||
          reqUrl.includes('/get_video_info')
        ) {
          const clone = response.clone();
          const text = await clone.text();
          if (
            text.length > 150 &&
            (text.includes('"adPlacements"') || text.includes('"playerAds"') || text.includes('"adSlots"'))
          ) {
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
        // Fall back to original response
      }
      return response;
    };
  }

  const origJson = Response.prototype.json;
  Response.prototype.json = async function (...args) {
    const data = await origJson.apply(this, args);
    if (enabled && data && typeof data === 'object') {
      const stripped = stripAds(data);
      if (stripped > 0) notifyBlocked(stripped);
    }
    return data;
  };

  const origJsonParse = JSON.parse;
  JSON.parse = function (text, reviver) {
    const parsed = origJsonParse.call(this, text, reviver);
    if (
      enabled &&
      typeof text === 'string' &&
      text.length > 200 &&
      (text.includes('"adPlacements"') ||
        text.includes('"playerAds"') ||
        text.includes('"adSlots"') ||
        text.includes('"adBreakParams"'))
    ) {
      const stripped = stripAds(parsed);
      if (stripped > 0) notifyBlocked(stripped);
    }
    return parsed;
  };

  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__teamxUrl = typeof url === 'string' ? url : '';
    return origOpen.call(this, method, url, ...rest);
  };
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    if (enabled && this.__teamxUrl && this.__teamxUrl.includes('/youtubei/v1/player/ad_break')) {
      notifyBlocked(1);
      try {
        Object.defineProperty(this, 'status', { value: 200 });
        Object.defineProperty(this, 'readyState', { value: 4 });
        Object.defineProperty(this, 'responseText', { value: '{"adPlacements":[],"playerAds":[]}' });
        Object.defineProperty(this, 'response', { value: '{"adPlacements":[],"playerAds":[]}' });
        queueMicrotask(() => {
          this.dispatchEvent(new Event('readystatechange'));
          this.dispatchEvent(new Event('load'));
          this.dispatchEvent(new Event('loadend'));
        });
        return;
      } catch {}
    }
    return origSend.apply(this, args);
  };

  window.addEventListener('teamx-adblock-state', (event) => {
    if (event && event.detail && typeof event.detail.enabled === 'boolean') {
      enabled = event.detail.enabled;
    }
  });
})();
