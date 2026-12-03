(function () {
  'use strict';

  importScripts('shared/adblock-core.js');

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.TeamXAdBlockCore;
  if (!ext || !core) return;

  const UPDATE_INTERVAL_MS = 12 * 60 * 60 * 1000;
  const tabBlockedCounts = new Map();
  let totalBlocked = 0;

  function updateBadge(tabId) {
    if (tabId === undefined || tabId === null || !ext.action) return;
    const count = tabBlockedCounts.get(tabId) || 0;
    const text = count > 0 ? (count > 99 ? '99+' : String(count)) : '';
    try {
      ext.action.setBadgeText({ tabId, text });
      ext.action.setBadgeBackgroundColor({ tabId, color: '#e13a48' });
    } catch {
      // Ignore if tab closed
    }
  }

  async function syncNetRequestRules(rawSettings) {
    const settings = core.normalizeSettings(rawSettings);
    if (!ext.declarativeNetRequest) return;

    const enableRulesetIds = [];
    const disableRulesetIds = [];

    if (settings.globalEnabled) {
      enableRulesetIds.push('ads_ruleset');
      if (settings.blockTrackers) {
        enableRulesetIds.push('trackers_ruleset');
      } else {
        disableRulesetIds.push('trackers_ruleset');
      }
    } else {
      disableRulesetIds.push('ads_ruleset', 'trackers_ruleset');
    }

    try {
      await ext.declarativeNetRequest.updateEnabledRulesets({
        enableRulesetIds,
        disableRulesetIds,
      });
    } catch {
      // Ignore in environments without DNR rulesets
    }

    try {
      const existing = await ext.declarativeNetRequest.getDynamicRules();
      const removeRuleIds = existing.map((r) => r.id);
      const allowRules = core.buildDynamicAllowRules(settings.allowlistedSites);
      const customBlockRules = settings.globalEnabled
        ? core.buildCustomBlockRules(settings.customBlockedDomains)
        : [];
      const remoteBlockRules = settings.globalEnabled
        ? core.buildRemoteBlockRules(settings.remoteBlockedDomains)
        : [];
      await ext.declarativeNetRequest.updateDynamicRules({
        removeRuleIds,
        addRules: [...allowRules, ...customBlockRules, ...remoteBlockRules],
      });

      if (settings.globalEnabled) {
        const dynamicScopedRules = [
          {
            id: 9001,
            priority: 1,
            action: { type: 'block' },
            condition: {
              urlFilter: '||redirector.googlevideo.com^',
              excludedInitiatorDomains: [
                'youtube.com',
                'www.youtube.com',
                'm.youtube.com',
                'music.youtube.com',
                'youtu.be',
                'youtube-nocookie.com',
              ],
              resourceTypes: ['script', 'image', 'xmlhttprequest', 'sub_frame', 'media', 'ping', 'other'],
            },
          },
        ];
        if (settings.blockTrackers) {
          const metaExcludes = [
            'instagram.com',
            'www.instagram.com',
            'facebook.com',
            'www.facebook.com',
            'threads.net',
            'www.threads.net',
            'messenger.com',
          ];
          dynamicScopedRules.push(
            {
              id: 9002,
              priority: 1,
              action: { type: 'block' },
              condition: {
                urlFilter: '||connect.facebook.net^',
                excludedInitiatorDomains: metaExcludes,
                resourceTypes: ['script', 'image', 'xmlhttprequest', 'sub_frame', 'ping', 'other'],
              },
            },
            {
              id: 9003,
              priority: 1,
              action: { type: 'block' },
              condition: {
                urlFilter: '||graph.facebook.com^',
                excludedInitiatorDomains: metaExcludes,
                resourceTypes: ['script', 'image', 'xmlhttprequest', 'sub_frame', 'ping', 'other'],
              },
            }
          );
        }
        try {
          await ext.declarativeNetRequest.updateDynamicRules({
            removeRuleIds: [9001, 9002, 9003],
            addRules: dynamicScopedRules,
          });
        } catch {
          // Ignore if Safari version predates excludedInitiatorDomains
        }
      }
    } catch {
      // Ignore dynamic rule errors on unsupported platforms
    }
  }

  async function checkForRemoteUpdates(force = false) {
    return new Promise((resolve) => {
      ext.storage.local.get({ ...core.DEFAULT_SETTINGS, lastUpdateCheckAt: 0 }, async (stored) => {
        if (ext.runtime && ext.runtime.lastError) {
          resolve({ ok: false, reason: 'storage-error' });
          return;
        }
        const settings = core.normalizeSettings(stored);
        const feedUrl = settings.updateFeedUrl;
        if (!feedUrl) {
          resolve({ ok: false, reason: 'no-feed-url' });
          return;
        }

        const now = Date.now();
        const lastCheck = Number(stored.lastUpdateCheckAt) || 0;
        if (!force && now - lastCheck < UPDATE_INTERVAL_MS) {
          resolve({ ok: true, skipped: true });
          return;
        }

        const currentVersion = ext.runtime.getManifest ? ext.runtime.getManifest().version : '1.2.0';
        const nextStorage = { lastUpdateCheckAt: now };

        try {
          const verRes = await fetch(`${feedUrl}/version.json?t=${now}`, { cache: 'no-store' });
          if (verRes.ok) {
            const verJson = await verRes.json();
            const latest = String(verJson.adblockVersion || currentVersion);
            const hasUpdate = core.compareSemver(latest, currentVersion) > 0;
            nextStorage.updateInfo = {
              available: hasUpdate,
              latestVersion: latest,
              downloadUrl: typeof verJson.downloadUrl === 'string' ? verJson.downloadUrl : '',
              notes: typeof verJson.notes === 'string' ? verJson.notes : '',
              checkedAt: now,
            };
          }
        } catch {
          // Version endpoint unreachable; still attempt rules endpoint
        }

        try {
          const rulesRes = await fetch(`${feedUrl}/remote-rules.json?t=${now}`, { cache: 'no-store' });
          if (rulesRes.ok) {
            const rulesJson = await rulesRes.json();
            const remoteVer = Number(rulesJson.rulesVersion) || 0;
            if (remoteVer >= settings.remoteRulesVersion) {
              nextStorage.remoteRulesVersion = remoteVer;
              if (Array.isArray(rulesJson.blockDomains)) {
                nextStorage.remoteBlockedDomains = rulesJson.blockDomains;
              }
              if (Array.isArray(rulesJson.cosmeticSelectors)) {
                nextStorage.remoteCosmeticSelectors = core.sanitizeCssSelectors(rulesJson.cosmeticSelectors);
              }
            }
          }
        } catch {
          // Rules endpoint unreachable
        }

        ext.storage.local.set(nextStorage, () => {
          resolve({ ok: true, ...nextStorage });
        });
      });
    });
  }

  async function registerMainWorldScripts() {
    if (!ext.scripting || !ext.scripting.registerContentScripts) return;
    const scripts = [
      {
        id: 'teamx-anti-adblock-main',
        matches: ['<all_urls>'],
        js: ['scripts/anti-adblock-main.js'],
        runAt: 'document_start',
        world: 'MAIN',
        allFrames: false,
      },
      {
        id: 'teamx-youtube-main',
        matches: ['*://*.youtube.com/*', '*://youtube.com/*'],
        js: ['scripts/youtube-main.js'],
        runAt: 'document_start',
        world: 'MAIN',
        allFrames: false,
      },
      {
        id: 'teamx-spotify-main',
        matches: ['*://open.spotify.com/*'],
        js: ['scripts/spotify-main.js'],
        runAt: 'document_start',
        world: 'MAIN',
        allFrames: false,
      },
    ];
    try {
      await ext.scripting.unregisterContentScripts({
        ids: scripts.map((s) => s.id),
      });
    } catch {
      // Not registered yet
    }
    try {
      await ext.scripting.registerContentScripts(scripts);
    } catch {
      // Fallback remains active via tabs.onUpdated + isolated <script src>
    }
  }

  function loadAndSync() {
    ext.storage.local.get({ ...core.DEFAULT_SETTINGS, totalBlocked: 0 }, (stored) => {
      if (ext.runtime && ext.runtime.lastError) return;
      totalBlocked = Number(stored.totalBlocked) || 0;
      void syncNetRequestRules(stored);
      void registerMainWorldScripts();
      void checkForRemoteUpdates(false);
    });
  }

  loadAndSync();

  if (ext.runtime && ext.runtime.onInstalled) {
    ext.runtime.onInstalled.addListener(() => {
      loadAndSync();
    });
  }

  if (ext.storage && ext.storage.onChanged) {
    ext.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      const relevantKeys = [
        'globalEnabled',
        'blockTrackers',
        'allowlistedSites',
        'customBlockedDomains',
        'remoteBlockedDomains',
      ];
      if (relevantKeys.some((k) => Object.prototype.hasOwnProperty.call(changes, k))) {
        ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
          if (ext.runtime && ext.runtime.lastError) return;
          void syncNetRequestRules(stored);
        });
      }
    });
  }

  if (ext.tabs) {
    ext.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status === 'loading') {
        tabBlockedCounts.set(tabId, 0);
        updateBadge(tabId);
        void checkForRemoteUpdates(false);

        const url = tab?.url || changeInfo.url || '';
        if (ext.scripting && ext.scripting.executeScript && /^https?:\/\//i.test(url)) {
          try {
            ext.scripting.executeScript(
              {
                target: { tabId },
                world: 'MAIN',
                injectImmediately: true,
                files: ['scripts/anti-adblock-main.js'],
              },
              () => {
                void ext.runtime.lastError;
              }
            );
          } catch {
            // Ignore if scripting world:MAIN is unavailable
          }

          if (url.includes('youtube.com/')) {
            try {
              ext.scripting.executeScript(
                {
                  target: { tabId },
                  world: 'MAIN',
                  injectImmediately: true,
                  files: ['scripts/youtube-main.js'],
                },
                () => {
                  void ext.runtime.lastError;
                }
              );
            } catch {
              // Ignore if scripting world:MAIN is unavailable
            }
          } else if (url.includes('open.spotify.com/')) {
            try {
              ext.scripting.executeScript(
                {
                  target: { tabId },
                  world: 'MAIN',
                  injectImmediately: true,
                  files: ['scripts/spotify-main.js'],
                },
                () => {
                  void ext.runtime.lastError;
                }
              );
            } catch {
              // Ignore if scripting world:MAIN is unavailable
            }
          }
        }
      }
    });

    ext.tabs.onRemoved.addListener((tabId) => {
      tabBlockedCounts.delete(tabId);
    });
  }

  if (ext.runtime && ext.runtime.onMessage) {
    ext.runtime.onMessage.addListener((message, sender, sendResponse) => {
      if (!message || typeof message !== 'object') return false;

      if (message.type === 'ADBLOCK_RECORD_BLOCK') {
        const inc = Math.max(1, Number(message.count) || 1);
        totalBlocked += inc;
        if (sender && sender.tab && sender.tab.id !== undefined) {
          const tabId = sender.tab.id;
          tabBlockedCounts.set(tabId, (tabBlockedCounts.get(tabId) || 0) + inc);
          updateBadge(tabId);
        }
        ext.storage.local.set({ totalBlocked });
        sendResponse({ ok: true, totalBlocked });
        return true;
      }

      if (message.type === 'ADBLOCK_GET_STATS') {
        const tabId = message.tabId;
        const pageCount = tabId !== undefined && tabId !== null ? tabBlockedCounts.get(tabId) || 0 : 0;
        sendResponse({ pageBlocked: pageCount, totalBlocked });
        return true;
      }

      if (message.type === 'ADBLOCK_CHECK_UPDATES') {
        checkForRemoteUpdates(true).then((res) => sendResponse(res));
        return true;
      }

      return false;
    });
  }
})();
