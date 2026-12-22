// What keeps the helper alive (P3, Dec 22 2026): which copy may act, when the browser is opened again, when the phone rings, what is offered as an update.
// Pure decisions, no clock and no network here; tools/watchdog.js carries them out.
const KEEP = { goneMs: 5 * 60000, quietMs: 8 * 60000, openEveryMs: 10 * 60000, tries: 3, alarmEveryMs: 6 * 36e5, errorMs: 30 * 60000 };
// One copy only. s = { id, place, at, on, resting, want } the copy that acts; b = the beat of a copy: { id, place, on, resting }. The user's own browser ('own') goes before any other
function lease(s, b, now) {
  const cur = s && s.id && now - s.at < KEEP.goneMs ? s : null, me = { id: b.id, place: b.place || 'other', at: now, on: b.on || {}, resting: !!b.resting, version: b.version };
  if (!cur || cur.id === b.id) {
    // it was told to rest for the user's own browser
    if (cur && cur.want && cur.want.id !== b.id && now - cur.want.at < KEEP.goneMs) return { state: { ...cur, ...me, on: cur.on, want: cur.want }, go: false, holder: cur.want.place };
    return { state: { ...me, on: anyOn(me.on) || !s ? me.on : s.id === b.id ? me.on : s.on }, go: true, take: s && s.id !== b.id && anyOn(s.on) && !anyOn(me.on) ? s.on : null };
  }
  if (me.place === 'own' && cur.place !== 'own') {
    if (cur.resting && cur.want) return { state: { ...me, on: cur.on }, go: true, take: cur.on };
    return { state: { ...cur, want: { id: b.id, place: me.place, at: now } }, go: false, holder: cur.place };
  }
  return { state: cur, go: false, holder: cur.place };
}
const anyOn = on => Object.values(on || {}).some(Boolean);
// w = { beatAt, out, error, errorAt, openedAt, tries, alarmAt: {} , startedAt }; open = may the browser be opened by itself. Returns what to do: { open, alarm: text }
function watch(w, now, { open }) {
  const out = {}, quiet = now - Math.max(w.beatAt || 0, w.startedAt || 0) > KEEP.quietMs, ring = (k, text) => { if (now - ((w.alarmAt || {})[k] || -Infinity) > KEEP.alarmEveryMs) { out.alarm = text; out.key = k; } };
  if (w.out) ring('out', 'Please sign in to the game again.');
  else if (quiet && open && (w.tries || 0) < KEEP.tries) { if (now - (w.openedAt || 0) > KEEP.openEveryMs) out.open = true; }
  else if (quiet && (open || w.beatAt)) ring('quiet', 'The helper has stopped and could not be restarted.');
  else if (w.error && now - w.errorAt > KEEP.errorMs) ring('error', 'The helper reports the same error for 30 minutes.');
  return out;
}
module.exports = { lease, watch, anyOn, KEEP };
