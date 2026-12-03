(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.TeamXSoundBoostCore;
  if (!ext || !core) return;

  let currentSettings = core.normalizeSettings(core.DEFAULT_SETTINGS);
  let activeProfile = core.normalizeProfile(core.DEFAULT_PROFILE);
  let isPerSite = false;
  let lastMediaCount = 0;
  let lastCtxState = 'idle';

  function injectMainWorldScript() {
    if (document.documentElement?.dataset?.teamxSbMain === '1') return;
    if (document.getElementById('teamx-sb-main-loader')) return;
    try {
      const target = document.head || document.documentElement;
      if (!target) return;
      const script = document.createElement('script');
      script.id = 'teamx-sb-main-loader';
      script.src = ext.runtime.getURL('scripts/soundboost-main.js');
      script.async = false;
      script.onload = () => {
        script.remove();
        pushProfileToMain();
      };
      script.onerror = () => script.remove();
      target.appendChild(script);
    } catch {
      // Handled by background scripting.executeScript
    }
  }

  function pushProfileToMain() {
    window.dispatchEvent(
      new CustomEvent('teamx-soundboost-profile', { detail: activeProfile })
    );
  }

  function refreshFromSettings(raw) {
    currentSettings = core.normalizeSettings(raw);
    const resolved = core.resolveEffectiveProfile(currentSettings, location.hostname);
    activeProfile = resolved.profile;
    isPerSite = resolved.isPerSite;
    pushProfileToMain();
  }

  window.addEventListener('message', (event) => {
    if (
      event.source === window &&
      event.data &&
      event.data.source === 'teamx-soundboost-main' &&
      event.data.type === 'SB_STATE'
    ) {
      lastMediaCount = Number(event.data.mediaCount) || 0;
      lastCtxState = String(event.data.ctxState || 'idle');
    }
  });

  if (document.documentElement) {
    injectMainWorldScript();
  } else {
    document.addEventListener('DOMContentLoaded', injectMainWorldScript, { once: true });
  }

  ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
    if (ext.runtime && ext.runtime.lastError) return;
    refreshFromSettings(stored);
  });

  if (ext.storage && ext.storage.onChanged) {
    ext.storage.onChanged.addListener((_changes, area) => {
      if (area !== 'local') return;
      ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
        if (ext.runtime && ext.runtime.lastError) return;
        refreshFromSettings(stored);
      });
    });
  }

  if (ext.runtime && ext.runtime.onMessage) {
    ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;

      if (msg.type === 'SOUNDBOOST_GET_STATUS') {
        injectMainWorldScript();
        pushProfileToMain();
        window.dispatchEvent(new CustomEvent('teamx-soundboost-ping'));
        const domCount = document.querySelectorAll('audio, video').length;
        sendResponse({
          hostname: core.normalizeHostname(location.hostname),
          mediaCount: Math.max(lastMediaCount, domCount),
          ctxState: lastCtxState,
          profile: activeProfile,
          isPerSite,
        });
        return true;
      }

      if (msg.type === 'SOUNDBOOST_APPLY_PROFILE' && msg.profile) {
        activeProfile = core.normalizeProfile(msg.profile);
        injectMainWorldScript();
        pushProfileToMain();
        const domCount = document.querySelectorAll('audio, video').length;
        sendResponse({
          mediaCount: Math.max(lastMediaCount, domCount),
          ctxState: lastCtxState,
          profile: activeProfile,
        });
        return true;
      }

      return false;
    });
  }
})();
