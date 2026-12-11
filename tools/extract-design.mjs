// One-off: turns the design-tool export into the app's files.
//   node tools/extract-design.mjs ["design/<file>.dc.html"]
// Writes app/view.html (the template, untouched), app/base.css (the design's page styles), app/logic.js (the logic
// class with its storage calls pointed at app/store.js) and app/settings.js (the design's tweakable options at their
// defaults). It OVERWRITES those four, so after the app has been changed by hand it is only useful for reading how
// the port was made, or for bringing in a fresh export onto a clean checkout.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.resolve(ROOT, process.argv[2] || 'design/Timeline Focus v5 LCARS Mobile.dc.html');
const src = fs.readFileSync(SRC, 'utf8').replace(/\r\n/g, '\n');
const between = (s, a, b) => { const i = s.indexOf(a), j = s.lastIndexOf(b); if (i < 0 || j < i) throw new Error(`missing ${a} ... ${b}`); return s.slice(i + a.length, j); };

// Template: everything inside <x-dc>, minus the <helmet> block (fonts and page CSS, which index.html now loads).
let view = between(src, '<x-dc>', '</x-dc>');
const helmet = between(view, '<helmet>', '</helmet>');
view = view.replace('<helmet>' + helmet + '</helmet>', '').replace(/^\n+/, '');
const css = [...helmet.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1].trim());
if (css.length !== 2) throw new Error(`expected 2 <style> blocks in <helmet>, found ${css.length}`);

// Logic: the script, with exact-text patches. Each must match exactly once, so a changed export fails loudly.
const tag = src.match(/<script type="text\/x-dc" data-dc-script data-props="([^"]*)">\n?/);
if (!tag) throw new Error('logic <script> not found');
let js = src.slice(tag.index + tag[0].length, src.lastIndexOf('</script>'));
const patch = (from, to) => { const n = js.split(from).length - 1; if (n !== 1) throw new Error(`patch matched ${n} times: ${from.slice(0, 70)}`); js = js.replace(from, () => to); };
patch('class Component extends DCLogic {', 'export class Component extends Logic {');
// Shared data comes from the server (data/state.json) instead of this browser's localStorage.
patch(`JSON.parse(localStorage.getItem(Component.KEY) ?? localStorage.getItem('timeline-focus-v4'))`, 'store.data()');
patch(`try { localStorage.setItem(Component.KEY, JSON.stringify({ projects, tasks, days, skips, hideDone, showDoneProj, autoDel })); } catch (e) {}`, 'store.save({ projects, tasks, days, skips, hideDone, showDoneProj, autoDel });');
// The auto-scheduler's settings define the time windows projects point at, so they are shared too.
patch(`autoCfg: (() => { try { return JSON.parse(localStorage.getItem('tf-v4-auto')) || {}; } catch (e) { return {}; } })()`, 'autoCfg: store.autoCfg()');
patch(`try { localStorage.setItem('tf-v4-auto', JSON.stringify(c)); } catch (e) {}`, 'store.saveAuto(c);');
const end = js.lastIndexOf('}');
js = js.slice(0, end) + `
  // Another device saved: take the server's copy. Undo history is dropped because its snapshots are whole-state
  // and would silently wipe the other device's change.
  adoptRemote() { this._undo = []; this._redo = []; this.setState({ ...this.load(), autoCfg: store.autoCfg() }); }
  // True while something is being dragged; the store waits rather than swap the lists under a drag.
  busy() { const s = this.state; return !!(s.drag || s.projDrag || s.spanDrag || s.wkDrag); }
}
`;
const header = `// The app's logic: state, scheduling rules, drag handling, and renderVals(), which computes every value the template
// (view.html) shows. Ported from the design prototype "${path.basename(SRC)}" by tools/extract-design.mjs.
// Shared data is loaded and saved through store.js; per-device view preferences stay in localStorage (tf-v4-* keys).
import { Logic } from './runtime.js';
import { store } from './store.js';
const React = window.React;

`;

// Settings: the design tool's "tweaks" panel, frozen at its defaults.
const meta = JSON.parse(tag[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
const settings = Object.entries(meta).filter(([k]) => k[0] !== '$').map(([k, m]) => {
  const opts = m.options ? `one of ${m.options.join(' | ')}` : m.editor === 'range' ? `${m.min} to ${m.max}${m.unit ? ' ' + m.unit : ''}` : m.editor;
  return `  ${k}: ${JSON.stringify(m.default)}, // ${m.label ? m.label + '; ' : ''}${opts}`;
}).join('\n');

const out = {
  'app/view.html': view,
  'app/base.css': `/* Page-level styles from the design (everything else is inline in view.html). */\n${css.join('\n')}\n`,
  'app/logic.js': header + js,
  'app/settings.js': `// Options the design exposed as tweaks; logic.js reads them as this.props.<name>.\nexport const settings = {\n${settings}\n};\n`,
};
for (const [rel, text] of Object.entries(out)) { fs.writeFileSync(path.join(ROOT, rel), text); console.log(`${rel}  ${text.length} bytes`); }
