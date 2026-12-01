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

const core = require(path.join(EXT_DIR, 'shared', 'darkmode-core.js'));

test('manifest.json is valid MV3 and all referenced files exist', () => {
  const manifestPath = path.join(EXT_DIR, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.manifest_version, 3);
  assert.ok(manifest.name);
  assert.ok(manifest.action?.default_popup);
  assert.ok(fs.existsSync(path.join(EXT_DIR, manifest.action.default_popup)));
  assert.ok(fs.existsSync(path.join(EXT_DIR, manifest.background.service_worker)));

  for (const iconPath of Object.values(manifest.icons)) {
    const full = path.join(EXT_DIR, iconPath);
    assert.ok(fs.existsSync(full), `Missing icon: ${iconPath}`);
    const header = fs.readFileSync(full).subarray(0, 8);
    assert.deepEqual(
      header,
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      `Invalid PNG signature: ${iconPath}`
    );
  }

  for (const cs of manifest.content_scripts) {
    for (const jsFile of cs.js) {
      assert.ok(fs.existsSync(path.join(EXT_DIR, jsFile)), `Missing content script: ${jsFile}`);
    }
  }
});

test('parseRgba and isColorDark classify dark, light, and transparent backgrounds', () => {
  assert.deepEqual(core.parseRgba('rgb(255, 255, 255)'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(core.parseRgba('rgba(18, 18, 24, 0.9)'), { r: 18, g: 18, b: 24, a: 0.9 });
  assert.equal(core.isColorDark('rgb(255, 255, 255)'), false);
  assert.equal(core.isColorDark('rgb(15, 17, 26)'), true);
  assert.equal(core.isColorDark('rgba(0, 0, 0, 0)'), null);
  assert.equal(core.isColorLight('rgb(240, 240, 240)'), true);
});

test('resolvePageDecision respects fullscreen, per-site overrides, global toggle, and dark-site skipping', () => {
  const base = core.DEFAULT_SETTINGS;

  assert.deepEqual(
    core.resolvePageDecision({ settings: base, hostname: 'example.com', pageIsDark: false, isFullscreen: true }),
    { shouldApply: false, reason: 'fullscreen' }
  );

  assert.deepEqual(
    core.resolvePageDecision({ settings: base, hostname: 'example.com', pageIsDark: false, isFullscreen: false }),
    { shouldApply: true, reason: 'auto-on' }
  );

  assert.deepEqual(
    core.resolvePageDecision({ settings: base, hostname: 'darksite.dev', pageIsDark: true, isFullscreen: false }),
    { shouldApply: false, reason: 'already-dark' }
  );

  const forcedOn = { ...base, globalEnabled: false, siteOverrides: { 'darksite.dev': 'on' } };
  assert.deepEqual(
    core.resolvePageDecision({ settings: forcedOn, hostname: 'darksite.dev', pageIsDark: true, isFullscreen: false }),
    { shouldApply: true, reason: 'site-on' }
  );

  const forcedOff = { ...base, siteOverrides: { 'example.com': 'off' } };
  assert.deepEqual(
    core.resolvePageDecision({ settings: forcedOff, hostname: 'example.com', pageIsDark: false, isFullscreen: false }),
    { shouldApply: false, reason: 'site-off' }
  );
});

test('buildDarkModeCss generates valid CSS for smart-invert and dim modes', () => {
  const invertCss = core.buildDarkModeCss({
    mode: 'smart-invert',
    brightness: 95,
    contrast: 105,
    sepia: 10,
  });
  assert.match(invertCss, /color-scheme:\s*dark/);
  assert.match(invertCss, /background-color:\s*#f2f2f2/);
  assert.match(invertCss, /invert\(1\)\s+hue-rotate\(180deg\)\s+brightness\(0\.95\)\s+contrast\(1\.05\)\s+sepia\(0\.10\)/);
  assert.match(invertCss, /img, video, canvas, iframe, embed, object/);

  const dimCss = core.buildDarkModeCss({ mode: 'dim', brightness: 100, contrast: 100, sepia: 15 });
  assert.doesNotMatch(dimCss, /invert\(1\)/);
  assert.match(dimCss, /brightness\(0\.82\)/);
  assert.match(dimCss, /sepia\(0\.15\)/);
});

test('normalizeSettings clamps out-of-range values and sanitizes overrides', () => {
  const normalized = core.normalizeSettings({
    globalEnabled: 'yes',
    mode: 'unknown',
    brightness: 999,
    contrast: 10,
    sepia: -5,
    siteOverrides: { 'a.com': 'on', 'b.com': 'off', 'bad.com': 'maybe' },
  });

  assert.equal(normalized.globalEnabled, true);
  assert.equal(normalized.mode, 'smart-invert');
  assert.equal(normalized.brightness, 115);
  assert.equal(normalized.contrast, 75);
  assert.equal(normalized.sepia, 0);
  assert.deepEqual(normalized.siteOverrides, { 'a.com': 'on', 'b.com': 'off' });
});
