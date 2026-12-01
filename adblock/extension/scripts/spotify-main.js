(function () {
  'use strict';

  const SPOTIFY_AD_KEYS = ['ads', 'ad_slots', 'adSlots', 'adPlacements', 'ad_breaks'];
  const trackedMedia = new Set();
  let enabled = true;
  let adActive = false;

  function notifyBlocked(count) {
    if (!count || count <= 0) return;
    try {
      window.postMessage({ source: 'teamx-adblock-spotify', type: 'SPOTIFY_AD_BLOCKED', count }, '*');
    } catch {
      // Ignore postMessage failure
    }
  }

  function isSpotifyAdUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return (
      url.includes('spclient.wg.spotify.com/ads') ||
      url.includes('spclient.wg.spotify.com/ad-logic') ||
      url.includes('spclient.wg.spotify.com/gabo-receiver-service') ||
      url.includes('adevent.spotify.com') ||
      url.includes('ads-fa.spotify.com') ||
      url.includes('pixel.spotify.com') ||
      url.includes('analytics.spotify.com') ||
      url.includes('/ad-logic/') ||
      url.includes('/ads/v')
    );
  }

  function stripSpotifyAds(obj, visited = new WeakSet()) {
    if (!enabled || !obj || typeof obj !== 'object') return 0;
    if (visited.has(obj)) return 0;
    visited.add(obj);

    let count = 0;
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        count += stripSpotifyAds(obj[i], visited);
      }
      return count;
    }

    for (const key of SPOTIFY_AD_KEYS) {
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        const val = obj[key];
        if (Array.isArray(val) && val.length > 0) {
          count += val.length;
          obj[key] = [];
        } else if (val && typeof val === 'object' && Object.keys(val).length > 0) {
          count += 1;
          obj[key] = {};
        }
      }
    }

    for (const nested of ['state', 'playback', 'context', 'track']) {
      if (obj[nested] && typeof obj[nested] === 'object') {
        count += stripSpotifyAds(obj[nested], visited);
      }
    }
    return count;
  }

  // Track detached Audio() instances created by Spotify Web Player
  const OrigAudio = window.Audio;
  if (typeof OrigAudio === 'function') {
    window.Audio = function (...args) {
      const audio = new OrigAudio(...args);
      trackedMedia.add(audio);
      return audio;
    };
    window.Audio.prototype = OrigAudio.prototype;
  }

  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    trackedMedia.add(this);
    if (enabled && adActive) {
      fastSkipMedia(this);
    }
    return origPlay.apply(this, args);
  };

  function fastSkipMedia(media) {
    if (!media) return;
    try {
      if (!media.muted) media.muted = true;
      if (Number.isFinite(media.duration) && media.duration > 0 && media.currentTime < media.duration - 0.15) {
        media.currentTime = media.duration;
      } else if (media.playbackRate < 16) {
        media.playbackRate = 16;
      }
    } catch {
      // Ignore media state restrictions
    }
  }

  function restoreMedia(media) {
    if (!media) return;
    try {
      if (media.playbackRate !== 1) media.playbackRate = 1;
      if (media.muted) media.muted = false;
    } catch {
      // Ignore
    }
  }

  // Intercept fetch for Spotify ad scheduling/telemetry calls
  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = async function (...args) {
      if (!enabled) return origFetch.apply(this, args);

      const reqUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
      if (isSpotifyAdUrl(reqUrl)) {
        notifyBlocked(1);
        return new Response('{}', {
          status: 200,
          statusText: 'OK',
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const response = await origFetch.apply(this, args);
      try {
        if (reqUrl.includes('spotify.com') && (reqUrl.includes('/state') || reqUrl.includes('/melody') || reqUrl.includes('/connect-state'))) {
          const clone = response.clone();
          const text = await clone.text();
          if (text && (text.includes('"ad_slots"') || text.includes('"adSlots"') || text.includes('"ads"'))) {
            const data = JSON.parse(text);
            const stripped = stripSpotifyAds(data);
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

  // Intercept XHR for Spotify ad calls
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this._teamxUrl = typeof url === 'string' ? url : String(url || '');
    return origOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    if (enabled && isSpotifyAdUrl(this._teamxUrl)) {
      notifyBlocked(1);
      try {
        Object.defineProperty(this, 'readyState', { value: 4 });
        Object.defineProperty(this, 'status', { value: 200 });
        Object.defineProperty(this, 'responseText', { value: '{}' });
        Object.defineProperty(this, 'response', { value: '{}' });
        setTimeout(() => {
          this.dispatchEvent(new Event('readystatechange'));
          this.dispatchEvent(new Event('load'));
        }, 0);
      } catch {
        // Fallback if non-configurable
      }
      return;
    }
    return origSend.apply(this, args);
  };

  window.addEventListener('teamx-spotify-state', (event) => {
    if (!event || !event.detail) return;
    if (typeof event.detail.enabled === 'boolean') {
      enabled = event.detail.enabled;
    }
    if (typeof event.detail.adActive === 'boolean') {
      const wasActive = adActive;
      adActive = event.detail.adActive;
      const allMedia = new Set([...trackedMedia, ...document.querySelectorAll('audio, video')]);
      if (enabled && adActive) {
        allMedia.forEach(fastSkipMedia);
      } else if (wasActive && !adActive) {
        allMedia.forEach(restoreMedia);
      }
    }
  });
})();
