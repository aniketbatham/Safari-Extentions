(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  if (!ext) return;

  const DEFAULT_OVERRIDES = {};

  function toggleCurrentSite(tab) {
    if (!tab || !tab.url) return;
    let hostname = '';
    try {
      const url = new URL(tab.url);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
      hostname = url.hostname;
    } catch {
      return;
    }
    if (!hostname) return;

    ext.storage.local.get({ globalEnabled: true, siteOverrides: DEFAULT_OVERRIDES }, (stored) => {
      const overrides = { ...(stored.siteOverrides || {}) };
      const current = overrides[hostname];

      if (current === 'off') {
        overrides[hostname] = 'on';
      } else if (current === 'on') {
        overrides[hostname] = 'off';
      } else {
        overrides[hostname] = stored.globalEnabled ? 'off' : 'on';
      }

      ext.storage.local.set({ siteOverrides: overrides });
    });
  }

  if (ext.commands && ext.commands.onCommand) {
    ext.commands.onCommand.addListener((command) => {
      if (command !== 'toggle-site') return;
      ext.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs && tabs[0]) {
          toggleCurrentSite(tabs[0]);
        }
      });
    });
  }
})();
