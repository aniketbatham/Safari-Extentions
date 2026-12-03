import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EXT_DIR = path.join(ROOT, 'extension');

const core = require(path.join(EXT_DIR, 'shared', 'adblock-core.js'));

test('manifest.json is valid MV3 with DNR rulesets, icons, and scripts', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT_DIR, 'manifest.json'), 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'AdBlock by TEAM X');
  assert.ok(manifest.permissions.includes('declarativeNetRequest'));
  assert.ok(fs.existsSync(path.join(EXT_DIR, manifest.action.default_popup)));
  assert.ok(fs.existsSync(path.join(EXT_DIR, manifest.background.service_worker)));

  for (const iconPath of Object.values(manifest.icons)) {
    const full = path.join(EXT_DIR, iconPath);
    assert.ok(fs.existsSync(full), `Missing icon: ${iconPath}`);
    const header = fs.readFileSync(full).subarray(0, 8);
    assert.deepEqual(header, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }

  for (const cs of manifest.content_scripts) {
    assert.equal(cs.world, undefined, 'Avoid manifest world key for Safari compatibility');
    for (const jsFile of cs.js) {
      assert.ok(fs.existsSync(path.join(EXT_DIR, jsFile)), `Missing script: ${jsFile}`);
    }
  }

  const exposedResources = manifest.web_accessible_resources?.flatMap((r) => r.resources) || [];
  assert.ok(exposedResources.includes('scripts/youtube-main.js'));
  assert.ok(exposedResources.includes('scripts/spotify-main.js'));
  assert.ok(exposedResources.includes('scripts/anti-adblock-main.js'));
  assert.ok(fs.existsSync(path.join(EXT_DIR, 'scripts/youtube-main.js')));
  assert.ok(fs.existsSync(path.join(EXT_DIR, 'scripts/spotify-main.js')));
  assert.ok(fs.existsSync(path.join(EXT_DIR, 'scripts/spotify-cosmetic.js')));
  assert.ok(fs.existsSync(path.join(EXT_DIR, 'scripts/anti-adblock-main.js')));

  const allRuleIds = new Set();
  for (const res of manifest.declarative_net_request.rule_resources) {
    const rulesPath = path.join(EXT_DIR, res.path);
    assert.ok(fs.existsSync(rulesPath), `Missing ruleset: ${res.path}`);
    const rules = JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
    assert.ok(Array.isArray(rules) && rules.length > 0);
    for (const rule of rules) {
      assert.equal(typeof rule.id, 'number');
      assert.ok(!allRuleIds.has(rule.id), `Duplicate rule id ${rule.id}`);
      allRuleIds.add(rule.id);
      assert.equal(rule.action.type, 'block');
      assert.ok(rule.condition.urlFilter);
    }
  }
});

test('stripYouTubeAdData removes ad keys while preserving videoDetails and streamingData', () => {
  const payload = {
    videoDetails: { videoId: 'abc123', title: 'Sample Video' },
    streamingData: { formats: [{ itag: 18 }] },
    adPlacements: [{ adPlacementRenderer: {} }, { adPlacementRenderer: {} }],
    playerAds: [{ playerLegacyDesktopWatchAdsRenderer: {} }],
    adSlots: [{ adSlotRenderer: {} }],
    adBreakHeartbeatParams: 'xyz',
    response: {
      playerResponse: {
        adPlacements: [{ id: 1 }],
        videoDetails: { videoId: 'nested' },
      },
    },
  };

  const removed = core.stripYouTubeAdData(payload);
  assert.equal(removed, 6);
  assert.equal(payload.adPlacements, undefined);
  assert.equal(payload.playerAds, undefined);
  assert.equal(payload.adSlots, undefined);
  assert.equal(payload.adBreakHeartbeatParams, undefined);
  assert.equal(payload.response.playerResponse.adPlacements, undefined);
  assert.equal(payload.videoDetails.videoId, 'abc123');
  assert.equal(payload.streamingData.formats[0].itag, 18);
  assert.equal(payload.response.playerResponse.videoDetails.videoId, 'nested');
});

test('allowlist and shouldBlockOnPage handle www stripping and subdomains', () => {
  const settings = core.normalizeSettings({
    globalEnabled: true,
    allowlistedSites: ['WWW.Example.com'],
  });

  assert.deepEqual(settings.allowlistedSites, ['example.com']);
  assert.equal(core.isSiteAllowlisted(settings, 'example.com'), true);
  assert.equal(core.isSiteAllowlisted(settings, 'www.example.com'), true);
  assert.equal(core.isSiteAllowlisted(settings, 'news.example.com'), true);
  assert.equal(core.shouldBlockOnPage(settings, 'www.example.com'), false);
  assert.equal(core.shouldBlockOnPage(settings, 'youtube.com'), true);
  assert.equal(core.shouldBlockOnPage({ ...settings, globalEnabled: false }, 'youtube.com'), false);
});

test('buildDynamicAllowRules creates valid high-priority allowAllRequests and allow rules', () => {
  const rules = core.buildDynamicAllowRules(['www.youtube.com', 'youtube.com', 'github.com']);
  assert.equal(rules.length, 4);
  assert.equal(rules[0].action.type, 'allowAllRequests');
  assert.deepEqual(rules[0].condition.requestDomains, ['youtube.com', 'www.youtube.com']);
  assert.equal(rules[0].priority, 1000);
  assert.equal(rules[1].action.type, 'allow');
  assert.deepEqual(rules[1].condition.initiatorDomains, ['youtube.com', 'www.youtube.com']);
  assert.equal(rules[2].id, 10002);
});

test('buildCustomBlockRules sanitizes domains and creates block rules', () => {
  const settings = core.normalizeSettings({
    customBlockedDomains: ['https://WWW.AnnoyingAds.com/path', 'annoyingads.com', 'invalid'],
  });
  assert.equal(settings.blockSpotifyAds, true);
  assert.deepEqual(settings.customBlockedDomains, ['annoyingads.com']);

  const blockRules = core.buildCustomBlockRules(settings.customBlockedDomains);
  assert.equal(blockRules.length, 1);
  assert.equal(blockRules[0].id, 20000);
  assert.equal(blockRules[0].action.type, 'block');
  assert.equal(blockRules[0].condition.urlFilter, '||annoyingads.com^');
});

test('compareSemver, sanitizeCssSelectors, and buildRemoteBlockRules handle remote updates', () => {
  assert.equal(core.compareSemver('1.3.0', '1.2.0'), 1);
  assert.equal(core.compareSemver('1.2.0', '1.2.0'), 0);
  assert.equal(core.compareSemver('1.1.9', '1.2.0'), -1);

  assert.deepEqual(
    core.sanitizeCssSelectors(['.ad-box', 'bad{color:red}', '.ad-box', '<script>']),
    ['.ad-box']
  );

  const remoteRules = core.buildRemoteBlockRules(['ads.example.com', 'youtube.com/youtubei/v1/player/ad_break']);
  assert.equal(remoteRules.length, 2);
  assert.equal(remoteRules[0].id, 30000);
  assert.equal(remoteRules[0].condition.urlFilter, '||ads.example.com^');
  assert.equal(remoteRules[1].id, 30001);
  assert.equal(remoteRules[1].condition.urlFilter, '||youtube.com/youtubei/v1/player/ad_break');
});

test('blockPopups defaults to true and normalizes booleans cleanly', () => {
  const defaults = core.normalizeSettings();
  assert.equal(defaults.blockPopups, true);

  const disabled = core.normalizeSettings({ blockPopups: false });
  assert.equal(disabled.blockPopups, false);

  const restored = core.normalizeSettings({ blockPopups: undefined });
  assert.equal(restored.blockPopups, true);
});

test('all DNR rules use valid Safari resourceTypes and unique positive ids', () => {
  const allowed = new Set([
    'main_frame', 'sub_frame', 'script', 'stylesheet', 'image',
    'font', 'xmlhttprequest', 'ping', 'media', 'websocket', 'other',
  ]);
  for (const rel of ['rules/ads-rules.json', 'rules/trackers-rules.json']) {
    const raw = fs.readFileSync(path.join(EXT_DIR, rel), 'utf8');
    const rules = JSON.parse(raw);
    const ids = new Set();
    for (const r of rules) {
      assert.equal(Number.isInteger(r.id) && r.id > 0, true);
      assert.equal(ids.has(r.id), false);
      ids.add(r.id);
      for (const rt of r.condition?.resourceTypes || []) {
        assert.equal(allowed.has(rt), true, `Unsupported resourceType ${rt} in ${rel} rule ${r.id}`);
      }
    }
  }
});
