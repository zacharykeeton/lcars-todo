// The auto-scheduler: its settings and time windows, the plan it proposes, applying it, and its panel's values.
import { store } from '../store.js';
import * as cal from '../lib/dates.js';
import * as dayplan from '../lib/dayplan.js';

// Defaults under the saved settings (state.autoCfg). Window times are minutes since midnight; days are Date.getDay().
export const AUTO_DEF = { from: 0, span: 5, cap: 240, buffer: 10, slack: 20, mode: 'even', missed: true, wins: [
  { id: 'work', name: 'Work', days: [1, 2, 3, 4, 5], s: 540, e: 1020 },
  { id: 'eve', name: 'Evenings', days: [1, 2, 3, 4, 5], s: 1140, e: 1260 },
  { id: 'wknd', name: 'Weekend', days: [0, 6], s: 600, e: 960 }] };

export const Auto = Base => class Auto extends Base {
  get acfg() { return { ...AUTO_DEF, ...(this.state.autoCfg || {}) }; }
  setAcfg(p) { const c = { ...(this.state.autoCfg || {}), ...p }; this.setState({ autoCfg: c }); store.saveAuto(c); }
  projWin(p) { return p.wins ?? (p.win ? [p.win] : [p.id === 'personal' ? 'eve' : 'work']); }
  toggleWin(pid, wid) { this.commit({ projects: this.state.projects.map(x => { if (x.id !== pid) return x; const cur = this.projWin(x), nx = cur.includes(wid) ? cur.filter(y => y !== wid) : [...cur, wid]; return nx.length ? { ...x, wins: nx, win: undefined } : x; }) }); }
  nowMin() { const n = this.state.now; return n.getHours() * 60 + n.getMinutes(); }
  openAuto(scope) { this.setState({ auto: { scope }, edit: null, doneLog: false, composer: null, menu: null }); }
  missedList() {
    const st = this.state, T = cal.todayIso(), nowM = this.nowMin(), tm = Object.fromEntries(st.tasks.map(t => [t.id, t])), done = new Set(st.projects.filter(p => p.done).map(p => p.id));
    const later = new Set(), out = [];
    Object.entries(st.days).forEach(([d, l]) => { if (d > T) l.forEach(i => later.add(i.task)); });
    const tl = this.dayList(T), ts = dayplan.layout(tl); tl.forEach((i, k) => { if (ts[k] + i.dur > nowM) later.add(i.task); });
    Object.keys(st.days).filter(d => d <= T).sort().forEach(d => {
      const l = d === T ? tl : this.dayList(d), s = d === T ? ts : dayplan.layout(l);
      l.forEach((i, k) => { const t = tm[i.task]; if (!t || t.block || t.repeat || t.done || i.done || done.has(t.project) || later.has(t.id)) return; if (d < T || s[k] + i.dur <= nowM) out.push({ date: d, inst: i.id, task: t.id }); });
    });
    return out;
  }
  autoPlan(over = {}) {
    const st = this.state, cfg = { ...this.acfg, ...(over.cfg || {}) }, scope = st.auto?.scope ?? 'all', T = cal.todayIso(), nowM = this.nowMin();
    const sched = this.schedIndex(), tm = Object.fromEntries(st.tasks.map(t => [t.id, t]));
    const inS = pid => scope === 'all' || pid === scope, projAll = st.projects.filter(p => !p.done);
    const missAll = over.only ? [] : this.missedList().filter(m => inS(tm[m.task].project)), rm = over.only ? (over.rm || []) : cfg.missed ? missAll : [], mIds = new Set(rm.map(m => m.task));
    const cand = p => st.tasks.filter(t => t.project === p.id && !t.block && !t.repeat && !t.done && !this.isArch(t, T) && (!sched[t.id]?.length || mIds.has(t.id)));
    const counts = {}; projAll.forEach(p => (counts[p.id] = cand(p).length));
    const wd = dt => cal.parse(dt).getDay(), d0 = cal.shift(T, cfg.from), dates = Array.from({ length: cfg.span }, (_, i) => cal.shift(d0, i));
    const queues = projAll.filter(p => over.only ? p.id === tm[over.only]?.project : inS(p.id)).map(p => { const ids = this.projWin(p), wl = cfg.wins.filter(w => ids.includes(w.id)); return { p, wins: wl.length ? wl : [cfg.wins[0]], q: over.only ? [tm[over.only]] : cand(p), n: 0, lastDay: null, lastEnd: 0, blocked: null }; });
    const rmIds = new Set(rm.map(m => m.inst)), busy = {}, load = {}, capOf = {}, wmin = {}, added = {};
    dates.forEach(dt => {
      const l = this.dayList(dt).filter(i => !rmIds.has(i.id)), s = dayplan.layout(l), ws = cfg.wins.filter(w => w.days.includes(wd(dt)));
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
        unfit.push({ t, p: Q.p, why: dl && dl < dates[0] ? `Deadline ${cal.short(dl)} passed` : !anyWin ? `No ${Q.wins.map(w => w.name).join(' / ')} days in range` : dl && dl < dates[dates.length - 1] ? `No room before ${cal.short(dl)}` : 'No room in range' });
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
    Object.entries(rmD).forEach(([d, ids]) => { let l = this.dayList(d, S()); ids.forEach(id => (l = dayplan.removeKeep(l, id))); days[d] = dayplan.strip(l); });
    plan.place.forEach(x => (pd[x.date] ||= []).push(x));
    Object.entries(pd).forEach(([d, xs]) => { let l = this.dayList(d, S()); xs.sort((a, b) => a.start - b.start).forEach(x => (l = dayplan.insertAt(l, { id: (ids[x.task] = this.uid('i')), task: x.task, gap: 0, done: false, dur: x.dur }, x.start))); days[d] = dayplan.strip(l); });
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
      aCap: [120, 180, 240, 360, 480].map(v => opt(cal.dur(v), cfg.cap === v, () => this.setAcfg({ cap: v }))),
      aBuf: [0, 5, 10, 15].map(v => opt(v ? `${v}m` : 'None', cfg.buffer === v, () => this.setAcfg({ buffer: v }))),
      aSlack: [0, 10, 20, 30].map(v => opt(`${v}%`, cfg.slack === v, () => this.setAcfg({ slack: v }))),
      aWins: cfg.wins.map(w => {
        const up = fn => this.setAcfg({ wins: this.acfg.wins.map(x => x.id === w.id ? { ...x, ...fn(x) } : x) }), used = projs.filter(p => this.projWin(p).includes(w.id)).map(p => p.name);
        return { name: w.name, s: cal.fmt(w.s), e: cal.fmt(w.e), onS: ev => ev.target.value && up(() => ({ s: tmin(ev.target.value) })), onE: ev => ev.target.value && up(() => ({ e: tmin(ev.target.value) })), used: used.length ? used.join(' · ') : 'Unused',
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
        return { label: `${this.WD[cal.parse(dt).getDay()]} ${cal.parse(dt).getDate()}`, tabBg: dt === st.day ? '#FF9900' : add ? '#99CCFF' : '#555577', baseW: bw + '%', autoW: Math.min(100 - bw, add / W * 100) + '%', meta: `+${cal.dur(add)} of ${cal.dur(ap.capOf[dt])} room`, metaC: add ? '#99CCFF' : '#9999CC', go: () => this.setState({ day: dt }),
          items: (byD[dt] || []).sort((a, b) => a.start - b.start).map(x => ({ time: cal.fmt(x.start), title: x.title, swatch: this.pc(x.project).bg, dur: cal.dur(x.dur), reflow: x.reflow })) };
      }),
      aSummary: n ? `${n} task${n > 1 ? 's' : ''} · ${cal.dur(tot)} over ${nd} day${nd > 1 ? 's' : ''} · ~${cal.dur(Math.round(tot / nd / 5) * 5)} a day` : ap.total ? 'Nothing fits with these settings' : 'Nothing unscheduled here',
      hasUnfit: ap.unfit.length > 0, unfitTitle: `${ap.unfit.length} didn't fit`,
      aUnfit: ap.unfit.map(u => ({ title: u.t.title, why: u.why, swatch: this.pc(u.p.id).bg })),
      aFixes: [{ label: `Extend to ${cfg.span + 7} days`, set: () => this.setAcfg({ span: cfg.span + 7 }) }, { label: `Daily cap ${cal.dur(cfg.cap + 60)}`, set: () => this.setAcfg({ cap: cfg.cap + 60 }) }, ...(cfg.slack ? [{ label: 'Keep 0% free', set: () => this.setAcfg({ slack: 0 }) }] : [])],
    };
  }
};
