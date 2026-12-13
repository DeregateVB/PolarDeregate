// Research helpers for a Claude session: paste into the game page (javascript tool). Not part of the userscript.
// They only read what the page itself loads or shows. Never call /api/ yourself. A reload removes them.
window.W = ms => new Promise(r => setTimeout(r, ms));
window.P = () => [...document.querySelectorAll('[role=tabpanel]')].find(e => e.offsetParent); // visible side panel
// Record the page's own requests: cap = [{u, m, s, t}]
window.cap = window.cap || [];
if (!window.capHooked) {
  window.capHooked = true;
  const f = window.fetch;
  window.fetch = async (...a) => {
    const r = await f(...a);
    try {
      const u = String(a[0].url || a[0]).replace(location.origin, '');
      if (u.startsWith('/api/')) r.clone().text().then(t => cap.push({ u, m: (a[1] && a[1].method) || 'GET', s: r.status, t }));
    } catch (e) {}
    return r;
  };
}
// Game map (MapLibre, found through the React fiber). Sources: stops, depots, lines, production-buildings.
window.getMap = () => {
  const el = document.querySelector('.maplibregl-map');
  let f = el[Object.keys(el).find(k => k.startsWith('__reactFiber'))];
  for (let d = 0; f && d < 60; d++, f = f.return)
    for (let h = f.memoizedState, i = 0; h && i < 80; h = h.next, i++) {
      const v = h.memoizedState, m = v && (v.getStyle ? v : v.current);
      if (m && typeof m.getStyle === 'function') { window.MAP = m; return true; }
    }
};
// Free preview at lon,lat. First open the build mode: Buildings tab -> Bus stop / Quarry / Farm / ...
// Bus stop -> /api/stops/preview (homeValue, destinationValue, neighbours, defaultName)
// Buildings -> /api/production-buildings/preview and /api/placement/reach. ALWAYS press Cancel afterwards.
window.preview = async (lon, lat) => {
  getMap(); const n = cap.length;
  MAP.setZoom(15); MAP.setCenter([lon, lat]); await W(700);
  MAP.fire('click', { lngLat: new (MAP.getCenter().constructor)(lon, lat), point: MAP.project([lon, lat]), originalEvent: new MouseEvent('click') });
  await W(2000);
  return { answers: cap.slice(n).filter(c => /preview|reach/.test(c.u)).map(c => c.u + ' ' + c.t.slice(0, 600)), panel: P().innerText.slice(0, 500) };
};
// Change page without a reload (keeps an injected script); works only if the link is on the page.
window.go = async href => { const a = document.querySelector(`a[href="${href}"]`); if (!a) return 'nolink ' + href; a.click(); await W(3500); return (document.querySelector('main') || document.body).innerText; };
// Set a React-controlled input or select.
window.setValue = (el, value) => {
  const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
};
// Bus line editor (Routes tab -> Edit): current order and lap time.
window.lap = () => P().innerText.match(/A lap takes[^\n]*/)?.[0];
window.stopOrder = () => [...P().querySelectorAll('button[aria-label^="Remove "]')].map(b => b.getAttribute('aria-label').slice(7)).filter(n => !/band/.test(n));
