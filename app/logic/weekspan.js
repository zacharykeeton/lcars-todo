// The week, work-week and span views: their values for the template and their own dragging.
import * as cal from '../lib/dates.js';
import * as dayplan from '../lib/dayplan.js';
const React = window.React;

export const WeekSpan = Base => class WeekSpan extends Base {
  spanRef = el => {
    this._spRO?.disconnect(); if (!el || !window.ResizeObserver) return;
    this._spRO = new ResizeObserver(() => { const w = Math.round(el.clientWidth - 132); if (w > 0 && Math.abs(w - (this.state.spanW || 0)) > 2) this.setState({ spanW: w }); });
    this._spRO.observe(el);
  };
  wkHit(x, y) {
    const v = this.state.view, el = this.wkRef.current; if ((v !== 'wweek' && v !== 'week') || !el) return null;
    const r = el.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top - 20 || y > r.bottom) return null;
    const days = cal.weekOf(this.state.day).slice(0, v === 'week' ? 7 : 5), k = Math.max(0, Math.min(days.length - 1, Math.floor((x - r.left) / (r.width / days.length))));
    const S = Math.max(this.LO, Math.min(1440 - 15, this.LO + Math.round((y - r.top) / this.wkPpm / this.snap) * this.snap));
    return { k, day: days[k], S };
  }
  get wkPpm() { return 1.1; }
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
      if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; moved = true; if (inst.ev) return; // its time is Outlook's
      this.setState({ wkDrag: { inst: inst.id, from: day, dur: inst.dur, project: inst.project, hit: this.wkHit(ev.clientX, ev.clientY - offY) } });
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      const wd = this.state.wkDrag; this._dragEnd = Date.now();
      if (inst.ev) return moved ? undefined : this.openEvent(inst.ev);
      if (!moved) { this.setState({ wkDrag: null, day, edit: inst.block ? null : { task: inst.task, inst: inst.id } }); return this.setView('day'); }
      if (!wd?.hit) return this.setState({ wkDrag: null });
      const { day: to, S } = wd.hit, st = this.state;
      if (to === day) {
        const l = this.dayList(day), it = l.find(x => x.id === inst.id); if (!it) return this.setState({ wkDrag: null });
        const rest = dayplan.removeKeep(l, inst.id), nl = it.pin ? dayplan.forceAt(rest, { ...it, at: S }, S) : dayplan.insertAt(rest, { ...it }, S);
        return this.commit({ wkDrag: null, days: { ...st.days, [day]: dayplan.strip(nl) } });
      }
      this.commit({ wkDrag: null, ...(this.movePatch(inst.id, day, to, S) ?? {}) });
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  wkVals() {
    const st = this.state, v = st.view; if (v !== 'wweek' && v !== 'week') return { wkOn: false, wkCols: [], wkTicks: [], wkH: 0 };
    const T = cal.todayIso(), D = st.day, ppm = this.wkPpm, lo = this.LO, days = cal.weekOf(D).slice(0, v === 'week' ? 7 : 5);
    const d = st.drag, wd = st.wkDrag, fid = st.focus && st.projects.some(p => p.id === st.focus) ? st.focus : null, nowM = this.nowMin();
    const lists = days.map(x => { const l = this.dayList(x); return { l, s: dayplan.layout(l) }; });
    let hi = 1200; lists.forEach(({ l, s }) => l.forEach((it, i) => (hi = Math.max(hi, s[i] + it.dur))));
    hi = Math.min(1440, Math.ceil((hi + 30) / 60) * 60);
    const Y = m => (m - lo) * ppm, ticks = [];
    for (let m = lo; m <= hi; m += 60) ticks.push({ top: Y(m), label: cal.fmt(m).slice(0, 2) });
    const drop = d?.moved && d.mode === 'add' && d.wkHit ? { k: d.wkHit.k, S: d.wkHit.S, dur: d.task.dur } : wd?.hit ? { k: wd.hit.k, S: wd.hit.S, dur: wd.dur } : null;
    const cols = days.map((day, k) => {
      const { l, s } = lists[k], isT = day === T, wdy = cal.parse(day);
      const raw = l.map((it, i) => ({ it, S: s[i], E: s[i] + it.dur })).filter(x => !(st.hideDone && x.it.done)).sort((a, b) => a.S - b.S), tiny = x => x.it.dur * ppm < 22 && wd?.inst !== x.it.id, bs = [];
      for (let i = 0; i < raw.length;) { // runs of tiny back-to-back tasks collapse into one summary block
        let j = i; if (tiny(raw[i])) while (j + 1 < raw.length && tiny(raw[j + 1]) && raw[j + 1].S - raw[j].E <= 5) j++;
        if (j > i) { const run = raw.slice(i, j + 1), one = new Set(run.map(x => x.it.project)).size === 1; bs.push({ S: run[0].S, E: Math.max(run[j - i].E, run[0].S + 20 / ppm), sum: run, one }); } else bs.push(raw[i]);
        i = j + 1;
      }
      this.faintEvents(day).forEach(e => bs.push({ it: { id: 'f-' + e.id, title: this.evTitle(e), dur: e.dur, project: 'cal', ev: e.id, faint: true }, S: e.start, E: e.start + e.dur })); bs.sort((a, b) => a.S - b.S);
      let lanes = [], grp = [], gEnd = -1; const flush = () => { const n = lanes.length; grp.forEach(b => { b.n = n; }); grp = []; lanes = []; };
      bs.forEach(b => { if (b.S >= gEnd) { flush(); gEnd = -1; } let j = lanes.findIndex(e => e <= b.S); if (j < 0) { j = lanes.length; lanes.push(0); } lanes[j] = b.E; b.lane = j; grp.push(b); gEnd = Math.max(gEnd, b.E); }); flush();
      const blocks = bs.map(({ it, S, E, lane, n, sum, one }) => {
        if (sum) { const quiet = fid && !sum.some(x => x.it.project === fid), c = quiet ? { bg: '#15151F' } : fid ? this.pc(fid) : one ? this.pc(sum[0].it.project) : { bg: '#9999CC' }, h = Math.max(18, (E - S) * ppm - 2), big = h >= 34, nd = sum.filter(x => x.it.done).length;
          return { id: 'sum-' + sum[0].it.id, top: Y(S) + 1, h, left: `calc(${lane * 100 / n}% + ${lane ? 2 : 0}px)`, width: `calc(${100 / n}% - ${n > 1 ? 2 : 0}px)`, bg: c.bg, border: quiet ? '#2E2E44' : c.bg, lw: '1.5px', lc: quiet ? '#2E2E44' : c.bg, titleColor: quiet ? '#7777AA' : '#000000', metaColor: quiet ? '#7777AA' : '#000000', opacity: 1,
            title: `${sum.length} tasks · ${cal.fmt(S)}–${cal.fmt(sum[sum.length - 1].E)}`, meta: nd ? `${nd} done` : '', showMeta: big && nd > 0, pv: big ? '3px' : '0px', align: big ? 'flex-start' : 'center',
            tip: sum.map(x => `${cal.fmt(x.S)} ${x.it.title}`).join('\n') + '\nClick to open day', down: e => { e.stopPropagation(); this.setState({ day }); this.setView('day'); } }; }
        const c = this.pc(it.project), h = Math.max(18, it.dur * ppm - 2), quiet = fid && it.project !== fid, big = h >= 34;
        return { id: it.id, top: Y(S) + 1, h, left: `calc(${lane * 100 / n}% + ${lane ? 2 : 0}px)`, width: `calc(${100 / n}% - ${n > 1 ? 2 : 0}px)`,
          bg: quiet ? '#15151F' : it.done ? '#000000' : c.bg, border: quiet ? '#2E2E44' : c.bg, lw: it.block ? '6px' : '1.5px', lc: quiet ? '#2E2E44' : it.block ? '#000000' : c.bg,
          titleColor: quiet ? '#7777AA' : it.done ? c.bg : '#000000', metaColor: quiet ? '#7777AA' : it.done ? '#9999CC' : '#000000', opacity: wd?.inst === it.id ? .35 : 1,
          title: it.title, meta: `${cal.fmt(S)}–${cal.fmt(S + it.dur)}${it.block ? ' · block' : ''}`, showMeta: big, pv: big ? '3px' : '0px', align: big ? 'flex-start' : 'center',
          tip: `${it.title} · ${cal.fmt(S)}–${cal.fmt(S + it.dur)} · ${it.ev ? 'from Outlook · click for more' : 'drag to move · click to open day'}`, down: e => this.startWkDrag(e, it, day), ...(it.faint ? { bg: '#000000', border: '#555577', lc: '#555577', titleColor: '#9999CC', metaColor: '#7777AA' } : {}) };
      });
      const mins = l.reduce((a, it) => a + it.dur, 0), dp = drop && drop.k === k ? drop : null;
      return { day, blocks, ticks, h: Y(hi), bg: day === D ? '#16162A' : '#000000',
        head: wdy.toLocaleDateString('en-GB', { weekday: 'short' }), num: String(wdy.getDate()), stat: this.calDay(day)?.out ? 'Out' : l.length ? cal.dur(mins) : '—',
        headBg: isT ? '#99CCFF' : day === D ? '#FF9900' : '#9999CC', open: () => { this.setState({ day }); this.setView('day'); },
        nowOn: isT && nowM >= lo && nowM <= hi, nowTop: Y(nowM),
        dropOn: !!dp, dropTop: dp ? Y(dp.S) : 0, dropH: dp ? Math.max(18, dp.dur * ppm - 2) : 0, dropLabel: dp ? cal.fmt(dp.S) : '' };
    });
    return { wkOn: true, wkCols: cols, wkTicks: ticks, wkH: Y(hi), wkGrid: `repeat(${days.length}, minmax(0, 1fr))`, wkMinW: days.length * 110 + 48, wkRef: this.wkRef,
      wkPrev: () => this.setState({ day: cal.shift(D, -7) }), wkNext: () => this.setState({ day: cal.shift(D, 7) }), wkToday: () => this.setState({ day: T }), wkTodayOn: !days.includes(T) };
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
    const st = this.state, on = st.view === 'span', T = cal.todayIso(), D = st.day, wk = st.view === 'wweek' || st.view === 'week', tb = v => (st.view ?? 'day') === v ? '#FF9900' : '#9999CC';
    const tabs = { spanOn: on, dayDisplay: on || wk || st.view === 'log' ? 'none' : 'block', dayTabBg: tb('day'), wwTabBg: tb('wweek'), wkTabBg: tb('week'), spanTabBg: tb('span'), viewDay: () => this.setView('day'), viewWW: () => this.setView('wweek'), viewWK: () => this.setView('week'), viewSpan: () => this.setView('span'), spanRef: this.spanRef };
    const colTitle = cal.rel(D) ?? cal.parse(D).toLocaleDateString('en-GB', { weekday: 'long' });
    if (!on) return { ...tabs, colHead: st.view === 'log' ? `Captain's log · ${this.logFilter() === 'all' ? 'All days' : colTitle}` : wk ? (() => { const w = cal.weekOf(D), e = w[st.view === 'week' ? 6 : 4], f = x => cal.parse(x).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); return (st.view === 'week' ? 'Week' : 'Work week') + ' · ' + f(w[0]) + ' – ' + f(e); })() : `Temporal schedule · ${colTitle}`, lanes: [], noLanes: false, spanRangeLabel: '' };
    const zoom = st.spanZoom ?? 'month', A = st.spanAnchor ?? D, ad0 = cal.parse(A);
    let start, end;
    if (zoom === 'week') { start = cal.weekOf(A)[0]; end = cal.shift(start, 6); }
    else { const m0 = zoom === 'quarter' ? Math.floor(ad0.getMonth() / 3) * 3 : ad0.getMonth(), n = zoom === 'quarter' ? 3 : 1; start = cal.iso(new Date(ad0.getFullYear(), m0, 1)); end = cal.iso(new Date(ad0.getFullYear(), m0 + n, 0)); }
    const N = cal.daysTo(end, start) + 1;
    const days = this._spanDays = Array.from({ length: N }, (_, k) => cal.shift(start, k)), ix = Object.fromEntries(days.map((d, k) => [d, k]));
    const tm = Object.fromEntries(st.tasks.map(t => [t.id, t])), routine = st.spanRoutine ?? !!this.props.spanRoutine, sd = st.spanDrag;
    const colPx = (st.spanW || 700) / N, pct = k => (k + .5) / N * 100;
    const md = s => cal.parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const marks = []; const monthK = days.map((d, k) => k === 0 || cal.parse(d).getDate() === 1 ? k : -1).filter(k => k >= 0);
    if (zoom === 'week') days.forEach((d, k) => { const dt = cal.parse(d); marks.push({ left: k / N * 100, label: `${dt.toLocaleDateString('en-GB', { weekday: 'short' })} ${dt.getDate()}${k === 0 || dt.getDate() === 1 ? ' ' + dt.toLocaleDateString('en-GB', { month: 'short' }) : ''}`, c: k === 0 || dt.getDate() === 1 ? '#9999CC' : '#7777AA', font: '600 12px/14px' }); });
    else if (zoom === 'month') days.forEach((d, k) => { const dt = cal.parse(d); if (k === 0) marks.push({ left: 0, label: dt.toLocaleDateString('en-GB', { month: 'short' }), c: '#9999CC', font: '700 12px/14px' }); else if (dt.getDay() === 1 && k > 2) marks.push({ left: k / N * 100, label: String(dt.getDate()), c: '#7777AA', font: '400 12px/14px' }); });
    else days.forEach((d, k) => {
      const dt = cal.parse(d), mon = dt.toLocaleDateString('en-GB', { month: 'short' });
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
          tip: `${t.title} · ${cal.short(d)} · ${cal.dur(t.dur)}`, down: ghost ? () => {} : e => this.spanDown(e, i.id, d, p.id) };
      });
      const dr = raw.find(x => x.drag && (x.ghost || sd?.moved)), dragHere = !!dr, sel = ix[D], td = ix[T], dl = p.deadline ? ix[p.deadline] : undefined;
      const xLane = dr && (dr.ghost ? dr.t.project !== p.id : sd.proj !== p.id);
      return { id: p.id, name: p.name, color: c, pins, laneOutline: xLane ? '1.5px dashed #FF9900' : 'none', marks, h: 22 + 14 + 12 + 16 + 6 + maxLv * 24, lineOp: pins.length ? 1 : .45, colW: 100 / N,
        selOn: sel != null, selLeft: (sel ?? 0) / N * 100, todayOn: td != null, todayLeft: pct(td ?? 0), dlOn: dl != null, dlLeft: pct(dl ?? 0),
        dropOn: dragHere, dropLeft: (dr?.k ?? 0) / N * 100, chipOn: dragHere, chipLeft: pct(dr?.k ?? 0), chip: dragHere ? `${dr.ghost ? '+' : '→'} ${xLane ? p.name + ' · ' : ''}${cal.short(days[dr.k])}` : '' };
    });
    const srTog = { srLabel: routine ? 'Recurring · shown' : 'Recurring · hidden', srBg: routine ? '#CC99CC' : 'transparent', srColor: routine ? '#000000' : '#9999CC', srBorder: routine ? '#CC99CC' : '#555577',
      toggleSpanRoutine: () => { const v = !routine; this.setState({ spanRoutine: v }); try { localStorage.setItem('tf-v4-span-routine', v ? '1' : '0'); } catch (e) {} } };
    const step = dir => { const a = cal.parse(A); if (zoom === 'week') a.setDate(a.getDate() + 7 * dir); else { a.setDate(1); a.setMonth(a.getMonth() + dir * (zoom === 'quarter' ? 3 : 1)); } this.setState({ spanAnchor: cal.iso(a) }); };
    const s0 = cal.parse(start), rangeLabel = zoom === 'week' ? `${md(start)} – ${md(end)}` : zoom === 'month' ? s0.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : `Q${Math.floor(s0.getMonth() / 3) + 1} ${s0.getFullYear()}`;
    const zooms = ['week', 'month', 'quarter'].map((z, i) => ({ label: z, bg: z === zoom ? '#FF9900' : '#9999CC', radius: i === 0 ? '12px 0 0 12px' : i === 2 ? '0 12px 12px 0' : '0', set: () => { this.setState({ spanZoom: z }); try { localStorage.setItem('tf-v4-span-zoom', z); } catch (e) {} } }));
    return { ...tabs, ...srTog, colHead: `Project span · ${rangeLabel}`, lanes, noLanes: !lanes.length, zooms, spanPrev: () => step(-1), spanNext: () => step(1), spanNow: () => this.setState({ spanAnchor: null }), spanNowOn: !days.includes(T) };
  }
};
