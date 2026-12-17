// Outlook's events on the list: which become an item that is already there, which show as themselves, and that none of
// it is stored in the days or moves anything else.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 9, 30).getTime() }); // Friday
const { headless } = await import('../tools/headless.mjs');
const { toEvents, merge, readCalendar } = await import('../tools/outlook-calendar.mjs');
const dayplan = await import('../app/lib/dayplan.js');
const oc = await import('../app/lib/calendar.js');
const FRI = '2026-12-11', MON = '2026-12-14', TUE = '2026-12-15', WED = '2026-12-16', THU = '2026-12-17';
const task = (id, title, dur, project, extra = {}) => ({ id, title, dur, project, repeat: null, dueBy: null, lastDone: null, done: false, ...extra });
const ev = (id, day, start, title, extra = {}) => ({ id, day, start, dur: 30, title, busy: 'busy', alone: false, ...extra });
const meet = (s, day, start, title, extra) => ev(`${s}@${day}`, day, start, title, { series: s, ...extra });
const EVENTS = [
  meet('dana', TUE, 660, 'Dana : Lee'), meet('dana', '2026-12-08', 600, 'Dana : Lee'), meet('lead', MON, 840, 'Canceled: Leadership sync', { canceled: true }), meet('lead', '2026-12-07', 840, 'Leadership sync'),
  ev('h1', MON, 900, 'Hold', { alone: true, dur: 60 }), ev('h2', TUE, 720, 'Hold', { alone: true, dur: 60 }), ev('one', MON, 600, 'Vendor review'), ev('maybe', MON, 630, 'Office hours', { busy: 'tentative' }), ev('fyi', MON, 600, 'Following: Sam', { busy: 'free' }),
  ev('out', WED, 0, 'Holiday', { busy: 'away', until: THU }), meet('dana', WED, 600, 'Dana : Lee'), ev('dr', WED, 660, 'Errand', { alone: true }),
];
const doc = (cal = {}, more = {}) => ({ calendar: { at: '', from: '2026-11-27', to: '2027-02-05', me: 'Lee Park', events: EVENTS }, data: {
  projects: [{ id: 'work', name: 'Work stuff', color: 0 }, { id: 'home', name: 'Home', color: 1, wins: ['eve'] }],
  tasks: [task('d11', 'Dana 1:1 (bring report)', 45, 'work', { repeat: { days: [2] }, prefAt: 600 }), task('lead', 'leadership', 30, 'work', { repeat: { days: [1] }, prefAt: 840 }),
    task('run', 'Errands run', 60, 'work', { repeat: { days: [1, 2] }, prefAt: 930 }), task('mail', 'Mail', 20, 'work', { repeat: { days: [1, 2, 3, 4, 5] }, prefAt: 480 }), task('spec', 'Write spec', 60, 'work'), task('read', 'Read', 15, 'home', { repeat: { days: [3] }, prefAt: 1200 })],
  days: { [MON]: [{ id: 'i1', task: 'spec', gap: 165, done: false }] }, // 9:45-10:45, across the vendor review
  skips: {}, hideDone: false, autoDel: 0, cal: { on: true, ...cal }, ...more } });
const at = (logic, D) => { const l = logic.dayList(D), s = dayplan.layout(l); return l.map((i, k) => `${i.title} ${s[k]}+${i.dur}`); };
const LINKS = { 's:dana': ['d11'], 't:dana : lee': ['d11'], 's:lead': ['lead'], 't:hold': ['run'] };

test('events show as pinned blocks of their own; tentative, free and canceled ones do not take time', async () => {
  const { logic, saved } = await headless(doc());
  assert.deepEqual(at(logic, MON), ['Mail 480+20', 'Write spec 585+60', 'Vendor review 600+30', 'leadership 840+30', 'Hold 900+60', 'Errands run 930+60']);
  assert.deepEqual(logic.faintEvents(MON).map(e => e.title), ['Office hours']);
  logic.toggleDone('i1', MON); // storing the day keeps Outlook's events out of it, and everything where it was
  assert.deepEqual(saved().data.days[MON].map(i => i.task), ['mail', 'spec', 'lead', 'run']);
  assert.deepEqual(at(logic, MON), ['Mail 480+20', 'Write spec 585+60', 'Vendor review 600+30', 'leadership 840+30', 'Hold 900+60', 'Errands run 930+60']);
  logic.toggleDone('c-one', MON); assert.equal(saved().data.cal.done.one, true); assert.equal(logic.dayList(MON).find(i => i.ev === 'one').done, true);
  logic.toggleDone('c-one', MON); assert.deepEqual(saved().data.cal.done, {});
});

test('switched off, or on a day that was never read, the list is as before', async () => {
  const { logic } = await headless(doc({ on: false }));
  assert.equal(logic.dayList(MON).some(i => i.ev), false);
  const on = await headless(doc({ links: LINKS })); assert.ok(at(on.logic, '2027-02-09').includes('Dana 1:1 (bring report) 600+45'));
});

test('a linked item takes its meeting\'s days, time and length, and goes when the meeting does', async () => {
  const { logic, saved } = await headless(doc({ links: LINKS }));
  assert.ok(at(logic, TUE).includes('Dana 1:1 (bring report) 660+30')); // moved from 10:00 in Outlook
  assert.equal(logic.dayList(TUE).filter(i => /dana/i.test(i.title)).length, 1);
  assert.equal(at(logic, MON).some(t => /leadership/i.test(t)), false); // canceled
  const id = logic.dayList(TUE).find(i => i.task === 'd11').id;
  logic.setInstStart(id, 900, TUE); logic.togglePin(id, TUE); assert.equal(logic.movePatch(id, TUE, THU), null); assert.equal(saved(), null); // Outlook's to move
  logic.toggleDone(id, TUE); assert.ok(logic.dayList(TUE).find(i => i.task === 'd11').done); assert.ok(at(logic, TUE).includes('Dana 1:1 (bring report) 660+30'));
  logic.history(-1); logic.skipDay('d11', TUE); assert.equal(logic.dayList(TUE).some(i => /dana/i.test(i.title)), false);
});

test('a hold put in by hand counts as an item only near its usual time, and can be something else once', async () => {
  const { logic } = await headless(doc({ links: LINKS }));
  assert.ok(at(logic, MON).includes('Errands run 900+60')); assert.equal(at(logic, MON).some(t => /Hold/.test(t)), false);
  assert.ok(at(logic, TUE).includes('Hold 720+60') && at(logic, TUE).includes('Errands run 930+60')); // too far from 15:30
  logic.nameEvent(logic.evById('h2'), 'Car service', false); assert.ok(at(logic, TUE).includes('Car service 720+60'));
  logic.nameEvent(logic.evById('h1'), 'Bank', false); assert.deepEqual(at(logic, MON).slice(-2), ['Bank 900+60', 'Errands run 930+60']);
  logic.nameEvent(logic.evById('h1'), 'Hold', false); assert.ok(at(logic, MON).includes('Hold 900+60')); // its own title again
  logic.nameEvent(logic.evById('one'), 'The big one', true); assert.ok(at(logic, MON).includes('The big one 600+30'));
});

test('on a day out, work routines give way; meetings and your own plans stay', async () => {
  const { logic } = await headless(doc({ links: LINKS }));
  assert.deepEqual(at(logic, WED), ['Dana 1:1 (bring report) 600+30', 'Errand 660+30', 'Read 1200+15']);
  logic.setRules(c => ({ work: { ...c.work, [WED]: true } }));
  assert.ok(at(logic, WED).includes('Mail 480+20') && at(logic, WED).includes('Dana 1:1 (bring report) 600+30'));
});

test('the auto-scheduler plans around meetings', async () => {
  const d = doc(); d.data.tasks.push(task('new', 'New thing', 60, 'work')); const { logic } = await headless(d); logic.state.auto = { scope: 'all' };
  const p = logic.autoPlan({ cfg: { from: 3, span: 1, mode: 'early' } }).place; assert.ok(p.length);
  for (const x of p) for (const [a, b] of [[600, 630], [900, 960]]) assert.ok(x.start + x.dur <= a || x.start >= b, `${x.title} ${x.start}`);
});

test('suggest pairs by name and a time they shared, not by name alone', async () => {
  const { logic } = await headless(doc());
  assert.deepEqual(logic.calSuggest().map(s => [s.event.series, s.task]).sort(), [['dana', 'd11'], ['lead', 'lead']]);
  const never = await headless({ ...doc(), calendar: { ...doc().calendar, events: [meet('demo', TUE, 900, 'Dana demo')] } });
  assert.deepEqual(never.logic.calSuggest(), []);
  const pair = (mine, theirs) => oc.suggest([meet('m', TUE, 600, theirs)], oc.NONE, [{ id: 'x', title: mine, at: 600, falls: () => true }], 'Lee Park').length;
  assert.deepEqual([pair('Ops rev weekly', 'Operations Review Weekly'), pair('sort actions from teams', 'Check team monthend'), pair('Lee 1:1', 'Lee : Dana')], [1, 0, 0]);
  logic.showEvent(logic.evById('lead@2026-12-07'), 'busy', true); assert.deepEqual(logic.calSuggest().map(s => s.task), ['d11']); // "No" is remembered
});

test('toEvents and merge: what is kept of an appointment, and of the days before the window', () => {
  const raw = { id: 'AB', title: 'Sync', start: '2026-12-14T23:30', end: '2026-12-15T00:30', allDay: false, busy: 2, status: 1, recurring: true, organizer: 'Dana', people: 2, who: ['Lee Park', 'Dana'], place: '' };
  const [a, b, c] = toEvents([raw, { ...raw, start: '2026-12-21T10:00', end: '2026-12-21T10:30', status: 7, busy: 4 }, { ...raw, id: 'C', recurring: false, people: 0, who: null, allDay: true, start: '2026-12-21T00:00', end: '2026-12-24T00:00', busy: 3 }], 'Lee Park');
  assert.deepEqual([a.start, a.dur, a.who, a.series === b.series, a.id === b.id], [1410, 30, ['Dana'], true, false]);
  assert.deepEqual([b.canceled, b.busy, c.until, c.busy, c.alone, c.series], [true, 'free', '2026-12-24', 'away', true, undefined]);
  const old = { from: '2026-11-01', events: [{ id: 'p', day: '2026-11-03' }, { id: 'gone', day: '2026-12-01' }] }, m = merge(old, { me: '', events: [a] }, '2026-11-20', '2027-01-30', 'now');
  assert.deepEqual([m.from, m.events.map(e => e.id)], ['2026-11-01', ['p', a.id]]);
  assert.equal(oc.tidy('Canceled:  Big  sync '), 'Big sync');
});

test('an Outlook that is busy is asked again; any other failure is reported at once', async () => {
  let n = 0; const busy = async () => { if (++n < 3) throw new Error('rejected (0x80010001)'); return 'ok'; };
  assert.equal(await readCalendar('', '', { read: busy, wait: 0 }), 'ok'); assert.equal(n, 3);
  n = 0; await assert.rejects(readCalendar('', '', { read: async () => { n++; throw new Error('no Outlook'); }, wait: 0 }), /no Outlook/); assert.equal(n, 1);
});
