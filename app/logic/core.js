// The bottom layer: fields and state, loading and saving, undo, start-up and teardown.
// commit(patch) is the setState for projects, tasks, days, skips and the log: it records an undo step and saves.
import { Logic } from '../runtime.js';
import { store } from '../store.js';
import * as cal from '../lib/dates.js';
import * as dayplan from '../lib/dayplan.js';
import { PALS } from '../lib/palette.js';
import * as logbook from '../lib/logbook.js';
const React = window.React;
const UNDO = ['projects', 'tasks', 'days', 'skips', 'log', 'logCodes', 'cal']; // what an undo step restores

export class Core extends Logic {
  LO = dayplan.LO; ANCHOR = dayplan.ANCHOR; LEAD = 14;
  WD = cal.WD;
  get PAL() { return (PALS[this.props.projectPalette] ?? PALS.soft).map(c => [c, c]); }
  importRef = React.createRef(); miniRef = React.createRef(); miniStripRef = React.createRef(); tlScrollRef = React.createRef(); tlRef = React.createRef(); projRef = React.createRef(); stripRef = React.createRef(); compRef = React.createRef();
  sy() { return window.scrollY + (this.state.wide ? this.tlScrollRef.current?.scrollTop ?? 0 : 0); }
  setMini(m) { this.setState({ mini: m }); try { localStorage.setItem('tf-v4-mini', m ? '1' : '0'); } catch (e) {} }
  uid(p) { return p + Math.random().toString(36).slice(2, 8); }
  pc(pid) { const p = this.state.projects.find(x => x.id === pid); const c = this.PAL[(p?.color ?? this.PAL.length - 1) % this.PAL.length]; return { bg: c[0], border: c[1] }; }
  get ppm() { return this.props.pxPerMin ?? 1.6; }
  get snap() { return Number(this.props.snap ?? 5); }
  timeMap(items) { return dayplan.timeMap(items, this.ppm, this.props.collapseDone ?? true); }
  seed() {
    const T = cal.todayIso();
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
    tm.k13.lastDone = cal.shift(T, -9); tm.k8.lastDone = cal.shift(T, -2);
    tm.k15.dueBy = cal.shift(T, 5); tm.k14.dueBy = cal.shift(T, 12);
    const plan = [['k0', 60], ['k1', 0], ['k2', 10], ['k3', 15], ['k4', 5], ['k5', 20], ['k6', 15], ['k7', 10], ['k8', 30]];
    const days = { [T]: plan.map(([task, gap], i) => ({ id: 'i' + i, task, gap, done: i < 2 })) };
    tm.k1.done = true; tm.k1.doneAt = T;
    [['k17', -1], ['k19', -1], ['k18', -3]].forEach(([k, n]) => Object.assign(tm[k], { done: true, doneAt: cal.shift(T, n) }));
    const log = [
      { id: 'l0', day: T, min: 545, code: '', text: 'Standup moves to 9:30 in January' },
      { id: 'l1', day: T, min: 620, code: 'A', text: 'Send the rate sheet to finance' },
      { id: 'l2', day: T, min: 665, code: 'Q', text: 'Who owns the staging key?', who: 'Dana' }];
    return { projects, tasks, days, skips: {}, hideDone: false, autoDel: 0, log, logCodes: [], cal: {} };
  }
  load() {
    try { const s = store.data(); if (s && Array.isArray(s.tasks)) { const T = cal.todayIso(); const days = Object.fromEntries(Object.entries(s.days ?? {}).map(([d, l]) => [d, dayplan.strip(l)])); const log = logbook.relink(s.log ?? [], { tasks: [], projects: [] }, { tasks: s.tasks, projects: s.projects ?? [] }); return { skips: {}, autoDel: 0, logCodes: [], cal: {}, ...s, log, days, projects: this.datedDone({ projects: s.projects ?? [], tasks: s.tasks, days }), tasks: s.tasks.map(t => t.done && !t.repeat && !t.doneAt ? { ...t, doneAt: T } : t) }; } } catch (e) {}
    return this.seed();
  }
  persist() {
    const { projects, tasks, days, skips, hideDone, showDoneProj, autoDel, log, logCodes, cal } = this.state;
    store.save({ projects, tasks, days, skips, hideDone, showDoneProj, autoDel, log, logCodes, cal });
  }
  commit(patch) {
    const K = UNDO, st = this.state;
    if (patch?.days) { const used = new Set(Object.values(patch.days).flat().map(i => i.task)), ts = patch.tasks ?? st.tasks; if (ts.some(t => t.block && !used.has(t.id))) patch = { ...patch, tasks: ts.filter(t => !t.block || used.has(t.id)) }; }
    // Deleting a task or project frees the log entries filed there.
    if (patch?.tasks || patch?.projects) { const log = patch.log ?? st.log, l = logbook.relink(log, st, { tasks: patch.tasks ?? st.tasks, projects: patch.projects ?? st.projects }); if (l !== log) patch = { ...patch, log: l }; }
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
    const st = this.state; to.push(Object.fromEntries(UNDO.map(k => [k, st[k]])));
    this.setState({ ...snap, drag: null, projDrag: null, edit: null, composer: null }, () => this.persist());
  }
  state = { ...this.load(), day: cal.todayIso(), drag: null, now: new Date(), wide: typeof window === 'undefined' || window.innerWidth >= 760 || window.innerWidth < 600, phone: typeof window !== 'undefined' && window.innerWidth < 600, sheet: false, more: false, panel: (() => { try { return localStorage.getItem('tf-v4-panel') === 'log' ? 'log' : 'projects'; } catch (e) { return 'projects'; } })(), projW: (() => { try { return +localStorage.getItem('tf-v2-projw') || 320; } catch (e) { return 320; } })(), panelShut: (() => { try { return localStorage.getItem('tf-v4-panel-shut') === '1'; } catch (e) { return false; } })(), resizing: false, edit: null, composer: null, doneLog: false, auto: null, autoCfg: store.autoCfg(), calendar: store.calendar() };
  componentDidMount() {
    this.syncPulse(); this.pinPrefAt();
    this._t = setInterval(() => this.setState({ now: new Date() }), 30000);
    setTimeout(() => { const sc = this.tlScrollRef.current; if (sc && this.state.wide && this._nowTop != null) sc.scrollTop = Math.max(0, this._nowTop - sc.clientHeight / 3); }, 50);
    this._rs = () => { const w = window.innerWidth; this.setState({ wide: w >= 760 || w < 600, phone: w < 600 }); };
    this._tmv = ev => { if (this._lpOn) ev.preventDefault(); }; window.addEventListener('touchmove', this._tmv, { passive: false });
    this._rs(); setTimeout(() => this._rs(), 0);
    this._quiet = Date.now() + 600; this._pS = [];
    try { const f = localStorage.getItem('tf-v4-focus'); if (f) this.setState({ focus: f }); } catch (e) {}
    try { if (localStorage.getItem('tf-v4-mini') === '1') this.setState({ mini: true }); { const v = localStorage.getItem('tf-v4-view'); if (['span', 'wweek', 'week', 'log'].includes(v)) this.setState({ view: v }); } const sz = localStorage.getItem('tf-v4-span-zoom'); if (sz) this.setState({ spanZoom: sz }); const sr = localStorage.getItem('tf-v4-span-routine'); if (sr != null) this.setState({ spanRoutine: sr === '1' }); } catch (e) {}
    this._mq = window.matchMedia('(min-width: 760px)'); this._mql = () => this._rs(); this._mq.addEventListener?.('change', this._mql);
    if (window.ResizeObserver) { this._vro = new ResizeObserver(() => { { const w = window.innerWidth; if ((w >= 760 || w < 600) !== this.state.wide || (w < 600) !== !!this.state.phone) this._rs(); } }); this._vro.observe(document.documentElement); }
    this._kd = e => {
      if (e.key === 'Escape') { this.closeEntry(); this.closeEvent(); return this.setState({ calPanel: false, edit: null, composer: null, doneLog: false, auto: null, logFile: null, logCodesOn: false, logPick: false, answer: null }); }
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
  focusComposer(n = 0) {
    const el = this.compRef.current;
    if (el) { el.focus({ preventScroll: true }); if (document.activeElement === el) return; }
    if (n < 10) requestAnimationFrame(() => this.focusComposer(n + 1));
  }
  // (The design had two of these and the later one silently replaced the earlier; merged so both clean-ups run.)
  componentWillUnmount() {
    clearInterval(this._t); this._pS?.forEach(([el, f]) => el.removeEventListener('scroll', f)); this._vro?.disconnect(); this._mq?.removeEventListener?.('change', this._mql); window.removeEventListener('resize', this._rs); window.removeEventListener('keydown', this._kd); this.endDrag();
    Object.values(this._snz || {}).forEach(clearTimeout);
  }
  // Another device saved: take the server's copy. Undo history is dropped because its snapshots are whole-state
  // and would silently wipe the other device's change.
  adoptRemote() { this._undo = []; this._redo = []; this.setState({ ...this.load(), autoCfg: store.autoCfg() }); }
  // True while something is being dragged; the store waits rather than swap the lists under a drag.
  busy() { const s = this.state; return !!(s.drag || s.projDrag || s.spanDrag || s.wkDrag); }
}
