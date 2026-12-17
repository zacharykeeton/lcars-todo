// The captain's log: writing running notes, sorting them by code, filing them as tasks or projects, and answers to
// questions. The rules for codes and for where an entry stands are in lib/logbook.js.
import * as cal from '../lib/dates.js';
import * as dayplan from '../lib/dayplan.js';
import * as entry from '../lib/entry.js';
import * as lb from '../lib/logbook.js';
const React = window.React;
const DRAFT = 'tf-v4-log-draft'; // a half-typed note outlives a reload

export const Logbook = Base => class Logbook extends Base {
  logListRef = React.createRef(); logInputRef = React.createRef(); fileFindRef = React.createRef(); answerRef = React.createRef();
  componentDidMount() {
    super.componentDidMount();
    try { const d = localStorage.getItem(DRAFT); if (d) this.setState({ logDraft: d }); } catch (e) {}
  }
  // Keeps the newest entries in view, right above the box you type in, and the box as tall as its text.
  componentDidUpdate(...a) {
    super.componentDidUpdate(...a);
    const box = this.logInputRef.current;
    if (box && (this._box !== box || this._boxText !== box.value)) { this._box = box; this._boxText = box.value; box.style.height = 'auto'; box.style.height = Math.min(140, box.scrollHeight + 4) + 'px'; }
    const st = this.state, key = this.logSide && [this.logFilter() === 'day' && this.logDay(), this.logFilter(), st.logWho, st.log.length, st.phone].join('|');
    if (key && key !== this._logKey) { const el = this.logListRef.current; if (el) el.scrollTop = el.scrollHeight; }
    this._logKey = key;
  }
  // Where the log is showing. 'right' is a view like the others (next to the projects list, or all of a phone's
  // screen); 'left' takes the projects list's place, next to the timeline. Never both.
  get logSide() { const s = this.state; return s.view === 'log' ? 'right' : !s.phone && s.panel === 'log' && !this.panelFolded ? 'left' : null; }
  setPanel(v) { this.setState({ panel: v }); try { localStorage.setItem('tf-v4-panel', v); } catch (e) {} }
  // The left panel folded away, so the week or the log has the width; the rail's empty stretch becomes the two buttons that open it again. Only where the two sit side by side.
  get panelFolded() { const s = this.state; return !!s.panelShut && !!s.wide && !s.phone; }
  foldPanel(on) {
    if (on && this.logSide === 'left') this.closeEntry();
    this.setState({ panelShut: on }, () => this.setState({})); // once more after the new widths are in: overlapping blocks are laid out by them
    try { localStorage.setItem('tf-v4-panel-shut', on ? '1' : '0'); } catch (e) {}
  }
  openLogbook(side = 'right') {
    if (side === 'left') { if (this.state.view === 'log') this.setView(this._viewWas ?? 'day'); this.setPanel('log'); this.foldPanel(false); }
    else { if (this.state.view !== 'log') this._viewWas = this.state.view; if (!this.state.phone) this.setPanel('projects'); this.setView('log'); this.setState({ edit: null, composer: null, sheet: false, more: false }); }
    if (!this.state.phone) setTimeout(() => this.logInputRef.current?.focus({ preventScroll: true }), 0); // on a phone that would raise the keyboard
  }
  // The day whose log is shown. Next to the timeline, looking ahead at a coming day keeps today's log.
  logDay() { const T = cal.todayIso(), D = this.state.day; return this.logSide === 'left' && D > T ? T : D; }

  // ---- entries
  logStanding(e) { return lb.standing(e, { tasks: this.state.tasks, projects: this.state.projects, own: this.state.logCodes }); }
  // Task id => code, for tasks filed from anything but an action: they carry the letter on the timeline and in projects.
  logMarks() { return Object.fromEntries(this.state.log.filter(e => e.task && e.code && e.code !== 'A').map(e => [e.task, lb.codeOf(e.code, this.state.logCodes)])); }
  // Logs what was typed, one entry per line, stamped now. `code` overrides what the lines say. Returns the new entries.
  addLog(raw, code = null) {
    const now = new Date(), own = this.state.logCodes;
    const made = lb.parseLines(raw, own).map(e => ({ id: this.uid('l'), day: cal.iso(now), min: now.getHours() * 60 + now.getMinutes(), ...(code == null ? e : lb.recode(e, code)) })).map(({ pre, ...e }) => (pre ? { ...e, pre } : e));
    if (made.length) this.commit({ log: [...this.state.log, ...made] });
    return made;
  }
  updateLog(id, patch) { this.commit({ log: this.state.log.map(e => e.id === id ? (typeof patch === 'function' ? patch(e) : { ...e, ...patch }) : e) }); }
  removeLog(id) { this.commit({ log: this.state.log.filter(e => e.id !== id), logEdit: null }); }
  toggleLog(id, ask = true) {
    const e = this.state.log.find(x => x.id === id); if (!e) return;
    if (e.task) return this.toggleTask(e.task, ask);
    if (e.asProj) return;
    const nv = !e.done;
    this.updateLog(id, ({ doneAt, ...x }) => nv ? { ...x, done: true, doneAt: cal.todayIso() } : { ...x, done: false });
    if (nv && ask && e.code === 'Q' && !e.answer) this.setState({ answer: { id, text: '' } });
  }
  // A question's task was ticked: ask what the answer was. It is done either way.
  askAnswer(taskId) { const e = this.state.log.find(x => x.task === taskId && x.code === 'Q'); if (e && !e.answer) this.setState({ answer: { id: e.id, text: '' } }); }
  // An answer settles its question.
  setAnswer(id, text) {
    text = text.trim();
    this.updateLog(id, ({ answer, ...x }) => text ? { ...x, answer: text } : x);
    const e = this.state.log.find(x => x.id === id);
    if (e && text && this.logStanding(e) !== 'done') this.toggleLog(id, false);
  }

  // ---- filing
  // What the file sheet starts from: the note read as a task line ("call Sam tomorrow 14:30").
  fileDraft(e) {
    const { title, dur, date, time } = entry.parseSched(e.text.replace(/(?<=\w)\.$/, '')), timed = /\d\s*(h|m|min)\b/i.test(e.text);
    return { id: e.id, title: e.who ? `Ask ${e.who}: ${title}` : title, dur: e.code === 'Q' && !timed ? 15 : dur, date: date ?? (time != null ? cal.todayIso() : null), time };
  }
  // Where a task filed onto day D goes: a free slot inside its project's time windows, else the first gap from now
  // (from 09:00 on another day), else after the day's last item.
  freeStart(t, D, state) {
    const at = Object.create(this); at.state = { ...state, auto: null }; // the same methods, looking at the list with the new task in it
    const T = cal.todayIso(), hit = D >= T && at.autoPlan({ only: t.id, cfg: { from: cal.daysTo(D, T), span: 1, mode: 'early' } }).place[0];
    if (hit) return hit.start;
    const list = this.dayList(D), s = dayplan.layout(list);
    let from = D === T ? Math.ceil(this.nowMin() / 15) * 15 : 540;
    for (const [a, b] of list.map((x, i) => [s[i], s[i] + x.dur]).sort((x, y) => x[0] - y[0])) if (b > from && a < from + t.dur) from = b;
    return from + t.dur <= 1440 ? from : list.length ? dayplan.endOf(list) : 540;
  }
  // Files an entry. to: { project: id } or { newProject: name }; asProj makes the entry that new project instead of a
  // task in it. date (and time) also put the task on a day; at: { before: taskId } picks its place in the project. One undo step. Returns the task, or null.
  fileLog(id, { project, newProject, asProj, title, dur = 30, date = null, time = null, at }) {
    const st = this.state, e = st.log.find(x => x.id === id); if (!e) return null;
    let projects = st.projects, tasks = st.tasks, days = st.days, t = null;
    if (newProject) { project = this.uid('p'); projects = [...projects, { id: project, name: newProject, color: projects.length % (this.PAL.length - 1) }]; }
    if (!projects.some(p => p.id === project)) return null;
    if (!asProj) {
      t = this.newTask(title, Math.max(5, dur), project);
      tasks = at ? this.placeTask(tasks, t, at.before) : projects.find(p => p.id === project).addBottom ? [...tasks, t] : [t, ...tasks];
      if (date) {
        const next = { ...st, projects, tasks }, inst = { id: this.uid('i'), task: t.id, gap: 0, done: false, dur: t.dur };
        days = { ...days, [date]: dayplan.strip(dayplan.insertAt(this.dayList(date, next), inst, time ?? this.freeStart(t, date, next))) };
      }
    }
    const { task, asProj: _, done, doneAt, ...rest } = e;
    this.commit({ projects, tasks, days, log: st.log.map(x => x.id === id ? { ...rest, project, ...(t ? { task: t.id } : { asProj: true }) } : x), logFile: null, logEdit: null });
    return t;
  }

  // ---- dragging an entry (not on a phone, where the log has the screen to itself)
  // It moves as the task it would become, through the same drag as any task from the projects list.
  startLogDrag(ev, id) {
    const st = this.state, e = st.log.find(x => x.id === id); if (!e || (ev.button != null && ev.button !== 0)) return;
    ev.stopPropagation(); if (ev.pointerType === 'mouse') ev.preventDefault();
    const own = e.task && st.tasks.find(t => t.id === e.task), f = this.fileDraft(e), task = own || this.newTask(f.title, Math.max(5, f.dur), null), r = ev.currentTarget.getBoundingClientRect(), w = Math.min(360, r.width);
    this._x = ev.clientX; this._y = ev.clientY;
    this.setState({ composer: null, drag: { id: task.id, mode: 'add', entry: id, fresh: !own, task, project: task.project, newId: this.uid('i'), noTimeline: !!own && !!this.schedIndex()[own.id]?.length, moved: false, alone: false, noDrag: false, ids: [], rect: {}, orig: this.dayList(st.day),
      x0: ev.clientX, cy0: ev.clientY, y0: ev.clientY + this.sy(), dy: 0, sy0: 0, wy0: window.scrollY, offX: Math.min(ev.clientX - r.left, w - 20), offY: 14, w, x: ev.clientX, y: ev.clientY } });
    this.bindDrag();
  }
  // On a project: filed there, at that place. On a day or a time: the file sheet opens with it filled in, since the
  // project is still to pick. A date in the note's own words counts unless the drop says otherwise.
  dropEntry(d) {
    const e = this.state.log.find(x => x.id === d.entry), D = this.state.day; this.setState({ drag: null }); if (!e) return;
    const f = this.fileDraft(e), ask = (date, time) => this.setState({ logFile: { ...f, date, time, q: '', name: null } });
    if (d.xproj) return this.fileLog(e.id, { project: d.xproj, title: f.title, dur: f.dur, date: f.date, time: f.time, at: { before: d.xBefore } });
    if (d.spanHit && this._spanDays) return this.fileLog(e.id, { project: d.spanHit.proj, title: f.title, dur: f.dur, date: this._spanDays[d.spanHit.k], time: f.time });
    if (d.wkHit) return ask(d.wkHit.day, d.wkHit.S);
    if (d.over) { const l = this.addPreview(d); return ask(D, dayplan.layout(l)[l.findIndex(i => i.id === d.newId)]); }
    if (d.overDay) return ask(d.overDay, f.time);
  }

  // ---- own codes
  addCode(code, name, todo) {
    code = code.trim().toUpperCase(); name = name.trim();
    if (!/^[\p{L}\p{N}]$/u.test(code) || !name || lb.codeList(this.state.logCodes).some(c => c.code === code)) return false;
    this.commit({ logCodes: [...this.state.logCodes, { code, name, todo: !!todo }] });
    return true;
  }

  // ---- what the screen shows
  // A filter holds for the day it was picked on: tapping another day shows that day's log again. Next to the timeline it
  // stays until changed, so you can move through the days while filing. 'all' is every entry of every day, with no chip lit.
  logFilter() { const f = this.state.logF; return f && (this.logSide === 'left' || f.day === this.state.day) ? f.f : 'day'; }
  // Closing an open entry keeps what was typed in it.
  closeEntry() {
    const ed = this.state.logEdit; if (!ed) return;
    const e = this.state.log.find(x => x.id === ed.id);
    this.setState({ logEdit: null });
    if (!e) return;
    const text = ed.text.trim() || e.text, who = ed.who.trim();
    if (text !== e.text || who !== (e.who ?? '')) this.updateLog(e.id, ({ who: _, pre, ...x }) => ({ ...x, ...(pre && text === e.text ? { pre } : {}), text, ...(who ? { who } : {}) }));
    if (ed.answer.trim() !== (e.answer ?? '')) this.setAnswer(e.id, ed.answer);
  }
  logbookVals(sched, pName) {
    const st = this.state, T = cal.todayIso(), ph = !!st.phone, D = this.logDay(), own = st.logCodes, codes = lb.codeList(own), side = this.logSide, on = !!side;
    const all = lb.inOrder(st.log).map(e => ({ e, c: lb.codeOf(e.code, own), s: this.logStanding(e) }));
    const open = x => x.s === 'open' || (x.s === 'filed' && x.c.todo), nFile = all.filter(x => x.s === 'open').length;
    const base = {
      logLeft: side === 'left', logRight: side === 'right', panelSwitch: !ph, logTabOn: !ph, spanTabRad: ph ? '0 13px 13px 0' : '0', logTabLabel: nFile ? `Log · ${nFile}` : 'Log', logLeftBg: side === 'left' ? '#FF9900' : '#9999CC', logRightBg: side === 'right' ? '#FF9900' : '#9999CC', projTabBg: side === 'left' ? '#9999CC' : '#FF9900', logToLeft: () => this.openLogbook('left'), logToRight: () => this.openLogbook(), viewProj: () => { if (side === 'left') this.closeEntry(); this.setPanel('projects'); this.foldPanel(false); }, panelFolded: this.panelFolded, panelShown: !this.panelFolded, foldPanel: () => this.foldPanel(true), phLogLabel: nFile ? `Log ${nFile}` : 'Log', phLogBg: side === 'right' ? '#FFCC99' : '#99CCFF', routineOn: side !== 'right',
      phLogbook: () => (on && !st.sheet ? this.setView('day') : this.openLogbook()),
      ...this.answerVals(), ...this.fileVals(pName), ...this.codesVals(codes, own),
    };
    if (!on) return base;
    const f = this.logFilter(), q = (st.logQ ?? '').trim().toLowerCase(), c = codes.find(x => x.code === f), seeDone = !!st.logDone;
    const hit = x => [x.e.text, x.e.who, x.e.answer, pName[x.e.project]].some(s => (s ?? '').toLowerCase().includes(q));
    let rows = q ? all.filter(hit) : f === 'all' ? all : f === 'day' ? all.filter(x => x.e.day === D) : f === 'file' ? all.filter(x => x.s === 'open') : f === 'note' ? all.filter(x => !x.e.code) : all.filter(x => x.e.code === f);
    const finished = !q && c?.todo ? rows.filter(x => x.s === 'done').length : 0;
    if (finished && !seeDone) rows = rows.filter(x => x.s !== 'done');
    const names = !q && f === 'Q' ? Object.entries(rows.reduce((m, x) => (x.e.who && x.s !== 'done' && (m[x.e.who] = (m[x.e.who] || 0) + 1), m), {})).sort((a, b) => a[0].localeCompare(b[0])) : [];
    const who = names.some(([n]) => n === st.logWho) ? st.logWho : null;
    if (who) rows = rows.filter(x => x.e.who === who);
    const chip = (label, sel, color, go) => ({ label, bg: sel ? color : '#111111', color: sel ? '#000000' : color, border: sel ? color : '#555577', go });
    // Tapping the lit chip switches it off, which shows everything.
    const pick = v => () => this.setState({ logF: { f: f === v && !q ? 'all' : v, day: st.day }, logQ: null, logWho: null, logDone: false });
    const count = k => all.filter(x => x.e.code === k && open(x)).length;
    const days = []; rows.forEach(x => { let g = days[days.length - 1]; if (!g || g.day !== x.e.day) days.push(g = { day: x.e.day, list: [] }); g.list.push(x); });
    const ed = st.logEdit, setEd = p => this.setState({ logEdit: { ...this.state.logEdit, ...p } });
    const keys = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.closeEntry(); } };
    const row = ({ e, c, s }) => {
      const t = e.task && st.tasks.find(x => x.id === e.task), up = t && (sched[t.id]?.find(x => x.date >= T) ?? sched[t.id]?.at(-1)), pc = e.project && pName[e.project] != null ? this.pc(e.project) : null, done = s === 'done', sel = ed?.id === e.id, rule = !!c.rule && !e.task && !e.asProj, drag = !ph && !sel && !done && !e.asProj && !rule;
      return {
        rule, plain: !rule, ruleC: c.color,
        id: e.id, time: cal.fmt(e.min), code: e.code, codeBg: c.color, codeTip: c.name, text: e.text, textColor: done ? '#9999CC' : '#FFFFFF', bg: sel ? '#16162A' : 'transparent',
        who: e.who ? `Ask ${e.who}` : '', hasWho: !!e.who && e.code === 'Q', answer: e.answer ?? '', hasAnswer: !!e.answer,
        hasTick: c.todo && !e.asProj, tickBg: done ? c.color : 'transparent', tickC: c.color, tickTip: done ? 'Mark not done' : e.code === 'Q' ? 'Mark answered' : 'Mark done', tick: () => this.toggleLog(e.id),
        canFile: s === 'open', canFileIn: !e.task && !e.asProj && !rule, file: () => { this.closeEntry(); this.openFile(e.id); },
        hasProj: !!pc, projBg: pc?.bg ?? '#9999CC', projLabel: e.asProj && pName[e.project]?.toLowerCase() === e.text.toLowerCase() ? 'Project' : (pName[e.project] ?? '') + (e.asProj ? ' · project' : up && !done ? ` · ${cal.short(up.date)} ${cal.fmt(up.start)}` : ''), projTip: t ? 'Open the task' : 'Filed here',
        openTask: () => t && this.setState({ edit: { task: t.id } }),
        open: () => { if (Date.now() - (this._logDragged || 0) < 300) return; if (sel) return this.closeEntry(); this.closeEntry(); const x = this.state.log.find(y => y.id === e.id) ?? e; this.setState({ logEdit: { id: x.id, text: x.text, who: x.who ?? '', answer: x.answer ?? '', del: false } }); },
        onDrag: drag ? ev => this.startLogDrag(ev, e.id) : undefined, dragCursor: drag ? 'grab' : 'default', dragTip: drag ? (t ? 'Drag onto another project to move it' : 'Drag onto a project to file it') : undefined,
        sel, isQ: e.code === 'Q',
        ...(sel ? {
          edText: ed.text, onText: ev => setEd({ text: ev.target.value }), edWho: ed.who, onWho: ev => setEd({ who: ev.target.value }), edAnswer: ed.answer, onAnswer: ev => setEd({ answer: ev.target.value }), keys,
          codes: [...codes, lb.NOTE].map(k => ({ label: k.name, ...chip(k.name, e.code === k.code, k.color), go: () => { this.updateLog(e.id, x => lb.recode(x, k.code)); setEd({ text: this.state.log.find(x => x.id === e.id).text }); } })),
          close: () => this.closeEntry(), delLabel: ed.del ? 'Delete for good' : 'Delete', del: () => (ed.del ? this.removeLog(e.id) : setEd({ del: true })),
        } : { codes: [] }),
      };
    };
    const draft = st.logDraft ?? '', force = st.logForce ?? null, lines = lb.parseLines(draft, own).map(e => (force == null ? e : lb.recode(e, force))), one = lines.length < 2 ? lb.codeOf(lines[0]?.code ?? force ?? '', own) : null;
    const setDraft = v => { this.setState({ logDraft: v, ...(v.trim() ? {} : { logForce: null }) }); try { v ? localStorage.setItem(DRAFT, v) : localStorage.removeItem(DRAFT); } catch (e) {} };
    const send = () => { if (!lines.length) return; this.addLog(draft, force); setDraft(''); this.setState({ logForce: null, logPick: false, ...(D === T ? {} : { day: T }), logF: f === 'all' ? { f, day: D === T ? st.day : T } : null, logQ: null }); this.logInputRef.current?.focus({ preventScroll: true }); };
    return {
      ...base, logListRef: this.logListRef, logInputRef: this.logInputRef,
      logChipWrap: ph ? 'nowrap' : 'wrap', logChips: [chip(side === 'right' ? 'Day' : D === T ? 'Today' : cal.short(D), f === 'day' && !q, '#FF9900', pick('day')), chip(nFile ? `To file · ${nFile}` : 'To file', f === 'file' && !q, '#FF9966', pick('file')),
        ...codes.filter(k => !k.rule).map(k => { const n = k.todo ? count(k.code) : 0; return chip(k.plural + (n ? ` · ${n}` : ''), f === k.code && !q, k.color, pick(k.code)); }),
        chip('Notes', f === 'note' && !q, lb.NOTE.color, pick('note')),
        chip('Find', st.logQ != null, '#CC99CC', () => this.setState({ logQ: st.logQ == null ? '' : null })), chip('Codes', false, '#9999CC', () => this.setState({ logCodesOn: true }))],
      logFindOn: st.logQ != null, logQ: st.logQ ?? '', setLogQ: e => this.setState({ logQ: e.target.value }), logChipH: ph ? 34 : 26,
      hasWhoChips: names.length > 0, whoChips: [chip('Anyone', !who, '#99CCFF', () => this.setState({ logWho: null })), ...names.map(([n, k]) => chip(`${n} · ${k}`, who === n, '#99CCFF', () => this.setState({ logWho: n })))],
      logDays: days.map(g => ({ head: f !== 'day' || !!q, label: cal.short(g.day), go: () => this.setState({ day: g.day, logF: null, logQ: null }), rows: g.list.map(row) })),
      logEmpty: !rows.length, logEmptyText: q ? `Nothing in the log matches “${st.logQ.trim()}”.` : f === 'file' ? 'Everything is filed.' : f === 'all' ? 'Nothing logged yet.' : f !== 'day' ? 'Nothing here.' : D === T ? 'Nothing logged yet today. Start a line with A for an action, Q for a question or D for a divider (“D Standup”); anything else is a note.' : `Nothing was logged on ${cal.short(D)}.`,
      hasLogDone: finished > 0, logDoneLabel: seeDone ? 'Hide finished' : `Show ${finished} finished`, toggleLogDone: () => this.setState({ logDone: !seeDone }),
      logRowMin: ph ? 44 : 34, logTouch: ph ? 'auto' : 'pan-y', logSelect: ph ? 'auto' : 'none', logBtnH: ph ? 34 : 26,
      logDraft: draft, setLogDraft: e => setDraft(e.target.value), logKey: e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) { e.preventDefault(); send(); } }, sendLog: send,
      logCapLabel: one ? one.name : `${lines.length} entries`, logCapBg: one ? one.color : '#FF9966', logSendOp: lines.length ? 1 : .5, logPlaceholder: D !== T ? 'Adds to today’s log' : ph ? 'A action · Q question' : 'A action · Q question · D divider',
      logPickOn: !!st.logPick, toggleLogPick: () => this.setState({ logPick: !st.logPick }),
      logPicks: [...codes, lb.NOTE].map(k => chip(k.name, one?.code === k.code, k.color, () => { this.setState({ logForce: k.code, logPick: false }); this.logInputRef.current?.focus(); })),
    };
  }
  // The sheet that asks for a question's answer.
  answerVals() {
    const a = this.state.answer, e = a && this.state.log.find(x => x.id === a.id), shut = () => this.setState({ answer: null });
    if (!e) return { hasAnswer: false };
    const save = () => { shut(); if (a.text.trim()) this.setAnswer(e.id, a.text); };
    return { hasAnswer: true, ansQuestion: (e.who ? `${e.who}: ` : '') + e.text, ansText: a.text, setAns: ev => this.setState({ answer: { ...this.state.answer, text: ev.target.value } }), saveAns: save, skipAns: shut, ansKey: ev => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); save(); } } };
  }
  openFile(id) {
    const e = this.state.log.find(x => x.id === id); if (!e) return;
    this.setState({ logFile: { ...this.fileDraft(e), q: '', name: null } });
  }
  fileVals(pName) {
    const st = this.state, x = st.logFile, e = x && st.log.find(y => y.id === x.id); if (!e) return { hasFile: false };
    const ph = !!st.phone, T = cal.todayIso(), set = p => this.setState({ logFile: { ...this.state.logFile, ...p } });
    const title = x.title.trim(), q = x.q.trim().toLowerCase(), list = st.projects.filter(p => !p.done && (!q || p.name.toLowerCase().includes(q)));
    const go = to => { if (title || to.asProj) this.fileLog(x.id, { ...to, title, dur: x.dur, date: x.date, time: x.date ? x.time : null }); };
    const chip = (label, on, go) => ({ label, bg: on ? '#99CCFF' : '#111111', color: on ? '#000000' : '#99CCFF', border: on ? '#99CCFF' : '#555577', go });
    const day = (label, d) => chip(label + (x.date === d && d && x.time != null ? ` ${cal.fmt(x.time)}` : ''), x.date === d, () => set({ date: d }));
    const naming = x.name != null, name = (x.name ?? '').trim(), itself = name.toLowerCase() === title.toLowerCase();
    return {
      hasFile: true, fileCode: lb.codeOf(e.code, st.logCodes).name, closeFile: () => this.setState({ logFile: null }), fileTitle: x.title, setFileTitle: ev => set({ title: ev.target.value }),
      fileWhen: [day('Backlog', null), day('Today', T), day('Tomorrow', cal.shift(T, 1))], fileDate: x.date && x.date > cal.shift(T, 1) ? x.date : '', setFileDate: ev => set({ date: ev.target.value || null }), fileDateBorder: x.date > cal.shift(T, 1) ? '#99CCFF' : '#555577',
      fileDurs: [...new Set([5, 15, 30, 60, x.dur])].sort((a, b) => a - b).map(m => chip(cal.dur(m), x.dur === m, () => set({ dur: m }))), fileChipH: ph ? 36 : 28, fileRowH: ph ? 44 : 34,
      fileQ: x.q, setFileQ: ev => set({ q: ev.target.value }), fileQKey: ev => { if (ev.key === 'Enter' && list.length === 1) { ev.preventDefault(); go({ project: list[0].id }); } }, fileFocus: !ph,
      fileProjects: list.map(p => ({ name: p.name, bg: this.pc(p.id).bg, go: () => go({ project: p.id }) })), fileNone: !list.length,
      newOn: naming, newOff: !naming, startNew: () => set({ name: q ? x.q.trim() : title }), newName: x.name ?? '', setNewName: ev => set({ name: ev.target.value }),
      newLabel: itself ? 'Make this note the project' : 'Create project and add this task', newOp: name ? 1 : .5, newGo: () => name && go(itself ? { newProject: name, asProj: true } : { newProject: name }), newKey: ev => { if (ev.key === 'Enter' && name) { ev.preventDefault(); go(itself ? { newProject: name, asProj: true } : { newProject: name }); } },
      sheetL: ph ? '0' : '50%', sheetT: ph ? 'auto' : '50%', sheetR: ph ? '0' : 'auto', sheetB: ph ? '0' : 'auto', sheetX: ph ? 'none' : 'translate(-50%,-50%)', sheetW: ph ? 'auto' : '460px', sheetRad: ph ? '0 22px 0 0' : '0 22px 22px 0',
    };
  }
  codesVals(codes, own) {
    const st = this.state; if (!st.logCodesOn) return { hasCodes: false };
    const n = st.codeNew ?? { code: '', name: '', todo: true }, set = p => this.setState({ codeNew: { ...n, ...p } }), L = n.code.trim().toUpperCase(), taken = codes.some(c => c.code === L), ok = !!L && !!n.name.trim() && !taken;
    const add = () => { if (this.addCode(n.code, n.name, n.todo)) this.setState({ codeNew: null }); };
    const seg = on => ({ bg: on ? '#FF9900' : '#111111', color: on ? '#000000' : '#FF9900' });
    return {
      hasCodes: true, closeCodes: () => this.setState({ logCodesOn: false, codeNew: null }),
      codeRows: codes.map(c => ({ code: c.code, name: c.name, bg: c.color, kind: c.todo ? 'To-do' : 'Note', own: own.some(x => x.code === c.code), remove: () => this.commit({ logCodes: this.state.logCodes.filter(x => x.code !== c.code) }) })),
      newCode: n.code, setNewCode: e => set({ code: e.target.value.slice(-1) }), newCodeName: n.name, setNewCodeName: e => set({ name: e.target.value.slice(0, 16) }), codeTodo: seg(n.todo), codeNote: seg(!n.todo), setTodo: () => set({ todo: true }), setNote: () => set({ todo: false }),
      addCode: add, codeKey: e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }, codeOp: ok ? 1 : .5, codeHint: taken ? `${L} is already a code.` : 'A to-do code is ticked and waits under To file. A note code is only a label.',
    };
  }
};
