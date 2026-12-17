// Dragging in the day view: tasks from the project list onto the timeline, reordering and resizing blocks, a
// project header dragged out as a time block, and drops on the day strip. Pointer events on window, mouse and touch.
import * as cal from '../lib/dates.js';
import * as dayplan from '../lib/dayplan.js';

export const Drag = Base => class Drag extends Base {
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
  inside(ref, x, y, m = 0) { const el = ref.current; if (!el) return false; const r = el.getBoundingClientRect(); return x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m; }
  stripDayAt(x, y) { const sr = this.state.phone ? this.phStripRef : this.stripRef; if (!this.inside(sr, x, y, 4)) return null; const r = sr.current.getBoundingClientRect(); return cal.weekOf(this.state.day)[Math.max(0, Math.min(6, Math.floor((x - r.left) / (r.width / 7))))]; }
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
    let delta; { const mp = this.timeMap(d.orig), s0 = dayplan.layout(d.orig)[idx]; delta = Math.round((mp.inv(mp.y(s0) + dy) - s0) / snap) * snap; }
    if (d.mode === 'resize') { const mp = this.timeMap(d.orig), s0 = dayplan.layout(d.orig)[idx]; delta = Math.round((mp.inv(mp.y(s0 + o.dur) + dy) - s0 - o.dur) / snap) * snap; }
    const st0 = dayplan.layout(d.orig);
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
      return { items: dayplan.regap(order, starts), actual: st[0] - st0[idx] };
    };
    const calc = delta => {
      if (d.mode === 'shift' && !d.alone && !o.pin && delta < 0) { const j = jump(delta); if (j && dayplan.overlaps(j.items) <= dayplan.overlaps(d.orig)) return j; }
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
    const base = dayplan.overlaps(d.orig);
    let r = calc(delta);
    while (delta !== 0 && dayplan.overlaps(r.items) > base) { delta -= Math.sign(delta) * snap; r = calc(delta); }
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
    this.commit({ tasks: this.placeTask(st.tasks.filter(x => x.id !== t.id), { ...t, project: d.xproj }, d.xBefore), drag: null });
  }
  // The task list with t in it: right above the task `before`, else below the last one of its project.
  placeTask(tasks, t, before) {
    let k = before ? tasks.findIndex(x => x.id === before) : -1;
    if (k < 0) { const last = tasks.map(x => x.project).lastIndexOf(t.project); k = last < 0 ? tasks.length : last + 1; }
    return [...tasks.slice(0, k), t, ...tasks.slice(k)];
  }
  addPreview(d) { const S = Math.round((this.timeMap(d.orig).inv(d.tlY) - this.LO) / this.snap) * this.snap + this.LO; return dayplan.insertAt(d.orig, this.newInst(d), S); }
  newInst(d) { const t = d.task; return { id: d.newId, task: t.id, gap: 0, done: false, dur: t.dur, title: t.title, project: t.project, repeat: t.repeat }; }
  reorderPreview(d) {
    const orig = d.orig, starts = dayplan.layout(orig), idx = orig.findIndex(i => i.id === d.id);
    if (orig[idx].pin) return { order: orig, startY: starts[idx] };
    const it = orig[idx], Dur = it.dur, rest = dayplan.removeKeep(orig, d.id), rs = dayplan.layout(rest);
    const mp = this.timeMap(orig), S = this.LO + Math.round((mp.inv(mp.y(starts[idx]) + d.dy) - this.LO) / this.snap) * this.snap;
    let k0 = rest.findIndex((x, i) => S + Dur / 2 < rs[i] + x.dur / 2); if (k0 < 0) k0 = rest.length;
    const ov0 = dayplan.overlaps(rest);
    const build = (R, Rs, k, s, prevEnd) => {
      const base = k > 0 ? prevEnd : this.ANCHOR, order = R.map(x => ({ ...x }));
      if (order[k] && !order[k].pin) order[k].gap = Math.max(0, Rs[k] - (s + Dur));
      order.splice(k, 0, { ...it, gap: s - base });
      let ex = dayplan.overlaps(order) - ov0;
      for (let j = k + 1; ex > 0 && j < order.length && !order[j].pin; j++) { const cut = Math.min(order[j].gap, ex); order[j].gap -= cut; ex -= cut; }
      return order;
    };
    const tryIn = (R, Rs, k) => {
      const prevEnd = k > 0 ? Rs[k - 1] + R[k - 1].dur : this.LO;
      let s = Math.max(prevEnd, S);
      if (R[k]?.pin && s + Dur > R[k].at) s = Math.max(prevEnd, R[k].at - Dur);
      let order = build(R, Rs, k, s, prevEnd);
      while (dayplan.overlaps(order) > ov0 && s > prevEnd) { s = Math.max(prevEnd, s - this.snap); order = build(R, Rs, k, s, prevEnd); }
      return dayplan.overlaps(order) > ov0 ? null : { order, s };
    };
    const tryAt = k => tryIn(rest, rs, k)?.order;
    // Dragging down with no room: pull the blocks being jumped over up into the vacated slot.
    const pullAt = k => {
      if (k <= idx) return null;
      const lift = rs[idx] - starts[idx];
      if (lift <= 0 || rest.slice(idx, k).some(x => x.pin)) return null;
      const Rs = rs.map((v, j) => j >= idx && j < k ? v - lift : v);
      return tryIn(dayplan.regap(rest, Rs), Rs, k);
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
    if (d.entry) { this._logDragged = d.moved ? Date.now() : 0; if (!d.moved) return this.setState({ drag: null }); if (d.fresh) return this.dropEntry(d); }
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
      if (inst?.ev) { this.setState({ drag: null }); return this.openEvent(inst.ev); }
      if (inst?.block) { this.setState({ drag: null }); return this.setFocus(this.state.focus === inst.project ? null : inst.project); }
      return this.setState({ drag: null, edit: inst ? { task: inst.task, inst: inst.id } : null });
    }
    const days = patch => this.commit({ drag: null, ...patch });
    if (d.mode === 'reorder') {
      if (d.overProj) { this.setState({ drag: null }); return this.unschedule(d.id); }
      if (d.overDay) { const p = this.movePatch(d.id, D, d.overDay); return days(p ?? {}); }
      return days({ days: { ...st.days, [D]: dayplan.strip(this.reorderPreview(d).order) } });
    }
    if (d.mode === 'add') {
      const bt = d.block ? { tasks: [...st.tasks, d.task] } : {};
      if (d.wkHit) { const l = this.dayList(d.wkHit.day); return days({ ...bt, days: { ...st.days, [d.wkHit.day]: dayplan.strip(dayplan.insertAt(l, this.newInst(d), d.wkHit.S)) } }); }
      if (d.spanHit && this._spanDays) {
        const toD = this._spanDays[d.spanHit.k], l = this.dayList(toD), p = { ...bt, days: { ...st.days, [toD]: dayplan.strip(dayplan.insertAt(l, this.newInst(d), l.length ? dayplan.endOf(l) : 540)) } };
        if (!d.block && d.spanHit.proj !== d.task.project) p.tasks = st.tasks.map(t => t.id === d.task.id ? { ...t, project: d.spanHit.proj } : t);
        return days(p);
      }
      if (d.over) return days({ ...bt, days: { ...st.days, [D]: dayplan.strip(this.addPreview(d)) } });
      if (d.overDay) { const l = this.dayList(d.overDay); return days({ ...bt, days: { ...st.days, [d.overDay]: dayplan.strip(dayplan.insertAt(l, this.newInst(d), l.length ? dayplan.endOf(l) : 540)) } }); }
      return this.setState({ drag: null });
    }
    const pv = d.preview ?? d.orig, patch = { days: { ...st.days, [D]: dayplan.strip(pv) } };
    if (d.mode === 'resize') { const it = pv.find(i => i.id === d.id); patch.tasks = st.tasks.map(t => t.id === it.task ? { ...t, dur: it.dur } : t); }
    days(patch);
  }
  endDrag() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('pointermove', this._move);
    window.removeEventListener('pointerup', this._up);
    window.removeEventListener('pointercancel', this._up);
  }
};
