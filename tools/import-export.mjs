// Loads an export from the design prototype (format "lcars-todo-export", see design_data/IMPORT-GUIDE.md) into the app.
//   node tools/import-export.mjs <export.json> [--demo] [--replace]
// Writes data/state.json (or data/demo/state.json with --demo). An existing list is only overwritten with --replace,
// and is copied to backups/ first. If the dev server is running, open pages switch to the new list by themselves.
//
// The app runs the prototype's own logic, so the data keeps the prototype's shape: day items stay as gap / pin / at
// (the guide's suggestion to convert them to absolute start times is for apps that store time differently), and
// array order stays the display order. Only the guide's clean-up steps are applied.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), flags = new Set(args.filter(a => a.startsWith('--'))), file = args.find(a => !a.startsWith('--'));
if (!file) { console.error('usage: node tools/import-export.mjs <export.json> [--demo] [--replace]'); process.exit(64); }
const DATA = path.join(ROOT, 'data', flags.has('--demo') ? 'demo' : ''), STATE = path.join(DATA, 'state.json');

const x = JSON.parse(fs.readFileSync(path.resolve(file), 'utf8'));
if (x.format !== 'lcars-todo-export' || !x.data) throw new Error('not an lcars-todo-export file');
const d = x.data, today = new Date().toLocaleDateString('en-CA');
if (!Array.isArray(d.projects) || !Array.isArray(d.tasks) || typeof d.days !== 'object') throw new Error('data needs projects[], tasks[] and days{}');

const report = [];
// Day items whose task no longer exists.
const ids = new Set(d.tasks.map(t => t.id)); let dropped = 0;
const days = Object.fromEntries(Object.entries(d.days).map(([date, list]) => [date, list.filter(i => ids.has(i.task) || !++dropped)]));
if (dropped) report.push(`dropped ${dropped} day item(s) pointing at a missing task`);
// Time blocks only exist while a day uses them.
const used = new Set(Object.values(days).flat().map(i => i.task));
let tasks = d.tasks.filter(t => !t.block || used.has(t.id));
if (tasks.length !== d.tasks.length) report.push(`dropped ${d.tasks.length - tasks.length} unused time block(s)`);
// A finished one-off task needs the day it was finished, or it never ages out of the project list.
let stamped = 0;
tasks = tasks.map(t => (t.done && !t.repeat && !t.doneAt ? (stamped++, { ...t, doneAt: today }) : t));
if (stamped) report.push(`set doneAt=${today} on ${stamped} finished task(s) that had none`);
const homeless = tasks.filter(t => !d.projects.some(p => p.id === t.project)).length;
if (homeless) report.push(`WARNING: ${homeless} task(s) name a project that does not exist (kept as they are)`);

let prev = null;
try { prev = JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
if (prev && !flags.has('--replace')) { console.error(`${STATE} already holds a list (rev ${prev.rev}). Add --replace to overwrite it; it is backed up first.`); process.exit(1); }
fs.mkdirSync(path.join(DATA, 'backups'), { recursive: true });
if (prev) fs.copyFileSync(STATE, path.join(DATA, 'backups', `state-before-import-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));

const state = {
  rev: (prev?.rev ?? 0) + 1, // moves on from whatever open pages hold, so they refetch instead of saving over this
  savedAt: new Date().toISOString(),
  importedFrom: { file: path.basename(file), exportedAt: x.exportedAt ?? null },
  // The design prototype has no captain's log, so one already here is kept.
  data: { ...d, tasks, days, skips: d.skips ?? {}, log: d.log ?? prev?.data?.log ?? [], logCodes: d.logCodes ?? prev?.data?.logCodes ?? [] },
  autoCfg: x.autoCfg ?? {},
  ui: Object.fromEntries(Object.entries(x.ui ?? {}).filter(([, v]) => v != null)), // first-visit view preferences for each device
};
fs.writeFileSync(STATE + '.tmp', JSON.stringify(state, null, 1));
fs.renameSync(STATE + '.tmp', STATE);
const items = Object.values(days).flat().length, dates = Object.keys(days).sort();
console.log(`Imported into ${STATE} (rev ${state.rev})`);
console.log(`  ${d.projects.length} projects, ${tasks.length} tasks, ${dates.length} scheduled days (${dates[0]} to ${dates[dates.length - 1]}), ${items} day items, ${Object.keys(state.data.skips).length} days with skips`);
for (const r of report) console.log('  ' + r);
