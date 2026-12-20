// ==UserScript==
// @name         Subby's Plushies & Essentials - Cleanup Auto Launcher
// @namespace    subbycat.subbysplushies.launcher.cleanup
// @author       Marvelous
// @version      2.4.5
// @description  Native userscript loading with Electron-BC recovery and safe cache cleanup.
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
// @require      https://raw.githubusercontent.com/marvelous-bc/subby-plushies/main/SubbysPlushies.user.js
// ==/UserScript==

(() => {
  'use strict';
  const VERSION = '2.4.5';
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
    launcherVersion: VERSION, method: 'native @require', source: SOURCE,
    phase: 'waiting-for-addon', cleanedKeys: [], error: null,
    fallbackAttempted: false, fallbackExecuted: false
  };
  let timer = null;
  let cleaned = false;
  let globalsSince = null;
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

  async function recoverEBC() {
    if (!isEBC() || state.fallbackAttempted || diagnostic().existingPlugin) return;
    state.fallbackAttempted = true;
    state.phase = 'ebc-downloading';
    state.method = 'EBC fallback';
    console.info(TAG, 'No native startup marker; requesting Essentials once.');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch(SOURCE, {
        cache: 'no-store', credentials: 'omit', signal: controller.signal
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const source = await response.text();
      // Sanity checks, not cryptographic verification. Only the official URL is used.
      if (source.length < 1000 || !source.includes('// ==UserScript==') ||
          !/\/\/\s*@namespace\s+subbycat\.subbysplushies\s*(?:\r?\n|$)/.test(source) ||
          !source.includes('__SUBBYS_PLUSHIES_ACTIVE__') ||
          !source.includes('SubbysPlushiesBootstrapDiag')) {
        throw new Error('Unexpected Essentials source; execution refused.');
      }
      // A native copy could have started while the request was pending.
      if (diagnostic().existingPlugin) {
        state.method = 'native @require / existing addon';
        state.phase = 'addon-starting';
        return;
      }
      state.phase = 'ebc-executing';
      // EBC itself executes userscripts using new Function in the game context.
      // Do not retry execution by another method if it throws.
      const run = new window.Function(source + '\n//# sourceURL=SubbysPlushies-EBC-fallback.js');
      if (diagnostic().existingPlugin) {
        state.method = 'native @require / existing addon';
        state.phase = 'addon-starting';
        return;
      }
      state.fallbackExecuted = true;
      run.call(window);
      state.phase = 'addon-starting';
      check();
    } catch (e) {
      state.error = errorText(e);
      state.phase = 'ebc-fallback-failed';
      console.error(TAG, state.error);
      // Keep observing for late native startup; no repeated execution.
    } finally {
      clearTimeout(timeout);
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
    if (state.fallbackAttempted) return;
    if (isEBC() && info.pageGlobalsVisible) {
      if (globalsSince === null) globalsSince = Date.now();
      state.phase = 'ebc-native-grace';
      if (Date.now() - globalsSince >= 3000) void recoverEBC();
    } else {
      globalsSince = null;
      state.phase = 'waiting-for-addon';
    }
  }
  console.info(TAG, `v${VERSION}: ${isEBC() ? 'Electron-BC' : 'native userscript manager'}`);
  timer = setInterval(check, 1000);
  check();
})();
