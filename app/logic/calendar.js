// The Outlook calendar in the logic class: its events on the day's list, what may and may not be done to them, the sheet
// for one event and the panel for all of them. The rules are in lib/calendar.js; the events themselves are read by the
// server (tools/outlook-calendar.mjs) and arrive as state.calendar. Outlook is never written to.
//
// An event shows in dayList() in one of two ways, both with `ev` set to the event's id and pinned to its time:
//   an item of the list that was linked to it   (its own id and task, the event's time and length)
//   the event itself                            (id and task 'c-' + event id, project 'cal'); dayplan.strip() never stores these
import * as cal from '../lib/dates.js';
import * as dayplan from '../lib/dayplan.js';
import * as oc from '../lib/calendar.js';
import { store } from '../store.js';
const SKY = { bg: '#99CCFF', border: '#99CCFF' };

export const Calendar = Base => class Calendar extends Base {
  calRules(st = this.state) { return { ...oc.NONE, ...(st.cal || {}) }; }
  setRules(fn) { const c = this.calRules(); this.commit({ cal: { ...c, ...fn(c) } }); }
  evById(id) { return this.state.calendar?.events.find(e => e.id === id) ?? null; }
  evTitle(e, c = this.calRules()) { return oc.lookup(c.names, e) ?? oc.tidy(e.title); }
  pc(pid) { return pid === 'cal' ? SKY : super.pc(pid); }
  // Items a meeting can stand for: repeating ones of open projects. `at` is when each usually starts.
  calTasks(st, D) {
    const open = new Set(st.projects.filter(p => !p.done).map(p => p.id));
    return st.tasks.filter(t => t.repeat && !t.archived && open.has(t.project)).map(t => ({ id: t.id, title: t.title, at: this.homeOf(t.id, st), falls: D ? cal.occurs(t.repeat, D) : d => cal.occurs(t.repeat, d) }));
  }
  // The day as Outlook has it, or null where it has nothing to say (switched off, or a day that was never read).
  calDay(D, st = this.state) {
    const c = this.calRules(st), doc = st.calendar; if (!c.on || !doc || D < doc.from || D > doc.to) return null;
    const ids = new Set(Object.values(c.links).filter(Array.isArray).flat()), skip = st.skips[D] ?? [];
    const day = oc.sortDay(doc.events, D, c, ids.size ? this.calTasks(st, D).filter(t => ids.has(t.id)) : []);
    skip.forEach(id => day.linked.delete(id)); // "Skip today" on the item counts for its meeting too
    day.off = !!day.out && !c.work[D];
    return day;
  }
  dayList(D, st = this.state) {
    let list = super.dayList(D, st); const day = this.calDay(D, st); if (!day) return list;
    const tm = Object.fromEntries(st.tasks.map(t => [t.id, t])), c = this.calRules(st), linkedIds = new Set(Object.values(c.links).filter(Array.isArray).flat());
    const drop = f => list.filter(f).forEach(i => (list = dayplan.removeKeep(list, i.id)));
    // Away: work routines are hidden. Meetings stay, so that he can see what to move or decline.
    const works = pid => { const p = st.projects.find(x => x.id === pid); return !!p && this.projWin(p).includes('work'); };
    for (const [id, e] of day.linked) {
      const t = tm[id], had = list.filter(i => i.task === id), keep = had.find(i => i.done) ?? had[0];
      drop(i => i.task === id);
      list = dayplan.place(list, { id: keep?.id ?? `v-${id}-${D}`, task: id, gap: 0, done: !!keep?.done, pin: true, at: e.start, dur: e.dur, ownDur: t.dur, block: false, title: c.names[e.id] ?? t.title, project: t.project, repeat: t.repeat, ev: e.id }, e.start);
    }
    drop(i => !i.done && day.absent.includes(i.task));
    if (day.off) drop(i => !i.done && i.repeat && !linkedIds.has(i.task) && works(tm[i.task].project));
    for (const e of day.own) list = dayplan.place(list, { id: 'c-' + e.id, task: 'c-' + e.id, gap: 0, done: !!c.done[e.id], pin: true, at: e.start, dur: e.dur, block: false, title: this.evTitle(e, c), project: 'cal', repeat: null, ev: e.id }, e.start);
    return list;
  }
  // Events shown as an outline: they are on the calendar but take no time.
  faintEvents(D) { return this.calDay(D)?.faint ?? []; }

  // ---- Outlook owns the time; everything else about an event works as for any item
  isEv(instId, D) { return !!this.dayList(D).find(i => i.id === instId)?.ev; }
  toggleDone(instId, D = this.state.day) {
    if (!String(instId).startsWith('c-')) return super.toggleDone(instId, D);
    const id = instId.slice(2); this.setRules(c => { const { [id]: was, ...done } = c.done; return { done: was ? done : { ...done, [id]: true } }; });
  }
  togglePin(instId, D = this.state.day) { if (!this.isEv(instId, D)) super.togglePin(instId, D); }
  setInstStart(instId, S, D = this.state.day) { if (!this.isEv(instId, D)) super.setInstStart(instId, S, D); }
  moveToEnd(instId, D = this.state.day) { if (!this.isEv(instId, D)) super.moveToEnd(instId, D); }
  movePatch(instId, fromD, toD, S) { return this.isEv(instId, fromD) ? null : super.movePatch(instId, fromD, toD, S); }
  unschedule(instId, D = this.state.day) { if (!this.isEv(instId, D)) super.unschedule(instId, D); }
  kickList(D) { return super.kickList(D).filter(x => !x.it.ev); }

  // ---- decisions. every: for all events of that name, else just this one
  put(map, e, every, v) {
    const keys = every ? oc.keysOf(e) : [e.id], out = { ...map };
    if (every) delete out[e.id];
    keys.forEach(k => { if (v == null || v === '') delete out[k]; else out[k] = v; });
    return out;
  }
  showEvent(e, as, every) { this.setRules(c => ({ links: this.put(c.links, e, every, as) })); }
  linkEvent(e, taskId, on = true) {
    this.setRules(c => {
      const cur = keysOfLink(c, e), ids = on ? [...new Set([...cur, taskId])] : cur.filter(x => x !== taskId);
      return { links: this.put(c.links, e, true, ids.length ? ids : null) };
    });
  }
  // A one-off that counted as one of your items and gets a title of its own is something else this time.
  nameEvent(e, text, every) {
    const name = text.trim() === oc.tidy(e.title) ? '' : text.trim();
    this.setRules(c => ({ names: this.put(c.names, e, every, name), ...(name && !every && !e.series && Array.isArray(oc.lookup(c.links, e)) ? { links: { ...c.links, [e.id]: 'busy' } } : {}) }));
  }
  calSuggest() {
    const st = this.state, c = this.calRules(), doc = st.calendar; if (!c.on || !doc) return [];
    const k = [doc, st.cal, st.tasks, st.projects]; if (this._sug && k.every((x, i) => x === this._sug.k[i])) return this._sug.v;
    const v = oc.suggest(doc.events, c, this.calTasks(st), doc.me); this._sug = { k, v }; return v;
  }

  // ---- what the screen shows
  // A tap on an outline, which is not draggable: a press that moves on is a scroll.
  tapEvent(e, id) {
    if (e.button != null && e.button !== 0) return; e.stopPropagation(); const x = e.clientX, y = e.clientY;
    const off = () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', off); }, up = ev => { off(); if (Math.hypot(ev.clientX - x, ev.clientY - y) < 8) this.openEvent(id); };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', off);
  }
  openEvent(id) { this.setState({ event: { id, title: null, every: null, q: null }, edit: null, composer: null, hov: null }); }
  closeEvent() {
    const x = this.state.event; if (!x) return; const e = this.evById(x.id); this.setState({ event: null });
    if (e && x.title != null) this.nameEvent(e, x.title, !!x.every);
  }
  calVals() {
    const st = this.state, c = this.calRules(), doc = st.calendar, D = st.day, n = this.calSuggest().length, day = this.calDay(D), open = () => this.setState({ calPanel: true, more: false, edit: null, doneLog: false });
    return {
      calRailLabel: n ? `Outlook · ${n}` : 'Outlook', calRailNum: n || (c.on ? 'On' : 'Off'), openCal: open, calTip: n ? `${n} meeting${n === 1 ? '' : 's'} to match with your items` : 'Your Outlook calendar on the timeline',
      outOn: !!day?.out && st.view !== 'log' && st.view !== 'span' && st.view !== 'week' && st.view !== 'wweek', outLabel: day?.out ? this.evTitle(day.out, c) : '', outNote: day?.off ? 'Work routines hidden' : 'Work routines shown', outBtn: day?.off ? 'Show them' : 'Hide them',
      toggleOut: () => this.setRules(r => { const { [D]: was, ...work } = r.work; return { work: was ? work : { ...work, [D]: true } }; }),
      ...this.calPanelVals(c, doc), ...this.eventVals(c),
    };
  }
  calPanelVals(c, doc) {
    const st = this.state; if (!st.calPanel) return { hasCalPanel: false };
    const tm = Object.fromEntries(st.tasks.map(t => [t.id, t])), day = e => cal.parse(e.day).toLocaleDateString('en-GB', { weekday: 'short' }), busy = !!st.calSync || !!doc?.running;
    const sug = this.calSuggest(), seen = new Set(), rules = [];
    for (const e of [...(doc?.events ?? [])].reverse()) {
      const k = oc.titleKey(e), v = c.links[k], name = c.names[k]; if (seen.has(k) || (v == null && !name)) continue; seen.add(k);
      rules.push({ title: oc.tidy(e.title), now: [Array.isArray(v) ? v.map(id => tm[id]?.title ?? '(deleted)').join(', ') : v === 'busy' ? (name ? '' : 'On its own') : v === 'faint' ? 'Faint' : v === 'hide' ? 'Hidden' : '', name ? `“${name}”` : ''].filter(Boolean).join(' · '),
        open: () => { this.setState({ calPanel: false }); this.openEvent(e.id); }, undo: () => this.setRules(r => ({ links: this.put(r.links, e, true, null), names: this.put(r.names, e, true, null) })) });
    }
    const linkAll = l => this.setRules(r => ({ links: l.reduce((m, s) => this.put(m, s.event, true, [s.task]), r.links) }));
    const at = doc?.at ? new Date(doc.at) : null, when = at ? `${cal.iso(at) === cal.todayIso() ? '' : cal.short(cal.iso(at)) + ' '}${cal.fmt(at.getHours() * 60 + at.getMinutes())}` : '';
    const seg = on => ({ bg: on ? '#FF9900' : '#111111', color: on ? '#000000' : '#FF9900' });
    return {
      hasCalPanel: true, closeCal: () => this.setState({ calPanel: false }), calOn: c.on, calIsOff: !c.on, calOnSeg: seg(c.on), calOffSeg: seg(!c.on),
      turnCalOn: () => { if (!c.on) this.setRules(() => ({ on: true })); if (!doc?.at) this.syncCal(); }, turnCalOff: () => c.on && this.setRules(() => ({ on: false })),
      calStatus: busy ? 'Reading Outlook · up to a minute' : st.calError || doc?.error ? `Last try failed: ${st.calError || doc.error}` : when ? `Read ${when} · every 30 min while this app runs` : 'Not read yet', calStatusC: !busy && (st.calError || doc?.error) ? '#CC6666' : '#9999CC',
      syncCal: () => !busy && this.syncCal(), calSyncOp: busy ? .5 : 1,
      hasSug: sug.length > 0, sugHead: `${sug.length} look${sug.length === 1 ? 's' : ''} like something you already have`, linkAll: () => linkAll(sug),
      sugs: sug.map(s => ({ out: oc.tidy(s.event.title), mine: tm[s.task]?.title ?? '', swatch: this.pc(tm[s.task]?.project).bg, when: `${day(s.event)} ${cal.fmt(s.event.start)}`, yes: () => linkAll([s]), no: () => this.showEvent(s.event, 'busy', true) })),
      hasRules: rules.length > 0, calRulesList: rules, calBtnH: st.phone ? 36 : 28,
    };
  }
  syncCal() { this.setState({ calSync: true, calError: null }); store.syncCalendar().then(() => this.setState({ calSync: false }), e => this.setState({ calSync: false, calError: String(e?.message || e) })); }
  eventVals(c) {
    const st = this.state, x = st.event, e = x && this.evById(x.id); if (!e) return { hasEvent: false };
    const set = p => this.setState({ event: { ...this.state.event, ...p } }), orig = oc.tidy(e.title), ids = keysOfLink(c, e), inst = this.dayList(e.day).find(i => i.ev === e.id), t = inst && st.tasks.find(y => y.id === inst.task), tm = Object.fromEntries(st.tasks.map(y => [y.id, y]));
    // Once for a hold put in by hand, always for a repeating meeting, unless said otherwise.
    const every = x.every ?? !!(e.series && !t), shown = e.series && t ? 'busy' : inst ? 'busy' : this.faintEvents(e.day).some(f => f.id === e.id) ? 'faint' : 'hide';
    const chip = (label, on, go, color = '#99CCFF') => ({ label, go, bg: on ? color : '#111111', color: on ? '#000000' : color, border: on ? color : '#555577' }), seg = on => ({ bg: on ? '#FF9900' : '#111111', color: on ? '#000000' : '#FF9900' });
    const q = (x.q ?? '').trim().toLowerCase(), found = x.q == null ? [] : this.calTasks(st).filter(y => !ids.includes(y.id) && (!q || y.title.toLowerCase().includes(q))).sort((a, b) => Math.abs((a.at ?? 9999) - e.start) - Math.abs((b.at ?? 9999) - e.start));
    return {
      hasEvent: true, closeEvent: () => this.closeEvent(), evHead: t ? t.title : orig, evHeadC: t ? this.pc(t.project).bg : '#99CCFF',
      evWhen: `${cal.parse(e.day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · ${cal.fmt(e.start)}–${cal.fmt(e.start + e.dur)}`, evInfo: [`“${orig}” in Outlook`, e.place, e.who?.join(', ')].filter(Boolean).join(' · '),
      evTitle: x.title ?? inst?.title ?? this.evTitle(e, c), setEvTitle: ev => set({ title: ev.target.value, every }), evKey: ev => { if (ev.key === 'Enter') { ev.preventDefault(); this.closeEvent(); } },
      evScope: !t, evOne: seg(!every), evEvery: seg(every), evEveryLabel: `Every “${orig.length > 22 ? orig.slice(0, 21) + '…' : orig}”`, setOne: () => set({ every: false }), setEvery: () => set({ every: true }),
      evShow: [['On the timeline', 'busy'], ['Faint', 'faint'], ['Hidden', 'hide']].map(([l, v]) => chip(l, !t && shown === v, () => { const pend = this.state.event?.title; this.showEvent(e, v, t ? false : every); if (v === 'hide' && pend == null) this.setState({ event: null }); })), evShowLabel: t ? 'Not that item this time? Show it as' : 'Show as',
      hasEvLinks: ids.length > 0, evLinks: ids.map(id => ({ title: tm[id]?.title ?? '(deleted)', bg: tm[id] ? this.pc(tm[id].project).bg : '#555577', undo: () => this.linkEvent(e, id, false) })),
      evPick: x.q != null, evNoPick: x.q == null, startPick: () => set({ q: '' }), evQ: x.q ?? '', setEvQ: ev => set({ q: ev.target.value }), evFound: found.map(y => ({ title: y.title, when: y.at == null ? '' : cal.fmt(y.at), bg: this.pc(tm[y.id].project).bg, go: () => { this.linkEvent(e, y.id); set({ q: null, title: null }); } })), evPickNote: e.series ? 'Outlook then decides its days and times.' : `Pick more than one if it depends on the day. “${orig}” counts as an item when they are within 90 minutes of each other.`,
      hasEvItem: !!t, openEvItem: () => { this.closeEvent(); this.setState({ day: e.day, edit: { task: t.id } }); },
      evCanTick: !!inst, evTick: () => { this.toggleDone(inst.id, e.day); }, evTickLabel: inst?.done ? 'Mark not done' : 'Mark done', evBtnH: st.phone ? 40 : 32,
    };
  }
};
const keysOfLink = (c, e) => { const v = oc.keysOf(e).map(k => c.links[k]).find(Array.isArray); return v ?? []; };
