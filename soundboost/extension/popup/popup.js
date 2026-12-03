(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.TeamXSoundBoostCore;
  if (!ext || !core) return;

  const els = {
    mediaPill: document.getElementById('mediaPill'),
    siteHost: document.getElementById('siteHost'),
    gainReadout: document.getElementById('gainReadout'),
    gainSlider: document.getElementById('gainSlider'),
    limiterToggle: document.getElementById('limiterToggle'),
    bassToggle: document.getElementById('bassToggle'),
    voiceToggle: document.getElementById('voiceToggle'),
    monoToggle: document.getElementById('monoToggle'),
    resetBtn: document.getElementById('resetBtn'),
    shareBtn: document.getElementById('shareBtn'),
    scopeBtns: Array.from(document.querySelectorAll('[data-scope]')),
    presetBtns: Array.from(document.querySelectorAll('[data-preset]')),
  };

  let activeTabId = null;
  let activeHost = '';
  let mediaCount = 0;
  let ctxState = 'idle';
  let scope = 'site'; // 'site' | 'global'
  let settings = core.normalizeSettings(core.DEFAULT_SETTINGS);

  function currentProfile() {
    if (scope === 'site' && activeHost) {
      return core.resolveEffectiveProfile(settings, activeHost).profile;
    }
    return settings.globalProfile;
  }

  function render() {
    const profile = currentProfile();
    els.siteHost.textContent = scope === 'site' && activeHost ? activeHost : 'All Websites';
    els.gainSlider.value = String(profile.gainPercent);
    els.gainReadout.textContent = `${profile.gainPercent}%`;
    els.limiterToggle.checked = profile.limiter;
    els.bassToggle.checked = profile.bassBoost;
    els.voiceToggle.checked = profile.voiceClarity;
    els.monoToggle.checked = profile.mono;

    for (const btn of els.scopeBtns) {
      btn.disabled = btn.dataset.scope === 'site' && !activeHost;
      btn.classList.toggle('is-active', btn.dataset.scope === scope);
    }

    for (const btn of els.presetBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.preset) === profile.gainPercent);
    }

    els.mediaPill.textContent =
      ctxState === 'suspended'
        ? 'Tap page'
        : mediaCount > 0
          ? `${mediaCount} media`
          : 'No media';
  }

  function updateProfile(patch) {
    const nextProfile = core.normalizeProfile({ ...currentProfile(), ...patch });
    if (scope === 'site' && activeHost) {
      settings = core.normalizeSettings({
        ...settings,
        siteProfiles: { ...settings.siteProfiles, [activeHost]: nextProfile },
      });
    } else {
      settings = core.normalizeSettings({
        ...settings,
        globalProfile: nextProfile,
      });
    }

    render();
    ext.storage.local.set(settings);

    if (activeTabId !== null) {
      try {
        ext.tabs.sendMessage(
          activeTabId,
          { type: 'SOUNDBOOST_APPLY_PROFILE', profile: nextProfile },
          () => {
            void ext.runtime.lastError;
          }
        );
      } catch {
        // Ignore unavailable tab
      }
    }
  }

  function init() {
    ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
      settings = core.normalizeSettings(stored);
      render();

      ext.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (!tab) return;
        activeTabId = tab.id ?? null;

        if (tab.url) {
          try {
            const parsed = new URL(tab.url);
            if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
              activeHost = core.normalizeHostname(parsed.hostname);
            }
          } catch {
            activeHost = '';
          }
        }
        if (!activeHost) scope = 'global';
        render();

        if (activeTabId !== null) {
          try {
            ext.tabs.sendMessage(activeTabId, { type: 'SOUNDBOOST_GET_STATUS' }, (resp) => {
              if (ext.runtime.lastError || !resp) return;
              if (resp.hostname) activeHost = resp.hostname;
              mediaCount = Number(resp.mediaCount) || 0;
              ctxState = String(resp.ctxState || 'idle');
              render();
            });
          } catch {
            // Ignore
          }
        }
      });
    });

    for (const btn of els.scopeBtns) {
      btn.addEventListener('click', () => {
        scope = btn.dataset.scope === 'global' ? 'global' : 'site';
        render();
      });
    }

    for (const btn of els.presetBtns) {
      btn.addEventListener('click', () => {
        updateProfile({ gainPercent: Number(btn.dataset.preset) });
      });
    }

    els.gainSlider.addEventListener('input', () => {
      updateProfile({ gainPercent: Number(els.gainSlider.value) });
    });

    els.limiterToggle.addEventListener('change', () => {
      updateProfile({ limiter: els.limiterToggle.checked });
    });
    els.bassToggle.addEventListener('change', () => {
      updateProfile({ bassBoost: els.bassToggle.checked });
    });
    els.voiceToggle.addEventListener('change', () => {
      updateProfile({ voiceClarity: els.voiceToggle.checked });
    });
    els.monoToggle.addEventListener('change', () => {
      updateProfile({ mono: els.monoToggle.checked });
    });

    els.resetBtn.addEventListener('click', () => {
      if (scope === 'site' && activeHost) {
        const nextSites = { ...settings.siteProfiles };
        delete nextSites[activeHost];
        settings = core.normalizeSettings({ ...settings, siteProfiles: nextSites });
        render();
        ext.storage.local.set(settings);
        if (activeTabId !== null) {
          ext.tabs.sendMessage(
            activeTabId,
            { type: 'SOUNDBOOST_APPLY_PROFILE', profile: settings.globalProfile },
            () => {
              void ext.runtime.lastError;
            }
          );
        }
      } else {
        updateProfile({ ...core.DEFAULT_PROFILE });
      }
    });

    els.shareBtn.addEventListener('click', () => {
      if (ext.tabs && ext.tabs.create) {
        ext.tabs.create({ url: 'teamx-share://share' });
      } else {
        window.open('teamx-share://share');
      }
    });
  }

  init();
})();
