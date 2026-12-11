import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import * as entry from '../app/lib/entry.js';

// Today is Friday 11 December 2026.
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 9, 30).getTime() });

test('parseEntry: a duration at the end of the line, 30 minutes when there is none', () => {
  assert.deepEqual(entry.parseEntry('Draft intro 45m'), { title: 'Draft intro', dur: 45 });
  assert.deepEqual(entry.parseEntry('Deep work 1.5h'), { title: 'Deep work', dur: 90 });
  assert.deepEqual(entry.parseEntry('Deep work 1h 30m'), { title: 'Deep work', dur: 90 });
  assert.deepEqual(entry.parseEntry('Call mum 20 min'), { title: 'Call mum', dur: 20 });
  assert.deepEqual(entry.parseEntry('Plain task'), { title: 'Plain task', dur: 30 });
  assert.deepEqual(entry.parseEntry('Blink 2m'), { title: 'Blink', dur: 5 }); // never under 5 minutes
  assert.deepEqual(entry.parseEntry('   '), { title: 'Untitled', dur: 30 });
});

test('parseSched: duration, date and time in any order at the end', () => {
  assert.deepEqual(entry.parseSched('Call Sam 1h tomorrow 14:30'), { title: 'Call Sam', dur: 60, date: '2026-12-12', time: 870 });
  assert.deepEqual(entry.parseSched('Call Sam 14:30 tomorrow 1h'), { title: 'Call Sam', dur: 60, date: '2026-12-12', time: 870 });
  assert.deepEqual(entry.parseSched('Plain task'), { title: 'Plain task', dur: 30, date: null, time: null });
});

test('parseSched: times', () => {
  assert.equal(entry.parseSched('Stand-up 15m 9am').time, 540);
  assert.equal(entry.parseSched('Thing 2pm').time, 840);
  assert.equal(entry.parseSched('Thing 12am').time, 0);
  assert.equal(entry.parseSched('Thing 9:15am').time, 555);
  assert.equal(entry.parseSched('Thing @9').time, 540);
  assert.equal(entry.parseSched('Thing 9:05').time, 545);
  assert.equal(entry.parseSched('Stand-up 15m 9am').date, null); // a time alone leaves the day to the caller (today)
});

test('parseSched: dates', () => {
  assert.equal(entry.parseSched('Review notes Fri').date, '2026-12-11');   // a weekday is the next one, today included
  assert.equal(entry.parseSched('Review notes monday').date, '2026-12-14');
  assert.equal(entry.parseSched('Pay rent 2027-01-05').date, '2027-01-05');
  assert.equal(entry.parseSched('Book venue 20m 12 Oct').date, '2027-10-12'); // already past this year: next year
  assert.equal(entry.parseSched('Book venue Dec 24').date, '2026-12-24');
  assert.equal(entry.parseSched('Lunch 24/12').date, '2026-12-24');           // day/month
  assert.equal(entry.parseSched('Ship it today').date, '2026-12-11');
});

test('parseSched: a title keeps words that only look like tokens in the middle', () => {
  assert.deepEqual(entry.parseSched('Plan the 2pm review prep 30m'), { title: 'Plan the 2pm review prep', dur: 30, date: null, time: null });
});

test('importSpec names the project it is for', () => {
  assert.match(entry.importSpec('Launch'), /\(project: Launch\)/);
  assert.doesNotMatch(entry.importSpec(), /project:/);
});
