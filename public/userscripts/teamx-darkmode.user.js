// ==UserScript==
// @name         Dark Mode by TEAM X
// @namespace    https://github.com/aniketbatham/Safari-Extentions
// @version      1.1.1
// @description  Smart dark mode for Safari (via Userscripts) that skips already-dark websites and keeps photos/videos natural. Press Cmd+Shift+L (or Alt+Shift+D) to toggle per site.
// @author       TEAM X
// @match        https://*/*
// @match        http://*/*
// @run-at       document-start
// @grant        none
// @updateURL    https://raw.githubusercontent.com/aniketbatham/Safari-Extentions/main/userscripts/teamx-darkmode.user.js
// @downloadURL  https://raw.githubusercontent.com/aniketbatham/Safari-Extentions/main/userscripts/teamx-darkmode.user.js
// ==/UserScript==

(function () {
  'use strict';

  const STYLE_ID = 'teamx-userscript-darkmode';
  const STORAGE_KEY = '__teamx_darkmode_override__';

  const CSS_TEXT = [
    'html {',
    '  color-scheme: dark !important;',
    '  background-color: #f2f2f2 !important;',
    '  filter: invert(1) hue-rotate(180deg) brightness(0.95) contrast(1.0) !important;',
    '}',
    'img, video, canvas, iframe, embed, object {',
    '  filter: invert(1) hue-rotate(180deg) !important;',
    '}',
  ].join('\n');

  function parseRgba(colorStr) {
    if (typeof colorStr !== 'string') return null;
    const m = colorStr.trim().match(/^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
    if (!m) return null;
    return {
      r: Number(m[1]),
      g: Number(m[2]),
      b: Number(m[3]),
      a: m[4] !== undefined ? Number(m[4]) : 1,
    };
  }

  function isColorDark(colorStr) {
    const rgba = parseRgba(colorStr);
    if (!rgba || rgba.a < 0.15) return null;
    const toLin = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const lum = 0.2126 * toLin(rgba.r) + 0.7152 * toLin(rgba.g) + 0.0722 * toLin(rgba.b);
    return lum < 0.25;
  }

  function detectDarkPage() {
    const existing = document.getElementById(STYLE_ID);
    const prev = existing ? existing.disabled : false;
    if (existing) existing.disabled = true;
    try {
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) {
        const c = (meta.getAttribute('content') || '').toLowerCase().trim();
        if (c === 'dark' || c === 'only dark' || c.startsWith('dark ')) return true;
      }
      if (document.body) {
        const bs = getComputedStyle(document.body);
        const bd = isColorDark(bs.backgroundColor);
        if (bd !== null) return bd;
      }
      if (document.documentElement) {
        const rs = getComputedStyle(document.documentElement);
        const rd = isColorDark(rs.backgroundColor);
        if (rd !== null) return rd;
        if (rs.colorScheme === 'dark' || rs.colorScheme === 'only dark') return true;
      }
      return false;
    } finally {
      if (existing) existing.disabled = prev;
    }
  }

  function getOverride() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  function setOverride(val) {
    try {
      if (val) localStorage.setItem(STORAGE_KEY, val);
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function apply() {
    const isFullscreen = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    const existing = document.getElementById(STYLE_ID);
    if (isFullscreen) {
      if (existing) existing.remove();
      return;
    }

    const override = getOverride();
    if (override === 'off') {
      if (existing) existing.remove();
      return;
    }

    if (override !== 'on') {
      if (!document.body) return;
      if (detectDarkPage()) {
        if (existing) existing.remove();
        return;
      }
    }

    if (!existing) {
      const target = document.head || document.documentElement;
      if (!target) return;
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS_TEXT;
      target.appendChild(style);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply, { once: true });
  } else {
    apply();
  }
  setTimeout(apply, 100);
  window.addEventListener('load', () => setTimeout(apply, 150), { once: true });
  document.addEventListener('fullscreenchange', apply);
  document.addEventListener('webkitfullscreenchange', apply);

  window.addEventListener('keydown', (e) => {
    const isShortcut = (e.metaKey && e.shiftKey && e.key.toLowerCase() === 'l') ||
      (e.altKey && e.shiftKey && e.key.toLowerCase() === 'd');
    if (!isShortcut) return;
    e.preventDefault();
    const isCurrentlyOn = Boolean(document.getElementById(STYLE_ID));
    setOverride(isCurrentlyOn ? 'off' : 'on');
    apply();
  });
})();
