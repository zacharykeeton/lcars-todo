import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import * as cal from '../app/lib/dates.js';

// "Today" for the functions that ask: Friday 11 December 2026, 09:30 local.
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 9, 30).getTime() });

test('iso and parse are local-date round trips', () => {
  assert.equal(cal.iso(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(cal.iso(cal.parse('2026-12-31')), '2026-12-31');
  assert.equal(cal.todayIso(), '2026-12-11');
});

test('shift crosses month and year ends', () => {
  assert.equal(cal.shift('2026-12-31', 1), '2027-01-01');
  assert.equal(cal.shift('2026-03-01', -1), '2026-02-28');
  assert.equal(cal.shift('2026-12-11', 0), '2026-12-11');
});

test('addInt steps by the repeat interval', () => {
  assert.equal(cal.addInt('2026-12-11', { every: 3, unit: 'day' }), '2026-12-14');
  assert.equal(cal.addInt('2026-12-11', { every: 2, unit: 'week' }), '2026-12-25');
  assert.equal(cal.addInt('2026-12-15', { every: 1, unit: 'month' }), '2027-01-15');
  assert.equal(cal.addInt('2026-12-11', { unit: 'year' }), '2027-12-11'); // "every" defaults to 1
});

test('weeks start on Monday', () => {
  assert.equal(cal.iso(cal.wkStart('2026-12-11')), '2026-12-07');
  assert.equal(cal.iso(cal.wkStart('2026-12-13')), '2026-12-07'); // Sunday belongs to the week before it
  assert.deepEqual(cal.weekOf('2026-12-13'), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
});

test('occurs: weekday patterns, and every-N-weeks counted from "from"', () => {
  const weekdays = { days: [1, 2, 3, 4, 5] };
  assert.equal(cal.occurs(weekdays, '2026-12-11'), true);  // Friday
  assert.equal(cal.occurs(weekdays, '2026-12-12'), false); // Saturday
  assert.equal(cal.occurs(null, '2026-12-11'), false);
  assert.equal(cal.occurs({ every: 2, unit: 'day' }, '2026-12-11'), false); // interval repeats never "occur"; they come due
  const fortnightly = { days: [5], wk: 2, from: '2026-12-11' };
  assert.equal(cal.occurs(fortnightly, '2026-12-11'), true);
  assert.equal(cal.occurs(fortnightly, '2026-12-18'), false);
  assert.equal(cal.occurs(fortnightly, '2026-12-25'), true);
  assert.equal(cal.occurs(fortnightly, '2026-11-27'), false); // before it began
});

test('nextOcc and nextOn look forward', () => {
  assert.deepEqual(cal.nextOcc({ days: [1] }, '2026-12-11', 2), ['2026-12-14', '2026-12-21']);
  assert.deepEqual(cal.nextOcc({ days: [5] }, '2026-12-11', 1), ['2026-12-11']); // "from" itself counts
  assert.equal(cal.nextOn([1, 3], '2026-12-11'), '2026-12-14'); // strictly after the given day
  assert.equal(cal.nextOn([5], '2026-12-11'), '2026-12-18');
  assert.equal(cal.nextOn([], '2026-12-11'), null);
});

test('daysTo counts calendar days, also across a clock change', () => {
  assert.equal(cal.daysTo('2026-12-14', '2026-12-11'), 3);
  assert.equal(cal.daysTo('2026-12-10', '2026-12-11'), -1);
  assert.equal(cal.daysTo('2026-03-09', '2026-03-07'), 2); // US clocks go forward on the 8th: a 23-hour day
});

test('rel and short name days relative to today', () => {
  assert.equal(cal.rel('2026-12-11'), 'Today');
  assert.equal(cal.rel('2026-12-12'), 'Tomorrow');
  assert.equal(cal.rel('2026-12-10'), 'Yesterday');
  assert.equal(cal.rel('2026-12-13'), null);
  assert.equal(cal.short('2026-12-12'), 'Tomorrow');
  assert.match(cal.short('2026-12-14'), /^Mon,? 14 Dec$/);
});

test('repLabel describes a repeat rule', () => {
  assert.equal(cal.repLabel(null), '');
  assert.equal(cal.repLabel({ days: [] }), 'No days');
  assert.equal(cal.repLabel({ days: [0, 1, 2, 3, 4, 5, 6] }), 'Daily');
  assert.equal(cal.repLabel({ days: [5, 1, 3, 2, 4] }), 'Weekdays');
  assert.equal(cal.repLabel({ days: [3, 1], wk: 2 }), 'M W /2wk');
  assert.equal(cal.repLabel({ every: 1, unit: 'week' }), 'Weekly');
  assert.equal(cal.repLabel({ every: 2, unit: 'day' }), 'Every 2 days');
});

test('fmt, hm and dur format minutes', () => {
  assert.equal(cal.fmt(540), '09:00');
  assert.equal(cal.fmt(1500), '01:00'); // past midnight wraps
  assert.equal(cal.fmt(539.6), '09:00');
  assert.equal(cal.hm(65), '01:05');
  assert.equal(cal.dur(45), '45m');
  assert.equal(cal.dur(60), '1h');
  assert.equal(cal.dur(90), '1h 30m');
});
