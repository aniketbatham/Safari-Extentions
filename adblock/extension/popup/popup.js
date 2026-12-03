(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.TeamXAdBlockCore;
  if (!ext || !core) return;

  const els = {
    globalEnabled: document.getElementById('globalEnabled'),
    blockYouTubeAds: document.getElementById('blockYouTubeAds'),
    blockSpotifyAds: document.getElementById('blockSpotifyAds'),
    blockTrackers: document.getElementById('blockTrackers'),
    cosmeticFiltering: document.getElementById('cosmeticFiltering'),
    blockPopups: document.getElementById('blockPopups'),
    pageBlocked: document.getElementById('pageBlocked'),
    totalBlocked: document.getElementById('totalBlocked'),
    siteHost: document.getElementById('siteHost'),
    statusPill: document.getElementById('statusPill'),
    siteToggleBtn: document.getElementById('siteToggleBtn'),
    customDomainInput: document.getElementById('customDomainInput'),
    addCustomDomainBtn: document.getElementById('addCustomDomainBtn'),
    customDomainList: document.getElementById('customDomainList'),
    feedUrlInput: document.getElementById('feedUrlInput'),
    checkUpdateBtn: document.getElementById('checkUpdateBtn'),
    updateMeta: document.getElementById('updateMeta'),
    updateBanner: document.getElementById('updateBanner'),
    updateTitle: document.getElementById('updateTitle'),
    updateNotes: document.getElementById('updateNotes'),
    downloadUpdateBtn: document.getElementById('downloadUpdateBtn'),
    shareBtn: document.getElementById('shareBtn'),
    shareFeedback: document.getElementById('shareFeedback'),
  };

  let activeTabId = null;
  let activeHost = '';
  let isSupportedPage = false;
  let settings = core.normalizeSettings(core.DEFAULT_SETTINGS);
  let updateInfo = null;

  function render() {
    els.globalEnabled.checked = settings.globalEnabled;
    els.blockYouTubeAds.checked = settings.blockYouTubeAds;
    els.blockSpotifyAds.checked = settings.blockSpotifyAds;
    els.blockTrackers.checked = settings.blockTrackers;
    els.cosmeticFiltering.checked = settings.cosmeticFiltering;
    els.blockPopups.checked = settings.blockPopups;

    if (!els.feedUrlInput.matches(':focus')) {
      els.feedUrlInput.value = settings.updateFeedUrl || '';
    }

    const cleanHost = core.normalizeHostname(activeHost);
    els.siteHost.textContent = cleanHost || 'Current page';

    const allowlisted = isSupportedPage && core.isSiteAllowlisted(settings, cleanHost);
    const activeOnSite = isSupportedPage && settings.globalEnabled && !allowlisted;

    if (!isSupportedPage) {
      els.statusPill.textContent = 'System page';
      els.statusPill.className = 'status-pill is-paused';
      els.siteToggleBtn.disabled = true;
      els.siteToggleBtn.textContent = 'Unavailable here';
      els.siteToggleBtn.className = 'site-btn';
    } else if (!settings.globalEnabled) {
      els.statusPill.textContent = 'Paused globally';
      els.statusPill.className = 'status-pill is-paused';
      els.siteToggleBtn.disabled = true;
      els.siteToggleBtn.textContent = 'Protection paused';
      els.siteToggleBtn.className = 'site-btn';
    } else if (allowlisted) {
      els.statusPill.textContent = 'Paused on site';
      els.statusPill.className = 'status-pill is-paused';
      els.siteToggleBtn.disabled = false;
      els.siteToggleBtn.textContent = 'Resume on this site';
      els.siteToggleBtn.className = 'site-btn is-resume';
    } else {
      els.statusPill.textContent = activeOnSite ? 'Protected' : 'Paused';
      els.statusPill.className = 'status-pill';
      els.siteToggleBtn.disabled = false;
      els.siteToggleBtn.textContent = 'Pause on this site';
      els.siteToggleBtn.className = 'site-btn';
    }

    renderCustomDomains();
    renderUpdateStatus();
  }

  function renderUpdateStatus() {
    const ver = ext.runtime?.getManifest ? ext.runtime.getManifest().version : '1.2.0';
    const remoteRulesNote =
      settings.remoteRulesVersion > 0 ? ` • Rules v${settings.remoteRulesVersion}` : '';
    if (!settings.updateFeedUrl) {
      els.updateMeta.textContent = `v${ver}${remoteRulesNote} • Paste feed URL for auto-updates`;
    } else if (updateInfo && updateInfo.checkedAt) {
      els.updateMeta.textContent = `v${ver}${remoteRulesNote} • Checked ${new Date(updateInfo.checkedAt).toLocaleTimeString()}`;
    } else {
      els.updateMeta.textContent = `v${ver}${remoteRulesNote} • Auto-check enabled`;
    }

    if (updateInfo && updateInfo.available && updateInfo.downloadUrl) {
      els.updateBanner.hidden = false;
      els.updateTitle.textContent = `v${updateInfo.latestVersion} available`;
      els.updateNotes.textContent = updateInfo.notes || 'New version ready to download';
    } else {
      els.updateBanner.hidden = true;
    }
  }

  function renderCustomDomains() {
    els.customDomainList.innerHTML = '';
    for (const domain of settings.customBlockedDomains) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      const label = document.createElement('span');
      label.textContent = domain;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.textContent = '×';
      removeBtn.title = `Unblock ${domain}`;
      removeBtn.addEventListener('click', () => {
        saveSettings({
          ...settings,
          customBlockedDomains: settings.customBlockedDomains.filter((d) => d !== domain),
        });
      });
      chip.append(label, removeBtn);
      els.customDomainList.appendChild(chip);
    }
  }

  function saveSettings(next) {
    settings = core.normalizeSettings(next);
    render();
    ext.storage.local.set(settings);
  }

  function loadStats() {
    ext.runtime.sendMessage({ type: 'ADBLOCK_GET_STATS', tabId: activeTabId }, (resp) => {
      if (ext.runtime.lastError || !resp) return;
      els.pageBlocked.textContent = Number(resp.pageBlocked || 0).toLocaleString();
      els.totalBlocked.textContent = Number(resp.totalBlocked || 0).toLocaleString();
    });
  }

  function handleCheckUpdates() {
    const feedUrl = core.normalizeFeedUrl(els.feedUrlInput.value);
    saveSettings({ ...settings, updateFeedUrl: feedUrl });
    if (!feedUrl) {
      els.updateMeta.textContent = 'Enter an https:// feed URL first';
      return;
    }
    els.updateMeta.textContent = 'Checking for updates...';
    ext.runtime.sendMessage({ type: 'ADBLOCK_CHECK_UPDATES' }, (res) => {
      if (ext.runtime.lastError || !res || !res.ok) {
        els.updateMeta.textContent = 'Could not reach update feed';
        return;
      }
      if (res.updateInfo) updateInfo = res.updateInfo;
      if (typeof res.remoteRulesVersion === 'number') {
        settings = core.normalizeSettings({ ...settings, remoteRulesVersion: res.remoteRulesVersion });
      }
      renderUpdateStatus();
    });
  }

  async function handleShare() {
    els.shareFeedback.textContent = 'Opening Mac Share Sheet...';
    try {
      if (ext.tabs && ext.tabs.create) {
        ext.tabs.create({ url: 'teamx-share://share' });
      } else {
        window.open('teamx-share://share');
      }
      setTimeout(() => {
        els.shareFeedback.textContent = '185+ Stealth Rules';
      }, 2500);
      return;
    } catch {
      // Fallback to clipboard text
    }
    try {
      await navigator.clipboard.writeText(
        'TEAM X Safari Extensions (AdBlock + Dark Mode) — TEAM-X-Safari-Extensions.zip'
      );
      els.shareFeedback.textContent = 'Share info copied!';
    } catch {
      els.shareFeedback.textContent = 'Share failed';
    }
  }

  function init() {
    ext.storage.local.get({ ...core.DEFAULT_SETTINGS, totalBlocked: 0, updateInfo: null }, (stored) => {
      settings = core.normalizeSettings(stored);
      updateInfo = stored.updateInfo || null;
      els.totalBlocked.textContent = Number(stored.totalBlocked || 0).toLocaleString();
      render();

      ext.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs && tabs[0];
        if (tab) {
          activeTabId = tab.id ?? null;
          if (tab.url) {
            try {
              const url = new URL(tab.url);
              if (url.protocol === 'http:' || url.protocol === 'https:') {
                activeHost = url.hostname;
                isSupportedPage = true;
              }
            } catch {
              isSupportedPage = false;
            }
          }
        }
        render();
        loadStats();
      });
    });

    els.globalEnabled.addEventListener('change', () => {
      saveSettings({ ...settings, globalEnabled: els.globalEnabled.checked });
    });
    els.blockYouTubeAds.addEventListener('change', () => {
      saveSettings({ ...settings, blockYouTubeAds: els.blockYouTubeAds.checked });
    });
    els.blockSpotifyAds.addEventListener('change', () => {
      saveSettings({ ...settings, blockSpotifyAds: els.blockSpotifyAds.checked });
    });
    els.blockTrackers.addEventListener('change', () => {
      saveSettings({ ...settings, blockTrackers: els.blockTrackers.checked });
    });
    els.cosmeticFiltering.addEventListener('change', () => {
      saveSettings({ ...settings, cosmeticFiltering: els.cosmeticFiltering.checked });
    });
    els.blockPopups.addEventListener('change', () => {
      saveSettings({ ...settings, blockPopups: els.blockPopups.checked });
    });

    els.addCustomDomainBtn.addEventListener('click', () => {
      const domain = core.normalizeHostname(els.customDomainInput.value);
      if (!domain || !domain.includes('.')) return;
      saveSettings({
        ...settings,
        customBlockedDomains: [...settings.customBlockedDomains, domain],
      });
      els.customDomainInput.value = '';
    });

    els.siteToggleBtn.addEventListener('click', () => {
      const cleanHost = core.normalizeHostname(activeHost);
      if (!cleanHost) return;

      const isCurrentlyAllowlisted = core.isSiteAllowlisted(settings, cleanHost);
      const nextList = isCurrentlyAllowlisted
        ? settings.allowlistedSites.filter((h) => h !== cleanHost && !cleanHost.endsWith(`.${h}`))
        : [...settings.allowlistedSites, cleanHost];

      saveSettings({ ...settings, allowlistedSites: nextList });
    });

    els.checkUpdateBtn.addEventListener('click', handleCheckUpdates);
    els.downloadUpdateBtn.addEventListener('click', () => {
      if (updateInfo && updateInfo.downloadUrl && ext.tabs?.create) {
        ext.tabs.create({ url: updateInfo.downloadUrl });
      }
    });
    els.shareBtn.addEventListener('click', handleShare);
  }

  init();
})();
