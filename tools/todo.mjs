// Look up and change the list from a terminal or a Claude session. It talks to the running server and runs the
// app's own logic on the data (tools/headless.mjs), so a task added here lands exactly where the page would put it,
// and open pages on any device follow at once.
//
//   node tools/todo.mjs day [date]                       a day's timeline with ids (default today)
//   node tools/todo.mjs projects                         projects with ids and how many tasks are open
//   node tools/todo.mjs backlog [project]                open tasks that are not on today or any later day
//   node tools/todo.mjs find <text>                      tasks by title, with where they are scheduled
//   node tools/todo.mjs add --project <p> <file | - | task line>   add tasks, one per line (format: `todo.mjs format`)
//   node tools/todo.mjs schedule <taskId> <date> [time]  put an existing task on a day (after its last item, or at a time)
//   node tools/todo.mjs unschedule <itemId> [date]       take a day item off its day; the task stays
//   node tools/todo.mjs done <taskId | itemId> [date]    tick it, or untick it if it is ticked
//   node tools/todo.mjs patch <taskId> <json | @file>    change title, dur, notes, dueBy, project, prefAt or repeat
//   node tools/todo.mjs remove <taskId>                  delete a task and every day item of it
//   node tools/todo.mjs format                           the line format `add` reads
//
// --demo targets the demo server (npm run demo, port 5191) instead of the real list (5190). --dry-run shows what a
// change would do without saving. <date> is today, tomorrow, a weekday, 12 Oct or 2026-10-12; <time> is 14:30 or 2pm.
// <p> is a project id or name (any unique part of the name). A task id starts with k; a day item id with i or v-.
import fs from 'node:fs';
import { headless } from './headless.mjs';
import * as cal from '../app/lib/dates.js';
import * as dayplan from '../app/lib/dayplan.js';
import * as entry from '../app/lib/entry.js';

const argv = process.argv.slice(2), flag = n => { const i = argv.indexOf(n); if (i < 0) return false; argv.splice(i, 1); return true; };
const opt = n => { const i = argv.indexOf(n); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v ?? ''; };
const DEMO = flag('--demo'), DRY = flag('--dry-run'), PROJECT = opt('--project');
const BASE = process.env.LCARS_URL || `http://localhost:${DEMO ? 5191 : 5190}`;
const [cmd, ...args] = argv;
const fail = msg => { console.error(msg); process.exit(1); };

async function load() {
  let r;
  try { r = await fetch(BASE + '/api/state'); } catch (e) { fail(`No server at ${BASE}. Start it with: npm run ${DEMO ? 'demo' : 'dev:lan'}`); }
  if (!r.ok) fail(`GET /api/state: HTTP ${r.status}`);
  const s = await r.json();
  if (!s.data) fail('The server has no saved list yet (the app is still on its sample data).');
  return s;
}
// Runs `op` on the current list and saves what it changed. If another device saved in between, starts over on the
// newer copy rather than overwrite it.
async function change(op) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const s = await load(), h = await headless(s), out = await op(h.logic, s), saved = h.saved();
    if (!saved) { console.log('(nothing changed)'); return out; }
    if (DRY) { console.log('(dry run: not saved)'); return out; }
    const r = await fetch(BASE + '/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-Client': 'todo-cli' }, body: JSON.stringify({ rev: s.rev, ...saved }) });
    if (r.status === 409) continue;
    if (!r.ok) fail(`Save failed: HTTP ${r.status} ${await r.text()}`);
    console.log(`Saved to the ${DEMO ? 'demo' : 'real'} list (rev ${(await r.json()).rev}).`);
    return out;
  }
  fail('The list kept changing under this command; nothing was saved. Try again.');
}
const view = async op => { const s = await load(), h = await headless(s); return op(h.logic, s); };

const toDate = (a, dflt) => { if (!a) return dflt ?? cal.todayIso(); const d = entry.parseSched('x ' + a).date; if (!d) fail(`Not a date: ${a} (use today, tomorrow, a weekday, 12 Oct or 2026-10-12)`); return d; };
const toTime = a => { if (!a) return undefined; const t = entry.parseSched('x ' + a).time; if (t == null) fail(`Not a time: ${a} (use 14:30 or 2pm)`); return t; };
const longDate = D => cal.parse(D).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + (cal.rel(D) ? ` (${cal.rel(D).toLowerCase()})` : '');
const pad = (s, n) => { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s.padEnd(n); };
function project(logic, q) {
  if (!q) fail('Say which project: --project <id or name>. See `todo.mjs projects`.');
  const ps = logic.state.projects, lc = q.toLowerCase();
  const hit = ps.find(p => p.id === q) ?? ps.find(p => p.name.toLowerCase() === lc);
  if (hit) return hit;
  const some = ps.filter(p => p.name.toLowerCase().includes(lc)), open = some.filter(p => !p.done), pick = open.length ? open : some;
  if (pick.length === 1) return pick[0];
  fail(pick.length ? `"${q}" matches several projects: ${pick.map(p => `${p.name} (${p.id})`).join(', ')}` : `No project matches "${q}". See \`todo.mjs projects\`.`);
}
function printDay(logic, D) {
  const list = logic.dayList(D), s = dayplan.layout(list), names = Object.fromEntries(logic.state.projects.map(p => [p.id, p.name]));
  const total = list.reduce((a, i) => a + i.dur, 0), left = list.filter(i => !i.done).reduce((a, i) => a + i.dur, 0);
  console.log(`${longDate(D)}: ${list.length} item${list.length === 1 ? '' : 's'}, ${cal.dur(total)} planned, ${cal.dur(left)} still to do`);
  list.forEach((i, k) => {
    const flags = [i.block && 'block', i.repeat && 'repeats', i.pin && 'pinned'].filter(Boolean).join(' ');
    console.log(`  ${cal.fmt(s[k])}-${cal.fmt(s[k] + i.dur)} ${pad(cal.dur(i.dur), 7)} ${i.done ? '[x]' : '[ ]'} ${pad(i.title, 44)} ${pad(names[i.project] ?? '?', 22)} ${pad(flags, 15)} ${i.id}  (task ${i.task})`);
  });
}
// Where a task sits: its day items from today on, or the most recent earlier one.
function where(logic, id, idx = logic.schedIndex()) {
  const T = cal.todayIso(), all = idx[id] ?? [], ahead = all.filter(x => x.date >= T);
  const show = x => `${cal.short(x.date)} ${cal.fmt(x.start)}${x.done ? ' done' : ''}`;
  return ahead.length ? ahead.map(show).join(', ') : all.length ? `last on ${show(all[all.length - 1])}` : 'not scheduled';
}
const taskLine = (logic, t, idx) => `  ${pad(t.id, 9)} ${pad(cal.dur(t.dur), 7)} ${t.done ? '[x]' : '[ ]'} ${pad(t.title, 50)} ${t.repeat ? cal.repLabel(t.repeat) + ' · ' : ''}${t.dueBy ? 'due ' + cal.short(t.dueBy) + ' · ' : ''}${where(logic, t.id, idx)}`;
const need = (v, what) => v ?? fail(`Missing ${what}. Run \`node tools/todo.mjs\` for usage.`);

const commands = {
  day: () => view(logic => printDay(logic, toDate(args[0]))),

  projects: () => view(logic => {
    for (const p of logic.state.projects) {
      const ts = logic.state.tasks.filter(t => t.project === p.id && !t.block), open = ts.filter(t => !t.repeat && !t.done).length, rep = ts.filter(t => t.repeat).length;
      console.log(`  ${pad(p.id, 9)} ${pad(p.name, 34)} ${String(open).padStart(3)} open${rep ? `, ${rep} repeating` : ''}${p.done ? ' · finished' : ''}${p.deadline ? ' · deadline ' + cal.short(p.deadline) : ''} · windows: ${logic.projWin(p).join(', ')}`);
    }
  }),

  backlog: () => view(logic => {
    const T = cal.todayIso(), idx = logic.schedIndex(), only = args.length ? project(logic, args.join(' ')) : null;
    for (const p of logic.state.projects.filter(p => (only ? p.id === only.id : !p.done))) {
      const ts = logic.state.tasks.filter(t => t.project === p.id && !t.block && !t.repeat && !t.done && !(idx[t.id] ?? []).some(x => x.date >= T));
      if (!ts.length) continue;
      console.log(`${p.name} (${p.id}): ${ts.length} task${ts.length === 1 ? '' : 's'}, ${cal.dur(ts.reduce((a, t) => a + t.dur, 0))}`);
      for (const t of ts) console.log(taskLine(logic, t, idx));
    }
  }),

  find: () => view(logic => {
    const q = need(args[0], 'the text to look for') && args.join(' ').toLowerCase(), idx = logic.schedIndex(), names = Object.fromEntries(logic.state.projects.map(p => [p.id, p.name]));
    const ts = logic.state.tasks.filter(t => !t.block && t.title.toLowerCase().includes(q));
    if (!ts.length) return console.log('No task has that in its title.');
    for (const t of ts) console.log(taskLine(logic, t, idx) + `  [${names[t.project] ?? '?'}]`);
  }),

  format: () => console.log(entry.importSpec()),

  add: () => change(logic => {
    const p = project(logic, PROJECT), src = need(args[0], 'a file, "-" for stdin, or a task line');
    const text = src === '-' ? fs.readFileSync(0, 'utf8') : args.length === 1 && fs.existsSync(src) ? fs.readFileSync(src, 'utf8') : args.join(' ');
    const lines = logic.importLines(text);
    if (!lines.length) fail('No task lines found.');
    const made = logic.importTasks(lines, p.id), idx = logic.schedIndex();
    console.log(`Added ${made.length} task${made.length === 1 ? '' : 's'} to ${p.name}:`);
    for (const t of made) console.log(taskLine(logic, t, idx) + (t.notes ? `  (notes: ${t.notes.split('\n')[0].slice(0, 40)}${t.notes.length > 40 ? '…' : ''})` : ''));
  }),

  schedule: () => change(logic => {
    const id = need(args[0], 'a task id'), D = toDate(need(args[1], 'a date')), t = logic.state.tasks.find(x => x.id === id) ?? fail(`No task ${id}. Find it with \`todo.mjs find <text>\`.`);
    if (t.repeat?.days) fail(`"${t.title}" repeats on set weekdays and appears by itself; change its days with patch instead.`);
    logic.scheduleTask(id, D, toTime(args[2]));
    printDay(logic, D);
  }),

  unschedule: () => change(logic => {
    const id = need(args[0], 'a day item id'), D = toDate(args[1]);
    if (!logic.dayList(D).some(i => i.id === id)) fail(`No item ${id} on ${longDate(D)}. See \`todo.mjs day ${D}\`.`);
    logic.unschedule(id, D);
    printDay(logic, D);
  }),

  done: () => change(logic => {
    const id = need(args[0], 'a task id or a day item id'), D = toDate(args[1]), item = logic.dayList(D).find(i => i.id === id);
    const t = logic.state.tasks.find(x => x.id === (item ? item.task : id)) ?? fail(`No task or item ${id} on ${longDate(D)}.`);
    if (item) logic.toggleDone(id, D);
    else { logic.setState({ day: D }); logic.toggleTask(id); } // toggleTask acts on the day being viewed
    const now = logic.state.tasks.find(x => x.id === t.id), it = logic.dayList(D).find(i => i.task === t.id);
    console.log(`"${t.title}": ${t.repeat ? (it?.done || now.lastDone === D ? `done for ${cal.short(D)}` : `not done for ${cal.short(D)}`) : now.done ? 'done' : 'not done'}`);
  }),

  patch: () => change(logic => {
    const id = need(args[0], 'a task id'), raw = need(args[1], 'the changes as JSON, or @file'), t = logic.state.tasks.find(x => x.id === id) ?? fail(`No task ${id}.`);
    let p; try { p = JSON.parse(raw[0] === '@' ? fs.readFileSync(raw.slice(1), 'utf8') : args.slice(1).join(' ')); } catch (e) { fail('Not valid JSON: ' + e.message); }
    const ok = ['title', 'dur', 'notes', 'dueBy', 'project', 'prefAt', 'repeat'], bad = Object.keys(p).filter(k => !ok.includes(k));
    if (bad.length) fail(`Cannot patch ${bad.join(', ')}. Allowed: ${ok.join(', ')}.`);
    if ('dur' in p && !(Number.isFinite(p.dur) && p.dur >= 5)) fail('dur is minutes, 5 or more.');
    if ('project' in p) p.project = project(logic, p.project).id;
    if (p.dueBy != null) p.dueBy = toDate(p.dueBy);
    logic.updateTask(id, p);
    console.log(taskLine(logic, logic.state.tasks.find(x => x.id === id)));
  }),

  remove: () => change(logic => {
    const id = need(args[0], 'a task id'), t = logic.state.tasks.find(x => x.id === id) ?? fail(`No task ${id}.`);
    logic.deleteTask(id);
    console.log(`Deleted "${t.title}" and its day items.`);
  }),
};

if (!cmd || !commands[cmd]) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(0, 20).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(cmd ? 64 : 0);
}
await commands[cmd]();
