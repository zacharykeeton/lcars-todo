// Shared data: one copy on the server (data/state.json, through the dev server), so desktop and phone show the same
// list. logic.js reads it once at start (store.data, store.autoCfg) and hands every change back (store.save,
// store.saveAuto).
//
// Every save carries the revision it was based on. If another device saved in between, the server refuses (409) and
// this page takes the server's copy instead, dropping its own last change: one person uses this, so two devices
// changing things in the same second is a fluke, and merging lists whose order matters is not worth getting wrong.
// The captain's log is the exception, because a typed note is not a tick you can redo: its entries are independent of
// each other, so this page's are put onto the server's copy and sent again (lib/logbook.js). Until the server has
// them they are also kept in localStorage, so a closed tab or a reload loses none.
// The server also announces each save, so an open page on the other device follows along without a reload.
import { logDiff, applyDiff } from './lib/logbook.js';

const CLIENT = Math.random().toString(36).slice(2, 10); // lets a page ignore the announcement of its own save
// Per-device view preferences logic.js keeps in localStorage. The server can hold first-visit defaults for them
// (the "ui" block written by tools/import-export.mjs).
const UI_KEYS = { focus: 'tf-v4-focus', view: 'tf-v4-view', mini: 'tf-v4-mini', projW: 'tf-v2-projw', spanZoom: 'tf-v4-span-zoom', spanRoutine: 'tf-v4-span-routine' };

let doc = { data: null, autoCfg: {} }, rev = 0, logic = null;
let inflight = false, dirty = false, retryT = null, pulling = false;
let demo = false;
let calDoc = null; // Outlook's events (GET /api/calendar): read by the server, never saved from here
let agreed = {}; // the data as the server last had it: what this page has changed since is measured against it
let resend = false;
const UNSENT = 'tf-v4-log-unsent';
function keepUnsent() {
  const d = logDiff(agreed.log, doc.data?.log);
  try { d ? localStorage.setItem(UNSENT, JSON.stringify(d)) : localStorage.removeItem(UNSENT); } catch (e) {}
}

// A small pill at the top of the screen, only while something needs saying.
let badgeEl = null, badgeT = null;
function badge(text, bad, ms) {
  clearTimeout(badgeT);
  if (!text) { if (badgeEl) badgeEl.hidden = true; return; }
  if (!badgeEl) {
    badgeEl = document.createElement('div');
    badgeEl.style.cssText = "position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:2147483000;max-width:92vw;padding:3px 14px;border-radius:999px;color:#000;font:600 13px/1.5 'Antonio',sans-serif;letter-spacing:.08em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none";
    document.body.appendChild(badgeEl);
  }
  badgeEl.textContent = text; badgeEl.style.background = bad ? '#CC6666' : '#99CCFF'; badgeEl.hidden = false;
  if (ms) badgeT = setTimeout(() => badge(null), ms);
}

async function getState() {
  const r = await fetch('/api/state', { cache: 'no-store' });
  if (!r.ok) throw new Error('GET /api/state: HTTP ' + r.status);
  return r.json();
}

async function getCalendar() {
  const r = await fetch('/api/calendar', { cache: 'no-store' }); if (!r.ok) throw new Error('GET /api/calendar: HTTP ' + r.status);
  const c = await r.json(); return (calDoc = c.events ? c : null);
}
async function flush() {
  inflight = true; dirty = false; clearTimeout(retryT);
  const sent = doc.data;
  let r;
  try {
    r = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Client': CLIENT }, body: JSON.stringify({ rev, data: doc.data, autoCfg: doc.autoCfg }) });
  } catch (e) {
    inflight = false; dirty = true; badge('Offline · changes not saved yet', true); retryT = setTimeout(flush, 3000); return;
  }
  inflight = false;
  if (r.status === 409) {
    dirty = false;
    const more = ['projects', 'tasks', 'days', 'skips', 'cal'].some(k => doc.data[k] !== agreed[k]); // something besides log entries
    return pull(more ? 'Changed on another device · your last change was dropped' : null);
  }
  if (!r.ok) { dirty = true; badge('Save failed (HTTP ' + r.status + ') · retrying', true); retryT = setTimeout(flush, 5000); return; }
  rev = (await r.json()).rev; agreed = sent; keepUnsent(); badge(null);
  if (dirty) flush();
}

// Take the server's copy if it has moved on. Skipped while this page has a save of its own on the way (that save
// will be accepted or refused, and a refusal lands back here).
async function pull(note) {
  if (pulling || inflight || dirty || !logic) return;
  pulling = true;
  try {
    const s = await getState();
    if (s.rev !== rev && !inflight && !dirty) {
      for (let i = 0; i < 60 && logic.busy(); i++) await new Promise(ok => setTimeout(ok, 500)); // let a drag finish first
      const mine = s.data && logDiff(agreed.log, doc.data?.log); // entries the server does not have yet
      doc = { data: mine ? { ...s.data, log: applyDiff(s.data.log, mine) } : s.data, autoCfg: s.autoCfg || {} }; rev = s.rev;
      logic.adoptRemote();
      agreed = { ...s.data, ...pick(logic.state) };
      if (mine) logic.persist();
      if (note) badge(note, true, 6000);
    }
  } catch (e) { /* offline: the next save or reconnect will sort it out */ }
  pulling = false;
}

// The parts of the state whose identity shows whether this page has changed them.
const pick = st => ({ projects: st.projects, tasks: st.tasks, days: st.days, skips: st.skips, cal: st.cal });

export const store = {
  // Called once before the app mounts. Throws when the server cannot be reached, so the app never starts on sample
  // data and then saves that over the real list.
  async init() {
    const s = await getState();
    await getCalendar().catch(() => {}); // the list works without it
    let unsent = null; try { unsent = s.data && JSON.parse(localStorage.getItem(UNSENT)); } catch (e) {}
    agreed = s.data ?? {}; resend = !!unsent;
    demo = s.store === 'demo';
    doc = { data: unsent ? { ...s.data, log: applyDiff(s.data.log, unsent) } : s.data, autoCfg: s.autoCfg || {} }; rev = s.rev;
    if (s.store === 'demo') document.title += ' (demo)';
    try { for (const [k, key] of Object.entries(UI_KEYS)) if (s.ui?.[k] != null && localStorage.getItem(key) == null) localStorage.setItem(key, String(s.ui[k])); } catch (e) {}
  },
  attach(l) {
    logic = l;
    if (!inflight && !dirty) agreed = { ...agreed, ...pick(l.state) };
    if (resend) l.persist();
    let opened = false;
    const es = new EventSource('/__events');
    es.addEventListener('reload', () => location.reload()); // a source file changed (dev server)
    es.addEventListener('state', e => { const m = JSON.parse(e.data); if (m.by !== CLIENT && m.rev !== rev) pull(); });
    const cal = () => getCalendar().then(c => logic.setState({ calendar: c }), () => {});
    es.addEventListener('calendar', cal);
    es.onopen = () => { if (opened) { pull(); cal(); } opened = true; }; // reconnected: announcements may have been missed
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); }); // phones pause background tabs
  },
  // Tools and tests (tools/headless.mjs): start from this copy instead of fetching one.
  use(d) { calDoc = d?.calendar ?? null; doc = { data: d?.data ?? null, autoCfg: d?.autoCfg || {} }; rev = d?.rev ?? 0; },
  isDemo: () => demo,
  calendar: () => calDoc,
  // Has the server read Outlook now. Resolves once it has; open pages hear of the new events by themselves.
  async syncCalendar() {
    const r = await fetch('/api/calendar/sync', { method: 'POST', headers: { 'X-Client': CLIENT } });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'HTTP ' + r.status);
  },
  data: () => doc.data,
  autoCfg: () => doc.autoCfg || {},
  save(data) { doc = { ...doc, data }; keepUnsent(); inflight ? (dirty = true) : flush(); },
  saveAuto(autoCfg) { doc = { ...doc, autoCfg }; inflight ? (dirty = true) : flush(); },
};
