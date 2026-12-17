// renderVals(): every value app/view.html shows, for the day view and the page around it.
import { store } from '../store.js';
import * as cal from '../lib/dates.js';
import * as dayplan from '../lib/dayplan.js';
import * as entry from '../lib/entry.js';

export const View = Base => class View extends Base {
  renderVals() {
    const st = this.state, { drag: d, now, projects, wide, day: D, hideDone } = st, tasks = st.tasks.filter(t => !t.block), ppm = this.ppm, lo = this.LO, T = cal.todayIso();
    const pName = { ...Object.fromEntries(projects.map(p => [p.id, p.name])), cal: 'Outlook' }, marks = this.logMarks();
    const fid = st.focus && projects.some(p => p.id === st.focus) ? st.focus : null;
    const orig = d ? d.orig : this.dayList(D);
    let items = orig, dragTop = null, extra = null;
    if (d?.moved) {
      if (d.mode === 'reorder') {
        const p = this.reorderPreview(d); dragTop = this.timeMap(orig).y(p.startY) + d.dy;
        if (d.overProj || d.overDay) { extra = orig.find(i => i.id === d.id); items = dayplan.removeKeep(orig, d.id); } else items = p.order;
      } else if (d.mode === 'add' && d.over) { items = this.addPreview(d); dragTop = d.tlY; }
      else if (d.preview) items = d.preview;
    }
    const starts = dayplan.layout(items), end = dayplan.endOf(items);
    const ap = this._plan = st.auto ? this.autoPlan() : null, gList = ap && !d ? ap.place.filter(x => x.date === D) : [];
    const hi = Math.max(1200, Math.ceil((Math.max(end, ...gList.map(x => x.start + x.dur)) + 60) / 60) * 60);
    const map = this.timeMap(items), Y = map.y; this._map = map;
    const ticks = [];
    for (let m = lo; m <= hi; m += 60) ticks.push({ top: Y(m), label: cal.fmt(m).slice(0, 2) });
    const dId = d?.mode === 'add' ? d.newId : d?.id, dIdx = d?.moved ? items.findIndex(i => i.id === dId) : -1;
    const timing = d?.moved && (d.mode === 'shift' || d.mode === 'resize');
    const np = dIdx >= 0 ? items.findIndex((x, i) => i > dIdx && x.pin) : -1, stopIdx = np < 0 ? items.length : np;
    const pushes = !timing || d.mode !== 'resize' || (d.delta || 0) > (d.orig[dIdx + 1]?.gap ?? 0);
    const followers = timing && !d.alone && pushes ? stopIdx - dIdx - 1 : 0;
    const sizing = (h, w = Infinity) => { const r = Math.min(h / 2, w), y = h < 40 ? (h - 20) / 2 : 7, inset = r - Math.sqrt(Math.max(0, r * r - (r - y) * (r - y))); return { align: h < 40 ? 'center' : 'flex-start', pv: h < 40 ? '0px' : '7px', pr: Math.max(8, Math.ceil(inset) - 2) + 'px' }; };
    const missL = this.missedList(), missI = new Set(missL.map(m => m.inst)), missM = {}; missL.forEach(m => (missM[m.task] = m));
    const mk = (it, s, isD, follow, top, meta) => {
      const hov = !d && this.state.hov === it.id, h = Math.max(24, Y(s + it.dur) - Y(s) - 3), delta = isD && timing ? d.delta || 0 : 0, c = this.pc(it.project);
      const badge = d?.mode === 'resize' ? `${cal.dur(it.dur)}${followers ? ` · ${followers} follow` : ''}` : `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${cal.dur(Math.abs(delta))}${followers ? ` · ${followers} follow` : ''}`;
      return {
        id: it.id, title: it.title, hasMark: !!marks[it.task], mark: marks[it.task]?.code ?? '', markTip: marks[it.task]?.name ?? '', _s: s, _e: s + it.dur, _d: isD, left: '0', width: '100%', top, h, z: isD ? 20 : follow ? 10 : 1, ...sizing(h),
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
        meta: meta ?? `${cal.fmt(s)}–${cal.fmt(s + it.dur)} · ${cal.dur(it.dur)} · ${pName[it.project] ?? ''}${it.repeat ? ' · ↻' : ''}`,
        pinBg: it.pin ? (it.done ? c.bg : '#000000') : 'transparent', pinColor: it.pin ? (it.done ? '#000000' : c.bg) : hov ? (it.done ? c.bg : '#000000') : 'transparent', pinBorder: 'transparent',
        pinHoverBorder: it.pin ? 'transparent' : it.done ? c.bg : '#000000',
        pinTitle: it.pin ? 'Pinned — stays put when others move. Click to unpin' : 'Pin to this time',
        togglePin: e => { e.stopPropagation(); this.togglePin(it.id); },
        pinLabel: it.ev ? 'Outlook' : 'Pin',
        hasSkip: !!it.repeat && !it.done && !isD, skipTitle: this.skipLabel(D), skipColor: hov ? '#000000' : 'transparent',
        enter: () => { if (!this.state.drag && this.state.hov !== it.id) this.setState({ hov: it.id }); },
        leave: () => { if (this.state.hov === it.id) this.setState({ hov: null }); }, skip: e => { e.stopPropagation(); this.skipDay(it.task); },
        hasBadge: isD && timing, badge,
        onShift: e => this.startDrag(e, it.id, e.shiftKey ? 'shift' : 'reorder', it.pin),
        onGrip: e => this.startDrag(e, it.id, 'reorder', it.pin),
        onResize: e => this.startDrag(e, it.id, 'resize'),
        toggle: e => { e.stopPropagation(); this.doneFx(e.currentTarget.parentElement, !it.done); this.toggleDone(it.id); },
        ...(it.ev ? { _ev: true, pinTitle: 'Outlook sets this time', togglePin: e => { e.stopPropagation(); this.openEvent(it.ev); }, onResize: e => this.startDrag(e, it.id, 'reorder', true), grab: 'transparent' } : {}),
      };
    };
    const blocks = [], meets = D >= T ? items.map((it, i) => ({ it, s: starts[i] })).filter(x => x.it.ev) : [];
    items.forEach((it, i) => {
      const isD = i === dIdx; if (hideDone && it.done && !isD) return;
      const b = mk(it, starts[i], isD, followers > 0 && i > dIdx && i < stopIdx, isD && dragTop != null ? dragTop : Y(starts[i]) + 1);
      if (it.block) { const pt = tasks.filter(t => t.project === it.project && !t.repeat), nd = pt.filter(t => t.done && t.doneAt === D).length, nl = pt.filter(t => !t.done).length;
        Object.assign(b, { checkDisplay: 'none', hasSkip: false, lw: '10px', lc: '#000000', pl: '12px', meta: `${cal.fmt(starts[i])}–${cal.fmt(starts[i] + it.dur)} · ${cal.dur(it.dur)} · Project block · ${nd} done · ${nl} left`, toggle: e => e.stopPropagation() }); }
      // One of your own tasks in the way of a meeting: say so, it is yours to move.
      const hit = !it.ev && !it.done && !isD && meets.find(x => x.s < starts[i] + it.dur && starts[i] < x.s + x.it.dur); if (hit) Object.assign(b, { _hit: `Overlaps ${hit.it.title}`, lw: '6px', pl: '11px', lc: '#CC4444', meta: `Overlaps ${hit.it.title} · ${b.meta}` });
      if (missI.has(it.id) && !isD) { const c = this.pc(it.project); Object.assign(b, { bg: '#000000', border: '#CC4444', lc: '#CC4444', lw: '6px', pl: '11px', titleColor: c.bg, metaColor: '#CC4444', checkBg: '#000000', checkBorder: '#CC4444', checkHover: '#CC4444', pinColor: it.pin ? '#CC4444' : 'transparent', pinBg: 'transparent', meta: `Missed · reschedule · ${b.meta}` }); }
      if (fid && it.project !== fid && !isD && st.peek !== it.id) { const c = this.pc(it.project); Object.assign(b, { bg: '#15151F', border: '#2E2E44', lc: '#2E2E44', lw: '1px', pl: '10px', checkDisplay: 'none', titleColor: '#7777AA', metaColor: '#7777AA', deco: 'none', hasSkip: false, grab: 'transparent', cursor: 'pointer', opacity: it.done ? .5 : 1,
        pinDisplay: it.pin ? 'flex' : 'none', pinBg: c.bg, pinColor: '#000000', pinBorder: 'transparent', pinHoverBorder: 'transparent', pinTitle: 'Pinned', togglePin: e => e.stopPropagation(),
        onShift: e => { e.stopPropagation(); this.setState({ peek: it.id }); }, onResize: e => { e.stopPropagation(); this.setState({ peek: it.id }); }, enter: () => {}, leave: () => {} }); }
      else if (fid && st.peek === it.id) { const lv = b.leave; b.leave = () => { lv(); if (!this.state.drag && this.state.peek === it.id) this.setState({ peek: null }); }; }
      blocks.push(b);
    });
    this.faintEvents(D).forEach(e => blocks.push({ ...mk({ id: 'f-' + e.id, title: this.evTitle(e), dur: e.dur, project: 'cal', ev: e.id, pin: true }, e.start, false, false, Y(e.start) + 1, `${cal.fmt(e.start)}–${cal.fmt(e.start + e.dur)} · Outlook`), z: 0, bg: '#000000', border: '#555577', lc: '#555577', titleColor: '#9999CC', metaColor: '#7777AA', checkDisplay: 'none', pinDisplay: 'none', cursor: 'pointer', onShift: ev => this.tapEvent(ev, e.id), onResize: ev => this.tapEvent(ev, e.id), enter: () => {}, leave: () => {} }));
    {
      const bs = blocks.filter(b => !b._d).sort((a, b) => a._s - b._s || a._e - b._e);
      let grp = [], lanes = [], gEnd = -1;
      const flush = () => { const n = lanes.length; if (n > 1) grp.forEach(b => { b.left = `calc(${b._lane * 100 / n}% + ${b._lane ? 2 : 0}px)`; b.width = `calc(${100 / n}% - ${n > 1 ? 2 : 0}px)`; const tw = this.tlRef.current?.offsetWidth; if (tw) { const w = tw / n - 2; b.pr = sizing(b.h, w).pr; const base = 16 + 18 + 16 + 35 + parseInt(b.pr); if (b.hasSkip && base + 42 > w) b.hasSkip = false; if (base > w || ((b._ev || b._hit) && w < 300)) b.pinDisplay = 'none'; if (b._hit) { b.meta = w < 300 ? '' : b._hit; if (w < 420) b.hasSkip = false; } } }); grp = []; lanes = []; };
      bs.forEach(b => {
        if (b._s >= gEnd) { flush(); gEnd = -1; }
        let k = lanes.findIndex(e => e <= b._s); if (k < 0) { k = lanes.length; lanes.push(0); }
        lanes[k] = b._e; b._lane = k; grp.push(b); gEnd = Math.max(gEnd, b._e);
      });
      flush();
    }
    const landIt = dIdx >= 0 && !extra ? items[dIdx] : null, landS = landIt ? starts[dIdx] : 0;
    this._land = landIt ? { on: true, top: Y(landS), h: Math.max(24, Y(landS + landIt.dur) - Y(landS) - 1), start: cal.fmt(landS), end: cal.fmt(landS + landIt.dur) } : { on: false, top: 0, h: 0, start: '', end: '' };
    if (extra) blocks.push(mk(extra, 0, true, false, dragTop, d.overProj ? `Unschedule → ${pName[extra.project] ?? 'projects'}` : `Move → ${cal.short(d.overDay)}`));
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
    const todayStarts = dayplan.layout(todayList);
    const card0 = (t, meta, draggable) => {
      const T0 = D, everyDone = t.repeat?.every && t.lastDone === T0, isDone = t.repeat?.days ? !!todayList.find(i => i.task === t.id)?.done : t.repeat ? !!everyDone : !!t.done;
      const base = card1(t, meta, draggable && !(isDone && !t.repeat)), isP = pre && pre.id === t.id;
      const o = {
        ...base, id: t.id, ty: preTy(t.id), z: isP ? 5 : 1, trans: isP ? 'none' : pre ? 'transform 160ms cubic-bezier(.2,.7,.3,1)' : 'none',
        shadow: isP ? '0 8px 22px rgba(0,0,0,.18)' : 'none', border: isP ? '#FF9900' : base.border,
        ...(isDone ? { bg: '#1A1A1A', border: isP ? '#FF9900' : '#333333', titleColor: '#9999CC', deco: 'none', opacity: 1 } : {}),
        rowPad: '0 2px 0 4px', rowRadius: '4px', hasCheck: true, checkC: this.pc(t.project).border, checkBg: isDone ? this.pc(t.project).border : 'transparent', rowBg: isP ? '#111111' : 'transparent', check: isDone ? '✓' : '',
        checkTitle: t.repeat ? `Done ${(cal.rel(D) ?? cal.short(D)).toLowerCase()}` : 'Mark complete (e.g. delegated)',
        toggle: e => { e.stopPropagation(); this.doneFx(e.currentTarget.closest('[data-card-id]'), !isDone); this.toggleTask(t.id); },
        onGrip: e => this.startDrag(e, t.id, 'preorder'),
        ...(xp && xp.id === t.id ? { opacity: .45 } : {}),
        ...(xp && xp.xBefore === t.id ? { shadow: '0 -4px 0 0 #FF9900' } : xp && xp.xAfter === t.id ? { shadow: '0 4px 0 0 #FF9900' } : {}),
      };
      return { ...o, lc: base.lc, pl: base.pl };
    };
    const card1 = (t, meta, draggable) => { const r = card2(t, meta, draggable), c = this.pc(t.project), mk = marks[t.id]; return { ...r, hasMark: !!mk, mark: mk?.code ?? '', markTip: mk?.name ?? '', markBg: mk?.color ?? '#9999CC', lw: t.repeat ? '16px' : '6px', pl: t.repeat ? '8px' : '10px', lc: draggable ? c.border : '#444444' }; };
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
    const wdD = cal.parse(D).getDay(), hideOff = this.props.offDayRoutines === 'hide';
    const offDay = t => !!t.repeat?.days && !cal.occurs(t.repeat, D) && !todayList.some(i => i.task === t.id);
    const projList = projects.filter(p => ql || st.showDoneProj || !p.done).map((p, pi) => {
      const nameHit = ql && qm(p.name);
      const nClear = tasks.filter(t => t.project === p.id && !t.repeat && t.done && !this.isArch(t, T)).length;
      const pt = tasks.filter(t => t.project === p.id && !this.isArch(t, T) && !(hideDone && !t.repeat && t.done) && !(hideOff && !ql && offDay(t)) && (!ql || nameHit || qm(t.title)));
      if (ql && !nameHit && !pt.length) return null;
      const shut = !ql && (p.collapsed || p.done);
      this._visible[p.id] = shut ? [] : pt.map(t => t.id);
      const cards = pt.map(t => {
        const s = sched[t.id], up = s?.find(x => x.date >= T) ?? s?.[s.length - 1];
        if (t.repeat) { const k = todayList.findIndex(i => i.task === t.id); if (k < 0) { if (offDay(t)) { const nd = cal.nextOn(t.repeat.days, D); return { ...card0(t, `Next ${nd ? (cal.rel(nd) ?? this.WD[cal.parse(nd).getDay()]) : '—'} · ↻ ${cal.repLabel(t.repeat)}`, true), bg: 'transparent', borderStyle: 'dashed', titleColor: '#9999CC', opacity: .75 }; } const nx = s?.find(x => x.date > T); if (!nx) { const ur = card0(t, `${cal.dur(t.dur)} · ↻ ${cal.repLabel(t.repeat)}`, true); return ur.bg === '#1A1A1A' || (pre && pre.id === t.id) ? ur : pill(ur, t); } const cn = card0(t, `→ ${cal.short(nx.date)} ${cal.fmt(nx.start)} · ↻`, true); return cn.bg === '#1A1A1A' ? cn : { ...cn, bg: 'transparent', borderStyle: 'dashed' }; } const cd = card0(t, `● ${cal.fmt(todayStarts[k])} · ${cal.dur(t.dur)} · ↻`, true); return cd.bg === '#1A1A1A' ? cd : { ...cd, bg: 'transparent', borderStyle: 'dashed' }; }
        if (missM[t.id] && !(pre && pre.id === t.id)) { const m = missM[t.id], mi = s?.find(x => x.date === m.date); return { ...pill(card0(t, `Missed ${cal.rel(m.date) ?? cal.short(m.date)}${mi ? ` ${cal.fmt(mi.start)}` : ''}`, true), t), rowBg: '#CC4444', title: t.title, cursor: 'grab' }; }
        if (missM[t.id]) return card0(t, 'Missed', true);
        if (s?.length) return card0(t, `${cal.short(up.date)} · ${cal.fmt(up.start)}`, false);
        if (!t.done) unsched++;
        const uc = card0(t, t.done ? `${cal.dur(t.dur)} · done` : cal.dur(t.dur), true);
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
        toggleDone: () => this.commit({ projects: this.state.projects.map(x => x.id === p.id ? this.flipDone(x) : x) }), chevRot: p.collapsed ? -90 : 0, collapseTitle: p.collapsed ? 'Expand' : 'Collapse',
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
        addKey: e => { if (e.key === 'Escape') { e.target.textContent = ''; return e.target.blur(); } if (e.key !== 'Enter') return; e.preventDefault(); if (!e.target.textContent.trim()) return; const { title, dur } = entry.parseEntry(e.target.textContent); e.target.textContent = ''; const nt = this.newTask(title, dur, p.id); this.commit({ tasks: p.addBottom ? [...this.state.tasks, nt] : [nt, ...this.state.tasks] }); },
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
    }).map(t => { const m = missM[t.id]; if (!m) return { t, ...this.dueInfo(t, D) }; const di = this.dueInfo(t, D); return { t, show: true, tag: `Missed ${cal.rel(m.date) ?? cal.short(m.date)}${di.tag ? ` · ${di.tag}` : ''}`, tone: 'red', sort: Math.min(di.sort, -200) }; }).filter(x => x.show).sort((a, b) => a.sort - b.sort);
    const tone = { red: ['#CC6666', '#000000'], amber: ['#FF9966', '#000000'], plain: ['#333333', '#FFCC99'] };
    const week = cal.weekOf(D).map(iso => {
      const l = iso === D ? items : this.dayList(iso), mins = l.reduce((a, b) => a + b.dur, 0), done = l.filter(x => x.done).length;
      const sel = iso === D, drop = d?.moved && d.overDay === iso, isT = iso === T, ac = ap ? ap.place.filter(x => x.date === iso).length : 0;
      return {
        wd: this.WD[cal.parse(iso).getDay()], num: cal.parse(iso).getDate(), deco: isT ? 'underline' : 'none',
        bg: drop ? '#000000' : sel ? '#FF9900' : iso < T ? '#CC99CC' : '#9999CC', color: drop ? '#FF9900' : '#000000',
        border: drop ? '#FF9900' : 'transparent', borderStyle: drop ? 'dashed' : 'solid',
        track: 'rgba(0,0,0,.3)', bar: drop ? '#FF9900' : '#000000', barW: `${Math.min(100, mins / 600 * 100)}%`,
        meta: drop ? (d.mode === 'add' ? 'Add here' : 'Move here') : (l.length ? `${done}/${l.length} · ${cal.dur(mins)}` : '—') + (ac ? ` +${ac}` : ''),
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
      projPos: 'static', projMaxH: 'none', projMaxW: 'none', projW: '100%', projFlex: wide ? '1 1 0' : 'none',
      panelDisplay: 'flex', panelMaxW: wide ? '70vw' : 'none', panelW: wide ? `min(${st.projW}px, calc(100% - 420px))` : '100%', panelFlex: wide ? 'none' : '1 1 100%', logFlex: wide ? '1 1 0' : 'none', logH: wide ? 'auto' : '70vh', rowGap: wide ? '0' : '28px', wide,
      ...(() => { const ph = !!st.phone, slim = !ph && wide && !!st.mini, lg = !ph && this.logSide === 'left', sh = ph && !!st.sheet, sat = 'max(8px, env(safe-area-inset-top))';
        const base = { phone: ph, railDisplay: ph ? 'none' : 'flex', railFull: !slim, railSlim: slim, railW: slim ? '72px' : '170px', unfoldPad: slim ? '0 8px 5px' : '0 12px 5px', unfoldDir: slim ? 'column' : 'row', unfoldGap: slim ? '0' : '8px', unfoldFont: slim ? '600 14px/1.2' : '600 16px/1.2', railTopH: slim ? '44px' : '64px', elbowDisplay: ph ? 'none' : 'block', bodyPad: ph ? '0' : slim ? '26px 0 0 28px' : '26px 0 0 34px', showHandle: wide && !ph && !this.panelFolded, headWrap: ph ? 'normal' : 'nowrap', logLeftRad: wide ? '0' : '0 13px 13px 0', ...(this.panelFolded ? { panelDisplay: 'none' } : {}), ta: ph ? 'pan-y' : 'none', rowH: ph ? 44 : 30, addLh: ph ? 38 : 24, searchH: ph ? 40 : 34, projHeadH: ph ? 32 : 26, projTop: '16px', projBottom: 'auto', projZ: 'auto', projDisplay: lg ? 'none' : 'flex', ...(lg && wide ? { panelW: `max(300px, min(${st.projW}px, calc(100% - 420px)))` } : {}), projPadIn: '6px', projRad: '8px', projShadow: 'none', phStripRef: this.phStripRef, moreOn: false, menuBtnH: ph ? 44 : 32, menuBtnR: ph ? 22 : 16, swS: ph ? 32 : 20, swGap: ph ? 8 : 4 };
        if (!ph) return base;
        const shut = fn => () => { this.setState({ more: false }); fn(); };
        const scrollSheet = due => setTimeout(() => { const el = this.projRef.current, s = el?.querySelector('[data-ph-search]'); if (el) el.scrollTop = due || !s ? 0 : Math.max(0, s.offsetTop - 14); }, 0);
        return { ...base, panelDisplay: 'contents', showMini: false, headDisplay: 'none', rootH: '100dvh', rootPad: sat + ' 10px 0', projPos: 'fixed', projTop: 'calc(' + sat + ' + 106px)', projBottom: 'calc(54px + max(10px, env(safe-area-inset-bottom)))', projZ: 60, projDisplay: sh ? 'flex' : 'none', projW: '100%', projMaxW: 'none', projFlex: 'none', projPadIn: '14px 12px 24px', projRad: '0 22px 0 0', projShadow: '0 -2px 0 #9999CC',
          phTitle: cal.parse(D).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
          moreOn: !!st.more, toggleMore: () => this.setState({ more: !this.state.more }),
          toggleSheet: () => { const o = !this.state.sheet; this.setState({ sheet: o, composer: null }); if (o) scrollSheet(false); },
          sheetBtnLabel: sh ? 'Close' : 'Projects', sheetBtnBg: sh ? '#FFCC99' : '#9999CC', phUnsched: String(unsched), dueLabel: 'Due ' + tray.length,
          openDue: () => { this.setState({ sheet: true, composer: null }); scrollSheet(true); },
          addTask: () => { const L = this.dayList(D), ls = dayplan.layout(L), nowR = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15; let S = D === T ? Math.max(lo, nowR) : (L.length ? dayplan.endOf(L) : 540);
            L.forEach((x, i) => { if (ls[i] <= S && ls[i] + x.dur > S) S = ls[i] + x.dur; }); let ns = Infinity; L.forEach((x, i) => { if (ls[i] >= S) ns = Math.min(ns, ls[i]); });
            this.setView?.('day'); this.setState({ sheet: false, more: false, composer: { S, room: ns - S, project: this.state.composer?.project ?? projects[0]?.id } }, () => { const sc = this.tlScrollRef.current; if (sc && this._map?.y) sc.scrollTop = Math.max(0, this._map.y(S) - 60); }); },
          phPrev: shut(() => this.setState({ day: cal.shift(D, -7), edit: null })), phNext: shut(() => this.setState({ day: cal.shift(D, 7), edit: null })), phAuto: shut(() => this.openAuto('all')), phLog: shut(() => this.setState({ doneLog: true, edit: null, composer: null })), phHide: shut(() => this.commit({ hideDone: !hideDone })) }; })(),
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
      ...(() => { const nm = new Set(this.missedList().map(m => m.task)).size, k = unsched + nm; return { backlogLabel: `${unsched} unscheduled${nm ? ` · ${nm} missed` : ''}`, hasAutoLink: k > 0, autoCount: k, autoRailLabel: k ? `Auto-sched · ${k}` : 'Auto-sched' }; })(),
      openAuto: () => this.openAuto('all'),
      ghosts: gList.map(x => { const c = this.pc(x.project).bg; return { top: Y(x.start) + 1, h: Math.max(24, Y(x.start + x.dur) - Y(x.start) - 3), c, bg: c + '26', title: x.title, meta: `${cal.fmt(x.start)}–${cal.fmt(x.start + x.dur)} · ${cal.dur(x.dur)}${x.reflow ? ' · reflow' : ''}` }; }),
      ...this.autoVals(),
      q: st.q || '', hasQ: !!ql, noMatches: !!ql && !projList.length,
      setQ: e => this.setState({ q: e.target.value }), clearQ: () => this.setState({ q: '' }), qKey: e => { if (e.key === 'Escape') { this.setState({ q: '' }); e.target.blur(); } },
      hasTray: tray.length > 0, trayCount: tray.length,
      tray: tray.map(({ t, tag, tone: tn }) => ({ ...card(t, '', true), title: `${t.title} · ${st.projects.find(p => p.id === t.project)?.name ?? ''}${tag ? ` · ${tag}` : ''}`, markDone: e => { e.stopPropagation(); this.doneFx(e.currentTarget.parentElement, true); this.toggleTask(t.id); }, doneTitle: `Done ${(cal.rel(D) ?? cal.short(D)).toLowerCase()}`, h: Math.max(46, t.dur * ppm - 3), align: 'flex-start', pad: '6px 8px', dur: cal.dur(t.dur), tag, tagText: tn === 'plain' ? '#9999CC' : tone[tn][0], hasSkip: !!t.repeat, skipLabel: D === T ? 'Skip today' : 'Skip', skip: e => { e.stopPropagation(); this.skipDay(t.id); }, skipColor: this.state.hov === 'tray-' + t.id ? '#9999CC' : 'transparent', skipBorder: 'transparent', enter: () => { if (!this.state.drag && this.state.hov !== 'tray-' + t.id) this.setState({ hov: 'tray-' + t.id }); }, leave: () => { if (this.state.hov === 'tray-' + t.id) this.setState({ hov: null }); } })),
      newProjectKey: e => { if (e.key === 'Escape') { e.target.textContent = ''; return e.target.blur(); } if (e.key !== 'Enter') return; e.preventDefault(); if (!e.target.textContent.trim()) return; const name = e.target.textContent.trim(); e.target.textContent = ''; this.commit({ projects: [...projects, { id: this.uid('p'), name, color: projects.length % (this.PAL.length - 1) }] }); },
      hasGhost: gOn, ghostX: gOn ? d.x - d.offX : 0, ghostY: gOn ? d.y - d.offY : 0,
      ghostW: gOn ? d.w : 0, ghostH: gh, ghostAlign: gh < 40 ? 'center' : 'flex-start', ghostPad: gh < 40 ? '0 8px' : '7px 8px',
      ghostBg: gOn ? this.pc(xp ? xp.xproj : d.task.project).bg : '#111111', ghostTitle: gOn ? d.task.title : '', ghostLw: gOn && d.task.repeat ? '6px' : '1.5px', ghostPl: gOn && d.task.repeat ? '8px' : '12.5px', ghostDur: gOn ? (xp ? `→ ${pName[xp.xproj] ?? ''}` : cal.dur(d.task.dur)) : '',
      stardate: (() => { const x = cal.parse(D); return x.getFullYear() + '.' + String(Math.round((x - new Date(x.getFullYear(), 0, 0)) / 864e5)).padStart(3, '0'); })(), dayTitle: cal.parse(D).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }),
      ...(() => { const ks = st.view === 'span' || st.view === 'log' ? [] : this.kickList(D), names = [...new Set(ks.map(x => x.w.name))]; return { kickOn: ks.length > 0, kickLabel: `Kick ${ks.length} out → ${names.length === 1 && names[0] !== 'usual time' ? names[0] : 'usual times'}`, kickTip: `Move ${ks.length} routine${ks.length === 1 ? '' : 's'} that drifted into another window back to their usual time: ${ks.map(x => x.it.title).join(', ')}`, kickOut: () => this.kickOut(D) }; })(),
      ...(() => { const dl = this.dayList(D), r = dl.reduce((a, i) => a + (i.repeat ? i.dur : 0), 0), tot = dl.reduce((a, i) => a + i.dur, 0), pc = tot ? Math.round(r * 100 / tot) : 0; return { routineLabel: cal.dur(r) + ' · ' + pc + '%', progressLabel: cal.dur(tot - r), routinePct: pc }; })(),
      ...(() => { const m = st.menu, mp = m && projects.find(x => x.id === m.id); const close = () => this.setState({ menu: null }); const upd = fn => { this.commit({ menu: null, projects: this.state.projects.map(x => x.id === m.id ? fn(x) : x) }); };
        return { hasMenu: !!mp, ...(st.phone ? { menuL: '0', menuT: 'auto', menuR: '0', menuB: '0', menuW: 'auto', menuScrim: 'rgba(0,0,0,.6)' } : { menuL: (m?.x ?? 0) + 'px', menuT: (m?.y ?? 0) + 'px', menuR: 'auto', menuB: 'auto', menuW: '200px', menuScrim: 'transparent' }), menuName: mp?.name ?? '', menuDeadline: mp?.deadline ?? '', menuWins: mp ? this.acfg.wins.map(w => { const on = this.projWin(mp).includes(w.id); return { name: w.name, tip: `${[1, 2, 3, 4, 5, 6, 0].filter(k => w.days.includes(k)).map(k => this.WD[k]).join(' ')} · ${cal.fmt(w.s)}–${cal.fmt(w.e)}`, bg: on ? '#99CCFF' : '#111111', color: on ? '#000000' : '#99CCFF', border: on ? '#99CCFF' : '#555577', pick: () => this.toggleWin(m.id, w.id) }; }) : [], menuSetDeadline: e => { const v = e.target.value || null; this.commit({ projects: this.state.projects.map(x => x.id === m.id ? { ...x, deadline: v } : x) }); }, closeMenu: e => { e?.preventDefault?.(); close(); },
          menuRename: () => this.setState({ menu: null, renaming: m.id }), menuImport: () => this.setState({ menu: null, importFor: m.id, importText: '' }), menuFocusLabel: st.focus === m?.id ? 'Show all projects' : 'Show only this in timeline', menuToggleFocus: () => this.setFocus(this.state.focus === m.id ? null : m.id), menuCollapseLabel: mp?.collapsed ? 'Expand' : 'Collapse',
          menuToggleCollapse: () => { const id = m.id; close(); this.animToggle(id); },
          menuDoneLabel: mp?.done ? 'Reopen project' : 'Mark complete', menuToggleDone: () => upd(x => this.flipDone(x)),
          menuDelete: () => { close(); this.deleteProject(m.id); },
          menuColors: this.PAL.map((c, i) => ({ bg: c[0], ring: (mp?.color ?? this.PAL.length - 1) % this.PAL.length === i ? '#FFFFFF' : 'transparent', pick: () => upd(x => ({ ...x, color: i })) })) }; })(),
      endRename: () => this.setState({ renaming: null }),
      ...(() => { const pid = st.importFor, ip = pid && projects.find(x => x.id === pid); const lines = this.importLines(st.importText);
        const close = () => this.setState({ importFor: null, importText: '' });
        const go = () => { if (!lines.length || !ip) return; this.importTasks(lines, pid); close(); };
        return { hasImport: !!ip, importName: ip?.name ?? '', importText: st.importText ?? '', importRef: this.importRef, setImportText: e => this.setState({ importText: e.target.value }),
          importHint: (lines.length ? `${lines.length} task${lines.length > 1 ? 's' : ''} · ` : '') + 'Optional: 45m · tomorrow / Fri / 12 Oct · 14:30 / 2pm · | notes', importOpacity: lines.length ? 1 : 0.5,
          closeImport: close, doImport: go, copyLabel: st.copied ? 'Copied ✓' : 'Copy LLM format',
          copyFormat: () => { const txt = entry.importSpec(ip?.name); const done = () => { this.setState({ copied: true }); clearTimeout(this._cpT); this._cpT = setTimeout(() => this.setState({ copied: false }), 1600); };
            (navigator.clipboard?.writeText(txt) ?? Promise.reject()).then(done, () => { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); done(); }); }, importKey: e => { if (e.key === 'Escape') close(); else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } } }; })(),
      hasRel: !!cal.rel(D), relLabel: cal.rel(D) ?? '', colTitle: cal.rel(D) ?? cal.parse(D).toLocaleDateString('en-GB', { weekday: 'long' }),
      doneLabel: `${nDone}/${items.length} done`,
      readouts: this.props.readouts === false ? [] : (() => { const p2 = n => String(n).padStart(2, '0'), bk = this.dayList(D).reduce((a, i) => a + i.dur, 0); return [
        { label: 'Open', num: p2(items.length - nDone), bg: '#CC99CC', tip: 'Tasks left today' },
        { label: 'Done', num: p2(nDone), bg: '#FF9900', tip: 'Tasks finished today' },
        { label: 'Booked h', num: p2(Math.round(bk / 60)), bg: '#9999CC', tip: `${bk} min booked today` },
        { label: 'Unsched', num: p2(unsched), bg: '#FF9966', tip: 'Tasks not on any day yet' }]; })(),
      spanLabel: starts.length ? `${cal.fmt(starts[0])}–${cal.fmt(end)}` : 'empty',
      hideLabel: hideDone ? 'Done hidden' : 'Hide done', hideBg: hideDone ? '#FFCC99' : '#CC6666', hideColor: '#000000',
      toggleHide: () => this.commit({ hideDone: !hideDone }),
      hasDoneProj: nDoneProj > 0, doneProjVerb: st.showDoneProj ? 'Hide' : 'Show', doneProjCount: `${nDoneProj} done`, doneProjTip: `${st.showDoneProj ? 'Hide' : 'Show'} ${nDoneProj} completed project${nDoneProj === 1 ? '' : 's'}`, doneProjLabel: st.showDoneProj ? 'Hide completed' : `Show completed (${nDoneProj})`,
      toggleDoneProj: () => this.commit({ showDoneProj: !st.showDoneProj }),
      prevWeek: () => this.setState({ day: cal.shift(D, -7), edit: null }), nextWeek: () => this.setState({ day: cal.shift(D, 7), edit: null }),
      goToday: () => this.setState({ day: T, edit: null }),
      dragHint: followDef ? 'shift it + everything after' : 'shift it alone',
      altHint: followDef ? 'shift it alone' : 'shift it + everything after',
      landOn: this._land.on, landTop: this._land.top, landH: this._land.h, landStart: this._land.start, landEnd: this._land.end,
      nowOn: D === T && nowM >= lo && nowM <= hi, nowTop: (this._nowTop = D === T && nowM >= lo && nowM <= hi ? Y(nowM) : null, Y(nowM)), nowLabel: cal.fmt(nowM),
      nowLineC: !d && this.state.hov && blocks.some(b => b.id === this.state.hov && b._s <= nowM && nowM < b._e) ? 'rgba(153,204,255,0)' : '#99CCFF',
      stop: e => e.stopPropagation(),
      ...(() => { const fp = projects.find(p => p.id === st.focus); return { focusOn: !!fp, focusName: fp?.name ?? '', focusC: fp ? this.pc(fp.id).bg : '#FFCC99', clearFocus: () => this.setFocus(null) }; })(),
      phInput: e => { const el = e.currentTarget; if (!el.textContent.trim() && el.innerHTML !== '') el.innerHTML = ''; },
      tlClick: e => {
        if (e.target !== e.currentTarget || this.state.drag || Date.now() - (this._dragEnd ?? 0) < 400) return;
        const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
        const tm = this._map.inv(y), L = this.dayList(D), ls = dayplan.layout(L);
        let pe = lo, ns = Infinity;
        L.forEach((x, i) => { const s = ls[i], e2 = s + x.dur; if (e2 <= tm) pe = Math.max(pe, e2); if (s >= tm) ns = Math.min(ns, s); });
        const S = Math.max(pe, lo + Math.floor((tm - lo) / 15) * 15), room = ns - S;
        this.setState({ composer: { S, room, project: this.state.composer?.project ?? projects[0]?.id } });
      },
      hasComposer: !!comp, compTop: comp ? Y(comp.S) : 0, compTime: comp ? cal.fmt(comp.S) : '', compProject: comp?.project ?? '',
      compProjectChange: e => this.setState({ composer: { ...this.state.composer, project: e.target.value } }),
      closeComposer: () => this.setState({ composer: null }),
      compKey: e => {
        if (e.key === 'Escape') return this.setState({ composer: null });
        if (e.key !== 'Enter' || !e.target.value.trim()) return;
        const c = this.state.composer, raw = e.target.value.trim(), pe = entry.parseEntry(raw), title = pe.title;
        const explicit = pe.title.length < raw.length, dur = !explicit && c.room >= 5 && c.room < pe.dur ? c.room : pe.dur;
        const t = this.newTask(title, dur, c.project ?? projects[0]?.id);
        const list = dayplan.insertAt(this.dayList(D), { id: this.uid('i'), task: t.id, gap: 0, done: false, dur }, c.S);
        this.commit({ tasks: [...this.state.tasks, t], days: { ...this.state.days, [D]: dayplan.strip(list) }, composer: null });
      },
      hasEdit: !!ed, ed: ed ?? {}, edW: wide && !st.phone ? '380px' : '100%',
      ...this.logVals(pName), ...this.logbookVals(sched, pName), ...this.calVals(), isDemo: store.isDemo(),
      closeEdit: () => this.setState({ edit: null }),
    };
  }
};
