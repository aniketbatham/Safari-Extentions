(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.NocturneCore;
  if (!ext || !core) return;

  const els = {
    globalEnabled: document.getElementById('globalEnabled'),
    skipDarkSites: document.getElementById('skipDarkSites'),
    siteHost: document.getElementById('siteHost'),
    statusPill: document.getElementById('statusPill'),
    brightness: document.getElementById('brightness'),
    brightnessValue: document.getElementById('brightnessValue'),
    contrast: document.getElementById('contrast'),
    contrastValue: document.getElementById('contrastValue'),
    sepia: document.getElementById('sepia'),
    sepiaValue: document.getElementById('sepiaValue'),
    resetBtn: document.getElementById('resetBtn'),
    shareBtn: document.getElementById('shareBtn'),
    overrideBtns: Array.from(document.querySelectorAll('[data-override]')),
    modeBtns: Array.from(document.querySelectorAll('[data-mode]')),
  };

  let activeTabId = null;
  let activeHost = '';
  let pageIsDark = false;
  let isSupportedPage = false;
  let settings = core.normalizeSettings(core.DEFAULT_SETTINGS);

  function statusLabel(decision) {
    if (!isSupportedPage) return { text: 'Restricted page', cls: '' };
    switch (decision.reason) {
      case 'site-on':
        return { text: 'Forced On', cls: 'is-on' };
      case 'auto-on':
        return { text: 'Dark On', cls: 'is-on' };
      case 'already-dark':
        return { text: 'Already dark', cls: '' };
      case 'site-off':
        return { text: 'Off on site', cls: 'is-off' };
      case 'global-off':
        return { text: 'Paused', cls: 'is-off' };
      case 'fullscreen':
        return { text: 'Fullscreen', cls: '' };
      default:
        return { text: 'Ready', cls: '' };
    }
  }

  function render() {
    els.globalEnabled.checked = settings.globalEnabled;
    els.skipDarkSites.checked = settings.skipDarkSites;

    els.brightness.value = String(settings.brightness);
    els.brightnessValue.textContent = `${settings.brightness}%`;
    els.contrast.value = String(settings.contrast);
    els.contrastValue.textContent = `${settings.contrast}%`;
    els.sepia.value = String(settings.sepia);
    els.sepiaValue.textContent = `${settings.sepia}%`;

    const currentOverride =
      activeHost && settings.siteOverrides[activeHost]
        ? settings.siteOverrides[activeHost]
        : 'auto';

    for (const btn of els.overrideBtns) {
      btn.disabled = !isSupportedPage || !activeHost;
      btn.classList.toggle('is-active', btn.dataset.override === currentOverride);
    }

    for (const btn of els.modeBtns) {
      btn.classList.toggle('is-active', btn.dataset.mode === settings.mode);
    }

    els.siteHost.textContent = activeHost || 'Current page';

    const decision = core.resolvePageDecision({
      settings,
      hostname: activeHost,
      pageIsDark,
      isFullscreen: false,
    });
    const badge = statusLabel(decision);
    els.statusPill.textContent = badge.text;
    els.statusPill.className = `status-pill ${badge.cls}`.trim();
  }

  function saveAndSync(nextSettings) {
    settings = core.normalizeSettings(nextSettings);
    render();
    ext.storage.local.set(settings);

    if (activeTabId !== null && isSupportedPage) {
      try {
        ext.tabs.sendMessage(
          activeTabId,
          { type: 'NOCTURNE_APPLY_SETTINGS', settings },
          () => {
            void ext.runtime.lastError;
          }
        );
      } catch {
        // Ignore if content script is unavailable on the tab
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
              activeHost = parsed.hostname;
              isSupportedPage = true;
            }
          } catch {
            isSupportedPage = false;
          }
        }
        render();

        if (activeTabId !== null && isSupportedPage) {
          try {
            ext.tabs.sendMessage(activeTabId, { type: 'NOCTURNE_GET_STATUS' }, (resp) => {
              if (ext.runtime.lastError || !resp) return;
              if (resp.hostname) activeHost = resp.hostname;
              pageIsDark = Boolean(resp.pageIsDark);
              render();
            });
          } catch {
            // Tab hasn't loaded content script yet
          }
        }
      });
    });

    els.globalEnabled.addEventListener('change', () => {
      saveAndSync({ ...settings, globalEnabled: els.globalEnabled.checked });
    });

    els.skipDarkSites.addEventListener('change', () => {
      saveAndSync({ ...settings, skipDarkSites: els.skipDarkSites.checked });
    });

    for (const btn of els.overrideBtns) {
      btn.addEventListener('click', () => {
        if (!activeHost) return;
        const nextOverrides = { ...settings.siteOverrides };
        const choice = btn.dataset.override;
        if (choice === 'auto') {
          delete nextOverrides[activeHost];
        } else {
          nextOverrides[activeHost] = choice;
        }
        saveAndSync({ ...settings, siteOverrides: nextOverrides });
      });
    }

    for (const btn of els.modeBtns) {
      btn.addEventListener('click', () => {
        saveAndSync({ ...settings, mode: btn.dataset.mode });
      });
    }

    for (const key of ['brightness', 'contrast', 'sepia']) {
      els[key].addEventListener('input', () => {
        saveAndSync({ ...settings, [key]: Number(els[key].value) });
      });
    }

    els.resetBtn.addEventListener('click', () => {
      saveAndSync({
        ...core.DEFAULT_SETTINGS,
        siteOverrides: settings.siteOverrides,
      });
    });

    if (els.shareBtn) {
      els.shareBtn.addEventListener('click', async () => {
        els.shareBtn.textContent = 'Opening Share...';
        try {
          if (ext.tabs && ext.tabs.create) {
            ext.tabs.create({ url: 'teamx-share://share' });
          } else {
            window.open('teamx-share://share');
          }
          setTimeout(() => {
            els.shareBtn.textContent = 'Share Extensions';
          }, 2200);
          return;
        } catch {
          // Fallback to clipboard text
        }
        try {
          await navigator.clipboard.writeText(
            'TEAM X Safari Extensions (Dark Mode + AdBlock) — TEAM-X-Safari-Extensions.zip'
          );
          els.shareBtn.textContent = 'Copied!';
        } catch {
          els.shareBtn.textContent = 'Share Extensions';
        }
      });
    }
  }

  init();
})();
