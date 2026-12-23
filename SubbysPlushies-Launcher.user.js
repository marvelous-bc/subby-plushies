// ==UserScript==
// @name         Subby's Plushies & Essentials - Cleanup Auto Launcher
// @namespace    subbycat.subbysplushies.launcher.cleanup
// @author       Marvelous
// @version      2.5.0
// @description  Loads the newest Subby's Plushies & Essentials from GitHub on every page load.
// @homepageURL  https://github.com/marvelous-bc/subby-plushies
// @supportURL   https://github.com/marvelous-bc/subby-plushies/issues
// @updateURL    https://raw.githubusercontent.com/marvelous-bc/subby-plushies/main/SubbysPlushies-Launcher.user.js
// @downloadURL  https://raw.githubusercontent.com/marvelous-bc/subby-plushies/main/SubbysPlushies-Launcher.user.js
// @match        https://*.bondageprojects.elementfx.com/dev/*
// @match        https://*.bondageeurope.com/dev/*
// @match        https://*.bondage-europe.com/dev/*
// @match        https://*.bondage-asia.com/dev/*
// @match        https://bondageprojects.elementfx.com/R*
// @match        https://www.bondageprojects.elementfx.com/R*
// @match        https://bondageprojects.com/R*
// @match        https://www.bondageprojects.com/R*
// @match        https://*.bondageprojects.elementfx.com/R*
// @match        https://*.bondageprojects.com/R*
// @match        https://*.bondage-europe.com/R*
// @match        https://*.bondageeurope.com/R*
// @match        https://bondageeurope.com/*/BondageClub/*
// @match        https://www.bondageeurope.com/*/BondageClub/*
// @match        https://bondage-europe.com/*/BondageClub/*
// @match        https://www.bondage-europe.com/*/BondageClub/*
// @match        https://bondage-asia.com/club/*
// @match        https://www.bondage-asia.com/club/*
// @match        https://*.bondageeurope.com/*/BondageClub/*
// @match        https://*.bondage-europe.com/*/BondageClub/*
// @match        https://*.bondage-asia.com/club/*
// @run-at       document-start
// @noframes
// @sandbox      raw
// @inject-into  page
// @grant        none
// ==/UserScript==

(() => {
  'use strict';
  const VERSION = '2.5.0';
  const TAG = '[Subbycat Native Launcher]';
  const SOURCE = 'https://raw.githubusercontent.com/marvelous-bc/subby-plushies/main/SubbysPlushies.user.js';
  const KEY = '__SUBBYS_PLUSHIES_CLEANUP_LAUNCHER__';
  if (window[KEY]) return;
  window[KEY] = true;

  const obsoleteKeys = [
    'SubbysPlushiesLauncher:script',
    'SubbysPlushiesLauncher:v2:script',
    'SubbysPlushiesLauncher:v1:script',
    'SubbysPlushiesLauncher:legacy:script',
    'SubbysPlushiesLauncher:version'
  ];
  const startedAt = Date.now();
  const state = {
    launcherVersion: VERSION, method: null, source: SOURCE,
    phase: 'starting', cleanedKeys: [], error: null, downloadedVersion: null, executed: false
  };
  let timer = null;
  let cleaned = false;
  const isEBC = () => Boolean(window.EBCContext);
  const errorText = e => String(e?.stack || e?.message || e);

  function diagnostic() {
    const api = window.SubbysPlushies;
    const root = document.documentElement;
    const activeGuard = window.__SUBBYS_PLUSHIES_ACTIVE__ || null;
    const runtime = root?.getAttribute('data-subbys-plushies-runtime') || null;
    const versionMarker = root?.getAttribute('data-subbys-plushies-version') || null;
    const bootstrapAvailable = typeof window.SubbysPlushiesBootstrapDiag === 'function';
    const ready = api?.ready === true;
    const failed = api?.failed === true;
    const pluginVersion = api?.version || (typeof activeGuard === 'string' ? activeGuard : null) || versionMarker;
    return {
      ...state, cleanedKeys: [...state.cleanedKeys],
      client: isEBC() ? 'Electron-BC' : 'browser/unknown',
      phase: failed ? 'failed' : ready ? 'ready' : state.phase,
      ready, failed,
      error: failed ? errorText(api.startupError || state.error || 'Addon reported startup failure') : state.error,
      existingPlugin: Boolean(api || activeGuard || runtime || bootstrapAvailable),
      pluginVersion, currentPluginVersion: pluginVersion,
      startupStage: api?.startupStage || null,
      activeGuard, runtime, versionMarker, bootstrapAvailable,
      pageGlobalsVisible: typeof window.AssetGet === 'function' &&
        typeof window.InventoryWear === 'function' && Array.isArray(window.AssetGroup),
      elapsedMs: Date.now() - startedAt
    };
  }
  window.SubbysPlushiesLauncherDiag = diagnostic;

  function cleanupOldCaches() {
    if (cleaned) return;
    cleaned = true;
    for (const key of obsoleteKeys) {
      try {
        if (localStorage.getItem(key) !== null) {
          localStorage.removeItem(key);
          state.cleanedKeys.push(key);
        }
      } catch (_) {}
    }
  }
  function stop() {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }

  // Sanity checks, not cryptographic verification. Only the official URL is used. The
  // display name is not checked, so renaming the plugin cannot lock anybody out.
  function versionOf(source) {
    if (source.length < 1000 || !source.includes('// ==UserScript==') ||
        !/\/\/\s*@namespace\s+subbycat\.subbysplushies\s*(?:\r?\n|$)/.test(source) ||
        !source.includes('__SUBBYS_PLUSHIES_ACTIVE__') ||
        !source.includes('SubbysPlushiesBootstrapDiag')) {
      throw new Error('Unexpected Essentials source; execution refused.');
    }
    return source.match(/\/\/\s*@version\s+(\S+)/)?.[1] || 'unknown';
  }
  async function download(cache) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(SOURCE, { cache, credentials: 'omit', signal: controller.signal });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const source = await response.text();
      return { source, version: versionOf(source) };
    } finally {
      clearTimeout(timeout);
    }
  }
  // 'no-cache' asks GitHub every time whether the plugin changed, and downloads it only
  // if it did. A script manager's @require would keep serving its own saved copy.
  // Without GitHub, the browser's last downloaded copy still works.
  async function newest() {
    try {
      const result = await download('no-cache');
      state.method = 'GitHub';
      return result;
    } catch (e) {
      console.warn(TAG, 'GitHub check failed, trying the last downloaded copy:', errorText(e));
      const result = await download('force-cache');
      state.method = 'last downloaded copy';
      return result;
    }
  }
  function execute(source) {
    const marker = '__SUBBYS_PLUSHIES_LAUNCHER_RAN__';
    const code = `window.${marker} = true;\n${source}\n//# sourceURL=SubbysPlushies-GitHub.user.js`;
    delete window[marker];
    try {
      const script = document.createElement('script');
      const nonce = document.querySelector('script[nonce]')?.nonce;
      if (nonce) script.nonce = nonce;
      script.dataset.subbysPlushiesLoader = '1';
      script.textContent = code;
      (document.head || document.documentElement).appendChild(script);
      script.remove();
    } catch (e) {
      console.warn(TAG, 'Script element refused:', errorText(e));
    }
    // Only when the element did not run at all, so the plugin never runs twice.
    if (!window[marker]) new window.Function(code).call(window);
    delete window[marker];
  }
  async function load() {
    // A directly installed plugin has already started by now.
    if (diagnostic().existingPlugin) {
      state.method = 'existing addon';
      return;
    }
    state.phase = 'downloading';
    try {
      const { source, version } = await newest();
      state.downloadedVersion = version;
      if (diagnostic().existingPlugin) {
        state.method = 'existing addon';
        return;
      }
      state.phase = 'addon-starting';
      state.executed = true;
      execute(source);
      check();
    } catch (e) {
      state.error = errorText(e);
      state.phase = 'download-failed';
      console.error(TAG, "Subby's Plushies could not be loaded:", state.error);
    }
  }

  function check() {
    const info = diagnostic();
    if (info.failed) {
      state.phase = 'failed';
      state.error = info.error;
      stop();
      console.error(TAG, info.error);
      return;
    }
    if (info.ready) {
      state.phase = 'ready';
      state.error = null;
      cleanupOldCaches();
      stop();
      console.info(TAG, 'Ready:', info.pluginVersion, 'via', state.method);
      return;
    }
    if (info.elapsedMs >= 180000) {
      if (!state.error) state.phase = 'startup-unconfirmed';
      stop();
      console.warn(TAG, 'Readiness not confirmed.', diagnostic());
      return;
    }
    if (info.existingPlugin) {
      if (!state.error) state.phase = 'addon-starting';
      return;
    }
  }
  console.info(TAG, `v${VERSION}: ${isEBC() ? 'Electron-BC' : 'userscript manager'}`);
  timer = setInterval(check, 1000);
  void load();
})();
