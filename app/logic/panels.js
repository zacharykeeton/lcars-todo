// Values for the side panels: the task editor, the list of finished tasks, and the "unscheduled" indicator.
import * as cal from '../lib/dates.js';
import * as dayplan from '../lib/dayplan.js';

export const Panels = Base => class Panels extends Base {
  logVals(pName) {
    const st = this.state, T = cal.todayIso(), n = st.autoDel || 0;
    const arch = st.tasks.filter(t => this.isArch(t, T)).sort((a, b) => (b.doneAt ?? T).localeCompare(a.doneAt ?? T));
    const groups = [];
    arch.forEach(t => { const k = t.doneAt ?? T; let g = groups[groups.length - 1]; if (!g || g.k !== k) groups.push(g = { k, list: [] }); g.list.push(t); });
    return {
      logLabel: `Done · ${arch.length}`, logCount: arch.length, hasLog: !!st.doneLog, logEmpty: !arch.length,
      openLog: () => this.setState({ doneLog: true, edit: null, composer: null }), closeLog: () => this.setState({ doneLog: false }),
      autoOpts: [0, 30, 90].map(v => ({ label: v ? `After ${v} days` : 'Never', bg: n === v ? '#FF9900' : '#111111', color: n === v ? '#000000' : '#FF9900', border: n === v ? '#FF9900' : '#555577', set: () => this.setAutoDel(v) })),
      autoHint: n ? `Tasks finished more than ${n} days ago are deleted for good, along with their blocks on past days.` : 'Nothing is deleted automatically.',
      logGroups: groups.map(g => ({
        label: cal.short(g.k), meta: `${g.list.length} · ${cal.dur(g.list.reduce((a, t) => a + t.dur, 0))}`,
        remove: () => { if (window.confirm(`Delete ${g.list.length} task${g.list.length === 1 ? '' : 's'} finished ${cal.short(g.k)} for good?`)) this.commit(this.purge(g.list.map(t => t.id))); },
        items: g.list.map(t => { const c = this.pc(t.project); return { title: t.title, meta: `${pName[t.project] ?? '—'} · ${cal.dur(t.dur)}`, swatch: c.bg, swatchBorder: c.border, restore: () => this.toggleTask(t.id), remove: () => this.commit(this.purge([t.id])) }; }),
      })),
    };
  }
  editVals(sched) {
    const st = this.state, e = st.edit; if (!e) return null;
    const t = st.tasks.find(x => x.id === e.task); if (!t) return null;
    const D = st.day, list = this.dayList(D), inst = e.inst ? list.find(x => x.id === e.inst) : null;
    const set = patch => this.updateTask(t.id, patch);
    const autoEd = (() => {
      const T = cal.todayIso(), p = st.projects.find(x => x.id === t.project);
      if (t.repeat || t.done || !p || p.done) return { hasAuto: false };
      const wdT = cal.parse(T).getDay(), toSun = (7 - wdT) % 7 + 1, nMon = (8 - wdT) % 7 || 7, rm = inst ? [{ date: D, inst: inst.id, task: t.id }] : [];
      const defs = [['Next free slot', { from: 0, span: 14, mode: 'early' }], ['Tomorrow', { from: 1, span: 1, mode: 'early' }], ['Lightest day this week', { from: 0, span: toSun, mode: 'even' }], ['Next week', { from: nMon, span: 5, mode: 'even' }]];
      return { hasAuto: true, autoWin: this.acfg.wins.filter(w => this.projWin(p).includes(w.id)).map(w => w.name).join(' + '), autoLink: `Open auto-schedule for ${p.name}`, openAuto: () => this.openAuto(p.id),
        autoOpts: defs.map(([label, cfg]) => { const pl = this.autoPlan({ only: t.id, rm, cfg }), x = pl.place[0], u = pl.unfit[0];
          return { label, when: x ? `${cal.short(x.date)} · ${cal.fmt(x.start)}` : (u?.why ?? 'No room'), off: !x, bg: x ? '#99CCFF' : '#222233', color: x ? '#000000' : '#9999CC', cursor: x ? 'pointer' : 'default',
            go: () => x && this.applyAuto(pl, ids => ({ day: x.date, edit: { ...this.state.edit, inst: ids[t.id] } })) }; }) };
    })();
    const r = t.repeat, kind = r?.days ? 'days' : r?.every ? 'every' : 'once';
    const seg = k => ({ bg: kind === k ? '#FF9900' : 'transparent', color: kind === k ? '#000000' : '#9999CC' });
    const s = inst ? dayplan.layout(list)[list.indexOf(inst)] : 0;
    const nd = kind === 'every' && t.lastDone ? cal.addInt(t.lastDone, r) : null;
    const where = sched[t.id]?.filter(x => x.date >= cal.todayIso()) ?? [];
    const c = this.pc(t.project);
    return {
      swatch: c.bg, swatchBorder: c.border, projName: this.state.projects.find(p => p.id === t.project)?.name ?? '—',
      title: t.title, onTitle: ev => set({ title: ev.target.value }),
      notes: t.notes ?? '', onNotes: ev => set({ notes: ev.target.value }),
      project: t.project, onProject: ev => this.pickProject(ev.target.value, v => set({ project: v })),
      dur: String(t.dur), onDur: ev => { const v = parseInt(ev.target.value); if (v > 0) set({ dur: v }); },
      durChips: [15, 30, 45, 60, 90].map(m => ({ label: cal.dur(m), set: () => set({ dur: m }), bg: t.dur === m ? '#FF9900' : '#111111', color: t.dur === m ? '#000000' : '#FF9900', border: t.dur === m ? '#FF9900' : '#555577' })),
      kOnce: seg('once'), kDays: seg('days'), kEvery: seg('every'),
      setOnce: () => set({ repeat: null }),
      setDays: () => set({ repeat: { days: r?.days ?? [cal.parse(D).getDay()] } }),
      setEvery: () => set({ repeat: { every: r?.every ?? 1, unit: r?.unit ?? 'week' } }),
      isDays: kind === 'days', isEvery: kind === 'every', showDue: kind !== 'days',
      dayBtns: [1, 2, 3, 4, 5, 6, 0].map(k => { const on = kind === 'days' && r.days.includes(k); return { label: this.WD[k], bg: on ? '#FF9900' : '#111111', color: on ? '#000000' : '#FF9900', border: on ? '#FF9900' : '#555577', toggle: () => set({ repeat: { ...r, days: on ? r.days.filter(x => x !== k) : [...r.days, k].sort() } }) }; }),
      wk: String(r?.wk ?? 1), wkMulti: kind === 'days' && r.wk > 1, wkFrom: r?.from ?? '',
      onWk: ev => { const n = Math.max(1, parseInt(ev.target.value) || 1); set({ repeat: n > 1 ? { ...r, wk: n, from: r.from ?? D } : { days: r.days } }); },
      onWkFrom: ev => ev.target.value && set({ repeat: { ...r, from: ev.target.value } }),
      wkNext: kind === 'days' && r.wk > 1 ? 'Next: ' + cal.nextOcc(r, cal.todayIso(), 3).map(d => cal.short(d)).join(' · ') : '',
      every: String(r?.every ?? 1), unit: r?.unit ?? 'week',
      onEvery: ev => set({ repeat: { ...r, every: parseInt(ev.target.value) || 1 } }),
      onUnit: ev => set({ repeat: { ...r, unit: ev.target.value } }),
      lastDone: t.lastDone ?? '', onLast: ev => set({ lastDone: ev.target.value || null, prevDone: null }),
      dueBy: t.dueBy ?? '', onDueBy: ev => set({ dueBy: ev.target.value || null }),
      prefAt: t.prefAt == null ? '' : `${String(Math.floor(t.prefAt / 60)).padStart(2, '0')}:${String(t.prefAt % 60).padStart(2, '0')}`,
      onPrefAt: ev => { const v = ev.target.value; if (!v) return set({ prefAt: null }); const [h, m] = v.split(':'), S = +h * 60 + +m; if (inst) this.setInstStart(inst.id, S, D); set({ prefAt: S }); },
      hasSetCur: !!inst && t.prefAt !== s, setCur: () => { if (inst) this.setInstStart(inst.id, s, D); set({ prefAt: s }); }, setCurLabel: `Use ${cal.fmt(s)}`,
      prefAtHint: t.prefAt == null ? 'blank = same time as last time' : 'pinned at this time each day',
      repHint: kind === 'days' ? `Appears on these days automatically. Changing its title or length changes it everywhere.`
        : kind === 'every' ? `${nd ? `Next due ${cal.short(nd)}` : 'Due now'} — shows in Due until you schedule and check it off.${t.dueBy ? ` Also surfaces ${this.LEAD} days before the deadline.` : ''}`
        : `${where.length ? `Scheduled ${cal.short(where[0].date)} at ${cal.fmt(where[0].start)}. ` : ''}${t.dueBy ? `Shows in Due ${this.LEAD} days before the deadline.` : 'Add a deadline to have it surface in Due when it gets close.'}`,
      hasInst: !!inst, noInst: !inst,
      sDate: e.sDate ?? D,
      sTime: e.sTime ?? (() => { const l = list, m = l.length ? dayplan.endOf(l) : 540; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; })(),
      onSDate: ev => this.setState({ edit: { ...e, sDate: ev.target.value } }),
      onSTime: ev => this.setState({ edit: { ...e, sTime: ev.target.value } }),
      ...(() => { const on = k => () => { const T0 = cal.todayIso(), date = cal.shift(T0, k), l = this.dayList(date), nw = new Date(), nowR = Math.ceil((nw.getHours() * 60 + nw.getMinutes()) / 15) * 15, m = Math.max(l.length ? dayplan.endOf(l) : 540, k ? 0 : nowR), id = this.uid('i');
        this.commit({ days: { ...st.days, [date]: dayplan.strip(dayplan.insertAt(l, { id, task: t.id, gap: 0, done: false, dur: t.dur, title: t.title, project: t.project, repeat: t.repeat }, m)) }, day: date, sheet: false, edit: { task: t.id, inst: id } }); }; return { schedToday: on(0), schedTomorrow: on(1) }; })(),
      schedule: () => {
        const date = e.sDate || D, l = this.dayList(date);
        const tm = e.sTime || (() => { const m = l.length ? dayplan.endOf(l) : 540; return `${Math.floor(m / 60) % 24}:${m % 60}`; })();
        const [h, mi] = tm.split(':'), start = +h * 60 + +mi;
        const id = this.uid('i');
        const ni = { id, task: t.id, gap: 0, done: false, dur: t.dur, title: t.title, project: t.project, repeat: t.repeat };
        this.commit({ days: { ...st.days, [date]: dayplan.strip(e.sTime ? dayplan.forceAt(l, ni, start) : dayplan.insertAt(l, ni, start)) }, day: date, edit: { task: t.id, inst: id } });
      },
      startVal: inst ? cal.hm(s) : '',
      onStart: ev => { const v = ev.target.value; if (!inst || !v) return; const [h, m] = v.split(':'); this.setInstStart(inst.id, +h * 60 + +m, D); },
      dayLabel: cal.short(D),
      when: inst ? `${cal.short(D)} · ${cal.fmt(s)}–${cal.fmt(s + inst.dur)}` : '',
      doneLabel: inst?.done ? '✓ Done' : 'Mark done', doneBg: inst?.done ? '#FF9900' : 'transparent', doneColor: inst?.done ? '#000000' : '#FF9900',
      toggleDone: () => inst && this.toggleDone(inst.id),
      pinLabel: inst?.pin ? 'Pinned' : 'Pin time', pinBg: inst?.pin ? '#FF9900' : 'transparent', pinColor: inst?.pin ? '#000000' : '#FF9900',
      togglePin: () => inst && this.togglePin(inst.id),
      nextDayLabel: cal.rel(cal.shift(D, 1)) ?? cal.short(cal.shift(D, 1)),
      moveTomorrow: () => inst && this.moveInst(inst.id, cal.shift(D, 1)),
      moveWeek: () => inst && this.moveInst(inst.id, cal.shift(D, 7)),
      moveEnd: () => inst && this.moveToEnd(inst.id, D),
      endLabel: D === cal.todayIso() ? 'End of today' : `End of ${cal.short(D)}`,
      onMoveDate: ev => inst && ev.target.value && this.moveInst(inst.id, ev.target.value),
      unschedule: () => inst && this.unschedule(inst.id),
      unschedLabel: 'Unschedule', canUnschedAll: !inst && Object.entries(st.days).some(([date, l]) => date >= cal.todayIso() && l.some(i => i.task === t.id)),
      unscheduleAll: () => {
        const T = cal.todayIso(), days = { ...st.days };
        Object.entries(st.days).forEach(([date, l]) => {
          if (date < T) return;
          const hit = l.filter(i => i.task === t.id); if (!hit.length) return;
          let nl = l; hit.forEach(i => { nl = dayplan.removeKeep(nl, i.id); });
          days[date] = dayplan.strip(nl);
        });
        this.commit({ days, edit: { task: t.id } });
      },
      ...(() => { const ms = this.missedList().filter(m => m.task === t.id); return { isMissed: ms.length > 0, unscheduleMissed: () => {
        const days = { ...st.days }; ms.forEach(m => { const l = this.dayList(m.date, { ...st, days }); days[m.date] = dayplan.strip(dayplan.removeKeep(l, m.inst)); });
        this.commit({ days, edit: { task: t.id } });
      } }; })(),
      isRep: !!r, skipLabel: this.skipLabel(D), skip: () => this.skipDay(t.id, D),
      deleteTask: () => { if (window.confirm(`Delete “${t.title}” everywhere?`)) this.deleteTask(t.id); },
      ...autoEd,
    };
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
};
