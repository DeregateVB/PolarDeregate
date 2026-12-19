// Game operations for a Claude session (NOT the userscript). Proven by hand on Dec 19 2026; use these instead of
// exploring the page again. Store once in the built-in browser, then load in one short call after every page load:
//   localStorage.claudeOps = <this file>        (again only when this file changes)
//   (0, eval)(localStorage.claudeOps)
// Every wait ends as soon as the page shows the result. Only the page's own buttons are used. No script button may be on.
window.OPS = (() => {
  const nap = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 8000) => { for (const t = Date.now(); Date.now() - t < ms; await nap(100)) { const v = fn(); if (v) return v; } return null; };
  const need = (v, why) => { if (!v) throw new Error(why); return v; };
  const txt = e => (e && e.innerText || '').trim();
  const all = (sel, root = document) => [...root.querySelectorAll(sel)];
  const panel = () => all('[role=tabpanel]').find(e => e.offsetParent);
  const btn = (re, root) => all('button,a', root || panel() || document).find(b => re.test(txt(b)));
  const link = re => all('a').find(a => re.test(txt(a)));
  const set = (el, v) => { Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); };
  const labelled = f => all('input[type=checkbox]', f).map(i => ({ i, l: txt(i.closest('label')).replace(/\s+/g, ' ') }));

  const map = async () => { if (location.pathname !== '/play' || !panel()) { need(link(/^Map$/i), 'no Map link').click(); need(await until(panel), 'map did not load'); } };
  const tab = async re => { await map(); const t = need(all('[role=tab]').find(t => re.test(txt(t))), 'no tab'); if (t.getAttribute('aria-selected') !== 'true') t.click(); await until(() => t.getAttribute('aria-selected') === 'true' && panel()); };
  const building = async name => {   // 'Depot 1', 'Bus depot 3', 'Quarry 2', ...
    await tab(/^BUILDINGS/i); const back = btn(/^All (depots|buildings)$/); if (back) back.click();
    const row = new RegExp('^' + name + ' · (level|being)');
    need(await until(() => btn(row)), 'no building ' + name).click();
    need(await until(() => btn(/^All (depots|buildings)$/) && txt(panel()).includes(name)), name + ' did not open');
  };

  // ---- forms: bus line and goods route
  const formOf = re => { const s = all('button[type=submit]').find(b => re.test(txt(b))); return s && s.closest('form'); };
  const row = what => all('li', panel()).find(li => new RegExp(what + '(\\n|$)').test(li.innerText));
  const openRow = async (what, submit) => {
    await tab(/^ROUTES/i);
    if (formOf(/(line|route)$/i)) { btn(/^Cancel$/, formOf(/(line|route)$/i)).click(); await until(() => !formOf(/(line|route)$/i)); }
    const li = need(await until(() => row(what)), 'no ' + what), head = li.querySelector('button[aria-expanded]');
    if (head && head.getAttribute('aria-expanded') === 'false') head.click();
    need(await until(() => btn(/^Edit$/, row(what))), 'no Edit').click();
    return need(await until(() => formOf(submit)), 'editor did not open');
  };
  const save = async f => { need(btn(/^(Save|Create) (line|route)$/, f), 'no save button').click(); need(await until(() => !f.isConnected, 15000), 'not saved: ' + txt(f).slice(-200)); return true; };
  const cancel = async f => { btn(/^Cancel$/, f).click(); await until(() => !f.isConnected); };
  const lineInfo = f => ({ buses: labelled(f).filter(x => x.i.checked).map(x => +(x.l.match(/#(\d+)/) || [])[1]).filter(Boolean), every: +(f.querySelector('input[type=number]') || {}).value || null, lap: (txt(f).match(/A lap takes about ([^.]+)/) || [])[1] });
  // line(7) reads; line(9, { add: [137], remove: [124], every: 11 }) changes and saves
  const line = async (n, change) => {
    const f = await openRow('Line ' + n, /^Save line$/);
    await until(() => /A lap takes about/.test(txt(f)), 6000);   // shows up a moment after the editor
    if (!change) { const info = lineInfo(f); await cancel(f); return info; }
    for (const [list, on] of [[change.add || [], true], [change.remove || [], false]]) for (const num of list) {
      const x = need(labelled(f).find(x => new RegExp('#' + num + '$').test(x.l)), 'no bus #' + num);
      if (x.i.checked !== on) { x.i.click(); await until(() => x.i.checked === on); }
    }
    if (change.every) set(f.querySelector('input[type=number]'), String(change.every));
    await nap(300); const info = lineInfo(f); await save(f); return info;
  };
  const addStop = async (f, name) => {
    const trig = () => all('button[aria-expanded]', f).find(b => txt(b) === 'Add a stop');
    if (trig().getAttribute('aria-expanded') !== 'true') trig().click();
    const option = () => { const l = document.getElementById(trig().getAttribute('aria-controls')); return l && all('[role=option]', l).find(o => new RegExp('^' + name + '\\b').test((o.getAttribute('aria-label') || txt(o)).trim())); };
    need(await until(option), 'stop not offered: ' + name).click();
    await until(() => txt(f).includes(name));
  };
  // collect only one good at a stop of an open route editor
  const onlyGood = async (f, stop, good) => {
    const head = need(all('button[aria-expanded]', f).find(b => txt(b).startsWith(stop)), 'no stop ' + stop);
    if (head.getAttribute('aria-expanded') !== 'true') head.click();
    const sel = need(await until(() => all('select', f).find(s => [...s.options].some(o => /All goods that apply/.test(o.text)))), 'no goods list');
    set(sel, [...sel.options].find(o => /Only/.test(o.text)).value);
    const boxes = () => labelled(f).filter(x => /^(Gravel|Sand|Limestone|Cement|Concrete|Grain|Milk|Logs|Timber|Flour)$/.test(x.l));
    need(await until(() => boxes().length), 'no goods boxes');
    for (const b of boxes()) if (b.i.checked !== (b.l === good)) b.i.click();
  };
  // newRoute(1, ['Farm 1', 'Mill 1'], 52, 'Grain'): loop, supply only at the second stop, no depot return
  const newRoute = async (depot, stops, vehicle, good) => {
    await tab(/^ROUTES/i); need(btn(/^New route$/), 'no New route').click();
    const f = need(await until(() => formOf(/^(Save|Create) route$/)), 'editor did not open'), sel = f.querySelector('select');
    set(sel, [...sel.options].find(o => o.text === 'Depot ' + depot).value);
    for (const s of stops) await addStop(f, s);
    await nap(300);
    const second = labelled(f).filter(x => x.l === 'Collect')[1]; if (second && second.i.checked) second.i.click();
    const back = labelled(f).find(x => /^Return to the depot/.test(x.l)); if (back && back.i.checked) back.i.click();
    need(await until(() => labelled(f).find(x => new RegExp('#' + vehicle + '$').test(x.l))), 'vehicle not offered #' + vehicle).i.click();
    if (good) await onlyGood(f, stops[0], good);
    await nap(300); return save(f);
  };

  // ---- vehicles
  const vehicle = async num => {
    need(link(/^Fleet$/i), 'no Fleet link').click();
    const re = new RegExp('#' + num + '\\b'), tr = need(await until(() => all('tr').find(r => re.test(r.innerText))), 'no vehicle #' + num);
    (tr.querySelector('a,td button') || tr.querySelector('td')).click();
    need(await until(() => location.pathname !== '/play/fleet' && re.test(txt(document.querySelector('main'))) && btn(/^Sell$/, document)), 'vehicle page did not open');
    return { home: !btn(/^Sell$/, document).disabled };
  };
  const sell = async num => {
    if (!(await vehicle(num)).home) return null;
    btn(/^Sell$/, document).click();
    const yes = need(await until(() => btn(/^Sell for €/, document)), 'no confirm'), price = txt(yes);
    yes.click(); await until(() => !yes.isConnected); return price;
  };
  // buy('Bus depot 3', 'vehicle:stoltra_stadtbus', 15000): refuses any other price
  const buy = async (depot, id, euros) => {
    await building(depot); need(btn(/^Buy vehicle$/), 'no shop').click();
    need(await until(() => document.querySelector('input[aria-labelledby="' + id + '-name"]')), 'not sold here').click();
    const re = new RegExp('^Buy for €' + euros.toLocaleString('en-US') + '\\.00$');
    const b = need(await until(() => btn(re, document)), 'price differs'); need(!b.disabled, 'cannot buy'); b.click();
    await nap(1500); return true;
  };
  const recipe = async (name, good) => { await building(name); need(btn(new RegExp('^Make ' + good + ' instead$')), 'recipe not offered').click(); await nap(500); return true; };

  // long jobs run in the background so a tool call never times out: OPS.start('x', () => ...), then OPS.done.x
  const done = {};
  const start = (key, job) => { delete done[key]; (async () => { try { done[key] = { ok: await job() }; } catch (e) { done[key] = { error: e.message }; } })(); return 'started ' + key; };

  return { until, map, tab, building, line, openRow, save, cancel, addStop, onlyGood, newRoute, vehicle, sell, buy, recipe, start, done, panel, btn };
})();
'OPS ready';
