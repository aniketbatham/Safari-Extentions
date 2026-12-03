// ==UserScript==
// @name         SoundBoost by TEAM X
// @namespace    https://github.com/aniketbatham/Safari-Extentions
// @version      1.0.0
// @description  Amplify audio/video up to 600% with anti-clipping limiter, Bass Boost, Voice Clarity, and Mono mode. Press Cmd+Shift+B (or Alt+Shift+B) to open controls.
// @author       TEAM X
// @match        https://*/*
// @match        http://*/*
// @run-at       document-start
// @grant        none
// @inject-into  page
// @updateURL    https://raw.githubusercontent.com/aniketbatham/Safari-Extentions/main/userscripts/teamx-soundboost.user.js
// @downloadURL  https://raw.githubusercontent.com/aniketbatham/Safari-Extentions/main/userscripts/teamx-soundboost.user.js
// ==/UserScript==

(function () {
  'use strict';

  const STORAGE_KEY = '__teamx_soundboost__';
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const mediaNodes = new WeakMap();
  let sharedCtx = null;
  let hudEl = null;

  function loadProfile() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        gainPercent: Math.min(600, Math.max(0, Number(raw.gainPercent) || 100)),
        limiter: raw.limiter !== false,
        bassBoost: Boolean(raw.bassBoost),
        voiceClarity: Boolean(raw.voiceClarity),
        mono: Boolean(raw.mono),
      };
    } catch {
      return { gainPercent: 100, limiter: true, bassBoost: false, voiceClarity: false, mono: false };
    }
  }

  let profile = loadProfile();

  function saveProfile(next) {
    profile = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch {}
    scanAndApply();
  }

  function isNeeded() {
    return profile.gainPercent !== 100 || profile.bassBoost || profile.voiceClarity || profile.mono;
  }

  function ensureContext() {
    if (!AudioCtx) return null;
    if (!sharedCtx) sharedCtx = new AudioCtx();
    if (sharedCtx.state === 'suspended') sharedCtx.resume().catch(() => {});
    return sharedCtx;
  }

  function attach(el) {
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
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -0.8;
      comp.knee.value = 0;
      comp.ratio.value = 20;
      comp.attack.value = 0.001;
      comp.release.value = 0.08;

      source.connect(bass);
      bass.connect(voice);
      voice.connect(gain);
      gain.connect(comp);
      comp.connect(ctx.destination);

      const graph = { ctx, bass, voice, gain, comp };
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
    graph.bass.gain.setTargetAtTime(profile.bassBoost ? 6.5 : 0, now, 0.02);
    graph.voice.gain.setTargetAtTime(profile.voiceClarity ? 5.5 : 0, now, 0.02);
    const limitOn = profile.limiter && profile.gainPercent > 100;
    graph.comp.ratio.setTargetAtTime(limitOn ? 20 : 1, now, 0.015);
    graph.comp.threshold.setTargetAtTime(limitOn ? -0.8 : 0, now, 0.015);
    try {
      const maxCh = graph.ctx.destination.maxChannelCount || 2;
      graph.ctx.destination.channelCount = profile.mono ? 1 : Math.min(2, maxCh);
    } catch {}
    if (graph.ctx.state === 'suspended') graph.ctx.resume().catch(() => {});
  }

  function scanAndApply() {
    const needed = isNeeded();
    for (const el of document.querySelectorAll('audio, video')) {
      if (mediaNodes.has(el)) applyGraph(mediaNodes.get(el));
      else if (needed) applyGraph(attach(el));
    }
  }

  document.addEventListener('play', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'AUDIO' || t.tagName === 'VIDEO') && (isNeeded() || mediaNodes.has(t))) {
      applyGraph(mediaNodes.get(t) || attach(t));
    }
  }, true);

  function toggleHud() {
    if (hudEl) {
      hudEl.remove();
      hudEl = null;
      return;
    }
    const host = document.body || document.documentElement;
    if (!host) return;

    hudEl = document.createElement('div');
    hudEl.style.cssText = [
      'position:fixed', 'top:16px', 'right:16px', 'z-index:2147483647',
      'width:250px', 'background:#0f1519', 'color:#f3f7f8',
      'border:1px solid rgba(52,211,153,0.45)', 'border-radius:12px',
      'padding:12px', 'font-family:-apple-system,sans-serif', 'font-size:12px',
      'box-shadow:0 12px 32px rgba(0,0,0,0.45)'
    ].join(';');

    hudEl.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <strong style="color:#34d399;">SoundBoost by TEAM X</strong>
        <button id="tx-sb-close" style="background:none;border:none;color:#93a6b0;font-size:15px;cursor:pointer;">×</button>
      </div>
      <div style="display:flex;justify-content:space-between;margin-bottom:4px;">
        <span>Boost</span><strong id="tx-sb-val">${profile.gainPercent}%</strong>
      </div>
      <input id="tx-sb-range" type="range" min="0" max="600" step="5" value="${profile.gainPercent}" style="width:100%;accent-color:#34d399;margin-bottom:8px;">
      <label style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Limiter</span><input id="tx-sb-lim" type="checkbox" ${profile.limiter ? 'checked' : ''}></label>
      <label style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Bass Boost</span><input id="tx-sb-bass" type="checkbox" ${profile.bassBoost ? 'checked' : ''}></label>
      <label style="display:flex;justify-content:space-between;margin-bottom:4px;"><span>Voice Clarity</span><input id="tx-sb-voice" type="checkbox" ${profile.voiceClarity ? 'checked' : ''}></label>
      <label style="display:flex;justify-content:space-between;"><span>Mono</span><input id="tx-sb-mono" type="checkbox" ${profile.mono ? 'checked' : ''}></label>
    `;
    host.appendChild(hudEl);

    hudEl.querySelector('#tx-sb-close').onclick = toggleHud;
    hudEl.querySelector('#tx-sb-range').oninput = (e) => {
      const val = Number(e.target.value);
      hudEl.querySelector('#tx-sb-val').textContent = val + '%';
      saveProfile({ ...profile, gainPercent: val });
    };
    hudEl.querySelector('#tx-sb-lim').onchange = (e) => saveProfile({ ...profile, limiter: e.target.checked });
    hudEl.querySelector('#tx-sb-bass').onchange = (e) => saveProfile({ ...profile, bassBoost: e.target.checked });
    hudEl.querySelector('#tx-sb-voice').onchange = (e) => saveProfile({ ...profile, voiceClarity: e.target.checked });
    hudEl.querySelector('#tx-sb-mono').onchange = (e) => saveProfile({ ...profile, mono: e.target.checked });
  }

  window.addEventListener('keydown', (e) => {
    const hot = (e.metaKey && e.shiftKey && e.key.toLowerCase() === 'b') ||
      (e.altKey && e.shiftKey && e.key.toLowerCase() === 'b');
    if (hot) {
      e.preventDefault();
      toggleHud();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scanAndApply, { once: true });
  } else {
    scanAndApply();
  }
})();
