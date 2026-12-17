// The arithmetic of one day's list. Pure functions over an array of items, each { dur, gap, pin?, at? }.
// Items are sequential: each starts `gap` minutes after the one before ends (a negative gap is an overlap), counted
// from ANCHOR for the first; an item with pin set starts at `at` regardless. Nothing derived is stored: starts are
// always recomputed with layout().
export const LO = 360;     // 06:00, the earliest time the timeline shows
export const ANCHOR = 420; // 07:00, where an unpinned first item starts when its gap is 0

// The storable form. Outlook's own events (ids 'c-…') are left out, and an item that has its meeting's length is
// counted at its own again, both without moving anything else.
export function strip(list) {
  if (list.some(i => i.ev)) { const s = layout(list), keep = list.map((i, k) => [i, s[k]]).filter(([i]) => !String(i.id).startsWith('c-')); list = regap(keep.map(([i]) => i.ownDur ? { ...i, dur: i.ownDur } : i), keep.map(([, t]) => t)); }
  const F = Number.isFinite; return list.map(({ id, task, gap, done, pin, at }) => { gap = F(gap) ? gap : 0; return pin && F(at) ? { id, task, gap, done, pin, at } : { id, task, gap, done }; });
}
export function layout(items) { const F = Number.isFinite; let t = ANCHOR; return items.map(it => { const s = it.pin && F(it.at) ? it.at : t + (F(it.gap) ? it.gap : 0); t = s + (F(it.dur) ? it.dur : 0); return s; }); }
export function regap(items, starts) { const F = Number.isFinite; let t = ANCHOR; return items.map((it, i) => { const o = { ...it }, s = F(starts[i]) ? starts[i] : t; o.gap = s - t; if (o.pin) o.at = s; t = s + (F(o.dur) ? o.dur : 0); return o; }); }
export function overlaps(items) { const s = layout(items); let n = 0; items.forEach((it, i) => { if (i && it.pin) n += Math.max(0, s[i - 1] + items[i - 1].dur - s[i]); }); return n; }
export function endOf(items) { const s = layout(items); return s.length ? s[s.length - 1] + items[items.length - 1].dur : 540; }
export function insertAt(items, inst, S) {
  const st = layout(items), D = inst.dur; if (!Number.isFinite(S)) S = endOf(items);
  let k = items.findIndex((it, i) => S + D / 2 < st[i] + it.dur / 2);
  if (k < 0) k = items.length;
  const prevEnd = k > 0 ? st[k - 1] + items[k - 1].dur : LO;
  const start = Math.max(prevEnd, S), base = k > 0 ? prevEnd : ANCHOR;
  const out = items.map(i => ({ ...i }));
  if (out[k]) out[k].gap = Math.max(0, st[k] - (start + D));
  out.splice(k, 0, { ...inst, gap: start - base, at: start });
  return out;
}
export function forceAt(items, inst, S) {
  const rs = layout(items); if (!Number.isFinite(S)) S = endOf(items);
  let k = items.findIndex((it, i) => rs[i] + it.dur / 2 > S); if (k < 0) k = items.length;
  const order = [...items.slice(0, k), { ...inst, pin: true, at: S }, ...items.slice(k)];
  const starts = [...rs.slice(0, k), S], ins = order[k];
  let end = S + ins.dur;
  for (let j = k + 1; j < order.length; j++) { const s = order[j].pin ? order[j].at : Math.max(rs[j - 1], end); starts.push(s); end = s + order[j].dur; }
  return regap(order, starts);
}
// Puts an item at S, over whatever is there: nothing else moves.
export function place(items, inst, S) {
  const s = layout(items); let k = s.findIndex(x => x > S); if (k < 0) k = items.length;
  return regap([...items.slice(0, k), inst, ...items.slice(k)], [...s.slice(0, k), S, ...s.slice(k)]);
}
export function removeKeep(items, id) {
  const i = items.findIndex(x => x.id === id);
  if (i < 0) return items.map(x => ({ ...x }));
  const s = layout(items);
  return regap(items.filter((_, j) => j !== i), s.filter((_, j) => j !== i));
}
// Minutes to pixels for the day timeline, and back. Short items are stretched to a readable minimum height and
// finished ones can be collapsed to it, so the mapping is not linear: y(m) and its inverse inv(px).
export function timeMap(items, ppm = 1.6, col = true) {
  const lo = LO, MIN = 27, st = layout(items), segs = [];
  items.forEach((it, i) => { const ex = MIN - it.dur * ppm; if (ex > 0 || (col && it.done && it.dur > 0)) segs.push({ s: st[i], e: st[i] + it.dur, ex }); });
  const y = m => segs.reduce((a, g) => a + g.ex * Math.min(1, Math.max(0, (m - g.s) / (g.e - g.s))), (m - lo) * ppm);
  const inv = px => { let a = lo - 1440, b = lo + 2880; for (let k = 0; k < 40; k++) { const c = (a + b) / 2; if (y(c) < px) a = c; else b = c; } return (a + b) / 2; };
  return { y, inv };
}
