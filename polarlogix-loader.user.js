// ==UserScript==
// @name         Polarlogix Dispatch Advisor (loader)
// @namespace    calradia.polarlogix
// @version      1.0.0
// @description  Loads the tested script from the helper on this PC, updates it by itself and goes back to the last good one if a new one does not run.
// @match        https://polarlogix.de/*
// @grant        none
// @run-at       document-start
// @noframes
// ==/UserScript==
// Paste once into Tampermonkey; everything later comes from tools/watchdog.js on 127.0.0.1. Switch the old full script off: two copies must not run.
(function () {
  'use strict';
  const LS = 'plaLoader.', BASE = 'http://127.0.0.1:8765', get = k => { try { return JSON.parse(localStorage.getItem(LS + k)); } catch (e) { return null; } }, put = (k, v) => localStorage.setItem(LS + k, JSON.stringify(v));
  const net = window.fetch.bind(window), sleep = ms => new Promise(r => setTimeout(r, ms)), adv = () => window.__plaAdvisor;
  const L = window.__plaLoader = {
    trialMs: 4 * 60000,
    // a new version is on trial until it has run for 4 minutes; more than 3 page loads without that, or no life sign, and the last good one is back
    choose(now) { const t = get('trial'); if (t && (t.loads >= 3 || now - t.at > 20 * 60000)) L.back('did not run'); else if (t) put('trial', { ...t, loads: t.loads + 1 }); return get('now'); },
    back(why) { const t = get('trial'), good = get('good'); put('bad', (get('bad') || []).concat(t ? t.fp : []).slice(-20)); put('trial', null); if (good) put('now', good); put('note', why + (t ? ' (' + t.fp + ')' : '')); },
    healthy(v) { const a = adv(); try { const s = a && a.state(), d = a && a.world(true).data; return !!(a && s && d.depots && d.buildings && (!v || a.version === v)); } catch (e) { return false; } },
    offer(o, now) { const cur = get('now'); if (!o || !o.src || !o.fp || (cur && cur.fp === o.fp) || (get('bad') || []).includes(o.fp) || get('trial')) return false; if (cur) put('good', cur); put('now', o); put('trial', { fp: o.fp, at: now, loads: 0 }); return true; },
  };
  if (window.__plaLoaderTest) return;
  window.__plaPlace = 'own';
  const mine = L.choose(Date.now()); if (mine) try { (0, eval)(mine.src); } catch (e) { L.back('did not start: ' + e.message); location.reload(); return; }
  const inGame = () => /^(\/\w\w)?\/play/.test(location.pathname);
  const beatOut = () => net(BASE + '/beat', { method: 'POST', credentials: 'omit', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'loader', place: 'own', out: true }) }).catch(() => {});
  (async () => {
    await sleep(20000);
    // signed out: only reported, the sign-in is the player's
    if (!inGame()) { for (;;) { if (inGame()) { location.reload(); return; } if (document.querySelector('input[type=password]') || [...document.querySelectorAll('a,button')].some(b => /^(sign in|log in|anmelden|einloggen)$/i.test((b.innerText || '').trim()))) await beatOut(); await sleep(60000); } }
    for (;;) {
      const t = get('trial');
      if (t && L.healthy()) { await sleep(L.trialMs); if (L.healthy()) { put('trial', null); put('good', get('now')); } else { L.back('stopped working'); location.reload(); return; } }
      else if (t && Date.now() - t.at > 5 * 60000) { L.back('no life sign'); location.reload(); return; }
      try { const r = await net(BASE + '/script', { credentials: 'omit' }); if (r.ok && L.offer(await r.json(), Date.now())) { const a = adv(), t0 = Date.now(); while (a && a.state().busy && Date.now() - t0 < 6 * 60000) await sleep(500); location.reload(); return; } } catch (e) {}
      await sleep(5 * 60000);
    }
  })();
})();
