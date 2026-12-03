(function () {
  'use strict';

  if (window.__teamxSoundBoostMainLoaded) return;
  window.__teamxSoundBoostMainLoaded = true;
  if (document.documentElement) {
    document.documentElement.dataset.teamxSbMain = '1';
  }

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const mediaNodes = new WeakMap();
  const trackedElements = new Set();

  let profile = {
    gainPercent: 100,
    limiter: true,
    bassBoost: false,
    voiceClarity: false,
    mono: false,
  };
  let sharedCtx = null;

  function isNeeded(p) {
    return p.gainPercent !== 100 || p.bassBoost || p.voiceClarity || p.mono;
  }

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

  function attachElement(el) {
    if (!el) return null;
    trackedElements.add(el);
    if (mediaNodes.has(el)) return mediaNodes.get(el);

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

      // True brickwall anti-clip ceiling at -0.8 dBFS with knee 0
      // so audio below -0.8 dB gets 100% of the boost without being crushed.
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -0.8;
      compressor.knee.value = 0;
      compressor.ratio.value = 20;
      compressor.attack.value = 0.001;
      compressor.release.value = 0.08;

      source.connect(bass);
      bass.connect(voice);
      voice.connect(gain);
      gain.connect(compressor);
      compressor.connect(ctx.destination);

      const graph = { ctx, source, bass, voice, gain, compressor };
      mediaNodes.set(el, graph);
      return graph;
    } catch {
      return null;
    }
  }

  function applyGraph(graph) {
    if (!graph) return;
    const now = graph.ctx.currentTime;

    graph.gain.gain.setTargetAtTime(profile.gainPercent / 100, now, 0.015);
    graph.bass.gain.setTargetAtTime(profile.bassBoost ? 7.0 : 0, now, 0.02);
    graph.voice.gain.setTargetAtTime(profile.voiceClarity ? 6.0 : 0, now, 0.02);

    const limitOn = profile.limiter && profile.gainPercent > 100;
    graph.compressor.ratio.setTargetAtTime(limitOn ? 20 : 1, now, 0.015);
    graph.compressor.threshold.setTargetAtTime(limitOn ? -0.8 : 0, now, 0.015);

    try {
      const maxCh = graph.ctx.destination.maxChannelCount || 2;
      graph.ctx.destination.channelCount = profile.mono ? 1 : Math.min(2, maxCh);
    } catch {
      // Ignore fixed channelCount
    }

    if (graph.ctx.state === 'suspended') {
      graph.ctx.resume().catch(() => {});
    }
  }

  function scanAndApply() {
    const needed = isNeeded(profile);
    for (const el of document.querySelectorAll('audio, video')) {
      trackedElements.add(el);
    }
    for (const el of trackedElements) {
      if (mediaNodes.has(el)) {
        applyGraph(mediaNodes.get(el));
      } else if (needed) {
        const graph = attachElement(el);
        if (graph) applyGraph(graph);
      }
    }
    reportState();
  }

  function reportState() {
    const count = new Set([...trackedElements, ...document.querySelectorAll('audio, video')]).size;
    window.postMessage(
      {
        source: 'teamx-soundboost-main',
        type: 'SB_STATE',
        mediaCount: count,
        ctxState: sharedCtx ? sharedCtx.state : 'idle',
      },
      '*'
    );
  }

  // Capture detached new Audio() instances (e.g., Spotify Web Player)
  const OrigAudio = window.Audio;
  if (typeof OrigAudio === 'function') {
    window.Audio = function (...args) {
      const a = new OrigAudio(...args);
      trackedElements.add(a);
      if (isNeeded(profile)) {
        applyGraph(attachElement(a));
      }
      return a;
    };
    window.Audio.prototype = OrigAudio.prototype;
  }

  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    trackedElements.add(this);
    if (isNeeded(profile) || mediaNodes.has(this)) {
      applyGraph(mediaNodes.get(this) || attachElement(this));
    }
    return origPlay.apply(this, args);
  };

  const onPlayEvent = (e) => {
    const t = e.target;
    if (t && (t.tagName === 'AUDIO' || t.tagName === 'VIDEO')) {
      trackedElements.add(t);
      if (isNeeded(profile) || mediaNodes.has(t)) {
        applyGraph(mediaNodes.get(t) || attachElement(t));
      }
      reportState();
    }
  };
  document.addEventListener('play', onPlayEvent, true);
  document.addEventListener('playing', onPlayEvent, true);

  const resumeCtx = () => {
    if (sharedCtx && sharedCtx.state === 'suspended') {
      sharedCtx.resume().then(reportState).catch(() => {});
    }
  };
  window.addEventListener('pointerdown', resumeCtx, true);
  window.addEventListener('keydown', resumeCtx, true);

  const startObs = () => {
    if (!document.documentElement) return;
    document.documentElement.dataset.teamxSbMain = '1';
    const obs = new MutationObserver(() => {
      if (isNeeded(profile)) scanAndApply();
    });
    obs.observe(document.documentElement, { childList: true, subtree: true });
  };
  if (document.documentElement) startObs();
  else document.addEventListener('DOMContentLoaded', startObs, { once: true });

  window.addEventListener('teamx-soundboost-profile', (event) => {
    if (event && event.detail && typeof event.detail === 'object') {
      profile = { ...profile, ...event.detail };
      if (isNeeded(profile)) ensureContext();
      scanAndApply();
    }
  });

  window.addEventListener('teamx-soundboost-ping', () => {
    reportState();
  });
})();
