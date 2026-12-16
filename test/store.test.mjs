// Saving against a server that another device also saves to (app/store.js). Typed notes must survive all of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const ls = new Map(), listeners = {};
globalThis.localStorage = { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
const el = () => ({ style: {}, set textContent(v) { badge = v; }, hidden: false }); let badge = null;
globalThis.document = { title: '', hidden: false, createElement: el, body: { appendChild() {} }, addEventListener() {} };
globalThis.EventSource = class { addEventListener(n, f) { listeners[n] = f; } };
const { store } = await import('../app/store.js');

const entry = (id, text) => ({ id, day: '2026-12-11', min: 600, code: '', text });
const clone = x => JSON.parse(JSON.stringify(x)), settle = () => new Promise(ok => setTimeout(ok, 20));
let server, blocked = false;
globalThis.fetch = async (url, o) => {
  const reply = (status, body) => ({ ok: status === 200, status, json: async () => clone(body) });
  if (o?.method !== 'PUT') return reply(200, server);
  if (blocked) throw new TypeError('offline');
  const b = JSON.parse(o.body); if (b.rev !== server.rev) return reply(409, {});
  server = { rev: server.rev + 1, data: b.data, autoCfg: b.autoCfg }; return reply(200, { rev: server.rev });
};
const other = fn => { server = clone(server); fn(server.data); server.rev++; }; // the other device saves; this page has not heard yet
const page = async () => {
  const pick = () => clone(store.data());
  const logic = { state: null, busy: () => false, adoptRemote() { this.state = pick(); }, persist() { store.save({ ...this.state }); }, commit(p) { this.state = { ...this.state, ...p }; this.persist(); } };
  await store.init(); logic.state = pick(); store.attach(logic); await settle(); return logic;
};
const texts = d => d.log.map(e => e.text);

test('notes written on both devices at once are both kept, and nothing is said about it', async () => {
  server = { rev: 1, data: { projects: [], tasks: [{ id: 't', title: 'old' }], days: {}, skips: {}, log: [entry('a', 'first')] }, autoCfg: {} };
  const p = await page(); badge = null;
  other(d => { d.log.push(entry('b', 'theirs')); d.tasks[0].title = 'renamed'; });
  p.commit({ log: [...p.state.log, entry('c', 'mine')] }); await settle();
  assert.deepEqual(texts(server.data), ['first', 'theirs', 'mine']); assert.deepEqual(texts(p.state), ['first', 'theirs', 'mine']);
  assert.equal(server.data.tasks[0].title, 'renamed'); assert.equal(badge, null); assert.equal(ls.has('tf-v4-log-unsent'), false);
  p.commit({ log: p.state.log.filter(e => e.id !== 'b') }); await settle(); assert.deepEqual(texts(server.data), ['first', 'mine']);
});

test('a collision over anything else still says that the change was dropped', async () => {
  const p = await page(); badge = null;
  other(d => { d.tasks[0].title = 'theirs'; });
  p.commit({ tasks: [{ id: 't', title: 'mine' }] }); await settle();
  assert.equal(server.data.tasks[0].title, 'theirs'); assert.match(badge, /dropped/);
});

test('a note typed while the server is away is sent after a reload', async () => {
  const p = await page(); blocked = true;
  p.commit({ log: [...p.state.log, entry('d', 'typed offline')] }); await settle();
  assert.ok(!texts(server.data).includes('typed offline')); assert.ok(ls.has('tf-v4-log-unsent'));
  other(d => { d.log.push(entry('e', 'meanwhile')); }); blocked = false;
  const again = await page(); await settle();
  assert.ok(texts(again.state).includes('typed offline')); assert.ok(texts(server.data).includes('typed offline')); assert.ok(texts(server.data).includes('meanwhile')); assert.equal(ls.has('tf-v4-log-unsent'), false);
});
