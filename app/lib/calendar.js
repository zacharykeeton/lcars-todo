// Outlook's events next to the list: which of them mean an item that is already here, and how the rest are shown.
// Pure functions. Events come from data/calendar.json (tools/outlook-calendar.mjs) and are never changed here:
//   { id, series?, day, start, dur, title, busy: 'busy'|'tentative'|'away'|'free', alone, canceled?, until?, who?, place? }
//     series   only on a repeating meeting; alone: nobody else is invited; until: all-day, up to but not including
// What the person decided about them is data (`cal` in state.json):
//   links   key => [task ids] (it is that item) | 'busy' | 'faint' | 'hide' (how to show it)
//   names   key => the title to show here instead of Outlook's
//   done    event id => true, for events that are not an item of the list
//   work    day => true: show the work routines although Outlook says "out"
//   on      syncing is switched on
// A key is an event id (that one occurrence), 's:' + series, or 't:' + title in lower case. The most exact one counts.
export const NONE = { links: {}, names: {}, done: {}, work: {}, on: false };
export const tidy = s => (s ?? '').replace(/^\s*cancell?ed:\s*/i, '').replace(/\s+/g, ' ').trim() || 'Busy';
export const titleKey = e => 't:' + tidy(e.title).toLowerCase();
// A repeating meeting is known by its series and its title: the series survives a new title, the title a new series.
export const keysOf = e => (e.series ? ['s:' + e.series, titleKey(e)] : [titleKey(e)]);
export const lookup = (map, e) => [e.id, ...keysOf(e)].map(k => map[k]).find(v => v != null);

// How an event that is nobody's item is shown: 'busy' (a block that takes the time), 'faint' or 'hide'.
export function shownAs(e, cal) {
  if (e.canceled) return 'hide';
  const v = lookup(cal.links, e);
  if (typeof v === 'string') return v;
  return e.busy === 'free' ? 'hide' : e.busy === 'tentative' ? 'faint' : 'busy';
}

// One day sorted out. tasks: the items an event may be linked to, as { id, at (usual start or null), falls (its own rule
// lands on this day) }. Returns
//   linked  Map task id => event: the item is at the event's time
//   absent  task ids whose meeting is not on this day, so neither are they
//   own, faint   events shown as themselves
//   out     the all-day "away" event, if any
// A repeating meeting decides outright when its item happens. A one-off only lends its time to an item that falls on that
// day anyway, at about that time (within 90 minutes): a calendar hold put in by hand each week may be missing, or
// mean something else ("Hold").
export const NEAR = 90;
export function sortDay(events, D, cal, tasks) {
  const tm = new Map(tasks.map(t => [t.id, t])), linked = new Map(), own = [], faint = [], strict = new Set();
  for (const [k, v] of Object.entries(cal.links)) if (k.startsWith('s:') && Array.isArray(v)) v.forEach(id => tm.has(id) && strict.add(id));
  const out = events.find(e => e.until && e.busy === 'away' && !e.canceled && e.day <= D && D < e.until) ?? null;
  for (const e of events.filter(e => !e.until && e.day === D && !e.canceled).sort((a, b) => a.start - b.start)) {
    const v = lookup(cal.links, e), ids = Array.isArray(v) ? v.filter(id => tm.has(id) && !linked.has(id)) : [];
    const gap = id => Math.abs(tm.get(id).at - e.start);
    const id = e.series ? ids.find(id => tm.get(id).falls) ?? ids[0]
      : ids.filter(id => tm.get(id).falls && tm.get(id).at != null && gap(id) <= NEAR).sort((a, b) => gap(a) - gap(b))[0];
    if (id) { linked.set(id, e); continue; }
    const as = Array.isArray(v) ? (e.busy === 'tentative' ? 'faint' : 'busy') : shownAs(e, cal);
    if (as === 'busy') own.push(e); else if (as === 'faint') faint.push(e);
  }
  return { linked, own, faint, out, strict, absent: [...strict].filter(id => !linked.has(id)) };
}

// Repeating meetings that look like an item already in the list: a good part of the item's name is in the meeting's and they have met at the
// same time at least once. Without the second half, "Dana demo" would be taken for "Dana 1:1".
// tasks: { id, title, falls: day => bool, at }. me: the calendar owner's name, which says nothing about which meeting it is.
const FILLER = new Set(['the', 'and', 'for', 'from', 'with', 'meeting', 'weekly', 'monthly', 'daily', 'sync', 'report', 'week', 'series', 'call']);
export function suggest(events, cal, tasks, me = '') {
  const words = s => tidy(s).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [], mine = words(me);
  const telling = s => words(s).filter(w => !FILLER.has(w) && !mine.some(m => w.startsWith(m) && w.length <= m.length + 1));
  const groups = new Map(); for (const e of events) if (e.series && !e.until && lookup(cal.links, e) == null) groups.set(e.series, [...(groups.get(e.series) ?? []), e]);
  const taken = new Set(Object.values(cal.links).flat()), pairs = [];
  for (const l of groups.values()) {
    const e = l.at(-1), B = telling(e.title), run = tidy(e.title).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    for (const t of tasks) {
      if (taken.has(t.id) || t.at == null) continue;
      const A = telling(t.title), n = A.filter(a => B.some(b => a === b || a.startsWith(b) || b.startsWith(a)) || (a.length > 3 && run.includes(a))).length;
      const met = l.filter(x => t.falls(x.day) && Math.abs(t.at - x.start) <= 15).length;
      if (n / A.length > 1 / 3 && met) pairs.push({ event: e, task: t.id, score: n / A.length + met / l.length });
    }
  }
  const used = new Set(), out = [];
  for (const p of pairs.sort((a, b) => b.score - a.score)) { if (used.has(p.task) || used.has(p.event.series)) continue; used.add(p.task); used.add(p.event.series); out.push({ event: p.event, task: p.task }); }
  return out;
}
