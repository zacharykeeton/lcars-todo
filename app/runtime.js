// Template runtime: renders app/view.html against the values app/logic.js computes.
//
// The design was drawn in a tool whose pages are an HTML template with {{ holes }} plus a logic class. This file is
// our own small version of that tool's runtime (support.js in its export), kept behaviour-for-behaviour so the template and
// the logic run unchanged:
//   {{ a.b[c] }}      a path into the values; also ===, !==, ==, !=, a leading !, and literals. No calls, no maths.
//   <sc-if value>     renders its children when the value is truthy
//   <sc-for list as>  repeats its children; the item is under the `as` name, its position under $index
//   <sc-def name>     markup kept aside under a name (ours, not the design tool's); put it above its first use
//   <sc-use name>     renders that markup here, with the values of this spot
//   style="..."       a CSS string, holes allowed; style-hover / style-active / style-focus become real CSS rules
//   onClick etc.      a hole that resolves to a function
// The logic class is not a React component: its setState changes this.state at once (code may read it on the next
// line) and then asks the host below to re-render.
const React = window.React, ReactDOM = window.ReactDOM, h = React.createElement;

// ---- expressions -----------------------------------------------------------------------------------------------
const IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*/, NUMBER_RE = /^-?\d+(\.\d+)?$/;
function resolve(vals, src) {
  const expr = String(src).trim();
  if (!expr) return undefined;
  if (expr[0] === '(' && expr[expr.length - 1] === ')' && parensWrapWhole(expr)) return resolve(vals, expr.slice(1, -1));
  const eq = findTopLevelEquality(expr);
  if (eq) {
    const lv = resolve(vals, expr.slice(0, eq.index)), rv = resolve(vals, expr.slice(eq.index + eq.op.length));
    // eslint-disable-next-line eqeqeq
    return eq.op === '===' ? lv === rv : eq.op === '!==' ? lv !== rv : eq.op === '==' ? lv == rv : lv != rv;
  }
  if (expr[0] === '!') return !resolve(vals, expr.slice(1));
  if (expr === 'true') return true;
  if (expr === 'false') return false;
  if (expr === 'null') return null;
  if (expr === 'undefined') return undefined;
  if (NUMBER_RE.test(expr)) return Number(expr);
  if (expr.length >= 2 && (expr[0] === '"' || expr[0] === "'") && expr[expr.length - 1] === expr[0]) return expr.slice(1, -1);
  return resolvePath(vals, expr);
}
function parensWrapWhole(expr) {
  let depth = 0;
  for (let i = 0; i < expr.length - 1; i++) {
    if (expr[i] === '(') depth++;
    else if (expr[i] === ')' && --depth === 0) return false;
  }
  return true;
}
function findTopLevelEquality(expr) {
  let depth = 0;
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (depth === 0 && (c === '=' || c === '!') && expr[i + 1] === '=') {
      if (i > 0 && (expr[i - 1] === '=' || expr[i - 1] === '!')) continue;
      if (!expr.slice(0, i).trim()) continue;
      return { index: i, op: expr[i + 2] === '=' ? c + '==' : c + '=' };
    }
  }
  return null;
}
function resolvePath(vals, expr) {
  const head = expr.match(IDENT_RE);
  if (!head) return undefined;
  let cur = vals == null ? undefined : vals[head[0]], i = head[0].length;
  while (i < expr.length) {
    if (expr[i] === '.') {
      const m = expr.slice(i + 1).match(IDENT_RE) || expr.slice(i + 1).match(/^\d+/);
      if (!m) return undefined;
      cur = cur == null ? undefined : cur[m[0]];
      i += 1 + m[0].length;
    } else if (expr[i] === '[') {
      let depth = 1, j = i + 1;
      while (j < expr.length && depth > 0) {
        if (expr[j] === '[') depth++;
        else if (expr[j] === ']' && --depth === 0) break;
        j++;
      }
      if (depth !== 0) return undefined;
      const key = resolve(vals, expr.slice(i + 1, j));
      cur = cur == null ? undefined : cur[key];
      i = j + 1;
    } else return undefined;
  }
  return cur;
}

// ---- getting the template through the HTML parser intact --------------------------------------------------------
// The parser lower-cases attribute names (onClick) and throws unknown tags out of <select> and <table>, so camelCase
// attributes and those tags are renamed before parsing and renamed back while walking.
const CAMEL_ATTR = 'sc-camel-';
const RAW_WRAP = { select: 'sc-raw-select', table: 'sc-raw-table', tbody: 'sc-raw-tbody', thead: 'sc-raw-thead', tfoot: 'sc-raw-tfoot', tr: 'sc-raw-tr', td: 'sc-raw-td', th: 'sc-raw-th', caption: 'sc-raw-caption' };
const RAW_UNWRAP = Object.fromEntries(Object.entries(RAW_WRAP).map(([k, v]) => [v, k]));
// React's names for the events whose capitals do not follow from the lower-cased attribute.
const EVENT_MAP = Object.fromEntries('onClick onChange onInput onSubmit onKeyDown onKeyUp onKeyPress onMouseDown onMouseUp onMouseEnter onMouseLeave onFocus onBlur onDoubleClick onContextMenu onMouseMove onMouseOver onMouseOut onPointerDown onPointerUp onPointerMove onPointerEnter onPointerLeave onPointerCancel onPointerOver onPointerOut onGotPointerCapture onLostPointerCapture onTouchStart onTouchEnd onTouchMove onTouchCancel onDragStart onDragEnd onDragEnter onDragLeave onDragOver onAnimationStart onAnimationEnd onAnimationIteration onTransitionEnd'.split(' ').map(n => [n.toLowerCase(), n]));
function encodeCase(html) {
  html = html.replace(/(\s)([a-z]+[A-Z][A-Za-z0-9]*)(\s*=)/g, (_, sp, name, eq) => sp + CAMEL_ATTR + name.replace(/[A-Z]/g, c => '-' + c.toLowerCase()) + eq);
  for (const [real, alias] of Object.entries(RAW_WRAP)) html = html.replace(new RegExp('(</?)' + real + '(?=[\\s>])', 'gi'), '$1' + alias);
  return html;
}
const kebabToCamel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
function cssToObj(css) {
  const o = {};
  for (const decl of css.split(';')) {
    const i = decl.indexOf(':');
    if (i < 0) continue;
    const prop = decl.slice(0, i).trim();
    o[prop.startsWith('--') ? prop : kebabToCamel(prop)] = decl.slice(i + 1).trim();
  }
  return o;
}
function compileAttr(raw) {
  const whole = raw.match(/^\s*\{\{([\s\S]+?)\}\}\s*$/);
  if (whole) return vals => resolve(vals, whole[1]);
  if (raw.includes('{{')) {
    const parts = raw.split(/\{\{([\s\S]+?)\}\}/g);
    return vals => parts.map((s, i) => (i & 1 ? resolve(vals, s) ?? '' : s)).join('');
  }
  return () => raw;
}

// ---- style-hover and friends -----------------------------------------------------------------------------------
// Inline styles cannot express :hover, so each distinct rule becomes a class. !important lets it win over the
// element's inline style. (The template's CSS has no comments or url(), so splitting on ";" outside brackets is enough.)
function importantify(css) {
  const decls = []; let start = 0, depth = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === '(') depth++; else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ';' && depth === 0) { decls.push(css.slice(start, i)); start = i + 1; }
  }
  decls.push(css.slice(start));
  return decls.map(d => d.trim()).filter(Boolean).map(d => (/!\s*important$/i.test(d) ? d : d + ' !important')).join(';');
}
let pseudoEl = null, pseudoN = 0; const pseudoCache = new Map();
function pseudoClass(pseudo, css) {
  const k = pseudo + '|' + css, hit = pseudoCache.get(k);
  if (hit) return hit;
  if (!pseudoEl) { pseudoEl = document.createElement('style'); document.head.appendChild(pseudoEl); }
  const cls = 'scp' + (pseudoN++).toString(36), isEl = pseudo === 'before' || pseudo === 'after';
  pseudoEl.sheet.insertRule('.' + cls + (isEl ? '::' : ':') + pseudo + '{' + (isEl ? css : importantify(css)) + '}', pseudoEl.sheet.cssRules.length);
  pseudoCache.set(k, cls);
  return cls;
}

// ---- template to render function -------------------------------------------------------------------------------
// Each node compiles once to a builder (vals, key) => React node; rendering is then just calling the builders.
export function compileTemplate(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = encodeCase(html);
  const builders = walkChildren(tpl.content);
  return vals => builders.map((b, i) => b(vals || {}, i));
}
const defs = new Map();
const walkChildren = node => [...node.childNodes].map(walk).filter(b => b != null);
function walk(node) {
  if (node.nodeType === Node.TEXT_NODE) return walkText(node);
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const tag = node.tagName.toLowerCase();
  if (tag === 'sc-for') return walkFor(node);
  if (tag === 'sc-if') return walkIf(node);
  if (tag === 'sc-def') { defs.set(node.getAttribute('name'), walkChildren(node)); return null; }
  if (tag === 'sc-use') { const kids = defs.get(node.getAttribute('name')); return (vals, key) => h(React.Fragment, { key }, kids.map((b, j) => b(vals, j))); }
  if (tag === 'helmet') return null; // head content lives in index.html here
  return walkElement(node);
}
const warned = new Set();
function warnOnce(what) { if (!warned.has(what)) { warned.add(what); console.warn('[template] ' + what); } }
function walkText(node) {
  const txt = node.nodeValue ?? '';
  if (!txt.includes('{{')) {
    if (!txt.trim() && !txt.includes(' ')) return null; // a bare line break between tags is not content
    return () => txt;
  }
  const parts = txt.split(/\{\{([\s\S]+?)\}\}/g);
  return (vals, key) => h(React.Fragment, { key }, ...parts.map((p, i) => {
    if (!(i & 1)) return p;
    const v = resolve(vals, p);
    if (v === undefined) { warnOnce('{{ ' + p.trim() + ' }} never resolved, rendered as empty'); return null; }
    if (React.isValidElement(v) || Array.isArray(v)) return h(React.Fragment, { key: i }, v);
    if (v === null || typeof v === 'boolean') return null;
    // The span matters to layout: inside a flex row it is its own item, as it was in the design tool.
    return h('span', { key: i, className: 'sc-interp' }, String(v));
  }));
}
function walkFor(el) {
  const listSrc = el.getAttribute('list') || '', listGet = compileAttr(listSrc), asName = el.getAttribute('as') || 'item';
  const kids = walkChildren(el);
  return (vals, key) => {
    let list = listGet(vals);
    if (!Array.isArray(list)) { if (list != null) warnOnce('sc-for list="' + listSrc + '" is not an array'); list = []; }
    return h(React.Fragment, { key }, list.map((item, i) => {
      const sub = { ...vals, [asName]: item, $index: i };
      return h(React.Fragment, { key: i }, kids.map((b, j) => b(sub, j)));
    }));
  };
}
function walkIf(el) {
  const valGet = compileAttr(el.getAttribute('value') || ''), kids = walkChildren(el);
  return (vals, key) => (valGet(vals) ? h(React.Fragment, { key }, kids.map((b, j) => b(vals, j))) : null);
}
// An element holding only text and inline tags gets its text hashed into its key, so React replaces it rather than
// patching it when the wording changes (the design tool did this; animations that grab such nodes rely on it).
const INLINE = 'a abbr b bdi bdo br cite code del dfn em i ins kbd mark q s samp small span strike strong sub sup u var wbr'.split(' ');
const NOT_INLINE = ':not(' + INLINE.join(',') + ')';
const NEVER_CONTENT_KEYED = new Set('script style textarea option title select canvas iframe video audio'.split(' '));
function contentKey(el) {
  const clone = el.cloneNode(true);
  for (const d of clone.querySelectorAll('*')) while (d.attributes.length) d.removeAttribute(d.attributes[0].name);
  const s = clone.innerHTML; let x = 5381;
  for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0;
  return s.length + '.' + (x >>> 0).toString(36);
}
function walkElement(el) {
  const realTag = RAW_UNWRAP[el.localName] || el.localName;
  const inlineOnly = el.childNodes.length > 0 && !NEVER_CONTENT_KEYED.has(realTag) && el.querySelector(NOT_INLINE) === null;
  const keySuffix = inlineOnly ? '|' + contentKey(el) : '';
  const getters = [], pseudo = [];
  for (const { name, value } of [...el.attributes]) {
    let key = name;
    if (key.startsWith(CAMEL_ATTR)) key = kebabToCamel(key.slice(CAMEL_ATTR.length));
    if (key.startsWith('hint-')) continue; // design-tool loading placeholders
    if (key.startsWith('style-')) { pseudo.push(pseudoClass(key.slice(6), value)); continue; }
    if (key === 'class') key = 'className';
    else if (key === 'for') key = 'htmlFor';
    else if (key.startsWith('on')) key = EVENT_MAP[key] || 'on' + key[2].toUpperCase() + key.slice(3);
    getters.push([key, compileAttr(value)]);
  }
  const kids = walkChildren(el);
  return (vals, key) => {
    const props = { key: key + keySuffix };
    for (const [k, g] of getters) {
      let v = g(vals);
      if (k === 'style' && typeof v === 'string') v = cssToObj(v);
      if ((k === 'value' || k === 'checked') && v === undefined) v = k === 'checked' ? false : ''; // keep inputs controlled
      props[k] = v;
    }
    if (pseudo.length) props.className = [props.className, ...pseudo].filter(Boolean).join(' ');
    return h(realTag, props, ...kids.map((b, j) => b(vals, j)));
  };
}

// ---- logic base class and its host -----------------------------------------------------------------------------
export class Logic {
  constructor(props) { this.props = props || {}; this.state = {}; }
  setState(update, cb) { if (this.__host) this.__host.setLogicState(update, cb); }
  forceUpdate() { if (this.__host) this.__host.forceUpdate(); }
  componentDidMount() {}
  componentDidUpdate() {}
  componentWillUnmount() {}
  renderVals() { return {}; }
}

class Host extends React.Component {
  constructor(p) {
    super(p);
    this.state = { v: 0, err: null };
    this.logic = new p.Logic(p.userProps);
    this.logic.__host = this;
    p.onLogic?.(this.logic);
  }
  static getDerivedStateFromError(e) { return { err: e instanceof Error && e.message ? e.message : String(e) }; }
  componentDidCatch(e, info) { console.error('[render]', e, info?.componentStack || ''); }
  setLogicState(update, cb) {
    const prev = this.logic.state, patch = typeof update === 'function' ? update(prev) : update;
    this.logic.state = { ...prev, ...patch };
    this.setState(s => ({ v: s.v + 1 }), cb);
  }
  componentDidMount() { try { this.logic.componentDidMount(); } catch (e) { console.error(e); } }
  // Only the previous props are passed on, never the previous state: that is what the design tool did, and the
  // logic was written and tuned against it.
  componentDidUpdate() { try { this.logic.componentDidUpdate(this.props.userProps); } catch (e) { console.error(e); } }
  componentWillUnmount() { try { this.logic.componentWillUnmount(); } catch (e) { console.error(e); } }
  render() {
    const box = msg => h('div', { style: { position: 'fixed', top: 8, left: 8, zIndex: 2147483647, maxWidth: '60ch', padding: '6px 10px', background: '#b00020', color: '#fff', font: '12px/1.4 ui-monospace,monospace', textTransform: 'none', whiteSpace: 'pre-wrap' } }, msg);
    if (this.state.err) return h('div', { className: 'sc-host' }, box('Render error: ' + this.state.err + '\nReload the page. Your data is on the server.'));
    let vals = this.props.userProps, err = null;
    try { vals = { ...vals, ...(this.logic.renderVals() || {}) }; } catch (e) { console.error(e); err = 'renderVals(): ' + (e instanceof Error && e.message ? e.message : String(e)); }
    return h('div', { className: 'sc-host' }, err && box(err), this.props.tpl(vals));
  }
}

// Mounts the app and resolves with the logic instance once it exists.
export function mount(el, { Logic: L, template, props }) {
  return new Promise(done => {
    ReactDOM.createRoot(el).render(h(Host, { Logic: L, tpl: compileTemplate(template), userProps: props, onLogic: done }));
  });
}
