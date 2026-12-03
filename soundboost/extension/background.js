(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  if (!ext) return;

  if (ext.tabs) {
    ext.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status !== 'loading') return;
      const url = tab?.url || changeInfo.url || '';
      if (!/^https?:\/\//i.test(url)) return;

      if (ext.scripting && ext.scripting.executeScript) {
        try {
          ext.scripting.executeScript(
            {
              target: { tabId, allFrames: true },
              world: 'MAIN',
              injectImmediately: true,
              files: ['scripts/soundboost-main.js'],
            },
            () => {
              void ext.runtime.lastError;
            }
          );
        } catch {
          // Fallback script tag handled in content.js
        }
      }
    });
  }
})();
