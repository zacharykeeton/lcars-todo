// The app's logic: state, scheduling rules, drag handling, and renderVals(), which computes every value the template
// (view.html) shows. Ported from the design prototype "Timeline Focus v5 LCARS Mobile.dc.html" by tools/extract-design.mjs.
// Shared data is loaded and saved through store.js; per-device view preferences stay in localStorage (tf-v4-* keys).
import { Logic } from './runtime.js';
import { store } from './store.js';
const React = window.React;

export class Component extends Logic {
  static KEY = 'timeline-focus-v4-auto';
  LO = 360; ANCHOR = 420; LEAD = 14;
  WD = ['Su', 'M', 'Tu', 'W', 'Th', 'F', 'Sa'];
  static LC = {
    std: { orange: '#FF9C00', sunflower: '#F7BD5A', peach: '#FFCC99', yellow: '#FFFF33', butter: '#FFFF9C', rose: '#CD6363', lilac: '#CC99CC', apricot: '#FF9E63', indigo: '#646DCC', periwinkle: '#9C9CFF', blue: '#3399FF', sky: '#99CCFF', cream: '#FFFFCC', tan: '#B1957A', copper: '#ED884C', gold: '#F5ED00', ice: '#DDFFFF' },
    fc: { mauve: '#C19880', clay: '#B46757', berry: '#AE697D', plum: '#97567B', ochre: '#C67825', bronze: '#B28452', olive: '#C2B74B', lavender: '#BEBCDF' },
    nem: { royal: '#0A46EE', cobalt: '#3786FF', azure: '#4B8OFF'.replace('O','0'), aqua: '#87EEFF', slate: '#46616E', rust: '#D45F10', brown: '#A35A1A', moss: '#A89B35', sand: '#DFAF71', sage: '#ACA98A' },
    c29: { cyan: '#31C924'.replace('31C924','31C9F4'), mint: '#72E2E4', teal: '#20788C', jade: '#24BEB2', khaki: '#BC956E', blush: '#D19FA2', grape: '#805070', sapphire: '#2062EE' },
    nx: { frost: '#BDEFFF', ocean: '#009CCE', lime: '#DEFFB5', coral: '#CD6363', mist: '#E7FFFF', steel: '#4D6184' },
    c23: { pureBlue: '#0000FF', sky: '#99CCFF', iris: '#6666FF', green: '#99FF66', forest: '#009900', amber: '#FFCC33', azure: '#66CCFF' },
    alert: { red: '#F5173C', crimson: '#A30E24', ruby: '#BF2042', oxblood: '#330512', bone: '#D9D5B8', parchment: '#F1DFBF', charcoal: '#4C4D47', ash: '#9E9993' },
  };
  static PALS = (L => ({
    soft: [L.std.apricot, L.std.butter, '#A6D49F', L.c29.mint, L.std.indigo, L.std.lilac, L.fc.bronze, L.alert.ash],
    spectrum: [L.std.orange, L.c23.amber, L.std.yellow, L.c23.green, L.c23.forest, L.c29.jade, L.nem.aqua, L.std.blue, L.std.indigo, L.std.lilac, L.std.tan, L.alert.ash],
    classic: [L.std.orange, L.std.butter, L.std.indigo, L.std.sky, L.std.lilac, L.std.tan, L.alert.ash],
    nemesis: [L.nem.rust, L.nem.moss, L.c29.jade, L.nem.cobalt, L.nem.aqua, L.fc.mauve, L.nem.sage],
    original: ['#9999FF', '#FF9966', '#FFCC99', '#CC99CC', '#CC6666', '#99CCFF', '#AAAAAA'],
  }))(this.LC);
  get PAL() { return (Component.PALS[this.props.projectPalette] ?? Component.PALS.soft).map(c => [c, c]); }
  importRef = React.createRef(); miniRef = React.createRef(); miniStripRef = React.createRef(); tlScrollRef = React.createRef(); tlRef = React.createRef(); projRef = React.createRef(); stripRef = React.createRef(); compRef = React.createRef();
  sy() { return window.scrollY + (this.state.wide ? this.tlScrollRef.current?.scrollTop ?? 0 : 0); }
  setMini(m) { this.setState({ mini: m }); try { localStorage.setItem('tf-v4-mini', m ? '1' : '0'); } catch (e) {} }
  iso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
  shift(s, n) { const d = this.parse(s); d.setDate(d.getDate() + n); return this.iso(d); }
  todayIso() { return this.iso(new Date()); }
  addInt(s, r) { const d = this.parse(s), n = r.every || 1; if (r.unit === 'day') d.setDate(d.getDate() + n); else if (r.unit === 'week') d.setDate(d.getDate() + 7 * n); else if (r.unit === 'month') d.setMonth(d.getMonth() + n); else d.setFullYear(d.getFullYear() + n); return this.iso(d); }
  wkStart(s) { const x = this.parse(s); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  occurs(r, D) {
    if (!r?.days?.includes(this.parse(D).getDay())) return false;
    if (!(r.wk > 1) || !r.from) return true;
    if (D < r.from) return false;
    return Math.round((this.wkStart(D) - this.wkStart(r.from)) / 6048e5) % r.wk === 0;
  }
  nextOcc(r, from, n) { const out = []; let d = from; for (let i = 0; i < 400 && out.length < n; i++, d = this.shift(d, 1)) if (this.occurs(r, d)) out.push(d); return out; }
  daysTo(s, from) { return Math.round((this.parse(s) - this.parse(from)) / 864e5); }
  short(s) { const r = this.rel(s); return r ?? this.parse(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
  rel(s) { const n = this.daysTo(s, this.todayIso()); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : null; }
  nextOn(days, D) { for (let k = 1; k <= 7; k++) { const x = this.shift(D, k); if (days.includes(this.parse(x).getDay())) return x; } return null; }
  repLabel(r) {
    if (!r) return '';
    if (r.days) { const d = [...r.days].sort(), wk = r.wk > 1 ? ` /${r.wk}wk` : ''; if (!d.length) return 'No days'; if (d.length === 7) return 'Daily' + wk; if (d.join() === '1,2,3,4,5') return 'Weekdays' + wk; return d.map(x => this.WD[x]).join(' ') + wk; }
    const n = r.every || 1;
    if (n === 1) return { day: 'Every day', week: 'Weekly', month: 'Monthly', year: 'Yearly' }[r.unit];
    return `Every ${n} ${r.unit}s`;
  }
  fmt(m) { m = Math.round(m); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`; }
  dur(m) { return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m}m`; }
  uid(p) { return p + Math.random().toString(36).slice(2, 8); }
  pc(pid) { const p = this.state.projects.find(x => x.id === pid); const c = this.PAL[(p?.color ?? this.PAL.length - 1) % this.PAL.length]; return { bg: c[0], border: c[1] }; }
  get ppm() { return this.props.pxPerMin ?? 1.6; }
  get snap() { return Number(this.props.snap ?? 5); }
  timeMap(items) {
    const ppm = this.ppm, lo = this.LO, MIN = 27, st = this.layout(items), segs = [];
    const col = this.props.collapseDone ?? true;
    items.forEach((it, i) => { const ex = MIN - it.dur * ppm; if (ex > 0 || (col && it.done && it.dur > 0)) segs.push({ s: st[i], e: st[i] + it.dur, ex }); });
    const y = m => segs.reduce((a, g) => a + g.ex * Math.min(1, Math.max(0, (m - g.s) / (g.e - g.s))), (m - lo) * ppm);
    const inv = px => { let a = lo - 1440, b = lo + 2880; for (let k = 0; k < 40; k++) { const c = (a + b) / 2; if (y(c) < px) a = c; else b = c; } return (a + b) / 2; };
    return { y, inv };
  }

  seed() {
    const T = this.todayIso();
    const projects = [{ id: 'launch', name: 'Launch', color: 0 }, { id: 'personal', name: 'Personal', color: 1 }, { id: 'admin', name: 'Admin', color: 2 }];
    const tasks = [
      ['k0', 'Coffee & plan the day', 20, 'personal', { days: [1, 2, 3, 4, 5] }],
      ['k1', 'Triage inbox', 30, 'admin'], ['k2', 'Deep work: spec draft', 90, 'launch'],
      ['k3', 'Standup', 15, 'launch', { days: [1, 2, 3, 4, 5] }], ['k4', 'Review PRs', 40, 'launch'],
      ['k5', 'Lunch', 45, 'personal'], ['k6', 'Call with design', 30, 'launch'], ['k7', 'Write release notes', 45, 'launch'],
      ['k8', 'Gym', 60, 'personal', { every: 2, unit: 'day' }],
      ['k9', 'Draft launch email', 45, 'launch'], ['k10', 'QA pass on onboarding', 60, 'launch'], ['k11', 'Update pricing page', 30, 'launch'],
      ['k12', 'Call mum', 20, 'personal'], ['k13', 'Water plants', 10, 'personal', { every: 1, unit: 'week' }],
      ['k14', 'Expense report', 25, 'admin'], ['k15', 'Renew passport', 30, 'admin'], ['k16', 'Plan Q4 goals', 90, 'admin'],
      ['k17', 'Book venue for launch party', 30, 'launch'], ['k18', 'Send September invoice', 15, 'admin'], ['k19', 'Fix staging deploy', 45, 'launch'],
    ].map(([id, title, dur, project, repeat]) => ({ id, title, dur, project, repeat: repeat ?? null, dueBy: null, lastDone: null, done: false }));
    const tm = Object.fromEntries(tasks.map(t => [t.id, t]));
    tm.k13.lastDone = this.shift(T, -9); tm.k8.lastDone = this.shift(T, -2);
    tm.k15.dueBy = this.shift(T, 5); tm.k14.dueBy = this.shift(T, 12);
    const plan = [['k0', 60], ['k1', 0], ['k2', 10], ['k3', 15], ['k4', 5], ['k5', 20], ['k6', 15], ['k7', 10], ['k8', 30]];
    const days = { [T]: plan.map(([task, gap], i) => ({ id: 'i' + i, task, gap, done: i < 2 })) };
    tm.k1.done = true; tm.k1.doneAt = T;
    [['k17', -1], ['k19', -1], ['k18', -3]].forEach(([k, n]) => Object.assign(tm[k], { done: true, doneAt: this.shift(T, n) }));
    return { projects, tasks, days, skips: {}, hideDone: false, autoDel: 0 };
  }
  load() {
    try { const s = store.data(); if (s && Array.isArray(s.tasks)) { const T = this.todayIso(); const days = Object.fromEntries(Object.entries(s.days ?? {}).map(([d, l]) => [d, this.strip(l)])); return { skips: {}, autoDel: 0, ...s, days, tasks: s.tasks.map(t => t.done && !t.repeat && !t.doneAt ? { ...t, doneAt: T } : t) }; } } catch (e) {}
    return this.seed();
  }
  persist() {
    const { projects, tasks, days, skips, hideDone, showDoneProj, autoDel } = this.state;
    store.save({ projects, tasks, days, skips, hideDone, showDoneProj, autoDel });
  }
  commit(patch) {
    const K = ['projects', 'tasks', 'days', 'skips'], st = this.state;
    if (patch?.days) { const used = new Set(Object.values(patch.days).flat().map(i => i.task)), ts = patch.tasks ?? st.tasks; if (ts.some(t => t.block && !used.has(t.id))) patch = { ...patch, tasks: ts.filter(t => !t.block || used.has(t.id)) }; }
    if (patch && K.some(k => k in patch && patch[k] !== st[k])) {
      (this._undo ||= []).push(Object.fromEntries(K.map(k => [k, st[k]])));
      if (this._undo.length > 100) this._undo.shift();
      this._redo = [];
    }
    this.setState(patch, () => this.persist());
  }
  history(dir) {
    const from = dir < 0 ? (this._undo ||= []) : (this._redo ||= []), to = dir < 0 ? (this._redo ||= []) : this._undo;
    const snap = from.pop(); if (!snap) return;
    const st = this.state; to.push({ projects: st.projects, tasks: st.tasks, days: st.days, skips: st.skips });
    this.setState({ ...snap, drag: null, projDrag: null, edit: null, composer: null }, () => this.persist());
  }

  state = { ...this.load(), day: this.todayIso(), drag: null, now: new Date(), wide: typeof window === 'undefined' || window.innerWidth >= 760 || window.innerWidth < 600, phone: typeof window !== 'undefined' && window.innerWidth < 600, sheet: false, more: false, projW: (() => { try { return +localStorage.getItem('tf-v2-projw') || 320; } catch (e) { return 320; } })(), resizing: false, edit: null, composer: null, log: false, auto: null, autoCfg: store.autoCfg() };

  componentDidMount() {
    this.syncPulse(); this.pinPrefAt();
    this._t = setInterval(() => this.setState({ now: new Date() }), 30000);
    setTimeout(() => { const sc = this.tlScrollRef.current; if (sc && this.state.wide && this._nowTop != null) sc.scrollTop = Math.max(0, this._nowTop - sc.clientHeight / 3); }, 50);
    this._rs = () => { const w = window.innerWidth; this.setState({ wide: w >= 760 || w < 600, phone: w < 600 }); };
    this._tmv = ev => { if (this._lpOn) ev.preventDefault(); }; window.addEventListener('touchmove', this._tmv, { passive: false });
    this._rs(); setTimeout(() => this._rs(), 0);
    this._quiet = Date.now() + 600; this._pS = [];
    try { const f = localStorage.getItem('tf-v4-focus'); if (f) this.setState({ focus: f }); } catch (e) {}
    try { if (localStorage.getItem('tf-v4-mini') === '1') this.setState({ mini: true }); { const v = localStorage.getItem('tf-v4-view'); if (['span', 'wweek', 'week'].includes(v)) this.setState({ view: v }); } const sz = localStorage.getItem('tf-v4-span-zoom'); if (sz) this.setState({ spanZoom: sz }); const sr = localStorage.getItem('tf-v4-span-routine'); if (sr != null) this.setState({ spanRoutine: sr === '1' }); } catch (e) {}
    this._mq = window.matchMedia('(min-width: 760px)'); this._mql = () => this._rs(); this._mq.addEventListener?.('change', this._mql);
    if (window.ResizeObserver) { this._vro = new ResizeObserver(() => { { const w = window.innerWidth; if ((w >= 760 || w < 600) !== this.state.wide || (w < 600) !== !!this.state.phone) this._rs(); } }); this._vro.observe(document.documentElement); }
    this._kd = e => {
      if (e.key === 'Escape') return this.setState({ edit: null, composer: null, log: false, auto: null });
      const k = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || (k !== 'z' && k !== 'y')) return;
      const tg = e.target; if (tg && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable)) return;
      if (this.state.drag || this.state.projDrag) return;
      e.preventDefault(); this.history(k === 'y' || e.shiftKey ? 1 : -1);
    };
    const ids = this.staleIds(this.state.autoDel); if (ids.length) this.commit(this.purge(ids));
    window.addEventListener('resize', this._rs); window.addEventListener('keydown', this._kd);
  }
  componentDidUpdate(_, ps) { this.syncPulse(); if (this.state.composer && ps?.composer?.S !== this.state.composer.S) this.focusComposer(); const pd = this._prevDay; this._prevDay = this.state.day; if (pd && pd !== this.state.day) this.dayFx(this.state.day > pd ? 1 : -1); }
  dayFx(dir) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const tl = this.tlRef.current; if (!tl) return;
    const ease = 'cubic-bezier(.45,0,.25,1)', vh = window.innerHeight;
    (this._dayAnims || []).forEach(a => a.cancel()); this._dayAnims = [];
    const rows = [...tl.children].filter(el => el.style.position === 'absolute' && !el.querySelector('input'));
    const top0 = tl.getBoundingClientRect().top;
    rows.forEach(el => {
      const y = el.getBoundingClientRect().top, at = Math.max(0, Math.min(1, (y - Math.max(top0, 0)) / vh));
      this._dayAnims.push(el.animate([
        { clipPath: dir > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)', opacity: 0, translate: `${dir * 18}px 0` },
        { clipPath: 'inset(0 0 0 0)', opacity: 1, translate: '0 0', filter: 'brightness(1.3)', offset: .7 },
        { clipPath: 'inset(0 0 0 0)', opacity: 1, translate: '0 0', filter: 'brightness(1)' }
      ], { duration: 420, delay: Math.round(at * 360), easing: ease, fill: 'backwards' }));
    });
    const r = tl.getBoundingClientRect(), top = Math.max(0, r.top), bot = Math.min(vh, r.bottom);
    if (bot > top) {
      const box = document.createElement('div');
      Object.assign(box.style, { position: 'fixed', left: r.left - 26 + 'px', width: r.width + 26 + 'px', top: top + 'px', height: bot - top + 'px', overflow: 'hidden', pointerEvents: 'none', zIndex: 50 });
      const line = document.createElement('div');
      Object.assign(line.style, { position: 'absolute', left: 0, right: 0, top: 0, height: '3px', background: '#FF9900', boxShadow: '0 0 0 1px #000, 0 -24px 32px -8px #FF990055' });
      box.append(line); document.body.append(box);
      line.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: `translateY(${bot - top}px)`, opacity: .2 }], { duration: 720, easing: ease, fill: 'forwards' }).onfinish = () => box.remove();
    }
    const roots = [this.stripRef.current?.closest('header'), this.miniRef.current].filter(Boolean), q = k => roots.flatMap(r => [...r.querySelectorAll(`[data-lc="${k}"]`)]);
    const tok = this._decTok = (this._decTok || 0) + 1;
    const decode = (el, dur, delay, pool) => {
      const nodes = [], walk = n => n.nodeType === 3 ? nodes.push(n) : n.childNodes.forEach(walk); walk(el);
      const fin = nodes.map(n => n.nodeValue), total = fin.reduce((a, t) => a + t.length, 0) || 1, t0 = performance.now() + delay;
      const rnd = ch => /[0-9]/.test(ch) ? '0123456789'[Math.random() * 10 | 0] : /[A-Za-z]/.test(ch) ? pool[Math.random() * pool.length | 0] : ch;
      let last = 0;
      const tick = now => {
        if (tok !== this._decTok) { nodes.forEach((n, i) => { if (n.isConnected) n.nodeValue = fin[i]; }); return; }
        const p = (now - t0) / dur;
        if (now - last > 45 || p >= 1) { last = now; let k = 0;
          nodes.forEach((n, i) => { if (!n.isConnected) return; n.nodeValue = p >= 1 ? fin[i] : [...fin[i]].map(ch => (k++ / total) < p * 1.15 - .15 ? ch : rnd(ch)).join(''); }); }
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    q('stat').forEach((el, i) => {
      decode(el, 520, i * 110, 'ABCDEHKNRSTUX');
      el.animate([{ color: '#FF9900', opacity: .4 }, { color: '#FF9900', opacity: 1, offset: .5 }, { color: '#FFCC99' }], { duration: 640 + i * 110, easing: ease });
    });
    q('title').forEach(el => {
      if (this.miniRef.current?.contains(el)) el.style.width = '', el.style.width = Math.ceil(el.getBoundingClientRect().width) + 'px'; clearTimeout(el._wT); el._wT = setTimeout(() => { el.style.width = ''; }, 760);
      decode(el, 560, 60, 'ABEHKNRSUXZ');
      el.animate([{ clipPath: dir > 0 ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)', color: '#FFCC99' }, { clipPath: 'inset(0 0 0 0)', color: '#FFCC99', offset: .35 }, { color: '#FF9900' }], { duration: 640, easing: ease });
    });
    q('rel').forEach(el => el.animate([{ transform: 'scaleX(0)', transformOrigin: 'right', opacity: 0 }, { transform: 'scaleX(1)', transformOrigin: 'right', opacity: 1, offset: .5 }, { opacity: .4, offset: .62 }, { opacity: 1, offset: .74 }, { opacity: 1 }], { duration: 560, delay: 120, easing: ease, fill: 'backwards' }));
    const di = (this.parse(this.state.day).getDay() + 6) % 7;
    [this.stripRef.current?.children[di], this.miniStripRef.current?.children[di]].forEach(cell => cell?.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.8)', offset: .3 }, { filter: 'brightness(1)', offset: .55 }, { filter: 'brightness(1.4)', offset: .7 }, { filter: 'brightness(1)' }], { duration: 520, easing: 'steps(6,end)' }));
  }
  focusComposer(n = 0) {
    const el = this.compRef.current;
    if (el) { el.focus({ preventScroll: true }); if (document.activeElement === el) return; }
    if (n < 10) requestAnimationFrame(() => this.focusComposer(n + 1));
  }
  componentWillUnmount() { clearInterval(this._t); this._pS?.forEach(([el, f]) => el.removeEventListener('scroll', f)); this._vro?.disconnect(); this._mq?.removeEventListener?.('change', this._mql); window.removeEventListener('resize', this._rs); window.removeEventListener('keydown', this._kd); this.endDrag(); }

  // ---- day model
  dayList(D, st = this.state) {
    const tm = Object.fromEntries(st.tasks.map(t => [t.id, t]));
    // Auto-generated occurrences (v-…) left over from an older repeat rule are dropped if the rule no longer lands on D (done ones stay as history; manual moves have non-v ids)
    const stale = i => !i.done && String(i.id).startsWith('v-') && tm[i.task].repeat?.days && !this.occurs(tm[i.task].repeat, D);
    const stored = (st.days[D] ?? []).filter(i => tm[i.task] && !stale(i));
    const wd = this.parse(D).getDay(), skip = st.skips[D] ?? [];
    const virt = st.tasks.filter(t => this.occurs(t.repeat, D) && !stored.some(i => i.task === t.id) && !skip.includes(t.id));
    const meta = i => ({ ...i, dur: tm[i.task].dur, block: !!tm[i.task].block, title: tm[i.task].block ? (st.projects.find(p => p.id === tm[i.task].project)?.name ?? tm[i.task].title) : tm[i.task].title, project: tm[i.task].project, repeat: tm[i.task].repeat });
    let list = stored.map(meta);
    if (!virt.length) return list;
    // Place each occurrence at the time it was last scheduled on an earlier day
    const prior = Object.keys(st.days).filter(d => d < D).sort().reverse();
    const lastStart = tid => {
      for (const d of prior) {
        const l = st.days[d].filter(i => tm[i.task]).map(meta), k = l.findIndex(i => i.task === tid);
        if (k >= 0) return { S: this.layout(l)[k], pin: !!l[k].pin };
      }
      return null;
    };
    // Pinned on the most recent earlier day → stays pinned at that time
    const known = [], unknown = [];
    // Remembered time outside the project's window that weekday → snap back into the window (don't inherit a one-off move)
    virt.forEach(t => {
      const p = lastStart(t.id), ws = this.winsFor(t.project, wd, st);
      let S = p?.pin ? p.S : (t.prefAt ?? p?.S), pin = !!p?.pin || t.prefAt != null; if (!Number.isFinite(S)) { S = null; pin = false; }
      if (S != null && this.foreign(t.project, wd, S, t.dur, st)) { const H = this.homeOf(t.id, st) ?? ws[0]?.s; if (H != null && !this.foreign(t.project, wd, H, t.dur, st)) { S = H; pin = false; } }
      (S == null ? unknown : known).push({ t, S, pin });
    });
    known.sort((a, b) => (b.pin - a.pin) || a.S - b.S).forEach(({ t, S, pin }) => {
      const inst = meta({ id: `v-${t.id}-${D}`, task: t.id, done: false });
      list = pin ? this.forceAt(list, inst, S) : this.insertAt(list, inst, S);
    });
    unknown.forEach(({ t }) => list.push(meta({ id: `v-${t.id}-${D}`, task: t.id, gap: list.length ? 0 : 60, done: false })));
    return list;
  }
  winsFor(pid, wd, st = this.state) { const p = st.projects.find(x => x.id === pid); if (!p) return []; const ids = this.projWin(p); return this.acfg.wins.filter(w => ids.includes(w.id) && w.days.includes(wd)).sort((a, b) => a.s - b.s); }
  fits(ws, S, dur) { return ws.some(w => S >= w.s && S + dur <= w.e); }
  // Does [S, S+dur) overlap a window that day which the project isn't assigned to (e.g. personal task inside Work)?
  foreign(pid, wd, S, dur, st = this.state) {
    const p = st.projects.find(x => x.id === pid); if (!p) return false; const ids = this.projWin(p);
    if (!this.acfg.wins.some(w => ids.includes(w.id) && w.days.includes(wd))) return false; // project has no window that weekday → nothing is "foreign"
    return this.acfg.wins.some(w => !ids.includes(w.id) && w.days.includes(wd) && S < w.e && S + dur > w.s);
  }
  // Home time of a recurring task: preferred time, else most common historical start that wasn't drifted into a foreign window
  homeOf(tid, st = this.state) {
    const t = st.tasks.find(x => x.id === tid); if (!t?.repeat) return null; if (t.prefAt != null) return t.prefAt;
    const c = this._homeC;
    if (!c || c.days !== st.days || c.tasks !== st.tasks || c.cfg !== st.autoCfg) {
      const tm = Object.fromEntries(st.tasks.map(x => [x.id, x])), cnt = {};
      Object.keys(st.days).sort().forEach(d => { const wd = this.parse(d).getDay(), l = st.days[d].filter(i => tm[i.task]).map(i => ({ ...i, dur: tm[i.task].dur })), s = this.layout(l); l.forEach((i, k) => { const tk = tm[i.task]; if (!tk.repeat || this.foreign(tk.project, wd, s[k], i.dur, st)) return; const m = (cnt[i.task] = cnt[i.task] || {}), v = Math.round(s[k] / 15) * 15; m[v] = (m[v] || 0) + 1; }); });
      const map = {}; Object.entries(cnt).forEach(([id, m]) => { let b = null; Object.entries(m).forEach(([v, n]) => { if (b == null || n >= m[b]) b = v; }); map[id] = +b; });
      this._homeC = { days: st.days, tasks: st.tasks, cfg: st.autoCfg, map };
    }
    const h = this._homeC.map[tid]; return h == null ? null : Math.max(0, Math.min(h, 1440 - t.dur));
  }
  // Recurring tasks sitting inside another project's window, whose home time is inside their own window
  kickList(D = this.state.day) {
    const list = this.dayList(D), s = this.layout(list), wd = this.parse(D).getDay();
    return list.map((it, k) => { const ws = this.winsFor(it.project, wd); return { it, S: s[k], ws, H: this.homeOf(it.task) ?? ws[0]?.s }; })
      .filter(x => x.it.repeat && !x.it.done && x.H != null && this.foreign(x.it.project, wd, x.S, x.it.dur) && !this.foreign(x.it.project, wd, x.H, x.it.dur))
      .map(x => ({ ...x, w: x.ws.find(w => x.H >= w.s && x.H < w.e) ?? { name: x.H >= 1020 ? 'evening' : x.H < 540 ? 'morning' : 'usual time' } }));
  }
  kickOut(D = this.state.day) {
    const ks = this.kickList(D); if (!ks.length) return;
    let list = this.dayList(D); ks.forEach(x => (list = this.removeKeep(list, x.it.id)));
    const free = (l, from, dur) => { const s = this.layout(l); let t = from; l.forEach((it, i) => { const a = s[i], b = a + it.dur; if (b > t && a < t + dur) t = b; }); return t; };
    const left = [];
    ks.sort((a, b) => a.H - b.H).forEach(({ it, H }) => {
      let at = free(list, H, it.dur);
      if (at + it.dur > 1440) {
        const s = this.layout(list), busy = list.map((x, i) => [s[i], s[i] + x.dur]), ok = t => t >= 0 && busy.every(([a, b]) => b <= t || a >= t + it.dur);
        const ends = [1440, ...busy.map(([a]) => a)].filter(e => e <= 1440).sort((a, b) => b - a);
        const e = ends.find(e => ok(e - it.dur)); at = e != null ? e - it.dur : 1440 - it.dur; if (e == null) left.push(it);
      }
      list = this.insertAt(list, { ...it, id: this.uid('i'), pin: false }, at);
    });
    this.commit({ days: { ...this.state.days, [D]: this.strip(list) }, edit: null });
    if (left.length) window.alert(`${w0(left)} didn't fit before midnight, so ${left.length === 1 ? 'it was' : 'they were'} placed at ${left.length === 1 ? 'its' : 'their'} usual time and may overlap.`);
    function w0(l) { return l.map(x => `“${x.title}”`).join(', '); }
  }
  strip(list) { const F = Number.isFinite; return list.map(({ id, task, gap, done, pin, at }) => { gap = F(gap) ? gap : 0; return pin && F(at) ? { id, task, gap, done, pin, at } : { id, task, gap, done }; }); }
  layout(items) { const F = Number.isFinite; let t = this.ANCHOR; return items.map(it => { const s = it.pin && F(it.at) ? it.at : t + (F(it.gap) ? it.gap : 0); t = s + (F(it.dur) ? it.dur : 0); return s; }); }
  regap(items, starts) { const F = Number.isFinite; let t = this.ANCHOR; return items.map((it, i) => { const o = { ...it }, s = F(starts[i]) ? starts[i] : t; o.gap = s - t; if (o.pin) o.at = s; t = s + (F(o.dur) ? o.dur : 0); return o; }); }
  overlaps(items) { const s = this.layout(items); let n = 0; items.forEach((it, i) => { if (i && it.pin) n += Math.max(0, s[i - 1] + items[i - 1].dur - s[i]); }); return n; }
  skipLabel(D) { return D === this.todayIso() ? 'Skip today' : `Skip ${this.short(D)}`; }
  skipDay(taskId, D = this.state.day) {
    const st = this.state; let list = this.dayList(D);
    list.filter(x => x.task === taskId).forEach(x => (list = this.removeKeep(list, x.id)));
    this.commit({ days: { ...st.days, [D]: this.strip(list) }, skips: { ...st.skips, [D]: [...new Set([...(st.skips[D] ?? []), taskId])] }, edit: null });
  }
  togglePin(instId, D = this.state.day) {
    const list = this.dayList(D), starts = this.layout(list);
    this.commit({ days: { ...this.state.days, [D]: this.strip(this.regap(list.map(x => x.id === instId ? { ...x, pin: !x.pin } : x), starts)) } });
  }
  endOf(items) { const s = this.layout(items); return s.length ? s[s.length - 1] + items[items.length - 1].dur : 540; }
  insertAt(items, inst, S) {
    const st = this.layout(items), D = inst.dur; if (!Number.isFinite(S)) S = this.endOf(items);
    let k = items.findIndex((it, i) => S + D / 2 < st[i] + it.dur / 2);
    if (k < 0) k = items.length;
    const prevEnd = k > 0 ? st[k - 1] + items[k - 1].dur : this.LO;
    const start = Math.max(prevEnd, S), base = k > 0 ? prevEnd : this.ANCHOR;
    const out = items.map(i => ({ ...i }));
    if (out[k]) out[k].gap = Math.max(0, st[k] - (start + D));
    out.splice(k, 0, { ...inst, gap: start - base, at: start });
    return out;
  }
  forceAt(items, inst, S) {
    const rs = this.layout(items); if (!Number.isFinite(S)) S = this.endOf(items);
    let k = items.findIndex((it, i) => rs[i] + it.dur / 2 > S); if (k < 0) k = items.length;
    const order = [...items.slice(0, k), { ...inst, pin: true, at: S }, ...items.slice(k)];
    const starts = [...rs.slice(0, k), S], ins = order[k];
    let end = S + ins.dur;
    for (let j = k + 1; j < order.length; j++) { const s = order[j].pin ? order[j].at : Math.max(rs[j - 1], end); starts.push(s); end = s + order[j].dur; }
    return this.regap(order, starts);
  }
  // Already-placed instances of tasks with a set time (today onward) get pinned to that time
  pinPrefAt() {
    const st = this.state, tm = Object.fromEntries(st.tasks.map(t => [t.id, t])), today = this.todayIso();
    let days = st.days, ch = false;
    Object.keys(days).filter(D => D >= today).forEach(D => {
      (days[D] ?? []).forEach(x => {
        const t = tm[x.task]; if (t?.prefAt == null || x.pin || x.done) return;
        const list = this.dayList(D, { ...st, days }), it = list.find(y => y.id === x.id); if (!it) return;
        days = { ...days, [D]: this.strip(this.forceAt(this.removeKeep(list, x.id), it, t.prefAt)) }; ch = true;
      });
    });
    if (ch) this.commit({ days });
  }
  setInstStart(instId, S, D = this.state.day) {
    const list = this.dayList(D), it = list.find(x => x.id === instId); if (!it || isNaN(S)) return;
    this.commit({ days: { ...this.state.days, [D]: this.strip(this.forceAt(this.removeKeep(list, instId), it, S)) } });
  }
  hm(m) { return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
  removeKeep(items, id) {
    const i = items.findIndex(x => x.id === id);
    if (i < 0) return items.map(x => ({ ...x }));
    const s = this.layout(items);
    return this.regap(items.filter((_, j) => j !== i), s.filter((_, j) => j !== i));
  }
  skipPatch(st, D, inst) { return inst.repeat?.days ? { ...st.skips, [D]: [...new Set([...(st.skips[D] ?? []), inst.task])] } : st.skips; }
  schedIndex() {
    const idx = {}, tm = Object.fromEntries(this.state.tasks.map(t => [t.id, t]));
    Object.entries(this.state.days).forEach(([date, list]) => {
      const withDur = list.filter(i => tm[i.task]).map(i => ({ ...i, dur: tm[i.task].dur }));
      const st = this.layout(withDur);
      withDur.forEach((i, k) => (idx[i.task] = idx[i.task] || []).push({ date, start: st[k], done: i.done }));
    });
    Object.values(idx).forEach(a => a.sort((x, y) => x.date < y.date ? -1 : 1));
    return idx;
  }
  parseEntry(s) {
    s = s.trim(); let dur = 30, m;
    if ((m = s.match(/\s+(\d+(?:\.\d+)?)\s*h(?:\s*(\d+)\s*m?)?$/i))) { dur = Math.round(parseFloat(m[1]) * 60 + (+m[2] || 0)); s = s.slice(0, m.index); }
    else if ((m = s.match(/\s+(\d+)\s*m(?:in)?$/i))) { dur = +m[1]; s = s.slice(0, m.index); }
    return { title: s.trim() || 'Untitled', dur: Math.max(5, dur) };
  }
  importSpec(name) {
    return [
      `Format a task list for import into my planner${name ? ` (project: ${name})` : ''}. Output plain text only: one task per line, no bullets, numbering, headings, blank lines or commentary.`,
      '',
      'Each line: <task title> [duration] [date] [time] [| notes]',
      'The optional tokens go at the END of the line, separated by spaces, in any order.',
      '',
      'Duration (default 30m if omitted): 15m, 45m, 1h, 1.5h, 1h 30m',
      'Date: today, tomorrow, a weekday (Mon, Tuesday, Fri — means the next one, including today), 12 Oct, Oct 12, 12/10 (day/month), or 2026-10-12',
      'Time: 24-hour 14:30 or 9:05, or 12-hour 2pm / 9:15am',
      '',
      'Notes (optional): after the scheduling tokens, add " | " then details for the task — context, steps, links. Keep notes on the same line; write \\n for a line break inside notes. For longer notes you may instead put each note line on its own line directly below the task, indented with two spaces.',
      'Scheduling rules: no date and no time = unscheduled backlog task. Date only = placed after the other tasks that day. Time only = today at that time.',
      'Keep titles short and do not end a title with a word or number that could be read as a date, time or duration.',
      '',
      'Examples:',
      'Draft intro 45m',
      'Call Sam 1h tomorrow 14:30',
      'Review notes Fri | Check the Q3 numbers against the forecast',
      'Stand-up 15m 9am',
      'Book venue 20m 12 Oct',
    ].join('\n');
  }
  parseSched(s) {
    const T = this.todayIso(), pad = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const MO = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], WDS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const ymd = (mo, d, y) => { const now = this.parse(T); let dt = new Date(y ?? now.getFullYear(), mo, d); if (y == null && iso(dt) < T) dt = new Date(now.getFullYear() + 1, mo, d); return iso(dt); };
    let date = null, time = null, dur = null, m, hit = true;
    s = ' ' + s.trim();
    while (hit) {
      hit = false;
      const take = (re, fn) => { if (hit || !(m = s.match(re))) return; const v = fn(m); if (v == null) return; s = s.slice(0, m.index); hit = true; return v; };
      if (time == null) time = take(/\s+@?(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i, m => { let H = +m[1] % 12 + (m[3].toLowerCase() === 'pm' ? 12 : 0); return +m[2] > 59 || +m[1] > 12 ? null : H * 60 + (+m[2] || 0); })
        ?? take(/\s+@?([01]?\d|2[0-3]):([0-5]\d)$/, m => +m[1] * 60 + +m[2])
        ?? take(/\s+@([01]?\d|2[0-3])$/, m => +m[1] * 60) ?? null;
      if (date == null) date = take(/\s+(today|tod)$/i, () => T)
        ?? take(/\s+(tomorrow|tmrw)$/i, () => this.shift(T, 1))
        ?? take(/\s+(\d{4})-(\d{2})-(\d{2})$/, m => `${m[1]}-${m[2]}-${m[3]}`)
        ?? take(/\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/, m => +m[2] < 1 || +m[2] > 12 ? null : ymd(+m[2] - 1, +m[1], m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : null))
        ?? take(/\s+(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?$/i, m => { const k = MO.indexOf(m[2].slice(0, 3).toLowerCase()); return k < 0 ? null : ymd(k, +m[1]); })
        ?? take(/\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?$/i, m => { const k = MO.indexOf(m[1].slice(0, 3).toLowerCase()); return k < 0 ? null : ymd(k, +m[2]); })
        ?? take(/\s+(?:next\s+)?(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\.?$/i, m => { const k = WDS.indexOf(m[1].slice(0, 3).toLowerCase()), n = (k - this.parse(T).getDay() + 7) % 7; return this.shift(T, n); }) ?? null;
      if (dur == null) dur = take(/\s+(\d+(?:\.\d+)?\s*h(?:\s*\d+\s*m?)?|\d+\s*m(?:in)?)$/i, m => m[1]) ?? null;
    }
    const { title, dur: d } = this.parseEntry(s + (dur ? ' ' + dur : ''));
    return { title, dur: d, date, time };
  }
  newTask(title, dur, project) { return { id: this.uid('k'), title, dur, project, repeat: null, dueBy: null, lastDone: null, done: false }; }
  updateTask(id, patch) { this.commit({ tasks: this.state.tasks.map(t => t.id === id ? { ...t, ...patch } : t) }); }

  toggleDone(instId, D = this.state.day) {
    const st = this.state, list = this.dayList(D), i = list.findIndex(x => x.id === instId); if (i < 0) return;
    const inst = list[i], nv = !inst.done; list[i] = { ...inst, done: nv };
    const tasks = st.tasks.map(t => {
      if (t.id !== inst.task) return t;
      if (!t.repeat) return { ...t, done: nv, doneAt: nv ? this.todayIso() : null, archived: false };
      if (t.repeat.days) return t;
      if (nv) { const p = { ...t, prevDone: t.lastDone ?? null, lastDone: D, prevDueBy: t.dueBy ?? null }; if (t.dueBy && this.daysTo(t.dueBy, D) <= this.LEAD) p.dueBy = this.addInt(t.dueBy, t.repeat); return p; }
      return { ...t, lastDone: t.prevDone ?? null, dueBy: t.prevDueBy ?? t.dueBy ?? null };
    });
    this.commit({ tasks, days: { ...st.days, [D]: this.strip(list) } });
  }
  toggleTask(id) {
    const st = this.state, t = st.tasks.find(x => x.id === id); if (!t) return;
    if (t.repeat?.days) {
      const T = st.day, list = this.dayList(T), inst = list.find(i => i.task === id);
      if (inst) return this.toggleDone(inst.id, T);
      return this.commit({ days: { ...st.days, [T]: [...this.strip(list), { id: this.uid('i'), task: id, gap: 0, done: true }] } });
    }
    if (t.repeat?.every) {
      const T = st.day, on = t.lastDone === T;
      for (const D of [T]) { const inst = this.dayList(D).find(i => i.task === id && !!i.done === on); if (inst) return this.toggleDone(inst.id, D); }
      return this.updateTask(id, on ? { lastDone: t.prevDone ?? null } : { prevDone: t.lastDone ?? null, lastDone: T });
    }
    const nv = !t.done, days = {};
    Object.entries(st.days).forEach(([d, l]) => (days[d] = l.map(i => i.task === id ? { ...i, done: nv } : i)));
    this.commit({ tasks: st.tasks.map(x => x.id === id ? { ...x, done: nv, doneAt: nv ? this.todayIso() : null, archived: false } : x), days });
  }
  movePatch(instId, fromD, toD, S) {
    const st = this.state, from = this.dayList(fromD), inst = from.find(x => x.id === instId); if (!inst) return null;
    const start = S ?? this.layout(from)[from.indexOf(inst)];
    let to = this.dayList(toD).filter(x => x.task !== inst.task || !inst.repeat?.days);
    to = this.insertAt(to, { ...inst, id: this.uid('i'), done: false }, start);
    const skips = this.skipPatch(st, fromD, inst);
    return { days: { ...st.days, [fromD]: this.strip(this.removeKeep(from, instId)), [toD]: this.strip(to) }, skips };
  }
  moveToEnd(instId, D = this.state.day) {
    const list = this.dayList(D), inst = list.find(x => x.id === instId); if (!inst) return;
    const rest = this.removeKeep(list, instId); rest.push({ ...inst, gap: 0, pin: false });
    this.commit({ days: { ...this.state.days, [D]: this.strip(rest) }, edit: null });
  }
  moveInst(instId, toD, S) { const D = this.state.day; if (toD === D) return; const p = this.movePatch(instId, D, toD, S); if (p) this.commit({ ...p, edit: null }); }
  unschedule(instId, D = this.state.day) {
    const st = this.state, list = this.dayList(D), inst = list.find(x => x.id === instId); if (!inst) return;
    this.commit({ days: { ...st.days, [D]: this.strip(this.removeKeep(list, instId)) }, skips: this.skipPatch(st, D, inst), edit: null });
  }
  deleteTask(id) {
    const st = this.state, D = st.day, days = {};
    Object.entries(st.days).forEach(([d, l]) => { let full = this.dayList(d).filter(x => st.days[d].some(y => y.id === x.id)); full.filter(x => x.task === id).forEach(x => (full = this.removeKeep(full, x.id))); days[d] = this.strip(full); });
    this.commit({ tasks: st.tasks.filter(t => t.id !== id), days, edit: null });
  }
  isArch(t, T = this.todayIso()) { return !t.repeat && !!t.done && (!!t.archived || (t.doneAt ?? T) < T); }
  staleIds(n) { const T = this.todayIso(); return n ? this.state.tasks.filter(t => this.isArch(t, T) && this.daysTo(T, t.doneAt ?? T) > n).map(t => t.id) : []; }
  purge(ids) {
    const st = this.state, days = {};
    Object.entries(st.days).forEach(([d, l]) => {
      if (!l.some(y => ids.includes(y.task))) return (days[d] = l);
      let full = this.dayList(d).filter(x => l.some(y => y.id === x.id));
      full.filter(x => ids.includes(x.task)).forEach(x => (full = this.removeKeep(full, x.id)));
      days[d] = this.strip(full);
    });
    return { tasks: st.tasks.filter(t => !ids.includes(t.id)), days };
  }
  setAutoDel(v) {
    const ids = this.staleIds(v);
    if (ids.length && !window.confirm(`This deletes ${ids.length} task${ids.length === 1 ? '' : 's'} finished more than ${v} days ago. Continue?`)) return;
    this.commit({ autoDel: v, ...(ids.length ? this.purge(ids) : {}) });
  }
  logVals(pName) {
    const st = this.state, T = this.todayIso(), n = st.autoDel || 0;
    const arch = st.tasks.filter(t => this.isArch(t, T)).sort((a, b) => (b.doneAt ?? T).localeCompare(a.doneAt ?? T));
    const groups = [];
    arch.forEach(t => { const k = t.doneAt ?? T; let g = groups[groups.length - 1]; if (!g || g.k !== k) groups.push(g = { k, list: [] }); g.list.push(t); });
    return {
      logLabel: `Done log · ${arch.length}`, hasLog: !!st.log, logEmpty: !arch.length,
      openLog: () => this.setState({ log: true, edit: null, composer: null }), closeLog: () => this.setState({ log: false }),
      autoOpts: [0, 30, 90].map(v => ({ label: v ? `After ${v} days` : 'Never', bg: n === v ? '#FF9900' : '#111111', color: n === v ? '#000000' : '#FF9900', border: n === v ? '#FF9900' : '#555577', set: () => this.setAutoDel(v) })),
      autoHint: n ? `Tasks finished more than ${n} days ago are deleted for good, along with their blocks on past days.` : 'Nothing is deleted automatically.',
      logGroups: groups.map(g => ({
        label: this.short(g.k), meta: `${g.list.length} · ${this.dur(g.list.reduce((a, t) => a + t.dur, 0))}`,
        remove: () => { if (window.confirm(`Delete ${g.list.length} task${g.list.length === 1 ? '' : 's'} finished ${this.short(g.k)} for good?`)) this.commit(this.purge(g.list.map(t => t.id))); },
        items: g.list.map(t => { const c = this.pc(t.project); return { title: t.title, meta: `${pName[t.project] ?? '—'} · ${this.dur(t.dur)}`, swatch: c.bg, swatchBorder: c.border, restore: () => this.toggleTask(t.id), remove: () => this.commit(this.purge([t.id])) }; }),
      })),
    };
  }
  pickProject(v, apply) {
    if (v !== '__new') return apply(v);
    const name = window.prompt('New project name')?.trim(); if (!name) return;
    const p = { id: this.uid('p'), name, color: this.state.projects.length % (this.PAL.length - 1) };
    this.setState({ projects: [...this.state.projects, p] }, () => apply(p.id));
  }

  deleteProject(id) {
    const st = this.state, p = st.projects.find(x => x.id === id); if (!p) return;
    const ids = st.tasks.filter(t => t.project === id).map(t => t.id);
    if (!window.confirm(ids.length ? `Delete “${p.name}” and its ${ids.length} task${ids.length === 1 ? '' : 's'}? Scheduled blocks will be removed too.` : `Delete “${p.name}”?`)) return;
    const days = {};
    Object.entries(st.days).forEach(([d, l]) => { let full = this.dayList(d).filter(x => l.some(y => y.id === x.id)); full.filter(x => ids.includes(x.task)).forEach(x => (full = this.removeKeep(full, x.id))); days[d] = this.strip(full); });
    this.commit({ projects: st.projects.filter(x => x.id !== id), tasks: st.tasks.filter(t => t.project !== id), days, edit: ids.includes(st.edit?.task) ? null : st.edit });
  }
  startProjDrag(e, id) {
    if (e.button != null && e.button !== 0) return;
    if (this.lp(e, s => this.startProjDrag(s, id))) return;
    e.preventDefault(); e.stopPropagation();
    const root = this.projRef.current, rect = {};
    this.state.projects.forEach(p => { const el = root?.querySelector(`[data-proj-id="${p.id}"]`); if (el) { const r = el.getBoundingClientRect(); rect[p.id] = { top: r.top, h: r.height }; } });
    const ids = this.state.projects.map(p => p.id).filter(k => rect[k]);
    const gap = ids.length > 1 && rect[ids[1]] && rect[ids[0]] ? rect[ids[1]].top - rect[ids[0]].top - rect[ids[0]].h : 14;
    const y0 = e.clientY, x0 = e.clientX;
    const calc = y => {
      const dy = y - y0, me = rect[id], c = me.top + me.h / 2 + dy, others = ids.filter(k => k !== id);
      let k = others.findIndex(o => c < rect[o].top + rect[o].h / 2); if (k < 0) k = others.length;
      const order = [...others.slice(0, k), id, ...others.slice(k)], shift = {};
      let top = rect[ids[0]].top;
      order.forEach(o => { if (o !== id) shift[o] = top - rect[o].top; top += rect[o].h + gap; });
      return { id, dy, order, shift };
    };
    let moved = false;
    const mv = ev => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return;
      if (!this.inside(this.projRef, ev.clientX, ev.clientY)) { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); return this.startBlockDrag(ev, id); }
      moved = true; this.setState({ projDrag: calc(ev.clientY) }); };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      if (!moved) { this.animToggle(id); return; }
      const pd = this.state.projDrag, pm = Object.fromEntries(this.state.projects.map(p => [p.id, p]));
      const all = this.state.projects, pos = all.map((p, i) => pd?.order.includes(p.id) ? i : -1).filter(i => i >= 0), next = [...all];
      if (pd) pos.forEach((i, n) => (next[i] = pm[pd.order[n]]));
      this.commit({ projDrag: null, projects: next });
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }

  doneFx(el, on) {
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = el.getBoundingClientRect(), c = on ? '#FFCC99' : '#CC6666', ease = 'cubic-bezier(.45,0,.25,1)';
    const box = document.createElement('div');
    Object.assign(box.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', overflow: 'hidden', pointerEvents: 'none', zIndex: 9999, borderRadius: '4px' });
    const sweep = document.createElement('div');
    Object.assign(sweep.style, { position: 'absolute', top: 0, bottom: 0, width: '45%', background: `linear-gradient(90deg, transparent, ${c}88 70%, ${c})`, mixBlendMode: 'screen' });
    const edge = document.createElement('div');
    Object.assign(edge.style, { position: 'absolute', left: 0, right: 0, height: '2px', background: c, top: on ? 'auto' : 0, bottom: on ? 0 : 'auto', transformOrigin: on ? 'left' : 'right' });
    box.append(sweep, edge); document.body.append(box);
    const from = on ? '-100%' : `${r.width}px`, to = on ? `${r.width}px` : '-100%';
    if (!on) sweep.style.transform = 'scaleX(-1)';
    sweep.animate([{ left: from, opacity: 1 }, { left: to, opacity: .6 }], { duration: 520, easing: ease, fill: 'forwards' });
    edge.animate([{ transform: 'scaleX(0)', opacity: 1 }, { transform: 'scaleX(1)', opacity: 1, offset: .6 }, { transform: 'scaleX(1)', opacity: 0 }], { duration: 640, easing: ease, fill: 'forwards' });
    box.animate([{ opacity: 1 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { duration: 680, fill: 'forwards' }).onfinish = () => box.remove();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!el.isConnected) return;
      el.animate(on
        ? [{ filter: 'brightness(1)' }, { filter: 'brightness(1.6)', offset: .35 }, { filter: 'brightness(1)', offset: .5 }, { filter: 'brightness(1.3)', offset: .62 }, { filter: 'brightness(1)' }]
        : [{ filter: 'brightness(1) saturate(1)' }, { filter: 'brightness(.55) saturate(.4)', offset: .3 }, { filter: 'brightness(1.15) saturate(1)', offset: .7 }, { filter: 'brightness(1) saturate(1)' }],
        { duration: 600, easing: ease });
      const dot = el.querySelector('button span');
      dot?.animate([{ transform: 'scale(1)' }, { transform: on ? 'scale(1.5)' : 'scale(.5)', offset: .4 }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.4,.5,1)' });
    }));
  }

  animToggle(id) {
    const p = this.state.projects.find(x => x.id === id); if (!p) return;
    if (p.collapsed) this.snoozePulse(id);
    const flip = () => this.commit({ projects: this.state.projects.map(x => x.id === id ? { ...x, collapsed: !x.collapsed } : x) });
    this._anim = this._anim || {}; if (this._anim[id]) return;
    const sec = () => this.projRef.current?.querySelector(`[data-proj-id="${id}"]`), s = sec();
    if (!s || p.done || this.state.q || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return flip();
    this._anim[id] = 1; const fin = () => { delete this._anim[id]; };
    const chirp = (el, d = 0) => el?.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(2.4)' }, { filter: 'brightness(1)' }, { filter: 'brightness(2)' }, { filter: 'brightness(1)' }], { duration: 300, delay: d, easing: 'steps(5,end)' });
    const bar = s.querySelector('[data-lc="bar"]'), sw = s.querySelector('[data-lc="sw"]');
    chirp(sw);
    if (!p.collapsed) {
      const body = s.querySelector('[data-lc="body"]'); if (!body) { fin(); return flip(); }
      const rows = [...body.children].reverse(), step = Math.min(38, 220 / Math.max(1, rows.length)), dur = 200;
      rows.forEach((r, i) => r.animate([
        { clipPath: 'inset(0 0 0 0)', filter: 'brightness(1)' },
        { clipPath: 'inset(0 0 0 0)', filter: 'brightness(2)', offset: .3 },
        { clipPath: 'inset(0 100% 0 0)', filter: 'brightness(1)' }
      ], { duration: dur, delay: i * step, easing: 'cubic-bezier(.7,0,.9,.5)', fill: 'forwards' }));
      const total = dur + Math.max(0, rows.length - 1) * step;
      body.style.overflow = 'hidden';
      body.animate([{ height: body.offsetHeight + 'px', marginBottom: '0px' }, { height: '0px', marginBottom: '-6px' }], { duration: 170, delay: Math.max(0, total - 70), easing: 'cubic-bezier(.7,0,.3,1)', fill: 'forwards' });
      bar?.animate([{ transform: 'scaleX(1)', transformOrigin: 'right' }, { transform: 'scaleX(.08)', transformOrigin: 'right', offset: .55 }, { transform: 'scaleX(1)', transformOrigin: 'right' }], { duration: total + 120, easing: 'cubic-bezier(.6,0,.4,1)' });
      setTimeout(() => { flip(); fin(); }, total + 110);
    } else {
      flip();
      bar?.animate([{ transform: 'scaleX(0)', transformOrigin: 'left' }, { transform: 'scaleX(1)', transformOrigin: 'left' }], { duration: 560, easing: 'cubic-bezier(.45,0,.25,1)' });
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const body = sec()?.querySelector('[data-lc="body"]'); if (!body) return fin();
        const h = body.offsetHeight, rows = [...body.children], grow = Math.min(700, 320 + h * 0.6), rowDur = 420;
        body.style.overflow = 'hidden';
        body.animate([{ height: '0px', marginBottom: '-6px' }, { height: h + 'px', marginBottom: '0px' }], { duration: grow, easing: 'cubic-bezier(.45,0,.25,1)' }).onfinish = () => { body.style.overflow = ''; };
        rows.forEach(r => {
          const at = h ? (r.offsetTop + r.offsetHeight * .5) / h : 0;
          r.animate([
            { clipPath: 'inset(0 100% 0 0)', opacity: 0, filter: 'brightness(1)' },
            { clipPath: 'inset(0 0 0 0)', opacity: 1, filter: 'brightness(1.35)', offset: .7 },
            { clipPath: 'inset(0 0 0 0)', opacity: 1, filter: 'brightness(1)' }
          ], { duration: rowDur, delay: Math.round(grow * at * .85), easing: 'cubic-bezier(.25,.6,.3,1)', fill: 'backwards' });
        });
        setTimeout(fin, grow + rowDur);
      }));
    }
  }

  // ---- drag
  inside(ref, x, y, m = 0) { const el = ref.current; if (!el) return false; const r = el.getBoundingClientRect(); return x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m; }
  weekOf(D) { const off = (this.parse(D).getDay() + 6) % 7, s = this.shift(D, -off); return [0, 1, 2, 3, 4, 5, 6].map(k => this.shift(s, k)); }
  stripDayAt(x, y) { const sr = this.state.phone ? this.phStripRef : this.stripRef; if (!this.inside(sr, x, y, 4)) return null; const r = sr.current.getBoundingClientRect(); return this.weekOf(this.state.day)[Math.max(0, Math.min(6, Math.floor((x - r.left) / (r.width / 7))))]; }
  startDrag(e, id, mode, noDrag) {
    if (e.button != null && e.button !== 0) return;
    if (this.lp(e, s => this.startDrag(s, id, mode, noDrag))) return;
    e.stopPropagation();
    if (e.pointerType === 'mouse') e.preventDefault();
    const alone = (this.props.followDefault ?? 'following move') === 'following move' ? e.altKey : !e.altKey;
    this._x = e.clientX; this._y = e.clientY;
    const d = { id, mode, alone, noDrag, moved: false, x0: e.clientX, cy0: e.clientY, y0: e.clientY + this.sy(), dy: 0, orig: this.dayList(this.state.day) };
    if (mode === 'add' || mode === 'preorder') {
      const t = this.state.tasks.find(x => x.id === id), root = this.projRef.current;
      const ids = e.currentTarget?.dataset?.cardId || mode === 'preorder' ? this._visible[t.project] ?? [] : [], rect = {};
      ids.forEach(k => { const el = root?.querySelector(`[data-card-id="${k}"]`); if (el) { const r = el.getBoundingClientRect(); rect[k] = { top: r.top, h: r.height }; } });
      Object.assign(d, { project: t.project, ids, rect, sy0: root?.scrollTop ?? 0, wy0: window.scrollY, noTimeline: !!noDrag });
      d.noDrag = false;
    }
    if (mode === 'add') {
      const r = e.currentTarget.getBoundingClientRect(), t = this.state.tasks.find(x => x.id === id);
      Object.assign(d, { offX: e.clientX - r.left, offY: e.clientY - r.top, w: r.width, task: t, newId: this.uid('i'), x: e.clientX, y: e.clientY });
    }
    this.setState({ drag: d, composer: null });
    this.bindDrag();
  }
  // Project header dragged out of the list → becomes a project time block (a hidden block task created on drop)
  startBlockDrag(e, pid) {
    const st = this.state, p = st.projects.find(x => x.id === pid); if (!p) return;
    const task = { id: this.uid('b'), block: true, title: p.name, dur: 60, project: pid, repeat: null, dueBy: null, lastDone: null, done: false };
    this._x = e.clientX; this._y = e.clientY;
    const d = { id: task.id, mode: 'add', block: true, alone: false, noDrag: false, moved: true, x0: e.clientX, cy0: e.clientY, y0: e.clientY + this.sy(), dy: 0, orig: this.dayList(st.day), project: pid, ids: [], rect: {}, sy0: 0, wy0: window.scrollY, noTimeline: false, offX: 24, offY: 14, w: 240, task, newId: this.uid('i'), x: e.clientX, y: e.clientY };
    this.setState({ drag: d, composer: null, projDrag: null }, () => this.apply());
    this.bindDrag();
  }
  bindDrag() {
    this._move = ev => { this._x = ev.clientX; this._y = ev.clientY; this.apply(); };
    this._up = () => this.finish();
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._up);
    window.addEventListener('pointercancel', this._up);
    const loop = () => {
      const dd = this.state.drag;
      if (dd?.moved && (dd.inList || dd.xproj) && this.state.wide && this.projRef.current) {
        const el = this.projRef.current, r = el.getBoundingClientRect(), y = this._y, e2 = 48;
        const v = y < r.top + e2 ? -Math.ceil((r.top + e2 - y) / 4) : y > r.bottom - e2 ? Math.ceil((y - (r.bottom - e2)) / 4) : 0;
        if (v) { const b = el.scrollTop; el.scrollTop += v; if (el.scrollTop !== b) this.apply(); }
      } else if (dd?.moved) {
        const sc = this.state.wide ? this.tlScrollRef.current : null, edge = sc ? 48 : 70, y = this._y;
        const r = sc ? sc.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
        const v = y < r.top + edge ? -Math.ceil((r.top + edge - y) / 5) : y > r.bottom - edge ? Math.ceil((y - (r.bottom - edge)) / 5) : 0;
        if (v) { if (sc) { const b = sc.scrollTop; sc.scrollTop += v; if (sc.scrollTop !== b) this.apply(); } else { window.scrollBy(0, v); this.apply(); } }
      }
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
  }
  apply() {
    let d = this.state.drag; if (!d || d.noDrag) return;
    const x = this._x, y = this._y;
    if (!d.moved) { if (Math.hypot(x - d.x0, y - d.cy0) < 4) return; d = { ...d, moved: true }; }
    const dy = y + this.sy() - d.y0, D = this.state.day;
    d = { ...d, xproj: null, spanHit: null };
    if (d.mode === 'add') { const wh = this.wkHit(x, y - d.offY); if (wh) return this.setState({ drag: { ...d, wkHit: wh, inList: false, order: null, over: false, overDay: null, x, y } }); }
    d.wkHit = null;
    if (d.mode === 'add') { const sh = this.spanHit(x, y); if (sh) return this.setState({ drag: { ...d, spanHit: sh, inList: false, order: null, over: false, overDay: null, x, y } }); }
    if (d.mode === 'add' && !d.block && this.inside(this.projRef, x, y)) {
      const hit = this.projAt(y);
      if (hit && hit.id !== d.project) return this.setState({ drag: { ...d, xBefore: hit.xBefore, xAfter: hit.xAfter, xproj: hit.id, inList: false, order: null, over: false, overDay: null, x, y } });
    }
    if (d.mode === 'add' || d.mode === 'preorder') {
      const inList = d.mode === 'preorder' || (this.inside(this.projRef, x, y) && !!d.rect[d.id]);
      if (!inList) {
        if (d.noTimeline) return this.setState({ drag: { ...d, inList: false, order: null, x, y } });
      } else {
      const sdy = y - d.cy0 + ((this.projRef.current?.scrollTop ?? 0) - d.sy0) + (this.state.wide ? 0 : window.scrollY - d.wy0);
      const r0 = d.rect[d.id]; if (!r0) return;
      const c = r0.top + r0.h / 2 + sdy, others = d.ids.filter(k => k !== d.id);
      let k = others.findIndex(o => d.rect[o] && c < d.rect[o].top + d.rect[o].h / 2); if (k < 0) k = others.length;
      return this.setState({ drag: { ...d, inList: true, over: false, overDay: null, x, y, sdy, order: [...others.slice(0, k), d.id, ...others.slice(k)] } });
      }
    }
    if (d.mode === 'add') {
      const over = this.inside(this.tlRef, x, y, 24), day = this.stripDayAt(x, y);
      const tlY = this.tlRef.current ? y - d.offY - this.tlRef.current.getBoundingClientRect().top : 0;
      return this.setState({ drag: { ...d, inList: false, order: null, x, y, over: over && !day, tlY, overDay: day } });
    }
    if (d.mode === 'reorder') {
      const day = this.stripDayAt(x, y);
      return this.setState({ drag: { ...d, dy, overProj: this.inside(this.projRef, x, y), overDay: day && day !== D ? day : null } });
    }
    const snap = this.snap;
    const idx = d.orig.findIndex(i => i.id === d.id), o = d.orig[idx];
    let delta; { const mp = this.timeMap(d.orig), s0 = this.layout(d.orig)[idx]; delta = Math.round((mp.inv(mp.y(s0) + dy) - s0) / snap) * snap; }
    if (d.mode === 'resize') { const mp = this.timeMap(d.orig), s0 = this.layout(d.orig)[idx]; delta = Math.round((mp.inv(mp.y(s0 + o.dur) + dy) - s0 - o.dur) / snap) * snap; }
    const st0 = this.layout(d.orig);
    const jump = delta => {
      // each group task hops pinned tasks one by one ("sheep over a fence") as its own top passes each pin's midpoint
      let gEnd = d.orig.findIndex((x, i) => i > idx && x.pin); if (gEnd < 0) gEnd = d.orig.length;
      const O = d.orig, group = O.slice(idx, gEnd);
      let m = 0; while (idx - 1 - m >= 0 && O[idx - 1 - m].pin) m++;
      if (!m) return null;
      const pin = c => O[idx - c]; // c = 1 nearest pin above
      const t = group.map((g, j) => st0[idx + j] + delta);
      const cnt = t.map(tj => { let c = 0; while (c < m && tj < pin(c + 1).at + pin(c + 1).dur / 2) c++; return c; });
      if (!cnt[0]) return null;
      const lo = c => c === m ? (idx - 1 - m >= 0 ? st0[idx - 1 - m] + O[idx - 1 - m].dur : this.LO) : pin(c + 1).at + pin(c + 1).dur;
      for (let c = m; c >= 1; c--) { // demote tasks that don't fit above a pin
        const cap = pin(c).at - lo(c);
        let js = cnt.map((v, j) => v === c ? j : -1).filter(j => j >= 0);
        while (js.length && js.reduce((a, j) => a + group[j].dur, 0) > cap) { cnt[js.pop()] = c - 1; }
      }
      if (!cnt[0]) return null;
      const st = new Array(group.length);
      for (let c = m; c >= 0; c--) {
        const js = cnt.map((v, j) => v === c ? j : -1).filter(j => j >= 0); if (!js.length) continue;
        let e = lo(c); js.forEach(j => { st[j] = Math.max(e, t[j]); e = st[j] + group[j].dur; });
        if (c >= 1) { let hi = pin(c).at; for (let q = js.length - 1; q >= 0; q--) { const j = js[q]; st[j] = Math.min(st[j], hi - group[j].dur); hi = st[j]; } }
      }
      const order = [], starts = [];
      const push = (it, s) => { order.push(it); starts.push(s); };
      for (let i = 0; i < idx - m; i++) push(O[i], st0[i]);
      for (let c = m; c >= 0; c--) {
        group.forEach((g, j) => { if (cnt[j] === c) push(g, st[j]); });
        if (c >= 1) push(pin(c), pin(c).at);
      }
      for (let i = gEnd; i < O.length; i++) push(O[i], st0[i]);
      return { items: this.regap(order, starts), actual: st[0] - st0[idx] };
    };
    const calc = delta => {
      if (d.mode === 'shift' && !d.alone && !o.pin && delta < 0) { const j = jump(delta); if (j && this.overlaps(j.items) <= this.overlaps(d.orig)) return j; }
      const items = d.orig.map(i => ({ ...i }));
      let actual;
      if (d.mode === 'resize') { const nd = Math.max(5, o.dur + delta); actual = nd - o.dur; items[idx].dur = nd; }
      else if (o.pin) { const a = Math.max(this.LO, o.at + delta); actual = a - o.at; items[idx].at = a; }
      else { const g = Math.max(idx === 0 ? this.LO - this.ANCHOR : 0, o.gap + delta); actual = g - o.gap; items[idx].gap = g; }
      if (d.mode === 'resize' && actual < 0) { if (items[idx + 1] && !items[idx + 1].pin) items[idx + 1].gap = d.orig[idx + 1].gap - actual; }
      else if (d.alone && d.mode !== 'resize' && items[idx + 1] && !items[idx + 1].pin) items[idx + 1].gap = Math.max(0, d.orig[idx + 1].gap - actual);
      else if ((!d.alone || d.mode === 'resize') && actual > 0) {
        let rem = actual;
        for (let j = idx + 1; j < items.length && rem > 0; j++) {
          if (items[j].pin) break;
          const take = Math.min(d.orig[j].gap, rem); items[j].gap = d.orig[j].gap - take; rem -= take;
        }
      }
      return { items, actual };
    };
    const base = this.overlaps(d.orig);
    let r = calc(delta);
    while (delta !== 0 && this.overlaps(r.items) > base) { delta -= Math.sign(delta) * snap; r = calc(delta); }
    this.setState({ drag: { ...d, dy, delta: r.actual, preview: r.items } });
  }
  projAt(y) {
    const secs = [...(this.projRef.current?.querySelectorAll('[data-proj-id]') ?? [])];
    let el = null;
    for (const s of secs) { const r = s.getBoundingClientRect(); if (y >= r.top - 10) el = s; }
    if (!el) return null;
    const r = el.getBoundingClientRect(); if (y > r.bottom + 10) return null;
    const cards = [...el.querySelectorAll('[data-card-id]')];
    const before = cards.find(c => { const b = c.getBoundingClientRect(); return y < b.top + b.height / 2; });
    return { id: el.dataset.projId, xBefore: before?.dataset.cardId ?? null, xAfter: before ? null : cards[cards.length - 1]?.dataset.cardId ?? null };
  }
  moveToProject(d) {
    const st = this.state, t = st.tasks.find(x => x.id === d.id); if (!t) return this.setState({ drag: null });
    const nt = { ...t, project: d.xproj }, rest = st.tasks.filter(x => x.id !== t.id);
    let k = d.xBefore ? rest.findIndex(x => x.id === d.xBefore) : -1;
    if (k < 0) { const last = rest.map(x => x.project).lastIndexOf(d.xproj); k = last < 0 ? rest.length : last + 1; }
    rest.splice(k, 0, nt);
    this.commit({ tasks: rest, drag: null });
  }
  addPreview(d) { const S = Math.round((this.timeMap(d.orig).inv(d.tlY) - this.LO) / this.snap) * this.snap + this.LO; return this.insertAt(d.orig, this.newInst(d), S); }
  newInst(d) { const t = d.task; return { id: d.newId, task: t.id, gap: 0, done: false, dur: t.dur, title: t.title, project: t.project, repeat: t.repeat }; }
  reorderPreview(d) {
    const orig = d.orig, starts = this.layout(orig), idx = orig.findIndex(i => i.id === d.id);
    if (orig[idx].pin) return { order: orig, startY: starts[idx] };
    const it = orig[idx], Dur = it.dur, rest = this.removeKeep(orig, d.id), rs = this.layout(rest);
    const mp = this.timeMap(orig), S = this.LO + Math.round((mp.inv(mp.y(starts[idx]) + d.dy) - this.LO) / this.snap) * this.snap;
    let k0 = rest.findIndex((x, i) => S + Dur / 2 < rs[i] + x.dur / 2); if (k0 < 0) k0 = rest.length;
    const ov0 = this.overlaps(rest);
    const build = (R, Rs, k, s, prevEnd) => {
      const base = k > 0 ? prevEnd : this.ANCHOR, order = R.map(x => ({ ...x }));
      if (order[k] && !order[k].pin) order[k].gap = Math.max(0, Rs[k] - (s + Dur));
      order.splice(k, 0, { ...it, gap: s - base });
      let ex = this.overlaps(order) - ov0;
      for (let j = k + 1; ex > 0 && j < order.length && !order[j].pin; j++) { const cut = Math.min(order[j].gap, ex); order[j].gap -= cut; ex -= cut; }
      return order;
    };
    const tryIn = (R, Rs, k) => {
      const prevEnd = k > 0 ? Rs[k - 1] + R[k - 1].dur : this.LO;
      let s = Math.max(prevEnd, S);
      if (R[k]?.pin && s + Dur > R[k].at) s = Math.max(prevEnd, R[k].at - Dur);
      let order = build(R, Rs, k, s, prevEnd);
      while (this.overlaps(order) > ov0 && s > prevEnd) { s = Math.max(prevEnd, s - this.snap); order = build(R, Rs, k, s, prevEnd); }
      return this.overlaps(order) > ov0 ? null : { order, s };
    };
    const tryAt = k => tryIn(rest, rs, k)?.order;
    // Dragging down with no room: pull the blocks being jumped over up into the vacated slot.
    const pullAt = k => {
      if (k <= idx) return null;
      const lift = rs[idx] - starts[idx];
      if (lift <= 0 || rest.slice(idx, k).some(x => x.pin)) return null;
      const Rs = rs.map((v, j) => j >= idx && j < k ? v - lift : v);
      return tryIn(this.regap(rest, Rs), Rs, k);
    };
    if (k0 > idx) {
      const n = tryIn(rest, rs, k0);
      if (!n || n.s < S) { const p = pullAt(k0); if (p && (!n || p.s > n.s)) return { order: p.order, startY: starts[idx] }; }
      if (n) return { order: n.order, startY: starts[idx] };
    }
    for (let off = 0; off <= rest.length; off++) {
      for (const k of off ? [k0 + off, k0 - off] : [k0]) {
        if (k < 0 || k > rest.length) continue;
        const order = tryAt(k); if (order) return { order, startY: starts[idx] };
      }
    }
    return { order: orig, startY: starts[idx] };
  }
  finish() {
    const d = this.state.drag; this.endDrag(); if (!d) return;
    this._dragEnd = Date.now();
    const st = this.state, D = st.day;
    if (d.moved && d.xproj) return this.moveToProject(d);
    if (d.mode === 'preorder' || (d.mode === 'add' && (d.inList || d.noTimeline || !d.moved))) {
      if (!d.moved || !d.order) return this.setState({ drag: null, edit: d.moved ? null : { task: d.id } });
      const pos = st.tasks.map((t, i) => d.ids.includes(t.id) ? i : -1).filter(i => i >= 0), tasks = [...st.tasks], tm = Object.fromEntries(st.tasks.map(t => [t.id, t]));
      pos.forEach((i, n) => (tasks[i] = tm[d.order[n]]));
      return this.commit({ tasks, drag: null });
    }
    if (!d.moved) {
      if (d.mode === 'add') return this.setState({ drag: null, edit: { task: d.id } });
      const inst = d.orig.find(i => i.id === d.id);
      if (inst?.block) { this.setState({ drag: null }); return this.setFocus(this.state.focus === inst.project ? null : inst.project); }
      return this.setState({ drag: null, edit: inst ? { task: inst.task, inst: inst.id } : null });
    }
    const days = patch => this.commit({ drag: null, ...patch });
    if (d.mode === 'reorder') {
      if (d.overProj) { this.setState({ drag: null }); return this.unschedule(d.id); }
      if (d.overDay) { const p = this.movePatch(d.id, D, d.overDay); return days(p ?? {}); }
      return days({ days: { ...st.days, [D]: this.strip(this.reorderPreview(d).order) } });
    }
    if (d.mode === 'add') {
      const bt = d.block ? { tasks: [...st.tasks, d.task] } : {};
      if (d.wkHit) { const l = this.dayList(d.wkHit.day); return days({ ...bt, days: { ...st.days, [d.wkHit.day]: this.strip(this.insertAt(l, this.newInst(d), d.wkHit.S)) } }); }
      if (d.spanHit && this._spanDays) {
        const toD = this._spanDays[d.spanHit.k], l = this.dayList(toD), p = { ...bt, days: { ...st.days, [toD]: this.strip(this.insertAt(l, this.newInst(d), l.length ? this.endOf(l) : 540)) } };
        if (!d.block && d.spanHit.proj !== d.task.project) p.tasks = st.tasks.map(t => t.id === d.task.id ? { ...t, project: d.spanHit.proj } : t);
        return days(p);
      }
      if (d.over) return days({ ...bt, days: { ...st.days, [D]: this.strip(this.addPreview(d)) } });
      if (d.overDay) { const l = this.dayList(d.overDay); return days({ ...bt, days: { ...st.days, [d.overDay]: this.strip(this.insertAt(l, this.newInst(d), l.length ? this.endOf(l) : 540)) } }); }
      return this.setState({ drag: null });
    }
    const pv = d.preview ?? d.orig, patch = { days: { ...st.days, [D]: this.strip(pv) } };
    if (d.mode === 'resize') { const it = pv.find(i => i.id === d.id); patch.tasks = st.tasks.map(t => t.id === it.task ? { ...t, dur: it.dur } : t); }
    days(patch);
  }
  endDrag() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    window.removeEventListener('pointercancel', this._up);
  }

  dueInfo(t, D) {
    const r = t.repeat, next = r?.every ? (t.lastDone ? this.addInt(t.lastDone, r) : D) : null, dl = t.dueBy || null;
    const inWin = dl && this.daysTo(dl, D) <= this.LEAD, show = !!((next && next <= D) || inWin);
    let tag = '', tone = 'plain', sort = 999;
    if (inWin) { const n = this.daysTo(dl, D); tag = n < 0 ? `Deadline passed ${-n}d ago` : n === 0 ? 'Deadline today' : `Deadline in ${n}d`; tone = n <= 3 ? 'red' : 'amber'; sort = n - 100; }
    else if (next) { const n = -this.daysTo(next, D); tag = !t.lastDone ? 'Never done' : n === 0 ? 'Due today' : `${n}d overdue`; tone = n > 0 ? 'amber' : 'plain'; sort = -n; }
    return { show, tag, tone, sort };
  }

  editVals(sched) {
    const st = this.state, e = st.edit; if (!e) return null;
    const t = st.tasks.find(x => x.id === e.task); if (!t) return null;
    const D = st.day, list = this.dayList(D), inst = e.inst ? list.find(x => x.id === e.inst) : null;
    const set = patch => this.updateTask(t.id, patch);
    const autoEd = (() => {
      const T = this.todayIso(), p = st.projects.find(x => x.id === t.project);
      if (t.repeat || t.done || !p || p.done) return { hasAuto: false };
      const wdT = this.parse(T).getDay(), toSun = (7 - wdT) % 7 + 1, nMon = (8 - wdT) % 7 || 7, rm = inst ? [{ date: D, inst: inst.id, task: t.id }] : [];
      const defs = [['Next free slot', { from: 0, span: 14, mode: 'early' }], ['Tomorrow', { from: 1, span: 1, mode: 'early' }], ['Lightest day this week', { from: 0, span: toSun, mode: 'even' }], ['Next week', { from: nMon, span: 5, mode: 'even' }]];
      return { hasAuto: true, autoWin: this.acfg.wins.filter(w => this.projWin(p).includes(w.id)).map(w => w.name).join(' + '), autoLink: `Open auto-schedule for ${p.name}`, openAuto: () => this.openAuto(p.id),
        autoOpts: defs.map(([label, cfg]) => { const pl = this.autoPlan({ only: t.id, rm, cfg }), x = pl.place[0], u = pl.unfit[0];
          return { label, when: x ? `${this.short(x.date)} · ${this.fmt(x.start)}` : (u?.why ?? 'No room'), off: !x, bg: x ? '#99CCFF' : '#222233', color: x ? '#000000' : '#9999CC', cursor: x ? 'pointer' : 'default',
            go: () => x && this.applyAuto(pl, ids => ({ day: x.date, edit: { ...this.state.edit, inst: ids[t.id] } })) }; }) };
    })();
    const r = t.repeat, kind = r?.days ? 'days' : r?.every ? 'every' : 'once';
    const seg = k => ({ bg: kind === k ? '#FF9900' : 'transparent', color: kind === k ? '#000000' : '#9999CC' });
    const s = inst ? this.layout(list)[list.indexOf(inst)] : 0;
    const nd = kind === 'every' && t.lastDone ? this.addInt(t.lastDone, r) : null;
    const where = sched[t.id]?.filter(x => x.date >= this.todayIso()) ?? [];
    const c = this.pc(t.project);
    return {
      swatch: c.bg, swatchBorder: c.border, projName: this.state.projects.find(p => p.id === t.project)?.name ?? '—',
      title: t.title, onTitle: ev => set({ title: ev.target.value }),
      notes: t.notes ?? '', onNotes: ev => set({ notes: ev.target.value }),
      project: t.project, onProject: ev => this.pickProject(ev.target.value, v => set({ project: v })),
      dur: String(t.dur), onDur: ev => { const v = parseInt(ev.target.value); if (v > 0) set({ dur: v }); },
      durChips: [15, 30, 45, 60, 90].map(m => ({ label: this.dur(m), set: () => set({ dur: m }), bg: t.dur === m ? '#FF9900' : '#111111', color: t.dur === m ? '#000000' : '#FF9900', border: t.dur === m ? '#FF9900' : '#555577' })),
      kOnce: seg('once'), kDays: seg('days'), kEvery: seg('every'),
      setOnce: () => set({ repeat: null }),
      setDays: () => set({ repeat: { days: r?.days ?? [this.parse(D).getDay()] } }),
      setEvery: () => set({ repeat: { every: r?.every ?? 1, unit: r?.unit ?? 'week' } }),
      isDays: kind === 'days', isEvery: kind === 'every', showDue: kind !== 'days',
      dayBtns: [1, 2, 3, 4, 5, 6, 0].map(k => { const on = kind === 'days' && r.days.includes(k); return { label: this.WD[k], bg: on ? '#FF9900' : '#111111', color: on ? '#000000' : '#FF9900', border: on ? '#FF9900' : '#555577', toggle: () => set({ repeat: { ...r, days: on ? r.days.filter(x => x !== k) : [...r.days, k].sort() } }) }; }),
      wk: String(r?.wk ?? 1), wkMulti: kind === 'days' && r.wk > 1, wkFrom: r?.from ?? '',
      onWk: ev => { const n = Math.max(1, parseInt(ev.target.value) || 1); set({ repeat: n > 1 ? { ...r, wk: n, from: r.from ?? D } : { days: r.days } }); },
      onWkFrom: ev => ev.target.value && set({ repeat: { ...r, from: ev.target.value } }),
      wkNext: kind === 'days' && r.wk > 1 ? 'Next: ' + this.nextOcc(r, this.todayIso(), 3).map(d => this.short(d)).join(' · ') : '',
      every: String(r?.every ?? 1), unit: r?.unit ?? 'week',
      onEvery: ev => set({ repeat: { ...r, every: parseInt(ev.target.value) || 1 } }),
      onUnit: ev => set({ repeat: { ...r, unit: ev.target.value } }),
      lastDone: t.lastDone ?? '', onLast: ev => set({ lastDone: ev.target.value || null, prevDone: null }),
      dueBy: t.dueBy ?? '', onDueBy: ev => set({ dueBy: ev.target.value || null }),
      prefAt: t.prefAt == null ? '' : `${String(Math.floor(t.prefAt / 60)).padStart(2, '0')}:${String(t.prefAt % 60).padStart(2, '0')}`,
      onPrefAt: ev => { const v = ev.target.value; if (!v) return set({ prefAt: null }); const [h, m] = v.split(':'), S = +h * 60 + +m; if (inst) this.setInstStart(inst.id, S, D); set({ prefAt: S }); },
      hasSetCur: !!inst && t.prefAt !== s, setCur: () => { if (inst) this.setInstStart(inst.id, s, D); set({ prefAt: s }); }, setCurLabel: `Use ${this.fmt(s)}`,
      prefAtHint: t.prefAt == null ? 'blank = same time as last time' : 'pinned at this time each day',
      repHint: kind === 'days' ? `Appears on these days automatically. Changing its title or length changes it everywhere.`
        : kind === 'every' ? `${nd ? `Next due ${this.short(nd)}` : 'Due now'} — shows in Due until you schedule and check it off.${t.dueBy ? ` Also surfaces ${this.LEAD} days before the deadline.` : ''}`
        : `${where.length ? `Scheduled ${this.short(where[0].date)} at ${this.fmt(where[0].start)}. ` : ''}${t.dueBy ? `Shows in Due ${this.LEAD} days before the deadline.` : 'Add a deadline to have it surface in Due when it gets close.'}`,
      hasInst: !!inst, noInst: !inst,
      sDate: e.sDate ?? D,
      sTime: e.sTime ?? (() => { const l = list, m = l.length ? this.endOf(l) : 540; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; })(),
      onSDate: ev => this.setState({ edit: { ...e, sDate: ev.target.value } }),
      onSTime: ev => this.setState({ edit: { ...e, sTime: ev.target.value } }),
      ...(() => { const on = k => () => { const T0 = this.todayIso(), date = this.shift(T0, k), l = this.dayList(date), nw = new Date(), nowR = Math.ceil((nw.getHours() * 60 + nw.getMinutes()) / 15) * 15, m = Math.max(l.length ? this.endOf(l) : 540, k ? 0 : nowR), id = this.uid('i');
        this.commit({ days: { ...st.days, [date]: this.strip(this.insertAt(l, { id, task: t.id, gap: 0, done: false, dur: t.dur, title: t.title, project: t.project, repeat: t.repeat }, m)) }, day: date, sheet: false, edit: { task: t.id, inst: id } }); }; return { schedToday: on(0), schedTomorrow: on(1) }; })(),
      schedule: () => {
        const date = e.sDate || D, l = this.dayList(date);
        const tm = e.sTime || (() => { const m = l.length ? this.endOf(l) : 540; return `${Math.floor(m / 60) % 24}:${m % 60}`; })();
        const [h, mi] = tm.split(':'), start = +h * 60 + +mi;
        const id = this.uid('i');
        const ni = { id, task: t.id, gap: 0, done: false, dur: t.dur, title: t.title, project: t.project, repeat: t.repeat };
        this.commit({ days: { ...st.days, [date]: this.strip(e.sTime ? this.forceAt(l, ni, start) : this.insertAt(l, ni, start)) }, day: date, edit: { task: t.id, inst: id } });
      },
      startVal: inst ? this.hm(s) : '',
      onStart: ev => { const v = ev.target.value; if (!inst || !v) return; const [h, m] = v.split(':'); this.setInstStart(inst.id, +h * 60 + +m, D); },
      dayLabel: this.short(D),
      when: inst ? `${this.short(D)} · ${this.fmt(s)}–${this.fmt(s + inst.dur)}` : '',
      doneLabel: inst?.done ? '✓ Done' : 'Mark done', doneBg: inst?.done ? '#FF9900' : 'transparent', doneColor: inst?.done ? '#000000' : '#FF9900',
      toggleDone: () => inst && this.toggleDone(inst.id),
      pinLabel: inst?.pin ? 'Pinned' : 'Pin time', pinBg: inst?.pin ? '#FF9900' : 'transparent', pinColor: inst?.pin ? '#000000' : '#FF9900',
      togglePin: () => inst && this.togglePin(inst.id),
      nextDayLabel: this.rel(this.shift(D, 1)) ?? this.short(this.shift(D, 1)),
      moveTomorrow: () => inst && this.moveInst(inst.id, this.shift(D, 1)),
      moveWeek: () => inst && this.moveInst(inst.id, this.shift(D, 7)),
      moveEnd: () => inst && this.moveToEnd(inst.id, D),
      endLabel: D === this.todayIso() ? 'End of today' : `End of ${this.short(D)}`,
      onMoveDate: ev => inst && ev.target.value && this.moveInst(inst.id, ev.target.value),
      unschedule: () => inst && this.unschedule(inst.id),
      unschedLabel: 'Unschedule', canUnschedAll: !inst && Object.entries(st.days).some(([date, l]) => date >= this.todayIso() && l.some(i => i.task === t.id)),
      unscheduleAll: () => {
        const T = this.todayIso(), days = { ...st.days };
        Object.entries(st.days).forEach(([date, l]) => {
          if (date < T) return;
          const hit = l.filter(i => i.task === t.id); if (!hit.length) return;
          let nl = l; hit.forEach(i => { nl = this.removeKeep(nl, i.id); });
          days[date] = this.strip(nl);
        });
        this.commit({ days, edit: { task: t.id } });
      },
      ...(() => { const ms = this.missedList().filter(m => m.task === t.id); return { isMissed: ms.length > 0, unscheduleMissed: () => {
        const days = { ...st.days }; ms.forEach(m => { const l = this.dayList(m.date, { ...st, days }); days[m.date] = this.strip(this.removeKeep(l, m.inst)); });
        this.commit({ days, edit: { task: t.id } });
      } }; })(),
      isRep: !!r, skipLabel: this.skipLabel(D), skip: () => this.skipDay(t.id, D),
      deleteTask: () => { if (window.confirm(`Delete “${t.title}” everywhere?`)) this.deleteTask(t.id); },
      ...autoEd,
    };
  }

  snoozePulse(id) {
    const ms = (this.props.snoozeMin ?? 30) * 60000;
    const els = [...(this.projRef.current?.querySelector(`[data-proj-id="${id}"]`)?.querySelectorAll('[data-pulse]') ?? [])];
    els.forEach(el => { const o = getComputedStyle(el).opacity; el.style.transition = 'none'; el.style.opacity = o; });
    (this._snz ||= {})[id] && clearTimeout(this._snz[id]);
    this._snz[id] = setTimeout(() => this.setState(s => { const z = { ...s.snooze }; delete z[id]; return { snooze: z }; }), ms);
    this.setState(s => ({ snooze: { ...s.snooze, [id]: Date.now() + ms } }), () => requestAnimationFrame(() => els.forEach(el => {
      el.style.transition = 'opacity 1.2s cubic-bezier(.2,.7,.3,1)'; el.style.opacity = '1';
      setTimeout(() => { el.style.transition = ''; el.style.opacity = ''; }, 1300);
    })));
  }
  componentWillUnmount() { Object.values(this._snz || {}).forEach(clearTimeout); super.componentWillUnmount?.(); }
  syncPulse() {
    cancelAnimationFrame(this._sp);
    this._sp = requestAnimationFrame(() => document.getAnimations?.().forEach(a => { if (a.animationName === 'lcPulse' && a.startTime !== 0) a.startTime = 0; }));
  }
  bookViz(nS, n, col, done, snoozed, empty, quiet) {
    const style = this.props.bookedStyle ?? 'alert', full = n > 0 && nS >= n, gap = n - nS;
    if (empty && !done) {
      const pulse = snoozed ? 'none' : 'lcPulse 1.6s ease-in-out infinite', thick = this.props.alertBarThick ?? true, bh = thick ? 22 : 6;
      return { segGap: 0, segs: [{ flex: 1, h: bh, bg: '#CC4444', border: 'none', anim: pulse }], meta: 'Zero tasks', metaColor: '#000000', metaBg: '#CC4444', metaPad: '0 10px', metaRad: thick ? '0 11px 11px 0' : '11px', metaMl: -6, metaWeight: 700, metaAnim: pulse, isEmpty: true };
    }
    const base = { meta: n ? `${nS}/${n} scheduled` : '', metaColor: col, metaBg: 'transparent', metaPad: '0', metaRad: '0', metaWeight: 400, metaAnim: 'none', metaMl: 0, segGap: 0, segs: [{ flex: 1, h: 6, bg: col, border: 'none', anim: 'none' }] };
    if (!n || done) return base;
    if (style === 'segmented') {
      const N = Math.min(n, 24), k = Math.round(nS / n * N);
      return { ...base, segGap: n > 24 ? 0 : 3, segs: n > 24
        ? [{ flex: nS, h: 6, bg: col, border: 'none', anim: 'none' }, { flex: gap, h: 6, bg: 'transparent', border: `1.5px solid ${col}`, anim: 'none' }]
        : Array.from({ length: N }, (_, i) => i < k ? { flex: 1, h: 6, bg: col, border: 'none', anim: 'none' } : { flex: 1, h: 6, bg: 'transparent', border: `1.5px solid ${col}`, anim: 'none' }),
        meta: full ? `${n}/${n} booked` : `${nS}/${n} scheduled`, metaWeight: full ? 400 : 600 };
    }
    if (style === 'gauge') {
      if (full) return { ...base, meta: '● Booked', metaColor: col };
      return { ...base, segs: [...(nS ? [{ flex: nS, h: 6, bg: col, border: 'none', anim: 'none' }] : []), { flex: gap, h: 2, bg: '#555577', border: 'none', anim: 'none' }],
        meta: `${gap} to schedule`, metaColor: '#000000', metaBg: col, metaPad: '0 8px 0 10px', metaRad: '11px 0 0 11px', metaWeight: 600 };
    }
    // alert: booked projects recede, open priority ones flash a red-alert tag
    if (full || quiet) return base;
    const pulse = snoozed ? 'none' : 'lcPulse 1.6s ease-in-out infinite';
    const thick = this.props.alertBarThick ?? true, bh = thick ? 22 : 6;
    return { ...base, segs: [{ flex: nS || 0.001, h: bh, bg: col, border: 'none', anim: 'none' }, { flex: gap, h: bh, bg: '#CC4444', border: 'none', anim: pulse }],
      meta: `Schedule ${gap}`, metaColor: '#000000', metaBg: '#CC4444', metaPad: '0 10px', metaRad: thick ? '0 11px 11px 0' : '11px', metaMl: -6, metaWeight: 700, metaAnim: pulse };
  }
  static AUTO_DEF = { from: 0, span: 5, cap: 240, buffer: 10, slack: 20, mode: 'even', missed: true, wins: [
    { id: 'work', name: 'Work', days: [1, 2, 3, 4, 5], s: 540, e: 1020 },
    { id: 'eve', name: 'Evenings', days: [1, 2, 3, 4, 5], s: 1140, e: 1260 },
    { id: 'wknd', name: 'Weekend', days: [0, 6], s: 600, e: 960 }] };
  get acfg() { return { ...Component.AUTO_DEF, ...(this.state.autoCfg || {}) }; }
  setAcfg(p) { const c = { ...(this.state.autoCfg || {}), ...p }; this.setState({ autoCfg: c }); store.saveAuto(c); }
  projWin(p) { return p.wins ?? (p.win ? [p.win] : [p.id === 'personal' ? 'eve' : 'work']); }
  toggleWin(pid, wid) { this.commit({ projects: this.state.projects.map(x => { if (x.id !== pid) return x; const cur = this.projWin(x), nx = cur.includes(wid) ? cur.filter(y => y !== wid) : [...cur, wid]; return nx.length ? { ...x, wins: nx, win: undefined } : x; }) }); }
  nowMin() { const n = this.state.now; return n.getHours() * 60 + n.getMinutes(); }
  openAuto(scope) { this.setState({ auto: { scope }, edit: null, log: false, composer: null, menu: null }); }
  missedList() {
    const st = this.state, T = this.todayIso(), nowM = this.nowMin(), tm = Object.fromEntries(st.tasks.map(t => [t.id, t])), done = new Set(st.projects.filter(p => p.done).map(p => p.id));
    const later = new Set(), out = [];
    Object.entries(st.days).forEach(([d, l]) => { if (d > T) l.forEach(i => later.add(i.task)); });
    const tl = this.dayList(T), ts = this.layout(tl); tl.forEach((i, k) => { if (ts[k] + i.dur > nowM) later.add(i.task); });
    Object.keys(st.days).filter(d => d <= T).sort().forEach(d => {
      const l = d === T ? tl : this.dayList(d), s = d === T ? ts : this.layout(l);
      l.forEach((i, k) => { const t = tm[i.task]; if (!t || t.block || t.repeat || t.done || i.done || done.has(t.project) || later.has(t.id)) return; if (d < T || s[k] + i.dur <= nowM) out.push({ date: d, inst: i.id, task: t.id }); });
    });
    return out;
  }
  autoPlan(over = {}) {
    const st = this.state, cfg = { ...this.acfg, ...(over.cfg || {}) }, scope = st.auto?.scope ?? 'all', T = this.todayIso(), nowM = this.nowMin();
    const sched = this.schedIndex(), tm = Object.fromEntries(st.tasks.map(t => [t.id, t]));
    const inS = pid => scope === 'all' || pid === scope, projAll = st.projects.filter(p => !p.done);
    const missAll = over.only ? [] : this.missedList().filter(m => inS(tm[m.task].project)), rm = over.only ? (over.rm || []) : cfg.missed ? missAll : [], mIds = new Set(rm.map(m => m.task));
    const cand = p => st.tasks.filter(t => t.project === p.id && !t.block && !t.repeat && !t.done && !this.isArch(t, T) && (!sched[t.id]?.length || mIds.has(t.id)));
    const counts = {}; projAll.forEach(p => (counts[p.id] = cand(p).length));
    const wd = dt => this.parse(dt).getDay(), d0 = this.shift(T, cfg.from), dates = Array.from({ length: cfg.span }, (_, i) => this.shift(d0, i));
    const queues = projAll.filter(p => over.only ? p.id === tm[over.only]?.project : inS(p.id)).map(p => { const ids = this.projWin(p), wl = cfg.wins.filter(w => ids.includes(w.id)); return { p, wins: wl.length ? wl : [cfg.wins[0]], q: over.only ? [tm[over.only]] : cand(p), n: 0, lastDay: null, lastEnd: 0, blocked: null }; });
    const rmIds = new Set(rm.map(m => m.inst)), busy = {}, load = {}, capOf = {}, wmin = {}, added = {};
    dates.forEach(dt => {
      const l = this.dayList(dt).filter(i => !rmIds.has(i.id)), s = this.layout(l), ws = cfg.wins.filter(w => w.days.includes(wd(dt)));
      busy[dt] = l.map((it, k) => [s[k], s[k] + it.dur]);
      load[dt] = busy[dt].reduce((a, [x, y]) => a + ws.reduce((b, w) => b + Math.max(0, Math.min(y, w.e) - Math.max(x, w.s)), 0), 0);
      wmin[dt] = ws.reduce((a, w) => a + Math.max(0, w.e - w.s), 0); added[dt] = 0;
      capOf[dt] = wmin[dt] ? Math.min(cfg.cap, Math.round(Math.max(0, wmin[dt] - load[dt]) * (1 - cfg.slack / 100))) : 0;
    });
    const base = { ...load }, place = [], unfit = [], dlOf = (t, p) => [t.dueBy, p.deadline].filter(Boolean).sort()[0] ?? null;
    const slot = (dt, dur, w, min) => {
      const b = cfg.buffer; let s = Math.max(w.s, min); if (dt === T) s = Math.max(s, nowM); s = Math.ceil(s / 5) * 5;
      for (const [x, y] of busy[dt].slice().sort((a, c) => a[0] - c[0])) { if (s + dur + b <= x) break; if (y + b > s) s = Math.ceil((y + b) / 5) * 5; }
      return s + dur <= w.e ? s : null;
    };
    for (;;) {
      const act = queues.filter(Q => Q.q.length); if (!act.length) break;
      act.sort((a, c) => { const da = dlOf(a.q[0], a.p) ?? '9999', dc = dlOf(c.q[0], c.p) ?? '9999'; return da < dc ? -1 : da > dc ? 1 : a.n - c.n; });
      const Q = act[0], t = Q.q.shift(), dl = dlOf(t, Q.p);
      if (Q.blocked) { unfit.push({ t, p: Q.p, why: `Waits on “${Q.blocked}”` }); continue; }
      let best = null;
      dates.forEach((dt, i) => {
        const ws = Q.wins.filter(w => w.days.includes(wd(dt)));
        if ((Q.lastDay && dt < Q.lastDay) || (dl && dt > dl) || !ws.length || added[dt] + t.dur > capOf[dt]) return;
        const ss = ws.map(w => slot(dt, t.dur, w, dt === Q.lastDay ? Q.lastEnd + cfg.buffer : 0)).filter(v => v != null); if (!ss.length) return; const s = Math.min(...ss);
        const score = cfg.mode === 'early' ? i : load[dt] * 1000 + i;
        if (!best || score < best.score) best = { dt, s, score };
      });
      if (!best) {
        const anyWin = dates.some(dt => Q.wins.some(w => w.days.includes(wd(dt))));
        unfit.push({ t, p: Q.p, why: dl && dl < dates[0] ? `Deadline ${this.short(dl)} passed` : !anyWin ? `No ${Q.wins.map(w => w.name).join(' / ')} days in range` : dl && dl < dates[dates.length - 1] ? `No room before ${this.short(dl)}` : 'No room in range' });
        Q.blocked = t.title; continue;
      }
      busy[best.dt].push([best.s, best.s + t.dur]); load[best.dt] += t.dur; added[best.dt] += t.dur; Q.lastDay = best.dt; Q.lastEnd = best.s + t.dur; Q.n++;
      place.push({ task: t.id, title: t.title, project: Q.p.id, dur: t.dur, date: best.dt, start: best.s, reflow: mIds.has(t.id) });
    }
    return { place, unfit, rm, rmIds, dates, base, load, capOf, wmin, added, counts, total: queues.reduce((a, Q) => a + counts[Q.p.id], 0), missedN: new Set(missAll.map(m => m.task)).size };
  }
  applyAuto(plan, after) {
    const days = { ...this.state.days }, S = () => ({ ...this.state, days }), rmD = {}, pd = {}, ids = {};
    plan.rm.forEach(m => (rmD[m.date] ||= []).push(m.inst));
    Object.entries(rmD).forEach(([d, ids]) => { let l = this.dayList(d, S()); ids.forEach(id => (l = this.removeKeep(l, id))); days[d] = this.strip(l); });
    plan.place.forEach(x => (pd[x.date] ||= []).push(x));
    Object.entries(pd).forEach(([d, xs]) => { let l = this.dayList(d, S()); xs.sort((a, b) => a.start - b.start).forEach(x => (l = this.insertAt(l, { id: (ids[x.task] = this.uid('i')), task: x.task, gap: 0, done: false, dur: x.dur }, x.start))); days[d] = this.strip(l); });
    this.commit({ days, auto: null, ...(after ? after(ids) : {}) });
  }
  autoVals() {
    const st = this.state, ap = this._plan;
    if (!st.auto || !ap) return { hasAuto: false };
    const cfg = this.acfg, scope = st.auto.scope;
    const chip = on => ({ bg: on ? '#99CCFF' : '#111111', color: on ? '#000000' : '#99CCFF', border: on ? '#99CCFF' : '#555577' });
    const opt = (label, on, set) => ({ label, ...chip(on), set });
    const tmin = v => { const [h, m] = v.split(':').map(Number); return h * 60 + (m || 0); };
    const projs = st.projects.filter(p => !p.done), byD = {};
    ap.place.forEach(x => (byD[x.date] ||= []).push(x));
    const n = ap.place.length, nd = Object.keys(byD).length, tot = ap.place.reduce((a, x) => a + x.dur, 0);
    return {
      hasAuto: true, apW: st.wide && !st.phone ? '460px' : '100%',
      closeAuto: () => this.setState({ auto: null }),
      doAuto: () => n && this.applyAuto(ap), autoApplyLabel: n ? `Place ${n} task${n > 1 ? 's' : ''}` : 'Nothing to place', autoApplyOp: n ? 1 : .5,
      aScope: [opt(`All · ${ap.total}`, scope === 'all', () => this.setState({ auto: { scope: 'all' } })), ...projs.filter(p => ap.counts[p.id] || p.id === scope).map(p => opt(`${p.name} · ${ap.counts[p.id] || 0}`, scope === p.id, () => this.setState({ auto: { scope: p.id } })))],
      aFrom: [['Today', 0], ['Tomorrow', 1]].map(([l, v]) => opt(l, cfg.from === v, () => this.setAcfg({ from: v }))),
      aSpan: [3, 5, 7, 14].map(v => opt(`${v} days`, cfg.span === v, () => this.setAcfg({ span: v }))),
      aMode: [['Spread evenly', 'even'], ['Front-load', 'early']].map(([l, v]) => opt(l, cfg.mode === v, () => this.setAcfg({ mode: v }))),
      modeHint: cfg.mode === 'even' ? 'Lightest day that fits' : 'Earliest day that fits',
      aCap: [120, 180, 240, 360, 480].map(v => opt(this.dur(v), cfg.cap === v, () => this.setAcfg({ cap: v }))),
      aBuf: [0, 5, 10, 15].map(v => opt(v ? `${v}m` : 'None', cfg.buffer === v, () => this.setAcfg({ buffer: v }))),
      aSlack: [0, 10, 20, 30].map(v => opt(`${v}%`, cfg.slack === v, () => this.setAcfg({ slack: v }))),
      aWins: cfg.wins.map(w => {
        const up = fn => this.setAcfg({ wins: this.acfg.wins.map(x => x.id === w.id ? { ...x, ...fn(x) } : x) }), used = projs.filter(p => this.projWin(p).includes(w.id)).map(p => p.name);
        return { name: w.name, s: this.fmt(w.s), e: this.fmt(w.e), onS: ev => ev.target.value && up(() => ({ s: tmin(ev.target.value) })), onE: ev => ev.target.value && up(() => ({ e: tmin(ev.target.value) })), used: used.length ? used.join(' · ') : 'Unused',
          days: [1, 2, 3, 4, 5, 6, 0].map(k => { const on = w.days.includes(k); return { label: this.WD[k], ...chip(on), toggle: () => up(x => ({ days: on ? x.days.filter(y => y !== k) : [...x.days, k] })) }; }) };
      }),
      winOpts: cfg.wins.map(w => ({ id: w.id, name: w.name })),
      aProjs: projs.filter(p => scope === 'all' || p.id === scope).map(p => {
        const up = patch => this.commit({ projects: this.state.projects.map(x => x.id === p.id ? { ...x, ...patch } : x) });
        return { name: p.name, swatch: this.pc(p.id).bg, count: `${ap.counts[p.id] || 0} to place`, wins: cfg.wins.map(w => ({ name: w.name, ...chip(this.projWin(p).includes(w.id)), toggle: () => this.toggleWin(p.id, w.id) })), dl: p.deadline ?? '', onDl: e => up({ deadline: e.target.value || null }) };
      }),
      hasMissed: ap.missedN > 0, aMissed: opt(`Reflow ${ap.missedN} missed · ${cfg.missed ? 'on' : 'off'}`, cfg.missed, () => this.setAcfg({ missed: !cfg.missed })),
      missedHint: 'Unfinished tasks whose time has passed get lifted off their old slot and placed again with the rest.',
      aDays: ap.dates.filter(dt => ap.wmin[dt] > 0 || byD[dt]).map(dt => {
        const add = ap.added[dt], W = ap.wmin[dt] || 1, bw = Math.min(100, ap.base[dt] / W * 100);
        return { label: `${this.WD[this.parse(dt).getDay()]} ${this.parse(dt).getDate()}`, tabBg: dt === st.day ? '#FF9900' : add ? '#99CCFF' : '#555577', baseW: bw + '%', autoW: Math.min(100 - bw, add / W * 100) + '%', meta: `+${this.dur(add)} of ${this.dur(ap.capOf[dt])} room`, metaC: add ? '#99CCFF' : '#9999CC', go: () => this.setState({ day: dt }),
          items: (byD[dt] || []).sort((a, b) => a.start - b.start).map(x => ({ time: this.fmt(x.start), title: x.title, swatch: this.pc(x.project).bg, dur: this.dur(x.dur), reflow: x.reflow })) };
      }),
      aSummary: n ? `${n} task${n > 1 ? 's' : ''} · ${this.dur(tot)} over ${nd} day${nd > 1 ? 's' : ''} · ~${this.dur(Math.round(tot / nd / 5) * 5)} a day` : ap.total ? 'Nothing fits with these settings' : 'Nothing unscheduled here',
      hasUnfit: ap.unfit.length > 0, unfitTitle: `${ap.unfit.length} didn't fit`,
      aUnfit: ap.unfit.map(u => ({ title: u.t.title, why: u.why, swatch: this.pc(u.p.id).bg })),
      aFixes: [{ label: `Extend to ${cfg.span + 7} days`, set: () => this.setAcfg({ span: cfg.span + 7 }) }, { label: `Daily cap ${this.dur(cfg.cap + 60)}`, set: () => this.setAcfg({ cap: cfg.cap + 60 }) }, ...(cfg.slack ? [{ label: 'Keep 0% free', set: () => this.setAcfg({ slack: 0 }) }] : [])],
    };
  }
  spanRef = el => {
    this._spRO?.disconnect(); if (!el || !window.ResizeObserver) return;
    this._spRO = new ResizeObserver(() => { const w = Math.round(el.clientWidth - 132); if (w > 0 && Math.abs(w - (this.state.spanW || 0)) > 2) this.setState({ spanW: w }); });
    this._spRO.observe(el);
  };
    get wkPpm() { return 1.1; }
  wkHit(x, y) {
    const v = this.state.view, el = this.wkRef.current; if ((v !== 'wweek' && v !== 'week') || !el) return null;
    const r = el.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top - 20 || y > r.bottom) return null;
    const days = this.weekOf(this.state.day).slice(0, v === 'week' ? 7 : 5), k = Math.max(0, Math.min(days.length - 1, Math.floor((x - r.left) / (r.width / days.length))));
    const S = Math.max(this.LO, Math.min(1440 - 15, this.LO + Math.round((y - r.top) / this.wkPpm / this.snap) * this.snap));
    return { k, day: days[k], S };
  }
  wkRef = React.createRef(); phStripRef = React.createRef();
  // touch on phone: rows scroll the list; hold 320ms to pick up, quick tap = click
  lp(e, go) {
    if (e._lp || !this.state.phone || e.pointerType !== 'touch') return false;
    e.stopPropagation();
    const el = e.currentTarget, x = e.clientX, y = e.clientY;
    const syn = () => ({ _lp: true, button: 0, pointerType: 'touch', clientX: x, clientY: y, currentTarget: el, target: el, shiftKey: false, altKey: false, stopPropagation() {}, preventDefault() {} });
    let done = false, tm;
    const clear = () => { done = true; clearTimeout(tm); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', clear); };
    const mv = ev => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 8) clear(); };
    const up = () => { if (done) return; clear(); go(syn()); setTimeout(() => window.dispatchEvent(new PointerEvent('pointerup', { clientX: x, clientY: y })), 30); };
    tm = setTimeout(() => { if (done) return; clear(); this._lpOn = true; const off = () => { this._lpOn = false; window.removeEventListener('touchend', off); window.removeEventListener('touchcancel', off); }; window.addEventListener('touchend', off); window.addEventListener('touchcancel', off); try { navigator.vibrate?.(8); } catch (err) {} el.animate?.([{ filter: 'brightness(1.8)' }, { filter: 'brightness(1)' }], { duration: 260 }); go(syn()); }, 320);
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', clear);
    return true;
  }
  startWkDrag(e, inst, day) {
    if (e.button != null && e.button !== 0) return;
    e.stopPropagation(); if (e.pointerType === 'mouse') e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect(), offY = e.clientY - r.top, x0 = e.clientX, y0 = e.clientY;
    let moved = false;
    const mv = ev => {
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; moved = true;
      this.setState({ wkDrag: { inst: inst.id, from: day, dur: inst.dur, project: inst.project, hit: this.wkHit(ev.clientX, ev.clientY - offY) } });
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      const wd = this.state.wkDrag; this._dragEnd = Date.now();
      if (!moved) { this.setState({ wkDrag: null, day, edit: inst.block ? null : { task: inst.task, inst: inst.id } }); return this.setView('day'); }
      if (!wd?.hit) return this.setState({ wkDrag: null });
      const { day: to, S } = wd.hit, st = this.state;
      if (to === day) {
        const l = this.dayList(day), it = l.find(x => x.id === inst.id); if (!it) return this.setState({ wkDrag: null });
        const rest = this.removeKeep(l, inst.id), nl = it.pin ? this.forceAt(rest, { ...it, at: S }, S) : this.insertAt(rest, { ...it }, S);
        return this.commit({ wkDrag: null, days: { ...st.days, [day]: this.strip(nl) } });
      }
      this.commit({ wkDrag: null, ...(this.movePatch(inst.id, day, to, S) ?? {}) });
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  wkVals() {
    const st = this.state, v = st.view; if (v !== 'wweek' && v !== 'week') return { wkOn: false, wkCols: [], wkTicks: [], wkH: 0 };
    const T = this.todayIso(), D = st.day, ppm = this.wkPpm, lo = this.LO, days = this.weekOf(D).slice(0, v === 'week' ? 7 : 5);
    const d = st.drag, wd = st.wkDrag, fid = st.focus && st.projects.some(p => p.id === st.focus) ? st.focus : null, nowM = this.nowMin();
    const lists = days.map(x => { const l = this.dayList(x); return { l, s: this.layout(l) }; });
    let hi = 1200; lists.forEach(({ l, s }) => l.forEach((it, i) => (hi = Math.max(hi, s[i] + it.dur))));
    hi = Math.min(1440, Math.ceil((hi + 30) / 60) * 60);
    const Y = m => (m - lo) * ppm, ticks = [];
    for (let m = lo; m <= hi; m += 60) ticks.push({ top: Y(m), label: this.fmt(m).slice(0, 2) });
    const drop = d?.moved && d.mode === 'add' && d.wkHit ? { k: d.wkHit.k, S: d.wkHit.S, dur: d.task.dur } : wd?.hit ? { k: wd.hit.k, S: wd.hit.S, dur: wd.dur } : null;
    const cols = days.map((day, k) => {
      const { l, s } = lists[k], isT = day === T, wdy = this.parse(day);
      const raw = l.map((it, i) => ({ it, S: s[i], E: s[i] + it.dur })).filter(x => !(st.hideDone && x.it.done)).sort((a, b) => a.S - b.S), tiny = x => x.it.dur * ppm < 22 && wd?.inst !== x.it.id, bs = [];
      for (let i = 0; i < raw.length;) { // runs of tiny back-to-back tasks collapse into one summary block
        let j = i; if (tiny(raw[i])) while (j + 1 < raw.length && tiny(raw[j + 1]) && raw[j + 1].S - raw[j].E <= 5) j++;
        if (j > i) { const run = raw.slice(i, j + 1), one = new Set(run.map(x => x.it.project)).size === 1; bs.push({ S: run[0].S, E: Math.max(run[j - i].E, run[0].S + 20 / ppm), sum: run, one }); } else bs.push(raw[i]);
        i = j + 1;
      }
      let lanes = [], grp = [], gEnd = -1; const flush = () => { const n = lanes.length; grp.forEach(b => { b.n = n; }); grp = []; lanes = []; };
      bs.forEach(b => { if (b.S >= gEnd) { flush(); gEnd = -1; } let j = lanes.findIndex(e => e <= b.S); if (j < 0) { j = lanes.length; lanes.push(0); } lanes[j] = b.E; b.lane = j; grp.push(b); gEnd = Math.max(gEnd, b.E); }); flush();
      const blocks = bs.map(({ it, S, E, lane, n, sum, one }) => {
        if (sum) { const quiet = fid && !sum.some(x => x.it.project === fid), c = quiet ? { bg: '#15151F' } : fid ? this.pc(fid) : one ? this.pc(sum[0].it.project) : { bg: '#9999CC' }, h = Math.max(18, (E - S) * ppm - 2), big = h >= 34, nd = sum.filter(x => x.it.done).length;
          return { id: 'sum-' + sum[0].it.id, top: Y(S) + 1, h, left: `calc(${lane * 100 / n}% + ${lane ? 2 : 0}px)`, width: `calc(${100 / n}% - ${n > 1 ? 2 : 0}px)`, bg: c.bg, border: quiet ? '#2E2E44' : c.bg, lw: '1.5px', lc: quiet ? '#2E2E44' : c.bg, titleColor: quiet ? '#7777AA' : '#000000', metaColor: quiet ? '#7777AA' : '#000000', opacity: 1,
            title: `${sum.length} tasks · ${this.fmt(S)}–${this.fmt(sum[sum.length - 1].E)}`, meta: nd ? `${nd} done` : '', showMeta: big && nd > 0, pv: big ? '3px' : '0px', align: big ? 'flex-start' : 'center',
            tip: sum.map(x => `${this.fmt(x.S)} ${x.it.title}`).join('\n') + '\nClick to open day', down: e => { e.stopPropagation(); this.setState({ day }); this.setView('day'); } }; }
        const c = this.pc(it.project), h = Math.max(18, it.dur * ppm - 2), quiet = fid && it.project !== fid, big = h >= 34;
        return { id: it.id, top: Y(S) + 1, h, left: `calc(${lane * 100 / n}% + ${lane ? 2 : 0}px)`, width: `calc(${100 / n}% - ${n > 1 ? 2 : 0}px)`,
          bg: quiet ? '#15151F' : it.done ? '#000000' : c.bg, border: quiet ? '#2E2E44' : c.bg, lw: it.block ? '6px' : '1.5px', lc: quiet ? '#2E2E44' : it.block ? '#000000' : c.bg,
          titleColor: quiet ? '#7777AA' : it.done ? c.bg : '#000000', metaColor: quiet ? '#7777AA' : it.done ? '#9999CC' : '#000000', opacity: wd?.inst === it.id ? .35 : 1,
          title: it.title, meta: `${this.fmt(S)}–${this.fmt(S + it.dur)}${it.block ? ' · block' : ''}`, showMeta: big, pv: big ? '3px' : '0px', align: big ? 'flex-start' : 'center',
          tip: `${it.title} · ${this.fmt(S)}–${this.fmt(S + it.dur)} · drag to move · click to open day`, down: e => this.startWkDrag(e, it, day) };
      });
      const mins = l.reduce((a, it) => a + it.dur, 0), dp = drop && drop.k === k ? drop : null;
      return { day, blocks, ticks, h: Y(hi), bg: day === D ? '#16162A' : '#000000',
        head: wdy.toLocaleDateString('en-GB', { weekday: 'short' }), num: String(wdy.getDate()), stat: l.length ? this.dur(mins) : '—',
        headBg: isT ? '#99CCFF' : day === D ? '#FF9900' : '#9999CC', open: () => { this.setState({ day }); this.setView('day'); },
        nowOn: isT && nowM >= lo && nowM <= hi, nowTop: Y(nowM),
        dropOn: !!dp, dropTop: dp ? Y(dp.S) : 0, dropH: dp ? Math.max(18, dp.dur * ppm - 2) : 0, dropLabel: dp ? this.fmt(dp.S) : '' };
    });
    return { wkOn: true, wkCols: cols, wkTicks: ticks, wkH: Y(hi), wkGrid: `repeat(${days.length}, minmax(0, 1fr))`, wkMinW: days.length * 110 + 48, wkRef: this.wkRef,
      wkPrev: () => this.setState({ day: this.shift(D, -7) }), wkNext: () => this.setState({ day: this.shift(D, 7) }), wkToday: () => this.setState({ day: T }), wkTodayOn: !days.includes(T) };
  }
  setView(v) { this.setState({ view: v, spanDrag: null }); try { localStorage.setItem('tf-v4-view', v); } catch (e) {} }
  spanHit(x, y) {
    if (this.state.view !== 'span' || !this._spanDays) return null;
    const N = this._spanDays.length;
    for (const row of document.querySelectorAll('[data-span-proj]')) {
      const rr = row.getBoundingClientRect(), tr = row.querySelector('[data-span-track]')?.getBoundingClientRect();
      if (!tr || y < rr.top - 13 || y > rr.bottom + 13 || x < rr.left || x > tr.right + 8) continue;
      return { proj: row.dataset.spanProj, k: Math.max(0, Math.min(N - 1, Math.floor((x - tr.left) / tr.width * N))) };
    }
    return null;
  }
  spanDown(e, inst, from, proj) {
    if (e.button != null && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const r = e.currentTarget.closest('[data-span-track]').getBoundingClientRect(), days = this._spanDays, N = days.length, x0 = e.clientX, y0 = e.clientY;
    const k0 = days.indexOf(from); let moved = false;
    this.setState({ spanDrag: { inst, from, proj, toProj: proj, to: k0, moved: false } });
    const mv = ev => {
      moved = moved || Math.hypot(ev.clientX - x0, ev.clientY - y0) > 4;
      const sd = this.state.spanDrag; if (!sd) return;
      const h = this.spanHit(ev.clientX, ev.clientY), k = h ? h.k : Math.max(0, Math.min(N - 1, Math.floor((ev.clientX - r.left) / r.width * N))), tp = h ? h.proj : sd.toProj;
      if (sd.to !== k || sd.moved !== moved || sd.toProj !== tp) this.setState({ spanDrag: { ...sd, to: k, toProj: tp, moved } });
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      const sd = this.state.spanDrag; if (!sd) return;
      if (!sd.moved) return this.setState({ spanDrag: null, day: from });
      const to = days[sd.to], st = this.state, inI = (st.days[from] ?? []).find(i => i.id === inst);
      if (to === from && sd.toProj === proj) return this.setState({ spanDrag: null });
      const p = to !== from ? this.movePatch(inst, from, to) ?? {} : {};
      if (sd.toProj !== proj && inI) p.tasks = st.tasks.map(t => t.id === inI.task ? { ...t, project: sd.toProj } : t);
      this.commit({ ...p, spanDrag: null });
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  setFocus(id) { this.setState({ focus: id, peek: null, menu: null }); try { id ? localStorage.setItem('tf-v4-focus', id) : localStorage.removeItem('tf-v4-focus'); } catch (e) {} }
  spanVals() {
    const st = this.state, on = st.view === 'span', T = this.todayIso(), D = st.day, wk = st.view === 'wweek' || st.view === 'week', tb = v => (st.view ?? 'day') === v ? '#FF9900' : '#9999CC';
    const tabs = { spanOn: on, dayDisplay: on || wk ? 'none' : 'block', dayTabBg: tb('day'), wwTabBg: tb('wweek'), wkTabBg: tb('week'), spanTabBg: tb('span'), viewDay: () => this.setView('day'), viewWW: () => this.setView('wweek'), viewWK: () => this.setView('week'), viewSpan: () => this.setView('span'), spanRef: this.spanRef };
    const colTitle = this.rel(D) ?? this.parse(D).toLocaleDateString('en-GB', { weekday: 'long' });
    if (!on) return { ...tabs, colHead: wk ? (() => { const w = this.weekOf(D), e = w[st.view === 'week' ? 6 : 4], f = x => this.parse(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); return (st.view === 'week' ? 'Week' : 'Work week') + ' · ' + f(w[0]) + ' – ' + f(e); })() : `Temporal schedule · ${colTitle}`, lanes: [], noLanes: false, spanRangeLabel: '' };
    const zoom = st.spanZoom ?? 'month', A = st.spanAnchor ?? D, ad0 = this.parse(A);
    let start, end;
    if (zoom === 'week') { start = this.weekOf(A)[0]; end = this.shift(start, 6); }
    else { const m0 = zoom === 'quarter' ? Math.floor(ad0.getMonth() / 3) * 3 : ad0.getMonth(), n = zoom === 'quarter' ? 3 : 1; start = this.iso(new Date(ad0.getFullYear(), m0, 1)); end = this.iso(new Date(ad0.getFullYear(), m0 + n, 0)); }
    const N = this.daysTo(end, start) + 1;
    const days = this._spanDays = Array.from({ length: N }, (_, k) => this.shift(start, k)), ix = Object.fromEntries(days.map((d, k) => [d, k]));
    const tm = Object.fromEntries(st.tasks.map(t => [t.id, t])), routine = st.spanRoutine ?? !!this.props.spanRoutine, sd = st.spanDrag;
    const colPx = (st.spanW || 700) / N, pct = k => (k + .5) / N * 100;
    const md = s => this.parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const marks = []; const monthK = days.map((d, k) => k === 0 || this.parse(d).getDate() === 1 ? k : -1).filter(k => k >= 0);
    if (zoom === 'week') days.forEach((d, k) => { const dt = this.parse(d); marks.push({ left: k / N * 100, label: `${dt.toLocaleDateString('en-GB', { weekday: 'short' })} ${dt.getDate()}${k === 0 || dt.getDate() === 1 ? ' ' + dt.toLocaleDateString('en-GB', { month: 'short' }) : ''}`, c: k === 0 || dt.getDate() === 1 ? '#9999CC' : '#7777AA', font: '600 12px/14px' }); });
    else if (zoom === 'month') days.forEach((d, k) => { const dt = this.parse(d); if (k === 0) marks.push({ left: 0, label: dt.toLocaleDateString('en-GB', { month: 'short' }), c: '#9999CC', font: '700 12px/14px' }); else if (dt.getDay() === 1 && k > 2) marks.push({ left: k / N * 100, label: String(dt.getDate()), c: '#7777AA', font: '400 12px/14px' }); });
    else days.forEach((d, k) => {
      const dt = this.parse(d), mon = dt.toLocaleDateString('en-GB', { month: 'short' });
      if (monthK.includes(k)) marks.push({ left: k / N * 100, label: k === 0 && dt.getDate() !== 1 ? `${mon} ${dt.getDate()}` : mon, c: '#9999CC', font: '700 12px/14px' });
      else if (dt.getDay() === 1 && !monthK.some(m => k - m >= 0 && k - m < (m === 0 ? 4 : 3) || m - k > 0 && m - k < 2)) marks.push({ left: k / N * 100, label: String(dt.getDate()), c: '#555577', font: '400 11px/14px' });
    });
    const fid = st.focus && st.projects.some(p => p.id === st.focus) ? st.focus : null;
    const projs = st.projects.filter(p => fid ? p.id === fid : !p.done);
    const lanes = projs.map(p => {
      const c = this.pc(p.id).bg, raw = [];
      days.forEach((d, k) => (st.days[d] ?? []).forEach(i => { const t = tm[i.task]; if (!t || (t.repeat && !routine)) return; const drag = sd?.inst === i.id && sd.from === d, lp = drag && sd.moved ? sd.toProj : t.project; if (lp !== p.id) return; raw.push({ i, t, d, k: drag ? sd.to : k, drag }); }));
      const ad = st.drag?.mode === 'add' && st.drag.moved && st.drag.spanHit?.proj === p.id ? st.drag : null;
      if (ad) raw.push({ i: { id: '__ghost', done: false }, t: ad.task, d: days[ad.spanHit.k], k: ad.spanHit.k, drag: true, ghost: true });
      raw.sort((a, b) => a.k - b.k || (a.drag ? 1 : 0) - (b.drag ? 1 : 0));
      const edges = []; let maxLv = 0;
      const pins = raw.map(({ i, t, d, k, drag: dr, ghost }) => {
        const drag = dr && (ghost || sd?.moved);
        const cx = (k + .5) * colPx, w = Math.min(140, t.title.length * 6.4 + 8), l = cx - w / 2;
        let lv = edges.findIndex(e => e + 6 < l); if (lv < 0) { lv = edges.length; edges.push(0); } edges[lv] = cx + w / 2; maxLv = Math.max(maxLv, lv);
        const done = !!i.done;
        return { title: t.title, left: pct(k), stem: 14 + lv * 24, z: drag ? 20 : 2, op: drag ? .95 : done ? .55 : 1, cursor: drag ? 'grabbing' : 'grab',
          c, fill: done ? '#000000' : c, labelC: drag ? '#000000' : done ? '#9999CC' : '#FFCC99', labelBg: drag ? '#FF9900' : '#000000', deco: done ? 'line-through' : 'none',
          tip: `${t.title} · ${this.short(d)} · ${this.dur(t.dur)}`, down: ghost ? () => {} : e => this.spanDown(e, i.id, d, p.id) };
      });
      const dr = raw.find(x => x.drag && (x.ghost || sd?.moved)), dragHere = !!dr, sel = ix[D], td = ix[T], dl = p.deadline ? ix[p.deadline] : undefined;
      const xLane = dr && (dr.ghost ? dr.t.project !== p.id : sd.proj !== p.id);
      return { id: p.id, name: p.name, color: c, pins, laneOutline: xLane ? '1.5px dashed #FF9900' : 'none', marks, h: 22 + 14 + 12 + 16 + 6 + maxLv * 24, lineOp: pins.length ? 1 : .45, colW: 100 / N,
        selOn: sel != null, selLeft: (sel ?? 0) / N * 100, todayOn: td != null, todayLeft: pct(td ?? 0), dlOn: dl != null, dlLeft: pct(dl ?? 0),
        dropOn: dragHere, dropLeft: (dr?.k ?? 0) / N * 100, chipOn: dragHere, chipLeft: pct(dr?.k ?? 0), chip: dragHere ? `${dr.ghost ? '+' : '→'} ${xLane ? p.name + ' · ' : ''}${this.short(days[dr.k])}` : '' };
    });
    const srTog = { srLabel: routine ? 'Recurring · shown' : 'Recurring · hidden', srBg: routine ? '#CC99CC' : 'transparent', srColor: routine ? '#000000' : '#9999CC', srBorder: routine ? '#CC99CC' : '#555577',
      toggleSpanRoutine: () => { const v = !routine; this.setState({ spanRoutine: v }); try { localStorage.setItem('tf-v4-span-routine', v ? '1' : '0'); } catch (e) {} } };
    const step = dir => { const a = this.parse(A); if (zoom === 'week') a.setDate(a.getDate() + 7 * dir); else { a.setDate(1); a.setMonth(a.getMonth() + dir * (zoom === 'quarter' ? 3 : 1)); } this.setState({ spanAnchor: this.iso(a) }); };
    const s0 = this.parse(start), rangeLabel = zoom === 'week' ? `${md(start)} – ${md(end)}` : zoom === 'month' ? s0.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : `Q${Math.floor(s0.getMonth() / 3) + 1} ${s0.getFullYear()}`;
    const zooms = ['week', 'month', 'quarter'].map((z, i) => ({ label: z, bg: z === zoom ? '#FF9900' : '#9999CC', radius: i === 0 ? '12px 0 0 12px' : i === 2 ? '0 12px 12px 0' : '0', set: () => { this.setState({ spanZoom: z }); try { localStorage.setItem('tf-v4-span-zoom', z); } catch (e) {} } }));
    return { ...tabs, ...srTog, colHead: `Project span · ${rangeLabel}`, lanes, noLanes: !lanes.length, zooms, spanPrev: () => step(-1), spanNext: () => step(1), spanNow: () => this.setState({ spanAnchor: null }), spanNowOn: !days.includes(T) };
  }
  renderVals() {
    const st = this.state, { drag: d, now, projects, wide, day: D, hideDone } = st, tasks = st.tasks.filter(t => !t.block), ppm = this.ppm, lo = this.LO, T = this.todayIso();
    const pName = Object.fromEntries(projects.map(p => [p.id, p.name]));
    const fid = st.focus && projects.some(p => p.id === st.focus) ? st.focus : null;
    const orig = d ? d.orig : this.dayList(D);
    let items = orig, dragTop = null, extra = null;
    if (d?.moved) {
      if (d.mode === 'reorder') {
        const p = this.reorderPreview(d); dragTop = this.timeMap(orig).y(p.startY) + d.dy;
        if (d.overProj || d.overDay) { extra = orig.find(i => i.id === d.id); items = this.removeKeep(orig, d.id); } else items = p.order;
      } else if (d.mode === 'add' && d.over) { items = this.addPreview(d); dragTop = d.tlY; }
      else if (d.preview) items = d.preview;
    }
    const starts = this.layout(items), end = this.endOf(items);
    const ap = this._plan = st.auto ? this.autoPlan() : null, gList = ap && !d ? ap.place.filter(x => x.date === D) : [];
    const hi = Math.max(1200, Math.ceil((Math.max(end, ...gList.map(x => x.start + x.dur)) + 60) / 60) * 60);
    const map = this.timeMap(items), Y = map.y; this._map = map;
    const ticks = [];
    for (let m = lo; m <= hi; m += 60) ticks.push({ top: Y(m), label: this.fmt(m).slice(0, 2) });
    const dId = d?.mode === 'add' ? d.newId : d?.id, dIdx = d?.moved ? items.findIndex(i => i.id === dId) : -1;
    const timing = d?.moved && (d.mode === 'shift' || d.mode === 'resize');
    const np = dIdx >= 0 ? items.findIndex((x, i) => i > dIdx && x.pin) : -1, stopIdx = np < 0 ? items.length : np;
    const pushes = !timing || d.mode !== 'resize' || (d.delta || 0) > (d.orig[dIdx + 1]?.gap ?? 0);
    const followers = timing && !d.alone && pushes ? stopIdx - dIdx - 1 : 0;
    const sizing = (h, w = Infinity) => { const r = Math.min(h / 2, w), y = h < 40 ? (h - 20) / 2 : 7, inset = r - Math.sqrt(Math.max(0, r * r - (r - y) * (r - y))); return { align: h < 40 ? 'center' : 'flex-start', pv: h < 40 ? '0px' : '7px', pr: Math.max(8, Math.ceil(inset) - 2) + 'px' }; };
    const missL = this.missedList(), missI = new Set(missL.map(m => m.inst)), missM = {}; missL.forEach(m => (missM[m.task] = m));
    const mk = (it, s, isD, follow, top, meta) => {
      const hov = !d && this.state.hov === it.id, h = Math.max(24, Y(s + it.dur) - Y(s) - 3), delta = isD && timing ? d.delta || 0 : 0, c = this.pc(it.project);
      const badge = d?.mode === 'resize' ? `${this.dur(it.dur)}${followers ? ` · ${followers} follow` : ''}` : `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${this.dur(Math.abs(delta))}${followers ? ` · ${followers} follow` : ''}`;
      return {
        id: it.id, title: it.title, _s: s, _e: s + it.dur, _d: isD, left: '0', width: '100%', top, h, z: isD ? 20 : follow ? 10 : 1, ...sizing(h),
        opacity: extra && isD ? .55 : ap?.rmIds.has(it.id) ? .35 : 1,
        trans: isD || timing ? 'none' : 'top 180ms cubic-bezier(.2,.7,.3,1)',
        bg: c.bg,
        border: isD ? '#FFFFFF' : follow ? '#CCCCCC' : c.border,
        shadow: isD ? '0 8px 24px rgba(0,0,0,.18)' : 'none',
        lw: it.done && !isD ? '4px' : '1px', pl: it.done && !isD ? '13px' : '16px', lc: isD ? '#FFFFFF' : follow ? '#CCCCCC' : c.border,
        cursor: it.pin ? 'pointer' : isD && d.mode === 'reorder' ? 'grabbing' : 'grab',
        grab: isD && d.mode === 'resize' ? '#000000' : !hov ? 'transparent' : it.done ? c.bg : 'rgba(0,0,0,.3)',
        titleColor: '#000000', metaColor: '#000000', deco: 'none', wrap: h < 40 ? 'nowrap' : 'wrap', pinDisplay: 'flex', checkDisplay: 'flex', textDisplay: 'flex',
        checkBg: '#000000', checkBorder: '#000000', checkHover: c.bg, check: '', markDisplay: 'none', checkTitle: it.done ? 'Mark not done' : 'Mark complete',
        ...(it.done && !isD ? { bg: '#000000', border: follow ? '#CCCCCC' : c.bg, lc: c.bg, titleColor: c.bg, metaColor: c.bg, checkBg: c.bg, checkBorder: c.bg, checkHover: c.bg, check: '', markDisplay: 'block', isDone: true, metaColor: '#9999CC', pinDisplay: it.pin || hov ? 'flex' : 'none' } : {}),
        meta: meta ?? `${this.fmt(s)}–${this.fmt(s + it.dur)} · ${this.dur(it.dur)} · ${pName[it.project] ?? ''}${it.repeat ? ' · ↻' : ''}`,
        pinBg: it.pin ? (it.done ? c.bg : '#000000') : 'transparent', pinColor: it.pin ? (it.done ? '#000000' : c.bg) : hov ? (it.done ? c.bg : '#000000') : 'transparent', pinBorder: 'transparent',
        pinHoverBorder: it.pin ? 'transparent' : it.done ? c.bg : '#000000',
        pinTitle: it.pin ? 'Pinned — stays put when others move. Click to unpin' : 'Pin to this time',
        togglePin: e => { e.stopPropagation(); this.togglePin(it.id); },
        hasSkip: !!it.repeat && !it.done && !isD, skipTitle: this.skipLabel(D), skipColor: hov ? '#000000' : 'transparent',
        enter: () => { if (!this.state.drag && this.state.hov !== it.id) this.setState({ hov: it.id }); },
        leave: () => { if (this.state.hov === it.id) this.setState({ hov: null }); }, skip: e => { e.stopPropagation(); this.skipDay(it.task); },
        hasBadge: isD && timing, badge,
        onShift: e => this.startDrag(e, it.id, e.shiftKey ? 'shift' : 'reorder', it.pin),
        onGrip: e => this.startDrag(e, it.id, 'reorder', it.pin),
        onResize: e => this.startDrag(e, it.id, 'resize'),
        toggle: e => { e.stopPropagation(); this.doneFx(e.currentTarget.parentElement, !it.done); this.toggleDone(it.id); },
      };
    };
    const blocks = [];
    items.forEach((it, i) => {
      const isD = i === dIdx; if (hideDone && it.done && !isD) return;
      const b = mk(it, starts[i], isD, followers > 0 && i > dIdx && i < stopIdx, isD && dragTop != null ? dragTop : Y(starts[i]) + 1);
      if (it.block) { const pt = tasks.filter(t => t.project === it.project && !t.repeat), nd = pt.filter(t => t.done && t.doneAt === D).length, nl = pt.filter(t => !t.done).length;
        Object.assign(b, { checkDisplay: 'none', hasSkip: false, lw: '10px', lc: '#000000', pl: '12px', meta: `${this.fmt(starts[i])}–${this.fmt(starts[i] + it.dur)} · ${this.dur(it.dur)} · Project block · ${nd} done · ${nl} left`, toggle: e => e.stopPropagation() }); }
      if (missI.has(it.id) && !isD) { const c = this.pc(it.project); Object.assign(b, { bg: '#000000', border: '#CC4444', lc: '#CC4444', lw: '6px', pl: '11px', titleColor: c.bg, metaColor: '#CC4444', checkBg: '#000000', checkBorder: '#CC4444', checkHover: '#CC4444', pinColor: it.pin ? '#CC4444' : 'transparent', pinBg: 'transparent', meta: `Missed · reschedule · ${b.meta}` }); }
      if (fid && it.project !== fid && !isD && st.peek !== it.id) { const c = this.pc(it.project); Object.assign(b, { bg: '#15151F', border: '#2E2E44', lc: '#2E2E44', lw: '1px', pl: '10px', checkDisplay: 'none', titleColor: '#7777AA', metaColor: '#7777AA', deco: 'none', hasSkip: false, grab: 'transparent', cursor: 'pointer', opacity: it.done ? .5 : 1,
        pinDisplay: it.pin ? 'flex' : 'none', pinBg: c.bg, pinColor: '#000000', pinBorder: 'transparent', pinHoverBorder: 'transparent', pinTitle: 'Pinned', togglePin: e => e.stopPropagation(),
        onShift: e => { e.stopPropagation(); this.setState({ peek: it.id }); }, onResize: e => { e.stopPropagation(); this.setState({ peek: it.id }); }, enter: () => {}, leave: () => {} }); }
      else if (fid && st.peek === it.id) { const lv = b.leave; b.leave = () => { lv(); if (!this.state.drag && this.state.peek === it.id) this.setState({ peek: null }); }; }
      blocks.push(b);
    });
    {
      const bs = blocks.filter(b => !b._d).sort((a, b) => a._s - b._s || a._e - b._e);
      let grp = [], lanes = [], gEnd = -1;
      const flush = () => { const n = lanes.length; if (n > 1) grp.forEach(b => { b.left = `calc(${b._lane * 100 / n}% + ${b._lane ? 2 : 0}px)`; b.width = `calc(${100 / n}% - ${n > 1 ? 2 : 0}px)`; const tw = this.tlRef.current?.offsetWidth; if (tw) { const w = tw / n - 2; b.pr = sizing(b.h, w).pr; const base = 16 + 18 + 16 + 35 + parseInt(b.pr); if (b.hasSkip && base + 42 > w) b.hasSkip = false; if (base > w) b.pinDisplay = 'none'; } }); grp = []; lanes = []; };
      bs.forEach(b => {
        if (b._s >= gEnd) { flush(); gEnd = -1; }
        let k = lanes.findIndex(e => e <= b._s); if (k < 0) { k = lanes.length; lanes.push(0); }
        lanes[k] = b._e; b._lane = k; grp.push(b); gEnd = Math.max(gEnd, b._e);
      });
      flush();
    }
    const landIt = dIdx >= 0 && !extra ? items[dIdx] : null, landS = landIt ? starts[dIdx] : 0;
    this._land = landIt ? { on: true, top: Y(landS), h: Math.max(24, Y(landS + landIt.dur) - Y(landS) - 1), start: this.fmt(landS), end: this.fmt(landS + landIt.dur) } : { on: false, top: 0, h: 0, start: '', end: '' };
    if (extra) blocks.push(mk(extra, 0, true, false, dragTop, d.overProj ? `Unschedule → ${pName[extra.project] ?? 'projects'}` : `Move → ${this.short(d.overDay)}`));

    const xp = d?.moved && d.mode === 'add' && d.xproj ? d : null;
    const sched = this.schedIndex(), adding = d?.mode === 'add' && d.moved && !d.inList && !d.noTimeline && !xp;
    const pre = (d?.mode === 'preorder' || (d?.mode === 'add' && d.inList)) && d.moved && d.order ? d : null;
    const preTy = id => {
      if (!pre || !pre.rect[id]) return 0;
      if (id === pre.id) return pre.sdy;
      const oi = pre.ids.indexOf(id), ni = pre.order.indexOf(id); if (oi === ni) return 0;
      const gap = 6, dh = pre.rect[pre.id].h + gap;
      return ni > oi ? dh : -dh;
    };
    const todayList = this.dayList(D);
    const todayStarts = this.layout(todayList);
    const card0 = (t, meta, draggable) => {
      const T0 = D, everyDone = t.repeat?.every && t.lastDone === T0, isDone = t.repeat?.days ? !!todayList.find(i => i.task === t.id)?.done : t.repeat ? !!everyDone : !!t.done;
      const base = card1(t, meta, draggable && !(isDone && !t.repeat)), isP = pre && pre.id === t.id;
      const o = {
        ...base, id: t.id, ty: preTy(t.id), z: isP ? 5 : 1, trans: isP ? 'none' : pre ? 'transform 160ms cubic-bezier(.2,.7,.3,1)' : 'none',
        shadow: isP ? '0 8px 22px rgba(0,0,0,.18)' : 'none', border: isP ? '#FF9900' : base.border,
        ...(isDone ? { bg: '#1A1A1A', border: isP ? '#FF9900' : '#333333', titleColor: '#9999CC', deco: 'none', opacity: 1 } : {}),
        rowPad: '0 2px 0 4px', rowRadius: '4px', hasCheck: true, checkC: this.pc(t.project).border, checkBg: isDone ? this.pc(t.project).border : 'transparent', rowBg: isP ? '#111111' : 'transparent', check: isDone ? '✓' : '',
        checkTitle: t.repeat ? `Done ${(this.rel(D) ?? this.short(D)).toLowerCase()}` : 'Mark complete (e.g. delegated)',
        toggle: e => { e.stopPropagation(); this.doneFx(e.currentTarget.closest('[data-card-id]'), !isDone); this.toggleTask(t.id); },
        onGrip: e => this.startDrag(e, t.id, 'preorder'),
        ...(xp && xp.id === t.id ? { opacity: .45 } : {}),
        ...(xp && xp.xBefore === t.id ? { shadow: '0 -4px 0 0 #FF9900' } : xp && xp.xAfter === t.id ? { shadow: '0 4px 0 0 #FF9900' } : {}),
      };
      return { ...o, lc: base.lc, pl: base.pl };
    };
    const card1 = (t, meta, draggable) => { const r = card2(t, meta, draggable), c = this.pc(t.project); return { ...r, lw: t.repeat ? '16px' : '6px', pl: t.repeat ? '8px' : '10px', lc: draggable ? c.border : '#444444' }; };
    const card2 = (t, meta, draggable) => {
      const h = 34, src = adding && d.id === t.id, c = this.pc(t.project);
      if (!draggable) return { title: t.title, meta, h, ...sizing(h), bg: 'transparent', border: '#333333', borderStyle: 'solid', opacity: 1, titleColor: '#9999CC', deco: t.done ? 'none' : 'none', cursor: 'pointer', onDrag: e => this.startDrag(e, t.id, 'add', true) };
      return { title: t.title, meta, h, ...sizing(h), bg: src ? 'transparent' : '#111111', border: src ? '#9999CC' : '#2A2A2A', borderStyle: src ? 'dashed' : 'solid', opacity: src ? .6 : 1, titleColor: (this.props.taskText ?? 'white') === 'white' ? '#FFFFFF' : '#FFCC99', deco: 'none', cursor: 'grab', onDrag: e => this.startDrag(e, t.id, 'add') };
    };
    const card = card1;
    const pill = (uc, t) => { const pcol = this.pc(t.project); return { ...uc, rowBg: pcol.bg ?? pcol.border, titleColor: '#000000', checkC: '#000000', rowRadius: `${uc.h / 2}px 0 0 ${uc.h / 2}px`, rowPad: `0 8px 0 ${Math.max(8, uc.h / 2 - 6)}px` }; };
    let unsched = 0;
    this._visible = {};
    const pd = st.projDrag, doneProj = new Set(projects.filter(p => p.done).map(p => p.id)), nDoneProj = doneProj.size;
    const ql = (st.q || '').trim().toLowerCase(), qm = s => (s || '').toLowerCase().includes(ql);
    const wdD = this.parse(D).getDay(), hideOff = this.props.offDayRoutines === 'hide';
    const offDay = t => !!t.repeat?.days && !this.occurs(t.repeat, D) && !todayList.some(i => i.task === t.id);
    const projList = projects.filter(p => ql || st.showDoneProj || !p.done).map((p, pi) => {
      const nameHit = ql && qm(p.name);
      const nClear = tasks.filter(t => t.project === p.id && !t.repeat && t.done && !this.isArch(t, T)).length;
      const pt = tasks.filter(t => t.project === p.id && !this.isArch(t, T) && !(hideDone && !t.repeat && t.done) && !(hideOff && !ql && offDay(t)) && (!ql || nameHit || qm(t.title)));
      if (ql && !nameHit && !pt.length) return null;
      const shut = !ql && (p.collapsed || p.done);
      this._visible[p.id] = shut ? [] : pt.map(t => t.id);
      const cards = pt.map(t => {
        const s = sched[t.id], up = s?.find(x => x.date >= T) ?? s?.[s.length - 1];
        if (t.repeat) { const k = todayList.findIndex(i => i.task === t.id); if (k < 0) { if (offDay(t)) { const nd = this.nextOn(t.repeat.days, D); return { ...card0(t, `Next ${nd ? (this.rel(nd) ?? this.WD[this.parse(nd).getDay()]) : '—'} · ↻ ${this.repLabel(t.repeat)}`, true), bg: 'transparent', borderStyle: 'dashed', titleColor: '#9999CC', opacity: .75 }; } const nx = s?.find(x => x.date > T); if (!nx) { const ur = card0(t, `${this.dur(t.dur)} · ↻ ${this.repLabel(t.repeat)}`, true); return ur.bg === '#1A1A1A' || (pre && pre.id === t.id) ? ur : pill(ur, t); } const cn = card0(t, `→ ${this.short(nx.date)} ${this.fmt(nx.start)} · ↻`, true); return cn.bg === '#1A1A1A' ? cn : { ...cn, bg: 'transparent', borderStyle: 'dashed' }; } const cd = card0(t, `● ${this.fmt(todayStarts[k])} · ${this.dur(t.dur)} · ↻`, true); return cd.bg === '#1A1A1A' ? cd : { ...cd, bg: 'transparent', borderStyle: 'dashed' }; }
        if (missM[t.id] && !(pre && pre.id === t.id)) { const m = missM[t.id], mi = s?.find(x => x.date === m.date); return { ...pill(card0(t, `Missed ${this.rel(m.date) ?? this.short(m.date)}${mi ? ` ${this.fmt(mi.start)}` : ''}`, true), t), rowBg: '#CC4444', title: t.title, cursor: 'grab' }; }
        if (missM[t.id]) return card0(t, 'Missed', true);
        if (s?.length) return card0(t, `${this.short(up.date)} · ${this.fmt(up.start)}`, false);
        if (!t.done) unsched++;
        const uc = card0(t, t.done ? `${this.dur(t.dur)} · done` : this.dur(t.dur), true);
        if (t.done || (pre && pre.id === t.id)) return uc;
        return pill(uc, t);
      });
      const onDay = t => t.repeat ? todayList.some(i => i.task === t.id) || (offDay(t) && t.repeat.days.length > 0) || !!sched[t.id]?.some(x => x.date > T) : !!sched[t.id]?.length && !missM[t.id];
      const live = pt.filter(t => t.repeat || !t.done), nS = live.filter(onDay).length, nOne = live.length;
      const c = this.pc(p.id);
      return {
        name: p.name, swatch: c.bg, lcNum: `${String(pi + 1).padStart(2, '0')}-${(p.id.length * 97 + pi * 101) % 900 + 100}`, railOp: p.done ? .5 : 1, swatchBorder: c.border, tasks: cards,
        hasClear: nClear > 0, clearLabel: `Clear ${nClear} completed`,
        clearDone: () => this.commit({ tasks: this.state.tasks.map(x => x.project === p.id && !x.repeat && x.done ? { ...x, archived: true, doneAt: x.doneAt ?? T } : x) }),
        ...this.bookViz(nS, nOne, c.bg, !!p.done, (st.snooze?.[p.id] ?? 0) > Date.now() || !(pi < 3 && !p.done && !ql), !tasks.some(t => t.project === p.id && !this.isArch(t, T)), !(pi < 3 && !ql)),
        autoOpen: e => { e.stopPropagation(); if (tasks.some(t => t.project === p.id && !this.isArch(t, T))) return this.openAuto(p.id); const go = () => this.projRef.current?.querySelector(`[data-proj-id="${p.id}"] [contenteditable]`)?.focus(); if (p.collapsed) { this.animToggle(p.id); setTimeout(go, 350); } else go(); },
        id: p.id, open: !shut, dropBg: xp?.xproj === p.id ? '#222222' : 'transparent',
        ...(() => { const top = pi < 3 && !p.done && !ql, drop = xp?.xproj === p.id, last = pi === Math.min(2, st.projects.length - 1); return { secBg: drop ? (top ? '#33264A' : '#222222') : top ? '#16162A' : 'transparent', secSpread: top ? 9 : 6, secRad: top ? `0 ${pi === 0 ? 14 : 0}px ${last ? 14 : 0}px 0` : '6px' }; })(),
        nameColor: p.done ? '#9999CC' : c.border, nameDeco: p.done ? 'none' : 'none',
        doneTitle: p.done ? 'Reopen project' : 'Mark project complete',
        doneBg: p.done ? '#FF9900' : 'transparent', doneColor: p.done ? '#000000' : '#9999CC', doneBorder: p.done ? '#FF9900' : '#555577',
        toggleDone: () => this.commit({ projects: this.state.projects.map(x => x.id === p.id ? { ...x, done: !x.done } : x) }), chevRot: p.collapsed ? -90 : 0, collapseTitle: p.collapsed ? 'Expand' : 'Collapse',
        toggleCollapse: () => this.animToggle(p.id),
        onDrag: e => this.startProjDrag(e, p.id),
        openMenu: e => { e.preventDefault(); this.setState({ menu: { id: p.id, x: Math.min(e.clientX, window.innerWidth - 210), y: Math.min(e.clientY, window.innerHeight - 400) } }); },
        renaming: st.renaming === p.id, notRenaming: st.renaming !== p.id, barOp: p.done ? .4 : 1,
        rowTitle: `${p.collapsed ? 'Click to expand' : 'Click to collapse'} · drag to reorder · drag onto the timeline for a project block · right-click for options`,
        renameKey: e => { if (e.key === 'Enter' || e.key === 'Escape') this.setState({ renaming: null }); },
        remove: () => this.deleteProject(p.id),
        ty: pd?.id === p.id ? pd.dy : pd ? (pd.shift[p.id] ?? 0) : 0,
        z: pd?.id === p.id ? 20 : 'auto', opacity: pd?.id === p.id ? 0.85 : 1,
        cycle: () => this.commit({ projects: projects.map(x => x.id === p.id ? { ...x, color: ((x.color ?? 0) + 1) % this.PAL.length } : x) }),
        rename: e => this.commit({ projects: projects.map(x => x.id === p.id ? { ...x, name: e.target.value } : x) }),
        addKey: e => { if (e.key === 'Escape') { e.target.textContent = ''; return e.target.blur(); } if (e.key !== 'Enter') return; e.preventDefault(); if (!e.target.textContent.trim()) return; const { title, dur } = this.parseEntry(e.target.textContent); e.target.textContent = ''; const nt = this.newTask(title, dur, p.id); this.commit({ tasks: p.addBottom ? [...this.state.tasks, nt] : [nt, ...this.state.tasks] }); },
        addTop: !p.addBottom, addBottom: !!p.addBottom,
        addToBottom: () => this.commit({ projects: projects.map(x => x.id === p.id ? { ...x, addBottom: true } : x) }),
        addToTop: () => this.commit({ projects: projects.map(x => x.id === p.id ? { ...x, addBottom: false } : x) }),
      };
    }).filter(Boolean);
    const tray = D < T ? [] : tasks.filter(t => {
      if (doneProj.has(t.project)) return false;
      if (t.repeat?.days) return false;
      const s = sched[t.id] ?? [];
      if ((st.skips[D] ?? []).includes(t.id)) return false;
      if (missM[t.id]) return true;
      if (t.repeat?.every) return t.lastDone !== D && !s.some(x => x.date >= D);
      return !!t.dueBy && !t.done && !s.length;
    }).map(t => { const m = missM[t.id]; if (!m) return { t, ...this.dueInfo(t, D) }; const di = this.dueInfo(t, D); return { t, show: true, tag: `Missed ${this.rel(m.date) ?? this.short(m.date)}${di.tag ? ` · ${di.tag}` : ''}`, tone: 'red', sort: Math.min(di.sort, -200) }; }).filter(x => x.show).sort((a, b) => a.sort - b.sort);
    const tone = { red: ['#CC6666', '#000000'], amber: ['#FF9966', '#000000'], plain: ['#333333', '#FFCC99'] };

    const week = this.weekOf(D).map(iso => {
      const l = iso === D ? items : this.dayList(iso), mins = l.reduce((a, b) => a + b.dur, 0), done = l.filter(x => x.done).length;
      const sel = iso === D, drop = d?.moved && d.overDay === iso, isT = iso === T, ac = ap ? ap.place.filter(x => x.date === iso).length : 0;
      return {
        wd: this.WD[this.parse(iso).getDay()], num: this.parse(iso).getDate(), deco: isT ? 'underline' : 'none',
        bg: drop ? '#000000' : sel ? '#FF9900' : iso < T ? '#CC99CC' : '#9999CC', color: drop ? '#FF9900' : '#000000',
        border: drop ? '#FF9900' : 'transparent', borderStyle: drop ? 'dashed' : 'solid',
        track: 'rgba(0,0,0,.3)', bar: drop ? '#FF9900' : '#000000', barW: `${Math.min(100, mins / 600 * 100)}%`,
        meta: drop ? (d.mode === 'add' ? 'Add here' : 'Move here') : (l.length ? `${done}/${l.length} · ${this.dur(mins)}` : '—') + (ac ? ` +${ac}` : ''),
        go: () => this.setState({ day: iso, edit: null, composer: null }),
      };
    });

    const nowM = now.getHours() * 60 + now.getMinutes(), nDone = items.filter(i => i.done).length;
    const followDef = (this.props.followDefault ?? 'following move') === 'following move';
    const dropBack = d?.moved && d.mode === 'reorder' && d.overProj;
    const gOn = !!((adding && !d.over) || xp), gh = gOn ? Math.max(28, d.task.dur * ppm - 3) : 0;
    const comp = st.composer, ed = this.editVals(sched);
    return {
      ...this.spanVals(), ...this.wkVals(), blocks, ticks, week, tlHeight: Y(hi), projects: st.phone ? projList.map(p => ({ ...p, tasks: (p.tasks || []).map(t => ({ ...t, h: 44 })) })) : projList, tlRef: this.tlRef, projRef: this.projRef, stripRef: this.stripRef, compRef: this.compRef,
      projOptions: projects.map(p => ({ id: p.id, name: p.name })),
      miniRef: this.miniRef, miniStripRef: this.miniStripRef, tlScrollRef: this.tlScrollRef, showMini: wide && !!st.mini, headDisplay: wide && st.mini ? 'none' : 'flex', expandHead: () => this.setMini(false), collapseHead: () => this.setMini(true), rowWrap: wide ? 'nowrap' : 'wrap', tlFlex: wide ? '1 1 0' : '2 1 380px', rootH: wide ? '100vh' : 'auto', rootPad: wide ? '20px' : '20px 20px 120px', rootOverflow: wide ? 'hidden' : 'visible', rowAlign: wide ? 'stretch' : 'flex-start', tlOverflow: wide ? 'auto' : 'visible',
      projPos: 'static', projMaxH: 'none', projMaxW: wide ? '70vw' : 'none', projW: wide ? `min(${st.projW}px, calc(100% - 420px))` : '100%', projFlex: wide ? 'none' : '1 1 100%', rowGap: wide ? '0' : '28px', wide,
      ...(() => { const ph = !!st.phone, sh = ph && !!st.sheet, sat = 'max(8px, env(safe-area-inset-top))';
        const base = { phone: ph, railDisplay: ph ? 'none' : 'flex', elbowDisplay: ph ? 'none' : 'block', bodyPad: ph ? '0' : '26px 0 0 34px', showHandle: wide && !ph, ta: ph ? 'pan-y' : 'none', rowH: ph ? 44 : 30, addLh: ph ? 38 : 24, searchH: ph ? 40 : 34, projHeadH: ph ? 32 : 26, projTop: '16px', projBottom: 'auto', projZ: 'auto', projDisplay: 'flex', projPadIn: '6px', projRad: '8px', projShadow: 'none', phStripRef: this.phStripRef, moreOn: false, menuBtnH: ph ? 44 : 32, menuBtnR: ph ? 22 : 16, swS: ph ? 32 : 20, swGap: ph ? 8 : 4 };
        if (!ph) return base;
        const shut = fn => () => { this.setState({ more: false }); fn(); };
        const scrollSheet = due => setTimeout(() => { const el = this.projRef.current, s = el?.querySelector('[data-ph-search]'); if (el) el.scrollTop = due || !s ? 0 : Math.max(0, s.offsetTop - 14); }, 0);
        return { ...base, showMini: false, headDisplay: 'none', rootH: '100dvh', rootPad: sat + ' 10px 0', projPos: 'fixed', projTop: 'calc(' + sat + ' + 106px)', projBottom: 'calc(54px + max(10px, env(safe-area-inset-bottom)))', projZ: 60, projDisplay: sh ? 'flex' : 'none', projW: '100%', projMaxW: 'none', projFlex: 'none', projPadIn: '14px 12px 24px', projRad: '0 22px 0 0', projShadow: '0 -2px 0 #9999CC',
          phTitle: this.parse(D).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
          moreOn: !!st.more, toggleMore: () => this.setState({ more: !this.state.more }),
          toggleSheet: () => { const o = !this.state.sheet; this.setState({ sheet: o, composer: null }); if (o) scrollSheet(false); },
          sheetBtnLabel: sh ? 'Close' : 'Projects', sheetBtnBg: sh ? '#FFCC99' : '#9999CC', phUnsched: unsched + ' unsched', dueLabel: 'Due ' + tray.length,
          openDue: () => { this.setState({ sheet: true, composer: null }); scrollSheet(true); },
          addTask: () => { const L = this.dayList(D), ls = this.layout(L), nowR = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15; let S = D === T ? Math.max(lo, nowR) : (L.length ? this.endOf(L) : 540);
            L.forEach((x, i) => { if (ls[i] <= S && ls[i] + x.dur > S) S = ls[i] + x.dur; }); let ns = Infinity; L.forEach((x, i) => { if (ls[i] >= S) ns = Math.min(ns, ls[i]); });
            this.setView?.('day'); this.setState({ sheet: false, more: false, composer: { S, room: ns - S, project: this.state.composer?.project ?? projects[0]?.id } }, () => { const sc = this.tlScrollRef.current; if (sc && this._map?.y) sc.scrollTop = Math.max(0, this._map.y(S) - 60); }); },
          phPrev: shut(() => this.setState({ day: this.shift(D, -7), edit: null })), phNext: shut(() => this.setState({ day: this.shift(D, 7), edit: null })), phAuto: shut(() => this.openAuto('all')), phLog: shut(() => this.setState({ log: true, edit: null, composer: null })), phHide: shut(() => this.commit({ hideDone: !hideDone })) }; })(),
      handleBg: st.resizing ? '#FF9900' : '#333333',
      resetResize: () => { this.setState({ projW: 320 }); try { localStorage.setItem('tf-v2-projw', '320'); } catch (e) {} },
      startResize: e => {
        e.preventDefault(); const x0 = e.clientX, w0 = this.state.projW;
        const mv = ev => this.setState({ projW: Math.round(Math.max(220, Math.min(window.innerWidth * 0.7, w0 + ev.clientX - x0))) });
        const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); document.body.style.cursor = ''; document.body.style.userSelect = ''; this.setState({ resizing: false }); try { localStorage.setItem('tf-v2-projw', String(this.state.projW)); } catch (e) {} };
        document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none'; this.setState({ resizing: true });
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
      },
      projBorder: dropBack ? '#FF9900' : d?.moved && d.mode === 'reorder' ? '#555577' : 'transparent', projBg: dropBack ? '#1A1A1A' : st.phone ? '#000000' : 'transparent',
      ...(() => { const nm = new Set(this.missedList().map(m => m.task)).size, k = unsched + nm; return { backlogLabel: `${unsched} unscheduled${nm ? ` · ${nm} missed` : ''}`, hasAutoLink: k > 0, autoRailLabel: k ? `Auto-sched · ${k}` : 'Auto-sched' }; })(),
      openAuto: () => this.openAuto('all'),
      ghosts: gList.map(x => { const c = this.pc(x.project).bg; return { top: Y(x.start) + 1, h: Math.max(24, Y(x.start + x.dur) - Y(x.start) - 3), c, bg: c + '26', title: x.title, meta: `${this.fmt(x.start)}–${this.fmt(x.start + x.dur)} · ${this.dur(x.dur)}${x.reflow ? ' · reflow' : ''}` }; }),
      ...this.autoVals(),
      q: st.q || '', hasQ: !!ql, noMatches: !!ql && !projList.length,
      setQ: e => this.setState({ q: e.target.value }), clearQ: () => this.setState({ q: '' }), qKey: e => { if (e.key === 'Escape') { this.setState({ q: '' }); e.target.blur(); } },
      hasTray: tray.length > 0, trayCount: tray.length,
      tray: tray.map(({ t, tag, tone: tn }) => ({ ...card(t, '', true), title: `${t.title} · ${st.projects.find(p => p.id === t.project)?.name ?? ''}${tag ? ` · ${tag}` : ''}`, markDone: e => { e.stopPropagation(); this.doneFx(e.currentTarget.parentElement, true); this.toggleTask(t.id); }, doneTitle: `Done ${(this.rel(D) ?? this.short(D)).toLowerCase()}`, h: Math.max(46, t.dur * ppm - 3), align: 'flex-start', pad: '6px 8px', dur: this.dur(t.dur), tag, tagText: tn === 'plain' ? '#9999CC' : tone[tn][0], hasSkip: !!t.repeat, skipLabel: D === T ? 'Skip today' : 'Skip', skip: e => { e.stopPropagation(); this.skipDay(t.id); }, skipColor: this.state.hov === 'tray-' + t.id ? '#9999CC' : 'transparent', skipBorder: 'transparent', enter: () => { if (!this.state.drag && this.state.hov !== 'tray-' + t.id) this.setState({ hov: 'tray-' + t.id }); }, leave: () => { if (this.state.hov === 'tray-' + t.id) this.setState({ hov: null }); } })),
      newProjectKey: e => { if (e.key === 'Escape') { e.target.textContent = ''; return e.target.blur(); } if (e.key !== 'Enter') return; e.preventDefault(); if (!e.target.textContent.trim()) return; const name = e.target.textContent.trim(); e.target.textContent = ''; this.commit({ projects: [...projects, { id: this.uid('p'), name, color: projects.length % (this.PAL.length - 1) }] }); },
      hasGhost: gOn, ghostX: gOn ? d.x - d.offX : 0, ghostY: gOn ? d.y - d.offY : 0,
      ghostW: gOn ? d.w : 0, ghostH: gh, ghostAlign: gh < 40 ? 'center' : 'flex-start', ghostPad: gh < 40 ? '0 8px' : '7px 8px',
      ghostBg: gOn ? this.pc(xp ? xp.xproj : d.task.project).bg : '#111111', ghostTitle: gOn ? d.task.title : '', ghostLw: gOn && d.task.repeat ? '6px' : '1.5px', ghostPl: gOn && d.task.repeat ? '8px' : '12.5px', ghostDur: gOn ? (xp ? `→ ${pName[xp.xproj] ?? ''}` : this.dur(d.task.dur)) : '',
      stardate: (() => { const x = this.parse(D); return x.getFullYear() + '.' + String(Math.round((x - new Date(x.getFullYear(), 0, 0)) / 864e5)).padStart(3, '0'); })(), dayTitle: this.parse(D).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }),
      ...(() => { const ks = st.view === 'span' ? [] : this.kickList(D), names = [...new Set(ks.map(x => x.w.name))]; return { kickOn: ks.length > 0, kickLabel: `Kick ${ks.length} out → ${names.length === 1 && names[0] !== 'usual time' ? names[0] : 'usual times'}`, kickTip: `Move ${ks.length} routine${ks.length === 1 ? '' : 's'} that drifted into another window back to their usual time: ${ks.map(x => x.it.title).join(', ')}`, kickOut: () => this.kickOut(D) }; })(),
      ...(() => { const dl = this.dayList(D), r = dl.reduce((a, i) => a + (i.repeat ? i.dur : 0), 0), tot = dl.reduce((a, i) => a + i.dur, 0), pc = tot ? Math.round(r * 100 / tot) : 0; return { routineLabel: this.dur(r) + ' · ' + pc + '%', progressLabel: this.dur(tot - r), routinePct: pc }; })(),
      ...(() => { const m = st.menu, mp = m && projects.find(x => x.id === m.id); const close = () => this.setState({ menu: null }); const upd = fn => { this.commit({ menu: null, projects: this.state.projects.map(x => x.id === m.id ? fn(x) : x) }); };
        return { hasMenu: !!mp, ...(st.phone ? { menuL: '0', menuT: 'auto', menuR: '0', menuB: '0', menuW: 'auto', menuScrim: 'rgba(0,0,0,.6)' } : { menuL: (m?.x ?? 0) + 'px', menuT: (m?.y ?? 0) + 'px', menuR: 'auto', menuB: 'auto', menuW: '200px', menuScrim: 'transparent' }), menuName: mp?.name ?? '', menuDeadline: mp?.deadline ?? '', menuWins: mp ? this.acfg.wins.map(w => { const on = this.projWin(mp).includes(w.id); return { name: w.name, tip: `${[1, 2, 3, 4, 5, 6, 0].filter(k => w.days.includes(k)).map(k => this.WD[k]).join(' ')} · ${this.fmt(w.s)}–${this.fmt(w.e)}`, bg: on ? '#99CCFF' : '#111111', color: on ? '#000000' : '#99CCFF', border: on ? '#99CCFF' : '#555577', pick: () => this.toggleWin(m.id, w.id) }; }) : [], menuSetDeadline: e => { const v = e.target.value || null; this.commit({ projects: this.state.projects.map(x => x.id === m.id ? { ...x, deadline: v } : x) }); }, closeMenu: e => { e?.preventDefault?.(); close(); },
          menuRename: () => this.setState({ menu: null, renaming: m.id }), menuImport: () => this.setState({ menu: null, importFor: m.id, importText: '' }), menuFocusLabel: st.focus === m?.id ? 'Show all projects' : 'Show only this in timeline', menuToggleFocus: () => this.setFocus(this.state.focus === m.id ? null : m.id), menuCollapseLabel: mp?.collapsed ? 'Expand' : 'Collapse',
          menuToggleCollapse: () => { const id = m.id; close(); this.animToggle(id); },
          menuDoneLabel: mp?.done ? 'Reopen project' : 'Mark complete', menuToggleDone: () => upd(x => ({ ...x, done: !x.done })),
          menuDelete: () => { close(); this.deleteProject(m.id); },
          menuColors: this.PAL.map((c, i) => ({ bg: c[0], ring: (mp?.color ?? this.PAL.length - 1) % this.PAL.length === i ? '#FFFFFF' : 'transparent', pick: () => upd(x => ({ ...x, color: i })) })) }; })(),
      endRename: () => this.setState({ renaming: null }),
      ...(() => { const pid = st.importFor, ip = pid && projects.find(x => x.id === pid); const lines = []; (st.importText ?? '').split('\n').forEach(raw => { const tx = raw.trim(); if (!tx) return; const cont = /^(\s+|\|)/.test(raw) || /^(>|-\s)/.test(tx); if (cont && lines.length) { const n = tx.replace(/^(\||>|-\s)\s*/, ''); const L = lines[lines.length - 1]; L.notes = L.notes ? L.notes + '\n' + n : n; return; } const m = tx.match(/\s\|(\s|$)/), k = m ? m.index : -1; lines.push({ line: k < 0 ? tx : tx.slice(0, k), notes: k < 0 ? '' : tx.slice(k + m[0].length).replace(/\\n/g, '\n').trim() }); });
        const close = () => this.setState({ importFor: null, importText: '' });
        const go = () => { if (!lines.length || !ip) return;
          let tasks = [...this.state.tasks], days = { ...this.state.days };
          lines.forEach(({ line: l, notes }) => { notes = notes.trim(); const { title, dur, date, time } = this.parseSched(l), t = this.newTask(title, dur, pid); if (notes) t.notes = notes; tasks.push(t);
            if (date == null && time == null) return;
            const D = date ?? this.todayIso(), list = this.dayList(D, { ...this.state, tasks, days }), inst = { id: this.uid('i'), task: t.id, gap: 0, done: false, dur };
            days[D] = this.strip(this.insertAt(list, inst, time ?? (list.length ? this.endOf(list) : 540))); });
          this.commit({ tasks, days }); close(); };
        return { hasImport: !!ip, importName: ip?.name ?? '', importText: st.importText ?? '', importRef: this.importRef, setImportText: e => this.setState({ importText: e.target.value }),
          importHint: (lines.length ? `${lines.length} task${lines.length > 1 ? 's' : ''} · ` : '') + 'Optional: 45m · tomorrow / Fri / 12 Oct · 14:30 / 2pm · | notes', importOpacity: lines.length ? 1 : 0.5,
          closeImport: close, doImport: go, copyLabel: st.copied ? 'Copied ✓' : 'Copy LLM format',
          copyFormat: () => { const txt = this.importSpec(ip?.name); const done = () => { this.setState({ copied: true }); clearTimeout(this._cpT); this._cpT = setTimeout(() => this.setState({ copied: false }), 1600); };
            (navigator.clipboard?.writeText(txt) ?? Promise.reject()).then(done, () => { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); done(); }); }, importKey: e => { if (e.key === 'Escape') close(); else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } } }; })(),
      hasRel: !!this.rel(D), relLabel: this.rel(D) ?? '', colTitle: this.rel(D) ?? this.parse(D).toLocaleDateString('en-GB', { weekday: 'long' }),
      doneLabel: `${nDone}/${items.length} done`,
      readouts: this.props.readouts === false ? [] : (() => { const p2 = n => String(n).padStart(2, '0'), bk = this.dayList(D).reduce((a, i) => a + i.dur, 0); return [
        { label: 'Open', num: p2(items.length - nDone), bg: '#CC99CC', tip: 'Tasks left today' },
        { label: 'Done', num: p2(nDone), bg: '#FF9900', tip: 'Tasks finished today' },
        { label: 'Booked h', num: p2(Math.round(bk / 60)), bg: '#9999CC', tip: `${bk} min booked today` },
        { label: 'Unsched', num: p2(unsched), bg: '#FF9966', tip: 'Tasks not on any day yet' }]; })(),
      spanLabel: starts.length ? `${this.fmt(starts[0])}–${this.fmt(end)}` : 'empty',
      hideLabel: hideDone ? 'Done hidden' : 'Hide done', hideBg: hideDone ? '#FFCC99' : '#CC6666', hideColor: '#000000',
      toggleHide: () => this.commit({ hideDone: !hideDone }),
      hasDoneProj: nDoneProj > 0, doneProjLabel: st.showDoneProj ? 'Hide completed' : `Show completed (${nDoneProj})`,
      toggleDoneProj: () => this.commit({ showDoneProj: !st.showDoneProj }),
      prevWeek: () => this.setState({ day: this.shift(D, -7), edit: null }), nextWeek: () => this.setState({ day: this.shift(D, 7), edit: null }),
      goToday: () => this.setState({ day: T, edit: null }),
      dragHint: followDef ? 'shift it + everything after' : 'shift it alone',
      altHint: followDef ? 'shift it alone' : 'shift it + everything after',
      landOn: this._land.on, landTop: this._land.top, landH: this._land.h, landStart: this._land.start, landEnd: this._land.end,
      nowOn: D === T && nowM >= lo && nowM <= hi, nowTop: (this._nowTop = D === T && nowM >= lo && nowM <= hi ? Y(nowM) : null, Y(nowM)), nowLabel: this.fmt(nowM),
      nowLineC: !d && this.state.hov && blocks.some(b => b.id === this.state.hov && b._s <= nowM && nowM < b._e) ? 'rgba(153,204,255,0)' : '#99CCFF',
      stop: e => e.stopPropagation(),
      ...(() => { const fp = projects.find(p => p.id === st.focus); return { focusOn: !!fp, focusName: fp?.name ?? '', focusC: fp ? this.pc(fp.id).bg : '#FFCC99', clearFocus: () => this.setFocus(null) }; })(),
      phInput: e => { const el = e.currentTarget; if (!el.textContent.trim() && el.innerHTML !== '') el.innerHTML = ''; },
      tlClick: e => {
        if (e.target !== e.currentTarget || this.state.drag || Date.now() - (this._dragEnd ?? 0) < 400) return;
        const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
        const tm = this._map.inv(y), L = this.dayList(D), ls = this.layout(L);
        let pe = lo, ns = Infinity;
        L.forEach((x, i) => { const s = ls[i], e2 = s + x.dur; if (e2 <= tm) pe = Math.max(pe, e2); if (s >= tm) ns = Math.min(ns, s); });
        const S = Math.max(pe, lo + Math.floor((tm - lo) / 15) * 15), room = ns - S;
        this.setState({ composer: { S, room, project: this.state.composer?.project ?? projects[0]?.id } });
      },
      hasComposer: !!comp, compTop: comp ? Y(comp.S) : 0, compTime: comp ? this.fmt(comp.S) : '', compProject: comp?.project ?? '',
      compProjectChange: e => this.setState({ composer: { ...this.state.composer, project: e.target.value } }),
      closeComposer: () => this.setState({ composer: null }),
      compKey: e => {
        if (e.key === 'Escape') return this.setState({ composer: null });
        if (e.key !== 'Enter' || !e.target.value.trim()) return;
        const c = this.state.composer, raw = e.target.value.trim(), pe = this.parseEntry(raw), title = pe.title;
        const explicit = pe.title.length < raw.length, dur = !explicit && c.room >= 5 && c.room < pe.dur ? c.room : pe.dur;
        const t = this.newTask(title, dur, c.project ?? projects[0]?.id);
        const list = this.insertAt(this.dayList(D), { id: this.uid('i'), task: t.id, gap: 0, done: false, dur }, c.S);
        this.commit({ tasks: [...this.state.tasks, t], days: { ...this.state.days, [D]: this.strip(list) }, composer: null });
      },
      hasEdit: !!ed, ed: ed ?? {}, edW: wide && !st.phone ? '380px' : '100%',
      ...this.logVals(pName),
      closeEdit: () => this.setState({ edit: null }),
    };
  }

  // Another device saved: take the server's copy. Undo history is dropped because its snapshots are whole-state
  // and would silently wipe the other device's change.
  adoptRemote() { this._undo = []; this._redo = []; this.setState({ ...this.load(), autoCfg: store.autoCfg() }); }
  // True while something is being dragged; the store waits rather than swap the lists under a drag.
  busy() { const s = this.state; return !!(s.drag || s.projDrag || s.spanDrag || s.wkDrag); }
}
