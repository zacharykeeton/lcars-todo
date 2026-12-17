// What is on which day, and every change to tasks and projects: the day's list (stored items plus recurring
// tasks that fall on it), time windows, skips, pins, done, moving, deleting, the text import.
import * as cal from '../lib/dates.js';
import * as dayplan from '../lib/dayplan.js';
import * as entry from '../lib/entry.js';

export const Schedule = Base => class Schedule extends Base {
  dayList(D, st = this.state) {
    const tm = Object.fromEntries(st.tasks.map(t => [t.id, t]));
    // Auto-generated occurrences (v-…) left over from an older repeat rule are dropped if the rule no longer lands on D (done ones stay as history; manual moves have non-v ids)
    const stale = i => !i.done && String(i.id).startsWith('v-') && tm[i.task].repeat?.days && !cal.occurs(tm[i.task].repeat, D);
    // A completed project leaves the timeline from the day it was completed: only what was ticked off stays. Earlier days keep their history.
    const shut = new Map(st.projects.filter(p => p.done).map(p => [p.id, p.doneAt ?? ''])), gone = pid => shut.has(pid) && D >= shut.get(pid);
    const stored = (st.days[D] ?? []).filter(i => tm[i.task] && !stale(i));
    const wd = cal.parse(D).getDay(), skip = st.skips[D] ?? [];
    const virt = st.tasks.filter(t => cal.occurs(t.repeat, D) && !gone(t.project) && !stored.some(i => i.task === t.id) && !skip.includes(t.id));
    const meta = i => ({ ...i, dur: tm[i.task].dur, block: !!tm[i.task].block, title: tm[i.task].block ? (st.projects.find(p => p.id === tm[i.task].project)?.name ?? tm[i.task].title) : tm[i.task].title, project: tm[i.task].project, repeat: tm[i.task].repeat });
    let list = stored.map(meta);
    list.filter(i => !i.done && gone(i.project)).forEach(i => (list = dayplan.removeKeep(list, i.id)));
    if (!virt.length) return list;
    // Place each occurrence at the time it was last scheduled on an earlier day
    const prior = Object.keys(st.days).filter(d => d < D).sort().reverse();
    const lastStart = tid => {
      for (const d of prior) {
        const l = st.days[d].filter(i => tm[i.task]).map(meta), k = l.findIndex(i => i.task === tid);
        if (k >= 0) return { S: dayplan.layout(l)[k], pin: !!l[k].pin };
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
      list = pin ? dayplan.forceAt(list, inst, S) : dayplan.insertAt(list, inst, S);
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
      Object.keys(st.days).sort().forEach(d => { const wd = cal.parse(d).getDay(), l = st.days[d].filter(i => tm[i.task]).map(i => ({ ...i, dur: tm[i.task].dur })), s = dayplan.layout(l); l.forEach((i, k) => { const tk = tm[i.task]; if (!tk.repeat || this.foreign(tk.project, wd, s[k], i.dur, st)) return; const m = (cnt[i.task] = cnt[i.task] || {}), v = Math.round(s[k] / 15) * 15; m[v] = (m[v] || 0) + 1; }); });
      const map = {}; Object.entries(cnt).forEach(([id, m]) => { let b = null; Object.entries(m).forEach(([v, n]) => { if (b == null || n >= m[b]) b = v; }); map[id] = +b; });
      this._homeC = { days: st.days, tasks: st.tasks, cfg: st.autoCfg, map };
    }
    const h = this._homeC.map[tid]; return h == null ? null : Math.max(0, Math.min(h, 1440 - t.dur));
  }
  // Recurring tasks sitting inside another project's window, whose home time is inside their own window
  kickList(D = this.state.day) {
    const list = this.dayList(D), s = dayplan.layout(list), wd = cal.parse(D).getDay();
    return list.map((it, k) => { const ws = this.winsFor(it.project, wd); return { it, S: s[k], ws, H: this.homeOf(it.task) ?? ws[0]?.s }; })
      .filter(x => x.it.repeat && !x.it.done && x.H != null && this.foreign(x.it.project, wd, x.S, x.it.dur) && !this.foreign(x.it.project, wd, x.H, x.it.dur))
      .map(x => ({ ...x, w: x.ws.find(w => x.H >= w.s && x.H < w.e) ?? { name: x.H >= 1020 ? 'evening' : x.H < 540 ? 'morning' : 'usual time' } }));
  }
  kickOut(D = this.state.day) {
    const ks = this.kickList(D); if (!ks.length) return;
    let list = this.dayList(D); ks.forEach(x => (list = dayplan.removeKeep(list, x.it.id)));
    const free = (l, from, dur) => { const s = dayplan.layout(l); let t = from; l.forEach((it, i) => { const a = s[i], b = a + it.dur; if (b > t && a < t + dur) t = b; }); return t; };
    const left = [];
    ks.sort((a, b) => a.H - b.H).forEach(({ it, H }) => {
      let at = free(list, H, it.dur);
      if (at + it.dur > 1440) {
        const s = dayplan.layout(list), busy = list.map((x, i) => [s[i], s[i] + x.dur]), ok = t => t >= 0 && busy.every(([a, b]) => b <= t || a >= t + it.dur);
        const ends = [1440, ...busy.map(([a]) => a)].filter(e => e <= 1440).sort((a, b) => b - a);
        const e = ends.find(e => ok(e - it.dur)); at = e != null ? e - it.dur : 1440 - it.dur; if (e == null) left.push(it);
      }
      list = dayplan.insertAt(list, { ...it, id: this.uid('i'), pin: false }, at);
    });
    this.commit({ days: { ...this.state.days, [D]: dayplan.strip(list) }, edit: null });
    if (left.length) window.alert(`${w0(left)} didn't fit before midnight, so ${left.length === 1 ? 'it was' : 'they were'} placed at ${left.length === 1 ? 'its' : 'their'} usual time and may overlap.`);
    function w0(l) { return l.map(x => `“${x.title}”`).join(', '); }
  }
  skipLabel(D) { return D === cal.todayIso() ? 'Skip today' : `Skip ${cal.short(D)}`; }
  skipDay(taskId, D = this.state.day) {
    const st = this.state; let list = this.dayList(D);
    list.filter(x => x.task === taskId).forEach(x => (list = dayplan.removeKeep(list, x.id)));
    this.commit({ days: { ...st.days, [D]: dayplan.strip(list) }, skips: { ...st.skips, [D]: [...new Set([...(st.skips[D] ?? []), taskId])] }, edit: null });
  }
  togglePin(instId, D = this.state.day) {
    const list = this.dayList(D), starts = dayplan.layout(list);
    this.commit({ days: { ...this.state.days, [D]: dayplan.strip(dayplan.regap(list.map(x => x.id === instId ? { ...x, pin: !x.pin } : x), starts)) } });
  }
  // Already-placed instances of tasks with a set time (today onward) get pinned to that time
  pinPrefAt() {
    const st = this.state, tm = Object.fromEntries(st.tasks.map(t => [t.id, t])), today = cal.todayIso();
    let days = st.days, ch = false;
    Object.keys(days).filter(D => D >= today).forEach(D => {
      (days[D] ?? []).forEach(x => {
        const t = tm[x.task]; if (t?.prefAt == null || x.pin || x.done) return;
        const list = this.dayList(D, { ...st, days }), it = list.find(y => y.id === x.id); if (!it) return;
        days = { ...days, [D]: dayplan.strip(dayplan.forceAt(dayplan.removeKeep(list, x.id), it, t.prefAt)) }; ch = true;
      });
    });
    if (ch) this.commit({ days });
  }
  setInstStart(instId, S, D = this.state.day) {
    const list = this.dayList(D), it = list.find(x => x.id === instId); if (!it || isNaN(S)) return;
    this.commit({ days: { ...this.state.days, [D]: dayplan.strip(dayplan.forceAt(dayplan.removeKeep(list, instId), it, S)) } });
  }
  skipPatch(st, D, inst) { return inst.repeat?.days ? { ...st.skips, [D]: [...new Set([...(st.skips[D] ?? []), inst.task])] } : st.skips; }
  schedIndex() {
    const idx = {}, tm = Object.fromEntries(this.state.tasks.map(t => [t.id, t]));
    Object.entries(this.state.days).forEach(([date, list]) => {
      const withDur = list.filter(i => tm[i.task]).map(i => ({ ...i, dur: tm[i.task].dur }));
      const st = dayplan.layout(withDur);
      withDur.forEach((i, k) => (idx[i.task] = idx[i.task] || []).push({ date, start: st[k], done: i.done }));
    });
    Object.values(idx).forEach(a => a.sort((x, y) => x.date < y.date ? -1 : 1));
    return idx;
  }
  newTask(title, dur, project) { return { id: this.uid('k'), title, dur, project, repeat: null, dueBy: null, lastDone: null, done: false }; }
  updateTask(id, patch) { this.commit({ tasks: this.state.tasks.map(t => t.id === id ? { ...t, ...patch } : t) }); }
  toggleDone(instId, D = this.state.day) {
    const st = this.state, list = this.dayList(D), i = list.findIndex(x => x.id === instId); if (i < 0) return;
    const inst = list[i], nv = !inst.done; list[i] = { ...inst, done: nv };
    const tasks = st.tasks.map(t => {
      if (t.id !== inst.task) return t;
      if (!t.repeat) return { ...t, done: nv, doneAt: nv ? cal.todayIso() : null, archived: false };
      if (t.repeat.days) return t;
      if (nv) { const p = { ...t, prevDone: t.lastDone ?? null, lastDone: D, prevDueBy: t.dueBy ?? null }; if (t.dueBy && cal.daysTo(t.dueBy, D) <= this.LEAD) p.dueBy = cal.addInt(t.dueBy, t.repeat); return p; }
      return { ...t, lastDone: t.prevDone ?? null, dueBy: t.prevDueBy ?? t.dueBy ?? null };
    });
    this.commit({ tasks, days: { ...st.days, [D]: dayplan.strip(list) } });
    if (nv && !inst.repeat) this.askAnswer(inst.task);
  }
  toggleTask(id, ask = true) {
    const st = this.state, t = st.tasks.find(x => x.id === id); if (!t) return;
    if (t.repeat?.days) {
      const T = st.day, list = this.dayList(T), inst = list.find(i => i.task === id);
      if (inst) return this.toggleDone(inst.id, T);
      return this.commit({ days: { ...st.days, [T]: [...dayplan.strip(list), { id: this.uid('i'), task: id, gap: 0, done: true }] } });
    }
    if (t.repeat?.every) {
      const T = st.day, on = t.lastDone === T;
      for (const D of [T]) { const inst = this.dayList(D).find(i => i.task === id && !!i.done === on); if (inst) return this.toggleDone(inst.id, D); }
      return this.updateTask(id, on ? { lastDone: t.prevDone ?? null } : { prevDone: t.lastDone ?? null, lastDone: T });
    }
    const nv = !t.done, days = {};
    Object.entries(st.days).forEach(([d, l]) => (days[d] = l.map(i => i.task === id ? { ...i, done: nv } : i)));
    this.commit({ tasks: st.tasks.map(x => x.id === id ? { ...x, done: nv, doneAt: nv ? cal.todayIso() : null, archived: false } : x), days });
    if (nv && ask) this.askAnswer(id);
  }
  movePatch(instId, fromD, toD, S) {
    const st = this.state, from = this.dayList(fromD), inst = from.find(x => x.id === instId); if (!inst) return null;
    const start = S ?? dayplan.layout(from)[from.indexOf(inst)];
    let to = this.dayList(toD).filter(x => x.task !== inst.task || !inst.repeat?.days);
    to = dayplan.insertAt(to, { ...inst, id: this.uid('i'), done: false }, start);
    const skips = this.skipPatch(st, fromD, inst);
    return { days: { ...st.days, [fromD]: dayplan.strip(dayplan.removeKeep(from, instId)), [toD]: dayplan.strip(to) }, skips };
  }
  moveToEnd(instId, D = this.state.day) {
    const list = this.dayList(D), inst = list.find(x => x.id === instId); if (!inst) return;
    const rest = dayplan.removeKeep(list, instId); rest.push({ ...inst, gap: 0, pin: false });
    this.commit({ days: { ...this.state.days, [D]: dayplan.strip(rest) }, edit: null });
  }
  moveInst(instId, toD, S) { const D = this.state.day; if (toD === D) return; const p = this.movePatch(instId, D, toD, S); if (p) this.commit({ ...p, edit: null }); }
  unschedule(instId, D = this.state.day) {
    const st = this.state, list = this.dayList(D), inst = list.find(x => x.id === instId); if (!inst) return;
    this.commit({ days: { ...st.days, [D]: dayplan.strip(dayplan.removeKeep(list, instId)) }, skips: this.skipPatch(st, D, inst), edit: null });
  }
  deleteTask(id) {
    const st = this.state, D = st.day, days = {};
    Object.entries(st.days).forEach(([d, l]) => { let full = this.dayList(d).filter(x => st.days[d].some(y => y.id === x.id)); full.filter(x => x.task === id).forEach(x => (full = dayplan.removeKeep(full, x.id))); days[d] = dayplan.strip(full); });
    this.commit({ tasks: st.tasks.filter(t => t.id !== id), days, edit: null });
  }
  isArch(t, T = cal.todayIso()) { return !t.repeat && !!t.done && (!!t.archived || (t.doneAt ?? T) < T); }
  staleIds(n) { const T = cal.todayIso(); return n ? this.state.tasks.filter(t => this.isArch(t, T) && cal.daysTo(T, t.doneAt ?? T) > n).map(t => t.id) : []; }
  purge(ids) {
    const st = this.state, days = {};
    Object.entries(st.days).forEach(([d, l]) => {
      if (!l.some(y => ids.includes(y.task))) return (days[d] = l);
      let full = this.dayList(d).filter(x => l.some(y => y.id === x.id));
      full.filter(x => ids.includes(x.task)).forEach(x => (full = dayplan.removeKeep(full, x.id)));
      days[d] = dayplan.strip(full);
    });
    return { tasks: st.tasks.filter(t => !ids.includes(t.id)), days };
  }
  setAutoDel(v) {
    const ids = this.staleIds(v);
    if (ids.length && !window.confirm(`This deletes ${ids.length} task${ids.length === 1 ? '' : 's'} finished more than ${v} days ago. Continue?`)) return;
    this.commit({ autoDel: v, ...(ids.length ? this.purge(ids) : {}) });
  }
  pickProject(v, apply) {
    if (v !== '__new') return apply(v);
    const name = window.prompt('New project name')?.trim(); if (!name) return;
    const p = { id: this.uid('p'), name, color: this.state.projects.length % (this.PAL.length - 1) };
    this.setState({ projects: [...this.state.projects, p] }, () => apply(p.id));
  }
  // Completing a project notes the day, which is when its open items leave the timeline (dayList); reopening brings them back.
  flipDone(p) { const { doneAt, ...x } = p; return p.done ? { ...x, done: false } : { ...x, done: true, doneAt: cal.todayIso() }; }
  // Projects completed before that day was noted: the day after the last tick in them, today at the latest.
  datedDone({ projects, tasks, days }) {
    if (!projects.some(p => p.done && !p.doneAt)) return projects;
    const T = cal.todayIso(), of = Object.fromEntries(tasks.map(t => [t.id, t.project])), last = {};
    Object.keys(days).sort().forEach(d => days[d].forEach(i => { if (i.done) last[of[i.task]] = d; }));
    return projects.map(p => { if (!p.done || p.doneAt) return p; const d = last[p.id] ? cal.shift(last[p.id], 1) : T; return { ...p, doneAt: d < T ? d : T }; });
  }
  deleteProject(id) {
    const st = this.state, p = st.projects.find(x => x.id === id); if (!p) return;
    const ids = st.tasks.filter(t => t.project === id).map(t => t.id);
    if (!window.confirm(ids.length ? `Delete “${p.name}” and its ${ids.length} task${ids.length === 1 ? '' : 's'}? Scheduled blocks will be removed too.` : `Delete “${p.name}”?`)) return;
    const days = {};
    Object.entries(st.days).forEach(([d, l]) => { let full = this.dayList(d).filter(x => l.some(y => y.id === x.id)); full.filter(x => ids.includes(x.task)).forEach(x => (full = dayplan.removeKeep(full, x.id))); days[d] = dayplan.strip(full); });
    this.commit({ projects: st.projects.filter(x => x.id !== id), tasks: st.tasks.filter(t => t.project !== id), days, edit: ids.includes(st.edit?.task) ? null : st.edit });
  }
  dueInfo(t, D) {
    const r = t.repeat, next = r?.every ? (t.lastDone ? cal.addInt(t.lastDone, r) : D) : null, dl = t.dueBy || null;
    const inWin = dl && cal.daysTo(dl, D) <= this.LEAD, show = !!((next && next <= D) || inWin);
    let tag = '', tone = 'plain', sort = 999;
    if (inWin) { const n = cal.daysTo(dl, D); tag = n < 0 ? `Deadline passed ${-n}d ago` : n === 0 ? 'Deadline today' : `Deadline in ${n}d`; tone = n <= 3 ? 'red' : 'amber'; sort = n - 100; }
    else if (next) { const n = -cal.daysTo(next, D); tag = !t.lastDone ? 'Never done' : n === 0 ? 'Due today' : `${n}d overdue`; tone = n > 0 ? 'amber' : 'plain'; sort = -n; }
    return { show, tag, tone, sort };
  }
  // Text import, step 1: pasted text to task lines. A line starting with spaces, "|", ">" or "- " continues the notes
  // of the line above; " | " inside a line starts that line's notes ("\\n" in them is a line break).
  importLines(text) {
    const lines = [];
    (text ?? '').split('\n').forEach(raw => { const tx = raw.trim(); if (!tx) return; const cont = /^(\s+|\|)/.test(raw) || /^(>|-\s)/.test(tx); if (cont && lines.length) { const n = tx.replace(/^(\||>|-\s)\s*/, ''); const L = lines[lines.length - 1]; L.notes = L.notes ? L.notes + '\n' + n : n; return; } const m = tx.match(/\s\|(\s|$)/), k = m ? m.index : -1; lines.push({ line: k < 0 ? tx : tx.slice(0, k), notes: k < 0 ? '' : tx.slice(k + m[0].length).replace(/\\n/g, '\n').trim() }); });
    return lines;
  }
  // Text import, step 2: each line becomes a task of project pid. A date or time in the line also schedules it:
  // at that time, or after the day's last item (09:00 on an empty day). Returns the new tasks.
  importTasks(lines, pid) {
    let tasks = [...this.state.tasks], days = { ...this.state.days }; const made = [];
    lines.forEach(({ line: l, notes }) => { notes = notes.trim(); const { title, dur, date, time } = entry.parseSched(l), t = this.newTask(title, dur, pid); if (notes) t.notes = notes; tasks.push(t); made.push(t);
      if (date == null && time == null) return;
      const D = date ?? cal.todayIso(), list = this.dayList(D, { ...this.state, tasks, days }), inst = { id: this.uid('i'), task: t.id, gap: 0, done: false, dur };
      days[D] = dayplan.strip(dayplan.insertAt(list, inst, time ?? (list.length ? dayplan.endOf(list) : 540))); });
    this.commit({ tasks, days });
    return made;
  }
  // Puts an existing task on day D: at minute S, or after the day's last item (09:00 on an empty day), the same
  // placement the text import uses. Returns the new day item's id. (The page does this by dragging; tools/todo.mjs calls this.)
  scheduleTask(taskId, D, S) {
    const st = this.state, t = st.tasks.find(x => x.id === taskId); if (!t) return null;
    const list = this.dayList(D), inst = { id: this.uid('i'), task: t.id, gap: 0, done: false, dur: t.dur };
    this.commit({ days: { ...st.days, [D]: dayplan.strip(dayplan.insertAt(list, inst, S ?? (list.length ? dayplan.endOf(list) : 540))) } });
    return inst.id;
  }
};
