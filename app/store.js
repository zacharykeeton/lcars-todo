// Shared data: one copy on the server (data/state.json, through the dev server), so desktop and phone show the same
// list. logic.js reads it once at start (store.data, store.autoCfg) and hands every change back (store.save,
// store.saveAuto).
//
// Every save carries the revision it was based on. If another device saved in between, the server refuses (409) and
// this page takes the server's copy instead, dropping its own last change: one person uses this, so two devices
// changing things in the same second is a fluke, and merging lists whose order matters is not worth getting wrong.
// The server also announces each save, so an open page on the other device follows along without a reload.
const CLIENT = Math.random().toString(36).slice(2, 10); // lets a page ignore the announcement of its own save
// Per-device view preferences logic.js keeps in localStorage. The server can hold first-visit defaults for them
// (the "ui" block written by tools/import-export.mjs).
const UI_KEYS = { focus: 'tf-v4-focus', view: 'tf-v4-view', mini: 'tf-v4-mini', projW: 'tf-v2-projw', spanZoom: 'tf-v4-span-zoom', spanRoutine: 'tf-v4-span-routine' };

let doc = { data: null, autoCfg: {} }, rev = 0, logic = null;
let inflight = false, dirty = false, retryT = null, pulling = false;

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

async function flush() {
  inflight = true; dirty = false; clearTimeout(retryT);
  let r;
  try {
    r = await fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Client': CLIENT }, body: JSON.stringify({ rev, data: doc.data, autoCfg: doc.autoCfg }) });
  } catch (e) {
    inflight = false; dirty = true; badge('Offline · changes not saved yet', true); retryT = setTimeout(flush, 3000); return;
  }
  inflight = false;
  if (r.status === 409) { dirty = false; return pull('Changed on another device · your last change was dropped'); }
  if (!r.ok) { dirty = true; badge('Save failed (HTTP ' + r.status + ') · retrying', true); retryT = setTimeout(flush, 5000); return; }
  rev = (await r.json()).rev; badge(null);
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
      doc = { data: s.data, autoCfg: s.autoCfg || {} }; rev = s.rev;
      logic.adoptRemote();
      if (note) badge(note, true, 6000);
    }
  } catch (e) { /* offline: the next save or reconnect will sort it out */ }
  pulling = false;
}

export const store = {
  // Called once before the app mounts. Throws when the server cannot be reached, so the app never starts on sample
  // data and then saves that over the real list.
  async init() {
    const s = await getState();
    doc = { data: s.data, autoCfg: s.autoCfg || {} }; rev = s.rev;
    if (s.store === 'demo') document.title += ' (demo)';
    try { for (const [k, key] of Object.entries(UI_KEYS)) if (s.ui?.[k] != null && localStorage.getItem(key) == null) localStorage.setItem(key, String(s.ui[k])); } catch (e) {}
  },
  attach(l) {
    logic = l;
    let opened = false;
    const es = new EventSource('/__events');
    es.addEventListener('reload', () => location.reload()); // a source file changed (dev server)
    es.addEventListener('state', e => { const m = JSON.parse(e.data); if (m.by !== CLIENT && m.rev !== rev) pull(); });
    es.onopen = () => { if (opened) pull(); opened = true; }; // reconnected: announcements may have been missed
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); }); // phones pause background tabs
  },
  // Tools and tests (tools/headless.mjs): start from this copy instead of fetching one.
  use(d) { doc = { data: d?.data ?? null, autoCfg: d?.autoCfg || {} }; rev = d?.rev ?? 0; },
  data: () => doc.data,
  autoCfg: () => doc.autoCfg || {},
  save(data) { doc = { ...doc, data }; inflight ? (dirty = true) : flush(); },
  saveAuto(autoCfg) { doc = { ...doc, autoCfg }; inflight ? (dirty = true) : flush(); },
};
