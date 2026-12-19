// ==UserScript==
// @name         Subby's Plushies & Essentials - Cleanup Auto Launcher
// @namespace    subbycat.subbysplushies.launcher.cleanup
// @author       Marvelous
// @version      2.4.4
// @description  Loads Essentials through the userscript manager; reports native startup and safely cleans obsolete launcher caches.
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
// @match        https://bondageeurope.com/*/BondageClub/*
// @match        https://www.bondageeurope.com/*/BondageClub/*
// @match        https://bondage-europe.com/*/BondageClub/*
// @match        https://www.bondage-europe.com/*/BondageClub/*
// @match        https://bondage-asia.com/club/*
// @match        https://www.bondage-asia.com/club/*
// @run-at       document-start
// @noframes
// @sandbox      raw
// @inject-into  page
// @grant        none
// @match        https://*.bondageprojects.elementfx.com/R*
// @match        https://*.bondageprojects.com/R*
// @match        https://*.bondage-europe.com/R*
// @match        https://*.bondageeurope.com/R*
// @require      https://raw.githubusercontent.com/marvelous-bc/subby-plushies/main/SubbysPlushies.user.js
// ==/UserScript==

(() => {
  'use strict';
  // @require runs the original userscript BEFORE this diagnostic wrapper.
  // Never execute the source again here. Disable other installed copies;
  // the original addon's own active guard is responsible for runtime duplication.
  const VERSION = '2.4.4';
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
  const state = {
    launcherVersion: VERSION,
    method: 'native @require',
    source: SOURCE,
    phase: 'waiting-for-addon',
    cleanedKeys: [],
    error: null
  };
  let timer = null;
  let cleaned = false;
  const startedAt = Date.now();

  function diagnostic() {
    const api = window.SubbysPlushies;
    const root = document.documentElement;
    const activeGuard = window.__SUBBYS_PLUSHIES_ACTIVE__ || null;
    const runtime = root?.getAttribute('data-subbys-plushies-runtime') || null;
    const versionMarker = root?.getAttribute('data-subbys-plushies-version') || null;
    const bootstrapAvailable = typeof window.SubbysPlushiesBootstrapDiag === 'function';
    const ready = api?.ready === true;
    const failed = api?.failed === true;
    return {
      ...state,
      cleanedKeys: [...state.cleanedKeys],
      phase: failed ? 'failed' : ready ? 'ready' : state.phase,
      ready,
      failed,
      error: failed ? (api.startupError || state.error || 'Addon reported startup failure') : state.error,
      existingPlugin: Boolean(api || activeGuard || runtime || bootstrapAvailable),
      pluginVersion: api?.version || (typeof activeGuard === 'string' ? activeGuard : null) || versionMarker,
      currentPluginVersion: api?.version || (typeof activeGuard === 'string' ? activeGuard : null) || versionMarker,
      startupStage: api?.startupStage || null,
      activeGuard, runtime, versionMarker, bootstrapAvailable,
      pageGlobalsVisible: typeof window.AssetGet === 'function' && typeof window.InventoryWear === 'function',
      elapsedMs: Date.now() - startedAt
    };
  }
  window.SubbysPlushiesLauncherDiag = diagnostic;

  function cleanupOldCaches() {
    if (cleaned) return;
    cleaned = true;
    // Keep the old last-known-good backup and all user data untouched.
    for (const key of obsoleteKeys) {
      try {
        if (localStorage.getItem(key) !== null) {
          localStorage.removeItem(key);
          state.cleanedKeys.push(key);
        }
      } catch (_) { /* Storage access is optional, not a startup dependency. */ }
    }
  }
  function stop() {
    if (timer !== null) clearInterval(timer);
    timer = null;
  }
  function check() {
    const info = diagnostic();
    if (info.failed) {
      state.phase = 'failed';
      state.error = info.error;
      stop();
      console.error(TAG, info.error);
    } else if (info.ready) {
      state.phase = 'ready';
      state.error = null;
      cleanupOldCaches();
      stop();
      console.info(TAG, 'Ready:', info.pluginVersion, 'via native @require');
    } else if (info.elapsedMs >= 180000) {
      // Do not restart the addon. The live diagnostic can still report readiness later.
      state.phase = 'startup-unconfirmed';
      stop();
      console.warn(TAG, 'Readiness not confirmed. Inspect SubbysPlushiesLauncherDiag() and the addon bootstrap diagnostic.');
    } else {
      state.phase = info.existingPlugin ? 'addon-starting' : 'waiting-for-addon';
    }
  }
  console.info(TAG, `v${VERSION}: original script handled by the userscript manager.`);
  timer = setInterval(check, 1000);
  check();
})();
