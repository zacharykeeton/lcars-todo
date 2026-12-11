import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as dayplan from '../app/lib/dayplan.js';

// Two items with room between them: A 08:00-08:30, B 10:00-10:30.
const AB = () => [{ id: 'a', task: 'ta', dur: 30, gap: 60, done: false }, { id: 'b', task: 'tb', dur: 30, gap: 90, done: false }];
const X = { id: 'x', task: 'tx', dur: 30, gap: 0, done: false };

test('layout: each item starts gap minutes after the one before, from 07:00', () => {
  assert.deepEqual(dayplan.layout([{ dur: 30, gap: 60 }, { dur: 15, gap: 0 }, { dur: 20, gap: 10 }]), [480, 510, 535]);
  assert.deepEqual(dayplan.layout([]), []);
});

test('layout: a pinned item starts at its time, and what follows continues from it', () => {
  assert.deepEqual(dayplan.layout([{ dur: 30, gap: 0 }, { dur: 30, pin: true, at: 600, gap: 0 }, { dur: 10, gap: 5 }]), [420, 600, 635]);
});

test('layout: a negative gap is an overlap; a missing gap or duration counts as 0', () => {
  assert.deepEqual(dayplan.layout([{ dur: 60, gap: 0 }, { dur: 30, gap: -15 }]), [420, 465]);
  assert.deepEqual(dayplan.layout([{ dur: 30 }, { gap: NaN }, { dur: 10, gap: 0 }]), [420, 450, 450]);
});

test('regap is the inverse of layout', () => {
  const starts = [500, 540, 700];
  const items = dayplan.regap([{ dur: 30, gap: 0 }, { dur: 30, gap: 0, pin: true, at: 0 }, { dur: 45, gap: 0 }], starts);
  assert.deepEqual(dayplan.layout(items), starts);
  assert.deepEqual(items.map(i => i.gap), [80, 10, 130]);
  assert.equal(items[1].at, 540); // a pinned item's time follows its new start
  assert.equal('at' in items[0], false);
});

test('strip keeps only what is stored for a day item', () => {
  const out = dayplan.strip([{ id: 'i1', task: 't1', gap: 5, done: true, dur: 30, title: 'x', project: 'p' }, { id: 'i2', task: 't2', gap: NaN, done: false, pin: true, at: 600, dur: 10 }, { id: 'i3', task: 't3', gap: 0, done: false, pin: true }]);
  assert.deepEqual(out, [{ id: 'i1', task: 't1', gap: 5, done: true }, { id: 'i2', task: 't2', gap: 0, done: false, pin: true, at: 600 }, { id: 'i3', task: 't3', gap: 0, done: false }]);
});

test('overlaps counts minutes a pinned item cuts into the item before it', () => {
  assert.equal(dayplan.overlaps([{ dur: 60, gap: 0 }, { dur: 30, pin: true, at: 450 }]), 30);
  assert.equal(dayplan.overlaps(AB()), 0);
});

test('endOf is when the last item ends; an empty day "ends" at 09:00', () => {
  assert.equal(dayplan.endOf(AB()), 630);
  assert.equal(dayplan.endOf([]), 540);
});

test('insertAt: into a gap, without moving the neighbours', () => {
  const src = AB(), out = dayplan.insertAt(src, X, 540);
  assert.deepEqual(out.map(i => i.id), ['a', 'x', 'b']);
  assert.deepEqual(dayplan.layout(out), [480, 540, 600]);
  assert.deepEqual(src, AB()); // the input list is not changed
});

test('insertAt: no time given means after the last item', () => {
  const out = dayplan.insertAt(AB(), X, undefined);
  assert.deepEqual(out.map(i => i.id), ['a', 'b', 'x']);
  assert.deepEqual(dayplan.layout(out), [480, 600, 630]);
});

test('insertAt: before the first item, the old first keeps its time', () => {
  const out = dayplan.insertAt(AB(), X, 420);
  assert.deepEqual(out.map(i => i.id), ['x', 'a', 'b']);
  assert.deepEqual(dayplan.layout(out), [420, 480, 600]);
});

test('insertAt: a time inside another item lands right after it instead of overlapping', () => {
  const out = dayplan.insertAt(AB(), X, 490);
  assert.deepEqual(out.map(i => i.id), ['a', 'x', 'b']);
  assert.deepEqual(dayplan.layout(out), [480, 510, 600]);
});

test('forceAt pins the item at the time and pushes unpinned followers out of its way', () => {
  const out = dayplan.forceAt(AB(), { ...X, dur: 60 }, 590);
  assert.deepEqual(out.map(i => i.id), ['a', 'x', 'b']);
  assert.deepEqual(dayplan.layout(out), [480, 590, 650]);
  assert.equal(out[1].pin, true);
  assert.equal(out[1].at, 590);
});

test('forceAt leaves a pinned follower where it is, even if that overlaps', () => {
  const items = [{ id: 'a', dur: 30, gap: 60 }, { id: 'b', dur: 30, gap: 0, pin: true, at: 600 }];
  assert.deepEqual(dayplan.layout(dayplan.forceAt(items, { ...X, dur: 60 }, 570)), [480, 570, 600]);
});

test('removeKeep takes an item out and everything else stays at its time', () => {
  const three = dayplan.insertAt(AB(), X, 540);
  const out = dayplan.removeKeep(three, 'x');
  assert.deepEqual(out.map(i => i.id), ['a', 'b']);
  assert.deepEqual(dayplan.layout(out), [480, 600]);
  assert.deepEqual(dayplan.layout(dayplan.removeKeep(three, 'nope')), [480, 540, 600]); // unknown id: a copy
});

test('timeMap: plain minutes scale by pixels per minute from 06:00', () => {
  const { y, inv } = dayplan.timeMap([{ dur: 60, gap: 60, done: false }], 1.6, true);
  assert.equal(y(360), 0);
  assert.ok(Math.abs(y(480) - 192) < 1e-9);
  assert.ok(Math.abs(inv(y(533)) - 533) < 0.01);
});

test('timeMap: a short item is stretched to 27px, and a finished one is collapsed to 27px', () => {
  const short = dayplan.timeMap([{ dur: 10, gap: 60, done: false }], 1.6, true);   // 08:00-08:10 would be 16px
  assert.ok(Math.abs(short.y(490) - short.y(480) - 27) < 1e-9);
  const done = [{ dur: 60, gap: 60, done: true }];                                 // 08:00-09:00 would be 96px
  const on = dayplan.timeMap(done, 1.6, true), off = dayplan.timeMap(done, 1.6, false);
  assert.ok(Math.abs(on.y(540) - on.y(480) - 27) < 1e-9);
  assert.ok(Math.abs(off.y(540) - off.y(480) - 96) < 1e-9);
});
