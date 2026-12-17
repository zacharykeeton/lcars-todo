import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as lb from '../app/lib/logbook.js';

const own = [{ code: 'M', name: 'Morgan', todo: true }];
const code = (s, o = own) => { const { code, text } = lb.parseLog(s, o); return [code, text]; };

test('parseLog: a code at the front, however it is typed', () => {
  for (const s of ['A call Sam', 'a call Sam', 'A: call Sam', 'A. call Sam', 'A - call Sam', 'A, call Sam', '- A call Sam', 'Action call Sam', 'Action: call Sam', 'action, call Sam']) assert.deepEqual(code(s), ['A', 'call Sam'], s);
  assert.deepEqual(code('q who owns the key?'), ['Q', 'who owns the key?']);
  assert.deepEqual(code('Question: who owns the key?'), ['Q', 'who owns the key?']);
  assert.deepEqual(code('M the budget moved'), ['M', 'the budget moved']);
  assert.deepEqual(code('Morgan: the budget moved'), ['M', 'the budget moved']);
});

test('parseLog: D is a divider, typed or dictated', () => {
  for (const s of ['D Standup', 'd Standup', 'D: Standup', 'D - Standup', 'Divider Standup', 'divider: Standup']) assert.deepEqual(code(s), ['D', 'Standup'], s);
  for (const s of ['D', 'D-day plan', 'Done with the budget', 'Dividers are useful']) assert.deepEqual(code(s), ['', s], s);
  assert.equal(lb.standing({ code: 'D' }, { tasks: [], projects: [] }), 'note');
});

test('parseLog: everything else is a plain note', () => {
  for (const s of ['Standup moved to 9:30', 'About the budget', 'Quarterly numbers are in', 'Q3 numbers are in', 'A', 'Action items from the standup', 'Question is whether we ship', 'Morgan said yes', 'A.M. slot is free']) assert.deepEqual(code(s), ['', s], s);
  assert.deepEqual(code('M the budget moved', []), ['', 'M the budget moved']); // not a code until it is added
});

test('parseLog: I needs punctuation, because it starts ordinary sentences', () => {
  assert.deepEqual(code('I think we should wait'), ['', 'I think we should wait']);
  for (const s of ['I: a lighter intake form', 'I - a lighter intake form', 'Idea a lighter intake form', 'Idea: a lighter intake form']) assert.deepEqual(code(s), ['I', 'a lighter intake form'], s);
});

test('recode: a misread "A good meeting" gets its A back', () => {
  const e = lb.parseLog('A good meeting with Dana');
  assert.equal(e.code, 'A');
  assert.deepEqual(lb.recode(e, ''), { code: '', text: 'A good meeting with Dana' });
  assert.equal(lb.recode(e, 'Q').text, 'good meeting with Dana');
});

test('parseLines: one entry per line; @name on a question says who to ask', () => {
  const l = lb.parseLines('A call Sam\r\n\n  q @Dana who owns the key?\nnote to @nobody\nQ who @Jean_Luc reports to?');
  assert.deepEqual(l.map(e => [e.code, e.text, e.who]), [['A', 'call Sam', undefined], ['Q', 'who owns the key?', 'Dana'], ['', 'note to @nobody', undefined], ['Q', 'who reports to?', 'Jean Luc']]);
  assert.deepEqual(lb.parseLines('  \n '), []);
});

test('standing and relink: a filed entry follows its task, and survives the task being deleted', () => {
  const p = [{ id: 'p1' }], T = (done, doneAt) => [{ id: 't1', project: 'p1', done, doneAt }], e = { id: 'l1', code: 'A', task: 't1', project: 'p1' };
  assert.equal(lb.standing(e, { tasks: T(false), projects: p }), 'filed');
  assert.equal(lb.standing(e, { tasks: T(true), projects: p }), 'done');
  const back = lb.relink([e], { tasks: T(false), projects: p }, { tasks: [], projects: p })[0];
  assert.deepEqual(back, { id: 'l1', code: 'A' });
  assert.equal(lb.standing(back, { tasks: [], projects: p }), 'open');
  const kept = lb.relink([e], { tasks: T(true, '2026-12-01'), projects: p }, { tasks: [], projects: p })[0];
  assert.deepEqual(kept, { id: 'l1', code: 'A', project: 'p1', done: true, doneAt: '2026-12-01' });
  const log = [e]; assert.equal(lb.relink(log, { tasks: T(false), projects: p }, { tasks: T(true), projects: p }), log);
  assert.equal(lb.standing({ code: '' }, { tasks: [], projects: [] }), 'note');
});

test('logDiff and applyDiff: both devices keep what they wrote', () => {
  const e = (id, min, text) => ({ id, day: '2026-12-11', min, code: '', text });
  const base = [e('a', 1, 'a'), e('b', 2, 'b'), e('c', 3, 'c')];
  const phone = [e('a', 1, 'a, edited'), e('c', 3, 'c'), e('p', 5, 'phone')], desktop = [...base, e('d', 4, 'desktop')];
  assert.equal(lb.logDiff(base, base.map(x => ({ ...x }))), null);
  const out = lb.applyDiff(desktop, lb.logDiff(base, phone));
  assert.deepEqual(out.map(x => x.text), ['a, edited', 'c', 'desktop', 'phone']);
  assert.deepEqual(lb.applyDiff(out, lb.logDiff(base, phone)), out); // applying it twice changes nothing
});
