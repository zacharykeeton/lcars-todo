// Animations done by hand on DOM nodes: the day-change slide, the tick-off flourish, the "unscheduled" pulse.
import * as cal from '../lib/dates.js';

export const Fx = Base => class Fx extends Base {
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
    const di = (cal.parse(this.state.day).getDay() + 6) % 7;
    [this.stripRef.current?.children[di], this.miniStripRef.current?.children[di]].forEach(cell => cell?.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.8)', offset: .3 }, { filter: 'brightness(1)', offset: .55 }, { filter: 'brightness(1.4)', offset: .7 }, { filter: 'brightness(1)' }], { duration: 520, easing: 'steps(6,end)' }));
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
  syncPulse() {
    cancelAnimationFrame(this._sp);
    this._sp = requestAnimationFrame(() => document.getAnimations?.().forEach(a => { if (a.animationName === 'lcPulse' && a.startTime !== 0) a.startTime = 0; }));
  }
};
