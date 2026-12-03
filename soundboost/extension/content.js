(function () {
  'use strict';

  const ext = globalThis.browser ?? globalThis.chrome;
  const core = globalThis.TeamXSoundBoostCore;
  if (!ext || !core) return;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const mediaNodes = new WeakMap();
  const activeElements = new Set();

  let currentSettings = core.normalizeSettings(core.DEFAULT_SETTINGS);
  let activeProfile = core.normalizeProfile(core.DEFAULT_PROFILE);
  let isPerSite = false;
  let sharedCtx = null;

  function ensureContext() {
    if (!AudioCtx) return null;
    if (!sharedCtx) {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  }

  function attachMediaElement(el) {
    if (!el || mediaNodes.has(el)) return mediaNodes.get(el) || null;
    const ctx = ensureContext();
    if (!ctx) return null;

    try {
      const source = ctx.createMediaElementSource(el);
      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 120;

      const voice = ctx.createBiquadFilter();
      voice.type = 'peaking';
      voice.frequency.value = 2600;
      voice.Q.value = 1.1;

      const gain = ctx.createGain();

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -6;
      compressor.knee.value = 12;
      compressor.ratio.value = 12;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.15;

      source.connect(bass);
      bass.connect(voice);
      voice.connect(gain);
      gain.connect(compressor);
      compressor.connect(ctx.destination);

      const graph = { ctx, source, bass, voice, gain, compressor };
      mediaNodes.set(el, graph);
      activeElements.add(el);
      return graph;
    } catch {
      return null;
    }
  }

  function applyProfileToGraph(graph, profile) {
    if (!graph) return;
    const now = graph.ctx.currentTime;

    graph.gain.gain.setTargetAtTime(profile.gainPercent / 100, now, 0.015);
    graph.bass.gain.setTargetAtTime(profile.bassBoost ? 6.5 : 0, now, 0.02);
    graph.voice.gain.setTargetAtTime(profile.voiceClarity ? 5.5 : 0, now, 0.02);

    // Soft-bypass compressor when limiter is off or gain <= 100%
    const limitOn = profile.limiter && profile.gainPercent > 100;
    graph.compressor.ratio.setTargetAtTime(limitOn ? 12 : 1, now, 0.02);
    graph.compressor.threshold.setTargetAtTime(limitOn ? -6 : 0, now, 0.02);

    try {
      const maxCh = graph.ctx.destination.maxChannelCount || 2;
      graph.ctx.destination.channelCount = profile.mono ? 1 : Math.min(2, maxCh);
    } catch {
      // Ignore if destination channelCount is fixed
    }

    if (graph.ctx.state === 'suspended') {
      graph.ctx.resume().catch(() => {});
    }
  }

  function scanAndApply() {
    const needed = core.isPipelineNeeded(activeProfile);
    const elements = document.querySelectorAll('audio, video');

    for (const el of elements) {
      if (mediaNodes.has(el)) {
        applyProfileToGraph(mediaNodes.get(el), activeProfile);
      } else if (needed) {
        const graph = attachMediaElement(el);
        if (graph) {
          applyProfileToGraph(graph, activeProfile);
        }
      }
    }
  }

  function refreshFromSettings(raw) {
    currentSettings = core.normalizeSettings(raw);
    const resolved = core.resolveEffectiveProfile(currentSettings, location.hostname);
    activeProfile = resolved.profile;
    isPerSite = resolved.isPerSite;
    scanAndApply();
  }

  function countMedia() {
    return document.querySelectorAll('audio, video').length;
  }

  // Capture play events on any audio/video element anywhere in the DOM
  document.addEventListener(
    'play',
    (event) => {
      const target = event.target;
      if (target && (target.tagName === 'AUDIO' || target.tagName === 'VIDEO')) {
        if (core.isPipelineNeeded(activeProfile) || mediaNodes.has(target)) {
          const graph = mediaNodes.get(target) || attachMediaElement(target);
          applyProfileToGraph(graph, activeProfile);
        }
      }
    },
    true
  );

  // Resume AudioContext on user gesture if Safari suspended it
  const resumeIfSuspended = () => {
    if (sharedCtx && sharedCtx.state === 'suspended') {
      sharedCtx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', resumeIfSuspended, true);
  window.addEventListener('keydown', resumeIfSuspended, true);

  // Watch for newly inserted video/audio elements (SPAs like YouTube)
  const startObserver = () => {
    if (!document.documentElement) return;
    const obs = new MutationObserver(() => {
      if (core.isPipelineNeeded(activeProfile)) {
        scanAndApply();
      }
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  };

  if (document.documentElement) {
    startObserver();
  } else {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  }

  ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
    if (ext.runtime && ext.runtime.lastError) return;
    refreshFromSettings(stored);
  });

  if (ext.storage && ext.storage.onChanged) {
    ext.storage.onChanged.addListener((_changes, area) => {
      if (area !== 'local') return;
      ext.storage.local.get(core.DEFAULT_SETTINGS, (stored) => {
        if (ext.runtime && ext.runtime.lastError) return;
        refreshFromSettings(stored);
      });
    });
  }

  if (ext.runtime && ext.runtime.onMessage) {
    ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || typeof msg !== 'object') return false;

      if (msg.type === 'SOUNDBOOST_GET_STATUS') {
        sendResponse({
          hostname: core.normalizeHostname(location.hostname),
          mediaCount: countMedia(),
          profile: activeProfile,
          isPerSite,
        });
        return true;
      }

      if (msg.type === 'SOUNDBOOST_APPLY_PROFILE' && msg.profile) {
        activeProfile = core.normalizeProfile(msg.profile);
        ensureContext();
        scanAndApply();
        sendResponse({
          mediaCount: countMedia(),
          profile: activeProfile,
        });
        return true;
      }

      return false;
    });
  }
})();
