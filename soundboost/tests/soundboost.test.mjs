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

const core = require(path.join(EXT_DIR, 'shared', 'soundboost-core.js'));

test('manifest.json is valid MV3 with icons, popup, and content script', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT_DIR, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.name, 'SoundBoost by TEAM X');
  assert.ok(fs.existsSync(path.join(EXT_DIR, manifest.action.default_popup)));

  for (const iconPath of Object.values(manifest.icons)) {
    const full = path.join(EXT_DIR, iconPath);
    assert.ok(fs.existsSync(full), `Missing icon: ${iconPath}`);
    const header = fs.readFileSync(full).subarray(0, 8);
    assert.deepEqual(header, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }

  for (const cs of manifest.content_scripts) {
    for (const jsFile of cs.js) {
      assert.ok(fs.existsSync(path.join(EXT_DIR, jsFile)), `Missing script: ${jsFile}`);
    }
  }

  const exposed = manifest.web_accessible_resources?.flatMap((r) => r.resources) || [];
  assert.ok(exposed.includes('scripts/soundboost-main.js'));
  assert.ok(fs.existsSync(path.join(EXT_DIR, 'scripts/soundboost-main.js')));
  assert.ok(fs.existsSync(path.join(EXT_DIR, manifest.background.service_worker)));
});

test('clampGain and normalizeProfile sanitize out-of-range settings', () => {
  assert.equal(core.clampGain(-10), 0);
  assert.equal(core.clampGain(999), 600);
  assert.equal(core.clampGain('abc'), 100);

  const profile = core.normalizeProfile({
    gainPercent: 320,
    limiter: false,
    bassBoost: true,
    voiceClarity: 'invalid',
    mono: true,
  });

  assert.deepEqual(profile, {
    gainPercent: 320,
    limiter: false,
    bassBoost: true,
    voiceClarity: false,
    mono: true,
  });
});

test('resolveEffectiveProfile prioritizes per-site settings and isPipelineNeeded detects bypass', () => {
  const settings = core.normalizeSettings({
    globalProfile: { gainPercent: 100, limiter: true, bassBoost: false, voiceClarity: false, mono: false },
    siteProfiles: {
      'WWW.YouTube.com': { gainPercent: 250, bassBoost: true },
    },
  });

  const yt = core.resolveEffectiveProfile(settings, 'www.youtube.com');
  assert.equal(yt.isPerSite, true);
  assert.equal(yt.profile.gainPercent, 250);
  assert.equal(yt.profile.bassBoost, true);
  assert.equal(core.isPipelineNeeded(yt.profile), true);

  const other = core.resolveEffectiveProfile(settings, 'example.com');
  assert.equal(other.isPerSite, false);
  assert.equal(other.profile.gainPercent, 100);
  assert.equal(core.isPipelineNeeded(other.profile), false);
});
