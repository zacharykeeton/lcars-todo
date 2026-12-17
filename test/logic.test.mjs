// The logic class itself, run without a browser (tools/headless.mjs): what the page does when you tick, move,
// import or auto-schedule, checked at the level of the saved data.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

// Friday 11 December 2026, 09:30 local. Set before the app modules load.
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 9, 30).getTime() });
const { headless } = await import('../tools/headless.mjs');
const dayplan = await import('../app/lib/dayplan.js');

const FRI = '2026-12-11', SAT = '2026-12-12', SUN = '2026-12-13', MON = '2026-12-14', TUE = '2026-12-15';
const task = (id, title, dur, project, extra = {}) => ({ id, title, dur, project, repeat: null, dueBy: null, lastDone: null, done: false, ...extra });
// Today holds: Write spec 09:00-10:00, Triage mail 10:30-11:00, Water plants 11:00-11:10 (weekly, due today).
// Standup repeats on weekdays and is stored nowhere, so it is a "virtual" item wherever it appears.
const doc = (more = {}) => ({ autoCfg: {}, data: {
  projects: [{ id: 'work', name: 'Work stuff', color: 0 }, { id: 'home', name: 'Home', color: 1, wins: ['eve'] }],
  tasks: [
    task('standup', 'Standup', 15, 'work', { repeat: { days: [1, 2, 3, 4, 5] } }),
    task('spec', 'Write spec', 60, 'work'),
    task('mail', 'Triage mail', 30, 'work'),
    task('plants', 'Water plants', 10, 'home', { repeat: { every: 1, unit: 'week' }, lastDone: '2026-12-04', dueBy: FRI }),
    task('one', 'Backlog one', 45, 'work'),
    task('two', 'Backlog two', 30, 'work'),
    ...(more.tasks ?? []),
  ],
  days: { [FRI]: [{ id: 'i1', task: 'spec', gap: 120, done: false }, { id: 'i2', task: 'mail', gap: 30, done: false }, { id: 'i3', task: 'plants', gap: 0, done: false }], ...(more.days ?? {}) },
  skips: more.skips ?? {}, hideDone: false, autoDel: 0 } });
// A day as the page shows it: [id, start] pairs.
const starts = (logic, D) => { const l = logic.dayList(D), s = dayplan.layout(l); return l.map((i, k) => [i.id, s[k]]); };
const byId = (list, id) => list.find(x => x.id === id);

test('with no saved data the app starts on its sample list; with data it starts on that', async () => {
  assert.equal((await headless()).logic.state.projects.length, 3);
  const { logic, saved } = await headless(doc());
  assert.equal(logic.state.tasks.length, 6);
  assert.equal(logic.state.day, FRI);
  assert.equal(saved(), null); // loading alone saves nothing
});

test('dayList: stored items in order, then weekday repeats that fall on the day', async () => {
  const { logic } = await headless(doc());
  assert.deepEqual(starts(logic, FRI), [['i1', 540], ['i2', 630], ['i3', 660], [`v-standup-${FRI}`, 670]]);
  assert.deepEqual(starts(logic, SAT), []);                             // not a weekday
  assert.deepEqual(starts(logic, MON), [[`v-standup-${MON}`, 480]]);    // alone on an empty day: 08:00
});

test('dayList: a skip hides the repeat for that day only', async () => {
  const { logic } = await headless(doc({ skips: { [FRI]: ['standup'] } }));
  assert.deepEqual(starts(logic, FRI).map(x => x[0]), ['i1', 'i2', 'i3']);
  assert.equal(starts(logic, MON).length, 1);
});

test('dayList: a repeat comes back at the time it was last given, pinned if it was pinned', async () => {
  const { logic } = await headless(doc({ days: { '2026-12-10': [{ id: 'p1', task: 'standup', gap: 0, done: true, pin: true, at: 600 }] } }));
  const mon = logic.dayList(MON);
  assert.deepEqual(starts(logic, MON), [[`v-standup-${MON}`, 600]]);
  assert.equal(mon[0].pin, true);
});

test('ticking a one-off task marks the task and the day item, and saves; ticking again undoes it', async () => {
  const { logic, saved } = await headless(doc());
  logic.toggleDone('i1', FRI);
  let d = saved().data;
  assert.deepEqual([byId(d.tasks, 'spec').done, byId(d.tasks, 'spec').doneAt, byId(d.days[FRI], 'i1').done], [true, FRI, true]);
  logic.toggleDone('i1', FRI);
  d = saved().data;
  assert.deepEqual([byId(d.tasks, 'spec').done, byId(d.tasks, 'spec').doneAt, byId(d.days[FRI], 'i1').done], [false, null, false]);
});

test('ticking a weekday repeat stores that day\'s occurrence and leaves the task alone', async () => {
  const { logic, saved } = await headless(doc());
  logic.toggleDone(`v-standup-${FRI}`, FRI);
  const d = saved().data;
  assert.equal(byId(d.days[FRI], `v-standup-${FRI}`).done, true);
  assert.equal(byId(d.tasks, 'standup').done, false);
  assert.deepEqual(starts(logic, MON), [[`v-standup-${MON}`, 670]]); // and Monday's now remembers Friday's time
});

test('ticking an interval repeat moves it on by one interval; unticking puts it back', async () => {
  const { logic, saved } = await headless(doc());
  logic.toggleDone('i3', FRI);
  let p = byId(saved().data.tasks, 'plants');
  assert.deepEqual([p.lastDone, p.dueBy, p.done], [FRI, '2026-12-18', false]);
  logic.toggleDone('i3', FRI);
  p = byId(saved().data.tasks, 'plants');
  assert.deepEqual([p.lastDone, p.dueBy], ['2026-12-04', FRI]);
});

test('undo and redo step through saved changes', async () => {
  const { logic, saved } = await headless(doc());
  logic.toggleDone('i1', FRI);
  logic.history(-1);
  assert.equal(byId(logic.state.tasks, 'spec').done, false);
  assert.equal(byId(saved().data.tasks, 'spec').done, false); // an undo is saved too
  logic.history(1);
  assert.equal(byId(logic.state.tasks, 'spec').done, true);
});

test('text import: lines, continuation notes and inline notes', async () => {
  const { logic } = await headless(doc());
  const lines = logic.importLines('Draft intro 45m\n  outline first\n\nCall Sam 1h tomorrow 14:30 | bring the numbers\\nand the deck\nStand-up prep 15m 8am');
  assert.deepEqual(lines, [
    { line: 'Draft intro 45m', notes: 'outline first' },
    { line: 'Call Sam 1h tomorrow 14:30', notes: 'bring the numbers\nand the deck' },
    { line: 'Stand-up prep 15m 8am', notes: '' },
  ]);
});

test('text import: no date is backlog, a date and time is placed, a time alone is today', async () => {
  const { logic, saved } = await headless(doc());
  const made = logic.importTasks(logic.importLines('Draft intro 45m\n  outline first\nCall Sam 1h tomorrow 14:30\nStand-up prep 15m 8am'), 'work');
  assert.deepEqual(made.map(t => [t.title, t.dur, t.project]), [['Draft intro', 45, 'work'], ['Call Sam', 60, 'work'], ['Stand-up prep', 15, 'work']]);
  assert.equal(made[0].notes, 'outline first');
  const d = saved().data;
  assert.equal(d.tasks.length, 9);
  assert.equal(Object.values(d.days).flat().some(i => i.task === made[0].id), false);
  assert.deepEqual(starts(logic, SAT).map(x => x[1]), [870]);
  // 08:00 today goes in front, and nothing already there moves.
  assert.deepEqual(starts(logic, FRI).map(x => x[1]), [480, 540, 630, 660, 670]);
  assert.equal(logic.dayList(FRI)[0].task, made[2].id);
});

test('scheduleTask: after the day\'s last item, 09:00 on an empty day, or at a given time', async () => {
  const { logic } = await headless(doc());
  const a = logic.scheduleTask('one', MON);
  assert.deepEqual(starts(logic, MON), [[`v-standup-${MON}`, 480], [a, 495]]);
  const b = logic.scheduleTask('two', SUN);
  assert.deepEqual(starts(logic, SUN), [[b, 540]]);
  const c = logic.scheduleTask('two', MON, 600);
  assert.deepEqual(starts(logic, MON), [[`v-standup-${MON}`, 480], [a, 495], [c, 600]]);
  assert.equal(logic.scheduleTask('nope', MON), null);
});

test('unschedule: the rest of the day keeps its times; a weekday repeat gets a skip instead of coming back', async () => {
  const { logic, saved } = await headless(doc());
  logic.unschedule('i2', FRI);
  assert.deepEqual(starts(logic, FRI), [['i1', 540], ['i3', 660], [`v-standup-${FRI}`, 670]]);
  assert.deepEqual(saved().data.skips, {});
  logic.unschedule(`v-standup-${FRI}`, FRI);
  assert.deepEqual(starts(logic, FRI), [['i1', 540], ['i3', 660]]);
  assert.deepEqual(saved().data.skips, { [FRI]: ['standup'] });
});

test('deleteTask removes the task and its day items everywhere', async () => {
  const { logic, saved } = await headless(doc({ days: { [MON]: [{ id: 'm1', task: 'mail', gap: 60, done: false }, { id: 'm2', task: 'one', gap: 30, done: false }] } }));
  logic.deleteTask('mail');
  const d = saved().data;
  assert.equal(byId(d.tasks, 'mail'), undefined);
  assert.deepEqual(d.days[FRI].map(i => i.id), ['i1', 'i3']);
  assert.deepEqual(d.days[MON].map(i => i.id), ['m2']);
  assert.deepEqual(starts(logic, FRI).slice(0, 2), [['i1', 540], ['i3', 660]]);
});

test('time windows: a project may only use the windows it is assigned', async () => {
  const { logic } = await headless(doc());
  assert.deepEqual(logic.winsFor('work', 5).map(w => w.id), ['work']);
  assert.deepEqual(logic.winsFor('home', 5).map(w => w.id), ['eve']);
  assert.deepEqual(logic.winsFor('work', 6), []);            // no Work window on Saturday
  assert.equal(logic.foreign('home', 5, 600, 30), true);     // a Home task at 10:00 Friday sits in Work time
  assert.equal(logic.foreign('home', 5, 1150, 30), false);   // 19:10 is its own evening window
  assert.equal(logic.foreign('work', 6, 700, 30), false);    // Work has no window on Saturday, so nothing is foreign
});

test('auto-schedule (even mode): backlog goes to the emptiest days inside the project\'s window', async () => {
  const { logic } = await headless(doc());
  const plan = logic.autoPlan();
  assert.deepEqual(plan.unfit, []);
  // Friday's Work window already holds 115 minutes; Monday and Tuesday hold none (Standup is at 08:00, before it).
  assert.deepEqual(plan.place.map(x => [x.task, x.date, x.start]), [['one', MON, 540], ['two', TUE, 540]]);
  logic.applyAuto(plan);
  assert.equal(starts(logic, MON).find(([id]) => logic.dayList(MON).find(i => i.id === id).task === 'one')[1], 540);
  assert.equal(logic.dayList(TUE).some(i => i.task === 'two'), true);
});

test('auto-schedule (early mode): fills today first, after now and around what is there', async () => {
  const { logic } = await headless({ ...doc(), autoCfg: { mode: 'early', buffer: 0, slack: 0 } });
  const plan = logic.autoPlan();
  // Now is 09:30 and Write spec runs to 10:00: the first free 45 minutes are 11:25 (after Standup ends), then 12:10.
  assert.deepEqual(plan.place.map(x => [x.task, x.date, x.start]), [['one', FRI, 685], ['two', FRI, 730]]);
});

test('auto-schedule: an unfinished task from a past day counts as missed and is planned again', async () => {
  const { logic } = await headless(doc({ tasks: [task('old', 'Left over', 30, 'work')], days: { '2026-12-10': [{ id: 'y1', task: 'old', gap: 120, done: false }] } }));
  assert.deepEqual(logic.missedList(), [{ date: '2026-12-10', inst: 'y1', task: 'old' }]);
  const plan = logic.autoPlan();
  const again = plan.place.find(x => x.task === 'old');
  assert.equal(again.reflow, true);
  assert.ok(again.date >= FRI);
  logic.applyAuto(plan);
  assert.equal(logic.state.days['2026-12-10'].some(i => i.task === 'old'), false); // moved, not copied
});

test('completing a project takes its open items off the timeline from that day, and reopening brings them back', async () => {
  const { logic, saved } = await headless(doc({ days: { '2026-12-10': [{ id: 'o1', task: 'spec', gap: 60, done: false }], [MON]: [{ id: 'm1', task: 'one', gap: 60, done: false }, { id: 'm2', task: 'plants', gap: 15, done: false }] } }));
  const ids = D => logic.dayList(D).map(i => i.id), flip = () => logic.renderVals().projects.find(p => p.id === 'work').toggleDone();
  logic.setState({ showDoneProj: true });
  const before = ids(FRI); assert.ok(before.includes('v-standup-' + FRI) && before.includes('i1'));
  logic.toggleDone('i2'); // Triage mail was finished today, so it stays
  flip(); assert.equal(saved().data.projects[0].doneAt, FRI);
  assert.deepEqual(starts(logic, FRI), [['i2', 630], ['i3', 660]]); // what is left keeps its time
  assert.deepEqual(starts(logic, MON), [['m2', 540]]); assert.deepEqual(ids(TUE), []);
  assert.deepEqual(ids('2026-12-10').includes('o1'), true); // an earlier day keeps its history
  flip(); assert.equal('doneAt' in saved().data.projects[0], false);
  assert.ok(ids(FRI).includes('i1') && ids(MON).includes('m1') && ids(TUE).includes('v-standup-' + TUE));
});

test('a project completed before the day was noted counts from the day after its last tick', async () => {
  const d = doc({ days: { '2026-12-08': [{ id: 'a', task: 'standup', gap: 0, done: true }], '2026-12-09': [{ id: 'b', task: 'standup', gap: 0, done: false }] } });
  d.data.projects[0].done = true; d.data.projects[1].done = true;
  const { logic, saved } = await headless(d);
  assert.deepEqual(logic.state.projects.map(p => p.doneAt), ['2026-12-09', FRI]); // never ticked: from today
  assert.deepEqual([logic.dayList('2026-12-08').length, logic.dayList('2026-12-09').length, logic.dayList(FRI).length], [1, 0, 0]);
  assert.equal(saved(), null);
});
