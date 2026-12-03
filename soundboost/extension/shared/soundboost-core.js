(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TeamXSoundBoostCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_PROFILE = Object.freeze({
    gainPercent: 100,
    limiter: true,
    bassBoost: false,
    voiceClarity: false,
    mono: false,
  });

  const DEFAULT_SETTINGS = Object.freeze({
    globalProfile: { ...DEFAULT_PROFILE },
    siteProfiles: {},
  });

  function clampGain(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return DEFAULT_PROFILE.gainPercent;
    return Math.min(600, Math.max(0, Math.round(num)));
  }

  function normalizeHostname(host) {
    if (typeof host !== 'string') return '';
    return host.trim().toLowerCase().replace(/^www\./, '');
  }

  function normalizeProfile(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      gainPercent: clampGain(src.gainPercent),
      limiter: typeof src.limiter === 'boolean' ? src.limiter : DEFAULT_PROFILE.limiter,
      bassBoost: typeof src.bassBoost === 'boolean' ? src.bassBoost : DEFAULT_PROFILE.bassBoost,
      voiceClarity: typeof src.voiceClarity === 'boolean' ? src.voiceClarity : DEFAULT_PROFILE.voiceClarity,
      mono: typeof src.mono === 'boolean' ? src.mono : DEFAULT_PROFILE.mono,
    };
  }

  function normalizeSettings(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const siteProfiles = {};
    if (src.siteProfiles && typeof src.siteProfiles === 'object') {
      for (const [host, profile] of Object.entries(src.siteProfiles)) {
        const clean = normalizeHostname(host);
        if (clean) {
          siteProfiles[clean] = normalizeProfile(profile);
        }
      }
    }
    return {
      globalProfile: normalizeProfile(src.globalProfile),
      siteProfiles,
    };
  }

  function resolveEffectiveProfile(settings, hostname) {
    const normalized = normalizeSettings(settings);
    const clean = normalizeHostname(hostname);
    if (clean && normalized.siteProfiles[clean]) {
      return {
        profile: normalized.siteProfiles[clean],
        isPerSite: true,
      };
    }
    return {
      profile: normalized.globalProfile,
      isPerSite: false,
    };
  }

  function isPipelineNeeded(profile) {
    const p = normalizeProfile(profile);
    return p.gainPercent !== 100 || p.bassBoost || p.voiceClarity || p.mono;
  }

  return {
    DEFAULT_PROFILE,
    DEFAULT_SETTINGS,
    clampGain,
    normalizeHostname,
    normalizeProfile,
    normalizeSettings,
    resolveEffectiveProfile,
    isPipelineNeeded,
  };
});
