/* HYPERFOCUS ARCADE bridge: shared ⚡ Arcade Coins, trophies and settings.
 * Classic script, no dependencies. Injected first into every game's <head> by
 * the arcade build. Games only *report* into it via window.HFZArcade?.…  */
(function (root) {
  'use strict';
  var KEY = 'hfz_arcade.v1';
  var GAMES = { vault: 1, brain: 1, superpower: 1 };
  var MOTION = { auto: 1, on: 1, off: 1 };
  var MAX_PER_CALL = 1000;
  // One-time bonuses unlocked by links like /?gift=welshdog (once per device).
  var GIFTS = { welshdog: 100 };

  function defaults() {
    return {
      v: 1, playerName: '', coins: 0, pendingCoins: 0, trophies: {}, gifts: {},
      settings: { reducedMotion: 'auto', sound: true, highContrast: false },
      lastGame: null
    };
  }

  function clean(raw) {
    var d = defaults();
    if (!raw || typeof raw !== 'object') return d;
    var num = function (n) { return typeof n === 'number' && isFinite(n) && n >= 0 ? Math.floor(n) : 0; };
    d.playerName = typeof raw.playerName === 'string' ? raw.playerName.slice(0, 24) : '';
    d.coins = num(raw.coins);
    d.pendingCoins = num(raw.pendingCoins);
    if (raw.trophies && typeof raw.trophies === 'object') {
      for (var k in raw.trophies) if (typeof raw.trophies[k] === 'number') d.trophies[k] = raw.trophies[k];
    }
    if (raw.gifts && typeof raw.gifts === 'object') {
      for (var g in raw.gifts) if (GIFTS[g] && typeof raw.gifts[g] === 'number') d.gifts[g] = raw.gifts[g];
    }
    d.settings = mergeSettings(d.settings, raw.settings);
    d.lastGame = GAMES[raw.lastGame] ? raw.lastGame : null;
    return d;
  }

  function mergeSettings(base, patch) {
    var s = { reducedMotion: base.reducedMotion, sound: base.sound, highContrast: base.highContrast };
    if (!patch || typeof patch !== 'object') return s;
    if (MOTION[patch.reducedMotion]) s.reducedMotion = patch.reducedMotion;
    if (typeof patch.sound === 'boolean') s.sound = patch.sound;
    if (typeof patch.highContrast === 'boolean') s.highContrast = patch.highContrast;
    return s;
  }

  function createBridge(env) {
    env = env || {};
    var storage = env.storage || null;
    var memory = null; // used once storage proves unusable

    function load() {
      if (memory) return clean(memory);
      try {
        var txt = storage ? storage.getItem(KEY) : null;
        return clean(txt ? JSON.parse(txt) : null);
      } catch (e) {
        if (!(e instanceof SyntaxError)) memory = defaults();
        return memory ? clean(memory) : defaults();
      }
    }

    function save(state) {
      if (!memory) {
        try { if (storage) { storage.setItem(KEY, JSON.stringify(state)); return; } } catch (e) { /* fall through */ }
      }
      memory = state;
    }

    // Re-read before every write so two tabs never wipe each other's coins.
    function update(fn) { var s = load(); var out = fn(s); save(s); return out; }

    var api = {
      isArcade: true,
      earn: function (game, amount, reason) {
        return update(function (s) {
          if (!GAMES[game] || typeof amount !== 'number' || !isFinite(amount) || amount <= 0) return s.coins;
          var n = Math.min(MAX_PER_CALL, Math.floor(amount));
          if (n <= 0) return s.coins;
          s.coins += n; s.pendingCoins += n; s.lastGame = game;
          return s.coins;
        });
      },
      // Returns the coins granted: 0 for an unknown or already-claimed gift.
      claimGift: function (code) {
        if (typeof code !== 'string' || !Object.prototype.hasOwnProperty.call(GIFTS, code)) return 0;
        return update(function (s) {
          if (s.gifts[code]) return 0;
          s.gifts[code] = Date.now();
          s.coins += GIFTS[code]; s.pendingCoins += GIFTS[code];
          return GIFTS[code];
        });
      },
      isGift: function (code) { return typeof code === 'string' && Object.prototype.hasOwnProperty.call(GIFTS, code); },
      unlockTrophy: function (id) {
        if (typeof id !== 'string' || !id) return false;
        return update(function (s) {
          if (s.trophies[id]) return false;
          s.trophies[id] = Date.now();
          return true;
        });
      },
      getState: function () { return load(); },
      getSettings: function () { return load().settings; },
      setSettings: function (patch) {
        return update(function (s) { s.settings = mergeSettings(s.settings, patch); return s.settings; });
      },
      takePending: function () {
        return update(function (s) { var p = s.pendingCoins; s.pendingCoins = 0; return p; });
      },
      prefersReducedMotion: function () {
        var m = load().settings.reducedMotion;
        if (m === 'on') return true;
        if (m === 'off') return false;
        try { return !!(env.matchMedia && env.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
      },
      mountBackButton: function (opts) {
        var doc = env.document;
        if (!doc || doc.getElementById('hfz-back')) return;
        var html = doc.documentElement;
        var corner = (opts && opts.corner) || html.getAttribute('data-hfz-corner') || 'tl';
        var pos = { tl: 'top:12px;left:12px', tr: 'top:12px;right:12px', bl: 'bottom:12px;left:12px', br: 'bottom:12px;right:12px' }[corner] || 'top:12px;left:12px';
        var a = doc.createElement('a');
        a.id = 'hfz-back';
        a.href = '/';
        a.setAttribute('aria-label', 'Back to arcade');
        a.textContent = '🕹️';
        a.style.cssText = 'position:fixed;' + pos + ';z-index:2147483000;width:56px;height:56px;display:flex;' +
          'align-items:center;justify-content:center;font-size:28px;text-decoration:none;border-radius:16px;' +
          'background:rgba(12,6,28,.78);border:2px solid #b06cff;box-shadow:0 0 14px #b06cffaa,inset 0 0 10px #22e8ff55;' +
          '-webkit-tap-highlight-color:transparent;';
        doc.body.appendChild(a);
      }
    };
    return api;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { createBridge: createBridge, KEY: KEY };

  if (root && root.document) {
    var safeStorage = null;
    try { safeStorage = root.localStorage; } catch (e) { safeStorage = null; }
    var bridge = createBridge({ storage: safeStorage, matchMedia: root.matchMedia && root.matchMedia.bind(root), document: root.document });
    root.HFZArcade = bridge;
    var mount = function () { if (!root.document.documentElement.hasAttribute('data-hfz-no-back')) bridge.mountBackButton(); };
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', mount);
    else mount();
  }
})(typeof window !== 'undefined' ? window : null);
