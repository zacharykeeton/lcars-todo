// Local server for LCARS todo. No dependencies: `node dev.mjs` (or `npm run dev`).
// - Serves index.html, app/ and vendor/, and reloads open pages when one of those files changes.
// - Keeps the shared data in data/state.json behind GET/PUT /api/state, with one backup per day.
// - Announces each save on /__events, so the same list open on another device follows along.
// - Binds to 127.0.0.1. `--lan` binds to every interface so a phone on the same Wi-Fi can use it;
//   there is no auth, so only do that on a network you trust.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCalendar, merge } from './tools/outlook-calendar.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
// --demo (npm run demo) is a second instance on port 5291 over data/demo, for trying changes without touching the
// real list. LCARS_DATA points an instance at any other folder.
const DEMO = process.argv.includes('--demo');
const DATA = process.env.LCARS_DATA ? path.resolve(process.env.LCARS_DATA) : path.join(ROOT, 'data', DEMO ? 'demo' : '');
const STATE = path.join(DATA, 'state.json');
const BACKUPS = path.join(DATA, 'backups');
const PORT = Number(process.env.PORT) || (DEMO ? 5291 : 5190);
const HOST = process.argv.includes('--lan') ? '0.0.0.0' : '127.0.0.1';
const MAX_BODY = 16 * 1024 * 1024;

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
// Only what the page loads. Everything else in the folder (data/, design_data/, design/, tools/, dotfiles) is never served.
const SERVED = /^(index\.html|(app|vendor)[\\/].+)$/;

const clients = new Set();
const announce = (event, data) => { for (const res of clients) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 25000).unref(); // keeps idle phone connections open

let timer = null, fileTimer = null, lastRev = null; // lastRev: the revision open pages were last told about
fs.watch(ROOT, { recursive: true }, (_ev, file) => {
  if (!file) return;
  // state.json written from outside (tools/import-export.mjs, a restored backup): tell open pages, as for a save.
  if (path.join(ROOT, file) === STATE) {
    clearTimeout(fileTimer);
    fileTimer = setTimeout(() => { try { const rev = readState()?.rev ?? 0; if (rev !== lastRev) { lastRev = rev; console.log(`state.json changed on disk (rev ${rev})`); announce('state', { rev, by: 'file' }); } } catch (e) {} }, 200);
    return;
  }
  if (!SERVED.test(file)) return;
  clearTimeout(timer); // Windows fires several events per save
  timer = setTimeout(() => { console.log(`changed ${file}, reloading ${clients.size} page(s)`); announce('reload', {}); }, 120);
});

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

// state.json is { rev, savedAt, data, autoCfg, ui }. It is read from disk on every request (a few ms) rather than
// cached, so a file written by tools/import-export.mjs is picked up without a restart.
function readState() {
  try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
function writeState(obj) {
  fs.mkdirSync(BACKUPS, { recursive: true });
  const day = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local
  const backup = path.join(BACKUPS, `state-${day}.json`);
  if (fs.existsSync(STATE) && !fs.existsSync(backup)) fs.copyFileSync(STATE, backup); // first save of the day keeps yesterday's file
  const tmp = STATE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 1));
  fs.renameSync(tmp, STATE);
}
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);

// Outlook's events, kept beside the list in calendar.json and never inside it, so that a sync cannot collide with a save
// from a page. Read every half hour between 6:00 and 21:00 once someone has switched it on (data.cal.on).
const CALENDAR = path.join(DATA, 'calendar.json'), EVERY = 30 * 60000;
let calRun = null, calTried = 0, calError = null;
const readCal = () => { try { return JSON.parse(fs.readFileSync(CALENDAR, 'utf8')); } catch (e) { return null; } };
const dayFrom = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
function syncCalendar() {
  return calRun ??= (async () => {
    calTried = Date.now();
    try {
      const from = dayFrom(-14), to = dayFrom(56), old = readCal(), fresh = await readCalendar(from, to);
      // An Outlook that has not loaded its calendar answers with nothing; that is not a cleared calendar.
      if (!fresh.events.length && old?.events.some(e => e.day >= from)) throw new Error('Outlook returned an empty calendar');
      const doc = merge(old, fresh, from, to, new Date().toISOString());
      fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(CALENDAR + '.tmp', JSON.stringify(doc)); fs.renameSync(CALENDAR + '.tmp', CALENDAR);
      calError = null; console.log(`Outlook: ${fresh.events.length} events, ${from} to ${to}`);
    } catch (e) { calError = e.message; console.log('Outlook: ' + e.message); throw e; } finally { calRun = null; announce('calendar', {}); }
  })();
}
setInterval(() => {
  const h = new Date().getHours(); if (calRun || h < 6 || h >= 21 || Date.now() - calTried < EVERY) return;
  const at = Date.parse(readCal()?.at ?? 0); if (Date.now() - at < EVERY) return;
  try { if (readState()?.data?.cal?.on) syncCalendar().catch(() => {}); } catch (e) {}
}, 20000).unref();

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');

  if (url.pathname === '/__events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': connected\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }

  if (url.pathname === '/api/calendar' && req.method === 'GET') return send(res, 200, { ...readCal(), error: calError, running: !!calRun });
  if (url.pathname === '/api/calendar/sync' && req.method === 'POST') {
    if (!req.headers['x-client']) return send(res, 403, { error: 'missing X-Client' }); // another website's page cannot send this header
    syncCalendar().then(() => send(res, 200, { ok: true }), e => send(res, 502, { error: e.message }));
    return;
  }

  if (url.pathname === '/api/state') {
    if (req.method === 'GET') {
      try { const s = readState(); return send(res, 200, { store: DEMO ? 'demo' : 'real', rev: s?.rev ?? 0, data: s?.data ?? null, autoCfg: s?.autoCfg ?? {}, ui: s?.ui ?? {} }); }
      catch (e) { return send(res, 500, { error: 'state.json is not valid JSON: ' + e.message }); }
    }
    if (req.method === 'PUT') {
      let size = 0; const chunks = [];
      req.on('data', c => { size += c.length; if (size > MAX_BODY) req.destroy(); else chunks.push(c); });
      req.on('end', () => {
        try {
          const b = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const d = b?.data;
          if (!isObj(d) || !Array.isArray(d.projects) || !Array.isArray(d.tasks) || !isObj(d.days) || !isObj(d.skips)) return send(res, 400, { error: 'expected {rev, data:{projects:[], tasks:[], days:{}, skips:{}}, autoCfg}' });
          const cur = readState(), curRev = cur?.rev ?? 0;
          // A save based on an older copy would silently undo whatever was saved since; the page refetches instead.
          if (b.rev !== curRev) return send(res, 409, { error: 'stale', rev: curRev });
          const rev = curRev + 1;
          writeState({ rev, savedAt: new Date().toISOString(), data: d, autoCfg: isObj(b.autoCfg) ? b.autoCfg : {}, ui: cur?.ui ?? {} });
          lastRev = rev;
          announce('state', { rev, by: req.headers['x-client'] || '' });
          send(res, 200, { ok: true, rev });
        } catch (e) { send(res, 400, { error: e.message }); }
      });
      return;
    }
    return send(res, 405, { error: 'GET or PUT' });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'GET only' });
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  if (rel === '') rel = 'index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep) || !SERVED.test(path.relative(ROOT, file))) return send(res, 404, 'Not found', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, buf, TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream');
  });
});

server.listen(PORT, HOST, () => {
  console.log(`LCARS todo${DEMO ? ' (demo)' : ''}: http://localhost:${PORT}/`);
  console.log(`Data: ${STATE}${fs.existsSync(STATE) ? '' : '  (not there yet: the app starts on sample data until the first save)'}`);
  if (HOST === '0.0.0.0') {
    const ips = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i.address);
    console.log(`LAN mode (no auth): ${ips.map(ip => `http://${ip}:${PORT}/`).join('  ') || 'no network address found'}`);
  }
});
